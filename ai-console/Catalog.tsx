import {packageHash} from './package-hash'
import {inspect} from './inspect.mjs'
import {UploadCard} from './UploadCard'
import {Sources,bind,type Snapshot,type Repo} from './Source'
import {PackageInput,storePackage,type Pack,type Info} from './Packages'
import React,{useState} from 'react'
import {motion} from 'motion/react'
import {Share2,Rocket,Undo2,PowerOff,X} from 'lucide-react'
import * as Pop from '@radix-ui/react-popover'
import {Check,ChevronDown,Ellipsis, Pencil, Trash2, Activity, KeyRound, ChevronRight, AlertTriangle, ArchiveRestore, CircleCheck} from 'lucide-react'
import {live,canWrite} from './live'
import {ActionStatus,usePending} from './Busy'
import './catalog.css'
import './busy-action.css'

export type Entry={
 mirror?:{url:string;commit:string;path:string};systemUrl?:string;installer?:{hash:string;file:string;size:number};customerIds?:number[];repo?:Repo;history?:Snapshot[];saved?:number;pack?:Pack;link?:string;id:number;type:number;name:string;version:string;status:string;owner:string;contact:string
 email:string;description:string;runtime:string;identifier:string;deleted:boolean
}
export const labels=['','AI 专家','技能','MCP 服务','企业客户','系统']
const label=['','专家名称','技能名称','服务名称','企业名称','系统名称']
const runtime=['','运行平台','脚本环境','传输协议','','交付方式']
const choices=[[],['WorkBuddy','Claude Code','Codex','其他'],['Python','Node.js','Python + Node.js','其他'],['stdio','Streamable HTTP','SSE'],[],['访问网址','下载安装包']]
export function empty(type:number,id:number):Entry{
 return {type,id,name:'',owner:'',contact:'',email:'',version:'1.0.0',status:'草稿',description:'',identifier:'',runtime:choices[type]?.[0]||'',deleted:false}
}
export type Mode='新增'|'编辑'|'详情'|'删除'|'恢复'
export type StatusAction='发布'|'撤回发布'|'停用'|'恢复为草稿'
export function Actions({open,customer,history,status,change,share}:{share?:()=>void,open:(m:Mode)=>void,customer:boolean,history:()=>void,status:string,change:(action:StatusAction)=>void}){
 if(!canWrite())return <div className="entryActions"><button className="blue" onClick={()=>open('详情')}>详情</button></div>
 return <div className="entryActions"><button className="blue" onClick={()=>open('详情')}>详情</button>
 <Pop.Root><Pop.Trigger aria-label="更多行操作"><Ellipsis size={17}/></Pop.Trigger>
 <Pop.Portal><Pop.Content className="tableMenu" align="end" sideOffset={4} collisionPadding={10}>
 <Pop.Close onClick={()=>open('编辑')}><Pencil size={15}/>编辑</Pop.Close>
 {share&&<Pop.Close onClick={share}><Share2 size={15}/>分享</Pop.Close>}
 {!customer&&(status==='已停用'?<Pop.Close onClick={()=>change('恢复为草稿')}><Undo2 size={15}/>恢复为草稿</Pop.Close>:<>
 {status!=='已发布'&&<Pop.Close onClick={()=>change('发布')}><Rocket size={15}/>{status==='待发布'?'发布新版本':'发布'}</Pop.Close>}
 {(status==='已发布'||status==='待发布')&&<Pop.Close onClick={()=>change('撤回发布')}><Undo2 size={15}/>撤回发布</Pop.Close>}
 <Pop.Close onClick={()=>change('停用')}><PowerOff size={15}/>停用</Pop.Close>
 </>)}
 <Pop.Close onClick={history}>{customer?<KeyRound size={15}/>:<Activity size={15}/>}{customer?'查看授权':'调用记录'}</Pop.Close>
 <Pop.Close className="clear dangerText" onClick={()=>open('删除')}><Trash2 size={15}/>删除</Pop.Close>
 </Pop.Content></Pop.Portal></Pop.Root></div>
}
type Props={switchType:(type:number)=>void,people:Entry[],entry:Entry,mode:Mode,all:Entry[],change:(m:Mode)=>void,commit:(r:Entry)=>void,cancel:()=>void,keys:number,days:number,stats:number[],links:{name:string,count:number,visit:()=>void}[],history:()=>void,licenses:()=>void}
export function EntryPanel({switchType,people,entry,mode,all,change,commit,cancel,keys,days,stats,links,history,licenses}:Props){
 const [r,set]=useState(entry)
 const [invalid,block]=useState(false)
 const [file,upload]=useState<File|null>(null),[busy,wait]=useState(false)
 // Which save step is running: the instant button label plus the delayed React Bits status row.
 const [saving,setSaving]=useState<''|'file'|'commit'>('')
 const pending=usePending(busy?240:0)
 const condBusy=saving==='commit'
 const [error,warn]=useState('')
 const t=r.type,customer=t===4
 // A new product shows its source first; the rest appears once something has been read from it.
 const [found,see]=useState<Info|null>(null),[manual,open]=useState(false)
 const [installer,chooseInstaller]=useState<File>()
 const fresh=mode==='新增'&&!customer
 const ready=!fresh||!!found||(!live&&!!r.repo)
 const card=t!==5&&fresh&&!!found&&!manual
 const refuse=(text:string)=>{warn(text);open(true)}
 const idLabel=customer?'客户编号':'产品标识'
 const fields:[keyof Entry,string][] =customer?[['contact','联系人'],['email','联系邮箱'],['owner','客户负责人']]:[['identifier',idLabel],['version','版本号'],['runtime',runtime[t]],['owner','产品负责人']]
 async function submit(e:React.FormEvent){
  e.preventDefault()
  if(!ready)return
  const next={...r,name:r.name.trim(),identifier:r.identifier.trim(),version:r.version.trim().replace(/^v/i,''),deleted:false}
  const others=all.filter(a=>a.id!==r.id)
  if(!next.name)return refuse('请输入'+label[t])
  if(customer&&others.some(a=>a.name.toLowerCase()===next.name.toLowerCase()))return refuse('名称已被使用，请检查列表或已删除记录。')
  if(!customer){
    if(!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(next.identifier))return refuse('产品标识请使用英文、数字、点、下划线或短横线，以英文或数字开头。')
    if(others.some(a=>a.identifier.toLowerCase()===next.identifier.toLowerCase()))return refuse('产品标识已存在，请更换。')
    if(!/^\d+(\.\d+){1,3}([-+][\w.-]+)?$/.test(next.version))return refuse('请填写有效版本号，例如 1.0.0。')
  }
  if(busy||invalid)return
  if(t===5){
   if(next.runtime==='访问网址'){
    try{
     const url=new URL(next.systemUrl?.trim()||'')
     if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error()
     next.systemUrl=url.href
    }catch{return refuse('请输入完整的系统网址，请勿包含账号或密码。')}
    delete next.installer
   }else{
    delete next.systemUrl
    if(next.repo&& !installer&&!next.installer)return refuse('请单独上传客户安装包，内部仓库仅供研发管理。')
    if(!next.repo)delete next.installer
   }
   if((entry.pack||entry.repo)&&entry.version===next.version&&(next.systemUrl!==entry.systemUrl||next.runtime!==entry.runtime||installer))return refuse('交付内容变更后，请更新版本号。')
  }
  if(!customer){const issue=bind(entry,next);if(issue)return refuse(issue)}
  if(next.pack){
   if(next.pack.version&&next.pack.version!==next.version)return refuse('版本号应与包内声明一致：'+next.pack.version)
   if(entry.pack&&entry.pack.hash!==next.pack.hash&&entry.version===next.version)return refuse('更换文件时请更新版本号。')
   if(entry.pack&&entry.pack.hash===next.pack.hash&&entry.version!==next.version)return refuse('新版本需要上传对应的 ZIP。')
   if(next.link&&!/^https:\/\//i.test(next.link))return refuse('托管地址须使用 HTTPS。')
   if(file){wait(true);setSaving('file');try{await storePackage(next.pack.hash,file)}catch(e){return refuse((e as Error).message)}finally{wait(false);setSaving('')}}
  }
  if(t===5&&next.repo&&next.runtime==='下载安装包'&&installer){
   wait(true);setSaving('file')
   try{
    await inspect(installer,5)
    const hash=await packageHash(installer)
    await storePackage(hash,installer)
    next.installer={hash,file:installer.name,size:installer.size}
   }catch(e){return refuse((e as Error).message)}finally{wait(false);setSaving('')}
  }
  wait(true);setSaving('commit');try{await commit(next)}finally{wait(false);setSaving('')}
 }
 async function runDelete(){
  if(condBusy)return
  setSaving('commit')
  try{await commit({...entry,deleted:mode==='删除'})}finally{setSaving('')}
 }
 if(mode==='删除'||mode==='恢复')return <div className="entry">
 <div className="confirmName">{mode==='删除'?<AlertTriangle size={19}/>:<ArchiveRestore size={19}/>}{r.name}</div>
 <p>{mode==='删除'?'将从当前列表和全局搜索中移除，历史调用记录保留。可在本页的「已删除」中恢复。':'恢复后可在列表中查看和编辑，历史数据仍关联原记录。'}</p>
 {customer&&keys>0&&<p>关联的 {keys} 份授权将保留原状态，仍可在授权管理中操作。</p>}
 <footer><button type="button" disabled={condBusy} onClick={cancel}>取消</button><button type="button" className={mode==='删除'?'primary destructive':'primary'} disabled={condBusy} aria-busy={condBusy} onClick={()=>runDelete()}>{condBusy?<span className="busyDots">{'正在'+mode}</span>:'确认'+mode}</button></footer></div>
 if(mode==='详情')return <div className="entry">
 <div className="entryName">{r.name}<span>{r.deleted?'已删除':customer?'C'+String(r.id+1).padStart(4,'0'):r.status}</span></div>
 {!customer&&<Sources r={r} edit={()=>change('编辑')}/>}
 <dl>{fields.map(([key,text])=><div key={key}><dt>{text}</dt><dd>{String(r[key]||'—')}</dd></div>)}</dl>
 {r.description&&<p className="memo">{r.description}</p>}
 <h4>近 {days} 天使用情况</h4>
 <div className="quick">{['调用次数',customer?'业务任务':'活跃客户',customer?'授权数量':'成功率'].map((n,i)=><div key={n}>{n}<strong>{i===0?stats[0]:i===1?stats[customer?1:2]:customer?keys:stats[0]?stats[3].toFixed(1)+'%':'—'}</strong></div>)}</div>
 <div className="related">{links.map(l=><button className="row" key={l.name} onClick={l.visit}>{l.name}<span>{l.count} 次 <ChevronRight size={14}/></span></button>)}</div>
 <footer>{canWrite()&&(r.deleted?<button onClick={()=>change('恢复')}>恢复</button>:<button onClick={()=>change('编辑')}><Pencil size={14}/>编辑</button>)}{customer&&<button onClick={licenses}>查看授权</button>}<button className="primary" onClick={history}>全部记录</button></footer></div>
 const field=(key:keyof Entry,name:string,placeholder='',required=false)=><label key={key}>{name}{required&&<b> *</b>}<input type={key==='email'?'email':'text'} maxLength={80} readOnly={key==='identifier'&&!!(entry.pack||entry.repo)} required={required} placeholder={placeholder} value={String(r[key])} onChange={e=>{set({...r,[key]:e.target.value});warn('')}}/></label>
 const select=(key:'status'|'runtime',name:string,list:string[])=><div className="entrySelect">{name}
 <Pop.Root><Pop.Trigger type="button" aria-label={name}>{r[key]}<ChevronDown size={15}/></Pop.Trigger>
 <Pop.Portal><Pop.Content className="tableMenu entryMenu" align="start" sideOffset={4} collisionPadding={10}>
 {list.map(v=><Pop.Close type="button" key={v} onClick={()=>set({...r,[key]:v})}><Check size={14} style={{opacity:v===r[key]?1:0}}/>{v}</Pop.Close>)}
 </Pop.Content></Pop.Portal></Pop.Root></div>
 return <form className="entry" onSubmit={submit} aria-busy={busy}>
 {!customer&&<CustomerPicker people={people} selected={r.customerIds||[]} disabled={busy} update={customerIds=>set({...r,customerIds})}/>}
 {t===5&&<div className="devHint">绑定内部 Git 仓库，或上传 ZIP 归档到私有仓库。读取后选择交付方式。</div>}
 {!customer&&<PackageInput switchType={switchType} products={all} r={r} set={set} busy={busy} report={!fresh} found={i=>{see(i);if(!i)open(false)}} update={(f,b,bad)=>{upload(f);wait(b);block(!!bad);warn('')}}/>}
 {!card&&!!found?.notes?.length&&<ul className="foundNotes" aria-label="提醒">{found.notes.map(n=><li key={n}>{n}</li>)}</ul>}
 {card&&<section className="found" aria-label="识别结果">
 <header><CircleCheck size={16}/><span>基础检查通过 · {found.files} 个文件</span><button type="button" disabled={busy} onClick={()=>open(true)}><Pencil size={13}/>修改</button></header>
 <h3>{r.name}</h3>
 <p className={r.description?'':'unread'}>{r.description||'没有读到功能说明，可点「修改」补充。'}</p>
 <dl>{([['产品标识',r.identifier||'需要填写',!r.identifier],['版本号',r.version,!found.version],[runtime[t],r.runtime,!found.runtime]] as [string,string,boolean][]).map(([k,v,guess])=><div key={k}><dt>{k}</dt><dd>{v}{guess&&!!r.identifier&&<em>默认</em>}</dd></div>)}</dl>
 {!!found.notes?.length&&<ul className="foundNotes" aria-label="提醒">{found.notes.map(n=><li key={n}>{n}</li>)}</ul>}
 <footer>读取自 {found.from.join('、')}{r.repo?.commit&&' · 提交 '+r.repo.commit.slice(0,8)}</footer>
 </section>}
 {ready&&!card&&<fieldset disabled={busy}>
 {field('name',label[t],customer?'输入企业全称':'输入'+label[t],true)}
 {customer?<><div className="pair">{field('contact','联系人')}{field('owner','客户负责人')}</div>{field('email','联系邮箱','name@example.com')}</>:<>

 {field('identifier',entry.pack||entry.repo?'产品标识（已锁定）':idLabel,['','expert.sales','skill.pricing','mcp.orders','','system.orders'][t],true)}
 <div className="pair">{field('version','版本号','1.0.0',true)}{select('runtime',runtime[t],choices[t])}</div>
 {t===5&&(r.runtime==='访问网址'?<label>系统网址<b> *</b><input type="url" required placeholder="https://app.example.com" value={r.systemUrl||''} onChange={e=>set({...r,systemUrl:e.target.value})}/></label>:r.repo?<><div className="devHint">客户安装包 · {installer?.name||r.installer?.file||'单独上传 ZIP，仓库源码不会交付'}</div><UploadCard product={5} zip busy={busy} error="" load={chooseInstaller} clear={()=>chooseInstaller(undefined)}/></>:<div className="devHint">客户将下载上方上传的完整 ZIP，请确认其中只包含可交付的文件。</div>)}
 <div className="pair">{field('owner','产品负责人')}{select('status','发布状态',['草稿','已发布','已停用'])}</div></>}
 <label>{customer?'客户备注':'功能说明'}<textarea maxLength={t===2?1024:500} placeholder={customer?'可填写业务需求或跟进信息':'简述用途和适用场景'} value={r.description} onChange={e=>set({...r,description:e.target.value})}/></label>
 </fieldset>}
 {pending&&saving&&<ActionStatus phase={{working:saving==='file'?'正在上传文件':'正在保存修改',done:'保存完成',error:'保存失败'}} detail={saving==='file'?file?.name||installer?.name||'正在上传附件到存储':'正在提交到服务端'}/>}
 {error&&<p role="alert" className="dangerText">{error}</p>}
 <footer><button type="button" onClick={cancel} disabled={busy}>取消</button><button className="primary" disabled={busy||invalid||!ready} aria-busy={busy} type="submit">{saving==='file'?<span className="busyDots">正在上传</span>:saving==='commit'?<span className="busyDots">{mode==='新增'?'正在新增':'正在保存'}</span>:mode==='新增'?'确认新增':'保存修改'}</button></footer>
 </form>
}
export function CustomerPicker({people,selected,disabled,update}:{people:Entry[],selected:number[],disabled:boolean,update:(ids:number[])=>void}){
 const [query,search]=useState('')
 const [open,setOpen]=useState(false)
 const tags=React.useRef<HTMLDivElement>(null)
 const options=people.filter(p=>!p.deleted&&!selected.includes(p.id)&&p.name.toLowerCase().includes(query.trim().toLowerCase()))
 function add(id:number){
  update([...selected,id])
  search('')
  requestAnimationFrame(()=>{if(tags.current)tags.current.scrollTop=tags.current.scrollHeight})
 }
 return <div className="entrySelect customerPicker">所属客户
 <Pop.Root open={open} onOpenChange={next=>{setOpen(next);search('')}}>
  <Pop.Anchor className="customerField">
   <Pop.Trigger type="button" aria-label="所属客户" disabled={disabled}>
    {!selected.length&&'选择客户（可多选）'}<ChevronDown size={16}/>
   </Pop.Trigger>
   {!!selected.length&&<div className="customerTags" ref={tags} onClick={()=>{if(!disabled)setOpen(true)}}>
    {selected.map(id=>{
     const name=people[id]?.name||'未知客户'
     return <motion.div layout="position" key={id} className="customerTag" initial={{opacity:0,scale:.94}} animate={{opacity:1,scale:1}} transition={{duration:.14}}>
      <span title={name}>{name}</span>
      <button type="button" disabled={disabled} aria-label={'移除'+name} title={'移除'+name} onClick={e=>{e.stopPropagation();update(selected.filter(n=>n!==id))}}><X size={13}/></button>
     </motion.div>
    })}
   </div>}
  </Pop.Anchor>
  <Pop.Portal><Pop.Content className="customerOptions" aria-label="可选客户" align="start" sideOffset={5} collisionPadding={12}
   onInteractOutside={e=>{if(tags.current?.contains(e.detail.originalEvent.target as Node))e.preventDefault()}}>
   <input aria-label="搜索客户" placeholder="搜索客户" value={query} onChange={e=>search(e.target.value)}/>
   <div className="customerChoices">
    {options.map(p=><button type="button" key={p.id} title={p.name} disabled={disabled} onClick={()=>add(p.id)}><span>{p.name}</span></button>)}
    {!options.length&&<p>{!people.some(p=>!p.deleted)?'请先新增企业客户':query.trim()?'没有匹配的未选客户':'已选择全部客户'}</p>}
   </div>
   <Pop.Close type="button">完成 · 已选 {selected.length} 家</Pop.Close>
  </Pop.Content></Pop.Portal>
 </Pop.Root>
 <small>仅用于归类，使用权限由授权密钥控制。</small></div>
}
