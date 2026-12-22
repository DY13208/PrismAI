from pathlib import Path
import subprocess
from urllib.parse import quote

ROOT = Path(__file__).resolve().parents[1]
ENV = dict(line.split('=', 1) for line in (ROOT / '.env').read_text().splitlines() if '=' in line)
url = 'http://nbowner:{password}@127.0.0.1:13002/nbowner/core-app.git'.format(
    password=quote(ENV['GIT_PASSWORD'], safe=''),
)
result = subprocess.run(
    ['git', '-C', str(ROOT / 'apps' / 'core-app'), 'push', url, 'main'],
    check=False,
    capture_output=True,
    text=True,
)
print('push', result.returncode)
print((result.stdout or '')[-400])
print((result.stderr or '')[-400])
raise SystemExit(result.returncode)
