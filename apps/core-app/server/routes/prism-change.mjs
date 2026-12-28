import {get,source,scan,sha,token,check} from './prism-storage.mjs'

const versions=r=>[r,...r.history||[]]
const fresh=()=>({tests:{},grants:[],audit:[]})
const signature=v=>v.pack?.hash||'-'
function report(v,info){return {result:'通过',date:Date.now(),source:signature(v),reason:'服务端已校验 SHA-256、ZIP 结构和入口 '+info.path+'，共 '+info.files+' 个文件。未执行代码。'+(info.notes?.length?'提醒：'+info.notes.join('；')+'。':'')}}

/** Same writes as the console. The page sends the revision it last read; MCP reads the current one itself. */
export async function applyChange(db,actor,b){
 return db.transaction(async tx=>{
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
 d.audit.unshift({date:Date.now(),text:event+' · '+actor.name})
 await tx('prism.products').insert({id,data:r,dev:d}).onConflict('id').merge()
 out.product=r;out.dev=d
 }else check(false,'未知操作')
 await tx('prism.audit').insert({actor:actor.id,event})
 await tx('prism.revision').update({value:out.revision})
 return out
 })
}

export async function currentRevision(db){
 return (await db('prism.revision').first()).value
}
