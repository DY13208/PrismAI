import time
import requests

session = requests.Session()
session.trust_env = False
for _ in range(40):
    try:
        response = session.get('http://127.0.0.1:13001/main/api/healthz', timeout=5)
        print('health', response.status_code, response.text[:80])
        if response.ok:
            raise SystemExit(0)
    except Exception as error:
        print('wait', error)
    time.sleep(3)
raise SystemExit('core not healthy')
