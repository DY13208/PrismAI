import {createHash,randomUUID} from 'node:crypto'
import {check,get,sha} from './prism-storage.mjs'
import {pack,unpack} from './prism-zip.mjs'
import {open,seal} from './prism-gate.mjs'
import {connect} from './prism-upstream.mjs'

const labels=['','专家','技能','MCP']
const versionsKnown=['2025-06-18','2025-03-26','2024-11-05']
const docs=/\.(md|txt|json|ya?ml|csv|toml)$/i
const types={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',svg:'image/svg+xml',pdf:'application/pdf'}
const short=v=>v.replace(/^(expert|skill|mcp)\./i,'')
const text=(v,isError)=>({content:[{type:'text',text:v}],...isError?{isError:true}:{}})
/** Clients put the server's name in front and allow 64 characters in all, so long names keep a distinct ending. */
function toolName(product,tool){
 const n=(short(product)+'_'+tool).replace(/[^\w-]+/g,'_')
 return n.length<=46?n:n.slice(0,39)+'_'+createHash('sha256').update(n).digest('hex').slice(0,6)
}
function decode(b){
 if(b.includes(0))return
 try{return new TextDecoder('utf-8',{fatal:true}).decode(b)}catch{}
}
const entry=`---
name: prism
description: 通过棱镜使用已授权的技能、AI 专家和 MCP 工具。用户提到棱镜，或要做的事可能有已授权的技能、专家可用时使用。
metadata:
  version: "1.0.0"
---

# 棱镜

技能和专家的内容保存在棱镜平台，每次使用时现取，不要凭记忆执行，也不要把内容保存到本地留用。

1. 调用棱镜 MCP 的 \`prism_list\`，查看当前授权可以使用的内容。
2. 选中技能或专家后，用 \`prism_open\` 打开，再按返回的说明完成任务。说明里提到的其他文件，用同一个工具加 \`path\` 读取。
3. 名称以产品名开头的工具来自已授权的 MCP 服务，直接调用。

- 找不到 \`prism_list\` 时，说明还没有连接棱镜 MCP，请用户按管理员提供的接入说明添加。
- 返回「已暂停」「已到期」或「未授权」时，把原文告诉用户，请他联系服务方，不要用别的办法代替。
`

/**
 * The address customers put in their AI client, together with their license key. Everything is read when it is used,
 * and the license is checked on every request, so pausing it or withdrawing a product takes effect at the next call.
 */
export function createMcp(db,{versions,url}){
 let setup
 const ready=()=>setup??=db.raw('CREATE TABLE IF NOT EXISTS prism.upstreams(product integer primary key references prism.products, url text not null, headers text not null, tools jsonb not null, checked timestamptz not null default now())').catch(e=>{setup=undefined;throw e})
 const clients=new Map(),packs=new Map(),refreshed=new Map()

 async function holder(secret){
  if(!/^pk_[\w-]{43}$/.test(secret))return
  const row=await db('prism.licenses as l').join('prism.customers as c','c.id','l.customer').where('l.digest',sha(secret)).select('l.data as license','c.data as customer').first()
  if(!row)return
  const k=row.license
  return {...k,reason:row.customer.deleted||k.paused?'这份授权已暂停，请联系服务方。':k.end!==null&&!(k.end>Date.now())?'这份授权已于 '+new Date(k.end).toLocaleDateString('zh-CN',{timeZone:'Asia/Shanghai'})+' 到期，请联系服务方续期。':''}
 }
 /** What the license may use now: released, checked and granted, by the same rules as downloads. */
 async function granted(k){
  if(k.reason)return []
  const rows=await db('prism.products').whereRaw("dev->'grants' @> ?::jsonb",[JSON.stringify([k.id])]).orderBy('id')
  return rows.flatMap(({id,data:r,dev:d})=>{
   const v=!r.deleted&&r.status!=='已停用'&&d.active&&versions(r).find(v=>v.version===d.active)
   return r.type!==5&&v&&d.tests[v.version]?.result==='通过'&&d.tests[v.version]?.source===v.pack?.hash?[{id,type:r.type,key:r.identifier,name:r.name,text:r.description||'',version:v.version,hash:v.pack.hash,main:v.pack.path||''}]:[]
  })
 }
 async function files(p){
  let hit=packs.get(p.hash)
  if(!hit){
   const all=(await unpack(await get(p.hash))).filter(f=>!f.path.startsWith('__MACOSX/')&&!f.path.endsWith('.DS_Store'))
   // People often zip the folder itself; paths are given as the author wrote them, without it.
   const root=all[0].path.split('/')[0]+'/',cut=all.every(f=>f.path.startsWith(root))&&!root.startsWith('.')?root.length:0
   hit={main:p.main.slice(cut),files:new Map(all.map(f=>[f.path.slice(cut),f.content])),size:all.reduce((n,f)=>n+f.content.length,0)}
   if([...packs.values()].reduce((n,x)=>n+x.size,hit.size)>96*1024*1024)packs.clear()
  }
  packs.set(p.hash,hit)
  return hit
 }
 const share=()=>typeof url==='function'?url():url
 const link=(k,p,path)=>share()+'/mcp/file/'+seal({kind:'file',license:k.id,product:p.id,hash:p.hash,path,until:Date.now()+600000})+'/'+encodeURIComponent(path.split('/').pop())
 function mainFile(p,pkg){
  if(p.type===2)return [...pkg.files.keys()].filter(f=>/(^|\/)SKILL\.md$/i.test(f)).sort((a,b)=>a.split('/').length-b.split('/').length)[0]||pkg.main
  if(/(^|\/)plugin\.json$/i.test(pkg.main))try{
   const {agentName,agents}=JSON.parse(decode(pkg.files.get(pkg.main))),base=pkg.main.split('/').slice(0,-2).map(s=>s+'/').join('')
   for(const f of ['agents/'+agentName+'.md',...[agents].flat().filter(a=>typeof a==='string').map(a=>a.replace(/^\.\//,''))])if(pkg.files.has(base+f))return base+f
  }catch{}
  return pkg.main
 }
 async function show(k,p,path){
  const pkg=await files(p)
  const name=path?path.replace(/^\.?\/+/,''):mainFile(p,pkg),bytes=pkg.files.get(name)
  if(!bytes)return text('没有这个文件：'+name+'。可用文件：\n'+[...pkg.files.keys()].join('\n'),true)
  const body=bytes.length<=262144?decode(bytes):undefined
  if(path)return text(docs.test(name)&&body!==undefined?body:'需要保存成文件或运行时，从这里下载，10 分钟内有效：\n'+link(k,p,name)+(body!==undefined?'\n\n内容：\n\n'+body:''))
  if(body===undefined)return text('入口文件无法读取，请联系服务方。',true)
  const others=[...pkg.files.keys()].filter(f=>f!==name)
  return text('# '+labels[p.type]+'：'+p.name+' v'+p.version+'\n\n'+(p.type===1?'请以下面这位专家的身份和方法完成用户的任务。':'请按下面的说明完成用户的任务。')+'只在本次任务中使用，不要保存到本地。\n'
   +(others.length?'\n说明里提到的其他文件，用 prism_open 传 product="'+p.key+'" 和 path 读取：\n'+others.slice(0,200).map(f=>'- '+f).join('\n')+'\n':'')
   +'\n来自 '+name+'：\n\n---\n\n'+body)
 }

 const client=row=>{
  let c=clients.get(row.product)
  if(!c||c.mark!==row.url+row.headers)clients.set(row.product,c={mark:row.url+row.headers,...connect(row.url,open(row.headers)||{})})
  return c
 }
 /** The tools of licensed services. The saved list is used at once and renewed behind it. */
 async function services(list){
  const mine=list.filter(p=>p.type===3)
  if(!mine.length)return []
  await ready()
  const rows=await db('prism.upstreams').whereIn('product',mine.map(p=>p.id))
  return rows.flatMap(row=>{
   const p=mine.find(p=>p.id===row.product)
   if(!((refreshed.get(p.id)||0)>Date.now()-300000)){
    refreshed.set(p.id,Date.now())
    client(row).tools().then(tools=>db('prism.upstreams').where({product:p.id,url:row.url}).update({tools:JSON.stringify(tools),checked:db.fn.now()})).catch(()=>{})
   }
   return row.tools.map(t=>({p,row,tool:t.name,shown:{...t,name:toolName(p.key,t.name),description:'【'+p.name+'】'+(t.description||t.title||t.name)}}))
  })
 }
 const own=list=>{
  const usable=list.filter(p=>p.type!==3)
  return [
   {name:'prism_list',title:'查看可用内容',description:'列出当前授权可以使用的技能、AI 专家和 MCP 服务，以及授权的到期时间。',inputSchema:{type:'object',properties:{}},annotations:{readOnlyHint:true}},
   {name:'prism_open',title:'打开技能或专家',description:'取得一个技能或专家的完整说明，然后按说明完成用户的任务。用户要做的事符合下面某一项时，先打开它再动手：\n'+(usable.map(p=>'- '+p.key+'（'+labels[p.type]+'）'+p.name+'：'+p.text.replace(/\s+/g,' ').slice(0,160)).join('\n')||'（目前没有）'),
    inputSchema:{type:'object',properties:{product:{type:'string',description:'产品标识，例如 '+(usable[0]?.key||'skill.order-report')},path:{type:'string',description:'可选。读取其中的另一个文件时填写它的路径'}},required:['product']},annotations:{readOnlyHint:true}},
  ]
 }
 const record=(k,p,task,ok,ms)=>db('prism.calls').insert({license:k.id,customer:k.c,product:p.id,version:p.version,task,ok,ms:Math.min(ms,86400000)}).catch(e=>console.error('Prism call not recorded',e.code))

 async function call(k,task,name,args={}){
  if(k.reason)return text(k.reason,true)
  const list=await granted(k)
  if(name==='prism_list'){
   const online=new Set((await services(list)).map(s=>s.p.id))
   const lines=list.map(p=>'- '+p.key+'｜'+labels[p.type]+'｜'+p.name+' v'+p.version+'\n  '+(p.text||'没有说明').replace(/\s+/g,' ').slice(0,300)+(p.type===3?'\n  '+(online.has(p.id)?'工具名以 '+toolName(p.key,'')+' 开头，直接调用。刚开通而看不到工具时，请重新连接棱镜。':'这个服务没有提供在线使用，请联系服务方。'):''))
   return text((lines.length?'可以使用以下内容：\n\n'+lines.join('\n'):'这份授权还没有关联任何内容，请联系服务方。')+'\n\n授权有效期：'+(k.end===null?'永久有效':new Date(k.end).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false})))
  }
  if(name==='prism_open'){
   const want=String(args.product||'').trim().toLowerCase()
   const p=list.find(p=>p.key.toLowerCase()===want)||list.find(p=>short(p.key).toLowerCase()===want||p.name.toLowerCase()===want)
   if(!p)return text('没有找到「'+want.slice(0,80)+'」，或这份授权没有开通它。可用 prism_list 查看。',true)
   if(p.type===3)return text('这是 MCP 服务，直接调用名称以 '+toolName(p.key,'')+' 开头的工具。',true)
   const from=Date.now()
   try{
    const out=await show(k,p,typeof args.path==='string'?args.path:'')
    // Reading further files belongs to the same use.
    if(!args.path)await record(k,p,task,!out.isError,Date.now()-from)
    return out
   }catch(e){
    await record(k,p,task,false,Date.now()-from)
    console.error('Prism product not readable',p.key,e.name,e.message?.slice(0,150))
    return text('内容暂时无法读取，请稍后再试或联系服务方。',true)
   }
  }
  const hit=(await services(list)).find(s=>s.shown.name===name)
  if(!hit)return null
  const from=Date.now()
  try{
   const out=await client(hit.row).call(hit.tool,args)
   await record(k,hit.p,task,!out?.isError,Date.now()-from)
   return out
  }catch(e){
   await record(k,hit.p,task,false,Date.now()-from)
   return text('「'+hit.p.name+'」没有完成：'+(e.public?e.message:'服务出错')+'。',true)
  }
 }
 async function respond(k,task,m){
  const id=m?.id,ok=result=>({jsonrpc:'2.0',id,result}),error=(code,message)=>({jsonrpc:'2.0',id:id??null,error:{code,message}})
  if(m?.jsonrpc!=='2.0'||typeof m.method!=='string')return 'result' in (m||{})||'error' in (m||{})?null:error(-32600,'Invalid Request')
  if(id===undefined||id===null)return null
  if(m.method==='ping')return ok({})
  if(m.method==='initialize'){
   const want=m.params?.protocolVersion
   return ok({protocolVersion:versionsKnown.includes(want)?want:versionsKnown[0],capabilities:{tools:{}},serverInfo:{name:'prism',title:'棱镜',version:'1.0.0'},
    instructions:k.reason||'棱镜提供已授权的技能、AI 专家和 MCP 工具。用户的任务可能用得上时，先看 prism_open 说明里的清单或调用 prism_list，再用 prism_open 打开并按内容执行。内容每次现取，不要保存到本地。'})
  }
  if(m.method==='tools/list'){
   const list=await granted(k)
   return ok({tools:[...own(list),...(await services(list)).map(s=>s.shown)]})
  }
  if(m.method==='tools/call'){
   const out=await call(k,task,String(m.params?.name||''),m.params?.arguments||{})
   return out?ok(out):error(-32602,'没有这个工具，或授权不包含它：'+String(m.params?.name).slice(0,80))
  }
  return error(-32601,'Method not found')
 }

 function mount(router,api,guarded){
  router.get(api+'/mcp/skill.zip',c=>guarded(c,async()=>{
   c.header('Content-Type','application/zip')
   c.header('Content-Disposition','attachment; filename="prism.zip"')
   return c.body(await pack([{path:'prism/SKILL.md',content:Buffer.from(entry)}]))
  }))
  router.get(api+'/mcp/file/:ticket/:name',c=>guarded(c,async()=>{
   const t=open(c.req.param('ticket'))
   check(t?.kind==='file'&&t.until>Date.now(),'下载地址已失效，请重新获取',404)
   const row=await db('prism.licenses as l').join('prism.customers as c','c.id','l.customer').where('l.id',t.license).select('l.data as k','c.data as customer').first()
   check(row&&!row.customer.deleted&&!row.k.paused&&(row.k.end===null||row.k.end>Date.now()),'授权无效、暂停或已过期',403)
   const p=(await granted(row.k)).find(p=>p.id===t.product&&p.hash===t.hash)
   const bytes=p&&(await files(p)).files.get(t.path)
   check(bytes,'文件不存在，或授权已变更',404)
   c.header('Content-Type',types[t.path.split('.').pop().toLowerCase()]||'application/octet-stream')
   c.header('X-Content-Type-Options','nosniff')
   c.header('Content-Security-Policy',"sandbox; default-src 'none'")
   c.header('Content-Disposition',"attachment; filename*=UTF-8''"+encodeURIComponent(t.path.split('/').pop()).replace(/['()]/g,escape))
   return c.body(bytes)
  }))
  router.all(api+'/mcp',c=>guarded(c,async()=>{
   const refuse=(status,message)=>c.json({jsonrpc:'2.0',id:null,error:{code:-32000,message}},status)
   const k=await holder((c.req.header('authorization')||'').replace(/^Bearer\s+/i,'').trim())
   if(!k)return refuse(401,'授权 key 无效，请核对请求头 Authorization: Bearer pk_…')
   if(c.req.method!=='POST'){c.header('Allow','POST');return refuse(405,'Method not allowed')}
   let body
   try{body=await c.req.json()}catch{return c.json({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}},400)}
   const many=Array.isArray(body),list=many?body:[body]
   if(!list.length||list.length>20)return c.json({jsonrpc:'2.0',id:null,error:{code:-32600,message:'Invalid Request'}},400)
   const given=c.req.header('mcp-session-id')
   const task=/^[\w-]{8,80}$/.test(given||'')?given:randomUUID()
   if(list.some(m=>m?.method==='initialize'))c.header('Mcp-Session-Id',task)
   const out=(await Promise.all(list.map(m=>respond(k,task,m)))).filter(Boolean)
   if(!out.length)return c.body(null,202)
   return c.json(many?out:out[0])
  }))
 }

 async function list(){
  await ready()
  const rows=await db('prism.upstreams').orderBy('product')
  return {address:share()+'/mcp',skill:share()+'/mcp/skill.zip',services:rows.map(r=>({product:r.product,url:r.url,headers:Object.keys(open(r.headers)||{}),tools:r.tools.map(t=>({name:toolName('',t.name).slice(1),text:t.description||t.title||''})),checked:+r.checked}))}
 }
 async function save(b,actor){
  await ready()
  const p=Number.isInteger(b.product)&&await db('prism.products').where({id:b.product}).first()
  check(p&&p.data.type===3&&!p.data.deleted,'请选择 MCP 产品')
  const old=await db('prism.upstreams').where({product:p.id}).first()
  let event='关闭在线服务'
  if(b.url===null)await db('prism.upstreams').where({product:p.id}).del()
  else{
   let u
   try{u=new URL(String(b.url||'').trim())}catch{check(false,'请填写服务地址，例如 http://192.168.1.20:3000/mcp')}
   check(['http:','https:'].includes(u.protocol)&&!u.username&&!u.password&&u.href.length<=500,'服务地址无效')
   check(b.headers&&typeof b.headers==='object'&&Object.keys(b.headers).length<=10,'请求头无效')
   const before=open(old?.headers)||{},headers={}
   for(const [name,value] of Object.entries(b.headers)){
    check(/^[A-Za-z0-9-]{1,60}$/.test(name)&&!/^(host|content-length|content-type|connection|transfer-encoding|accept|mcp-.*)$/i.test(name),'请求头名称无效：'+name.slice(0,60))
    // Saved values are never sent back to the page, which returns null for the ones it leaves alone. A new address
    // does not receive the old one's secrets.
    if(value===null){
     check(old&&new URL(old.url).origin===u.origin&&name in before,'请重新填写请求头 '+name+' 的值')
     headers[name]=before[name]
    }else{
     check(typeof value==='string'&&value&&value.length<=4000&&/^[\x20-\x7e]+$/.test(value),'请求头 '+name+' 的值无效')
     headers[name]=value
    }
   }
   let tools
   try{tools=await connect(u.href,headers).tools()}catch(e){check(false,'没有连接成功：'+(e.public?e.message:'请核对地址')+'。未保存。')}
   check(tools.length,'服务可以连接，但没有提供任何工具。未保存。')
   const row={url:u.href,headers:seal(headers),tools:JSON.stringify(tools),checked:db.fn.now()}
   await db('prism.upstreams').insert({product:p.id,...row}).onConflict('product').merge(row)
   refreshed.set(p.id,Date.now())
   event='设置在线服务 · '+u.origin+' · '+tools.length+' 个工具'
  }
  await db('prism.audit').insert({actor,event:event+' · '+p.data.name})
  return list()
 }
 return {mount,list,save}
}
