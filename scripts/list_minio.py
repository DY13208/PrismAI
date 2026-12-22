from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
ENV = dict(line.split('=', 1) for line in (ROOT / '.env').read_text().splitlines() if '=' in line)
subprocess.run(
    [
        'docker', 'exec', 'nocobase-platform-minio-1',
        'mc', 'alias', 'set', 'local', 'http://127.0.0.1:9000',
        ENV['MINIO_ROOT_USER'], ENV['MINIO_ROOT_PASSWORD'],
    ],
    check=True,
    capture_output=True,
    text=True,
)
listed = subprocess.run(
    ['docker', 'exec', 'nocobase-platform-minio-1', 'mc', 'ls', '--recursive', 'local/nocobase'],
    check=False,
    capture_output=True,
    text=True,
)
print('ls', listed.returncode)
print(listed.stdout[:1000] or listed.stderr[:400])
