import React,{useState} from 'react'
import * as Pop from '@radix-ui/react-popover'
import * as D from '@radix-ui/react-dialog'
import {motion,useReducedMotion} from 'motion/react'
import {KeyRound,Check,X,Pause,Clock3,Infinity as Forever,Copy,ChevronDown} from 'lucide-react'
import {Connect} from './Access'
import {copyText} from './RepoDialogs'
import {canWrite} from './live'
import './AgentGate.css'

// Adapted from React Bits AgentGate. A null end marks a permanent license.
type Key={id:string,c:number,end:number|null,paused:boolean,plan:string}
type Props={
 current?:Key, clients:{name:string;deleted?:boolean}[], customer:number, name:string, live:boolean,
 secret:string, masked:string, notice:string, saving:boolean, save:(key:Key)=>void
}

const day=86400000
const plans=['体验版','专业版','旗舰版'].map(value=>({label:value,value}))
type ChoiceProps={label:string,name:string,initial:string,options:{label:string,value:string}[]}
function GateChoice({label,name,initial,options}:ChoiceProps){
 const [value,select]=useState(initial)
 const [search,filter]=useState('')
 const selected=options.find(o=>o.value===value)??options.find(o=>o.value===initial)
 const matches=options.filter(o=>o.label.toLowerCase().includes(search.trim().toLowerCase()))
 return <div className="ag-choice">
  {label}
  <input type="hidden" name={name} value={selected?.value}/>
  <Pop.Root onOpenChange={()=>filter('')}>
   <Pop.Trigger type="button" aria-label={label} title={selected?.label}>
    <span>{selected?.label}</span><ChevronDown size={16}/>
   </Pop.Trigger>
   <Pop.Portal>
    <Pop.Content className="ag-menu" align="end" sideOffset={5} collisionPadding={10} aria-label={label+'选项'}
     onKeyDown={e=>{
      if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return
      e.preventDefault()
      const rows=Array.from(e.currentTarget.querySelectorAll('button'))
      const index=rows.indexOf(e.target as HTMLButtonElement)
      const next=e.key==='ArrowDown'?index+1:index<=0?rows.length-1:index-1
      rows[next%rows.length]?.focus()
     }}>
     {options.length>6&&<input placeholder="搜索客户" aria-label="搜索客户" value={search} onChange={e=>filter(e.target.value)}/>}
     {matches.map(o=><Pop.Close key={o.value} type="button" aria-pressed={selected?.value===o.value} onClick={()=>select(o.value)}>
      {o.label}{selected?.value===o.value&&<Check size={16}/>}
     </Pop.Close>)}
     {!matches.length&&<div role="status">未找到客户</div>}
    </Pop.Content>
   </Pop.Portal>
  </Pop.Root>
 </div>
}

