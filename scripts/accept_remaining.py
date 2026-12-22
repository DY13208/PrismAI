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


def main():
    core = 'http://127.0.0.1:13001/main/api'
    studio = 'http://127.0.0.1:13000/main/api'
    core_s = login(core, 'admin@core.local', ENV['CORE_PASSWORD'])
    studio_s = login(studio, 'admin@studio.local', ENV['STUDIO_PASSWORD'])

    plugins = core_s.get(f'{core}/foundation/plugins', timeout=40)
    print('plugins', plugins.status_code)
    if plugins.ok:
        data = plugins.json().get('data') or []
        print('plugin-count', len(data))
        for item in data:
            print(
                '-',
                item.get('packageName') or item.get('name'),
                item.get('version'),
                item.get('state') or item.get('status') or item.get('enabled'),
            )

    spaces = core_s.get(
        f'{core}/knowledge/spaces',
        params={'scope': 'default', 'scopeId': ''},
        timeout=40,
    )
    print('spaces', spaces.status_code, spaces.text[:300])

    storage = core_s.get(f'{core}/file/storage', timeout=40)
    print('storage', storage.status_code, storage.text[:300])

    upload = core_s.post(
        f'{core}/knowledge/docs/upload',
        headers={'Idempotency-Key': str(uuid.uuid4())},
        data={'scope': 'default', 'scopeId': '', 'title': '验收附件'},
        files={'file': ('accept.txt', b'nocobase file upload acceptance\n', 'text/plain')},
        timeout=40,
    )
    print('kb-upload', upload.status_code, upload.text[:400])
    if upload.ok:
        doc = upload.json().get('data') or {}
        doc_id = doc.get('id')
        download = core_s.get(f'{core}/knowledge/docs/{doc_id}/file', timeout=40)
        print('kb-download', download.status_code, download.headers.get('content-type'), download.content[:80])

    swagger = core_s.get(f'{core}/swagger', timeout=40).json()
    print('core-path-count', len(swagger.get('paths') or {}))
    key_schema = swagger['paths']['/api/apiKeys']['post']
    print('apikey-schema', json.dumps(key_schema.get('requestBody'), ensure_ascii=False)[:800])

    grantable = core_s.get(f'{core}/apiKeys/grantable', timeout=40)
    print('grantable', grantable.status_code, grantable.text[:400])

    studio_swagger = studio_s.get(f'{studio}/swagger', timeout=40).json()
    print('studio-runtime-paths:')
    for path in sorted(studio_swagger.get('paths') or {}):
        if any(token in path.lower() for token in ['runtime', 'runner', 'agent', 'coding']):
            print(path, list(studio_swagger['paths'][path]))

    gitea = requests.Session()
    gitea.trust_env = False
    repo = gitea.get(
        'http://127.0.0.1:13002/api/v1/repos/nbowner/core-app',
        auth=('nbowner', ENV['GIT_PASSWORD']),
        timeout=20,
    )
    payload = repo.json() if repo.ok else {}
    print('gitea-empty', payload.get('empty'), 'default', payload.get('default_branch'), 'private', payload.get('private'))
    contents = gitea.get(
        'http://127.0.0.1:13002/api/v1/repos/nbowner/core-app/contents',
        params={'ref': 'main'},
        auth=('nbowner', ENV['GIT_PASSWORD']),
        timeout=20,
    )
    names = [item.get('name') for item in (contents.json() if contents.ok else [])][:12]
    print('gitea-contents-ref-main', contents.status_code, names)

    project = studio_s.get(f'{studio}/projects/404332228902913', timeout=40)
    print('project-detail', project.status_code, project.text[:500])


if __name__ == '__main__':
    main()
