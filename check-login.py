from scripts.access import *
s=requests.Session();s.trust_env=False
u='http://127.0.0.1:13000'
b=u+'/main/_sso'
h={'Origin':u,'X-Portal':'1'}
def signin():
 r=s.post('http://127.0.0.1:13001/main/api/auth/sign-in/email',json=dict(email='admin@core.local',password=env['CORE_PASSWORD']))
 assert r.ok
def link():
 r=s.post(b,headers=h);print('link',r.status_code,[c.name for c in s.cookies]);return r
def check():
 r=s.get(u+'/main/api/auth/get-session'); print('studio',r.status_code,bool(r.ok and (r.json() or {}).get('user',{}).get('id')=='94382f7e-c90a-4220-b1c6-667f548d4400'))
 r=s.get('http://127.0.0.1:13003/api/orgs');print('Grist',r.status_code)
if __name__=='__main__':
 print('anonymous',s.post(b,headers=h).status_code)
 signin();link();check()
 print('logout',s.post(b+'/logout',headers=h).status_code);check()
