from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
ENV = dict(line.split('=', 1) for line in (ROOT / '.env').read_text().splitlines() if '=' in line)
user = ENV['MINIO_ROOT_USER']
password = ENV['MINIO_ROOT_PASSWORD']

alias = subprocess.run(
    [
        'docker', 'exec', 'nocobase-platform-minio-1',
        'mc', 'alias', 'set', 'local', 'http://127.0.0.1:9000', user, password,
    ],
    check=False,
    capture_output=True,
    text=True,
)
print('alias', alias.returncode)
if alias.returncode != 0:
    print(alias.stderr[-300:])
    raise SystemExit(alias.returncode)

bucket = subprocess.run(
    ['docker', 'exec', 'nocobase-platform-minio-1', 'mc', 'mb', '--ignore-existing', 'local/nocobase'],
    check=False,
    capture_output=True,
    text=True,
)
print('bucket', bucket.returncode, (bucket.stdout or bucket.stderr).strip()[:200])
if bucket.returncode != 0:
    raise SystemExit(bucket.returncode)

core_yml = ROOT / 'config' / 'core.yml'
text = core_yml.read_text(encoding='utf-8')
drive_block = f'''drive:
  default: minio
  disks:
    local:
      driver: fs
      location: storage/files
      visibility: private
      maxFileSizeMb: 20
    minio:
      driver: s3
      bucket: nocobase
      region: us-east-1
      endpoint: http://minio:9000
      forcePathStyle: true
      visibility: private
      maxFileSizeMb: 20
      credentials:
        accessKeyId: {user}
        secretAccessKey: {password}
'''
knowledge_block = '''knowledge:
  disk: minio
  indexing:
    local:
      name: Local semantic index
      type: sqlite-vec
      file: knowledge/vectors.sqlite
'''

if 'drive:\n' in text:
    start = text.index('drive:\n')
    end = text.index('releases:\n')
    text = text[:start] + drive_block + text[end:]
else:
    text = text.replace('releases:\n', drive_block + 'releases:\n', 1)

if 'knowledge:\n' not in text:
    text = text.replace('releases:\n', knowledge_block + 'releases:\n', 1)

core_yml.write_text(text, encoding='utf-8')
print('core.yml updated')
