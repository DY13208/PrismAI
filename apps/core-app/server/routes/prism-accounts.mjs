import {randomBytes} from 'node:crypto'
import {check,bot} from './prism-storage.mjs'

export const owner='nbowner'
const basic='Basic '+Buffer.from(owner+':'+process.env.PRISM_GIT_ADMIN_PASSWORD).toString('base64')
async function admin(method,path,body){
 const res=await fetch('http://gitea:3000/api/v1/admin/users'+path,{method,headers:{Authorization:basic,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(20000)})
 return {ok:res.ok,status:res.status,message:String((await res.json().catch(()=>null))?.message||'')}
}
const slug=v=>String(v||'').toLowerCase().replace(/[^a-z0-9]+/g,m=>/^[._-]$/.test(m)?m:'-').replace(/^[._-]+|[._-]+$/g,'').slice(0,30)||'user'

/**
 * Gives every person of Core a Gitea account by default. People keep one password, the one in Core;
 * the Gitea account has a random password nobody knows. Core administrators are Gitea administrators.
 * A saved login is kept only while Gitea still has that account.
 */
export function createAccounts(db,{users,root}){
 const running=new Map()
 let setup
 const ready=()=>setup??=db.raw('CREATE TABLE IF NOT EXISTS prism.git_accounts(person text primary key, login text unique not null, state text not null)')
  .then(()=>db.raw('CREATE TABLE IF NOT EXISTS prism.portal_members(person text primary key)'))
  .then(()=>db.raw("ALTER TABLE prism.portal_members ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'member' CHECK (role IN ('member','admin'))"))
  .catch(e=>{setup=undefined;throw e})
 async function enroll(id){
  await ready()
  await db('prism.portal_members').insert({person:String(id)}).onConflict('person').ignore()
 }
 async function role(id){
  if(await root(id))return 'root'
  await ready()
  return (await db('prism.portal_members').where({person:String(id)}).first())?.role==='admin'?'admin':'member'
 }
 async function setRole(id,value){
  check(['member','admin'].includes(value),'角色无效')
  check(!await root(id),'超级管理员角色受保护',403)
  await ready()
  await db('prism.portal_members').insert({person:String(id),role:value}).onConflict('person').merge({role:value})
 }
 const wanted=async u=>({name:u.name||'',email:u.email,admin:await root(u.id),off:!!u.disabledAt})
 /** False when the account no longer exists in Gitea. */
 async function update(login,w){
  const body={source_id:0,login_name:login,full_name:w.name,email:w.email,admin:w.admin,active:true,prohibit_login:w.off}
  let r=await admin('PATCH','/'+login,body)
  // Another Gitea account may hold the address; everything else still has to be applied.
  if(r.status===422||r.status===400)r=await admin('PATCH','/'+login,{...body,email:undefined})
  if(r.status===404)return false
  check(r.ok,'无法更新代码仓库账号（Gitea '+r.status+'）',502)
  return true
 }
 /** The Gitea account for a saved login. A renamed account comes back as its current login. */
 async function lookup(login,hop=0){
  const res=await fetch('http://gitea:3000/api/v1/users/'+encodeURIComponent(login),{headers:{Authorization:basic},redirect:'manual',signal:AbortSignal.timeout(20000)})
  if(res.status===404)return
  if(hop<1&&[301,302,307,308].includes(res.status)){
   const next=decodeURIComponent((res.headers.get('location')||'').split('?')[0].split('/').filter(Boolean).pop()||'')
   if(next&&next!==login&&next!==owner&&next!==bot)return lookup(next,hop+1)
   return
  }
  check(res.ok,'无法核对代码仓库账号（Gitea '+res.status+'）',502)
  const body=await res.json().catch(()=>null)
  const name=String(body?.login||login)
  return name===owner||name===bot?undefined:name
 }
 async function create(u,w){
  const base=slug(u.username||u.email.split('@')[0])
  let email=u.email
  for(let i=0;i<30;i++){
   const login=i?base+'-'+i:base
   if(login===owner||login===bot)continue
   // The Gitea account may already exist, including under the name it was renamed to.
   const have=await lookup(login)
   if(have){
    if(await db('prism.git_accounts').where({login:have}).first())continue
    if(await update(have,w))return have
    continue
   }
   let r=await admin('POST','',{username:login,email,full_name:w.name,password:randomBytes(24).toString('base64url')+'aA1!',must_change_password:false})
   if(!r.ok&&/e-?mail/i.test(r.message)){
    email=login+'@users.invalid'
    r=await admin('POST','',{username:login,email,full_name:w.name,password:randomBytes(24).toString('base64url')+'aA1!',must_change_password:false})
   }
   if(r.ok){
    if(w.admin)await update(login,{...w,email})
    return login
   }
   // 422: the name is taken or reserved. Anything else will not get better with another name.
   check(r.status===422,'无法创建代码仓库账号（Gitea '+r.status+'）',502)
  }
  check(false,'无法为 '+u.name+' 找到可用的代码仓库账号名',409)
 }
 async function work(id){
  await ready()
  const u=await users.get(id),mine=()=>db('prism.git_accounts').where({person:id})
  let row=await mine().first()
  if(!u||u.kind==='service'){
   if(row&&!JSON.parse(row.state).off){
    const w={...JSON.parse(row.state),off:true,admin:false}
    if(await update(row.login,w))await mine().update({state:JSON.stringify(w)})
    else await mine().delete()
   }
   return
  }
  const w=await wanted(u),state=JSON.stringify(w)
  // Core persons are automatically enrolled independently of Gitea availability.
  if(!w.off)await enroll(id)
  if(row){
   if(row.state!==state){
    if(await update(row.login,w))await mine().update({state})
    else{await mine().delete();row=undefined}
   }else{
    const have=await lookup(row.login)
    if(!have){await mine().delete();row=undefined}
    else if(have!==row.login&&!await db('prism.git_accounts').where({login:have}).whereNot({person:id}).first()){
     await mine().update({login:have})
     row={...row,login:have}
    }
   }
   if(row)return w.off?undefined:row.login
  }
  if(w.off)return
  const login=await create(u,w)
  await db('prism.git_accounts').insert({person:id,login,state})
  return login
 }
 /** The person's Gitea login, brought up to date with Core; undefined for someone who may not sign in. */
 function ensure(id){
  let next=running.get(id)
  if(!next)running.set(id,next=work(id).finally(()=>running.delete(id)))
  return next
 }
 /** Every Core person, including people who have not opened the code repository yet. */
 async function everyone(){
  const ids=[]
  for(let page=1;page<=200;page++){
   const result=await users.list({kind:'person',page,pageSize:50})
   const items=Array.isArray(result?.items)?result.items:[]
   for(const u of items)if(u?.id)ids.push(String(u.id))
   if(items.length<50||Number(result?.total)>0&&ids.length>=Number(result.total))break
  }
  return ids
 }
 return {
  ensure,ready,enroll,role,setRole,
  async known(){await ready();return new Map((await db('prism.git_accounts')).map(r=>[r.login,r.person]))},
  /** Finds Core accounts whose Gitea account is missing, then creates or restores that Gitea account. */
  async tick(){
   const skipped=e=>console.error('Prism accounts skipped',e.name,e.code,e.message?.slice(0,150))
   try{
    await ready()
    const ids=new Set(await everyone())
    for(const person of await db('prism.git_accounts').pluck('person'))ids.add(person)
    for(const person of ids)await ensure(person).catch(skipped)
   }catch(e){skipped(e)}
  },
 }
}
