import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import * as Pop from '@radix-ui/react-popover'
import {CalendarDays,Check,ChevronDown,ChevronLeft,ChevronRight,Clock3} from 'lucide-react'

const pad=(n:number)=>String(n).padStart(2,'0')
/** Row height follows the CSS (36px, or 66px half-window on phones); read it from the DOM. */
const ROW=36
const rowSize=(el:HTMLElement)=>el.firstElementChild?.getBoundingClientRect().height||ROW
const dayKey=(d:Date)=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')
export const localDate=(time:number)=>{const d=new Date(time);return new Date(time-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
const monthStart=(d:Date)=>new Date(d.getFullYear(),d.getMonth(),1)
const sameDay=(a:Date,b:Date)=>dayKey(a)===dayKey(b)
const weekdays=['一','二','三','四','五','六','日']

/** A compact, keyboard-accessible time wheel inspired by React Bits Time Wheel.
 * Native scroll snap keeps the touch momentum, while the selected row is always controlled.
 */
function Wheel({label,count,value,onChange}:{label:string;count:number;value:number;onChange:(n:number)=>void}){
 const ref=useRef<HTMLDivElement>(null)
 const [mounted,setMounted]=useState(false)
 const target=useRef(value),latest=useRef(value),syncing=useRef<number|undefined>(undefined),token=useRef(0),scrolled=useRef<number|undefined>(undefined)
 latest.current=value
 // `target` tracks the row we are heading to; `latest` mirrors it for the scroll handler.
 const at=(n:number)=>Math.max(0,Math.min(count-1,n))
 // Scrolls we start (keyboard, click, snapped rows) are ignored by the scroll handler for a
 // moment, so a stale mid-animation position can never overwrite a newer selection.
 function settleLater(){
  clearTimeout(syncing.current)
  const mine=++token.current
  syncing.current=window.setTimeout(()=>{if(token.current===mine)syncing.current=undefined},420)
 }
 function place(n:number){
  const el=ref.current
  if(!el)return
  settleLater();el.scrollTop=n*rowSize(el)
 }
 // On first mount and whenever the value changes, jump straight to the selected row; scrolls we
 // start ourselves are ignored by the scroll handler so they never echo back as user input.
 useLayoutEffect(()=>{
  const el=ref.current
  if(!el)return
  if(!mounted){setMounted(true);target.current=value;settleLater();el.scrollTop=value*rowSize(el);return}
  if(target.current===value)return
  target.current=value
  place(value)
 },[value,mounted])
 useEffect(()=>()=>{clearTimeout(syncing.current);clearTimeout(scrolled.current)},[])
 function go(index:number){
  const n=at(index)
  if(n===latest.current)return
  target.current=n;latest.current=n
  place(n);onChange(n)
 }
 // A scroll that did not come from us is user input: settle on the nearest row after motion stops.
 function onScroll(el:HTMLDivElement){
  if(syncing.current!==undefined)return
  clearTimeout(scrolled.current)
  scrolled.current=window.setTimeout(()=>{
   const size=rowSize(el),n=at(Math.round(el.scrollTop/size))
   if(Math.abs(el.scrollTop-n*size)>.5)place(n)
   if(n!==latest.current){target.current=n;latest.current=n;onChange(n)}
  },120)
 }
 return <div className="shareWheel">
  <div className="shareWheelLabel">{label}</div>
  <div className="shareWheelWindow">
   <div className="shareWheelBand" aria-hidden="true"/>
   <div className="shareWheelScroll" ref={ref} tabIndex={0} role="spinbutton" aria-label={label}
    aria-valuemin={0} aria-valuemax={count-1} aria-valuenow={value} aria-valuetext={pad(value)+label}
    onScroll={e=>onScroll(e.currentTarget)}
    onKeyDown={e=>{
     const next=({ArrowUp:at(latest.current-1),ArrowDown:at(latest.current+1),Home:0,End:count-1,PageUp:at(latest.current-5),PageDown:at(latest.current+5)} as Record<string,number>)[e.key]
     if(next!==undefined){e.preventDefault();ref.current?.focus({preventScroll:true});go(next)}
    }}>
    {Array.from({length:count},(_,i)=><button key={i} type="button" tabIndex={-1} aria-hidden="true" data-selected={i===value} onMouseDown={e=>e.preventDefault()} onClick={()=>go(i)}>{pad(i)}</button>)}
   </div>
  </div>
 </div>
}

export default function ShareDateTime({value,onChange}:{value:string;onChange:(v:string)=>void}){
 const [open,setOpen]=useState(false)
 const [draft,setDraft]=useState(()=>new Date(Date.now()+86400000))
 const [month,setMonth]=useState(()=>monthStart(draft))
 const content=useRef<HTMLDivElement>(null)
 const today=new Date(),minDay=dayKey(today),year=month.getFullYear(),m=month.getMonth()
 const validInput=!!value&&Number.isFinite(new Date(value).getTime())
 const validDraft=draft.getTime()>Date.now()
 const first=new Date(year,m,1),offset=(first.getDay()+6)%7
 const length=new Date(year,m+1,0).getDate()
 const total=Math.ceil((offset+length)/7)*7
 const days=Array.from({length:total},(_,i)=>new Date(year,m,1-offset+i))
 const previous=monthStart(today)
 const canBack=month.getTime()>previous.getTime()
 const move=(n:number)=>setMonth(new Date(year,m+n,1))
 function changeOpen(next:boolean){
  if(next){
   const selected=validInput?new Date(value):new Date(Date.now()+86400000)
   const initial=selected.getTime()>Date.now()?selected:new Date(Date.now()+86400000)
   initial.setSeconds(0,0)
   setDraft(initial);setMonth(monthStart(initial))
  }
  setOpen(next)
 }
 function chooseDay(day:Date){
  const selected=new Date(day)
  selected.setHours(draft.getHours(),draft.getMinutes(),0,0)
  setDraft(selected)
  if(day.getMonth()!==m)setMonth(monthStart(day))
 }
 const changeTime=(n:number,unit:'hour'|'minute')=>setDraft(current=>{
  const next=new Date(current)
  if(unit==='hour')next.setHours(n)
  else next.setMinutes(n)
  return next
 })
 function chooseNow(){
  const now=new Date()
  now.setMinutes(now.getMinutes()+1,0,0)
  const selected=new Date(now.getFullYear(),now.getMonth(),now.getDate(),now.getHours(),now.getMinutes())
  setDraft(selected);setMonth(monthStart(selected))
 }
 function apply(){
  if(draft.getTime()<=Date.now())return
  onChange(localDate(draft.getTime()));setOpen(false)
 }
 return <div className="shareExpiryDate">
  <span className="shareDateLabel">到期日期和时间</span>
  <Pop.Root open={open} onOpenChange={changeOpen}>
   <Pop.Trigger className="shareDateTrigger" type="button" aria-label="选择到期日期和时间">
    <CalendarDays size={17}/><span className={validInput?'':'placeholder'}>{validInput?value.slice(0,10).replaceAll('-',' / '):'选择日期'}</span>
    <span className="shareDateDivider"/>
    <Clock3 size={16}/><span className={validInput?'':'placeholder'}>{validInput?value.slice(11,16):'选择时间'}</span>
    <ChevronDown className="shareDateChevron" size={15}/>
   </Pop.Trigger>
   <Pop.Portal>
    <Pop.Content ref={content} className="shareDatePopover" aria-label="选择到期日期和时间" align="start" sideOffset={7} collisionPadding={10}
     onOpenAutoFocus={e=>{e.preventDefault();content.current?.querySelector<HTMLButtonElement>('.shareCalendarDays button[aria-pressed="true"]:not(:disabled)')?.focus({preventScroll:true})}}>
     <div className="shareDatePicker">
      <div className="shareCalendar">
       <div className="shareCalendarHead">
        <div className="shareCalendarMonth">{year} 年 <b>{m+1} 月</b></div>
        <div className="shareCalendarNav">
         <button type="button" aria-label="上个月" disabled={!canBack} onClick={()=>move(-1)}><ChevronLeft size={17}/></button>
         <button type="button" aria-label="下个月" onClick={()=>move(1)}><ChevronRight size={17}/></button>
        </div>
       </div>
       <div className="shareCalendarWeek" aria-hidden="true">{weekdays.map(d=><span key={d}>{d}</span>)}</div>
       <div className="shareCalendarDays" role="group" aria-label="选择日期">
        {days.map(d=>{
         const key=dayKey(d),outside=d.getMonth()!==m,selected=sameDay(d,draft),isToday=sameDay(d,today)
         return <button key={key} type="button" aria-label={key} aria-pressed={selected} aria-current={isToday?'date':undefined}
          data-outside={outside} data-today={isToday} disabled={key<minDay} onClick={()=>chooseDay(d)}>{d.getDate()}</button>
        })}
       </div>
      </div>
      <div className="shareTime">
       <div className="shareTimeHead"><Clock3 size={15}/>时间<span>24 小时制</span></div>
       <div className="shareTimeWheels">
        <Wheel label="小时" count={24} value={draft.getHours()} onChange={n=>changeTime(n,'hour')}/>
        <b className="shareTimeColon" aria-hidden="true">:</b>
        <Wheel label="分钟" count={60} value={draft.getMinutes()} onChange={n=>changeTime(n,'minute')}/>
       </div>
       <button className="shareTimeNow" type="button" onClick={chooseNow}>现在</button>
      </div>
     </div>
     <div className="shareDateBottom">
      <div className="shareDateSummary" role="status">
       {validDraft?<><span>到期时间</span><b>{dayKey(draft)} <span>{pad(draft.getHours())}:{pad(draft.getMinutes())}</span></b></>:<span className="shareDateError">请选择未来的时间</span>}
      </div>
      <button className="shareDateCancel" type="button" onClick={()=>setOpen(false)}>取消</button>
      <button className="shareDateApply" type="button" disabled={!validDraft} onClick={apply}><Check size={15}/>确定</button>
     </div>
    </Pop.Content>
   </Pop.Portal>
  </Pop.Root>
 </div>
}
