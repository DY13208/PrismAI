import subprocess
from pathlib import Path

script = r'''
import os, sqlite3
for root, dirs, files in os.walk("/data"):
    for name in files:
        if name.endswith(".db"):
            print("db", os.path.join(root, name))
print("listing", os.listdir("/data"))
print("gitea", os.listdir("/data/gitea") if os.path.isdir("/data/gitea") else None)
'''
Path(r'D:\project\nocobase-platform\scripts\_gitea_walk.py').write_text(script, encoding='utf-8')
subprocess.run(['docker', 'cp', r'D:\project\nocobase-platform\scripts\_gitea_walk.py', 'nocobase-platform-gitea-1:/tmp/walk.py'], check=True)
subprocess.run(['docker', 'exec', 'nocobase-platform-gitea-1', 'python3', '/tmp/walk.py'], check=False)
