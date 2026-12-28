import {storageKey} from './scope'
import React,{useRef,useState,useMemo} from 'react'
import * as Pop from '@radix-ui/react-popover'
import {CalendarDays,ChevronLeft,ChevronRight,ChevronsLeft,ChevronsRight,ChevronDown,ChevronsUpDown,ArrowDown,ArrowUp,Check,CirclePlus,EyeOff,SlidersHorizontal,X,Download} from 'lucide-react'
import './pagination.css'
import './tables.css'
type Value=string|number
type Props<T>={
  range:string[]
  setRange:(dates:string[])=>void
  toolActions?:React.ReactNode
  bin?:React.ReactNode
  id:number
  days:number
  setDays:(n:number)=>void
  heads:string
  data:T[]
  cells:(item:T)=>React.ReactNode[]
  values:(item:T)=>Value[]
  facets:Record<string,(item:T)=>string|string[]>
  initial:Record<string,string[]>
  identity:(item:T)=>string
  searchText?:(item:T)=>string
  download?:React.MutableRefObject<()=>void>
  onExport?:(rows:T[])=>void
  index:number
  size:number
  jump:(index:number)=>void
  resize:(size:number)=>void
  batch?:(rows:T[])=>React.ReactNode
}
function Menu({label,children,title,styleName=''}:React.PropsWithChildren<{label:React.ReactNode,title:string,styleName?:string}>){
 return <Pop.Root><Pop.Trigger className={styleName} aria-label={title}>{label}</Pop.Trigger>
 <Pop.Portal><Pop.Content aria-label={title} align="start" sideOffset={5} collisionPadding={10} className="tableMenu">{children}</Pop.Content></Pop.Portal></Pop.Root>
}
function FilterChoices({title,counts,selected,update}:{title:string,counts:Map<string,number>,selected:string[],update:(a:string[])=>void}){
 const [text,set]=useState('')
 const choices=Array.from(new Set([...counts.keys(),...selected])).filter(v=>v.toLowerCase().includes(text.toLowerCase()))
 return <><input placeholder={'搜索'+title} value={text} onChange={e=>set(e.target.value)}/><div className="choices">
 {choices.map(v=><button key={v} role="menuitemcheckbox" aria-checked={selected.includes(v)} onClick={()=>update(selected.includes(v)?selected.filter(x=>x!==v):[...selected,v])}>
 <span className="box">{selected.includes(v)&&<Check size={13}/>}</span>{v}<small>{counts.get(v)||0}</small></button>)}
 {!choices.length&&<center>无匹配选项</center>}</div>
 {!!selected.length&&<button className="clear" onClick={()=>update([])}>清除筛选</button>}</>
}
const compare=new Intl.Collator('zh-CN',{numeric:true,sensitivity:'base'})
export default function PagedTable<T>({range,setRange,toolActions,bin,id,days,setDays,heads,data:raw,cells,values,facets,initial,identity,searchText,download,onExport,index,size,jump,resize,batch}:Props<T>){
 const columns=heads.split(' ')
 const store=storageKey('prism-columns-')+id
 const [hidden,setHidden]=useState<string[]>(()=>JSON.parse(localStorage.getItem(store)||'[]'))
 const [query,setQuery]=useState('')
 const [filters,setFilters]=useState(initial)
 const [sort,setSort]=useState<{col:number,dir:1|-1}|null>(null)
 const [picked,setPicked]=useState<string[]>([])
 const active=Object.entries(filters).filter(([,a])=>a.length)
 const source=useMemo(()=>raw.map(item=>({item,vals:values(item),key:identity(item)})),[raw])
 const text=query.trim().toLowerCase()
 const matched=source.filter(({item,vals})=>!text||[...vals,searchText?.(item)].join(' ').toLowerCase().includes(text))
 const passes=(item:T,skip?:string)=>active.every(([k,a])=>k===skip||[facets[k](item)].flat().some(v=>a.includes(v)))
 const data=matched.filter(r=>passes(r.item))
 if(sort)data.sort((a,b)=>{
  const x=a.vals[sort.col],y=b.vals[sort.col]
  return sort.dir*(typeof x==='number'&&typeof y==='number'?x-y:compare.compare(String(x),String(y)))
 })
 const visible=columns.map((_,i)=>i).filter(i=>!hidden.includes(columns[i]))
 const available=columns.slice(0,-1)
 const show=(name:string)=>{const next=hidden.includes(name)?hidden.filter(n=>n!==name):[...hidden,name];setHidden(next);localStorage.setItem(store,JSON.stringify(next))}
 const resetPage=()=>{jump(0);setPicked([])}
 const reset=()=>{resetPage();setQuery('');setFilters({});setSort(null)}
 const chosen=new Set(picked)
 const selection=data.filter(r=>chosen.has(r.key))
 if(download)download.current=()=>onExport?onExport(data.map(r=>r.item)):exportAll()
 const top=useRef<HTMLDivElement>(null)
 const last=Math.max(1,Math.ceil(data.length/size))
 const page=Math.min(index+1,last)
 const start=(page-1)*size
 const rows=data.slice(start,start+size)
 const all=rows.length>0&&rows.every(r=>chosen.has(r.key))
 function toggle(ids:string[],remove:boolean){
   const next=new Set(picked)
   for(const n of ids)remove?next.delete(n):next.add(n)
   setPicked([...next])
 }
 function exportAll(){
   const lines=[available.filter(c=>!hidden.includes(c)).join('\t'),...data.map(r=>r.vals.map((v,i)=>{
    if(columns[i]==='到期日期'&&v===Number.MAX_SAFE_INTEGER)return '永久有效'
    if(columns[i]==='最近调用'||columns[i]==='到期日期'||columns[i]==='调用时间')return v?new Date(+v).toLocaleString():'—'
    if(columns[i]==='耗时')return v+' ms'
    if(columns[i]==='成功率')return v+'%'
    return v
   }).filter((_,i)=>!hidden.includes(columns[i])).map(v=>String(v).replace(/[\t\r\n]/g,' ').replace(/^[=+@-]/,"'}).filter((_,i)=>!hidden.includes(columns[i])).join('\t')")).join('\t'))]
   const a=document.createElement('a')
   a.download='筛选结果-'+data.length+'条.tsv'
   a.href=URL.createObjectURL(new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/tab-separated-values'}))
   a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
 function move(to:number){
    jump(to-1)
    if(top.current && top.current.getBoundingClientRect().top<0)top.current.scrollIntoView({block:'start'})
 }
 return <div className="paged" ref={top}>
 <div className="tools">
 <input type="search" aria-label="搜索列表" placeholder={id===4?'搜索客户':id===5||id===54?'搜索客户或密钥尾号':id===6?'搜索客户、产品或任务编号':'搜索产品、版本或来源'} value={query} onChange={e=>{setQuery(e.target.value);resetPage()}}/>
 {Object.entries(facets).map(([name,fn])=>{
  const counts=new Map<string,number>()
  for(const {item} of matched)if(passes(item,name))for(const v of [fn(item)].flat())counts.set(v,(counts.get(v)||0)+1)
  const a=filters[name]||[]
  return <Menu key={name} styleName="facet" title={'筛选'+name} label={<><CirclePlus size={15}/>{name}{!!a.length&&<em>{a.length===1?a[0]:a.length+' 项'}</em>}</>}>
  <FilterChoices title={name} counts={counts} selected={a} update={v=>{setFilters({...filters,[name]:v});resetPage()}}/></Menu>
 })}

 {bin}
 <div className="tableActions">{toolActions}
 {id!==5&&id<8&&<Menu title="时间范围" styleName="dateRange" label={<><CalendarDays size={15}/>{id===6&&range.length?range.map(x=>x.slice(5)).join(' 至 '):'近 '+days+' 天'}<ChevronDown size={14}/></>}>
 {[1,7,14,30].map(d=><Pop.Close key={d} aria-pressed={!range.length&&days===d} onClick={()=>{setRange([]);setDays(d);resetPage()}}><Check size={14} style={{opacity:!range.length&&days===d?1:0}}/>近 {d} 天</Pop.Close>)}
 {id===6&&<form className="rangeForm" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget),a=String(f.get('from')),b=String(f.get('to'));setRange([a,b].sort());resetPage();document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))}}>
 <label>起始日期<input required type="date" name="from" defaultValue={range[0]}/></label>
 <label>结束日期<input required type="date" name="to" defaultValue={range[1]}/></label>
 <button>应用日期范围</button></form>}
 </Menu>}
 <Menu title="视图" styleName="view" label={<><SlidersHorizontal size={15}/>视图</>}>
 <strong>显示列</strong>{available.map(name=><button role="menuitemcheckbox" aria-checked={!hidden.includes(name)} disabled={!hidden.includes(name)&&visible.length===2} key={name} onClick={()=>show(name)}><Check size={15} style={{opacity:hidden.includes(name)?0:1}}/>{name}</button>)}
 <button className="clear" onClick={()=>{setHidden([]);localStorage.removeItem(store)}}>恢复默认列</button><Pop.Close className="clear" disabled={!data.length} onClick={exportAll}><Download size={14}/>导出筛选结果 · {data.length} 条</Pop.Close> </Menu></div>
 </div>
 {!!selection.length&&batch&&<div className="batchBar" role="toolbar" aria-label="批量操作">
  <span>已选 {selection.length} 条</span>
  {all&&selection.length<data.length&&<button type="button" onClick={()=>setPicked(data.map(r=>r.key))}>选择全部 {data.length} 条</button>}
  {batch(selection.map(r=>r.item))}
  <button type="button" onClick={()=>setPicked([])}>取消选择</button>
 </div>}

 <div className="scroll"><table><thead><tr><th><input type="checkbox" aria-label="选择本页" checked={all} ref={n=>{if(n)n.indeterminate=!all&&rows.some(r=>chosen.has(r.key))}} onChange={()=>toggle(rows.map(r=>r.key),all)}/></th>
 {visible.map(i=>{
   const h=columns[i],dir=sort?.col===i?sort.dir:0
   const Icon=dir===1?ArrowUp:dir===-1?ArrowDown:ChevronsUpDown
   return <th key={h} aria-sort={dir===1?'ascending':dir===-1?'descending':'none'}>{h==='操作'?h:
    <Menu title={h+'排序'} label={<>{h}<Icon size={14}/></>}>
    <Pop.Close onClick={()=>{setSort({col:i,dir:1});jump(0)}}><ArrowUp size={14}/>升序</Pop.Close>
    <Pop.Close onClick={()=>{setSort({col:i,dir:-1});jump(0)}}><ArrowDown size={14}/>降序</Pop.Close>
    {dir!==0&&<Pop.Close onClick={()=>{setSort(null);jump(0)}}><X size={14}/>取消排序</Pop.Close>}
    <Pop.Close disabled={visible.length===2} className="clear" onClick={()=>show(h)}><EyeOff size={14}/>隐藏此列</Pop.Close></Menu>}</th>
 })}
 </tr></thead><tbody>{rows.map(({key,item},k)=>{
 const row=cells(item)
 return <tr key={key} data-picked={chosen.has(key)}><td><input aria-label={'选择第 '+(start+k+1)+' 行'} type="checkbox" checked={chosen.has(key)} onChange={()=>toggle([key],chosen.has(key))}/></td>{visible.map(i=><td key={columns[i]}>{row[i]}</td>)}</tr>
 })}</tbody></table>{!rows.length&&<center>没有匹配记录 <button onClick={reset}>清除搜索和筛选</button></center>}</div>

