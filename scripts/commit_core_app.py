import subprocess
from pathlib import Path

repo = Path(r'D:\project\nocobase-platform\apps\core-app')
files = [
    '.gitignore',
    'client/plugins.ts',
    'package.json',
    'pnpm-lock.yaml',
    'server/config/index.ts',
    'server/config/knowledge.ts',
    'server/plugins.ts',
    'server/providers/index.ts',
    'server/providers/projects-access.ts',
    'server/providers/releases-access.ts',
]
subprocess.run(['git', '-C', str(repo), 'add', *files], check=True)
message = Path(r'D:\project\nocobase-platform\scripts\commit-msg.txt')
message.write_text(
    'Register projects, releases, agent sessions, and knowledge indexing for the platform Core app.\n',
    encoding='utf-8',
)
result = subprocess.run(
    ['git', '-C', str(repo), 'commit', '-F', str(message)],
    check=False,
    capture_output=True,
    text=True,
)
print(result.stdout)
print(result.stderr)
raise SystemExit(result.returncode)
