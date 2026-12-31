import React,{useEffect,useState} from 'react'
import * as D from '@radix-ui/react-dialog'
import {UserPlus,Search,RefreshCw,Copy,ChevronDown,ChevronLeft,ChevronRight,Power,Mail,LockKeyhole,Eye,EyeOff,Info,Pencil,UserRound,CheckCircle2} from 'lucide-react'
import {GateFrame} from './GateFrame'
import {api,live,isRoot} from './live'
import {copyText} from './RepoDialogs'
import {ActionStatus,usePending} from './Busy'
import * as Pop from '@radix-ui/react-popover'
import './accounts.css'
import './busy-action.css'

type Role='root'|'admin'|'member'
const roleName:Record<Role,string>={root:'超级管理员',admin:'管理员',member:'普通成员'}
type Person={id:string,name:string,email:string,username:string,role:Role,managed:boolean,git:boolean,disabled:boolean}
async function writeUser(path:string,body?:FormData,method="POST"){
 const uuid='xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{
  const n=crypto.getRandomValues(new Uint8Array(1))[0]&15
  return (c==='x'?n:(n&3)|8).toString(16)
 })
 const key=Date.now()+'.'+uuid
 const r=await fetch('/main/api/users'+path,{method,headers:{'content-type':'application/json','idempotency-key':key},body:body?JSON.stringify(Object.fromEntries(body)):undefined})
 const result=await r.json().catch(()=>null)
 if(!r.ok)throw Error(r.status===409?'用户名或邮箱已被使用':r.status===403?'没有账号管理权限':'操作失败，请检查用户名、邮箱和密码是否符合平台要求')
 return result?.data??result
}
const perPage=6
const samples:Person[]=['陈嘉宁','李明远','林知夏','周予安','许晨','苏雅','王景行','方可欣'].map((name,i)=>{
 const username=['admin','mingyuan','zhixia','yuan','xuchen','suya','jingxing','kexin'][i]
 return {name,username,email:username+'@example.com',id:String(i),role:i===0?'root':i===1?'admin':'member',disabled:i===4,managed:true,git:i!==5}
})
function loginStatus(u:Person){
 return u.disabled?'已停用':u.managed&&u.git?'已开通':'待同步'
}
export function Accounts(){
 const [data,set]=useState<{items:Person[],total:number,pageSize:number}>(),[q,search]=useState(''),[page,go]=useState(1),[rev,refresh]=useState(0)
 const [busy,lock]=useState(false),[error,fail]=useState(''),[open,show]=useState(false),[notice,tell]=useState('')
 const pending=usePending(busy?220:0)
 const [demo,update]=useState(samples),[selected,select]=useState<string[]>([])
 const [editing,edit]=useState<Person>(),[visible,reveal]=useState(false)
 function openForm(user?:Person){edit(user);reveal(false);fail('');tell('');show(true)}
 const [detail,inspect]=useState<Person>()
 useEffect(()=>{
  select([])
  if(!live){
   const filtered=demo.filter(u=>[u.name,u.username,u.email].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
   set({items:filtered.slice((page-1)*perPage,page*perPage),total:filtered.length,pageSize:perPage})
   return
  }
  let active=true
  set(undefined)
  const timer=setTimeout(()=>api('accounts?page='+page+'&pageSize='+perPage+'&q='+encodeURIComponent(q)).then(d=>{if(active)set(d)}).catch(e=>{if(active)fail(e.message)}),180)
  return ()=>{active=false;clearTimeout(timer)}
 },[q,page,rev,demo])
 async function save(action:'create'|'edit'|'toggle'|'sync',u?:Person,form?:FormData){
  if(busy)return
  if(action==='toggle'&&!confirm('确认'+(u!.disabled?'启用':'停用')+'账号「'+u!.name+'」？'))return
  lock(true);fail('');tell('')
  try{
   const role=form?.get('role') as Role|undefined
   form?.delete('role') // Core users API does not own the Prism-specific role.
   if(form){
    for(const key of ['name','username','email'])form.set(key,String(form.get(key)??'').trim())
    if(!form.get('name'))throw Error('请输入姓名')
    if(action==='edit'&&u){
     for(const key of ['name','username','email'] as const){
      if((u.role==='root'&&key!=='name')||form.get(key)===(u[key]??''))form.delete(key)
     }
     if(!Array.from(form.keys()).length&&(!role||role===u.role)){show(false);return}
    }
   }
   if(!live){
    if(form){
     const name=String(form.get('name')??u?.name),username=String(form.get('username')??u?.username??''),email=String(form.get('email')??u?.email)
     if(demo.some(x=>x.id!==u?.id&&(x.username===username||x.email===email)))throw Error('用户名或邮箱已被使用')
     if(u)update(rows=>rows.map(x=>x.id===u.id?{...x,name,username,email,role:role||x.role}:x))
     else update([{id:String(Date.now()),name,email,username,role:role||'member',managed:true,git:true,disabled:false},...demo])
     show(false);if(!u||q){search('');go(1)}
    }else update(rows=>rows.map(x=>x.id===u?.id?{...x,git:true,managed:true,disabled:action==='toggle'?!x.disabled:x.disabled}:x))
    tell('演示数据已更新，刷新后重置')
    return
   }
   let id=u?.id
   if(action==='edit'&&u){
    if(form&&Array.from(form.keys()).length)await writeUser('/'+encodeURIComponent(u.id),form,'PATCH')
    show(false)
    if(q){search('');go(1)}
    if(u.role==='root'){tell('用户信息已更新');refresh(x=>x+1);return}
   }
   if(action==='create'){
    id=(await writeUser('',form)).id
    show(false);search('');go(1)
   }
   if(action==='toggle')await writeUser('/'+id+(u!.disabled?'/enable':'/disable'))
   try{
    await api('accounts',{id,...role&&role!==u?.role?{role}:{}})
    tell(action==='edit'?'用户信息及角色已更新':action==='toggle'&&!u!.disabled||action==='sync'&&u?.disabled?'账号已停用':'统一账号已开通，成员可从工作台登录')
   }catch(e){fail('账号已保存，但角色或同步操作未完成：'+(e as Error).message+'。请检查账号角色，必要时重试。')}
   refresh(x=>x+1)
  }catch(e){fail((e as Error).message)}finally{lock(false)}
 }
 const rows=data?.items??[],size=data?.pageSize??15,total=data?.total??0,pages=Math.ceil(total/size)
 const all=rows.length>0&&selected.length===rows.length
 const issue=error&&<p role="alert">{error}</p>
 async function copy(){
  try{
   if(!await copyText(rows.filter(u=>selected.includes(u.id)).map(u=>u.email).join('; ')))throw Error('copy')
   tell('已复制 '+selected.length+' 个邮箱');fail('')
  }catch{fail('无法访问剪贴板，请检查浏览器权限。')}
 }
 return <div className="acct">
  <div className="acctTools">
   <label><Search size={16}/><input type="search" aria-label="搜索账号" placeholder="搜索姓名、用户名或邮箱" value={q} onChange={e=>{search(e.target.value);go(1);fail('');tell('')}}/></label>
   {!live&&<span className="acctDemo">本地演示</span>}
   {!!selected.length&&<button onClick={copy}><Copy size={14}/>复制邮箱（{selected.length}）</button>}
   {isRoot()&&<button className="acctPrimary" disabled={busy} onClick={()=>openForm()}><UserPlus size={16}/>开通账号</button>}
  </div>
  {!open&&issue}
  {notice&&<p role="status">{notice}</p>}
  <div className="acctGrid"><table><thead><tr>
   <th><input type="checkbox" aria-label="全选本页成员" disabled={!rows.length} checked={all} ref={el=>{if(el)el.indeterminate=selected.length>0&&!all}} onChange={()=>select(all?[]:rows.map(u=>u.id))}/></th>
   {['成员','用户名','角色','账号状态','统一登录','操作'].map(h=><th key={h}>{h}</th>)}</tr></thead>
   <tbody>{rows.map(u=><tr key={u.id} aria-selected={selected.includes(u.id)}>
    <td><input type="checkbox" aria-label={'选择'+u.name} checked={selected.includes(u.id)} onChange={e=>select(e.target.checked?[...selected,u.id]:selected.filter(id=>id!==u.id))}/></td>
    <td><div className="acctWho"><span aria-hidden="true" className={'acctPic tone'+(u.name.charCodeAt(0)%5)}>{Array.from(u.name||u.email)[0]?.toUpperCase()}</span>
    <div><b title={u.name}>{u.name}</b><small title={u.email}>{u.email}</small></div></div></td>
    <td title={u.username}>{u.username||'—'}</td><td>{roleName[u.role]}</td>
    <td><span className={'acctStatus '+(u.disabled?'off':'on')}>{u.disabled?'已停用':'正常'}</span></td>
    <td><span className="acctLogin">{loginStatus(u)==='已开通'&&<CheckCircle2 size={14}/>}{loginStatus(u)}</span></td>
    <td><Pop.Root><Pop.Trigger className="acctMore" disabled={busy} aria-label={u.name+'的操作'}>操作<ChevronDown size={14}/></Pop.Trigger>
    <Pop.Portal><Pop.Content className="acctMenu" align="end" sideOffset={5} collisionPadding={10}>
     {isRoot()&&<Pop.Close onClick={()=>openForm(u)}><Pencil size={15}/>编辑用户</Pop.Close>}
     <Pop.Close onClick={()=>inspect(u)}><UserRound size={15}/>查看详情</Pop.Close>
     {isRoot()&&u.role!=='root'&&<>
      {!u.disabled&&<Pop.Close onClick={()=>save('sync',u)}><RefreshCw size={15}/>重新同步账号</Pop.Close>}
      <Pop.Close className={u.disabled?'':'danger'} onClick={()=>save('toggle',u)}><Power size={15}/>{u.disabled?'启用账号':'停用账号'}</Pop.Close>
     </>}
    </Pop.Content></Pop.Portal></Pop.Root></td>
   </tr>)}</tbody></table>
   {!rows.length&&<p>{data?'没有匹配的账号':error?'账号加载失败':'正在加载账号…'}{error&&!data&&<button onClick={()=>{fail('');refresh(x=>x+1)}}>重试</button>}</p>}
  </div>
  <div className="acctFoot"><span>{selected.length?'本页已选 '+selected.length+' 人':total?((page-1)*size+1)+'–'+((page-1)*size+rows.length)+' / 共 '+total+' 人':'共 0 人'}</span>
   <button aria-label="上一页" disabled={page===1} onClick={()=>go(page-1)}><ChevronLeft size={16}/></button>
   {Array.from({length:Math.min(pages,5)},(_,i)=>i+Math.max(1,Math.min(page-2,pages-4))).map(i=><button key={i} aria-current={i===page?'page':undefined} onClick={()=>go(i)}>{i}</button>)}
   <button aria-label="下一页" disabled={page>=pages} onClick={()=>go(page+1)}><ChevronRight size={16}/></button>
  </div>
  <D.Root open={!!detail} onOpenChange={v=>{if(!v)inspect(undefined)}}><D.Portal><D.Overlay className="overlay"/><D.Content className="dialog acct" aria-describedby={undefined}>
   <GateFrame title="账号详情" kind="成员">{detail&&<><dl>{Object.entries({姓名:detail.name,用户名:detail.username||'—',邮箱:detail.email,角色:roleName[detail.role],账号状态:detail.disabled?'已停用':'正常',统一登录:loginStatus(detail)}).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><p>统一登录自动开通。普通成员可以查看棱镜业务页面，不能访问账号管理和系统设置。</p></>}</GateFrame>
  </D.Content></D.Portal></D.Root>
  <D.Root open={open} onOpenChange={v=>{if(!busy){show(v);fail('')}}}><D.Portal><D.Overlay className="overlay"/><D.Content className="dialog acct acctEditor" aria-describedby={undefined}>
   <GateFrame title={editing?'编辑用户':'开通账号'} kind="成员" disabled={busy}>
    <form className="acctForm" spellCheck={false} autoCapitalize="none" aria-busy={busy} onSubmit={e=>{e.preventDefault();save(editing?'edit':'create',editing,new FormData(e.currentTarget))}}>
     {pending&&<ActionStatus phase={editing?{working:'正在保存修改',done:'修改已保存',error:'保存失败'}:{working:'正在开通账号',done:'账号已开通',error:'开通失败'}} detail={editing?'正在写入账号信息':'正在创建统一登录账号'} status={issue?'error':'working'}/>}
     <div className="acctPair">
      <label>姓名<input required name="name" maxLength={60} autoComplete="off" defaultValue={editing?.name} placeholder="请输入姓名"/></label>
      <label>用户名<input required={!editing||!!editing.username} name="username" autoComplete="off" readOnly={editing?.role==='root'} defaultValue={editing?.username} minLength={editing?undefined:3} maxLength={editing?undefined:30} pattern={editing?undefined:'[a-zA-Z0-9_]+'} placeholder="用于登录"/></label>
     </div>
     <label>登录邮箱<span className="acctField"><Mail size={16}/><input required name="email" type="email" autoComplete="off" readOnly={editing?.role==='root'} defaultValue={editing?.email} placeholder="请输入邮箱地址"/></span></label>
     <label>角色{editing?.role==='root'?<input aria-label="角色" value="超级管理员" readOnly/>:<select aria-label="角色" name="role" defaultValue={editing?.role||'member'}><option value="member">普通成员</option><option value="admin">管理员</option></select>}</label>
     {!editing&&<div><label htmlFor="acctPassword">初始密码</label>
      <div className="acctField"><LockKeyhole size={16}/><input id="acctPassword" required={live} name="password" type={visible?'text':'password'} minLength={live?12:undefined} maxLength={64} autoComplete="new-password" placeholder={live?'至少 12 位':'本地演示可留空'}/>
       <button type="button" aria-label={visible?'隐藏密码':'显示密码'} onClick={()=>reveal(!visible)}>{visible?<EyeOff size={16}/>:<Eye size={16}/>}</button>
      </div></div>}
     <div className="acctHint"><Info size={15}/><span>{editing?.role==='root'?'超级管理员角色和登录信息受保护，仅可修改姓名。':'统一登录自动开通。管理员可管理棱镜业务；账号角色、系统证书和管理 MCP 仍由超级管理员管理。普通成员的仓库权限需另行授予。'}{!live&&' 演示数据仅本次有效。'}</span></div>
     {issue}
     <div className="acctActions"><D.Close disabled={busy} type="button">取消</D.Close><button className="acctPrimary" disabled={busy} aria-busy={busy}>{busy?<span className="busyDots">{editing?'正在保存':'正在开通'}</span>:editing?'保存修改':'确认开通'}</button></div>
    </form>
   </GateFrame>
  </D.Content></D.Portal></D.Root>
 </div>
}
