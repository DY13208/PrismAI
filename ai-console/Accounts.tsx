import React,{useEffect,useState} from 'react'
import * as D from '@radix-ui/react-dialog'
import {UserPlus,Search,RefreshCw,ShieldCheck} from 'lucide-react'
import {GateFrame} from './GateFrame'
import {api,live} from './live'
import './accounts.css'

type Person={id:string,name:string,email:string,username:string,admin:boolean,managed:boolean,git:boolean,disabled:boolean}
async function writeUser(path:string,body?:FormData){
 const uuid='xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{
  const n=crypto.getRandomValues(new Uint8Array(1))[0]&15
  return (c==='x'?n:(n&3)|8).toString(16)
 })
 const key=Date.now()+'.'+uuid
 const r=await fetch('/main/api/users'+path,{method:'POST',headers:{'content-type':'application/json','idempotency-key':key},body:body?JSON.stringify(Object.fromEntries(body)):undefined})
 const result=await r.json().catch(()=>null)
 if(!r.ok)throw Error(r.status===409?'用户名或邮箱已被使用':r.status===403?'没有账号管理权限':'操作失败，请检查用户名、邮箱和密码是否符合平台要求')
 return result?.data??result
}
export function Accounts(){
 const [data,set]=useState<{items:Person[],total:number}>(),[q,search]=useState(''),[page,go]=useState(1),[rev,refresh]=useState(0)
 const [busy,lock]=useState(false),[error,fail]=useState(''),[open,show]=useState(false),[notice,tell]=useState('')
 useEffect(()=>{
  if(!live)return
  let active=true
  set(undefined)
  const timer=setTimeout(()=>api('accounts?page='+page+'&q='+encodeURIComponent(q)).then(d=>{if(active)set(d)}).catch(e=>{if(active)fail(e.message)}),180)
  return ()=>{active=false;clearTimeout(timer)}
 },[q,page,rev])
 async function save(action:'create'|'toggle'|'sync',u?:Person,form?:FormData){
  if(busy||!live)return
  if(action==='toggle'&&!confirm('确认'+(u!.disabled?'启用':'停用')+'账号「'+u!.name+'」？'))return
  lock(true);fail('');tell('')
  try{
   let id=u?.id
   if(action==='create'){
    id=(await writeUser('',form)).id
    show(false);search('');go(1)
   }
   if(action==='toggle')await writeUser('/'+id+(u!.disabled?'/enable':'/disable'))
   try{
    await api('accounts',{id})
    tell(action==='toggle'&&!u!.disabled||action==='sync'&&u?.disabled?'账号已停用':'统一账号已开通，成员可从工作台登录')
   }catch{fail('账号已保存，系统同步未完成，请点击对应行的同步按钮重试。')}
   refresh(x=>x+1)
  }catch(e){fail((e as Error).message)}finally{lock(false)}
 }
 const issue=error&&<p role="alert">{error}</p>
 return <section className="acct">
  <div className="acctTools"><label><Search size={16}/><input type="search" placeholder="搜索姓名、用户名或邮箱" value={q} onChange={e=>{search(e.target.value);go(1);fail('')}}/></label>
   <button className="acctPrimary" disabled={!live||busy} onClick={()=>{fail('');show(true)}}><UserPlus size={16}/>开通账号</button>
  </div>
  {!open&&issue}
  {notice&&<p role="status">{notice}</p>}
  <div className="acctGrid"><table><thead><tr>{['成员','登录邮箱','角色','状态','统一登录','操作'].map(h=><th key={h}>{h}</th>)}</tr></thead>
  <tbody>{data?.items.map(u=><tr key={u.id}>
   <td><b>{u.name}</b><small>{u.username}</small></td><td>{u.email}</td><td>{u.admin?'超级管理员':'普通成员'}</td>
   <td><span className={u.disabled?'off':'on'}>{u.disabled?'已停用':'正常'}</span></td>
   <td>{u.disabled?'已停用':u.admin?'管理员':!u.managed?'未开通':u.git?'已开通':'待同步'}</td>
   <td>{u.admin?<ShieldCheck aria-label="受保护的账号" size={16}/>:<>
    <button disabled={busy} onClick={()=>save('sync',u)}><RefreshCw size={13}/>{u.managed||u.disabled?'同步':'开通'}</button>
    <button disabled={busy} onClick={()=>save('toggle',u)}>{u.disabled?'启用':'停用'}</button></>}</td>
  </tr>)}</tbody></table>
  {!data?.items.length&&<p>{!live?'请从工作台以超级管理员身份登录后管理账号':data?'没有匹配的账号':error?'账号加载失败':'正在加载账号…'}</p>}</div>
  <footer>共 {data?.total??0} 个账号<button disabled={page===1} onClick={()=>go(page-1)}>上一页</button>{page}<button disabled={page*15>=(data?.total??0)} onClick={()=>go(page+1)}>下一页</button></footer>
  <p>工作台和代码仓库共用登录凭据。开发与在线表格首次访问时建立个人身份，棱镜管理权限需单独授予。</p>
  <D.Root open={open} onOpenChange={v=>{if(!busy){show(v);fail('')}}}><D.Portal><D.Overlay className="overlay"/><D.Content className="dialog acct" aria-describedby={undefined}>
   <GateFrame title="开通账号" kind="成员" disabled={busy}><form onSubmit={e=>{e.preventDefault();save('create',undefined,new FormData(e.currentTarget))}}>
    <label>姓名<input required name="name" maxLength={60} autoComplete="off"/></label>
    <label>用户名<input required name="username" autoComplete="off" minLength={3} maxLength={30} pattern="[a-zA-Z0-9_]+" placeholder="英文字母、数字或下划线"/></label>
    <label>邮箱<input required name="email" type="email" autoComplete="off"/></label>
    <label>初始密码<input required name="password" type="password" minLength={12} maxLength={64} autoComplete="new-password" placeholder="至少 12 位"/></label>
    <p>默认开通为普通成员，不授予管理员或私有仓库权限。</p>{issue}
    <button className="acctPrimary" disabled={busy}>{busy?'正在开通…':'确认开通'}</button>
   </form></GateFrame>
  </D.Content></D.Portal></D.Root>
 </section>
}
