import {createHmac} from 'node:crypto'
import {check,get,sha} from './prism-storage.mjs'
import {seal,open} from './prism-gate.mjs'
import {pack,unpack,compareVersions} from './prism-zip.mjs'
import {lock,keyFor,runtime} from './prism-guardkit.mjs'

function master(){
 const secret=process.env.SECRETS_KEYS||process.env.PRISM_SECRET
 check(secret,'授权服务未配置',503)
 return createHmac('sha256',secret).update('prism-guard-v1').digest()
}

function entry(files){
 const names=files.map(f=>f.path)
 const script=n=>typeof n==='string'&&/\.(?:js|mjs|cjs|py|sh)$/.test(n)&&names.includes(n)
 const pkg=files.find(f=>f.path==='package.json')
 if(pkg){
  let meta
  try{meta=JSON.parse(pkg.content.toString())}catch{}
  const start=meta?.scripts?.start?.match(/^(?:node|python3?|bash)\s+([^\s]+)$/)?.[1]
  for(const path of [start,meta?.main,typeof meta?.bin==='string'?meta.bin:Object.values(meta?.bin||{})[0]]){
   const n=typeof path==='string'&&path.replace(/^\.\//,'')
   if(script(n))return n
  }
 }
 return ['server.mjs','index.mjs','server.js','index.js','main.py','server.py','main.js','index.cjs','server.cjs','src/index.js','src/index.mjs','src/server.py','dist/index.js'].find(script)
   ||(names.filter(script).length===1?names.find(script):null)
}

export async function protectedFiles(item,license,url){
 const {hash,version,identifier:product,id,type,name}=item
 const bytes=await get(hash)
 check(sha(bytes)===hash,'原包校验失败',409)
 const files=(await unpack(bytes)).filter(f=>!f.path.startsWith('__MACOSX/')&&!/(^|\/)\.DS_Store$/.test(f.path))
 check(files.length,'安装包为空',422)
 const root=files[0].path.split('/')[0]+'/'
 if(files.every(f=>f.path.startsWith(root)))for(const f of files)f.path=f.path.slice(root.length)
 let start,main
 if(type===3){
  start=entry(files)
  check(start,'无法确定「'+name+'」的本地 MCP 启动脚本，请提供独立运行的 JS 或 Python 入口，或使用在线服务。',422)
 }else{
  main=files.find(f=>f.path==='SKILL.md')?.path
  if(!main&&type===1&&/(^|\/)skill\.md$/i.test(item.pack?.path||item.entryPath||'')){
   const path=item.pack?.path||item.entryPath
   main=files.find(f=>f.path===path||root+f.path===path)?.path
  }
  if(!main&&type===1){
   const docs=files.filter(f=>/\.md$/i.test(f.path))
   main=(docs.find(f=>/(^|\/)(agent|expert|instructions)\.md$/i.test(f.path))||docs.find(f=>/^agents\//.test(f.path))||docs[0])?.path
  }
  check(main,'「'+name+'」缺少可读取的技能或专家说明，请使用在线服务或补充 Markdown 文件。',422)
 }
 const ticket=seal({kind:'guard-v1',license,product,id,version,hash})
 return lock({files,start,main,runtime,master:master(),server:url+'/guard/check',license,product,name,version,ticket})
}

export async function packageBytes(item,license,url){
 return pack(await protectedFiles(item,license,url))
}

export function mountGuard(router,api,guarded,db,versions){
 for(const action of ['check','report'])router.post(api+'/guard/'+action,c=>guarded(c,async()=>{
  const body=await c.req.json().catch(()=>null)
  const claim=typeof body?.ticket==='string'&&body.ticket.length<4096&&open(body.ticket)
  const deny=()=>c.json({active:false},403)
  if(claim?.kind!=='guard-v1')return deny()
  const {license,product,id,version,hash}=claim
  const [customer,row]=await Promise.all([
   db('prism.licenses as l').join('prism.customers as c','c.id','l.customer').where('l.id',license)
    .select('l.data as license','l.customer as customer','c.data as profile').first(),
   db('prism.products').where({id}).first()
  ])
  const k=customer?.license,r=row?.data,d=row?.dev
  if(!k||customer.profile.deleted||k.paused||(k.end!==null&&!(k.end>Date.now()))||!r||r.identifier!==product||r.deleted||
   r.status==='已停用'||!d?.active||!d.grants.includes(license)||compareVersions(version,d.active)>0||
   d.tests[version]?.result!=='通过'||d.tests[version].source!==hash||
   !versions(r).some(v=>v.version===version&&v.pack?.hash===hash))return deny()
  if(action==='check')return c.json({active:true,key:keyFor(master(),license,product,version,body.ticket)})
  const {ok,ms,task}=body
  check(typeof ok==='boolean'&&Number.isInteger(ms)&&ms>=0&&ms<=86400000&&typeof task==='string'&&/^[a-f0-9-]{36}$/.test(task),'无效调用记录')
  await db('prism.calls').insert({license,customer:customer.customer,product:id,version,ok,ms,task})
  return c.json({active:true})
 }))
}
