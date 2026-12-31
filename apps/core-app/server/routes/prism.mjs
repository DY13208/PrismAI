import {Hono} from 'hono'
import {authenticationToken,userAdministrationServiceToken} from '@nocobase/app-plugin-authentication'
import {authorizationToken} from '@nocobase/app-plugin-authorization/server'
import {defineApiRoutes} from '@nocobase/app-server/router'
import knex from 'knex'
import devkit from './prism-devkit.mjs'
import {createSync} from './prism-sync.mjs'
import {createRepos} from './prism-repos.mjs'
import {createAccounts} from './prism-accounts.mjs'
import {canPrismRequest} from './prism-role-policy.mjs'
import {addGate} from './prism-gate.mjs'
import {createShares,shareOrigin} from './prism-share.mjs'
import {createMcp} from './prism-mcp.mjs'
import {createAdminMcp} from './prism-admin-mcp.mjs'
import {applyChange} from './prism-change.mjs'
import {mountGuard,packageBytes} from './prism-guard.mjs'
import {health,get,put,detect,evaluate,sha,token,check,gitOrigin} from './prism-storage.mjs'
import {certStatus,saveCert,removeCert,saveSite,removeSite,publishSites} from './prism-certs.mjs'

const versions=r=>[r,...r.history||[]]
const fresh=()=>({tests:{},grants:[],audit:[]})
function report(v,info){return {result:'通过',date:Date.now(),source:v.pack?.hash||'-',reason:'服务端已校验 SHA-256、ZIP 结构和入口 '+info.path+'，共 '+info.files+' 个文件。未执行代码。'+(info.notes?.length?'提醒：'+info.notes.join('；')+'。':'')}}
export default defineApiRoutes(app=>{
 const router=new Hono()
 const auth=app.container.resolve(authenticationToken)
 const authz=app.container.resolve(authorizationToken)
 const cfg=app.config.get('database').connections.main
 const db=knex({client:'pg',connection:{host:cfg.host,port:cfg.port,user:cfg.username,password:cfg.password,database:cfg.database},pool:{min:0,max:5}})
 const api='/prism'
 const sync=createSync(db,{versions,fresh,report})
 const root=async id=>(await authz.permissionSets.getEffective({principal:{type:'user',id},subjects:[]})).some(r=>r.key==='root')
 const users=app.container.resolve(userAdministrationServiceToken)
 const accounts=createAccounts(db,{users,root})
 const repos=createRepos(db,sync,{users,accounts})
 const shares=createShares(db,{versions})
 // On the same address as shared links, so that only one has to be reachable for customers.
 const mcp=createMcp(db,{versions,url:shareOrigin})
 const adminMcp=createAdminMcp(db,{users,root,shares,sync,repos,accounts,mcp})
 accounts.tick()
 publishSites().catch(()=>{})
 setInterval(()=>{repos.prepare();sync.tick();accounts.tick()},60000).unref()
 const guarded=async(c,fn)=>{
 c.header('Cache-Control','no-store')
 try{return await fn()}catch(e){
 if(e.public)return c.json({error:e.message},e.status)
 console.error('Prism request failed',e.name,e.code,e.message?.slice(0,150))
 return c.json({error:'服务请求失败，请检查连接和输入。'},500)
 }}
 const file=async(c,hash)=>{
 c.header('Content-Disposition','attachment; filename="'+hash+'.zip"')
 c.header('Content-Type','application/zip')
 return c.body(await get(hash))
 }
 addGate(router,api,{auth,accounts,guarded})
 router.get(api+'/download/:ticket',c=>guarded(c,async()=>{
 const share=await db('prism.shares').where({digest:sha(c.req.param('ticket'))}).where('expires','>',db.fn.now()).first()
 check(share,'下载链接无效或已过期',404)
 return file(c,share.hash)
 }))
 for(const op of ['verify','report','package'])router.post(api+'/'+op,c=>guarded(c,async()=>{
 const bearer=c.req.header('authorization')||''
 check(/^Bearer pk_[\w-]{43}$/.test(bearer),'缺少有效密钥',401)
 const b=await c.req.json()
 const row=await db('prism.licenses as l').join('prism.customers as c','c.id','l.customer').where('l.digest',sha(bearer.slice(7))).select('l.data as license','c.data as customer').first()
 const k=row?.license
 check(k&&!row.customer.deleted&&!k.paused&&(k.end===null||k.end>Date.now()),'授权无效、暂停或已过期',403)
 const product=await db('prism.products').whereRaw("lower(data->>'identifier')=lower(?)",[String(b.product)]).first()
 const r=product?.data,d=product?.dev
 check(r&&!r.deleted&&r.status!=='已停用'&&d.grants.includes(k.id)&&d.active,'产品未授权或未发布',403)
 const v=versions(r).find(x=>x.version===d.active)
 check(v&&d.tests[v.version]?.source===v.pack.hash&&d.tests[v.version]?.result==='通过','版本未通过检查',403)
 if(op==='package'){
  check(r.type!==5,'请通过系统交付链接获取安装包',403)
  const bytes=await packageBytes({...r,pack:v.pack,version:v.version,hash:v.pack.hash},k.id,shareOrigin())
  c.header('Content-Disposition','attachment; filename="prism-guard.zip"')
  c.header('Content-Type','application/zip')
  return c.body(bytes)
 }
 if(op==='report'){
 check(typeof b.ok==='boolean'&&Number.isInteger(b.ms)&&b.ms>=0&&b.ms<=86400000,'请提供 ok 和毫秒耗时 ms')
 await db('prism.calls').insert({license:k.id,customer:k.c,product:r.id,task:String(b.task||token()).slice(0,120),ok:b.ok,ms:b.ms,version:v.version})
 }
 return c.json({valid:true,product:r.identifier,version:v.version,hash:v.pack.hash,expires:k.end})
 }))
 mountGuard(router,api,guarded,db,versions)
 shares.mount(router,api,guarded)
 mcp.mount(router,api,guarded)
 adminMcp.mount(router,api,guarded)
 const base=api+'/admin'
 const person=async c=>{
  const a=c.get('auth')
  check(a?.user&&!a.credential&&!c.req.header('x-api-key')&&!await auth.isScopedSession(a,c.req.raw),'请使用工作台登录',403)
  const u=await users.get(a.user.id)
  check(u?.kind==='person'&&!u.disabledAt,'账号不可用',403)
  return u
 }
 router.use(base+'/*',auth.required(),async(c,next)=>{
  return guarded(c,async()=>{
   const u=await person(c),role=await accounts.role(u.id)
   check(c.req.header('x-prism')==='1','请通过棱镜工作台访问',403)
   // Ordinary members can read the operational pages, not mutate records or download private archives.
   check(canPrismRequest(role,c.req.method,c.req.path),role==='member'?'普通成员仅有业务页面查看权限':'仅超级管理员可执行此操作',403)
   c.set('prismRole',role)
   await next()
   return c.res
  })
 })
 const logs=async()=>db('prism.calls').select('id','customer as c','product as p','version','task','ok','ms',db.raw('(extract(epoch from ts)*1000)::float8 as t')).orderBy('id','desc').limit(50000)
 router.get(base+'/logs',c=>guarded(c,async()=>c.json(await logs())))
 router.get(base+'/health',c=>guarded(c,async()=>{await db('prism.revision').first();return c.json(await health())}))
 router.get(base+'/state',c=>guarded(c,async()=>{
 const data=await db.transaction(async tx=>{
 const rev=await tx('prism.revision').forShare().first()
 const people=await tx('prism.customers').orderBy('id').pluck('data')
 const products=await tx('prism.products').orderBy('id')
 const keys=await tx('prism.licenses').orderBy('data','asc').pluck('data')
 return {revision:rev.value,catalog:{people,tools:products.map(p=>p.data)},dev:Object.fromEntries(products.map(p=>[p.id,p.dev])),keys}
 })
 const me=await users.get(c.get('auth').user.id)
 return c.json({...data,git:gitOrigin(),logs:await logs(),me:me&&{id:String(me.id),name:me.name||'',account:me.username||me.email||''}})
 }))
 router.get(base+'/evaluation/:id/:version',c=>guarded(c,async()=>{
  const row=await db('prism.products').where({id:Number(c.req.param('id'))}).first()
  const v=row&&versions(row.data).find(x=>x.version===c.req.param('version'))
  check(v?.pack?.hash,'找不到该版本',404)
  return c.json({version:v.version,review:await evaluate(v,row.data.type)})
 }))
 router.post(base+'/upload',c=>guarded(c,async()=>{
 check(Number(c.req.header('content-length'))<=20971520,'ZIP 超过 20 MB')
 return c.json({hash:await put(Buffer.from(await c.req.arrayBuffer()))})
 }))
 router.post(base+'/detect',c=>guarded(c,async()=>{
 const b=await c.req.json()
 check([1,2,3,5].includes(b.type)&&b.repo&&typeof b.repo==='object','请填写仓库地址')
 return c.json(await detect(b.repo,b.type))
 }))
 // The developer skill: how to lay out a repository, and a checker with the platform's own rules.
 router.get(base+'/devkit',c=>guarded(c,async()=>{
 c.header('Content-Type','application/zip')
 return c.body(Buffer.from(devkit,'base64'))
 }))
 router.get(base+'/repos',c=>guarded(c,async()=>c.json(c.get('prismRole')==='member'?(await repos.forPerson(c.get('auth').user.id)).registered:await sync.list())))
 router.get(base+'/repos/discover',c=>guarded(c,async()=>c.json(c.get('prismRole')==='member'?await repos.forPerson(c.get('auth').user.id):await repos.discover(c.get('prismRole')==='root'))))
 router.get(base+'/repos/:id/members',c=>guarded(c,async()=>c.json(await repos.members(Number(c.req.param('id'))))))
 // Every active Core person can enter the workbench. Business operations are checked separately.
 router.get(api+'/portal',auth.required(),c=>guarded(c,async()=>{
  const u=await person(c)
  await accounts.enroll(u.id)
  const role=await accounts.role(u.id)
  // The workbench stays available when Gitea is briefly unreachable; the next sync retries the account.
  accounts.ensure(u.id).catch(e=>console.error('Prism accounts skipped',e.name,e.code,e.message?.slice(0,150)))
  // The legacy admin flag is intentionally Core root only (used by Studio/Sheets SSO).
  return c.json({id:u.id,name:u.name,admin:role==='root',role,verifiedEmail:u.emailVerified?u.email:null})
 }))
 router.get(base+'/accounts',c=>guarded(c,async()=>{
  await accounts.ready()
  const page=Math.max(1,parseInt(c.req.query('page'),10)||1)
  const pageSize=c.req.query('pageSize')==='6'?6:15
  const result=await users.list({kind:'person',page,pageSize,search:(c.req.query('q')||'').trim().slice(0,100)})
  const ids=result.items.map(u=>u.id)
  // A Core account that is already there still needs its Gitea account if monitoring finds none.
  const skipped=e=>console.error('Prism accounts skipped',e.name,e.code,e.message?.slice(0,150))
  await Promise.all(ids.map(id=>accounts.ensure(id).catch(skipped)))
  const synced=new Set(await db('prism.git_accounts').whereIn('person',ids).pluck('person'))
  const items=await Promise.all(result.items.map(async u=>{const role=await accounts.role(u.id);return {
   id:u.id,name:u.name,username:u.username,email:u.email,disabled:!!u.disabledAt,
   role,admin:role!=='member',managed:!u.disabledAt,git:synced.has(String(u.id))
  }}))
  return c.json({items,total:result.total,pageSize})
 }))
 router.post(base+'/accounts',c=>guarded(c,async()=>{
  const {id,role}=await c.req.json()
  check(typeof id==='string'&&/^(?:[0-9]{1,24}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.test(id),'账号编号无效')
  const u=await users.get(id)
  check(u?.kind==='person'&&!await root(id),'超级管理员账号受保护',403)
  if(role!==undefined)await accounts.setRole(id,role)
  if(!u.disabledAt)await accounts.enroll(id)
  await accounts.ensure(id)
  return c.json({ok:true})
 }))

 router.get(base+'/developers',c=>guarded(c,async()=>c.json(await repos.developers(c.req.query('q')||''))))
 router.post(base+'/repos',c=>guarded(c,async()=>{
 const b=await c.req.json()
 const actor=String(c.get('auth').user.id)
 if(b.op==='create')return c.json({...await repos.create(b,actor),list:await sync.list()})
 if(b.op==='member')return c.json(await repos.member(b,actor))
 if(b.op==='add')await sync.add(b)
 else if(b.op==='customer')await sync.assign(b.id,b.customer)
 else{
 check(Number.isInteger(b.id)&&['sync','remove'].includes(b.op),'未知操作')
 await (b.op==='sync'?sync.run(b.id,true):sync.remove(b.id))
 }
 return c.json(await sync.list())
 }))
 router.get(base+'/certs',c=>guarded(c,async()=>c.json(await certStatus())))
 router.post(base+'/certs',c=>guarded(c,async()=>{
  const b=await c.req.json()
  if(b.op==='remove')return c.json(await removeCert(b.id))
  if(b.op==='site')return c.json(await saveSite(b))
  if(b.op==='drop')return c.json(await removeSite(b.id))
  return c.json(await saveCert(b))
 }))
 router.get(base+'/mcp-tokens',c=>guarded(c,async()=>c.json({address:adminMcp.address(c),tokens:await adminMcp.tokens()})))
 router.post(base+'/mcp-tokens',c=>guarded(c,async()=>{
  const b=await c.req.json(),person=String(c.get('auth').user.id)
  const next=b.op==='revoke'?await adminMcp.revoke(person,String(b.id||'')):await adminMcp.issue(person)
  return c.json({address:adminMcp.address(c),...next})
 }))
 router.get(base+'/services',c=>guarded(c,async()=>{
  const info=await mcp.list()
  return c.json(c.get('prismRole')==='member'?{address:info.address,skill:info.skill,services:[]}:info)
 }))
 router.post(base+'/services',c=>guarded(c,async()=>c.json(await mcp.save(await c.req.json(),String(c.get('auth').user.id)))))
 router.get(base+'/shares',c=>guarded(c,async()=>c.json(await shares.list())))
 router.get(base+'/shares/:id/log',c=>guarded(c,async()=>c.json(await shares.log(c.req.param('id')))))
 router.post(base+'/shares',c=>guarded(c,async()=>{
 const b=await c.req.json(),actor=String(c.get('auth').user.id)
 const made=await (b.op==='create'?shares.create(b,actor):shares.update(b,actor))
 return c.json({made,...await shares.list()})
 }))
 router.post(base+'/bundles',c=>guarded(c,async()=>{
 await shares.saveBundle(await c.req.json(),String(c.get('auth').user.id))
 return c.json(await shares.list())
 }))
 router.get(base+'/zip/:hash',c=>guarded(c,()=>file(c,c.req.param('hash'))))
 router.post(base+'/share',c=>guarded(c,async()=>{
 const {hash}=await c.req.json()
 await get(hash)
 const ticket=token()
 await db('prism.shares').where('expires','<',db.fn.now()).del()
 await db('prism.shares').insert({digest:sha(ticket),hash,expires:new Date(Date.now()+86400000)})
 return c.json({ticket})
 }))
 router.post(base+'/change',c=>guarded(c,async()=>{
 const user=c.get('auth').user
 return c.json(await applyChange(db,{id:String(user.id),name:user.name},await c.req.json()))
 }))
 return router
})
