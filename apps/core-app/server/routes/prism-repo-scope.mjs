const key=path=>path.replace(/^\//,'').replace(/\.git$/i,'').toLowerCase()
const valid=path=>/^[\w.-]+\/[\w.-]+$/.test(path)&&!path.includes('..')
const permission=p=>p?.admin?'admin':p?.push?'write':p?.pull?'read':undefined

/**
 * Only use repositories returned by Gitea while authenticated as the actual
 * person. A bot/admin-owned repository list is never used as a fallback.
 */
export async function memberRepoScope({registered,fetchPage,gitHome}){
 const visible=new Map()
 let more=true
 for(let page=1;page<=20;page++){
  const batch=await fetchPage(page)
  if(!Array.isArray(batch))throw Object.assign(Error('Gitea 个人仓库列表格式无效'),{public:true,status:502})
  for(const repo of batch){
   const path=String(repo?.full_name||'')
   if(!valid(path))continue
   const normalized=key(path)
   if(normalized==='prism/template'||normalized.startsWith('prism-bot/product-'))continue
   visible.set(normalized,{path,url:gitHome+'/'+path,ref:repo.default_branch||'',private:!!repo.private,description:String(repo.description||'').slice(0,200),permission:permission(repo.permissions)})
  }
  if(batch.length<50){more=false;break}
 }
 const synced=registered.filter(row=>visible.has(key(new URL(row.url).pathname)))
 const seen=new Set(synced.map(row=>key(new URL(row.url).pathname)))
 const items=[...visible].filter(([path])=>!seen.has(path)).sort(([a],[b])=>a.localeCompare(b)).map(([,row])=>row)
 return {registered:synced,items,more}
}
