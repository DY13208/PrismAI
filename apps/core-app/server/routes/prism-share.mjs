import {getCookie,setCookie} from 'hono/cookie'
import {randomInt} from 'node:crypto'
import page,{policy} from './prism-share-page.mjs'
import {check,get,sha,token} from './prism-storage.mjs'
import {httpsOrigin} from './prism-certs.mjs'
import {compareVersions,pack,unpack,pathsOf,changes} from './prism-zip.mjs'
import {protectedFiles,packageBytes} from './prism-guard.mjs'
import {day,shareEnd,effectiveEnd,ticketExpiry} from './prism-share-expiry.mjs'

const inventories=new Map()
function inventory(hash){
 if(!inventories.has(hash)){
  if(inventories.size>=64)inventories.delete(inventories.keys().next().value)
  const job=get(hash).then(bytes=>unpack(bytes)).then(files=>{
   const paths=pathsOf(files.map(f=>f.path))
   return new Map(files.filter(f=>paths.has(f.path)).map(f=>[paths.get(f.path),sha(f.content)]))
  }).catch(e=>{inventories.delete(hash);throw e})
  inventories.set(hash,job)
 }
 return inventories.get(hash)
}
const home='http://127.0.0.1:13004'
/** Where customers open links: SHARE_URL, which is the only address that needs to be reachable from outside. */
const shareHome=(()=>{
 try{return new URL(process.env.PRISM_SHARE_URL||home).origin}
 catch{console.error('SHARE_URL is not a valid address, using '+home);return home}
})()
export const shareOrigin=()=>httpsOrigin('share',process.env.SHARE_HOST,shareHome)
export const shareUrl=shareHome
const labels=['','专家','技能','MCP','','系统'],folders=['','experts','skills','mcp']
const pick=(letters,n)=>Array.from({length:n},()=>letters[randomInt(letters.length)]).join('')
const newCode=()=>{const c=pick('23456789ABCDEFGHJKMNPQRSTUVWXYZ',8);return c.slice(0,4)+'-'+c.slice(4)}
const plain=s=>s.toUpperCase().replace(/[\s-]/g,'')
const words=(v,max,name,needed)=>{
 const s=String(v??'').trim()
 check((s||!needed)&&s.length<=max,(needed&&!s?'请填写':'')+name+(s.length>max?'不能超过 '+max+' 字':''))
 return s
}
const closed={stopped:'这个分享已停用',paused:'这个授权已暂停',expired:'这个分享已到期',used:'下载次数已用完',empty:'分享的内容暂时不可用'}

// Guards against guessing. Kept in memory: a restart only forgives a few attempts.
const attempts=new Map()
function limit(key){
 const now=Date.now()
 if(attempts.size>5000)for(const [k,a] of attempts)if(a.until<now)attempts.delete(k)
 const a=attempts.get(key)
 const live=a&&a.until>now?a:{n:0,until:now+600000}
 check(live.n<10,'输错次数过多，请 10 分钟后再试',429)
 return ()=>{live.n++;attempts.set(key,live)}
}

/**
 * Links that hand a product or a bundle to a customer. A link accepts one credential: the code made for it, or the one
 * license it was made for. What it offers is read again on every request, so stopping it, pausing the license or
 * withdrawing a product takes effect at once.
 */
