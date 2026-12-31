import {createHash} from 'node:crypto'
import devkit,{template as starter} from './prism-devkit.mjs'
import {unpack} from './prism-zip.mjs'
import {gitea,giteaPersonRepos,bot,check,gitHome} from './prism-storage.mjs'
import {owner} from './prism-accounts.mjs'
import {memberRepoScope} from './prism-repo-scope.mjs'

const org='prism',template='template'
const kit='.codebuddy/skills/'
const levels=['read','write','admin']
const blob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')
const own=[bot,owner]
const valid=v=>check(typeof v==='string'&&/^[\w.:@-]{1,80}$/.test(v),'开发人员无效')
let prepared=false

/**
 * Creates development repositories from a template in Gitea and decides who may push to them. prism-bot owns the
 * organisation, so none of this needs a Gitea administrator. People are picked from Core and already have a Gitea account;
 * an account that exists only in Gitea is named gitea:<login>.
 */
export function createRepos(db,sync,{users,accounts}){
 const must=(r,text)=>{check(r.ok,text+'（Gitea '+r.status+'）',502);return r.data}
 /**
  * The template is filled once and then belongs to the team, except for the development rules: those follow the
  * platform, so that new repositories always start with the current ones.
  */
 async function ensure(){
  if((await gitea('GET','orgs/'+org)).status===404)
   must(await gitea('POST','orgs',{username:org,full_name:'棱镜 AI',description:'技能、AI 专家和 MCP 的开发仓库',visibility:'limited'}),'无法创建组织 '+org)
  const base='repos/'+org+'/'+template
  let repo=await gitea('GET',base)
  if(repo.status===404)repo=await gitea('POST','orgs/'+org+'/repos',{name:template,private:true,default_branch:'main',description:'新建开发仓库时使用的模板'})
  const info=must(repo,'无法创建模板库')
  if(!info.template)must(await gitea('PATCH',base,{template:true}),'无法设置模板库')
  const rules=(await unpack(Buffer.from(devkit,'base64'))).map(f=>({...f,path:kit+f.path}))
  const wanted=info.empty?[...await unpack(Buffer.from(starter,'base64')),...rules]:rules
  const branch=info.default_branch||'main'
  const now=new Map(info.empty?[]:must(await gitea('GET',base+'/git/trees/'+encodeURIComponent(branch)+'?recursive=true&per_page=1000'),'无法读取模板库').tree.filter(f=>f.type==='blob').map(f=>[f.path,f.sha]))
  const files=wanted.filter(f=>now.get(f.path)!==blob(f.content)).map(f=>({path:f.path,operation:now.has(f.path)?'update':'create',sha:now.get(f.path),content:f.content.toString('base64')}))
  const keep=new Set(rules.map(f=>f.path)),folder=rules[0].path.split('/').slice(0,3).join('/')+'/'
  for(const [path,sha] of now)if(path.startsWith(folder)&&!keep.has(path))files.push({path,operation:'delete',sha})
  if(files.length)must(await gitea('POST',base+'/contents',{branch,message:info.empty?'初始化模板':'更新棱镜开发规范',files}),'无法写入模板库')
 }
 async function managed(id){
  check(Number.isInteger(id),'仓库记录不存在',404)
  const row=(await sync.list()).find(r=>r.id===id)
  check(row,'仓库记录不存在',404)
  const path=new URL(row.url).pathname.slice(1),repo=await gitea('GET','repos/'+path)
  check(repo.ok&&repo.data.permissions?.admin,'平台不是这个仓库的管理者，请在 Gitea 中设置协作者',403)
  return {path,base:'repos/'+path+'/collaborators'}
 }
 async function grant(base,id,level){
  valid(id)
  check(level===null||levels.includes(level),'权限无效')
  const only=id.startsWith('gitea:')&&id.slice(6),login=only||await accounts.ensure(id)
  check(login&&!own.includes(login),'找不到这个账号，或账号已停用',404)
  const who=encodeURIComponent(login)
  const r=level?await gitea('PUT',base+'/'+who,{permission:level}):await gitea('DELETE',base+'/'+who)
  check(r.status!==404&&r.status!==422,'Gitea 中没有账号 '+login,404)
  must(r,'无法设置 '+login+' 的权限')
  return login
 }
 async function members(id){
  const {base}=await managed(id)
  const people=must(await gitea('GET',base+'?limit=50'),'无法读取协作者').filter(u=>!own.includes(u.login)),known=await accounts.known()
  return Promise.all(people.map(async u=>{
   const level=must(await gitea('GET',base+'/'+encodeURIComponent(u.login)+'/permission'),'无法读取权限').permission
   return {id:known.get(u.login)||'gitea:'+u.login,account:u.login,name:u.full_name||'',permission:level==='owner'?'admin':level}
  }))
 }
 return {
  members,
  async forPerson(person){
   const login=await accounts.ensure(String(person))
   check(login,'代码仓库账号暂不可用，请稍后重试',503)
   return memberRepoScope({registered:await sync.list(),fetchPage:page=>giteaPersonRepos(login,page),gitHome})
  },
  /** Discover existing development repositories, without importing their contents or changing permissions. */
  async discover(isRoot=false){
   const rows=await sync.list()
   const pathKey=path=>path.replace(/^\//,'').replace(/\.git$/i,'').toLowerCase()
   const registered=new Set(rows.map(row=>pathKey(new URL(row.url).pathname)))
   async function search(asAdmin){
    const result=new Map()
    for(let page=1;page<=20;page++){
     const out=must(await gitea('GET','repos/search?private=true&limit=50&page='+page,undefined,asAdmin),'无法读取 Gitea 仓库列表')
     check(Array.isArray(out?.data),'Gitea 仓库列表格式无效',502)
     for(const r of out.data){
      const path=String(r.full_name||'')
      if(!/^[\w.-]+\/[\w.-]+$/.test(path)||path.includes('..'))continue
      const key=pathKey(path)
      if(key===org+'/'+template||key.startsWith(bot+'/product-')||registered.has(key))continue
      result.set(key,{path,url:gitHome+'/'+path,ref:r.default_branch||'',private:!!r.private,description:String(r.description||'').slice(0,200)})
     }
     if(out.data.length<50)return {result,more:false}
    }
    return {result,more:true}
   }
   const botList=await search(false)
   // Only a Core root may discover repositories outside the bot's own access.
   // Merely listing them does not grant the service account access.
   const extra=isRoot?await search(true):botList
   const all=new Map([...extra.result,...botList.result])
   return {items:[...all].sort(([a],[b])=>a.localeCompare(b)).map(([key,row])=>({...row,canSync:botList.result.has(key)})),more:botList.more||extra.more}
  },
  /** Once per start, so that the template exists before anyone looks for it. */
  async prepare(){
   if(prepared)return
   prepared=true
   try{await ensure()}catch(e){console.error('Prism template not ready',e.name,e.message?.slice(0,150))}
  },
  async developers(q){
   const search=String(q).trim().slice(0,80)
   const {items}=await users.listPeople({page:1,pageSize:50,...search?{search}:{}})
   const live=new Set((await users.list({userIds:items.map(u=>u.id),status:'enabled',pageSize:50})).items.map(u=>u.id))
   return items.filter(u=>live.has(u.id)).map(u=>({id:u.id,account:u.username||u.email,name:u.name||''}))
  },
  async create({name,description,members:people=[],customer},actor){
   check(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name||'')&&name.length<=50,'仓库名请使用小写字母、数字和连字符，例如 order-tools')
   check(name!==template,'这个名称留给模板库使用')
   check(typeof (description??'')==='string'&&(description||'').length<=200,'说明不能超过 200 字')
   check(Array.isArray(people)&&people.length<=50&&people.every(p=>levels.includes(p?.permission)),'开发人员权限无效')
   people.forEach(p=>valid(p.id))
   // The person creating the repository keeps management unless they were already given a permission.
   if(actor&&!people.some(p=>p.id===actor))people=[...people,{id:actor,permission:'admin'}]
   check(people.length<=50,'开发人员权限无效')
   const assigned=await sync.customer(customer)
   check((await sync.list()).length<50,'最多同步 50 个仓库')
   await ensure()
   const made=await gitea('POST','repos/'+org+'/'+template+'/generate',{owner:org,name,description:description||'',private:true,git_content:true,default_branch:'main'})
   check(made.status!==409,'仓库 '+name+' 已存在，请从已有仓库列表添加同步',409)
   must(made,'无法创建仓库')
   const base='repos/'+org+'/'+name+'/collaborators',failed=[]
   // The repository exists by now, so a wrong account is reported and does not undo it.
   for(const p of people)try{await grant(base,p.id,p.permission)}catch(e){failed.push(String(p.name||p.id).slice(0,80)+'：'+(e.public?e.message:'设置失败'))}
   const url=gitHome+'/'+org+'/'+name
   let registrationError=''
   try{await sync.add({url,customer:assigned})}catch(e){
    registrationError=e.public?e.message:'暂时无法登记自动同步，请在已有仓库列表重试'
    if(!e.public)console.error('Prism repository registration failed',e.name,e.code)
   }
   await db('prism.audit').insert({actor,event:'新建仓库 · '+org+'/'+name+' · '+people.length+' 名开发人员'})
   return {url,failed,registrationError}
  },
  async member({id,person,permission},actor){
   const {path,base}=await managed(id)
   const name=await grant(base,person,permission)
   await db('prism.audit').insert({actor,event:'仓库权限 · '+path+' · '+name+' · '+(permission||'移除')})
   return members(id)
  },
 }
}
