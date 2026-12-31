// Tests one account for the platform and Gitea on the running stack: node scripts/prism-account-smoke.mjs
// Creates a person and a repository and removes both again. Needs git, docker for the clean-up, and CORE_PASSWORD in .env to be current.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
const env=Object.fromEntries(fs.readFileSync(new URL('../.env',import.meta.url),'utf8').split(/\r?\n/).filter(l=>/^\w+=/.test(l)).map(l=>[l.slice(0,l.indexOf('=')),l.slice(l.indexOf('=')+1).trim()]))
const host=env.PUBLIC_HOST||'127.0.0.1',core='http://'+host+':13001',git=env.GIT_URL||'http://'+host+':13002',api=core+'/main/api/'
const s=Date.now().toString(36),name='acct-'+s,personalName='personal-'+s,password='Test-'+s+'-pw1',mail='t'+s+'@smoke.invalid',username='t_'+s
const jar=()=>{const m=new Map();return {take(r){for(const c of r.headers.getSetCookie()){const [k,...v]=c.split(';')[0].split('=');/max-age=0/i.test(c)?m.delete(k):m.set(k,v.join('='))}return r},get header(){return [...m].map(([k,v])=>k+'='+v).join('; ')},m}}
async function call(j,url,{method='GET',body,headers={},form}={}){
 return j.take(await fetch(url,{method,redirect:'manual',headers:{...j.header?{cookie:j.header}:{},...body?{'content-type':'application/json'}:{},...url.startsWith(api+'users')&&method!=='GET'?{'idempotency-key':Date.now()+'.'+crypto.randomUUID()}:{},...headers},body:form?new URLSearchParams(form):body&&JSON.stringify(body)}))
}
const target=r=>new URL(r.headers.get('location'),r.url).href
const page={accept:'text/html'},origin={origin:core}
const login=async(j,who,pw)=>{const r=await call(j,api+'auth/sign-in/'+(who.includes('@')?'email':'username'),{method:'POST',headers:origin,body:{[who.includes('@')?'email':'username']:who,password:pw}});assert.equal(r.status,200,'sign in '+who)}
const run=(cwd,...a)=>spawnSync('git',['-c','credential.helper=','-c','http.proxy=','-c','user.name=t','-c','user.email=t@t',...a],{cwd,encoding:'utf8',env:{...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'never'}})
const as=(u,p)=>git.replace('://','://'+encodeURIComponent(u)+':'+encodeURIComponent(p)+'@')+'/prism/'+name+'.git'
const admin=jar(),prism=async(p,body)=>{const r=await call(admin,api+'prism/admin/'+p,{method:body?'POST':'GET',body,headers:{...origin,'x-prism':'1'}}),d=await r.json();assert(r.ok,p+' '+JSON.stringify(d));return d}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'prism-acct-'))
let id,repo,personalPath,failed
const step=t=>console.log('ok',t)
try{
 await login(admin,'admin@core.local',env.CORE_PASSWORD)
 const made=await call(admin,api+'users',{method:'POST',headers:origin,body:{name:'冒烟测试',username,email:mail,password}}),user=await made.json()
 assert(made.ok,JSON.stringify(user));id=(user.data||user).id;assert(id)
 const member=jar()
 await login(member,username,password)
 const first=await call(member,api+'prism/portal')
 assert.equal(first.status,200)
 assert.equal((await first.json()).role,'member')
 for(const method of ['GET','POST']){
  const res=await call(member,api+'prism/admin/accounts',{method,headers:{...origin,'x-prism':'1'},body:method==='POST'?{id}:undefined})
  assert.equal(res.status,403)
 }
 for(const path of ['certs','health','mcp-tokens'])assert.equal((await call(member,api+'prism/admin/'+path,{headers:{...origin,'x-prism':'1'}})).status,403)
 for(const path of ['state','logs','repos','shares','services'])assert.equal((await call(member,api+'prism/admin/'+path,{headers:{...origin,'x-prism':'1'}})).status,200)
 assert.equal((await call(member,api+'prism/admin/change',{method:'POST',headers:{...origin,'x-prism':'1'},body:{}})).status,403)
 assert([401,403].includes((await call(jar(),api+'prism/admin/state',{headers:{'x-prism':'1'}})).status))
 let ready
 for(let n=0;n<25;n++){
  ready=(await prism('accounts?q='+username)).items.find(u=>u.id===id)
  if(ready?.git)break
  await new Promise(f=>setTimeout(f,3000))
 }
 assert(ready?.git&&ready.managed,'new person gets unified login and a Gitea account by default')
 step('a new Core account gets unified login, ordinary role and a Gitea account by default')
 await prism('accounts',{id})
 await prism('accounts',{id})
 const account=(await prism('accounts?q='+username)).items.find(u=>u.id===id)
 assert(account?.managed&&account.git&&!account.admin)
 const identity=await (await call(member,api+'prism/portal')).json()
 assert.equal(identity.id,id);assert.equal(identity.admin,false);assert.equal(identity.role,'member')
 await prism('accounts',{id,role:'admin'})
 const elevated=await (await call(member,api+'prism/portal')).json()
 assert.equal(elevated.role,'admin');assert.equal(elevated.admin,false,'Prism admin does not become Core root')
 assert.equal((await call(member,api+'prism/admin/accounts',{headers:{...origin,'x-prism':'1'}})).status,200)
 assert.equal((await call(member,api+'prism/admin/accounts',{method:'POST',headers:{...origin,'x-prism':'1'},body:{id,role:'root'}})).status,403)
 assert.equal((await call(member,api+'prism/admin/certs',{headers:{...origin,'x-prism':'1'}})).status,403)
 await prism('accounts',{id,role:'member'})
 assert.equal((await (await call(member,api+'prism/portal')).json()).role,'member')
 assert.equal((await call(member,api+'prism/admin/accounts',{headers:{...origin,'x-prism':'1'}})).status,403)
 step('the current session follows role promotion and demotion, without Core privilege escalation')
 assert((await prism('developers?q='+username)).some(p=>p.id===id&&p.account===username))
 const got=await prism('repos',{op:'create',name,description:'',members:[{id,name:'冒烟测试',permission:'write'}]});assert.deepEqual(got.failed,[])
 repo=got.list.find(r=>r.url.endsWith('/'+name)).id
 step('a person of Core becomes a member of a new repository')

 // Nobody gets in without signing in, and the header that names an account cannot be sent from outside.
 let r=await call(jar(),git+'/prism/'+name,{headers:page});assert.equal(r.status,302);assert.match(r.headers.get('location'),/^\/main\/_git\/login\?next=/)
 for(const h of ['X-Prism-'+env.PRISM_GIT_PASSWORD,'X-Prism-User','X-WEBAUTH-USER']){r=await call(jar(),git+'/api/v1/user',{headers:{[h]:'nbowner'}});assert([401,403].includes(r.status),h.slice(0,8)+r.status)}
 r=await call(jar(),git+'/main/api/prism/admin/state');assert(r.status!==200||!(await r.text()).includes('revision'))
 step('anonymous and forged requests are refused')

 const j=jar();r=await call(j,git+'/main/_git/login?next=%2Fprism%2F'+name,{headers:page});const html=await r.text();assert(html.includes('name="password"')&&html.includes('/prism/'+name))
 r=await call(j,git+'/main/_git/login',{method:'POST',headers:{origin:git},form:{account:username,password:'wrong',next:'/'}});assert.equal(r.status,401);assert.match(await r.text(),/账号或密码不正确/)
 r=await call(j,git+'/main/_git/login',{method:'POST',headers:{origin:'http://evil.example'},form:{account:username,password,next:'/'}});assert.equal(r.status,403)
 r=await call(j,git+'/main/_git/login',{method:'POST',headers:{origin:git},form:{account:username,password,next:'//evil.example'}});assert.equal(r.status,303);assert.equal(target(r),git+'/')
 r=await call(j,git+'/prism/'+name,{headers:page});assert.equal(r.status,200);assert((await r.text()).includes(name))
 assert.equal((await (await call(j,git+'/api/v1/user')).json()).is_admin,false)
 step('signs in to Gitea with the Core password')

 // A repository created directly in the member's Gitea account is visible
 // in the member's workbench even before it is registered for synchronization.
 r=await call(j,git+'/api/v1/user/repos',{method:'POST',body:{name:personalName,private:true,auto_init:true,default_branch:'main'}})
 assert.equal(r.status,201,'create a private repository as the ordinary member')
 personalPath=(await r.json()).full_name
 const memberRepos=async()=>{
  const r=await call(member,api+'prism/admin/repos/discover',{headers:{'x-prism':'1'}})
  assert.equal(r.status,200);return r.json()
 }
 let scoped=await memberRepos()
 assert(scoped.items.some(r=>r.path===personalPath),'member sees their own unsynced private repository')
 assert(scoped.registered.some(r=>r.id===repo),'member sees registered collaboration')
 assert(!scoped.items.some(r=>r.path==='prism/template'))
 step('member repository list contains personal repositories and authorized collaboration')

 for(const [k,who] of [username,mail].entries()){const c=run(dir,'clone',as(who,password),'c'+k);assert.equal(c.status,0,c.stderr)}
 assert.notEqual(run(dir,'clone',as(username,'wrong'),'no').status,0)
 fs.writeFileSync(path.join(dir,'c0','hello.txt'),'hi');run(path.join(dir,'c0'),'add','.');run(path.join(dir,'c0'),'commit','-m','hello')
 let p=run(path.join(dir,'c0'),'push');assert.equal(p.status,0,p.stderr)
 await prism('repos',{op:'member',id:repo,person:id,permission:'read'})
 run(path.join(dir,'c0'),'commit','--allow-empty','-m','x');assert.notEqual(run(path.join(dir,'c0'),'push').status,0);assert.equal(run(path.join(dir,'c0'),'pull').status,0)
 step('clones by user name and by e-mail, pushes, and read-only blocks pushing')
 await prism('repos',{op:'member',id:repo,person:id,permission:null})
 scoped=await memberRepos()
 assert(!scoped.registered.some(r=>r.id===repo),'revoked collaboration disappears from the member list')
 await prism('repos',{op:'member',id:repo,person:id,permission:'read'})

 // From the console: already signed in there, so no password is asked, at whatever address Gitea has.
 const g=jar();r=await call(admin,api+'prism/git/open?next=%2Fprism%2F'+name);assert.equal(r.status,302);const enter=r.headers.get('location');assert(enter.startsWith(git+'/main/_git/enter?pass='))
 r=await call(g,enter);assert.equal(target(r),git+'/prism/'+name);assert.equal((await (await call(g,git+'/api/v1/user')).json()).is_admin,true)
 const again=jar();await call(again,enter);assert.equal(again.m.size,0)
 r=await call(g,git+'/user/logout',{method:'POST',headers:{origin:git}});assert.match((await r.json()).redirect,/out=1/);assert.equal((await call(g,git+'/',{headers:page})).status,302)
 assert.equal((await call(admin,api+'prism/admin/repos',{headers:{'x-prism':'1'}})).status,200)
 step('opens from the console without a password, once per link, and signing out of Gitea leaves the console alone')

 // A token made while the account was active must stop with the account.
 const csrf=/csrfToken: '([^']+)'/.exec(await (await call(j,git+'/user/settings/applications',{headers:page})).text())?.[1]
 await call(j,git+'/user/settings/applications',{method:'POST',headers:{...page,origin:git},form:{_csrf:csrf||'',name:'t','scope-repository':'write:repository',scope:'write:repository'}})
 const token=/\b[0-9a-f]{40}\b/.exec(await (await call(j,git+'/user/settings/applications',{headers:page})).text())?.[0]
 assert(token,'token shown');assert.equal(run(dir,'ls-remote',as(username,token)).status,0)
 assert((await call(admin,api+'users/'+id+'/disable',{method:'POST',headers:origin})).ok)
 assert([401,403].includes((await call(member,api+'prism/portal')).status))
 let waited=0;for(;run(dir,'ls-remote',as(username,token)).status===0&&waited<150;waited+=5)await new Promise(f=>setTimeout(f,5000))
 assert(waited<150,'token still works');assert.notEqual(run(dir,'ls-remote',as(username,password)).status,0);assert.equal((await call(j,git+'/',{headers:page})).status,302)
 step('disabling the account ends the session, the password and the token, after '+waited+' s')
}catch(e){failed=e;console.error(e)}finally{
 fs.rmSync(dir,{recursive:true,force:true})
 const root='Basic '+Buffer.from('nbowner:'+env.GIT_PASSWORD).toString('base64')
 if(personalPath)await fetch(git+'/api/v1/repos/'+personalPath,{method:'DELETE',headers:{Authorization:root}}).then(r=>r.status===204||console.log('cleanup personal repository',r.status))
 if(repo)await prism('repos',{op:'remove',id:repo}).catch(e=>console.log(e.message))
 await fetch(git+'/api/v1/repos/prism/'+name,{method:'DELETE',headers:{Authorization:root}}).then(r=>r.status===204||console.log('cleanup repository',r.status))
 if(id){
  await fetch(git+'/api/v1/admin/users/'+username+'?purge=true',{method:'DELETE',headers:{Authorization:root}}).then(r=>r.status===204||console.log('cleanup account',r.status))
 }
 // Core offers no deletion of people, so the ones made here, known by their address, leave through the database.
 const those=`(select id from "user" where email = '${mail}')`
 const sql=['prism.portal_members where person','prism.git_accounts where person','session where user_id','account where user_id','user_preferences where user_id','"user" where id'].map(t=>'delete from '+t+' in '+those+';').join('\n')
 const r=spawnSync('docker',['exec','-i','nocobase-platform-postgres-1','psql','-v','ON_ERROR_STOP=1','-1','-q','-U','nocobase','-d','core'],{input:sql,encoding:'utf8'})
 if(r.status)console.log('cleanup person',r.stderr||r.error)
}
console.log(failed?'FAILED':'Prism account smoke passed');process.exit(failed?1:0)
