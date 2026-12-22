from pathlib import Path
import requests,uuid
env=dict(i.split('=',1) for i in Path('.env').read_text().splitlines() if '=' in i)
def api(name='studio',key=False):
 base='http://127.0.0.1:'+('13000' if name=='studio' else '13001')+'/main/api'
 s=requests.Session();s.trust_env=False
 r=s.post(base+'/auth/sign-in/email',json=dict(email='admin@'+name+'.local',password=env[name.upper()+'_PASSWORD']))
 print(name,'login',r.status_code)
 if not r.ok: print(r.text[:120]);r.raise_for_status()
 s.cookies.clear();s.headers['Authorization']='Bearer '+r.headers['set-auth-token']
 def call(method,path,data=None):
  r=s.request(method,base+path,json=data,headers={'Idempotency-Key':str(uuid.uuid4())},timeout=40)
  print(method,path,r.status_code)
  if not r.ok:print(r.text[:230]);r.raise_for_status()
  return r.json().get('data')
 if key:
  k=call('POST','/apiKeys',dict(name='Platform acceptance '+str(uuid.uuid4())[:6],expiresInDays=1,scope=None))
  s.cookies.clear();del s.headers['Authorization'];s.headers['x-api-key']=k['secret']
 return call,s,base
if __name__=='__main__':
 c,s,b=api()
 c('GET','/users')
 r=c('POST','/agents/runners/registrationTokens',dict(trust='ownerOnly'))
 Path('runners/token').write_text(r['token'])
 g=requests.Session();g.trust_env=False;g.auth=('nbowner',env['GIT_PASSWORD'])
 u='http://127.0.0.1:13002/api/v1'
 print('git',g.get(u+'/user').status_code)
 r=g.post(u+'/user/repos',json=dict(name='core-app',private=True,default_branch='main'));print('repo',r.status_code)
 r=g.post(u+'/users/nbowner/tokens',json=dict(name='studio-'+uuid.uuid4().hex[:6],scopes=['write:user','write:organization','write:repository','write:issue']));print('token',r.status_code)
 if r.ok:
  x=c('POST','/git/connections',dict(provider='gitea',kind='token',name='Gitea',webUrl='http://gitea:3000',token=r.json()['sha1']))
  print(x['id'])



