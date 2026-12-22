from pathlib import Path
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

created = session.post(
    f'{BASE}/apiKeys',
    headers={'Idempotency-Key': str(uuid.uuid4())},
    json={
        'name': 'core-accept-' + uuid.uuid4().hex[:6],
        'expiresInDays': 1,
        'permissions': {
            'grants': [
                {
                    'resource': {'type': 'resource', 'id': 'users'},
                    'actions': [{'action': 'view'}],
                }
            ]
        },
    },
    timeout=40,
)
print('create', created.status_code, created.text[:200])
created.raise_for_status()
secret = created.json()['data']['secret']
keyed = requests.Session()
keyed.trust_env = False
users = keyed.get(f'{BASE}/users', headers={'x-api-key': secret}, timeout=40)
print('users', users.status_code, users.text[:180])
plugins = keyed.get(f'{BASE}/foundation/plugins', headers={'x-api-key': secret}, timeout=40)
print('plugins-denied', plugins.status_code, plugins.text[:160])
anon = requests.Session()
anon.trust_env = False
noauth = anon.get(f'{BASE}/users', timeout=40)
print('anon-users', noauth.status_code)
