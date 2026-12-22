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

for path in [
    '/knowledge/indexingSettings',
    '/knowledge/indexingSettings/status',
    '/knowledge/indexingInstances',
]:
    response = session.get(f'{BASE}{path}', timeout=40)
    print(path, response.status_code, response.text[:700].replace('\n', ' '))

swagger = session.get(f'{BASE}/swagger', timeout=40).json()
print('put-schema', json.dumps(swagger['paths']['/api/knowledge/indexingSettings']['put'].get('requestBody'), ensure_ascii=False)[:1200])
print('mcp paths:')
for path in sorted(swagger.get('paths') or {}):
    if 'mcp' in path.lower():
        print(path)
