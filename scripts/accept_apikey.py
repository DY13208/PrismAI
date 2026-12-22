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

response = session.post(
    f'{BASE}/apiKeys',
    headers={'Idempotency-Key': str(uuid.uuid4())},
    json={
        'name': 'core-accept-' + uuid.uuid4().hex[:6],
        'expiresInDays': 1,
        'permissions': {
            'grants': [
                {
                    'resource': {'type': 'database.collection', 'id': 'user'},
                    'actions': [{'action': 'read'}],
                }
            ]
        },
    },
    timeout=40,
)
print('apikey', response.status_code, response.text[:400])
response.raise_for_status()
secret = (response.json().get('data') or {}).get('secret')
keyed = requests.Session()
keyed.trust_env = False
users = keyed.get(f'{BASE}/users', headers={'x-api-key': secret}, timeout=40)
print('apikey-users', users.status_code, users.text[:180])
denied = keyed.post(
    f'{BASE}/apiKeys',
    headers={'x-api-key': secret, 'Idempotency-Key': str(uuid.uuid4())},
    json={'name': 'should-fail', 'expiresInDays': 1, 'permissions': {'grants': []}},
    timeout=40,
)
print('apikey-create-denied', denied.status_code, denied.text[:180])
