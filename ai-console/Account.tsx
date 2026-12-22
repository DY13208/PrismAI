import {storageKey,embedded} from './scope'
import React,{useState} from 'react'
import * as Pop from '@radix-ui/react-popover'
import {UserRound,Settings,CircleHelp,CreditCard,LogOut,ChevronsUpDown,ArrowLeft} from 'lucide-react'
const items=['个人账户','设置','帮助与支持','套餐与用量','退出登录']
export function Account({open,modal,count}:{open:(s:string)=>void,modal:string,count:number}){
 const [user,setUser]=useState(()=>JSON.parse(localStorage.getItem(storageKey('prism-user'))||'null')||{name:'管理员',email:'admin@example.com'})
 React.useEffect(()=>{const sync=()=>setUser(JSON.parse(localStorage.getItem(storageKey('prism-user'))!));window.addEventListener('profileChange',sync);return()=>window.removeEventListener('profileChange',sync)},[])
 const [out,logout]=useState(sessionStorage.getItem(storageKey('prism-exit'))==='1')
 const profile=embedded?{name:window.frameElement?.getAttribute('data-name')||'用户',email:window.frameElement?.getAttribute('data-email')}:user
 const icon=<i className="portrait a1">{profile.name.slice(0,1)}</i>
 const enter=()=>{sessionStorage.removeItem(storageKey('prism-exit'));logout(false);open('');location.reload()}

 if(modal==='入口')return out?<div className="exitScreen"><h2>棱镜 AI</h2><button className="primary" onClick={enter}>进入演示工作空间</button></div>:null
 if(!modal)return <><Pop.Root><Pop.Trigger className="account" aria-label="账户菜单" title="账户菜单">{icon}<span className="txt">{profile.name}</span><ChevronsUpDown/></Pop.Trigger>
 <Pop.Portal><Pop.Content className={embedded?"accountMenu coreMenu":"accountMenu"} side="right" align="end" sideOffset={16} collisionPadding={12}>
 <div>{icon}<span>{profile.name}<small>{profile.email}</small></span></div>
 {embedded?<><Pop.Close onClick={()=>open(items[1])}><Settings size={17}/>设置</Pop.Close>
 <Pop.Close onClick={()=>open(items[2])}><CircleHelp size={17}/>帮助与支持</Pop.Close>
 <Pop.Close onClick={()=>window.parent.postMessage('prism:return',window.origin)}><ArrowLeft size={17}/>返回工作台</Pop.Close></>:[UserRound,Settings,CircleHelp,CreditCard,LogOut].map((I,i)=><Pop.Close key={i} onClick={()=>open(items[i])}><I size={17}/>{items[i]}</Pop.Close>)}
 </Pop.Content></Pop.Portal></Pop.Root>
</>
 if(modal===items[0])return <form onSubmit={e=>{e.preventDefault();const info=Object.fromEntries(new FormData(e.currentTarget));localStorage.setItem(storageKey('prism-user'),JSON.stringify(info));setUser(info);open('');window.dispatchEvent(new Event('profileChange'))}}>显示名称<input name="name" defaultValue={user.name} required maxLength={20}/>电子邮箱<input name="email" type="email" required defaultValue={user.email}/><button className="primary">保存</button></form>
 if(modal===items[1])return <form onSubmit={e=>{e.preventDefault();localStorage.setItem(storageKey('defaultDays'),String(new FormData(e.currentTarget).get('days')));open('')}}>下次打开时的统计范围<select name="days" defaultValue={localStorage.getItem(storageKey('defaultDays'))||7}>{[7,14,30].map(v=><option key={v} value={v}>近 {v} 天</option>)}</select><button className="primary">保存设置</button></form>
 if(modal===items[2])return <p>在 AI 专家、Skills 技能或 MCP 服务中上传 ZIP 或登记代码仓库，检查通过后保存。从详情下载原包。若已有 HTTPS 托管地址，可在编辑中填写并复制。</p>
 if(modal===items[3])return <p>本地演示版 · 已绑定 {count} 个产品包。当前未接入计费系统。</p>
 if(modal===items[4])return <><p>退出本地演示将返回演示入口，保留本机记录。</p><button className="primary" onClick={()=>{sessionStorage.setItem(storageKey('prism-exit'),'1');logout(true);open('');location.reload()}}>确认退出</button></>
 return null
}
