from pathlib import Path
import subprocess
import requests

ROOT = Path(__file__).resolve().parents[1]
ENV = dict(line.split('=', 1) for line in (ROOT / '.env').read_text().splitlines() if '=' in line)

print('recreate core')
subprocess.run(['docker', 'compose', 'up', '-d', '--force-recreate', 'core'], cwd=ROOT, check=True)
subprocess.run(['docker', 'compose', 'ps', 'core'], cwd=ROOT, check=True)

session = requests.Session()
session.trust_env = False
# wait via health
import time
for _ in range(30):
    try:
        health = session.get('http://127.0.0.1:13001/main/api/healthz', timeout=5)
        if health.ok:
            break
    except Exception:
        pass
    time.sleep(2)
else:
    raise SystemExit('core did not become healthy')

login = session.post(
    'http://127.0.0.1:13001/main/api/auth/sign-in/email',
    json={'email': 'admin@core.local', 'password': ENV['CORE_PASSWORD']},
    timeout=40,
)
print('login-after-recreate', login.status_code)
session.cookies.clear()
session.headers['Authorization'] = 'Bearer ' + login.headers['set-auth-token']
search = session.get(
    'http://127.0.0.1:13001/main/api/knowledge/search',
    params={'q': 'nocobase-kb-accept'},
    timeout=40,
)
print('search-after-recreate', search.status_code, search.text[:300])
