from pathlib import Path
import json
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

docs = session.get(f'{BASE}/swagger', timeout=40)
print('swagger', docs.status_code, docs.headers.get('content-type'))
payload = docs.json() if docs.headers.get('content-type', '').startswith('application/json') else {}
paths = sorted((payload.get('paths') or {}).keys())
print('path-count', len(paths))
for path in paths:
    if any(token in path.lower() for token in ['file', 'plugin', 'foundation', 'apikey', 'knowledge', 'upload']):
        print(path, list((payload['paths'][path] or {}).keys()))

spaces = session.get(f'{BASE}/knowledge/spaces', params={'scope': 'default', 'scopeId': ''}, timeout=40)
print('spaces', spaces.status_code, spaces.text[:400])
