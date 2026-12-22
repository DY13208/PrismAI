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
    f'{BASE}/projects',
    headers={'Idempotency-Key': str(uuid.uuid4())},
    json={'name': '平台验收项目', 'visibility': 'everyone'},
    timeout=40,
)
print('create', created.status_code, created.text[:300])
listed = session.get(f'{BASE}/projects', timeout=40)
print('list', listed.status_code, listed.text[:300])
