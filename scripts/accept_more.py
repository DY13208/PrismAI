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

plugins = session.get(f'{BASE}/foundation/plugins', timeout=40)
print('plugins', plugins.status_code)
if plugins.ok:
    data = plugins.json().get('data') or []
    for item in data:
        print('-', item.get('packageName') or item.get('name'), item.get('version'), item.get('state') or item.get('status'))

storage = session.get(f'{BASE}/file/storage', timeout=40)
print('storage', storage.status_code, storage.text[:300])

grantable = session.get(f'{BASE}/apiKeys/grantable', timeout=40)
print('grantable', grantable.status_code, grantable.text[:500])
scope = session.get(f'{BASE}/apiKeys/scopeOptions', timeout=40)
print('scopeOptions', scope.status_code, scope.text[:500])

swagger = session.get(f'{BASE}/swagger', timeout=40).json()
print('apiKeys post', json.dumps(swagger['paths']['/api/apiKeys']['post'], ensure_ascii=False)[:1200])
print('file routes:')
for path, methods in swagger['paths'].items():
    if path.startswith('/api/file'):
        print(path, list(methods))
