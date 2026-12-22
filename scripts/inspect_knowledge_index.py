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

swagger = session.get(f'{BASE}/swagger', timeout=40).json()
for path, methods in sorted((swagger.get('paths') or {}).items()):
    if 'knowledge' in path and any(token in path for token in ['index', 'search', 'chunk']):
        print(path, list(methods))

indexing = session.get(
    f'{BASE}/knowledge/indexing',
    params={'scope': 'default', 'scopeId': ''},
    timeout=40,
)
print('indexing', indexing.status_code, indexing.text[:500])

search = session.get(
    f'{BASE}/knowledge/search',
    params={'q': 'nocobase-kb-accept', 'mode': 'semantic'},
    timeout=40,
)
print('semantic-search', search.status_code, search.text[:400])