<div className="pager" role="navigation" aria-label="表格分页">
      <label><span className="size-select"><select aria-label="每页条数" value={size} onChange={e=>{resize(Number(e.target.value));move(1)}}>
        {[10,20,30,40,50].map(n=><option key={n} value={n}>{n}</option>)}
      </select></span>条 / 页</label>
      {!!selection.length&&<div className="selected">已选 {selection.length} 条<button aria-label="取消选择" onClick={()=>setPicked([])}><X size={14}/></button></div>}
      <span className="position" aria-live="polite">共 {data.length.toLocaleString('en-US')} 条{data.length>0&&<>　第 {page} / {last} 页</>}</span>
      <div className="steps">
        <button aria-label="首页" disabled={page===1} onClick={()=>move(1)}><ChevronsLeft/></button>
        <button aria-label="上一页" disabled={page===1} onClick={()=>move(page-1)}><ChevronLeft/></button>
        {data.length>0&&numbers(page,last).map((n,i)=>n?
          <button className="page-num" key={n} aria-label={'第 '+n+' 页'} aria-current={page===n?'page':undefined} onClick={()=>move(n)}>{n}</button>
          :<span key={'gap'+i} aria-hidden>…</span>)}
        <button aria-label="下一页" disabled={page===last} onClick={()=>move(page+1)}><ChevronRight/></button>
        <button aria-label="末页" disabled={page===last} onClick={()=>move(last)}><ChevronsRight/></button>
      </div>
    </div>
  </div>
}

function numbers(page:number,last:number){
  if(last<=6) return Array.from({length:last},(_,i)=>i+1)
  if(page<=3) return [1,2,3,4,0,last]
  if(page>=last-2) return [1,0,last-3,last-2,last-1,last]
  return [1,0,page-1,page,page+1,0,last]
}

