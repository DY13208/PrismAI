from pathlib import Path
import requests,io
env=dict(l.split('=',1) for l in Path('.env').read_text().splitlines() if '=' in l)
s=requests.Session();s.trust_env=False;s.headers['X-Requested-With']='XMLHttpRequest'
base='http://127.0.0.1:13003/api'
origin='http://127.0.0.1:13000'
headers={'Origin':origin,'X-Portal':'1'}
s.post('http://127.0.0.1:13001/main/api/auth/sign-in/email',json={'email':'admin@core.local','password':env['CORE_PASSWORD']}).raise_for_status()
s.post(origin+'/main/_sso',headers=headers).raise_for_status()
def check(filename,content):
 w=s.get(base+'/orgs/current/workspaces').json()[0]
 r=s.post(base+'/workspaces/'+str(w['id'])+'/import',files={'upload':(filename,content)},timeout=60)
 print(filename,r.status_code,r.text[:100]);r.raise_for_status()
 doc=r.json();url=base+'/docs/'+(doc if isinstance(doc,str) else doc['id'])
 table=s.get(url+'/tables').json()['tables'][0]['id']
 rows=s.get(url+'/tables/'+table+'/records').json()['records']
 print(rows[:1]);assert 'DEMO-01' in str(rows) and '42' in str(rows)
 result=s.delete(url);result.raise_for_status();print('removed fixture',result.status_code)
check('PortalCheck.csv',b'SKU,Quantity\nDEMO-01,42\n')
from openpyxl import Workbook
book=Workbook();book.active.append(['SKU','Quantity']);book.active.append(['DEMO-01',42]);data=io.BytesIO();book.save(data)
check('PortalCheck.xlsx',data.getvalue())

s.post(origin+'/main/_sso/logout',headers=headers).raise_for_status()
