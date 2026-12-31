import {randomUUID} from 'node:crypto'
import {check,sha,token,health,put,detect,evaluate,get} from './prism-storage.mjs'
import {applyChange,currentRevision} from './prism-change.mjs'
import {open,seal} from './prism-gate.mjs'
import {certStatus,removeCert} from './prism-certs.mjs'

const versionsKnown=['2025-06-18','2025-03-26','2024-11-05']
const labels=['','专家','技能','MCP','客户','系统']
const text=(v,isError)=>({content:[{type:'text',text:typeof v==='string'?v:JSON.stringify(v,null,2)}],...isError?{isError:true}:{}})
const obj=(properties,required=[])=>({type:'object',properties,required,additionalProperties:false})
const str=(description)=>({type:'string',description})
const num=(description)=>({type:'integer',description})
const bool=(description)=>({type:'boolean',description})
const confirm=str('高风险操作第一次调用会返回确认码。确认后原样再调一次，并带上这个 confirm。')
const versions=r=>[r,...r.history||[]]
const brief=r=>({id:r.id,type:labels[r.type]||r.type,name:r.name,identifier:r.identifier,version:r.version,status:r.status,deleted:!!r.deleted,description:r.description||''})

function tool(name,title,description,properties,required=[],readOnly=false){
 return {name,title,description,inputSchema:obj({...properties,confirm},required),annotations:{readOnlyHint:readOnly,destructiveHint:!readOnly}}
}
const tools=[
 tool('admin_overview','运营概览','查看产品、客户、授权、调用和仓库的汇总，以及服务是否正常。',{},[],true),
 tool('admin_products','产品列表','列出专家、技能、MCP 和系统。可按类型、状态或关键词筛选。',{type:str('专家、技能、MCP 或系统'),status:str('草稿、已发布、已停用'),q:str('名称或标识'),deleted:bool('是否只看已删除')},[],true),
 tool('admin_product','产品详情','查看一个产品的版本、检查结果、授权和操作记录。',{id:num('产品编号'),identifier:str('产品标识')},[],true),
 tool('admin_customers','客户列表','列出企业客户。',{q:str('名称、联系人或邮箱'),deleted:bool('是否只看已删除')},[],true),
 tool('admin_licenses','授权列表','列出授权。完整密钥不会再次返回。',{customer:num('客户编号'),paused:bool('是否只看已暂停')},[],true),
 tool('admin_logs','调用记录','查看最近的调用记录。',{customer:num('客户编号'),product:num('产品编号'),limit:num('最多返回多少条，默认 50，最多 200')},[],true),
 tool('admin_repos','代码仓库','列出正在同步的开发仓库。',{},[],true),
 tool('admin_shares','分享和组合包','列出分享链接、组合包和可打包的已发布产品。',{},[],true),
 tool('admin_share_log','分享访问记录','查看一条分享最近的访问记录。',{id:str('分享编号')},['id'],true),
 tool('admin_accounts','账号列表','列出平台账号，以及是否已开通工作台和代码仓库账号。',{q:str('姓名、用户名或邮箱'),page:num('页码，从 1 开始')},[],true),
 tool('admin_services','MCP 在线服务','查看客户 MCP 地址，以及各 MCP 产品是否已连接在线服务。请求头的值不会返回。',{},[],true),
 tool('admin_certs','HTTPS 证书','查看各入口证书是否就绪。私钥不会返回。',{},[],true),
 tool('admin_evaluation','评测报告','查看某个产品版本的静态评测报告。',{id:num('产品编号'),version:str('版本号')},['id','version'],true),
 tool('admin_detect','识别仓库','从已绑定的 Gitea 仓库识别专家、技能、MCP 或系统。',{type:num('1 专家、2 技能、3 MCP、5 系统'),url:str('仓库地址'),path:str('仓库内路径，可空'),ref:str('分支，可空')},['type','url'],true),
 tool('admin_upload','上传 ZIP','上传 20 MB 以内的 ZIP，返回文件指纹，供保存产品时使用。',{file:str('文件名，需以 .zip 结尾'),zip:str('ZIP 的 Base64')},['file','zip']),
 tool('admin_customer_save','保存客户','新建或更新企业客户。新建时不要填 id。',{id:num('客户编号，更新时必填'),name:str('客户名称'),contact:str('联系人'),email:str('邮箱'),owner:str('负责人'),description:str('说明'),deleted:bool('删除或恢复')},['name']),
 tool('admin_license_save','保存授权','新建授权，或修改套餐、到期时间和暂停状态。新建时完整密钥只返回一次。',{id:str('授权编号，更新时必填'),customer:num('客户编号，新建时必填'),plan:str('体验版、专业版或旗舰版'),end:num('到期时间的毫秒时间戳，永久则不填'),paused:bool('是否暂停')}),
 tool('admin_product_save','保存产品','新建或更新产品。更换内容时必须升高版本号。',{id:num('产品编号，更新时必填'),type:num('1 专家、2 技能、3 MCP、5 系统'),name:str('名称'),identifier:str('英文标识'),version:str('版本号'),description:str('说明'),runtime:str('运行环境或交付方式'),status:str('草稿、已发布或已停用'),customerIds:{type:'array',items:{type:'integer'},description:'所属客户编号'},hash:str('已上传 ZIP 的指纹'),file:str('ZIP 文件名'),repo:{type:'object',description:'仓库来源，含 url、path、ref'},systemUrl:str('系统访问网址'),deleted:bool('删除或恢复')},['type','name','identifier','version']),
 tool('admin_product_action','产品操作','检查、发布、撤回、停用、恢复草稿，或设置授权。',{id:num('产品编号'),action:str('scan、release、status 或 grants'),version:str('版本号'),status:str('草稿或已停用'),note:str('发布说明'),grants:{type:'array',items:{type:'string'},description:'授权编号列表'},text:str('操作说明')},['id','action']),
 tool('admin_repo_add','添加同步仓库','把已有 Gitea 仓库加入自动同步。',{url:str('仓库地址'),ref:str('分支，可空'),customer:num('所属企业客户编号，可空')},['url']),
 tool('admin_repo_sync','立即同步','立即检查一个仓库的新提交。',{id:num('仓库编号')},['id']),
 tool('admin_repo_create','新建开发仓库','从模板新建私有仓库并开启同步。创建人默认拥有管理权限。',{name:str('小写字母、数字和连字符'),description:str('说明'),customer:num('所属企业客户编号，可空'),members:{type:'array',items:{type:'object'},description:'[{id,name,permission}]，permission 为 read、write 或 admin'}},['name']),
 tool('admin_repo_member','仓库成员','设置或移除仓库成员权限。',{id:num('仓库编号'),person:str('平台账号编号'),permission:str('read、write、admin，空则移除')},['id','person']),
 tool('admin_repo_remove','停止同步','停止同步一个仓库。已有产品和版本会保留。',{id:num('仓库编号')},['id']),
 tool('admin_bundle_save','保存组合包','新建或更新组合包，需 2 至 20 个已发布产品。',{id:num('组合包编号，更新时必填'),name:str('名称'),text:str('介绍'),items:{type:'array',items:{type:'array'},description:'[[产品编号, 版本号], ...]'}},['name','items']),
 tool('admin_bundle_delete','删除组合包','删除还没有分享的组合包。',{id:num('组合包编号')},['id']),
 tool('admin_share_create','创建分享','创建提取码或授权 key 分享。默认有效期 24 小时，AI 下载链接跟随分享有效期。提取码只返回一次。',{target:str('p产品编号 或 b组合包编号'),mode:str('code 或 key'),license:str('授权编号，key 方式必填'),hours:num('有效小时数，默认 24'),days:{type:['integer','null'],description:'有效天数（兼容旧接口），null 为永久'},expiresAt:{type:['integer','null'],description:'自定义到期时间，毫秒时间戳；null 为永久，优先于 hours 和 days'},max:num('下载次数，不限则不填'),ways:{type:'array',items:{type:'string'},description:'online、download'},note:str('备注'),ask:str('效果示例提问'),answer:str('效果示例回答')},['target','mode']),
 tool('admin_share_update','更新分享','停用、恢复、增加次数、修改有效期或更换提取码。新提取码只返回一次。',{id:str('分享编号'),op:str('stop、resume、more、expiry 或 code'),hours:num('expiry 操作的有效小时数'),days:{type:['integer','null'],description:'expiry 操作的有效天数，null 为永久'},expiresAt:{type:['integer','null'],description:'expiry 操作的自定义到期毫秒时间戳，null 为永久'}},['id','op']),
 tool('admin_service_save','连接 MCP 服务','保存或关闭某个 MCP 产品的在线服务。',{product:num('产品编号'),url:str('Streamable HTTP 地址，关闭时不填'),headers:{type:'object',description:'请求头'},close:bool('关闭在线服务')},['product']),
 tool('admin_account_enroll','开通账号','为普通成员开通工作台，并确保代码仓库账号存在。',{id:str('平台账号编号')},['id']),
 tool('admin_cert_remove','移除证书','移除一个入口的 HTTPS 证书。',{id:str('portal、core、git 或 share')},['id']),
]

