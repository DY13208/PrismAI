from pathlib import Path
import subprocess
import time
import uuid
import requests

ROOT = Path(__file__).resolve().parents[1]
ENV = dict(line.split('=', 1) for line in (ROOT / '.env').read_text().splitlines() if '=' in line)
BACKUP = sorted((ROOT / 'backups').iterdir())[-1]
print('using-backup', BACKUP)

session = requests.Session()
session.trust_env = False
login = session.post(
    'http://127.0.0.1:13001/main/api/auth/sign-in/email',
    json={'email': 'admin@core.local', 'password': ENV['CORE_PASSWORD']},
    timeout=40,
)
login.raise_for_status()
session.cookies.clear()
session.headers['Authorization'] = 'Bearer ' + login.headers['set-auth-token']
archived = session.post(
    'http://127.0.0.1:13001/main/api/knowledge/docs/404331528454147/archive',
    headers={'Idempotency-Key': str(uuid.uuid4())},
    timeout=40,
)
print('archive', archived.status_code, archived.text[:200])
search = session.get(
    'http://127.0.0.1:13001/main/api/knowledge/search',
    params={'q': 'nocobase-kb-accept'},
    timeout=40,
)
print('search-after-archive', search.status_code, search.text[:200])

subprocess.run(
    ['powershell', '-ExecutionPolicy', 'Bypass', '-File', str(ROOT / 'scripts' / 'restore.ps1'), str(BACKUP)],
    cwd=ROOT,
    check=True,
)

for _ in range(40):
    try:
        health = requests.get('http://127.0.0.1:13001/main/api/healthz', timeout=5)
        if health.ok:
            break
    except Exception:
        pass
    time.sleep(2)
else:
    raise SystemExit('core not healthy after restore')

session = requests.Session()
session.trust_env = False
login = session.post(
    'http://127.0.0.1:13001/main/api/auth/sign-in/email',
    json={'email': 'admin@core.local', 'password': ENV['CORE_PASSWORD']},
    timeout=40,
)
print('login-after-restore', login.status_code)
session.cookies.clear()
session.headers['Authorization'] = 'Bearer ' + login.headers['set-auth-token']
search = session.get(
    'http://127.0.0.1:13001/main/api/knowledge/search',
    params={'q': 'nocobase-kb-accept'},
    timeout=40,
)
print('search-after-restore', search.status_code, search.text[:300])
