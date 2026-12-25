import {createCipheriv,createDecipheriv,createHash,createHmac,randomBytes} from 'node:crypto'
import {bot,gitOrigin} from './prism-storage.mjs'
import {owner} from './prism-accounts.mjs'

const secret=createHash('sha256').update('prism-gate:'+(process.env.SECRETS_KEYS||process.env.PRISM_SECRET)).digest()
/** Encrypts a value for our own later use, so that it is worth nothing to whoever carries it. */
export function seal(data){
 const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',secret,iv)
 const body=Buffer.concat([c.update(JSON.stringify(data)),c.final()])
 return Buffer.concat([iv,c.getAuthTag(),body]).toString('base64url')
}
export function open(text){
 try{
  const b=Buffer.from(text||'','base64url'),d=createDecipheriv('aes-256-gcm',secret,b.subarray(0,12))
  d.setAuthTag(b.subarray(12,28))
  return JSON.parse(Buffer.concat([d.update(b.subarray(28)),d.final()]))
 }catch{return null}
}
const name='nb_git',week=604800
const digest=v=>createHmac('sha256',secret).update(v).digest('hex')
const cookies=h=>Object.fromEntries((h.get('cookie')||'').split(/;\s*/).filter(Boolean).map(c=>[c.slice(0,c.indexOf('=')),c.slice(c.indexOf('=')+1)]))
const inside=v=>typeof v==='string'&&/^\/(?![\/\\])[^\x00-\x1f\\]*$/.test(v)?v:'/'
/** From a page under /main/_git/ to a path of Gitea. Core would put its own base path in front of one starting with a slash. */
const away=next=>'../..'+next
const text=v=>String(v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const isToken=v=>/^(gta_)?[0-9a-zA-Z_-]{40,}$/.test(v)

const page=({next='/',account='',error='',out=false,person})=>`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>登录 · 棱镜代码仓库</title><style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);font:15px/1.6 "HarmonyOS Sans SC","MiSans","PingFang SC","Microsoft YaHei",sans-serif;color:#101727;background:#fff}
main{display:flex;flex-direction:column;justify-content:center;padding:48px clamp(28px,7vw,104px);max-width:620px;width:100%;justify-self:end}
h1{font-size:26px;letter-spacing:-.01em;margin:26px 0 6px;font-weight:650}p{margin:0 0 26px;color:#5d687a}
label{display:block;font-size:13px;color:#475569;margin:0 0 16px}input{display:block;width:100%;height:44px;margin-top:6px;padding:0 13px;border:1px solid #d9dee6;border-radius:9px;font:inherit;color:#101727;background:#fff}
input:focus-visible,button:focus-visible{outline:2px solid #101727;outline-offset:2px}
button{width:100%;height:44px;border:0;border-radius:9px;background:#101727;color:#fff;font:inherit;font-weight:550;cursor:pointer;margin-top:6px}button:hover{background:#2a3242}
.error{background:#fdf1f0;color:#a5342b;border-radius:9px;padding:10px 13px;margin-bottom:18px;font-size:14px}
aside{background:#101727;position:relative;overflow:hidden}aside svg{position:absolute;width:118%;right:-34%;top:50%;transform:translateY(-50%);fill:#1d2638}
@media(max-width:820px){body{grid-template-columns:1fr}aside{display:none}main{justify-self:center}}
</style></head><body><main><svg width="40" height="40" viewBox="221 202 583 583" aria-hidden="true"><path id="m" d="M470 235H555L673 442L565 572L527 547L507 403H375zM496 416V544Q496 547 493 549L407 610L485 753H293Q286 753 282 747L235 665Q231 657 235 649L345 456zM695 482L575 578L637 628L633 633L528 577Q515 571 502 577L424 613L534 753H731Q738 753 742 747L790 665Q794 657 790 649z"/></svg>
<h1>${out?'已退出代码仓库':'登录代码仓库'}</h1><p>${out?'需要时可以重新登录。':'使用棱镜平台的账号和密码。'}</p>
${error?`<div class="error" role="alert">${text(error)}</div>`:''}
<form method="post" action="/main/_git/login"><input type="hidden" name="next" value="${text(next)}">${person?`<input type="hidden" name="resume" value="1"><button autofocus>以 ${text(person)} 的身份继续</button>`:`
<label>用户名或邮箱<input name="account" autocomplete="username" required maxlength="200" value="${text(account)}"${account?'':' autofocus'}></label>
<label>密码<input name="password" type="password" autocomplete="current-password" required maxlength="200"${account?' autofocus':''}></label><button>登录</button>`}</form></main>
<aside aria-hidden="true"><svg viewBox="221 202 583 583"><use href="#m"/></svg></aside></body></html>`

/**
 * Signs people in to Gitea with their Core account. The gateway asks `/git/auth` about every request to Gitea; the
 * answer names the Gitea account in a header that only the gateway can set. Browsers carry a sealed copy of a Core
 * session, so signing out or disabling an account in Core ends access here as well.
 */
export function addGate(router,api,{auth,accounts,guarded}){
 // Requests made in here are seen after Core has removed its base path.
 const base=new URL(process.env.APP_PUBLIC_ORIGIN||'http://127.0.0.1:13001').origin
 const seen=new Map(),passwords=new Map(),tokens=new Map(),used=new Map(),failures=new Map()
 const prune=(map,max)=>{const now=Date.now();for(const [k,v] of map)if((v.until??v)<now)map.delete(k);while(map.size>max)map.delete(map.keys().next().value)}
 const address=c=>(c.req.header('x-forwarded-for')||'').split(',')[0].trim()
 /** Only Core's own session, not whatever else this host has set. */
 const core=c=>(c.req.header('cookie')||'').split(/;\s*/).filter(v=>v.split('=')[0].endsWith('session_token')).join('; ')
 const session=cookie=>auth.getSession(new Headers({cookie}))
 const call=(path,body,extra={})=>auth.handler(new Request(base+'/api/auth/'+path,{method:'POST',headers:{'content-type':'application/json',origin:base,...extra},body:JSON.stringify(body)}))
 const leave=cookie=>call('sign-out',{},{cookie}).catch(()=>{})
 /** The Core session cookie for this account and password, or a message saying why not. */
 async function enter(c,account,password){
  const key=address(c)+'|'+account.toLowerCase(),f=failures.get(key)
  if(f?.n>=8&&f.until>Date.now())return {error:'密码错误次数过多，请 5 分钟后再试。',status:429}
  const from=address(c)
  const res=await call('sign-in/'+(account.includes('@')?'email':'username'),{[account.includes('@')?'email':'username']:account,password},from?{'x-forwarded-for':from}:{})
  if(res.ok){
   const cookie=res.headers.getSetCookie().map(v=>v.split(';')[0]).join('; '),who=await session(cookie)
   if(who){failures.delete(key);return {cookie,user:who.user}}
  }
  if(res.status===429)return {error:'登录过于频繁，请稍后再试。',status:429}
  prune(failures,5000)
  failures.set(key,{n:(f?.until>Date.now()?f.n:0)+1,until:Date.now()+300000})
  const code=(await res.json().catch(()=>null))?.code
  return {error:code==='ACCOUNT_DISABLED'?'这个账号已停用，请联系管理员。':'账号或密码不正确。',status:401}
 }
 async function fromTicket(value){
  const now=Date.now(),hit=seen.get(value)
  if(hit?.until>now)return hit.login
  const t=open(value)
  if(!t||t.kind!=='git'||t.until<now)return
  const who=await session(t.cookie)
  if(!who||who.credential)return
  const login=await accounts.ensure(who.user.id)
  prune(seen,2000)
  if(login)seen.set(value,{login,until:now+10000})
  return login
 }
 async function fromPassword(c,user,password){
  const key=digest(user+'\0'+password),hit=passwords.get(key)
  if(hit?.until>Date.now())return {login:await accounts.ensure(hit.id)}
  const got=await enter(c,user,password)
  if(got.error)return got
  // Git asks again for every step of a clone, so the answer is kept for a moment instead of the session.
  await leave(got.cookie)
  prune(passwords,2000)
  passwords.set(key,{id:got.user.id,until:Date.now()+120000})
  return {login:await accounts.ensure(got.user.id)}
 }
 /** Gitea lets the access tokens of a disabled account clone and push, so their owner is checked here. */
 async function tokenAllowed(value){
  const key=digest(value),hit=tokens.get(key)
  if(hit?.until>Date.now())return hit.ok
  const res=await fetch('http://gitea:3000/api/v1/user',{headers:{Authorization:'token '+value},redirect:'error',signal:AbortSignal.timeout(15000)})
  // 403 is also the answer for a token that may not read its user; only a disabled owner is refused.
  const ok=res.ok||(res.status===403&&!/prohibit|not active|inactive|disabled/i.test(await res.text()))
  prune(tokens,5000);tokens.set(key,{ok,until:Date.now()+30000})
  return ok
 }
 const secure=c=>c.req.header('x-forwarded-proto')==='https'?'; Secure':''
 const drop=(c,n)=>c.header('Set-Cookie',n+'=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax'+secure(c),{append:true})
 const remember=(c,cookie,own)=>c.header('Set-Cookie',name+'='+seal({kind:'git',cookie,own,until:Date.now()+week*1000})+'; Path=/; Max-Age='+week+'; HttpOnly; SameSite=Lax'+secure(c),{append:true})
 const html=(c,o,status=200)=>{
  c.header('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'")
  return c.html(page(o),status)
 }
 const sameSite=c=>{const o=c.req.header('origin');try{return !o||new URL(o).host===c.req.header('host')}catch{return false}}
 const current=async c=>{const mine=core(c),who=mine?await session(mine).catch(()=>null):null;return who&&!who.credential?who:null}

 router.get(api+'/git/auth',c=>guarded(c,async()=>{
  const uri=c.req.header('x-forwarded-uri')||'/',method=c.req.header('x-forwarded-method')||'GET'
  const known=login=>{c.header('X-Prism-User',login);return c.body(null,200)}
  const head=c.req.header('authorization')
  if(head){
   const m=/^(\w+)\s+(\S+)$/.exec(head),kind=m?.[1].toLowerCase()
   const refuse=(text,status=401)=>{if(status===401)c.header('WWW-Authenticate','Basic realm="Prism"');return c.text(text,status)}
   if(kind!=='basic')return m&&await tokenAllowed(m[2])?c.body(null,200):refuse('访问令牌无效，或所属账号已停用。')
   const raw=Buffer.from(m[2],'base64').toString(),at=raw.indexOf(':'),user=raw.slice(0,at),password=raw.slice(at+1)
   if(at<1)return refuse('请使用棱镜平台的账号和密码。')
   // The platform's own two accounts are Gitea's to check; Core knows nothing about them.
   if(user===owner||user===bot)return c.body(null,200)
   // Git clients may send a token in either field.
   for(const v of [password,user])if(isToken(v)&&await tokenAllowed(v))return c.body(null,200)
   const got=await fromPassword(c,user,password)
   if(got.login)return known(got.login)
   return refuse(got.error||'这个账号不能访问代码仓库。',got.status||401)
  }
  const ticket=cookies(c.req.raw.headers)[name],login=ticket&&await fromTicket(ticket)
  if(login)return known(login)
  const path=uri.split('?')[0],visit=['GET','HEAD'].includes(method)&&(c.req.header('accept')||'').includes('text/html')&&!path.startsWith('/api/')
  if(visit)return c.redirect('/main/_git/login?next='+encodeURIComponent(path==='/user/login'?'/':uri),302)
  return c.body(null,200)
 }))
 router.get(api+'/git/login',c=>guarded(c,async()=>{
  const next=inside(c.req.query('next')),out=c.req.query('out')==='1'
  // Core's cookie reaches this page when both are opened on the same host name.
  const who=await current(c)
  if(who&&!out){
   remember(c,core(c),false)
   return c.redirect(away(next),302)
  }
  return html(c,{next,out,person:who&&(who.user.name||who.user.email)})
 }))
 router.post(api+'/git/login',c=>guarded(c,async()=>{
  if(!sameSite(c))return c.text('来源不受信任',403)
  const f=await c.req.parseBody(),next=inside(f.next)
  if(f.resume){
   if(!await current(c))return html(c,{next})
   remember(c,core(c),false)
   return c.redirect(away(next),303)
  }
  const account=String(f.account||'').trim().slice(0,200)
  const got=await enter(c,account,String(f.password||''))
  if(!got.error&&!await accounts.ensure(got.user.id))got.error='这个账号不能访问代码仓库。'
  if(got.error)return html(c,{next,account,error:got.error},got.status||403)
  remember(c,got.cookie,true)
  return c.redirect(away(next),303)
 }))
 router.on(['GET','POST'],api+'/git/logout',c=>guarded(c,async()=>{
  if(!sameSite(c))return c.text('来源不受信任',403)
  const value=cookies(c.req.raw.headers)[name],t=open(value)
  seen.delete(value)
  // A session started on the page above ends with it; the workbench's own session is left alone.
  if(t?.own)await leave(t.cookie)
  drop(c,name);drop(c,'i_like_gitea')
  const to='/main/_git/login?out=1'
  return c.req.method==='POST'?c.json({redirect:to}):c.redirect(to,303)
 }))
 // From the console to Gitea without signing in again, whatever address Gitea has.
 router.get(api+'/git/open',c=>guarded(c,async()=>{
  const next=inside(c.req.query('next'))
  if(!await current(c))return c.redirect(gitOrigin()+next,302)
  return c.redirect(gitOrigin()+'/main/_git/enter?pass='+seal({kind:'pass',cookie:core(c),until:Date.now()+60000})+'&next='+encodeURIComponent(next),302)
 }))
 router.get(api+'/git/enter',c=>guarded(c,async()=>{
  const pass=c.req.query('pass')||'',t=open(pass),next=inside(c.req.query('next')),id=digest(pass)
  c.header('Referrer-Policy','no-referrer')
  if(t?.kind==='pass'&&t.until>Date.now()&&!used.has(id)){
   prune(used,5000);used.set(id,t.until)
   remember(c,t.cookie,false)
  }
  return c.redirect(away(next),302)
 }))
}
