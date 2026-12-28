import {api,gitOpen,gitShown,gitLocal} from './live'
import React,{useEffect,useState} from 'react'
import {GateFrame} from './GateFrame'
import * as D from '@radix-ui/react-dialog'
import {Check,ChevronDown,Copy,Search,UserPlus} from 'lucide-react'
import * as Pop from '@radix-ui/react-popover'
type Person={id:string;account:string;name:string}
type Member=Person&{permission:string}
const levels=[['','未加入'],['read','只读'],['write','可推送'],['admin','管理']]
const levelName=(value:string)=>levels.find(([v])=>v===value)?.[1]||'未加入'
function repoPrompt(url:string,description:string){
 const clone='git clone '+gitShown(url)+'.git'
 return ['请打开这个棱镜开发仓库，并按仓库里的规范开发。','','克隆命令：',clone,'','克隆时使用登录棱镜平台的账号和密码。用户名和邮箱都可以。','','打开仓库后先完整阅读 AGENTS.md，以及 .codebuddy/skills/prism-dev/SKILL.md。','技能放 skills/<英文名>/，专家放 experts/<英文名>/，MCP 放 mcp/<英文名>/。','改过的产品必须升高版本号。','完成后在仓库根目录运行 node .codebuddy/skills/prism-dev/scripts/check.mjs，有「✗」就修正。','不要写入密码、令牌和授权 key。提交和推送前先征得我同意。',...description?['仓库说明：'+description]:[],'','先完成克隆，确认目录和规范已经就绪，再问我这次要做什么。'].join('\n')
}
function Level({name,value,busy,change}:{name:string;value:string;busy:boolean;change:(level:string)=>void}){
 const [open,set]=useState(false)
 return <Pop.Root open={open} onOpenChange={set}>
  <Pop.Trigger type="button" className={value?'peopleLevel on':'peopleLevel'} disabled={busy} aria-label={name+' 的权限'}>{levelName(value)}<ChevronDown size={14}/></Pop.Trigger>
  <Pop.Portal><Pop.Content className="peopleMenu" role="listbox" aria-label={name+' 的权限'} align="end" sideOffset={4} collisionPadding={10}>
   {levels.map(([v,t])=><button type="button" role="option" aria-selected={value===v} key={v||'none'} onClick={()=>{change(v);set(false)}}>{t}{value===v&&<Check size={14}/>}</button>)}
  </Pop.Content></Pop.Portal>
 </Pop.Root>
}
export async function copyText(text:string){
 // Run the fallback before any await, while the click is still a user gesture.
 // The workbench embeds this page in a cross-origin frame, and a refused Clipboard API
 // used to fall through to execCommand after that gesture, which could copy the nearby label.
 if(copyNow(text))return true
 try{await navigator.clipboard.writeText(text);return true}catch{return false}
}
function copyNow(text:string){
 const previous=document.activeElement
 const area=document.createElement('textarea')
 area.value=text
 area.setAttribute('readonly','')
 area.style.cssText='position:fixed;left:0;top:0;width:1px;height:1px;opacity:0'
 const host=previous instanceof Element&&previous.closest('[role=dialog]')||document.body
 host.append(area)
 area.focus()
 area.select()
 area.setSelectionRange(0,text.length)
 let copied=false
 const take=(event:ClipboardEvent)=>{event.clipboardData?.setData('text/plain',text);event.preventDefault();copied=true}
 document.addEventListener('copy',take,true)
 try{document.execCommand('copy')}catch{copied=false}
 document.removeEventListener('copy',take,true)
 area.remove()
 if(previous instanceof HTMLElement)previous.focus()
 return copied
}
export function CopyText({text,label,children='复制'}:{text:string;label:string;children?:string}){
 const [done,mark]=useState(false),[manual,show]=useState(false)
 return <><button type="button" aria-label={label} title={label} onClick={async()=>{if(await copyText(text)){mark(true);setTimeout(()=>mark(false),1600)}else show(true)}}>{done?<Check size={14}/>:<Copy size={14}/>}{done?'已复制':children}</button>
 <D.Root open={manual} onOpenChange={show}><D.Portal><D.Overlay className="overlay"/><D.Content className="dialog" aria-describedby={undefined}>
 <GateFrame title={label} kind="复制"><p>浏览器无法自动复制，请手动复制以下内容。</p>
 <textarea aria-label="待复制内容" readOnly value={text} autoFocus onFocus={e=>e.currentTarget.select()} rows={5} style={{width:'100%',resize:'vertical',padding:10,border:'1px solid #dedee1'}}/>
 <footer><D.Close className="primary">完成</D.Close></footer></GateFrame>
 </D.Content></D.Portal></D.Root></>
}
/** Everyone with an account of the platform, each with a permission; those already chosen come first. */
function People({value,chosen=[],change,busy,leave}:{value:Record<string,string>;chosen?:Person[];change:(p:Person,level:string)=>void;busy:boolean;leave:()=>void}){
 const [all,set]=useState<Person[]|null>(null),[q,find]=useState(''),[error,warn]=useState('')
 const [first]=useState(()=>chosen),had=(p:Person)=>first.some(f=>f.id===p.id)
 useEffect(()=>{const t=setTimeout(()=>api('developers?q='+encodeURIComponent(q)).then(r=>{set(r);warn('')}).catch(e=>warn(e.message)),q?250:0);return()=>clearTimeout(t)},[q])
 const missing=q?[]:first.filter(f=>all&&!all.some(p=>p.id===f.id))
 const rows=[...missing,...all||[]].sort((a,b)=>Number(had(b))-Number(had(a)))
 return <div className="people">
 {(q||rows.length>6)&&<label className="peopleFind"><Search size={14}/><input aria-label="搜索开发人员" placeholder="搜索账号或姓名" value={q} onChange={e=>find(e.target.value)}/></label>}
 {error&&<p role="alert" className="dangerText">{error}</p>}
 <ul>{rows.map(p=><li key={p.id}><i aria-hidden="true">{(p.name||p.account).slice(0,1).toUpperCase()}</i><span>{p.name||p.account}{p.name&&<small>{p.account}</small>}</span>
 <Level name={p.name||p.account} value={value[p.id]||''} busy={busy} change={level=>change(p,level)}/></li>)}</ul>
 {all&&!rows.length&&<p>{q?'没有找到匹配的账号。':'平台里还没有其他人员。'}</p>}
 <button type="button" className="peopleAdd" onClick={()=>{leave();window.dispatchEvent(new Event('prism:accounts'))}}><UserPlus size={14}/>去账号管理添加人员</button>
 </div>
}
export function CreateRepo({open,close,created}:{open:boolean;close:()=>void;created:(list:any[])=>void}){
 const [name,call]=useState(''),[description,tell]=useState(''),[people,pick]=useState<Record<string,Person&{permission:string}>>({})
 const [busy,wait]=useState(false),[error,warn]=useState(''),[made,done]=useState<{url:string;failed:string[]}|null>(null)
 useEffect(()=>{if(open){call('');tell('');pick({});warn('');done(null)}},[open])
 const bad=!!name&&!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)
 async function submit(e:React.FormEvent){
  e.preventDefault();wait(true);warn('')
  try{
   const {list,...out}=await api('repos',{op:'create',name,description:description.trim(),members:Object.values(people).filter(p=>p.permission).map(({id,name,account,permission})=>({id,name:name||account,permission}))})
   done(out);created(list)
  }catch(e){warn((e as Error).message)}finally{wait(false)}
 }
 const clone=made?'git clone '+gitShown(made.url)+'.git':''
 const prompt=made?repoPrompt(made.url,description.trim()):''
 return <D.Root open={open} onOpenChange={o=>!o&&!busy&&close()}><D.Portal><D.Overlay className="overlay"/><D.Content className="dialog catalog repoDialog" aria-describedby={undefined}>
 <GateFrame title={made?'仓库已创建':'新建仓库'} disabled={busy}>
 {made?<><p>已按模板放好目录、开发规则和检查脚本，并开启自动同步。把克隆命令或开发提示词发给开发人员，提示词可以直接交给 AI 工具。</p>
 <div className="cloneLine"><code>{clone}</code><CopyText text={clone} label="复制克隆命令"/></div>
 <div className="repoPrompt"><div><b>开发提示词</b><CopyText text={prompt} label="复制开发提示词">复制提示词</CopyText></div><pre>{prompt}</pre></div>
 {!!made.failed.length&&<div role="alert" className="repoFailed">以下人员没有添加成功，可在仓库的「成员」中重试：{made.failed.map(f=><div key={f}>{f}</div>)}</div>}
 <p>克隆时使用各自登录棱镜平台的账号和密码。{gitLocal()&&'这个地址目前只能在本机使用。'}</p>
 <footer><a className="shareOpen" href={gitOpen(made.url)} target="_blank" rel="noopener noreferrer">在 Gitea 打开</a><button className="primary" onClick={close}>完成</button></footer></>:
 <form className="entry" onSubmit={submit}>
 <label>仓库名<input autoFocus required maxLength={50} placeholder="例如 order-tools" value={name} disabled={busy} aria-invalid={bad} onChange={e=>{call(e.target.value.trim());warn('')}}/></label>
 {bad&&<p className="dangerText">请使用小写字母、数字和连字符。</p>}
 <label>说明（可选）<input maxLength={200} placeholder="这个项目做什么" value={description} disabled={busy} onChange={e=>tell(e.target.value)}/></label>
 <div className="peopleTitle">开发人员</div>
 <People value={Object.fromEntries(Object.values(people).map(p=>[p.id,p.permission]))} busy={busy} leave={close} change={(p,permission)=>pick({...people,[p.id]:{...p,permission}})}/>
 {error&&<p role="alert" className="dangerText">{error}</p>}
 <footer><button type="button" disabled={busy} onClick={close}>取消</button><button className="primary" disabled={busy||!name||bad}>{busy?'创建中':'创建仓库'}</button></footer></form>}
 </GateFrame></D.Content></D.Portal></D.Root>
}
export function Members({repo,close}:{repo:{id:number;url:string}|null;close:()=>void}){
 const [people,set]=useState<Member[]|null>(null),[busy,wait]=useState(false),[error,warn]=useState('')
 useEffect(()=>{set(null);warn('');if(repo)api('repos/'+repo.id+'/members').then(set).catch(e=>warn(e.message))},[repo])
 async function change(who:Person,level:string){
  wait(true);warn('')
  try{
   const list:Member[]=await api('repos',{op:'member',id:repo!.id,person:who.id,permission:level||null})
   set(list)
   if(level&&level!=='admin'&&list.find(m=>m.id===who.id)?.permission==='admin')warn((who.name||who.account)+' 是系统管理员，始终拥有全部权限。')
  }catch(e){warn((e as Error).message)}finally{wait(false)}
 }
 return <D.Root open={!!repo} onOpenChange={o=>!o&&close()}><D.Portal><D.Overlay className="overlay"/><D.Content className="dialog catalog repoDialog" aria-describedby={undefined}>
 <GateFrame title="仓库成员"><p>{repo&&new URL(repo.url).pathname.slice(1)} · 修改后立即生效</p>
 {people?<People key={repo?.id} value={Object.fromEntries(people.map(m=>[m.id,m.permission]))} chosen={people} busy={busy} leave={close} change={change}/>:!error&&<p>正在读取…</p>}
 {error&&<p role="alert" className="dangerText">{error}</p>}
 <footer><button className="primary" onClick={close}>完成</button></footer></GateFrame></D.Content></D.Portal></D.Root>
}
