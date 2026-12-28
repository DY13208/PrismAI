import {Hono} from 'hono'
import {authenticationToken,userAdministrationServiceToken} from '@nocobase/app-plugin-authentication'
import {authorizationToken} from '@nocobase/app-plugin-authorization/server'
import {defineApiRoutes} from '@nocobase/app-server/router'
import knex from 'knex'
import devkit from './prism-devkit.mjs'
import {createSync} from './prism-sync.mjs'
import {createRepos} from './prism-repos.mjs'
import {createAccounts} from './prism-accounts.mjs'
import {addGate} from './prism-gate.mjs'
import {createShares,shareOrigin} from './prism-share.mjs'
import {createMcp} from './prism-mcp.mjs'
import {mountGuard,packageBytes} from './prism-guard.mjs'
import {health,get,put,detect,source,scan,evaluate,sha,token,check,gitOrigin} from './prism-storage.mjs'
import {certStatus,saveCert,removeCert} from './prism-certs.mjs'

const versions=r=>[r,...r.history||[]]
const fresh=()=>({tests:{},grants:[],audit:[]})
const signature=v=>v.pack?.hash||'-'
function report(v,info){return {result:'通过',date:Date.now(),source:signature(v),reason:'服务端已校验 SHA-256、ZIP 结构和入口 '+info.path+'，共 '+info.files+' 个文件。未执行代码。'+(info.notes?.length?'提醒：'+info.notes.join('；')+'。':'')}}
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
 accounts.tick()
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
 const base=api+'/admin'
 router.use(base+'/*',auth.required(),async(c,next)=>{
 const user=c.get('auth')
 if(!user||user.credential||c.req.header('x-api-key')||await auth.isScopedSession(user,c.req.raw))return c.json({error:'需管理员登录'},403)
 if(!await root(user.user.id)||c.req.header('x-prism')!=='1')return c.json({error:'仅 Core 系统管理员可操作棱镜 AI'},403)
 await next()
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
 return c.json({...data,git:gitOrigin(),logs:await logs()})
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
 router.get(base+'/repos',c=>guarded(c,async()=>c.json(await sync.list())))
 router.get(base+'/repos/:id/members',c=>guarded(c,async()=>c.json(await repos.members(Number(c.req.param('id'))))))
// Only explicitly enrolled people may use the portal's downstream identities.
 const members=()=>db('prism.portal_members')
 router.get(api+'/portal',auth.required(),c=>guarded(c,async()=>{
  const a=c.get('auth')
  check(a?.user&&!a.credential&&!c.req.header('x-api-key')&&!await auth.isScopedSession(a,c.req.raw),'请使用工作台登录',403)
  const u=await users.get(a.user.id)
  check(u?.kind==='person'&&!u.disabledAt,'账号不可用',403)
  await accounts.ready()
  const admin=await root(u.id)
  check(admin||await members().where({person:u.id}).first(),'尚未开通统一账号',403)
  // The workbench stays available when Gitea is briefly unreachable; the next sync retries the account.
  accounts.ensure(u.id).catch(e=>console.error('Prism accounts skipped',e.name,e.code,e.message?.slice(0,150)))
  return c.json({id:u.id,name:u.name,admin,verifiedEmail:u.emailVerified?u.email:null})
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
  const enrolled=new Set(await members().whereIn('person',ids).pluck('person'))
  const synced=new Set(await db('prism.git_accounts').whereIn('person',ids).pluck('person'))
  const items=await Promise.all(result.items.map(async u=>({
   id:u.id,name:u.name,username:u.username,email:u.email,disabled:!!u.disabledAt,
   admin:await root(u.id),managed:enrolled.has(u.id),git:synced.has(u.id)
  })))
  return c.json({items,total:result.total,pageSize})
 }))
 router.post(base+'/accounts',c=>guarded(c,async()=>{
  const {id}=await c.req.json()
  check(typeof id==='string'&&/^(?:[0-9]{1,24}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.test(id),'账号编号无效')
  const u=await users.get(id)
  check(u?.kind==='person'&&!await root(id),'仅支持普通成员')
  await accounts.ready()
  if(!u.disabledAt)await members().insert({person:id}).onConflict('person').ignore()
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
 else{
 check(Number.isInteger(b.id)&&['sync','remove'].includes(b.op),'未知操作')
 await (b.op==='sync'?sync.run(b.id,true):sync.remove(b.id))
 }
 return c.json(await sync.list())
 }))
 router.get(base+'/certs',c=>guarded(c,async()=>c.json(await certStatus())))
 router.post(base+'/certs',c=>guarded(c,async()=>{
  const b=await c.req.json()
  return c.json(b.op==='remove'?await removeCert(b.id):await saveCert(b))
 }))
 router.get(base+'/services',c=>guarded(c,async()=>c.json(await mcp.list())))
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
 const b=await c.req.json()
 const actor=String(c.get('auth').user.id)
 return c.json(await db.transaction(async tx=>{
 const rev=await tx('prism.revision').forUpdate().first()
 check(b.revision===rev.value,'数据已被其他窗口更新，请刷新后重试。',409)
 const out={revision:rev.value+1}
 let event=b.op
 if(b.op==='customers'){
 const rows=await tx('prism.customers').orderBy('id').pluck('data')
 check(Array.isArray(b.rows)&&b.rows.length>0&&b.rows.length<=5000,'请提交 1 至 5000 个客户')
 const names=new Map(rows.map(r=>[r.name.toLowerCase(),r.id]))
 for(const r of b.rows){
 check(Number.isInteger(r.id)&&r.id>=0&&r.id<=rows.length&&r.type===4&&r.name?.trim(),'客户信息无效')
 const n=r.name.trim().toLowerCase()
 check(!names.has(n)||names.get(n)===r.id,'客户名称已存在')
 names.set(n,r.id);rows[r.id]=r
 }
 await tx('prism.customers').insert(b.rows.map(data=>({id:data.id,data}))).onConflict('id').merge()
 event+=' '+b.rows.length
 }else if(b.op==='license'){
 const k=b.key
 check(Number.isInteger(k.c)&&(k.end===null||Number.isSafeInteger(k.end))&&typeof k.paused==='boolean'&&['体验版','专业版','旗舰版'].includes(k.plan),'授权参数无效')
 const existing=k.id&&await tx('prism.licenses').where('id',k.id).first()
 if(existing){
 check(existing.customer===k.c,'授权客户不可更换')
 out.key={...existing.data,paused:k.paused,end:k.end}
 await tx('prism.licenses').where('id',k.id).update({data:out.key})
 }else{
 check(!k.id&&(k.end===null||(k.end>Date.now()&&k.end<=Date.now()+3650*86400000)),'有效期不正确')
 const customer=await tx('prism.customers').where('id',k.c).first()
 check(customer&&!customer.data.deleted,'客户不存在')
 const secret='pk_'+token()
 out.secret=secret
 out.key={id:'lic_'+token().slice(0,12)+secret.slice(-4),c:k.c,plan:k.plan,end:k.end,paused:false}
 await tx('prism.licenses').insert({id:out.key.id,customer:k.c,digest:sha(secret),data:out.key})
 }
 event+=' '+out.key.id
 }else if(b.op==='product'||b.op==='dev'){
 // A sync may have added products since the page was loaded, so a new one is numbered here.
 const id=b.op==='product'&&b.id===null?Number((await tx('prism.products').count('* as n').first()).n):b.id
 if(b.id===null&&b.row)b.row.id=id
 const old=await tx('prism.products').where({id}).first()
 const d=old?.dev||fresh()
 const prior=d.active
 if(prior){d.releases??={};d.releases[prior]??={}}
 let r=old?.data
 if(b.op==='product'){
 const x=b.row
 check(Number.isInteger(id)&&id>=0&&x.id===id&&[1,2,3,5].includes(x.type)&&x.name?.trim()&&/^[\w][\w.-]{0,127}$/.test(x.identifier)&&/^\d+(\.\d+){1,3}([-+][\w.-]+)?$/.test(x.version),'产品参数无效')
 check(r?r.type===x.type:id===Number((await tx('prism.products').count('* as n').first()).n),'产品编号冲突')
 check(!await tx('prism.products').whereNot({id}).whereRaw("lower(data->>'identifier')=lower(?)",[x.identifier]).first(),'标识已存在')
 if(x.customerIds!==undefined){
  const ids=x.customerIds
  check(Array.isArray(ids)&&ids.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=2147483647)&&new Set(ids).size===ids.length,'所属客户无效')
  const rows=ids.length?await tx('prism.customers').whereIn('id',ids):[]
  check(rows.length===ids.length&&rows.every(c=>!c.data.deleted||r?.customerIds?.includes(c.id)),'所属客户不存在或已删除，请刷新后重试')
 }else x.customerIds=r?.customerIds||[]
 if(x.type===5){
  check(['访问网址','下载安装包'].includes(x.runtime),'请选择系统交付方式')
  if(x.runtime==='访问网址'){
   let url
   try{url=new URL(x.systemUrl)}catch{}
   check(url&&['http:','https:'].includes(url.protocol)&&!url.username&&!url.password,'请填写有效的系统网址')
   x.systemUrl=url.href
   delete x.installer
  }else{
   delete x.systemUrl
   if(x.repo){
    const a=x.installer
    check(a&&/^[a-f0-9]{64}$/.test(a.hash)&&typeof a.file==='string'&&/\.zip$/i.test(a.file),'请单独上传客户安装包')
    if(!r||r.version!==x.version){
     await scan({pack:a,version:x.version},5)
     x.installer={file:a.file,hash:a.hash,size:(await get(a.hash)).length}
    }
   }else delete x.installer
  }
  if(r&&x.version===r.version){
   check(x.runtime===r.runtime&&x.systemUrl===r.systemUrl&&x.installer?.hash===r.installer?.hash,'更换交付内容时请更新版本号')
   x.installer=r.installer
  }
 }else{delete x.systemUrl;delete x.installer}
 const changed=!r||x.version!==r.version
 if(changed){
 check(!r||!versions(r).some(v=>v.version===x.version),'版本已存在，或刚从仓库同步过，请刷新后查看')
 x.history=r?[{...r,history:undefined},...r.history||[]]:[]
 delete x.mirror
 const info=await source(x)
 d.tests[x.version]=report(x,info)
 x.saved=Date.now()
 }else{
 check(x.pack?.hash===r.pack.hash&&JSON.stringify(x.repo)===JSON.stringify(r.repo),'更换来源时请更新版本号')
 Object.assign(x,{history:r.history,mirror:r.mirror,pack:r.pack,repo:r.repo,saved:r.saved})
 }
 if(x.status==='已停用')delete d.active
 else if(x.status==='已发布'&&(!r||(!changed&&r.status!=='已发布')))d.active=x.version
 else if(!changed&&x.status==='草稿'&&d.active===x.version)delete d.active
 r=x
 event=(r.deleted?'删除':old?'更新':'新增')+' · '+r.name+' v'+r.version
 }else{
 check(r&&!r.deleted,'产品不存在')
 const a=b.action
 const v=versions(r).find(v=>v.version===b.version)
 if(a==='scan'){
 check(v,'版本不存在')
 try{d.tests[v.version]=report(v,await scan(v,r.type))}
 catch(e){d.tests[v.version]={result:'未通过',date:Date.now(),source:signature(v),reason:e.public?e.message:'无法校验原件'}}
 }else if(a==='release'){
 check(v&&r.status!=='已停用'&&d.tests[v.version]?.result==='通过'&&d.tests[v.version]?.source===signature(v),'请先完成检查')
 await scan(v,r.type)
 d.active=v.version
 d.releases??={};d.releases[v.version]={date:Date.now(),note:String(b.note||'').trim().slice(0,300)}
 // Editing a draft withdraws it, so the current version stops being one once it is released.
 if(v===r)r.status='已发布'
 }else if(a==='status'){
 check(v===r&&['草稿','已停用'].includes(b.status),'请刷新后重新选择发布状态')
 const label=b.status==='已停用'?'停用':r.status==='已停用'?'恢复为草稿':'撤回发布'
 b.text=label+' · '+r.name+' · '+r.identifier+' v'+(d.active||r.version)
 r.status=b.status
 delete d.active
 }else if(a==='grants'){
 check(Array.isArray(b.grants)&&b.grants.length===(await tx('prism.licenses').whereIn('id',b.grants)).length,'密钥无效')
 d.grants=b.grants
 }else check(false,'无效操作')
 event=String(b.text).slice(0,300)
 }
 if(d.active&&prior!==d.active){d.releases??={};d.releases[d.active]??={date:Date.now()}}
 d.audit.unshift({date:Date.now(),text:event+' · '+c.get('auth').user.name})
 await tx('prism.products').insert({id,data:r,dev:d}).onConflict('id').merge()
 out.product=r;out.dev=d
 }else check(false,'未知操作')
 await tx('prism.audit').insert({actor,event})
 await tx('prism.revision').update({value:out.revision})
 return out
 }))
 }))
 return router
})
