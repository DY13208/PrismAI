from pathlib import Path
import json
import uuid
import requests

ROOT = Path(__file__).resolve().parents[1]
ENV = dict(line.split('=', 1) for line in (ROOT / '.env').read_text().splitlines() if '=' in line)
BASE = 'http://127.0.0.1:13001/main/api'

session = requests.Session()
session.trust_env = False
login = session.post(
    f'{BASE}/auth/sign-in/email',
    json={'email': 'admin@core.local', 'password': ENV['CORE_PASSWORD']},
    timeout=40,
)
login.raise_for_status()
session.cookies.clear()
session.headers['Authorization'] = 'Bearer ' + login.headers['set-auth-token']

swagger = session.get(f'{BASE}/swagger', timeout=40).json()
print('upload-like paths:')
for path in sorted(swagger['paths']):
    if any(token in path.lower() for token in ['upload', 'attach', 'download', 'content']):
        print(path, list(swagger['paths'][path]))

schema = swagger['paths']['/api/apiKeys']['post']
print('requestBody', json.dumps(schema.get('requestBody'), ensure_ascii=False)[:1500])

upload = session.post(
    f'{BASE}/knowledge/docs/upload',
    headers={'Idempotency-Key': str(uuid.uuid4())},
    data={'scope': 'default', 'scopeId': '', 'title': '验收附件'},
    files={'file': ('accept.txt', b'nocobase file upload acceptance\n', 'text/plain')},
    timeout=40,
)
print('kb-upload', upload.status_code, upload.text[:500])
if upload.ok:
    doc = upload.json().get('data') or {}
    doc_id = doc.get('id')
    download = session.get(f'{BASE}/knowledge/docs/{doc_id}/file', timeout=40)
    print('kb-download', download.status_code, download.headers.get('content-type'), download.content[:80])

key = session.post(
    f'{BASE}/apiKeys',
    headers={'Idempotency-Key': str(uuid.uuid4())},
    json={
        'name': 'core-accept-' + uuid.uuid4().hex[:6],
        'expiresInDays': 1,
        'permissions': [
            {
                'resource': {'type': 'database.collection', 'id': 'user'},
                'actions': ['read'],
            }
        ],
    },
    timeout=40,
)
print('apikey', key.status_code, key.text[:400])
if key.ok:
    secret = (key.json().get('data') or {}).get('secret')
    keyed = requests.Session()
    keyed.trust_env = False
    users = keyed.get(f'{BASE}/users', headers={'x-api-key': secret}, timeout=40)
    print('apikey-users', users.status_code, users.text[:200])
    denied = keyed.post(
        f'{BASE}/users',
        headers={'x-api-key': secret, 'Idempotency-Key': str(uuid.uuid4())},
        json={'email': 'nobody@example.com'},
        timeout=40,
    )
    print('apikey-create-user', denied.status_code, denied.text[:200])
