import {live as online} from './live'
import React,{useState} from 'react'
import {Info,ArrowRight,ChevronRight,ArrowUp,ArrowDown,EllipsisVertical} from 'lucide-react'
import {AreaChart,Area,Tooltip,ResponsiveContainer,CartesianGrid,XAxis,YAxis} from 'recharts'
const fmt=(x:number)=>x.toLocaleString('en-US')
const day=86400000,now=new Date(),today=now.getDay()
const avatar=(i:number)=><i className={'portrait a'+i} key={i}>{'陈杨林苏周'[i%5]}</i>
const delta=(v:number)=>{if(!Number.isFinite(v))return <span>—</span>;let I=v>=0?ArrowUp:ArrowDown;return <span className={'delta '+(v<0?'negative':'')}><I size={12}/>{Math.abs(v).toFixed(1)}%</span>}
type Log={a:number,c:number,p:number,task:string,ok:boolean}
type Props={people:any[],licenses:any[],live:boolean[],clients:string[],logs:Log[],go:(i:number,c?:number)=>void,detail:(c:number)=>void,open:(s:string)=>void}
export default function Overview({people,licenses,live,clients,logs,go,detail,open}:Props){
const [selected,set]=useState(today)
const list=Array.from({length:30},(_,i)=>{
 const d=new Date(+now-(29-i)*day)
 return {label:(d.getMonth()+1)+'/'+d.getDate(),v:logs.filter(l=>l.a===29-i).length}
})
function stats(start:number){
 const ls=logs.filter(l=>l.a>=start&&l.a<start+7)
 return [new Set(ls.map(l=>l.c)).size,new Set(ls.map(l=>l.task)).size,ls.filter(l=>l.ok).length/Math.max(1,ls.length)*100]
}
const values=stats(0),previous=stats(7),total=logs.filter(l=>l.a<30).length
const active=(a:number)=>new Set(logs.filter(l=>live[l.c]&&l.a<a).map(l=>l.c)).size
const flow=[live.filter(Boolean).length,active(30),active(7),active(1)]
const meetings=[(selected-today+7)%7,7+(selected-today+7)%7]
function retention(start:number,width:number,plan?:string){
 const segment=new Set(licenses.filter(k=>k.plan===plan).map(k=>k.c))
 const cohort=(i:number)=>new Set(logs.filter(l=>live[l.c]&&(!plan||segment.has(l.c))&&l.a>=i&&l.a<i+width).map(l=>l.c))
 const before=cohort(start+width),after=cohort(start)
 return before.size?Math.round([...before].filter(c=>after.has(c)).length/before.size*100):0
}
const due=licenses.filter(k=>!k.paused&&live[k.c]&&k.end!==null&&k.end>Date.now()).sort((a,b)=>a.end-b.end)
const groups=online?Array.from({length:8},(_,i)=>['旗舰版','专业版','体验版'].map(plan=>retention((7-i)*7,7,plan))):[[24,65,47],[12,59,41],[33,70,55],[21,62,49],[39,72,57],[27,66,51],[36,74,61],[30,68,55]]
const risk=clients.map((n,c)=>({n,c,days:logs.find(l=>l.c===c)?.a??60,count:logs.filter(l=>l.c===c&&l.a<30).length})).filter(r=>live[r.c]).sort((a,b)=>b.days-a.days||a.count-b.count).slice(0,5)
return <div className="overview">
<div className="upper">
{['活跃客户','业务任务','调用成功率'].map((n,i)=>{
const change=values[i]-previous[i]
return <button className="block stat" key={n} onClick={()=>go([4,6,7][i])}><div className="line">{n}{i>0&&<Info/>}{delta(change/previous[i]*100)}</div><div className="value"><b>{i===2?values[i].toFixed(1)+'%':fmt(values[i])}</b><span className={change<0?'negative':'positive'}>{change>=0?'+':''}{i===2?change.toFixed(1)+'%':change}</span>较上周</div></button>})}
<div className="block graph"><div className="line">近 30 天调用趋势 <Info/></div><div className="value"><b>{fmt(total)}</b>{delta((total/logs.filter(l=>l.a>=30&&l.a<60).length-1)*100)}较上期</div>
<div className="plot"><ResponsiveContainer width="100%" height="100%"><AreaChart data={list} margin={{top:10,bottom:2,left:0,right:27}}>
<defs><linearGradient id="wash" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#aaa" stopOpacity=".45"/><stop offset="1" stopColor="#aaa" stopOpacity="0"/></linearGradient></defs>
<CartesianGrid vertical={false} stroke="#e6e6e6" strokeDasharray="4 4"/>
<XAxis dataKey="label" axisLine={false} tickLine={false} tickMargin={12} ticks={[0,7,15,22,29].map(i=>list[i].label)} interval="preserveStartEnd" tick={{fill:'#292929',fontSize:12}}/>
<YAxis width={42} tickLine={false} axisLine={false} tick={{fill:'#292929',fontSize:12}}/>
<Tooltip contentStyle={{borderRadius:14,border:0,boxShadow:'0 5px 22px #0001'}}/>
<Area dataKey="v" name="调用次数" stroke="#999" fill="url(#wash)" strokeWidth={1.4} activeDot={{fill:'#777',r:5}} isAnimationActive={false}/>
</AreaChart></ResponsiveContainer></div></div>
 {online?<div className="block schedule"><div className="line">授权到期日程 <Info/></div>
 <div style={{marginTop:18,maxHeight:314,overflow:'auto'}}>{due.length?due.map(k=><button className="row" key={k.id} onClick={()=>go(5,k.c)}><span>{clients[k.c]} · {k.plan}</span><small>{new Date(k.end).toLocaleDateString()}</small></button>):<p>暂无待到期的授权</p>}</div><button className="moreDays" onClick={()=>go(5)}>授权管理 <ArrowRight size={13}/></button></div>:<div className="block schedule"><div className="week">{'日一二三四五六'.split('').map((w,i)=><button key={i} className={i===selected?'chosen':''} onClick={()=>set(i)}>周{w}<b>{new Date(+now+(i-today)*day).getDate()}</b></button>)}</div>
<div className="slots">{Array.from({length:10},(_,i)=><div key={i}>{9+Math.floor(i/4)}:{['00','15','30','45'][i%4]}</div>)}
{meetings.map((c,i)=>live[c]&&<div key={i} className={'meeting meet'+i}><b>{clients[c].slice(0,4)} · {i?'专家使用培训':'客户使用复盘'}</b><p>{i?'10:30 – 11:00':'9:00 – 9:45'}</p><div className="line">{avatar(i)}{avatar(i+1)}{!i&&<>{avatar(2)}<i className="portrait">+7</i></>}<button onClick={()=>detail(c)}>查看客户 <ChevronRight size={12}/></button></div></div>)}</div>
<button className="moreDays" onClick={()=>open('跟进日程')}>查看日程 <ArrowRight size={13}/></button></div>}</div>
<div className="lower"><div className="block bars"><div className="line">客户留存率 <Info/><button aria-label="留存明细" onClick={()=>open('留存明细')}><EllipsisVertical size={16}/></button></div>
<div className="value">{online?<><b>{retention(0,30)}%</b>近 30 天</>:<><b>31%</b><span className="positive">+12%</span>较上月</>}</div>
<div className="labels">{[online?'旗舰版':'企业版','专业版','体验版'].map((n,i)=><span key={n}><i className={'g'+i}/>{n}</span>)}</div>
<div className="groups">{groups.map((g,i)=><div key={i} title={g.join('% / ')+'%'}>{[1,2,0].map(j=><i key={j} className={'g'+j} style={{height:g[j]*(online?1.45:j===0?1.38:2.13)}}/>)}<span>{online?(i===7?'本周':7-i+' 周前'):i+1+' 月'}</span></div>)}</div></div>
<div className="block funnel"><div className="line">客户活跃漏斗 <Info/><button onClick={()=>go(4)}>查看客户 <ArrowRight size={13}/></button></div>
<div className="flow"><svg viewBox="0 0 400 256" preserveAspectRatio="none"><defs><linearGradient id="fgrad"><stop stopColor="#a1a1a1"/><stop offset="1" stopColor="#7d7d7d"/></linearGradient></defs>{[0,1,2,3].map((i)=><g key={i}>{[1.2,1].map(k=>{const h=[...flow,flow[3]].map(v=>93*v/Math.max(1,flow[0]));let a=h[i]*k,b=h[i+1]*k;return <polygon key={k} transform={'translate('+100*i+',128)'} points={'0,'+(-a)+' 100,'+(-b)+' 100,'+b+' 0,'+a} fill={k===1?'url(#fgrad)':'#ebebeb'}/>})}</g>)}</svg>
{['所有客户','月活跃','周活跃','今日活跃'].map((n,i)=><div key={n}><b>{flow[i]}</b><strong>{Math.round(flow[i]/Math.max(1,flow[0])*100)}%</strong>{n}</div>)}</div></div></div>
<div className="block risks"><div className="line">待跟进客户 <Info/><button onClick={()=>go(4)}>查看全部 <ArrowRight size={13}/></button></div>
<div className="scroll"><table><thead><tr>{'客户 负责人 状态 未活跃天数 月调用次数 操作'.split(' ').map(s=><th key={s}>{s}</th>)}</tr></thead><tbody>{risk.map(({n,c,days,count},i)=><tr key={c}><td>{n.slice(0,4)}<small>{n}</small></td><td>{online?people[c].owner||'—':['陈晨','杨帆','林夏'][i%3]}</td><td><em className={'tag t'+(i%3)}>{days>=60?'未上报':days>=7?'低活跃':'待回访'}</em></td><td>{days>=60?'—':days+' 天'}<div className="meter"><span style={{width:Math.max(6,Math.min(100,days*3.5))+'%'}}/></div></td><td>{fmt(count)}</td><td><button onClick={()=>detail(c)}>跟进 <ArrowRight size={12}/></button></td></tr>)}</tbody></table></div></div>
</div>}
