from pathlib import Path
import json
import uuid
import requests

ROOT = Path(__file__).resolve().parents[1]
ENV = dict(line.split('=', 1) for line in (ROOT / '.env').read_text().splitlines() if '=' in line)


def login(base, email, password):
    session = requests.Session()
    session.trust_env = False
    response = session.post(
        f'{base}/auth/sign-in/email',
        json={'email': email, 'password': password},
        timeout=40,
    )
    print('login', email, response.status_code)
    response.raise_for_status()
    session.cookies.clear()
    session.headers['Authorization'] = 'Bearer ' + response.headers['set-auth-token']
    return session


def show(label, response, limit=500):
    print(label, response.status_code, response.text[:limit].replace('\n', ' '))
    return response


def main():
    core = 'http://127.0.0.1:13001/main/api'
    studio = 'http://127.0.0.1:13000/main/api'
    anon = requests.Session()
    anon.trust_env = False

    show('studio-health', anon.get('http://127.0.0.1:13000/main/api/healthz', timeout=20))
    show('core-health', anon.get('http://127.0.0.1:13001/main/api/healthz', timeout=20))
    show('gitea-health', anon.get('http://127.0.0.1:13002/api/healthz', timeout=20), 200)
    show('anon-core-users', anon.get(f'{core}/users', timeout=20), 200)

    core_s = login(core, 'admin@core.local', ENV['CORE_PASSWORD'])
    studio_s = login(studio, 'admin@studio.local', ENV['STUDIO_PASSWORD'])

    plugins = show('core-plugins', core_s.get(f'{core}/plugins', timeout=40), 2000)
    if plugins.ok:
        data = plugins.json().get('data') or []
        names = [item.get('name') or item.get('packageName') or item.get('id') for item in data]
        print('plugin-count', len(data), names)

    users = show('core-users', core_s.get(f'{core}/users', timeout=40), 400)
    roles = core_s.get(f'{core}/roles', timeout=40)
    show('core-roles', roles, 400)

    spaces = show('knowledge-spaces', core_s.get(f'{core}/knowledge/spaces', timeout=40), 400)
    search = show(
        'knowledge-search',
        core_s.get(f'{core}/knowledge/search', params={'q': 'nocobase-kb-accept'}, timeout=40),
        600,
    )
    docs = show(
        'knowledge-docs',
        core_s.get(f'{core}/knowledge/docs', params={'scope': 'default', 'scopeId': ''}, timeout=40),
        600,
    )

    files = show('core-files', core_s.get(f'{core}/files', timeout=40), 400)

    key = core_s.post(
        f'{core}/apiKeys',
        headers={'Idempotency-Key': str(uuid.uuid4())},
        json={
            'name': 'accept-final-' + uuid.uuid4().hex[:6],
            'expiresInDays': 1,
            'permissions': {
                'grants': [{'resource': 'users', 'actions': [{'action': 'view'}]}],
            },
        },
        timeout=40,
    )
    show('create-scoped-key', key, 300)
    if key.ok:
        token = (key.json().get('data') or {}).get('token') or (key.json().get('data') or {}).get('key')
        if token:
            scoped = requests.Session()
            scoped.trust_env = False
            scoped.headers['Authorization'] = 'Bearer ' + token
            show('scoped-users', scoped.get(f'{core}/users', timeout=20), 200)
            show('scoped-create-key', scoped.post(
                f'{core}/apiKeys',
                headers={'Idempotency-Key': str(uuid.uuid4())},
                json={'name': 'should-fail', 'expiresInDays': 1},
                timeout=20,
            ), 200)

    show('studio-projects', studio_s.get(f'{studio}/projects', timeout=40), 500)
    show('studio-git', studio_s.get(f'{studio}/git/connections', timeout=40), 400)
    runtimes = studio_s.get(f'{studio}/runtimes', timeout=40)
    if not runtimes.ok:
        runtimes = studio_s.get(f'{studio}/agent/runtimes', timeout=40)
    show('studio-runtimes', runtimes, 800)
    agents = studio_s.get(f'{studio}/agents', timeout=40)
    show('studio-agents', agents, 500)

    git_auth = (ENV.get('GIT_PASSWORD') and 'nbowner')
    gitea = requests.Session()
    gitea.trust_env = False
    repo = gitea.get(
        'http://127.0.0.1:13002/api/v1/repos/nbowner/core-app',
        auth=('nbowner', ENV['GIT_PASSWORD']),
        timeout=20,
    )
    show('gitea-repo', repo, 500)
    contents = gitea.get(
        'http://127.0.0.1:13002/api/v1/repos/nbowner/core-app/contents',
        auth=('nbowner', ENV['GIT_PASSWORD']),
        timeout=20,
    )
    show('gitea-contents', contents, 400)

    for host in ('192.168.1.22', '192.168.0.204'):
        for port, name in ((13000, 'studio'), (13001, 'core')):
            try:
                response = anon.get(f'http://{host}:{port}/main/api/healthz', timeout=8)
                print('lan', host, name, response.status_code, response.text[:80])
            except Exception as error:
                print('lan', host, name, 'FAIL', error)


if __name__ == '__main__':
    main()
