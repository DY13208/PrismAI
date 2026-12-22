
import os, sqlite3
for root, dirs, files in os.walk("/data"):
    for name in files:
        if name.endswith(".db"):
            print("db", os.path.join(root, name))
print("listing", os.listdir("/data"))
print("gitea", os.listdir("/data/gitea") if os.path.isdir("/data/gitea") else None)
