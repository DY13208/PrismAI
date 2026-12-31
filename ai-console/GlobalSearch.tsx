import React,{useState,useMemo,useRef,useEffect} from 'react'
import * as D from '@radix-ui/react-dialog'
import {ArrowUpRight,ChevronDown,ChevronUp,CornerDownLeft,Search,SearchX,X,type LucideIcon} from 'lucide-react'
import {storageKey} from './scope'
import {canViewPage} from './live'
import type {Entry} from './Catalog'
import './global-search.css'

type License={id:string,c:number,plan:string,paused:boolean,end:number|null}
type Props={
 pages:string[],icons:LucideIcon[],page:number,tools:Entry[],people:Entry[],keys:License[],
 go:(page:number)=>void,product:(entry:Entry)=>void,customer:(id:number)=>void,license:(key:License)=>void,
 grants:Record<string,{grants?:string[]}>
}
type Result={id:string,name:string,info:string,icon:LucideIcon,open:()=>void,fields:string[],product?:boolean}

const historyKey=storageKey('global-recent')
function recent():string[]{
 try{
  const ids=JSON.parse(localStorage.getItem(historyKey)||'[]')
  return Array.isArray(ids)?ids.filter(id=>typeof id==='string').slice(0,6):[]
 }catch{return []}
}
export function remember(id:string){
 try{localStorage.setItem(historyKey,JSON.stringify([id,...recent().filter(x=>x!==id)].slice(0,6)))}catch{}
}
const norm=(s:string)=>s.normalize('NFKC').toLowerCase().trim()
function score(row:Result,terms:string[]){
 const fields=[row.name,...row.fields,row.info].map(norm)
 let total=0
 for(const term of terms){
  let best=0
  fields.forEach((f,i)=>{
   if(f.includes(term))best=Math.max(best,(f===term?80:f.startsWith(term)?40:20)+(i===0?18:0))
  })
  if(!best)return -1
  total+=best
 }
 return total
}

