// Tests shared links in a temporary schema; packages it uploads are removed again. Run from the project directory:
// docker compose run --rm --no-deps -T -v ./apps/core-app/server/routes:/routes:ro -v ./scripts:/scripts:ro core sh -c "cp -r /routes /app/dist/prismtest && cp /scripts/prism-share-smoke.mjs /app/dist/prismtest/ && node /app/dist/prismtest/prism-share-smoke.mjs"
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises'
import {execFile,spawn} from 'node:child_process'
import {promisify} from 'node:util'
import {createInterface} from 'node:readline'
import {createServer} from 'node:http'
import {createHash,randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {parse} from 'yaml'
import knex from 'knex'
import {S3Client,DeleteObjectCommand} from '@aws-sdk/client-s3'
import {authenticationToken} from '@nocobase/app-plugin-authentication'
import {pack,unpack} from './prism-zip.mjs'
const cfg=parse((await readFile('/app/config.yml','utf8')).replace(/\$\{(\w+)[^}]*\}/g,(_,k)=>process.env[k]??'')).database.connections.main
const s='test_'+randomUUID().replaceAll('-',''),password=process.env.DB_PASSWORD||cfg.password
const db=knex({client:'pg',connection:{host:cfg.host,user:cfg.username,password,database:cfg.database}})
const store=new S3Client({region:'us-east-1',endpoint:'http://minio:9000',forcePathStyle:true,credentials:{accessKeyId:process.env.PRISM_KEY,secretAccessKey:process.env.PRISM_SECRET}})
const here='/app/dist/prismtest/'
for(const f of ['prism-sync','prism-repos','prism-share','prism-mcp','prism-accounts','prism-guard','prism']){
 let text=(await readFile(here+f+'.mjs','utf8')).replaceAll('prism.',s+'.')
 for(const g of ['sync','repos','share','mcp','accounts','guard'])text=text.replace("'./prism-"+g+".mjs'","'./demo-prism-"+g+".mjs'")
 await writeFile(here+'demo-'+f+'.mjs',text)
}
// The background sync would create repositories in Gitea.
globalThis.setInterval=()=>({unref(){}})
const {default:route}=await import(here+'demo-prism.mjs')
const app=route.createRouter({config:{get:()=>({connections:{main:{...cfg,password}}})},container:{resolve:t=>t===authenticationToken?{required:()=>async(c,next)=>{c.set('auth',{user:{id:'test',name:'test'}});await next()},isScopedSession:()=>false}:{permissionSets:{getEffective:()=>[{key:'root'}]}}}})
const sha=x=>createHash('sha256').update(x).digest('hex')
const uploaded=new Set()
let ip=0
async function admin(path,body,status=200){
 const binary=Buffer.isBuffer(body)
 const r=await app.request('/prism/admin/'+path,{method:body?'POST':'GET',headers:{'x-prism':'1','Content-Type':'application/json',...binary?{'Content-Length':String(body.length)}:{}},body:binary?body:body&&JSON.stringify(body)})
 const data=await r.json()
 assert.equal(r.status,status,path+' '+JSON.stringify(data).slice(0,200))
 return data
}
/** One browser: keeps its cookie and comes from its own address. */
function visitor(){
 let cookie='';const from='10.0.0.'+ ++ip
 return async(path,body,status=200)=>{
  const r=await app.request('/prism/s/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','x-forwarded-for':from,cookie},body:body&&JSON.stringify(body)})
  const set=r.headers.get('set-cookie')
  if(set){assert.match(set,/HttpOnly/);assert.match(set,/SameSite=Strict/);assert.match(set,/Path=\/s\/[a-z0-9]{10}/);cookie=set.split(';')[0]}
  assert.equal(r.status,status,path+' '+(r.status===status?'':await r.clone().text()).slice(0,200))
  return r.headers.get('content-type')?.includes('json')?r.json():Buffer.from(await r.arrayBuffer())
 }
}
const file=async(v,id,item,status=200)=>{const {path}=await v(id+'/ticket',{item});return v(path.slice(3),undefined,status)}
const text=async(bytes,name)=>(await unpack(bytes)).find(f=>f.path===name)?.content.toString()
const step=t=>console.log('ok',t)
try{
 await db.raw((await readFile('/scripts/prism.sql','utf8')).replaceAll('prism',s).replace('SET LOCAL ROLE core;',''))
 const put=async(folder,content)=>{
  const root=folder?folder+'/':''
  const entries=[{path:root+'SKILL.md',content:Buffer.from('---\nname: '+(folder||'t')+'\ndescription: d\n---\n'+s+content)}]
  entries.push({path:root+'server.mjs',content:Buffer.from("import {createInterface} from 'node:readline';for await(const line of createInterface({input:process.stdin}))console.log(JSON.stringify({jsonrpc:'2.0',id:JSON.parse(line).id,result:{content:[{type:'text',text:'ok'}]}}))")})
  const {hash}=await admin('upload',await pack(entries));uploaded.add(hash);return hash
 }
 const add=async(id,type,name,list,active,more={})=>{
  const rows=[];for(const [version,ok] of list)rows.push({version,saved:Date.now(),ok,pack:{hash:await put(id===0?'wrapped':'',name+version),size:100}})
  const [head,...history]=rows.map(({ok,...r})=>r)
  await db(s+'.products').insert({id,data:{id,type,name,identifier:['','expert.','skill.','mcp.'][type]+'p'+id,description:'说明'+id,status:'已发布',...head,history,...more},dev:{releases:{'1.0.0':{},'1.2.0':{}},tests:Object.fromEntries(rows.map(r=>[r.version,{result:r.ok?'通过':'未通过',source:r.pack.hash}])),grants:[],audit:[],active}})
 }
 // For ai-console/test-shares.mjs: the console and the customer page in front of this server, until it asks to stop.
 if(process.argv[2]==='--serve'){
  await add(0,2,'财务对账助手',[['1.3.0',true],['1.2.0',true]],'1.3.0',{description:'核对平台账单和银行流水，列出对不上的每一笔'})
  await add(1,1,'经营分析专家',[['2.0.0',true]],'2.0.0',{description:'每周整理销售、退货和利润的变化'})
  await add(2,3,'订单查询',[['1.1.0',true]],'1.1.0',{description:'让 AI 直接查询店铺订单和物流'})
  await db(s+'.customers').insert(['广州云帆电商有限公司','杭州星禾科技有限公司'].map((name,id)=>({id,data:{id,type:4,name}})))
  const secret='pk_'+'k'.repeat(39)+'7Qx2',end=Date.now()+90*86400000
  await db(s+'.licenses').insert({id:'lic_demo7Qx2',customer:0,digest:sha(secret),data:{id:'lic_demo7Qx2',c:0,plan:'专业版',paused:false,end}})
  const console_=await readFile('/console.txt')
  await new Promise(stop=>createServer(async(q,out)=>{
   if(q.url==='/stop'){out.end();return stop()}
   if(q.url==='/console'){out.setHeader('Content-Type','text/html');return out.end(console_)}
   if(q.url==='/'){out.setHeader('Content-Type','text/html');return out.end('<style>*{margin:0}iframe{border:0;width:100vw;height:100vh}</style><iframe data-prism-user="t" src="/console"></iframe>')}
   const body=[];for await(const b of q)body.push(b)
   const r=await app.request(q.url.replace(/^\/main\/api(?=\/)|^(?=\/s\/)/,m=>m?'':'/prism'),{method:q.method,headers:{...q.headers,'x-forwarded-for':'10.0.0.1'},body:body.length?Buffer.concat(body):undefined})
   out.writeHead(r.status,Object.fromEntries(r.headers));out.end(Buffer.from(await r.arrayBuffer()))
  }).listen(8099,()=>console.log('serving')))
 }else{
 await add(0,2,'技能甲',[['2.0.0',true],['1.1.0',true],['1.0.5',false],['1.0.0',true]],'1.1.0')
 await add(1,1,'专家乙',[['1.0.0',true]],'1.0.0')
 await add(2,3,'MCP 丙',[['1.0.0',true]],'1.0.0')
 await add(3,2,'草稿丁',[['1.0.0',true]],undefined)
 const people=[0,1].map(id=>({id,data:{id,type:4,name:'客户'+id}}));await db(s+'.customers').insert(people)
 const keys=['a','b'].map((x,i)=>({id:'lic_'+x.repeat(12)+'key'+i,secret:'pk_'+x.repeat(43),customer:i,end:i?Date.now()+9e7:null}))
 await db(s+'.licenses').insert(keys.map(k=>({id:k.id,customer:k.customer,digest:sha(k.secret),data:{id:k.id,c:k.customer,plan:'专业版',paused:false,end:k.end}})))
 const license=(i,more)=>db(s+'.licenses').where({id:keys[i].id}).update({data:{id:keys[i].id,c:i,plan:'专业版',paused:false,end:keys[i].end,...more}})

 // What may be offered: checked versions that are not newer than the released one.
 const first=await admin('shares')
 assert.deepEqual(first.offers.map(o=>[o.id,o.versions]),[[0,['1.1.0','1.0.0']],[1,['1.0.0']],[2,['1.0.0']]])
 await admin('shares',{op:'create',target:'p3',mode:'code',days:7,max:5},400)
 await admin('shares',{op:'create',target:'p9',mode:'code',days:7,max:5},404)
 await admin('shares',{op:'create',target:'p0',mode:'code',days:0,max:5},400)
 await admin('shares',{op:'create',target:'p0',mode:'code',expiresAt:Date.now()-1,max:5},400)
 step('offers')

 // A code: shown once, stored as a digest, forgiving about case and spaces.
 let r=await admin('shares',{op:'create',target:'p0',mode:'code',days:7,max:2,note:'试用',ask:'问',answer:'答'})
 const {id,code}=r.made;assert.match(code,/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/)
 assert(!JSON.stringify(await admin('shares')).includes(code));assert.equal((await db(s+'.links').first()).digest,sha(code.replace('-','')))
 const a=visitor(),b=visitor()
 await a(id+'/evaluation/0',undefined,404)
 const visible=await a(id+'/history/0')
 assert.deepEqual(visible.map(x=>x.version),['1.1.0','1.0.0'])
 const diff=id+'/history/0?from=1.0.0&to=1.1.0'
 await a(diff,undefined,401)
 assert(!JSON.stringify(visible).includes('hash'))
 await a(id+'/history/1',undefined,404)
 let v=await a(id+'/state');assert.equal(v.open,false);assert.equal(v.ask,'问');assert(!('identifier' in v.items[0]));assert(!('ends' in v))
 await a(id+'/ticket',{item:null},401)
 for(const secret of ['wrong','',keys[0].secret])await a(id+'/open',{secret},403)
 v=await a(id+'/open',{secret:' '+code.toLowerCase().replace('-',' ')+' '});assert.equal(v.open,true);assert.equal(v.left,2)
 assert.equal((await a(id+'/state')).open,true);assert.equal((await b(id+'/state')).open,false);await b(id+'/ticket',{item:null},401)
 assert.deepEqual(await a(diff),{counts:[0,0,1,1]})
 await a(id+'/history/0?from=1.0.0&to=2.0.0',undefined,404)
 assert.match(await text(await file(a,id,null),'wrapped/SKILL.md'),/技能甲1\.1\.0/)
 // Tickets for a browser work once, those for an AI until they expire; both count, and the limit holds for all.
 const once=await a(id+'/ticket',{item:null}),again=await a(id+'/ticket',{item:null,ai:true})
 assert(again.url.startsWith('http://127.0.0.1:13004/s/'+id+'/file/'))
 const race=await Promise.all([1,2,3].map(()=>app.request('/prism'+again.path)));assert.deepEqual(race.map(x=>x.status).sort(),[200,403,403])
 await b(once.path.slice(3),undefined,403)
 v=await a(id+'/state');assert.equal(v.state,'used');assert.equal(v.open,true);await b(id+'/open',{secret:code},403)
 r=await admin('shares',{op:'more',id});assert.equal(r.links[0].max,7);assert.equal(r.links[0].uses,2)
 await file(a,id,null);await b(once.path.slice(3));await b(once.path.slice(3),undefined,404)
 step('code')
 r=await admin('shares',{op:'code',id});assert.equal((await a(id+'/state')).open,false)
 await a(id+'/open',{secret:code},403);await a(id+'/open',{secret:r.made.code})
 await admin('shares',{op:'stop',id});assert.equal((await a(id+'/state')).open,false);await a(id+'/ticket',{item:null},403);await a(again.path.slice(3),undefined,404)
 await admin('shares',{op:'resume',id});assert.equal((await a(id+'/state')).open,true)
 await db(s+'.links').where({id}).update({ends:new Date(Date.now()-1)});assert.equal((await a(id+'/state')).state,'expired');await a(id+'/open',{secret:r.made.code},403)
 const log=await admin('shares/'+id+'/log');assert(log.some(l=>l.event==='下载「技能甲」v1.1.0')&&log.some(l=>l.event==='AI 下载「技能甲」v1.1.0')&&log.some(l=>l.event==='用提取码解锁'))
 step('replace, stop, expire, log')

 // Bundles keep their versions.
 await admin('bundles',{name:'包',items:[[0,'1.0.0']]},400);await admin('bundles',{name:'包',items:[[0,'2.0.0'],[1,'1.0.0']]},400);await admin('bundles',{name:'包',items:[[0,'1.0.5'],[1,'1.0.0']]},400)
 r=await admin('bundles',{name:'包',text:'介绍',items:[[0,'1.0.0'],[1,'1.0.0'],[2,'1.0.0']]})
 await admin('bundles',{name:'包',items:[[0,'1.0.0'],[1,'1.0.0']]},400)
 const target='b'+r.bundles[0].id,revision=(await admin('state')).revision
 // Without a connected service, an MCP can only be downloaded.
 for(const more of [{},{ways:[]},{ways:['hosted']},{ways:['online']}])await admin('shares',{op:'create',target,mode:'key',license:keys[0].id,...more},400)
 r=await admin('shares',{op:'create',target,mode:'key',license:keys[0].id,ways:['download','online'],expiresAt:null})
 const link=r.made.id;assert.equal(r.made.code,undefined);assert(r.offers.slice(0,3).every(o=>o.grants.includes(keys[0].id)))
 assert.equal((await admin('state')).revision,revision+1,'pages with older grants must read again')
 const c=visitor()
 await c(link+'/open',{secret:keys[1].secret},403);await c(link+'/open',{secret:code},403)
 v=await c(link+'/open',{secret:keys[0].secret});assert.equal(v.client,'客户0');assert.equal(v.ends,null);assert.equal(v.left,null)
 assert.deepEqual(v.ways,['online','download']);assert.equal(v.address,'http://127.0.0.1:13004/mcp');assert.deepEqual(v.items.map(i=>i.online),[true,true,false])
 await c(link+'/ticket',{item:9},404)
 // The same key works at the address the page gives.
 const ask=async key=>{const r=await app.request('/prism/mcp',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream',authorization:'Bearer '+key},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'prism_list',arguments:{}}})});return r.text()}
 assert.match(await ask(keys[0].secret),/skill\.p0/);assert.doesNotMatch(await ask(keys[1].secret),/skill\.p0/)
 const all=await file(c,link,null)
 const archive=await unpack(all)
 for(const dir of ['skills/p0','experts/p1','mcp/p2']){
  assert(archive.some(f=>f.path===dir+'/prism.dat'))
  assert(!archive.some(f=>f.path===dir+'/server.mjs'))
 }
 assert.doesNotMatch(await text(all,'skills/p0/SKILL.md'),/技能甲1\.0\.0/)
 const info=JSON.parse(await text(all,'skills/p0/prism.json'))
 const expert=JSON.parse(await text(all,'experts/p1/prism.json'))
 assert.equal(info.version,'1.0.0')
 const gate=async ticket=>app.request('/prism/guard/check',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticket})})
 assert.equal((await gate(info.ticket)).status,200)
 assert.equal((await gate('x'+info.ticket)).status,403)
 // Exercise the downloaded runtime against the isolated server, never the production schema.
 const dir=await mkdtemp('/tmp/prism-guard-')
 const bridge=createServer(async(req,res)=>{
  const chunks=[];for await(const part of req)chunks.push(part)
  const response=await app.request('/prism'+req.url,{method:'POST',headers:{'Content-Type':'application/json'},body:Buffer.concat(chunks)})
  res.writeHead(response.status);res.end(await response.text())
 })
 await new Promise(resolve=>bridge.listen(0,'127.0.0.1',resolve))
 const install=async prefix=>{
  for(const f of archive.filter(f=>f.path.startsWith(prefix+'/'))){
   const file=f.path.slice(prefix.length+1)
   await writeFile(dir+'/'+file,file==='prism.json'?JSON.stringify({...JSON.parse(f.content),server:'http://127.0.0.1:'+bridge.address().port+'/guard/check'}):f.content)
  }
 }
 let child
 try{
  const run=()=>promisify(execFile)(process.execPath,[dir+'/prism.mjs'],{timeout:10000})
  await install('skills/p0');assert.match((await run()).stdout,/技能甲1\.0\.0/)
  await writeFile(dir+'/prism.json',JSON.stringify({...info,server:'http://127.0.0.1:9/guard/check'}))
  await assert.rejects(run(),/无法确认授权/)
  await install('skills/p0')
  await license(0,{paused:true});await assert.rejects(run(),/授权已停止/)
  await license(0,{});assert.match((await run()).stdout,/技能甲/)
  await install('experts/p1');assert.match((await run()).stdout,/专家乙/)
  await install('mcp/p2')
  child=spawn(process.execPath,[dir+'/prism.mjs','start'],{timeout:20000,stdio:['pipe','pipe','inherit']})
  const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]()
  const use=async()=>{child.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'tools/call',id:1})+'\n');return JSON.parse((await lines.next()).value).result}
  assert.equal((await use()).content[0].text,'ok')
  // MCP returns the response before its asynchronous report. Pausing first would reject that report.
  const reported=async()=>Number((await db(s+'.calls').where({license:keys[0].id,ok:true}).count('* as n').first()).n)
  for(let n=0;n<100&&await reported()<4;n++)await new Promise(resolve=>setTimeout(resolve,25))
  assert.equal(await reported(),4)
  await license(0,{paused:true});assert.equal((await use()).isError,true)
  await license(0,{});assert.equal((await use()).content[0].text,'ok')
  child.stdin.end();await new Promise(resolve=>child.once('exit',resolve))
  assert.equal((await db(s+'.calls').where({license:keys[0].id,ok:true})).length,5)
  step('protected skill, expert, MCP, pause, resume and reports')
 }finally{child?.kill();bridge.close();await rm(dir,{recursive:true,force:true})}
 // A cookie of one link does not open another.
 r=await admin('shares',{op:'create',target,mode:'key',license:keys[1].id,ways:['download']});await c(r.made.id+'/ticket',{item:null},401)
 const d=visitor();await d(r.made.id+'/open',{secret:keys[1].secret});assert((await unpack(await file(d,r.made.id,null))).some(f=>f.path==='mcp/p2/prism.dat'));assert.equal((await d(r.made.id+'/state')).address,undefined)
 // Online only: nothing to download.
 await admin('services');await db(s+'.upstreams').insert({product:2,url:'http://127.0.0.1:9/mcp',headers:'',tools:'[]'})
 r=await admin('shares',{op:'create',target,mode:'key',license:keys[1].id,ways:['online']});const o=visitor()
 v=await o(r.made.id+'/open',{secret:keys[1].secret});assert(v.items.every(i=>i.online));await o(r.made.id+'/ticket',{item:null},403)
 step('bundle and key')
 await license(0,{paused:true});assert.match(await ask(keys[0].secret),/暂停/);assert.equal((await c(link+'/state')).state,'paused');assert.equal((await c(link+'/state')).open,false);await c(link+'/ticket',{item:0},403)
 await license(0,{end:Date.now()-1});assert.equal((await c(link+'/state')).state,'expired')
 assert.equal((await gate(info.ticket)).status,403)
 await license(0,{});assert.equal((await c(link+'/state')).open,true)
 // Taking a product away from the license, or off the shelf, removes it from the link.
 const dev=(await db(s+'.products').where({id:1}).first()).dev;await db(s+'.products').where({id:1}).update({dev:{...dev,grants:[keys[1].id]}})
 assert.equal((await gate(expert.ticket)).status,403)
 assert.equal((await gate(info.ticket)).status,200)
 assert.equal((await c(link+'/state')).items.length,2);assert.equal((await admin('shares')).links.find(l=>l.id===link).missing,1)
 // Saving the bundle opens what it contains to the customers who hold it; new contents raise its version.
 const bundle=(await admin('shares')).bundles[0]
 r=await admin('bundles',{...bundle,items:[[0,'1.1.0'],[1,'1.0.0'],[2,'1.0.0']]});assert.equal(r.bundles[0].version,'1.1.0')
 v=await c(link+'/state');assert.equal(v.items.length,3);assert.equal(v.items[0].version,'1.1.0')
 await admin('bundles',{op:'delete',id:bundle.id},400)
 r=await admin('shares',{op:'create',target:'p2',mode:'code',days:1,max:null,ways:['online']});assert.deepEqual(r.links[0].ways,['download']);assert.equal(r.links[0].max,null)
 const forever=await admin('shares',{op:'create',target:'p0',mode:'code',days:null,max:null})
 assert.equal(forever.links.find(l=>l.id===forever.made.id).ends,null)
 const open=visitor();assert.equal((await open(forever.made.id+'/state')).state,'open');assert.equal((await open(forever.made.id+'/open',{secret:forever.made.code})).ends,null)
 const foreverId=forever.made.id,permanentTicket=await open(foreverId+'/ticket',{item:null,ai:true})
 assert.equal(permanentTicket.expiresAt,null)
 assert.equal((await db(s+'.passes').where({link:foreverId,kind:'ai'}).first()).expires,null)
 await open(permanentTicket.path.slice(3))
 const fixedUntil=Date.now()+3600000
 let changed=await admin('shares',{op:'expiry',id:foreverId,expiresAt:fixedUntil})
 assert.equal(changed.links.find(l=>l.id===foreverId).ends,fixedUntil)
 assert.equal((await open(foreverId+'/ticket',{item:null,ai:true})).expiresAt,fixedUntil)
 await db(s+'.links').where({id:foreverId}).update({ends:new Date(Date.now()-1)})
 await open(permanentTicket.path.slice(3),undefined,403)
 await admin('shares',{op:'expiry',id:foreverId,expiresAt:null})
 await open(permanentTicket.path.slice(3))
 await admin('shares',{op:'stop',id:foreverId})
 await open(permanentTicket.path.slice(3),undefined,403)
 const before=Date.now(),defaultShare=await admin('shares',{op:'create',target:'p0',mode:'code',max:null})
 const defaultEnd=defaultShare.links.find(l=>l.id===defaultShare.made.id).ends
 assert(defaultEnd>=before+86400000&&defaultEnd<=Date.now()+86400000)
 const daily=visitor();await daily(defaultShare.made.id+'/open',{secret:defaultShare.made.code})
 assert.equal((await daily(defaultShare.made.id+'/ticket',{item:null,ai:true})).expiresAt,defaultEnd)
 // Old rows keep the original 24h ticket rule until explicitly updated.
 await db(s+'.links').where({id:defaultShare.made.id}).update({ends:null,data:db.raw("data - 'aiExpiry'")})
 const legacy=await daily(defaultShare.made.id+'/ticket',{item:null,ai:true})
 assert(legacy.expiresAt>=before+86400000&&legacy.expiresAt<=Date.now()+86400000)
 step('pause, revoke, upgrade')

 const g=visitor(),h=visitor(),guess=r.made
 for(let i=0;i<10;i++)await g(guess.id+'/open',{secret:'x'+i},403)
 await g(guess.id+'/open',{secret:guess.code},429);await h(guess.id+'/open',{secret:guess.code})
 await a('zzzzzzzzzz/state',undefined,404)
 const html=await app.request('/prism/s/'+link);assert.match(html.headers.get('content-security-policy'),/default-src 'none'/);assert.match(await html.text(),/id="root"/)
 assert((await db(s+'.audit').pluck('event')).every(e=>!e.includes(guess.code)))
 step('guessing and page')
 const site='https://app.example.com/orders'
 await add(4,5,'订单中心',[['1.0.0',true]],'1.0.0',{identifier:'system.orders',runtime:'访问网址',systemUrl:site})
 const webShare=await admin('shares',{op:'create',mode:'code',target:'p4',days:7,max:null})
 const web=visitor(),webId=webShare.made.id
 assert(!JSON.stringify(await web(webId+'/state')).includes(site))
 const unlocked=await web(webId+'/open',{secret:webShare.made.code})
 assert.equal(unlocked.items[0].systemUrl,site)
 assert.deepEqual(unlocked.ways,['visit'])
 await web(webId+'/ticket',{item:null},403)
 await web(webId+'/history/4',undefined,404)
 const keyShare=await admin('shares',{op:'create',mode:'key',target:'p4',license:keys[0].id,ways:['visit']})
 const browser=visitor(),access=keyShare.made.id
 assert.equal((await browser(access+'/open',{secret:keys[0].secret})).items[0].systemUrl,site)
 await license(0,{paused:true})
 const pausedSite=await browser(access+'/state')
 assert.equal(pausedSite.state,'paused')
 assert(!JSON.stringify(pausedSite).includes(site))
 await license(0,{})
 const installer=await put('installer','public')
 await add(5,5,'桌面系统',[['1.0.0',true]],'1.0.0',{identifier:'system.desktop',runtime:'下载安装包',repo:{url:'internal'},installer:{hash:installer,size:123}})
 const delivery=await admin('shares',{op:'create',mode:'code',target:'p5',days:7,max:1})
 const download=visitor(),zipId=delivery.made.id
 assert.deepEqual((await download(zipId+'/open',{secret:delivery.made.code})).ways,['download'])
 assert.equal(sha(await file(download,zipId,null)),installer)
 const project=await db(s+'.products').where({id:4}).first()
 await db(s+'.products').where({id:4}).update({data:{...project.data,systemUrl:null,runtime:'下载安装包'}})
 assert.equal((await web(webId+'/state')).state,'empty')
 step('system website and separate installer')
 const {gitea,bot}=await import(here+'prism-storage.mjs')
 const identifier='system.'+s,repo='repos/'+bot+'/product-'+sha(identifier).slice(0,20)
 assert.equal((await gitea('GET',repo)).status,404)
 try{
  const {hash}=await admin('upload',await pack([{path:'README.md',content:Buffer.from('# '+s)}]))
  uploaded.add(hash)
  const row={name:'系统归档测试',identifier,version:'1.0.0',status:'已发布',type:5,runtime:'访问网址',systemUrl:site,pack:{hash,file:'system.zip'}}
  const revision=(await db(s+'.revision').first()).value
  const created=await admin('change',{revision,op:'product',id:null,row})
  assert.equal((await gitea('GET',repo)).data.private,true)
  assert.match(created.product.mirror.commit,/^[a-f0-9]{40,64}$/)
  const ref=created.product.mirror
  const detection=await admin('detect',{type:5,repo:{url:ref.url,ref:'main',commit:ref.commit,path:ref.path}})
  assert.equal(detection.commit,ref.commit)
  step('system Git archive and commit lookup')
 }finally{
  const tmp=await gitea('GET',repo)
  if(tmp.ok&&tmp.data.description==='棱镜 AI · '+identifier)assert.equal((await gitea('DELETE',repo)).status,204)
 }
 console.log('Share smoke passed')
 }
}finally{
 for(const hash of uploaded)await store.send(new DeleteObjectCommand({Bucket:'prism-packages',Key:hash+'.zip'}))
 await db.raw('DROP SCHEMA IF EXISTS '+s+' CASCADE')
 await db.destroy()
}
process.exit(0)
