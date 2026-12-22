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

swagger = session.get(f'{BASE}/swagger', timeout=40).json()
for path, methods in sorted((swagger.get('paths') or {}).items()):
    if path.startswith('/api/agents') and 'post' in methods and '{' not in path:
        print(path, methods['post'].get('summary') or methods['post'].get('operationId'))

for path in [
    '/agents',
    '/agents/available',
    '/agents/availableModels',
    '/agents/runners',
    '/agents/chatAgents',
]:
    response = session.get(f'{BASE}{path}', timeout=40)
    print('GET', path, response.status_code, response.text[:350].replace('\n', ' '))
