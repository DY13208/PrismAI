from pathlib import Path
import requests

ROOT = Path(__file__).resolve().parents[1]
ENV = dict(line.split('=', 1) for line in (ROOT / '.env').read_text().splitlines() if '=' in line)
auth = ('nbowner', ENV['GIT_PASSWORD'])
base = 'http://127.0.0.1:13002/api/v1/repos/nbowner/core-app'
session = requests.Session()
session.trust_env = False
repo = session.get(base, auth=auth, timeout=20)
payload = repo.json() if repo.ok else {}
print('repo', repo.status_code, 'empty', payload.get('empty'), 'branch', payload.get('default_branch'))
contents = session.get(base + '/contents', params={'ref': 'main'}, auth=auth, timeout=20)
names = [item.get('name') for item in (contents.json() if contents.ok else [])][:8]
print('contents', contents.status_code, names)
