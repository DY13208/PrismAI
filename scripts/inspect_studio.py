from pathlib import Path
import json
import requests

ROOT = Path(__file__).resolve().parents[1]
ENV = dict(line.split('=', 1) for line in (ROOT / '.env').read_text().splitlines() if '=' in line)
BASE = 'http://127.0.0.1:13000/main/api'

session = requests.Session()
session.trust_env = False
login = session.post(
    f'{BASE}/auth/sign-in/email',
    json={'email': 'admin@studio.local', 'password': ENV['STUDIO_PASSWORD']},
    timeout=40,
)
login.raise_for_status()
session.cookies.clear()
session.headers['Authorization'] = 'Bearer ' + login.headers['set-auth-token']

for path in [
    '/agents/runners',
    '/agentSessions/computers',
    '/agents',
    '/agents/available',
    '/agents/skills',
    '/foundation/plugins',
]:
    response = session.get(f'{BASE}{path}', timeout=40)
    print(path, response.status_code, response.text[:700].replace('\n', ' '))
