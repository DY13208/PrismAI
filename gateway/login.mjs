import http from "node:http";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
const password=readFileSync('/run/secrets/studio_password','utf8').trim();
// The two administrators the portal links, by the addresses compose.yml creates them with.
const coreAdmin=process.env.CORE_ADMIN_EMAIL||'admin@core.local', studioAdmin=process.env.STUDIO_ADMIN_EMAIL||'admin@studio.local';
if(!password)throw Error('Missing STUDIO_PASSWORD');
const sessions=new Map();
// Core and Studio only accept writes whose Origin is their own APP_PUBLIC_ORIGIN, which uses this host.
const publicHost=process.env.PUBLIC_HOST||'127.0.0.1';
const studioOrigin=(process.env.STUDIO_URL||('http://'+publicHost+':13000')).replace(/\/+$/,'');
const coreOrigin=(process.env.CORE_URL||('http://'+publicHost+':13001')).replace(/\/+$/,'');
const origins=new Set(['127.0.0.1','localhost',publicHost].map(h=>'http://'+h+':13000').concat([studioOrigin]));
for(const origin of [...origins])if(origin.startsWith('http://'))origins.add('https://'+origin.slice(7));
try{const host=new URL(studioOrigin).hostname;origins.add('https://'+host);origins.add('https://'+host+':13000')}catch{}
const cookieName=(origin,fallbackPort)=>{
 let port=fallbackPort;
 try{const u=new URL(origin);port=u.port||''}catch{}
 return (port?'main-'+port:'main')+'__%2Fmain.session_token';
};
const coreName=cookieName(coreOrigin,'13001'),studioName=cookieName(studioOrigin,'13000');
const cookie=(req,name)=>{
 const parts=(req.headers.cookie||'').split(/;\s*/);
 for(const n of [name,'__Secure-'+name]){
  const hit=parts.find(x=>x.startsWith(n+'='));
  if(hit)return hit;
 }
 return '';
};
const sessionCookie=(headers,name)=>headers.getSetCookie().map(v=>v.split(';')[0]).find(v=>v.startsWith(name+'=')||v.startsWith('__Secure-'+name+'='))||'';
const ticket=(value)=>'nb_link='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+(value?28800:0);
async function auth(app,path,c='',data){
 const base=app==='core'?'http://core:13001':'http://studio:13000';
 const r=await fetch(base+'/main/api/auth/'+path,{method:data?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(8000),headers:{cookie:c,'content-type':'application/json',...(data?{origin:app==='core'?coreOrigin:studioOrigin}:{})},body:data?JSON.stringify(data):undefined});
 return r;
}
async function valid(app,c,email,verified=true){
 if(!c)return false;
 const r=await auth(app,'get-session',c);
 if(!r.ok)return false;
 const info=await r.json(), u=info?.user;
 return !!u&&u.email===email&&info.session?.userId===u.id&&(!verified||u.emailVerified===true)&&!u.disabledAt&&!u.deletedAt&&Date.parse(info.session.expiresAt)>Date.now();
}
async function profile(c){
 if(!c)return
 const r=await fetch('http://core:13001/main/api/prism/portal',{headers:{cookie:c},redirect:'error',signal:AbortSignal.timeout(8000)})
 if(!r.ok)return
 const u=await r.json()
 if(!/^(?:[0-9]{1,24}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.test(u.id))return
 const owner=u.admin&&u.verifiedEmail===coreAdmin
 return {...u,owner,email:owner?studioAdmin:'p'+u.id.replaceAll('-','')+'@portal.invalid'}
}
async function signStudio(email,pw){
 const r=await auth('studio','sign-in/email','',{email,password:pw})
 const c=sessionCookie(r.headers,studioName)
 if(!r.ok||!c)return
 return c
}
async function studioAdminSession(){
 // The env email only applies when Studio is first created. An older database keeps the original admin.
 for(const email of [...new Set([studioAdmin,'admin@studio.local'])]){
  const c=await signStudio(email,password)
  if(c&&await valid('studio',c,email))return {email,cookie:c}
 }
 throw Error('Studio sign in unavailable')
}
async function studioLogin(u){
 if(u.owner){
  const admin=await studioAdminSession()
  u.studioEmail=admin.email
  return admin.cookie
 }
 // A private, per-ID Studio credential never goes to the browser.
 const file='/home/node/portal-'+u.id
 let first=true
 try{writeFileSync(file,randomBytes(24).toString('hex')+'Aa1!',{flag:'wx',mode:0o600})}
 catch(e){if(e.code!=='EEXIST')throw e;first=false}
 const pw=readFileSync(file,'utf8')
 if(pw.length!==52)throw Error('Invalid portal credential')
 let c=!first&&await signStudio(u.email,pw)
 if(c)return c
 const admin=await studioLogin({owner:true})
 try{
  const r=await fetch('http://studio:13000/main/api/users',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
   headers:{cookie:admin,origin:studioOrigin,'content-type':'application/json'},
   body:JSON.stringify({name:u.name||'工作台成员',email:u.email,password:pw})
  })
  if(!r.ok&&r.status!==409)throw Error('Studio provisioning failed '+r.status)
 }finally{await auth('studio','sign-out',admin,{}).catch(()=>{})}
 c=await signStudio(u.email,pw)
 if(!c)throw Error('Studio identity unavailable')
 return c
}
async function joinSheets(email){
 const request=(user,path,options={})=>fetch('http://grist:8484/api/'+path,{
  ...options,redirect:'error',signal:AbortSignal.timeout(8000),
  headers:{'X-Forwarded-User':user,'X-Requested-With':'XMLHttpRequest','Content-Type':'application/json'}
 })
 const current=await request(email,'session/access/active')
 if(!current.ok)throw Error('Sheets profile unavailable')
 const {user,org,orgError}=await current.json()
 if(user?.email!==email)throw Error('Sheets identity mismatch')
 if(org)return
 if(orgError?.status!==403)throw Error('Sheets workspace unavailable')
 // Membership alone does not grant read access to any document.
 const r=await request('designer@platform.local','orgs/current/access',{
  method:'PATCH',body:JSON.stringify({delta:{users:{[email]:'members'}}})
 })
 if(!r.ok)throw Error('Sheets provisioning failed')
}
function revoke(k){
 const entry=sessions.get(k);sessions.delete(k);
 if(entry?.studio)entry.studio.then(c=>auth('studio','sign-out',c,{})).catch(()=>{});
}
setInterval(()=>{for(const [k,e] of sessions)if(e.until<Date.now())revoke(k)},60000).unref();
async function handle(req,res){
 const send=(code,msg='')=>{res.writeHead(code,{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8'});res.end(msg)};
 const path=req.url.split('?')[0];
 if(path==='/health')return send(200,'ok');
 const c=cookie(req,coreName),key=cookie(req,'nb_link').slice(8);
 let entry=sessions.get(key);
 if(entry&&entry.until<=Date.now()){revoke(key);entry=null}
 if(path==='/main/_sso'||path==='/main/_sso/logout'||path==='/core/_sso'||path==='/core/_sso/logout'||path==='/main/api/auth/sign-out'){
   if(req.method!=='POST'||!origins.has(req.headers.origin)||(path!=='/main/api/auth/sign-out'&&req.headers['x-portal']!=='1'))return send(403);
   if(path.endsWith('logout')||path.endsWith('sign-out')){
     revoke(key);
     if(c&&!(await auth('core','sign-out',c,{})).ok)return send(502);
     const clear=(name,path,secure)=>name+'=; HttpOnly; Path='+path+'; Max-Age=0; SameSite=Lax'+(secure?'; Secure':'');
     res.setHeader('Set-Cookie',[ticket(''),clear(coreName,'/main',false),clear(coreName,'/core',false),clear('__Secure-'+coreName,'/main',true),clear('__Secure-'+coreName,'/core',true),clear(studioName,'/main',false),clear('__Secure-'+studioName,'/main',true)]);
     res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end('{"success":true}');
   }
   const u=await profile(c);if(!u){
     if(entry)revoke(key);
     res.setHeader('Set-Cookie',ticket(''));return send(401);
   }
   if(!entry||entry.core!==c||entry.email!==u.email){
     if(entry)revoke(key);
     if(sessions.size>=100)return send(429);
     const t=randomBytes(32).toString('hex');
     sessions.set(t,{core:c,email:u.email,until:Date.now()+28800000});
     res.setHeader('Set-Cookie',ticket(t));
   }
   return send(200,u.admin?'linked':'member');
 }
 if(req.method!=='GET'||!['/studio','/sheets'].includes(path))return send(404);
 // Core's cookie is scoped to /core, so Studio requests on /main only carry the portal ticket.
 if(!entry||(path==='/studio'&&c&&c!==entry.core))return send(401,'请先登录工作台的业务账号');
 const u=await profile(entry.core);if(!u||entry.email!==u.email){revoke(key);return send(401,'业务会话已过期')}
 if(path==='/studio'){
   if(req.headers['x-forwarded-uri']?.split('?')[0]==='/main/api/auth/get-session'&&entry.studio&&!await valid('studio',await entry.studio,u.owner?(entry.studioEmail||studioAdmin):u.email,u.owner))entry.studio=null;
   entry.studio??=studioLogin(u).then(cookie=>{entry.studioEmail=u.studioEmail;return cookie}).catch(err=>{entry.studio=null;throw err});
   const sc=await entry.studio;
   if(!sessions.has(key))return send(401);
   res.setHeader('X-Portal-Session',sc);
 }else{
   if(!u.owner){
     entry.sheets??=joinSheets(u.email).catch(err=>{entry.sheets=null;throw err})
     await entry.sheets
     if(!sessions.has(key))return send(401)
   }
   res.setHeader('X-Forwarded-User',u.owner?'designer@platform.local':u.email);
 }
 return send(200);
}
http.createServer((req,res)=>handle(req,res).catch(()=>{res.writeHead(503);res.end('Login service unavailable')})).listen(8080);