export function createShares(db,{versions}){
 // Created here and not in scripts/prism.sql, which only runs on an empty database.
 let setup
 const ready=()=>setup??=db.raw(`
CREATE TABLE IF NOT EXISTS prism.bundles(id integer generated always as identity primary key, data jsonb not null, updated timestamptz not null default now());
CREATE TABLE IF NOT EXISTS prism.links(id text primary key, target text not null, license text references prism.licenses, digest text, uses integer not null default 0, max integer, ends timestamptz, stopped boolean not null default false, data jsonb not null, created timestamptz not null default now(), CHECK((license is null)<>(digest is null)));
CREATE TABLE IF NOT EXISTS prism.passes(digest text primary key, link text not null references prism.links on delete cascade, kind text not null, item integer, expires timestamptz not null);
ALTER TABLE prism.passes ALTER COLUMN expires DROP NOT NULL;
CREATE TABLE IF NOT EXISTS prism.visits(id bigint generated always as identity primary key, link text not null references prism.links on delete cascade, event text not null, ts timestamptz not null default now());
CREATE INDEX IF NOT EXISTS prism_visits ON prism.visits(link,id DESC);`).catch(e=>{setup=undefined;throw e})
 /** MCP products whose service is connected, see prism-mcp.mjs. Skills and experts can always be used online. */
 async function served(tx){
  const {rows:[{found}]}=await tx.raw("SELECT to_regclass('prism.upstreams') IS NOT NULL AS found")
  return new Set(found?await tx('prism.upstreams').pluck('product'):[])
 }
 const visit=(link,event)=>db('prism.visits').insert({link,event})

 /** Versions a customer may receive: checked, and not newer than the released one. */
 function offered({data:r,dev:d}){
  if(r.deleted||r.status==='已停用'||!d.active)return []
  return versions(r).filter(v=>d.tests[v.version]?.result==='通过'&&d.tests[v.version]?.source===v.pack?.hash&&compareVersions(v.version,d.active)<=0)
   .sort((a,b)=>compareVersions(b.version,a.version))
 }
 function item(row,want){
  const v=row&&offered(row).find(v=>v.version===(want||row.dev.active))
  if(v&&row.data.type===5){
   const visit=v.runtime==='访问网址',file=visit?null:v.repo?v.installer:v.pack
   if(visit?!v.systemUrl:!file?.hash)return
   return {id:row.id,identifier:row.data.identifier,type:5,name:row.data.name,text:row.data.description||'',version:v.version,systemUrl:visit?v.systemUrl:undefined,hash:file?.hash,size:file?.size||0,updated:v.saved||0,grants:row.dev.grants}
  }
  return v&&{id:row.id,identifier:row.data.identifier,type:row.data.type,name:row.data.name,text:row.data.description||'',version:v.version,hash:v.pack.hash,entryPath:v.pack.path,size:v.pack.size||0,updated:v.saved||0,grants:row.dev.grants}
 }
 async function content(target,tx=db){
  const [,kind,id]=/^([pb])(\d{1,9})$/.exec(target)||[]
  check(kind,'请选择要分享的内容')
  const bundle=kind==='b'&&await tx('prism.bundles').where({id}).first()
  check(kind==='p'||bundle,'组合包不存在',404)
  const wanted=bundle?bundle.data.items:[[Number(id),'']]
  const rows=new Map((await tx('prism.products').whereIn('id',wanted.map(w=>w[0]))).map(r=>[r.id,r])),running=await served(tx)
  const items=wanted.map(([n,v])=>item(rows.get(n),v)).filter(Boolean).map(i=>({...i,online:i.type!==5&&(i.type!==3||running.has(i.id))}))
  if(bundle)return {label:'组合包',name:bundle.data.name,text:bundle.data.text,version:bundle.data.version,updated:+bundle.updated,items,total:wanted.length}
  const r=rows.get(Number(id))?.data
  check(r,'产品不存在',404)
  return {label:labels[r.type],name:r.name,text:r.description||'',version:items[0]?.version||r.version,updated:items[0]?.updated||r.saved||0,items,total:1}
 }
 /** A link with everything that decides whether it opens. */
 async function resolve(link){
  const c=await content(link.target)
  const key=link.license&&await db('prism.licenses as l').join('prism.customers as c','c.id','l.customer').where('l.id',link.license).select('l.data as license','l.digest','c.data as customer').first()
  const items=c.items.filter(i=>(!key||i.grants.includes(link.license))&&(i.type!==5||link.data.ways.includes(i.systemUrl?'visit':'download'))).map(({grants,...i})=>({...i,online:i.online&&link.data.ways.includes('online')}))
  // A service may have been disconnected since the link was made.
  const ways=link.data.ways.filter(w=>w!=='online'||items.some(i=>i.online))
  const ends=effectiveEnd(link.ends,key?.license.end),left=link.max===null?null:Math.max(0,link.max-link.uses)
  const state=link.stopped?'stopped':key&&(key.license.paused||key.customer.deleted)?'paused':ends!==null&&!(ends>Date.now())?'expired':!items.length||!ways.length?'empty':left===0?'used':'open'
  return {...c,items,ways,key,ends,left,state}
 }
 async function find(id){
  await ready()
  const link=/^[a-z0-9]{10}$/.test(id)&&await db('prism.links').where({id}).first()
  check(link,'链接不存在，请核对是否复制完整',404)
  return link
 }
 const view=(link,s,open)=>({
  name:s.name,label:s.label,text:s.text,version:s.version,updated:s.updated,mode:s.key?'key':'code',state:s.state,open,
  ask:link.data.ask||'',answer:link.data.answer||'',
  items:s.items.map(i=>({id:i.id,type:labels[i.type],name:i.name,text:i.text,version:i.version,...open?{identifier:i.identifier,size:i.size,online:i.online,systemUrl:i.systemUrl}:{}})),
  ...open?{client:s.key?.customer.name,ends:s.ends,left:s.left,ways:s.ways,address:s.ways.includes('online')?shareOrigin()+'/mcp':undefined}:{},
 })
 // Downloading stops at the limit, while a page that is already open stays readable.
 const usable=s=>s.state==='open'||s.state==='used'
 async function entered(c,link){
  const pass=getCookie(c,'prism_share')
  return !!pass&&!!await db('prism.passes').where({digest:sha(pass),link:link.id,kind:'visit'}).where('expires','>',db.fn.now()).first()
 }
 async function archive(link,s,only){
  const list=s.items.filter(i=>only===null||i.id===only)
  check(list.length,'内容不存在',404)
  if(list.length===1)return {name:list[0].name,version:list[0].version,bytes:link.license&&list[0].type!==5?await packageBytes(list[0],link.license,shareOrigin()):await get(list[0].hash)}
  const files=[]
  for(const i of list){
   const got=link.license?await protectedFiles(i,link.license,shareOrigin()):(await unpack(await get(i.hash))).filter(f=>!f.path.startsWith('__MACOSX/')),root=got[0].path.split('/')[0]+'/'
   const strip=got.every(f=>f.path.startsWith(root))?root.length:0
   const folder=folders[i.type]+'/'+i.identifier.replace(/^(expert|skill|mcp)\./i,'')+'/'
   files.push(...got.map(f=>({path:folder+f.path.slice(strip),content:f.content})))
  }
  files.unshift({path:'README.md',content:Buffer.from('# '+s.name+' v'+s.version+'\n\n'+s.text+'\n\n'+list.map(i=>'- `'+folders[i.type]+'/'+i.identifier.replace(/^(expert|skill|mcp)\./i,'')+'/`：'+i.name+' v'+i.version+'，'+labels[i.type]).join('\n')+'\n')})
  try{return {name:s.name,version:s.version,bytes:await pack(files)}}
  catch{check(false,'内容太多，无法合成一个压缩包，请逐个下载',413)}
 }
 function mount(router,api,guarded){
  const at=api+'/s/:id'
  router.get(at,c=>{
   c.header('Cache-Control','no-cache')
   c.header('Content-Security-Policy',policy)
   c.header('Referrer-Policy','no-referrer')
   c.header('X-Robots-Tag','noindex, nofollow')
   c.header('X-Content-Type-Options','nosniff')
   return c.html(page)
  })
  router.get(at+'/state',c=>guarded(c,async()=>{
   const link=await find(c.req.param('id')),s=await resolve(link)
   return c.json(view(link,s,usable(s)&&await entered(c,link)))
  }))
  router.get(at+'/history/:item',c=>guarded(c,async()=>{
   const link=await find(c.req.param('id')),s=await resolve(link)
   const selected=s.items.find(i=>String(i.id)===c.req.param('item'))
   check(usable(s)&&selected&&selected.type!==5,'版本不可用',404)
   const row=await db('prism.products').where({id:selected.id}).first()
   const list=offered(row).filter(v=>v.version===selected.version||
    (compareVersions(v.version,selected.version)<0&&(row.dev.releases?.[v.version]||v.status==='已发布')))
   check(list[0]?.pack.hash===selected.hash,'版本已调整，请刷新',409)
   const from=c.req.query('from'),to=c.req.query('to')
   if(!from&&!to)return c.json(list.map(v=>({version:v.version,date:row.dev.releases?.[v.version]?.date||v.saved,files:v.pack.files,size:v.pack.size})))
   check(await entered(c,link),'请先解锁再对比版本',401)
   const pair=[from,to].map(n=>list.find(v=>v.version===n))
   check(from!==to&&pair.every(Boolean),'版本不在分享范围内',404)
   const [before,after]=await Promise.all(pair.map(v=>inventory(v.pack.hash)))
   const counts=[0,0,0,0]
   for(const f of changes(before,after))counts[f.kind]++
   return c.json({counts})
  }))
  router.post(at+'/open',c=>guarded(c,async()=>{
   const link=await find(c.req.param('id'))
   const miss=limit(link.id+' '+(c.req.header('x-forwarded-for')||'').split(',').pop().trim())
   const {secret}=await c.req.json(),value=String(secret||'').trim().slice(0,200),isKey=value.startsWith('pk_')
   const s=await resolve(link)
   check(s.state==='open',closed[s.state],403)
   if(sha(s.key?value:plain(value))!==(s.key?s.key.digest:link.digest)){
    miss()
    check(false,s.key?isKey?'这个 key 不能打开此链接，请使用发送方为你开通的 key。':'授权 key 以 pk_ 开头，请检查是否复制完整。':isKey?'这个链接要用提取码打开，不能用授权 key。':'提取码不正确，请检查是否复制完整。',403)
   }
   const pass=token(),expires=new Date(Math.min(s.ends??Infinity,Date.now()+30*day))
   await db('prism.passes').where('expires','<',db.fn.now()).del()
   await db('prism.passes').insert({digest:sha(pass),link:link.id,kind:'visit',expires})
   setCookie(c,'prism_share',pass,{path:'/s/'+link.id,httpOnly:true,sameSite:'Strict',secure:shareOrigin().startsWith('https'),expires})
   await visit(link.id,s.key?'用授权 key 解锁':'用提取码解锁')
   return c.json(view(link,s,true))
  }))
  router.post(at+'/ticket',c=>guarded(c,async()=>{
   const link=await find(c.req.param('id')),s=await resolve(link),b=await c.req.json()
   check(await entered(c,link),'请刷新页面后重新解锁',401)
   check(s.state==='open',closed[s.state],403)
   check(link.data.ways.includes('download'),'这个分享只提供在线使用',403)
   check(b.item===null||s.items.some(i=>i.id===b.item),'内容不存在',404)
   const ticket=token()
   const {expires,expiresAt}=ticketExpiry(!!b.ai,link.data.aiExpiry==='share',s.ends)
   await db('prism.passes').insert({digest:sha(ticket),link:link.id,kind:b.ai?'ai':'file',item:b.item,expires})
   const path='/s/'+link.id+'/file/'+ticket
   return c.json({path,url:shareOrigin()+path,expiresAt})
  }))
  router.get(at+'/file/:ticket',c=>guarded(c,async()=>{
   const link=await find(c.req.param('id'))
   const pass=await db('prism.passes').where({digest:sha(c.req.param('ticket')),link:link.id}).whereIn('kind',['ai','file']).where(q=>q.where('expires','>',db.fn.now()).orWhere(q=>q.where({kind:'ai'}).whereNull('expires'))).first()
   check(pass,'下载地址已失效，请回到分享页重新获取',404)
   const s=await resolve(link)
   check(s.state==='open',closed[s.state],403)
   c.header('Content-Type','application/zip')
   // Clients may look before they download; only the download itself counts.
   if(c.req.method==='HEAD')return c.body(null)
   const {name,version,bytes}=await archive(link,s,pass.item)
   const [took]=await db('prism.links').where({id:link.id}).whereRaw('(max IS NULL OR uses<max)').update({uses:db.raw('uses+1')}).returning('uses')
   check(took,closed.used,403)
   if(pass.kind==='file')await db('prism.passes').where({digest:pass.digest}).del()
   await visit(link.id,(pass.kind==='ai'?'AI 下载「':'下载「')+name+'」v'+version)
   c.header('Content-Disposition',"attachment; filename=\"package.zip\"; filename*=UTF-8''"+encodeURIComponent((name+'-'+version+'.zip').replace(/[\\/:*?"<>|]/g,'_')).replace(/['()]/g,escape))
   return c.body(bytes)
  }))
 }

 /** Runs a change that also touches products, so pages holding older data are asked to refresh before they save. */
 const change=(actor,fn)=>db.transaction(async tx=>{
  await tx('prism.revision').forUpdate().first()
  const {event,...out}=await fn(tx)
  await tx('prism.audit').insert({actor,event})
  return out
 })
 async function grant(tx,license,items,name){
  const lacking=items.filter(i=>!i.grants.includes(license))
  for(const i of lacking){
   const {dev}=await tx('prism.products').where({id:i.id}).first('dev')
   dev.grants=[...new Set([...dev.grants,license])]
   dev.audit.unshift({date:Date.now(),text:'分享时关联授权 · '+license.slice(-4)+' · '+name})
   await tx('prism.products').where({id:i.id}).update({dev})
  }
  if(lacking.length)await tx('prism.revision').increment('value',1)
 }
 async function list(){
  await ready()
  const links=await db('prism.links').orderBy('created','desc'),out=[]
  for(const l of links){
   const s=await resolve(l)
   out.push({id:l.id,target:l.target,name:s.name,label:s.label,license:l.license,client:s.key?.customer.name,note:l.data.note||'',uses:l.uses,max:l.max,ends:s.ends,shareEnds:l.ends==null?null:+l.ends,aiExpiry:l.data.aiExpiry==='share'?'share':'24h',state:s.state,ways:l.data.ways,missing:s.total-s.items.length,created:+l.created})
  }
  const rows=await db('prism.products').orderBy('id'),running=await served(db)
  const counts=new Map()
  for(const {data} of rows)counts.set(data.name,(counts.get(data.name)||0)+1)
  const offers=rows.map(r=>({id:r.id,type:labels[r.data.type],name:counts.get(r.data.name)>1?r.data.name+' · '+r.data.identifier:r.data.name,grants:r.dev.grants,visit:r.data.type===5&&!!item(r)?.systemUrl,online:r.data.type!==5&&(r.data.type!==3||running.has(r.id)),versions:offered(r).map(v=>v.version)})).filter(o=>o.versions.length)
  const bundles=(await db('prism.bundles').orderBy('id')).map(b=>({id:b.id,updated:+b.updated,...b.data}))
  return {url:shareOrigin(),links:out,bundles,offers}
 }
 async function create(b,actor){
  await ready()
  return change(actor,async tx=>{
   const c=await content(String(b.target),tx)
   check(c.items.length===c.total,'内容里有产品未发布或已下架，请先处理')
   const data={note:words(b.note,40,'备注'),ask:words(b.ask,200,'客户提问'),answer:words(b.answer,600,'AI 回答'),aiExpiry:'share'}
   check(!data.ask===!data.answer,'效果示例要同时填写提问和回答')
   // Using something online needs a license; a code only downloads.
   const system=c.items.length===1&&c.items[0].type===5
   data.ways=system?[c.items[0].systemUrl?'visit':'download']:b.mode==='code'?['download']:['online','download'].filter(w=>Array.isArray(b.ways)&&b.ways.includes(w))
   check(data.ways.length,'请选择客户怎么使用')
   check(!data.ways.includes('online')||c.items.some(i=>i.online),'「'+c.name+'」还没有连接在线服务。请在产品详情中连接，或只提供下载')
   const offline=system||data.ways.includes('download')?[]:c.items.filter(i=>!i.online)
   check(!offline.length,offline.map(i=>'「'+i.name+'」').join('')+'还没有连接在线服务。请在产品详情中连接，或同时提供下载')
   const row={id:pick('23456789abcdefghjkmnpqrstuvwxyz',10),target:String(b.target),ends:shareEnd(b)}
   let code,who='提取码'
   if(b.mode==='key'){
    const k=await tx('prism.licenses as l').join('prism.customers as c','c.id','l.customer').where('l.id',String(b.license||'')).select('l.data as license','c.data as customer').first()
    check(k,'请选择客户授权')
    check(!k.license.paused&&(k.license.end===null||k.license.end>Date.now())&&!k.customer.deleted,'这个授权已暂停或到期，请先恢复')
    who=k.customer.name
    row.license=k.license.id
    await grant(tx,row.license,c.items,c.name)
   }else{
    check(b.mode==='code','请选择打开方式')
    check(b.max==null||(Number.isInteger(b.max)&&b.max>=1&&b.max<=1000),'下载次数为 1 至 1000 次')
    code=newCode()
    Object.assign(row,{digest:sha(plain(code)),max:data.ways.includes('visit')?null:b.max??null})
   }
   await tx('prism.links').insert({...row,data})
   return {id:row.id,code,event:'创建分享 · '+c.name+' · '+who}
  })
 }
 async function update(b,actor){
  const link=await find(String(b.id))
  let code
  await change(actor,async tx=>{
   const at=tx('prism.links').where({id:link.id})
   if(b.op==='stop'||b.op==='resume')await at.update({stopped:b.op==='stop'})
   else if(b.op==='expiry'){
    const current=await tx('prism.links').where({id:link.id}).forUpdate().first()
    await at.update({ends:shareEnd(b),data:{...current.data,aiExpiry:'share'}})
   }
   else if(b.op==='more'){check(link.max!==null,'这个分享不限次数');await at.increment('max',5)}
   else{
    check(b.op==='code'&&link.digest,'未知操作')
    code=newCode()
    await at.update({digest:sha(plain(code))})
    await tx('prism.passes').where({link:link.id}).del()
   }
   return {event:({stop:'停用分享',resume:'恢复分享',more:'增加下载次数',code:'更换提取码',expiry:'修改分享有效期'})[b.op]+' · '+link.id}
  })
  return {code}
 }
 async function saveBundle(b,actor){
  await ready()
  return change(actor,async tx=>{
   const old=b.id===undefined?undefined:await tx('prism.bundles').where({id:Number(b.id)||0}).forUpdate().first()
   check(b.id===undefined||old,'组合包不存在',404)
   if(b.op==='delete'){
    check(old,'组合包不存在',404)
    check(!await tx('prism.links').where({target:'b'+old.id}).first(),'这个组合包已有分享，不能删除')
    await tx('prism.bundles').where({id:old.id}).del()
    return {event:'删除组合包 · '+old.data.name}
   }
   const name=words(b.name,30,'名称',true),text=words(b.text,60,'介绍')
   check(!(await tx('prism.bundles')).some(x=>x.id!==old?.id&&x.data.name.toLowerCase()===name.toLowerCase()),'已有同名的组合包')
   check(Array.isArray(b.items)&&b.items.length>=2&&b.items.length<=20&&b.items.every(i=>Array.isArray(i)&&Number.isInteger(i[0])&&typeof i[1]==='string')&&new Set(b.items.map(i=>i[0])).size===b.items.length,'请选择 2 至 20 项内容')
   const items=b.items.map(i=>[i[0],i[1]]),rows=new Map((await tx('prism.products').whereIn('id',items.map(i=>i[0]))).map(r=>[r.id,r]))
   const got=items.map(([id,v])=>{const i=v&&item(rows.get(id),v);check(i,'「'+(rows.get(id)?.data.name||id)+'」没有可用的 v'+v+'，请重新选择');return i})
   check(!got.some(i=>i.type===5),'请单独分享系统')
   const [major,minor]=(old?.data.version||'1.0.0').split('.').map(Number)
   const version=!old?'1.0.0':JSON.stringify(old.data.items)===JSON.stringify(items)?old.data.version:major+'.'+(minor+1)+'.0'
   const data={name,text,items,version}
   if(old){
    await tx('prism.bundles').where({id:old.id}).update({data,updated:tx.fn.now()})
    // Customers who hold this bundle receive what was added to it.
    for(const l of await tx('prism.links').where({target:'b'+old.id,stopped:false}).whereNotNull('license').distinct('license')){
     const fresh=(await tx('prism.products').whereIn('id',items.map(i=>i[0]))).map(r=>({id:r.id,grants:r.dev.grants}))
     await grant(tx,l.license,fresh,name)
    }
   }else await tx('prism.bundles').insert({data})
   return {event:(old?'更新':'新建')+'组合包 · '+name+' v'+version+' · '+got.length+' 项'}
  })
 }
 return {
  mount,list,create,update,saveBundle,
  async log(id){
   await find(id)
   return db('prism.visits').where({link:id}).orderBy('id','desc').limit(50).select('event',db.raw('(extract(epoch from ts)*1000)::float8 as t'))
  },
 }
}