export function GlobalSearch({pages,icons,page,people,tools,keys,go,product,customer,license,grants}:Props){
 const [q,query]=useState(''),[only,filter]=useState(false),[active,select]=useState(0)
 const list=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null)
 const terms=norm(q).split(/\s+/).filter(Boolean)
 const searching=!!terms.length||only
 const {rows,jumps,history}=useMemo(()=>{
  const nav:Result[]=pages.map((name,i)=>({id:'page:'+i,name,icon:icons[i],info:'页面导航',fields:[],open:()=>go(i)}))
  const customers:Result[]=people.filter(c=>!c.deleted).map(c=>({
   id:'customer:'+c.id,name:c.name,info:'企业客户 · C'+String(c.id+1).padStart(4,'0'),icon:icons[4],
   fields:[c.contact,c.email,c.owner].filter(Boolean),open:()=>customer(c.id)
  }))
  const valid=keys.filter(k=>people[k.c]&&!people[k.c].deleted)
  const owners=new Map(valid.map(k=>[k.id,k.c]))
  const products:Result[]=tools.filter(t=>!t.deleted).map(t=>{
   const ids=new Set(t.customerIds)
   for(const grant of grants?.[t.id]?.grants||[]){
    const id=owners.get(grant)
    if(id!==undefined)ids.add(id)
   }
   const clients=[...ids].filter(id=>people[id]&&!people[id].deleted).map(id=>people[id].name)
   return {id:'tool:'+t.id,product:true,name:t.name,info:[pages[t.type===5?16:t.type],t.identifier,t.version&&'v'+t.version].filter(Boolean).join(' · '),
    fields:[t.identifier,t.owner,t.pack?.file,...clients].filter((s):s is string=>!!s),icon:icons[t.type===5?16:t.type],open:()=>product(t)}
  })
  const licenses:Result[]=valid.map(k=>({
   id:'license:'+k.id, name:people[k.c].name+' · •••• '+k.id.slice(-4),icon:icons[5],
   info:['授权',k.plan,k.paused?'已暂停':k.end===null?'永久有效':k.end<=Date.now()?'已到期':'正常'].join(' · '),
   fields:[k.id.slice(-4),'密钥','key'],open:()=>license(k)
  }))
  const rows=[...customers,...products,...licenses,...nav.filter((_,i)=>canViewPage(i))]
  const last=recent().map(id=>rows.find(row=>row.id===id)).find(Boolean)
  return {rows,history:last||nav[page]||nav[0],jumps:[4,5,1,2,3,14].map(id=>nav[id])}
 },[people,tools,keys,grants,pages,icons,page,go,product,customer,license])
 const results=searching?rows.filter(r=>!only||r.product).map(r=>({r,n:score(r,terms)}))
  .filter(x=>x.n>=0).sort((a,b)=>b.n-a.n).map(x=>x.r):[history,...jumps]
 const index=Math.max(0,Math.min(active,results.length-1))
 const change=(value:string)=>{query(value);select(0);if(list.current)list.current.scrollTop=0}
 useEffect(()=>{input.current?.focus()},[])
 function navigate(e:React.KeyboardEvent<HTMLInputElement>){
  if(e.nativeEvent.isComposing||!results.length)return
  if(e.key==='Enter'){e.preventDefault();results[index].open();return}
  const grid=!searching&&index>0
  let next=index
  if(e.key==='ArrowDown') next=grid?index+2:1+index
  else if(e.key==='ArrowUp') next=grid?Math.max(0,index-2):index-1
  else if(!searching&&!q&&index===0&&e.key==='ArrowRight')next=2
  else if(grid&&!q&&e.key==='ArrowRight')next=index%2?index+1:index
  else if(grid&&!q&&e.key==='ArrowLeft')next=index%2?index:index-1
  else return
  e.preventDefault()
  next=next<0?results.length-1:next>=results.length?0:next
  select(next)
  document.getElementById('prism-option-'+next)?.scrollIntoView({block:'nearest'})
 }
 const option=(r:Result,n:number,small=false)=><button key={n+':'+r.id} id={'prism-option-'+n} role="option" aria-selected={index===n} tabIndex={-1}
   onMouseMove={()=>select(n)} onMouseDown={e=>e.preventDefault()} onClick={r.open}>
   <span className="gs-icon"><r.icon size={18} strokeWidth={1.8}/></span>
   <span className="gs-text"><strong>{r.name}</strong>{!small&&<span>{r.info}</span>}</span>
   {!small&&<ArrowUpRight size={16}/>}
  </button>
 return <>
  <D.Title className="gs-title">全局搜索</D.Title>
  <div className="gs-top"><Search size={19}/><input ref={input} autoFocus role="combobox" aria-label="全局搜索" placeholder="搜索棱镜 AI…" value={q} onChange={e=>change(e.target.value)}
   onKeyDown={navigate} aria-expanded="true" aria-controls="prism-options" aria-activedescendant={results.length?'prism-option-'+index:undefined} autoComplete="off"/>
   {q&&<button aria-label="清空搜索" onClick={()=>{change('');input.current?.focus()}}><X size={16}/></button>}
   <D.Close aria-label="关闭搜索">esc</D.Close></div>
  <div className="gs-list" role="listbox" aria-label="搜索结果" id="prism-options" ref={list}>
   {searching?results.length?<><div className="gs-label">{only?'产品':'搜索结果'} · {results.length}</div>{results.map((r,n)=>option(r,n))}</>:
   <div className="gs-empty" role="status"><SearchX size={26}/><strong>没有找到匹配项</strong>{only?'试试关闭「仅搜产品」':'试试客户名称、产品标识或密钥尾号'}</div>:
   <><div className="gs-label">最近访问</div>{option(history,0)}<div className="gs-label">快速前往</div>
   <div className="gs-grid">{jumps.map((r,n)=>option(r,n+1,true))}</div></>}
  </div>
  <div className="gs-foot"><kbd><ChevronUp/></kbd><kbd><ChevronDown/></kbd>选择<kbd><CornerDownLeft/></kbd>打开
   <button role="switch" aria-checked={only} onClick={()=>{filter(!only);change(q);input.current?.focus()}}>仅搜产品<i/></button>
  </div>
 </>
}