function risk(name,args){
 if(name==='admin_customer_save'&&args.deleted)return '删除客户「'+args.name+'」'
 if(name==='admin_license_save'&&args.paused)return '暂停授权'
 if(name==='admin_product_save'&&args.deleted)return '删除产品「'+args.name+'」'
 if(name==='admin_product_action'&&args.action==='status'&&args.status==='已停用')return '停用产品'
 if(name==='admin_product_action'&&args.action==='status'&&args.status==='草稿')return '撤回发布或恢复草稿'
 if(name==='admin_repo_remove')return '停止同步仓库'
 if(name==='admin_bundle_delete')return '删除组合包'
 if(name==='admin_share_update'&&(args.op==='stop'||args.op==='code'))return args.op==='stop'?'停用分享':'更换提取码'
 if(name==='admin_service_save'&&(args.close||args.url===null))return '关闭 MCP 在线服务'
 if(name==='admin_cert_remove')return '移除 HTTPS 证书'
}

export function createAdminMcp(db,{users,root,shares,sync,repos,accounts,mcp,actorName}){
 let setup
 const ready=()=>setup??=db.raw('CREATE TABLE IF NOT EXISTS prism.admin_tokens(id text primary key, person text not null, digest text unique not null, created timestamptz not null default now(), used timestamptz)').catch(e=>{setup=undefined;throw e})
 const members=()=>db('prism.portal_members'),used=new Map()

 async function holder(secret){
  if(!/^pa_[\w-]{43}$/.test(secret))return
  await ready()
  const row=await db('prism.admin_tokens').where({digest:sha(secret)}).first()
  if(!row)return
  const user=await users.get(row.person)
  if(!user||user.disabledAt||!await root(user.id))return
  await db('prism.admin_tokens').where({id:row.id}).update({used:db.fn.now()})
  return {id:user.id,name:user.name||actorName||'管理员',token:row.id}
 }
 async function tokens(){
  await ready()
  const rows=await db('prism.admin_tokens').orderBy('created','desc')
  return rows.map(r=>({id:r.id,person:r.person,created:+r.created,used:r.used?+r.used:null}))
 }
 async function issue(person){
  await ready()
  check(await root(person),'仅 Core 系统管理员可创建管理 MCP 凭证',403)
  check((await db('prism.admin_tokens').where({person}).count('* as n').first()).n<10,'最多保留 10 个管理 MCP 凭证，请先撤销不用的')
  const secret='pa_'+token()
  const id='adm_'+token().slice(0,12)+secret.slice(-4)
  await db('prism.admin_tokens').insert({id,person,digest:sha(secret)})
  await db('prism.audit').insert({actor:person,event:'创建管理 MCP 凭证 · '+id})
  return {id,secret,tokens:await tokens()}
 }
 async function revoke(person,id){
  await ready()
  const row=await db('prism.admin_tokens').where({id}).first()
  check(row,'凭证不存在',404)
  await db('prism.admin_tokens').where({id}).del()
  await db('prism.audit').insert({actor:person,event:'撤销管理 MCP 凭证 · '+id})
  return {tokens:await tokens()}
 }

 async function state(){
  const people=await db('prism.customers').orderBy('id').pluck('data')
  const products=await db('prism.products').orderBy('id')
  const keys=await db('prism.licenses').orderBy('data','asc').pluck('data')
  return {revision:await currentRevision(db),people,products,keys}
 }
 async function change(who,body){
  try{return await applyChange(db,who,{...body,revision:await currentRevision(db)})}
  catch(e){
   if(e.status===409)return applyChange(db,who,{...body,revision:await currentRevision(db)})
   throw e
  }
 }
 const findProduct=(products,args)=>products.find(p=>args.id===p.id||args.identifier&&p.data.identifier.toLowerCase()===String(args.identifier).toLowerCase())

 async function run(who,name,args={}){
  const need=risk(name,args)
  if(need){
   const ticket=typeof args.confirm==='string'?open(args.confirm):null
   const same=ticket&&ticket.kind==='admin-confirm'&&ticket.user===who.id&&ticket.tool===name&&ticket.until>Date.now()&&ticket.hash===sha(JSON.stringify({...args,confirm:undefined}))&&!used.has(args.confirm)
   if(!same)return text('这是高风险操作：'+need+'。确认后请用相同参数再调用一次，并带上 confirm：\n'+seal({kind:'admin-confirm',user:who.id,tool:name,hash:sha(JSON.stringify({...args,confirm:undefined})),until:Date.now()+300000}))
   used.set(args.confirm,ticket.until)
   for(const [k,until] of used)if(until<Date.now())used.delete(k)
  }
  const data=await state()
  if(name==='admin_overview'){
   const live=data.products.filter(p=>!p.data.deleted)
   return text({products:live.length,published:live.filter(p=>p.dev.active).length,customers:data.people.filter(p=>!p.deleted).length,licenses:data.keys.length,paused:data.keys.filter(k=>k.paused).length,repos:(await sync.list()).length,health:await health()})
  }
  if(name==='admin_products'){
   const type={专家:1,技能:2,MCP:3,系统:5}[args.type]||Number(args.type)||0
   const q=String(args.q||'').trim().toLowerCase()
   return text(data.products.map(p=>p.data).filter(r=>!!r.deleted===!!args.deleted&&(!type||r.type===type)&&(!args.status||r.status===args.status)&&(!q||[r.name,r.identifier,r.description].join(' ').toLowerCase().includes(q))).map(brief))
  }
  if(name==='admin_product'){
   const row=findProduct(data.products,args)
   check(row,'找不到这个产品',404)
   return text({...brief(row.data),runtime:row.data.runtime,customerIds:row.data.customerIds||[],repo:row.data.repo,pack:row.data.pack&&{hash:row.data.pack.hash,file:row.data.pack.file},versions:versions(row.data).map(v=>v.version),dev:{active:row.dev.active,grants:row.dev.grants,tests:row.dev.tests,audit:(row.dev.audit||[]).slice(0,20)}})
  }
  if(name==='admin_customers'){
   const q=String(args.q||'').trim().toLowerCase()
   return text(data.people.filter(r=>!!r.deleted===!!args.deleted&&(!q||[r.name,r.contact,r.email,r.owner].join(' ').toLowerCase().includes(q))).map(r=>({id:r.id,name:r.name,contact:r.contact,email:r.email,owner:r.owner,deleted:!!r.deleted})))
  }
  if(name==='admin_licenses'){
   return text(data.keys.filter(k=>(args.customer===undefined||k.c===args.customer)&&(args.paused===undefined||k.paused===args.paused)).map(k=>({id:k.id,customer:k.c,name:data.people[k.c]?.name,plan:k.plan,paused:k.paused,end:k.end})))
  }
  if(name==='admin_logs'){
   const limit=Math.min(200,Math.max(1,Number(args.limit)||50))
   let q=db('prism.calls').select('id','customer as c','product as p','version','task','ok','ms',db.raw('(extract(epoch from ts)*1000)::float8 as t')).orderBy('id','desc').limit(limit)
   if(Number.isInteger(args.customer))q=q.where({customer:args.customer})
   if(Number.isInteger(args.product))q=q.where({product:args.product})
   return text(await q)
  }
  if(name==='admin_repos')return text(await sync.list())
  if(name==='admin_shares')return text(await shares.list())
  if(name==='admin_share_log')return text(await shares.log(String(args.id)))
  if(name==='admin_accounts'){
   await accounts.ready()
   const page=Math.max(1,Number(args.page)||1)
   const result=await users.list({kind:'person',page,pageSize:15,search:String(args.q||'').trim().slice(0,100)})
   const ids=result.items.map(u=>u.id)
   const enrolled=new Set(await members().whereIn('person',ids).pluck('person'))
   const synced=new Set(await db('prism.git_accounts').whereIn('person',ids).pluck('person'))
   return text({total:result.total,page,items:await Promise.all(result.items.map(async u=>({id:u.id,name:u.name,username:u.username,email:u.email,disabled:!!u.disabledAt,admin:await root(u.id),managed:enrolled.has(u.id),git:synced.has(u.id)})))})
  }
  if(name==='admin_services')return text(await mcp.list())
  if(name==='admin_certs')return text(await certStatus())
  if(name==='admin_evaluation'){
   const row=data.products.find(p=>p.id===args.id)
   const v=row&&versions(row.data).find(x=>x.version===args.version)
   check(v?.pack?.hash,'找不到该版本',404)
   return text({version:v.version,review:await evaluate(v,row.data.type)})
  }
  if(name==='admin_detect')return text(await detect({url:args.url,path:args.path||'',ref:args.ref||''},args.type))
  if(name==='admin_upload'){
   check(/\.zip$/i.test(args.file||''),'请上传 ZIP')
   const bytes=Buffer.from(String(args.zip||''),'base64')
   return text({hash:await put(bytes),file:args.file,size:bytes.length})
  }
  if(name==='admin_customer_save'){
   const rows=data.people
   const id=Number.isInteger(args.id)?args.id:rows.length
   const old=rows[id]||{id,type:4,name:'',owner:'',contact:'',email:'',version:'1.0.0',status:'已发布',description:'',identifier:'',runtime:'',deleted:false}
   check(!Number.isInteger(args.id)||rows[id],'客户不存在',404)
   return text(await change(who,{op:'customers',rows:[{...old,id,type:4,name:args.name,contact:args.contact??old.contact,email:args.email??old.email,owner:args.owner??old.owner,description:args.description??old.description,deleted:args.deleted??old.deleted}]}))
  }
  if(name==='admin_license_save'){
   const old=args.id&&data.keys.find(k=>k.id===args.id)
   check(!args.id||old,'授权不存在',404)
   const out=await change(who,{op:'license',key:{id:old?.id||'',c:old?old.c:args.customer,plan:args.plan||old?.plan,end:args.end===undefined?(old?old.end:null):args.end,paused:args.paused??old?.paused??false}})
   return text(out.secret?{...out,note:'完整密钥只显示这一次，请立即保存。'}:out)
  }
  if(name==='admin_product_save'){
   const old=Number.isInteger(args.id)?data.products.find(p=>p.id===args.id)?.data:null
   check(!Number.isInteger(args.id)||old,'产品不存在',404)
   const row={...(old||{id:0,owner:'',contact:'',email:'',status:'草稿',description:'',runtime:'',deleted:false}),id:old?old.id:0,type:args.type,name:args.name,identifier:args.identifier,version:args.version,description:args.description??old?.description??'',runtime:args.runtime??old?.runtime??'',status:args.status??old?.status??'草稿',customerIds:args.customerIds??old?.customerIds??[],deleted:args.deleted??old?.deleted??false}
   if(args.hash)row.pack={hash:args.hash,file:args.file||old?.pack?.file||'package.zip',size:(await get(args.hash)).length}
   else if(old?.pack)row.pack=old.pack
   if(args.repo)row.repo=args.repo
   else if(old?.repo)row.repo=old.repo
   if(args.systemUrl)row.systemUrl=args.systemUrl
   return text(await change(who,{op:'product',id:old?old.id:null,row}))
  }
  if(name==='admin_product_action'){
   const row=data.products.find(p=>p.id===args.id)
   check(row,'产品不存在',404)
   return text(await change(who,{op:'dev',id:args.id,action:args.action,version:args.version||row.data.version,status:args.status,note:args.note,grants:args.grants,text:args.text||args.action+' · '+row.data.name}))
  }
  if(name==='admin_repo_add'){await sync.add({url:args.url,ref:args.ref,customer:args.customer});return text(await sync.list())}
  if(name==='admin_repo_sync'){await sync.run(args.id,true);return text(await sync.list())}
  if(name==='admin_repo_create')return text({...await repos.create(args,who.id),list:await sync.list()})
  if(name==='admin_repo_member')return text(await repos.member(args,who.id))
  if(name==='admin_repo_remove'){await sync.remove(args.id);return text(await sync.list())}
  if(name==='admin_bundle_save'){await shares.saveBundle(args,who.id);return text(await shares.list())}
  if(name==='admin_bundle_delete'){await shares.saveBundle({id:args.id,op:'delete'},who.id);return text(await shares.list())}
  if(name==='admin_share_create'){
   const made=await shares.create(args,who.id)
   return text({made,note:made.code?'提取码只显示这一次，请立即保存。':undefined,...await shares.list()})
  }
  if(name==='admin_share_update'){
   const made=await shares.update(args,who.id)
   return text({made,note:made.code?'新提取码只显示这一次，请立即保存。':undefined,...await shares.list()})
  }
  if(name==='admin_service_save')return text(await mcp.save({product:args.product,url:args.close?null:args.url,headers:args.headers||{}},who.id))
  if(name==='admin_account_enroll'){
   check(typeof args.id==='string'&&/^(?:[0-9]{1,24}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.test(args.id),'账号编号无效')
   const u=await users.get(args.id)
   check(u?.kind==='person'&&!await root(args.id),'仅支持普通成员')
   await accounts.ready()
   if(!u.disabledAt)await members().insert({person:args.id}).onConflict('person').ignore()
   await accounts.ensure(args.id)
   return text({ok:true})
  }
  if(name==='admin_cert_remove')return text(await removeCert(args.id))
  return null
 }

 async function respond(who,m){
  const id=m?.id,ok=result=>({jsonrpc:'2.0',id,result}),error=(code,message)=>({jsonrpc:'2.0',id:id??null,error:{code,message}})
  if(m?.jsonrpc!=='2.0'||typeof m.method!=='string')return 'result' in (m||{})||'error' in (m||{})?null:error(-32600,'Invalid Request')
  if(id===undefined||id===null)return null
  if(m.method==='ping')return ok({})
  if(m.method==='initialize'){
   const want=m.params?.protocolVersion
   return ok({protocolVersion:versionsKnown.includes(want)?want:versionsKnown[0],capabilities:{tools:{}},serverInfo:{name:'prism-admin',title:'棱镜管理',version:'1.0.0'},
    instructions:'这是棱镜 AI 的管理 MCP，只接受管理凭证 pa_…，客户授权 key 不能用。先用只读工具查看现状，再执行写入。删除、停用、暂停、更换提取码、关闭服务和移除证书属于高风险操作：第一次调用会返回确认码，确认后用相同参数再调一次并带上 confirm。授权密钥和提取码只在创建或更换时返回一次。'})
  }
  if(m.method==='tools/list')return ok({tools})
  if(m.method==='tools/call'){
   const name=String(m.params?.name||'')
   if(!tools.some(t=>t.name===name))return error(-32602,'没有这个工具：'+name.slice(0,80))
   try{
    const out=await run(who,name,m.params?.arguments||{})
    return out?ok(out):error(-32602,'没有这个工具：'+name.slice(0,80))
   }catch(e){
    if(e.public)return ok(text(e.message,true))
    console.error('Prism admin MCP failed',e.name,e.code,e.message?.slice(0,150))
    return ok(text('服务请求失败，请检查连接和输入。',true))
   }
  }
  return error(-32601,'Method not found')
 }

 function mount(router,api,guarded){
  router.all(api+'/admin-mcp',c=>guarded(c,async()=>{
   const refuse=(status,message)=>c.json({jsonrpc:'2.0',id:null,error:{code:-32000,message}},status)
   const who=await holder((c.req.header('authorization')||'').replace(/^Bearer\s+/i,'').trim())
   if(!who)return refuse(401,'管理 MCP 凭证无效，请核对请求头 Authorization: Bearer pa_…')
   if(c.req.method!=='POST'){c.header('Allow','POST');return refuse(405,'Method not allowed')}
   let body
   try{body=await c.req.json()}catch{return c.json({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}},400)}
   const many=Array.isArray(body),list=many?body:[body]
   if(!list.length||list.length>20)return c.json({jsonrpc:'2.0',id:null,error:{code:-32600,message:'Invalid Request'}},400)
   const given=c.req.header('mcp-session-id')
   if(list.some(m=>m?.method==='initialize'))c.header('Mcp-Session-Id',/^[\w-]{8,80}$/.test(given||'')?given:randomUUID())
   const out=(await Promise.all(list.map(m=>respond(who,m)))).filter(Boolean)
   if(!out.length)return c.body(null,202)
   return c.json(many?out:out[0])
  }))
 }

 function address(c){
  const proto=(c.req.header('x-forwarded-proto')||'').split(',')[0].trim()||new URL(c.req.url).protocol.replace(':','')
  const host=(c.req.header('x-forwarded-host')||c.req.header('host')||'').split(',')[0].trim()
  return (host?proto+'://'+host:'')+'/main/api/prism/admin-mcp'
 }
 return {mount,holder,tokens,issue,revoke,address,tools}
}
