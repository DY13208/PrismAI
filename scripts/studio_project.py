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

swagger = session.get(f'{BASE}/swagger', timeout=40)
print('swagger', swagger.status_code)
paths = swagger.json().get('paths') or {}
for path in sorted(paths):
    if 'project' in path.lower() or path.startswith('/api/git'):
        print(path, list(paths[path]))

projects = session.get(f'{BASE}/projects', timeout=40)
print('projects', projects.status_code, projects.text[:300])
