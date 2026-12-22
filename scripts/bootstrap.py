import secrets,subprocess,pathlib,yaml
P=pathlib.Path
key=lambda:secrets.token_hex(24)
pwd={'STUDIO_PASSWORD':key(),'CORE_PASSWORD':key(),'GIT_PASSWORD':key(),'BACKUP_PASSWORD':key()}
for name in ['studio','core']:
 pw=key()
 subprocess.run(['docker','exec','-i','nocobase-local-postgres-1','psql','-U','nocobase','-v','ON_ERROR_STOP=1'],input=f"CREATE ROLE {name} LOGIN PASSWORD '{pw}'; CREATE DATABASE {name} OWNER {name}; REVOKE CONNECT ON DATABASE {name} FROM PUBLIC; GRANT CONNECT ON DATABASE {name} TO {name};".encode(),check=True)
 c=yaml.safe_load(P('config/studio.example.yml' if name=='studio' else 'apps/core-app/config.example.yml').read_text(encoding='utf8'))
 c['secrets']['keys'][0]['key']=secrets.token_hex(32)
 c['users']['initialAdmin'].update(email='admin@'+name+'.local',password=pwd[name.upper()+'_PASSWORD'])
 c['auth']['emailAndPassword']['autoSignIn']=False
 c['database']['connections']['main'].update(dialect='postgres',host='postgres',port=5432,database=name,username=name,password=pw)
 c['i18n']={'defaultLocale':'zh-CN'}
 P('config/'+name+'.yml').write_text(yaml.safe_dump(c,sort_keys=False),encoding='utf8')
P('.env').write_text(''.join(k+'='+v+'\n' for k,v in pwd.items()))
P('.env.example').write_text(''.join(k+'=\n' for k in pwd))
