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
print('login', login.status_code)
login.raise_for_status()
session.cookies.clear()
session.headers['Authorization'] = 'Bearer ' + login.headers['set-auth-token']

storage = session.get(f'{BASE}/file/storage', timeout=40)
print('storage', storage.status_code, storage.text[:400])
instances = session.get(f'{BASE}/knowledge/indexingInstances', timeout=40)
print('instances', instances.status_code, instances.text[:400])
status = session.get(f'{BASE}/knowledge/indexingSettings/status', timeout=40)
print('index-status', status.status_code, status.text[:300])
search = session.get(f'{BASE}/knowledge/search', params={'q': 'nocobase-kb-accept'}, timeout=40)
print('search', search.status_code, search.text[:180])

upload = session.post(
    f'{BASE}/knowledge/docs/upload',
    headers={'Idempotency-Key': str(uuid.uuid4())},
    data={'scope': 'default', 'scopeId': '', 'title': 'MinIO验收附件'},
    files={'file': ('minio-accept.txt', b'nocobase minio acceptance\n', 'text/plain')},
    timeout=40,
)
print('upload', upload.status_code, upload.text[:300])
if upload.ok:
    doc_id = (upload.json().get('data') or {}).get('id')
    download = session.get(f'{BASE}/knowledge/docs/{doc_id}/file', timeout=40)
    print('download', download.status_code, download.content[:80])
