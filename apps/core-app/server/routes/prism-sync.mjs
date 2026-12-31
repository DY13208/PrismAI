import {locate,archive,put,sha,check,packed,stored} from './prism-storage.mjs'
import {inspect,tree,pack,discover,identify,validVersion,compareVersions} from './prism-zip.mjs'

const defaults=['','WorkBuddy','其他','stdio']
const same=(a,b)=>{try{const p=u=>new URL(u).pathname.replace(/\.git$/,'').toLowerCase();return p(a)===p(b)}catch{return false}}
const readable=(e,fallback)=>/[\u4e00-\u9fff]/.test(e.message||'')?e.message:fallback
// Shared by every router in this process, so a timer and a click never work on the same repository at once.
const running=new Map()
let ticking=false

/**
 * Follows development repositories. New folders become drafts and higher versions are added to their product; nothing
 * is ever published, overwritten or deleted. Edits made here do not raise `prism.revision`: they only add records, and
 * the page re-reads its data afterwards.
 */
export function createSync(db,{versions,fresh,report}){
 // Created here and not in scripts/prism.sql, which only runs on an empty database.
 let setup
 const ready=()=>setup??=db.raw("CREATE TABLE IF NOT EXISTS prism.repos(id integer generated always as identity primary key, url text unique not null, ref text not null default '', commit text, checked timestamptz, synced timestamptz, data jsonb not null)").catch(e=>{setup=undefined;throw e})
 async function customerId(value){
  if(value===undefined||value===null||value==='')return null
  check(Number.isInteger(value),'请选择企业客户')
  const row=await db('prism.customers').where({id:value}).first()
  check(row&&!row.data.deleted,'客户不存在或已删除')
  return value
 }
 async function place(repo,at,found){
  const folder=found.path.split('/').pop()||at.name
  const item={path:found.path,type:found.type,name:folder}
  try{
   const zip=await pack(found.files)
   const info=await inspect(new File([zip],folder+'.zip'),found.type)
   Object.assign(item,{name:info.name,version:info.version,notes:info.notes||[]})
   check(!info.version||validVersion(info.version),'版本号格式不对，请写成 1.0.0 这样的数字')
   const hash=sha(zip)
   return await db.transaction(async tx=>{
    await tx('prism.revision').forUpdate().first()
    const rows=await tx('prism.products').orderBy('id')
    const identifier=identify(found.type,info,folder)
    const own=rows.find(p=>p.data.repo&&same(p.data.repo.url,repo.url)&&(p.data.repo.path||'')===found.path)
    const old=own||rows.find(p=>p.data.identifier.toLowerCase()===identifier.toLowerCase())
    const stop=(state,text)=>({...item,product:old?.id,state,text})
    if(old?.data.deleted)return stop('skipped','产品「'+old.data.name+'」已在平台删除，恢复后再同步')
    if(old&&!own)return stop('conflict','标识 '+identifier+' 已被「'+old.data.name+'」使用。如果是同一个产品，请编辑它并把来源改为这个仓库')
    if(own&&own.data.type!==found.type)return stop('conflict','类型与平台中的「'+old.data.name+'」不一致')
    const skillId=info.slug||info.name
    if(own&&found.type===2&&own.data.pack.name!==skillId)return stop('conflict','技能名称由 '+own.data.pack.name+' 改成了 '+skillId+'，请放到新的文件夹作为新技能')
    const r=own?.data,d=own?.dev||fresh()
    item.version=info.version||r?.version||'1.0.0'
    if(r){
     if(r.pack.hash===hash)return stop('same','')
     if(!info.version)return stop('changed','内容有变化，但没有写版本号，无法生成新版本')
     const order=compareVersions(info.version,r.version)
     if(order<0||versions(r).some(v=>v.version===info.version&&v!==r))return stop('older','仓库里是 v'+info.version+'，平台已有 v'+r.version)
     if(order===0)return stop('changed','内容有变化，版本号仍是 '+r.version+'，请升高后再推送')
    }
    const id=r?r.id:rows.length
    const x={type:found.type,id,identifier,owner:at.author,contact:'',email:'',status:'草稿',deleted:false,...r,
     name:info.display||!r?info.name:r.name,version:item.version,description:info.description||r?.description||'',runtime:info.runtime||r?.runtime||defaults[found.type],
     history:r?versions({...r}).map(v=>({...v,history:undefined})):[],
     repo:{url:repo.url,ref:at.ref,commit:at.commit,path:found.path},saved:Date.now()}
    // A repository belongs to one customer. Only a product created by this sync inherits that customer.
    if(!r){
     const customer=repo.data?.customer
     const row=Number.isInteger(customer)?await tx('prism.customers').where({id:customer}).first():null
     x.customerIds=row&&!row.data.deleted?[customer]:[]
    }
    if(r&&r.status!=='已停用')x.status='草稿'
    delete x.mirror;delete x.link
    await put(zip)
    x.pack=packed(x,hash,zip.length,info)
    d.tests[x.version]=report(x,info)
    const text='仓库同步 · '+(r?'新版本':'新增')+' · '+x.name+' v'+x.version
    d.audit.unshift({date:Date.now(),text:text+' · 提交 '+at.commit.slice(0,8)})
    await tx('prism.products').insert({id,data:x,dev:d}).onConflict('id').merge()
    await tx('prism.audit').insert({actor:'sync',event:text})
    return {...item,product:id,state:r?'updated':'added',text:r?'原版本 v'+r.version+(d.active?'，客户仍使用 v'+d.active:''):''}
   })
  }catch(e){
   if(!e.public&&!/[\u4e00-\u9fff]/.test(e.message||''))console.error('Prism sync item failed',e.name,e.code,e.message?.slice(0,150))
   return {...item,state:'failed',text:readable(e,'无法读取，请稍后重试')}
  }
 }
 async function work(id,force){
  await ready()
  const repo=await db('prism.repos').where({id}).first()
  check(repo,'仓库记录不存在',404)
  const now=db.fn.now()
  try{
   const at=await locate({url:repo.url,ref:repo.ref})
   if(!force&&at.commit===repo.commit){
    await db('prism.repos').where({id}).update({checked:now,data:db.raw('data || ?::jsonb',[JSON.stringify({error:''})])})
    return
   }
   const found=discover(await tree(await archive(at)))
   const items=[]
   for(const f of found)items.push(await place(repo,at,f))
   const paths=new Set(found.map(f=>f.path))
   for(const {data:r} of await db('prism.products').orderBy('id'))
    if(!r.deleted&&r.repo&&same(r.repo.url,repo.url)&&!paths.has(r.repo.path||''))items.push({path:r.repo.path||'',type:r.type,name:r.name,version:r.version,product:r.id,state:'gone',text:'仓库中已没有这个文件夹，平台保留原产品'})
   // A failed read of one folder is tried again next time only if it could succeed without a new push.
   const error=items.length?'':'还没有技能、专家或 MCP。按 skills/、experts/、mcp/ 放好并推送后，会自动出现在这里'
   await db('prism.repos').where({id}).update({commit:at.commit,checked:now,synced:now,data:db.raw('data || ?::jsonb',[JSON.stringify({items,error,ref:at.ref,author:at.author,managed:at.managed})])})
  }catch(e){
   if(!e.public)console.error('Prism sync failed',e.name,e.code,e.message?.slice(0,150))
   await db('prism.repos').where({id}).update({checked:now,data:db.raw('data || ?::jsonb',[JSON.stringify({error:readable(e,'无法读取仓库，请稍后重试')})])})
  }
 }
 function run(id,force=false){
  const last=running.get(id)
  if(last&&!force)return last
  const next=(last||Promise.resolve()).catch(()=>{}).then(()=>work(id,force)).finally(()=>{if(running.get(id)===next)running.delete(id)})
  running.set(id,next)
  return next
 }
 const list=async()=>(await ready(),db('prism.repos').orderBy('id').select('id','url','ref','commit','data',db.raw('(extract(epoch from checked)*1000)::float8 as checked'),db.raw('(extract(epoch from synced)*1000)::float8 as synced')))
 return {
  list,run,
  customer:customerId,
  async add({url,ref,customer}){
   const u=new URL(stored(url))
   // A branch page's address names the branch; a folder page's does too, but the whole repository is followed.
   const [owner,name,src,kind,...rest]=u.pathname.split('/').filter(Boolean).map(decodeURIComponent)
   check(owner&&name,'请填写完整的仓库地址')
   const clean=u.origin+'/'+owner+'/'+name.replace(/\.git$/i,'')
   const branch=String(ref||(src==='src'&&kind==='branch'&&rest[0])||'').slice(0,180)
   const assigned=await customerId(customer)
   check(!(await list()).some(r=>same(r.url,clean)),'这个仓库已经添加过')
   check((await list()).length<50,'最多同步 50 个仓库')
   const {managed}=await locate({url:clean,ref:branch},true)
   const [{id}]=await db('prism.repos').insert({url:clean,ref:branch,data:{items:[],error:'',managed,customer:assigned}}).returning('id')
   await run(id,true)
   return id
  },
  async assign(id,customer){
   await ready()
   check(Number.isInteger(id),'仓库记录不存在',404)
   const row=await db('prism.repos').where({id}).first()
   check(row,'仓库记录不存在',404)
   const assigned=await customerId(customer)
   await db('prism.repos').where({id}).update({data:db.raw('data || ?::jsonb',[JSON.stringify({customer:assigned})])})
  },
  async remove(id){await ready();check(await db('prism.repos').where({id}).del(),'仓库记录不存在',404)},
  async tick(){
   if(ticking)return
   ticking=true
   try{await ready();for(const {id} of await db('prism.repos').orderBy('id').select('id'))await run(id)}
   catch(e){console.error('Prism sync skipped',e.name,e.code)}
   finally{ticking=false}
  },
 }
}
