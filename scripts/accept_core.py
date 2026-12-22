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


def call(session, method, url, **kwargs):
    headers = kwargs.pop('headers', {})
    headers.setdefault('Idempotency-Key', str(uuid.uuid4()))
    response = session.request(method, url, headers=headers, timeout=40, **kwargs)
    print(method, url, response.status_code)
    if not response.ok:
        print(response.text[:400])
    return response


def main():
    core = 'http://127.0.0.1:13001/main/api'
    studio = 'http://127.0.0.1:13000/main/api'
    session = login(core, 'admin@core.local', ENV['CORE_PASSWORD'])

    users = call(session, 'GET', f'{core}/users')
    print('users', users.json().get('meta') or len(users.json().get('data') or []))

    plugins = call(session, 'GET', f'{core}/plugins')
    if plugins.ok:
        data = plugins.json().get('data') or plugins.json()
        print('plugins', json.dumps(data, ensure_ascii=False)[:800])

    spaces = call(session, 'GET', f'{core}/knowledge/spaces')
    print('spaces', spaces.text[:400])

    created = call(
        session,
        'POST',
        f'{core}/knowledge/docs',
        json={
            'scope': 'default',
            'scopeId': '',
            'kind': 'article',
            'title': '平台验收文档',
            'content': 'NocoBase 3 知识库验收：全文检索关键字 nocobase-kb-accept',
        },
    )
    print('create-doc', created.text[:500])
    doc_id = None
    if created.ok:
        payload = created.json().get('data') or created.json()
        doc_id = payload.get('id')

    search = call(session, 'GET', f'{core}/knowledge/search', params={'q': 'nocobase-kb-accept'})
    print('search', search.text[:500])

    files = call(session, 'GET', f'{core}/files')
    print('files', files.text[:200])

    key = call(
        session,
        'POST',
        f'{core}/apiKeys',
        json={'name': 'core-accept-' + uuid.uuid4().hex[:6], 'expiresInDays': 1},
    )
    print('apikey-create', key.status_code)
    if key.ok:
        secret = (key.json().get('data') or {}).get('secret')
        keyed = requests.Session()
        keyed.trust_env = False
        keyed.headers['x-api-key'] = secret
        me = keyed.get(f'{core}/users', timeout=40)
        print('apikey-users', me.status_code, me.text[:200])

    studio_session = login(studio, 'admin@studio.local', ENV['STUDIO_PASSWORD'])
    runners = call(studio_session, 'GET', f'{studio}/agents/runners')
    print('runners', runners.text[:500])


if __name__ == '__main__':
    main()
