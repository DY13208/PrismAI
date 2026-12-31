import {api,cloud,gitOpen,gitShown,gitLocal} from './live'
import React,{useEffect,useMemo,useState} from 'react'
import {motion,AnimatePresence} from 'motion/react'
import {GateFrame} from './GateFrame'
import {ActionStatus,usePending} from './Busy'
import './busy-action.css'
import * as D from '@radix-ui/react-dialog'
import {Check,ChevronDown,Copy,Plus,Search,UserPlus} from 'lucide-react'
import * as Pop from '@radix-ui/react-popover'
export type Customer={id:number;name:string}
type Person={id:string;account:string;name:string}
type Member=Person&{permission:string}
const levels=[['','未加入'],['read','只读'],['write','可推送'],['admin','管理']]
const levelName=(value:string)=>levels.find(([v])=>v===value)?.[1]||'未加入'
function repoPrompt(url:string,description:string){
 const clone='git clone '+gitShown(url)+'.git'
 return ['请打开这个棱镜开发仓库，并按仓库里的规范开发。','','克隆命令：',clone,'','克隆时使用登录棱镜平台的账号和密码。用户名和邮箱都可以。','','打开仓库后先完整阅读 AGENTS.md，以及 .codebuddy/skills/prism-dev/SKILL.md。','技能放 skills/<英文名>/，专家放 experts/<英文名>/，MCP 放 mcp/<英文名>/。','安装包、可执行文件、配置模板和内嵌压缩包均可原样提交；不要仅因文件类型删除或改成源码版。','改过的产品必须升高版本号。','完成后在仓库根目录运行 node .codebuddy/skills/prism-dev/scripts/check.mjs，有「✗」就修正；「!」是风险提示，不阻止提交。','不要写入密码、令牌和授权 key。提交和推送前先征得我同意。',...description?['仓库说明：'+description]:[],'','先完成克隆，确认目录和规范已经就绪，再问我这次要做什么。'].join('\n')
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
const labelOf=(p:Person)=>p.name||p.account
/** Selected people stay visible as avatars. Everyone else is found from the add button, so a long list cannot hide them. */
function People({value,chosen=[],known={},change,busy,leave}:{value:Record<string,string>;chosen?:Person[];known?:Record<string,Person>;change:(p:Person,level:string)=>void;busy:boolean;leave:()=>void}){
 const [all,set]=useState<Person[]|null>(null),[q,find]=useState(''),[error,warn]=useState(''),[open,show]=useState(false)
 useEffect(()=>{const t=setTimeout(()=>api('developers?q='+encodeURIComponent(q)).then((r:Person[])=>{set(r.map(p=>({...p,id:String(p.id)})));warn('')}).catch(e=>warn(e.message)),q?250:0);return()=>clearTimeout(t)},[q])
 const book=useMemo(()=>{
  const next:Record<string,Person>={...known}
  for(const p of chosen)next[String(p.id)]={...p,id:String(p.id)}
  for(const p of all||[])next[String(p.id)]=p
  return next
 },[all,chosen,known])
 const selected=Object.keys(value).filter(id=>value[id]).map(id=>book[id]||{id,account:id,name:''})
 const query=q.trim().toLowerCase()
 const choices=(all||[]).filter(p=>!query||labelOf(p).toLowerCase().includes(query)||p.account.toLowerCase().includes(query))
  .sort((a,b)=>Number(!!value[b.id])-Number(!!value[a.id]))
 return <div className="peoplePick">
 <div className="peopleAvatars">
  <AnimatePresence initial={false}>
  {selected.map(p=><motion.div layout key={p.id} className="peopleAvatar" initial={{opacity:0,scale:.92}} animate={{opacity:1,scale:1}} exit={{opacity:0,scale:.92}} transition={{duration:.16}}>
   <i aria-hidden="true">{labelOf(p).slice(0,1).toUpperCase()}</i>
   <span title={labelOf(p)}>{labelOf(p)}</span>
   <Level name={labelOf(p)} value={value[p.id]} busy={busy} change={level=>change(p,level)}/>
  </motion.div>)}
  </AnimatePresence>
  <div className="peopleAddWrap">
   <Pop.Root open={open} onOpenChange={next=>{show(next);if(!next)find('')}}>
    <Pop.Trigger type="button" className={open?'peoplePlus on':'peoplePlus'} aria-label="添加开发人员" disabled={busy}><i aria-hidden="true"><Plus size={20}/></i><span>添加</span></Pop.Trigger>
    <Pop.Portal><Pop.Content className="peopleDrop" role="listbox" aria-label="可选开发人员" align="start" sideOffset={8} collisionPadding={12}>
     <label className="peopleFind"><Search size={14}/><input aria-label="搜索开发人员" placeholder="搜索账号或姓名" value={q} autoFocus onChange={e=>find(e.target.value)}/></label>
     <div className="peopleDropList">
      {choices.map(p=>{const on=!!value[p.id];return <button type="button" role="option" aria-selected={on} key={p.id} disabled={busy} onClick={()=>change(p,on?'':'write')}>
       <i aria-hidden="true">{labelOf(p).slice(0,1).toUpperCase()}</i>
       <span><b>{labelOf(p)}</b>{p.name&&<small>{p.account}</small>}</span>
       <em className={on?'on':''}>{on&&<Check size={12} strokeWidth={3}/>}</em>
      </button>})}
      {all&&!choices.length&&<p>{query?'没有找到匹配的账号。':'平台里还没有其他人员。'}</p>}
     </div>
     <button type="button" className="peopleAdd" onClick={()=>{leave();window.dispatchEvent(new Event('prism:accounts'))}}><UserPlus size={14}/>去账号管理添加人员</button>
    </Pop.Content></Pop.Portal>
   </Pop.Root>
  </div>
 </div>
 {error&&<p role="alert" className="dangerText">{error}</p>}
 </div>
}
export function RepoCustomer({customers,value,change,disabled,compact}:{customers:Customer[];value:number|null;change:(id:number|null)=>void;disabled?:boolean;compact?:boolean}){
 const [open,set]=useState(false),[q,find]=useState('')
 const current=customers.find(c=>c.id===value)
 const rows=customers.filter(c=>c.name.toLowerCase().includes(q.trim().toLowerCase()))
 return <div className={compact?'repoCustomer compact':'repoCustomer'}>{!compact&&'所属客户'}
 <Pop.Root open={open} onOpenChange={next=>{set(next);find('')}}>
  <Pop.Trigger type="button" aria-label={compact?'更改所属客户':'所属客户'} disabled={disabled}>{current?.name||(compact?'指定客户':'选择客户（可选）')}<ChevronDown size={16}/></Pop.Trigger>
  <Pop.Portal><Pop.Content className="customerOptions" aria-label="可选客户" align="start" sideOffset={5} collisionPadding={12}>
   <input aria-label="搜索客户" placeholder="搜索客户" value={q} onChange={e=>find(e.target.value)}/>
   <div className="customerChoices">
    <button type="button" disabled={disabled} onClick={()=>{change(null);set(false)}}><span>不指定客户</span></button>
    {rows.map(c=><button type="button" key={c.id} title={c.name} disabled={disabled} onClick={()=>{change(c.id);set(false)}}><span>{c.name}</span>{c.id===value&&<Check size={14}/>}</button>)}
    {!customers.length&&<p>请先新增企业客户</p>}
    {!!customers.length&&!rows.length&&<p>没有匹配的客户</p>}
   </div>
  </Pop.Content></Pop.Portal>
 </Pop.Root>
 {!compact&&<small>一个仓库对应一家客户。之后新同步的产品会记到这家客户，已经在平台里的产品不会改。</small>}</div>
}
export function CreateRepo({open,close,created,customers}:{open:boolean;close:()=>void;created:(list:any[])=>void;customers:Customer[]}){
 const [name,call]=useState(''),[description,tell]=useState(''),[people,pick]=useState<Record<string,Person&{permission:string}>>({}),[customer,assign]=useState<number|null>(null)
 const [busy,wait]=useState(false),[error,warn]=useState(''),[made,done]=useState<{url:string;failed:string[];registrationError?:string}|null>(null)
 const pending=usePending(busy?240:0)
 useEffect(()=>{if(open){call('');tell('');assign(null);warn('');done(null);const me=cloud.me;pick(me?{[me.id]:{id:me.id,name:me.name,account:me.account,permission:'admin'}}:{})}},[open])
 const bad=!!name&&!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)
 async function submit(e:React.FormEvent){
  e.preventDefault();wait(true);warn('')
  try{
   const {list,...out}=await api('repos',{op:'create',name,description:description.trim(),customer,members:Object.values(people).filter(p=>p.permission).map(({id,name,account,permission})=>({id,name:name||account,permission}))})
   done(out);created(list)
  }catch(e){warn((e as Error).message)}finally{wait(false)}
 }
 const clone=made?'git clone '+gitShown(made.url)+'.git':''
 const prompt=made?repoPrompt(made.url,description.trim()):''
 return <D.Root open={open} onOpenChange={o=>!o&&!busy&&close()}><D.Portal><D.Overlay className="overlay"/><D.Content className="dialog catalog repoDialog" aria-describedby={undefined}>
 <GateFrame title={made?'仓库已创建':'新建仓库'} disabled={busy}>
 {made?<><p>已按模板放好目录、开发规则和检查脚本。{made.registrationError?'仓库已创建，但尚未登记自动同步。':'已开启自动同步。'}把克隆命令或开发提示词发给开发人员，提示词可以直接交给 AI 工具。</p>
 {made.registrationError&&<p role="alert" className="repoFailed">{made.registrationError}。可在 Gitea 已有仓库列表中添加同步，不需要重新创建仓库。</p>}
 <div className="cloneLine"><code>{clone}</code><CopyText text={clone} label="复制克隆命令"/></div>
 <div className="repoPrompt"><div><b>开发提示词</b><CopyText text={prompt} label="复制开发提示词">复制提示词</CopyText></div><pre>{prompt}</pre></div>
 {!!made.failed.length&&<div role="alert" className="repoFailed">以下人员没有添加成功，可在仓库的「成员」中重试：{made.failed.map(f=><div key={f}>{f}</div>)}</div>}
 <p>克隆时使用各自登录棱镜平台的账号和密码。{gitLocal()&&'这个地址目前只能在本机使用。'}</p>
 <footer><a className="shareOpen" href={gitOpen(made.url)} target="_blank" rel="noopener noreferrer">在 Gitea 打开</a><button className="primary" onClick={close}>完成</button></footer></>:
 <form className="entry" onSubmit={submit} aria-busy={busy}>
 {pending&&<ActionStatus phase={{working:'正在创建仓库',done:'仓库已创建',error:'创建失败'}} detail="正在按模板生成仓库并登记自动同步" status={error?'error':'working'}/>}
 <label>仓库名<input autoFocus required maxLength={50} placeholder="例如 order-tools" value={name} disabled={busy} aria-invalid={bad} onChange={e=>{call(e.target.value.trim());warn('')}}/></label>
 {bad&&<p className="dangerText">请使用小写字母、数字和连字符。</p>}
 <label>说明（可选）<input maxLength={200} placeholder="这个项目做什么" value={description} disabled={busy} onChange={e=>tell(e.target.value)}/></label>
 <RepoCustomer customers={customers} value={customer} change={assign} disabled={busy}/>
 <div className="peopleTitle">开发人员</div>
 <People value={Object.fromEntries(Object.values(people).map(p=>[p.id,p.permission]))} known={people} busy={busy} leave={close} change={(p,permission)=>pick(permission?{...people,[p.id]:{...p,permission}}:(Object.fromEntries(Object.entries(people).filter(([id])=>id!==p.id)) as typeof people))}/>
 {error&&<p role="alert" className="dangerText">{error}</p>}
 <footer><button type="button" disabled={busy} onClick={close}>取消</button><button type="submit" className="primary" disabled={busy||!name||bad} aria-busy={busy}>{busy?<span className="busyDots">创建中</span>:'创建仓库'}</button></footer></form>}
 </GateFrame></D.Content></D.Portal></D.Root>
}
export function Members({repo,close}:{repo:{id:number;url:string}|null;close:()=>void}){
 const [people,set]=useState<Member[]|null>(null),[busy,wait]=useState(false),[error,warn]=useState('')
 useEffect(()=>{set(null);warn('');if(repo)api('repos/'+repo.id+'/members').then((rows:Member[])=>set(rows.map(p=>({...p,id:String(p.id)})))).catch(e=>warn(e.message))},[repo])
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