export function AgentGate({current,clients,customer,name,live,secret,masked,notice,saving,save}:Props){
 const [permanent,choose]=useState(false)
 const [confirming,confirm]=useState(false)
 const [copied,feedback]=useState('')
 const reduce=useReducedMotion()
 const spring=reduce?{duration:0}:{type:'spring' as const,duration:.32,bounce:.12}
 const expired=current && current.end!==null && current.end<=Date.now()
 const status=current?.paused?'已暂停':expired?'已到期':'正常'
 const value=live?secret||masked:current?.id
 const canCopy=!live||!!secret
 const title=!current?'新增授权':secret?'密钥已生成':'授权详情'
 return <div className="agent-gate">
  <div className="agent-gate__header">
   <div className="agent-gate__art" aria-hidden="true">
    <span className="gateIcon" style={{color:"#5261cb"}}><KeyRound size={25} strokeWidth={1.85}/></span>
    {current&&<motion.span key={status} className="agent-gate__seal" style={{background:status==='正常'?'#149766':'#dc574d'}} initial={{scale:0}} animate={{scale:1}} transition={spring}>
     {current.paused?<Pause size={12} fill="currentColor"/>:expired?<X size={14}/>:<Check size={12} strokeWidth={3}/>}
    </motion.span>}
   </div>
   <div className="agent-gate__copy" role="status">
    <D.Title className="agent-gate__title">{title}</D.Title>
    <div className="agent-gate__description">{current?name+' · '+current.plan:customer<0?'请先新增或恢复企业客户。':'选择企业客户、套餐和授权期限'}</div>
   </div>
   <D.Close aria-label="关闭" className="agent-gate__tap agent-gate__undo" disabled={saving}><X size={17}/></D.Close>
  </div>
  {!current&&customer>=0&&<form onSubmit={e=>{
   e.preventDefault()
   const data=new FormData(e.currentTarget)
   save({id:live?'':'demo_'+crypto.randomUUID(),c:Number(data.get('c')),plan:String(data.get('plan')),paused:false,end:permanent?null:Date.now()+Number(data.get('days'))*day})
  }}>
   <div className="ag-fields">
    <GateChoice label="企业客户" name="c" initial={String(customer)} options={clients.flatMap((c,i)=>c.deleted?[]:[{label:c.name,value:String(i)}])}/>
    <GateChoice label="套餐" name="plan" initial={plans[0].value} options={plans}/>
   </div>
   <div role="radiogroup" aria-label="授权期限" className="agent-gate__switch">
    <motion.div className="agent-gate__selection" initial={false} animate={{x:permanent?'100%':'0%'}} transition={spring}/>
    {[false,true].map(option=><label key={String(option)} className="agent-gate__tap agent-gate__option" data-active={option===permanent}>
     <input type="radio" name="term" value={option?'permanent':'days'} checked={option===permanent} onChange={()=>choose(option)}/>
     {option?<Forever size={17}/>:<Clock3 size={15}/>}{option?'永久有效':'按天授权'}
    </label>)}
   </div>
   <div className="ag-fields ag-days">
    <label hidden={permanent}>有效天数<input type="number" id="licenseDays" name="days" min="1" max="3650" defaultValue="30" required disabled={permanent}/><span>天</span></label>
    {permanent&&<motion.div initial={{opacity:0}} animate={{opacity:1}} transition={spring}>授权不会自动到期，可随时暂停。</motion.div>}
   </div>
   {notice&&<div role="alert">{notice}</div>}
   <div className="agent-gate__actions">
    <D.Close type="button" className="agent-gate__tap agent-gate__deny" disabled={saving}>取消</D.Close>
    <button className="agent-gate__tap agent-gate__allow" disabled={saving}>{saving?'生成中…':live?'生成密钥':'生成演示密钥'}</button>
   </div>
  </form>}
  {current&&<motion.div initial={{opacity:0,y:reduce?0:4}} animate={{opacity:1,y:0}} transition={spring}>
   <div className="ag-info">
    <div>授权密钥<span>{status}</span></div>
    <button type="button" aria-label={canCopy?"复制授权密钥":"授权密钥"} disabled={!canCopy} onClick={async()=>{
     feedback(await copyText(value!)?'已复制':'请手动复制')
    }}><code>{value}</code>{canCopy&&(copied==='已复制'?<Check size={16}/>:<Copy size={16}/>)}</button>
    <small role="status">{canCopy&&copied&&copied+' · '}{live?(secret?'密钥仅显示一次，请复制保存后到产品详情关联授权。':'完整密钥仅在创建时显示。'):'仅保存于本机浏览器，不影响真实服务。'}</small>
    <div>有效期<span>{current.end===null?'永久有效':new Date(current.end).toLocaleString()}</span></div>
   </div>
   {live&&<details className="keyConnect"><summary>在线接入配置（MCP，可选）</summary><Connect secret={secret}/></details>}
   {notice&&<div role="status" className="ag-notice">{notice}</div>}
   {!canWrite()?<div className="agent-gate__actions"><D.Close className="agent-gate__tap agent-gate__allow">完成</D.Close></div>:confirming?<div className="ag-confirm">
    <div role="alert">{secret&&"请确认已复制密钥。"}确定设为永久有效？{current.paused?"该授权仍会保持暂停。":expired?"该授权将重新生效。":"该授权将不再自动到期。"}</div>
    <div className="agent-gate__actions"><button className="agent-gate__tap agent-gate__deny" disabled={saving} onClick={()=>confirm(false)}>取消</button><button className="agent-gate__tap agent-gate__allow" disabled={saving} onClick={()=>{confirm(false);save({...current,end:null})}}>确认设为永久</button></div>
   </div>:<>
   {current.end!==null&&<button className="agent-gate__tap ag-convert" disabled={saving} onClick={()=>confirm(true)}><Forever size={16}/>设为永久</button>}
   <div className="agent-gate__actions">
    <button className="agent-gate__tap agent-gate__deny" disabled={saving} onClick={()=>save({...current,paused:!current.paused})}>{current.paused?'恢复授权':'暂停授权'}</button>
    {current.end===null?<D.Close className="agent-gate__tap agent-gate__allow" disabled={saving}>完成</D.Close>:
     <button className="agent-gate__tap agent-gate__allow" disabled={saving} onClick={()=>save({...current,end:Math.max(Date.now(),current.end!)+30*day})}>续期 30 天</button>}
   </div></>}
  </motion.div>}
 </div>
}
