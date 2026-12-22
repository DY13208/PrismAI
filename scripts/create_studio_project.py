from pathlib import Path
import json
import uuid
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

body = {
    'name': 'Core App',
    'codeLocation': 'existingRepo',
    'existingRepo': {
        'connectionId': '31d298f4-e378-4191-bc40-1f062261b647',
        'repoId': '1',
        'fullName': 'nbowner/core-app',
        'cloneUrl': 'http://gitea:3000/nbowner/core-app.git',
        'defaultBranch': 'main',
        'init': {'method': 'empty'},
    },
}
created = session.post(
    f'{BASE}/projectSetups',
    headers={'Idempotency-Key': str(uuid.uuid4())},
    json=body,
    timeout=60,
)
print('create', created.status_code, created.text[:1200])
projects = session.get(f'{BASE}/projects', timeout=40)
print('projects', projects.status_code, projects.text[:600])
