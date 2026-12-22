from pathlib import Path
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
print('login', login.status_code)
login.raise_for_status()
session.cookies.clear()
session.headers['Authorization'] = 'Bearer ' + login.headers['set-auth-token']

plugins = session.get(f'{BASE}/foundation/plugins', timeout=40)
print('plugins', plugins.status_code)
for item in plugins.json().get('data') or []:
    print('-', item.get('packageName') or item.get('name'), item.get('version'), item.get('state') or item.get('status'))

search = session.get(f'{BASE}/knowledge/search', params={'q': 'nocobase-kb-accept'}, timeout=40)
print('knowledge', search.status_code, search.text[:220])

for path in ['/projects', '/projects/me', '/releases/me', '/agentSessions/computers']:
    response = session.get(f'{BASE}{path}', timeout=40)
    print(path, response.status_code, response.text[:240].replace('\n', ' '))
