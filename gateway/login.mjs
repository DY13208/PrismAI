import http from "node:http";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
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
const coreName='main-13001__%2Fmain.session_token',studioName='main-13000__%2Fmain.session_token';
const cookie=(req,name)=>(req.headers.cookie||'').split(/;\s*/).find(x=>x.startsWith(name+'='))||'';
const ticket=(value)=>'nb_link='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+(value?28800:0);
async function auth(app,path,c='',data){
 const base=app==='core'?'http://core:13001':'http://studio:13000';
 const r=await fetch(base+'/main/api/auth/'+path,{method:data?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(8000),headers:{cookie:c,'content-type':'application/json',...(data?{origin:app==='core'?coreOrigin:studioOrigin}:{})},body:data?JSON.stringify(data):undefined});
 return r;
}
async function valid(app,c,email){
 if(!c)return false;
 const r=await auth(app,'get-session',c);
 if(!r.ok)return false;
 const info=await r.json(), u=info?.user;
 return !!u&&u.email===email&&info.session?.userId===u.id&&u.emailVerified===true&&!u.disabledAt&&!u.deletedAt&&Date.parse(info.session.expiresAt)>Date.now();
}
async function studioLogin(){
 const r=await auth('studio','sign-in/email','',{email:studioAdmin,password});
 const c=r.headers.getSetCookie().find(v=>v.startsWith(studioName+'='))?.split(';')[0];
 if(!r.ok||!await valid('studio',c,studioAdmin))throw Error('Studio sign in unavailable');
 return c;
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
 if(path==='/main/_sso'||path==='/main/_sso/logout'||path==='/main/api/auth/sign-out'){
   if(req.method!=='POST'||!origins.has(req.headers.origin)||(path!=='/main/api/auth/sign-out'&&req.headers['x-portal']!=='1'))return send(403);
   if(path.endsWith('logout')||path.endsWith('sign-out')){
     revoke(key);
     if(c&&!(await auth('core','sign-out',c,{})).ok)return send(502);
     res.setHeader('Set-Cookie',[ticket(''),...[coreName,studioName].map(n=>n+'=; HttpOnly; Path=/main; Max-Age=0; SameSite=Lax')]);
     res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end('{"success":true}');
   }
   if(!await valid('core',c,coreAdmin)){
     if(entry)revoke(key);
     res.setHeader('Set-Cookie',ticket(''));return send(401);
   }
   if(!entry||entry.core!==c){
     if(entry)revoke(key);
     if(sessions.size>=100)return send(429);
     const t=randomBytes(32).toString('hex');
     sessions.set(t,{core:c,until:Date.now()+28800000});
     res.setHeader('Set-Cookie',ticket(t));
   }
   return send(200,'linked');
 }
 if(req.method!=='GET'||!['/studio','/sheets'].includes(path))return send(404);
 if(!entry||(path==='/studio'&&c!==entry.core))return send(401,'请先登录工作台的业务账号');
 if(!await valid('core',entry.core,coreAdmin)){revoke(key);return send(401,'业务会话已过期')}
 if(path==='/studio'){
   if(req.headers['x-forwarded-uri']?.split('?')[0]==='/main/api/auth/get-session'&&entry.studio&&!await valid('studio',await entry.studio,studioAdmin))entry.studio=null;
   entry.studio??=studioLogin().catch(err=>{entry.studio=null;throw err});
   const sc=await entry.studio;
   if(!sessions.has(key))return send(401);
   res.setHeader('X-Portal-Session',sc);
 }else{
   res.setHeader('X-Forwarded-User','designer@platform.local');
 }
 return send(200);
}
http.createServer((req,res)=>handle(req,res).catch(()=>{res.writeHead(503);res.end('Login service unavailable')})).listen(8080);
