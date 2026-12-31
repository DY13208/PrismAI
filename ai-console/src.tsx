import {Accounts} from './Accounts'
import {live,api,change as persist,cloud,load,reload,dated,gitShown,gitOpen,profile,memberApi,canWrite,canViewPage} from './live'
import {storageKey} from './scope'
import {Development,logProduct,publication,canPublish} from './Development'
import Evaluation from './Evaluation.jsx'
import Shares,{ProductShare} from './Shares'
import {FolderGit2,Package,Shield,Settings,Share2,Tags} from 'lucide-react'
import {Monitor} from 'lucide-react'
import {sourceLabel} from './Source'
import {GlobalSearch,remember} from './GlobalSearch'
import {AgentGate} from './AgentGate'
import './gates.css'
import {Account} from './Account'
import {Customers} from './customers'
import './packages.css'
import {EntryPanel,Actions,CustomerPicker,empty,labels,type Entry,type Mode,type StatusAction} from './Catalog'
import {ActionStatus,usePending} from './Busy'
import './busy-action.css'
import PagedTable from './PagedTable'
import React,{useState as state,useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {GateFrame} from './GateFrame'
import * as D from '@radix-ui/react-dialog'
import {AreaChart,Area,XAxis,YAxis,CartesianGrid,Tooltip,ResponsiveContainer} from 'recharts'
import {Layers,LayoutDashboard,Bot,Blocks,Cable,Building2,KeyRound,Activity,ChartNoAxesCombined,Search,Bell,PanelLeft,ChevronRight,CalendarDays,Download,Plus,X,ArrowUpRight,ArrowDownRight,Users,CheckCheck,Workflow,Cloud,FileSpreadsheet,ShoppingBag,ChartPie,Radio,Database,ChevronDown,ShieldCheck,ArrowRight,Rocket,PowerOff,Undo2,Trash2} from 'lucide-react'
import './style.css'
import './boot.css'
import './efferd.css'
import './select.css'
import Overview from './overview'
import {BookOpen,CircleHelp,ChevronsUpDown,Sparkles} from 'lucide-react'
const pages=['运营概览','AI 专家','Skills 技能','MCP 服务','企业客户','授权管理','调用记录','使用分析','代码仓库','版本发布','合规检查','安装包管理','系统设置','组合包','分享管理','账号管理','系统交付']
const icons=[LayoutDashboard,Bot,Blocks,Cable,Building2,KeyRound,Activity,ChartNoAxesCombined,FolderGit2,Tags,Shield,Package,Settings,Layers,Share2,Users,Monitor]
const types=['','专家','Skill','MCP','','系统']
const names=['订单数据分析','电商运营专家','抖音数据查询','商品定价分析','广告投放复盘','供应链专家','ERP 数据同步','财务分析专家','百度网盘','团队销售分析']
const kind=[2,1,3,2,2,1,3,1,3,2], glyph=[FileSpreadsheet,Bot,Radio,ShoppingBag,ChartPie,Workflow,Database,Bot,Cloud,Users]
const palette=['#3368f5','#8355ed','#0aa589','#ee9135','#e55c86']
const clients=['广州云帆电商有限公司','杭州星禾科技有限公司','深圳远景贸易有限公司','上海知序品牌管理有限公司','成都青木传媒有限公司','宁波海桥进出口有限公司','厦门拾光网络有限公司','苏州万象供应链有限公司','武汉久川商贸有限公司','深圳云创科技有限公司','北京墨云文化有限公司','南京原点家居有限公司','杭州千屿服饰有限公司','佛山松野家电有限公司','广州麦田网络有限公司','东莞合一实业有限公司']
let now=Date.now();const day=86400000,fmt=(n:number)=>n.toLocaleString('en-US'),pad=(n:number)=>String(n).padStart(2,'0'),date=(t:number)=>{const d=new Date(t);return pad(d.getMonth()+1)+'/'+pad(d.getDate())},stamp=(t:number)=>date(t)+' '+new Date(t).toTimeString().slice(0,8)
let seed=827;function rand(){seed=seed*16807%2147483647;return seed/2147483647}
let groupClient=0,taskNo=0; const demoLogs=live?[]:Array.from({length:60},(_,a)=>Array.from({length:Math.floor((420+rand()*125)*(1-a*.009))},(_,j)=>{
let p=Math.floor(rand()**1.65*10),c=(j===0||rand()<0.25+0.18*Math.sin(a*2))?(taskNo++,(groupClient=Math.floor(rand()*(a===0?3:a<7?9:a<14?8:a<30?12:15)))):groupClient
return {a,p,c,t:now-a*day-j*(a?106000:Math.min(106000,(now-new Date().setHours(0,0,0,0))/630)),ok:rand()>.023,ms:Math.round(120+rand()*3300),task:a+'-'+taskNo}
})).flat()
type Key={id:string,c:number,end:number|null,paused:boolean,plan:string}
const initial=clients.map((_,c)=>({id:'demo_'+(192833+c*2307),c,end:now+(c===15?-2:c===3?5:c===7?3:56+c*11)*day,paused:false,plan:c%3?'专业版':'旗舰版'}))
function Logo({p}:{p:number}){let I=glyph[p]||Blocks,color=palette[p%5];return <span className="tile" style={{color,background:color+'14'}}><I size={18}/></span>}
function Chart({data,mini=false,color=palette[0],id}:{data:any[],mini?:boolean,color?:string,id:string}){
return <ResponsiveContainer width="100%" height={mini?44:245}><AreaChart data={data} margin={mini?{top:4,left:2,right:1,bottom:0}:{top:15,right:16,left:-13,bottom:0}}>
<defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity=".22"/><stop offset="100%" stopColor={color} stopOpacity=".01"/></linearGradient></defs>
{!mini&&<><CartesianGrid vertical={false} strokeDasharray="4 4" stroke="#e5eaf3"/><XAxis dataKey="label" tickMargin={10} axisLine={false} tickLine={false} minTickGap={30} tick={{fontSize:11,fill:'#8591a8'}}/><YAxis tickLine={false} axisLine={false} tick={{fontSize:11,fill:'#8591a8'}}/><Tooltip contentStyle={{borderRadius:10,border:'1px solid #eee'}}/></>}
<Area name="调用次数" dataKey="v" type="monotone" stroke={color} fill={'url(#'+id+')'} strokeWidth={mini?1.8:2.6} isAnimationActive={false}/>
{!mini&&<Area name="业务任务" dataKey="tasks" type="monotone" stroke={palette[1]} strokeWidth={2.3} fill="none" isAnimationActive={false}/>}</AreaChart></ResponsiveContainer>}
const defaults:{people:Entry[],tools:Entry[]}={
 people:clients.map((name,id)=>({...empty(4,id),name})),
 tools:names.map((name,id)=>({...empty(kind[id],id),name,status:'已发布',version:'1.'+(id+1)+'.0',identifier:['skill.orders','expert.ecommerce','mcp.douyin','skill.pricing','skill.ads','expert.supply','mcp.erp','expert.finance','mcp.baidu','skill.sales'][id]}))
}
function locationInfo(){
 const m=/^#product\/(\d+)\/([0-6])\/([^/]+)\/(\d+)$/.exec(location.hash)
 return m?{id:Number(m[1]),tab:Number(m[2]),version:m[3],page:Number(m[4])}:undefined
}
function App(){
 const [logs,setLogs]=state<any[]>(()=>live?dated(cloud.logs):demoLogs)
 const [secret,showSecret]=state('')
 useEffect(()=>{
 if(!live)return
 async function refresh(){
 if(document.hidden)return
 try{if(modalOpen.current){const list=await api('logs');now=Date.now();setLogs(dated(list))}else await reread()}catch{}
 }
 const timer=setInterval(refresh,30000)
 window.addEventListener('focus',refresh)
 return ()=>{clearInterval(timer);window.removeEventListener('focus',refresh)}
 },[])
// A sync adds products on its own, so the lists are read again while no form is open.
const modalOpen=React.useRef(false)
async function reread(){
 if(!await reload())return
 now=Date.now();setLogs(dated(cloud.logs));setCatalog(cloud.catalog);K(cloud.keys)
}
const [route,visit]=state(locationInfo)
useEffect(()=>{const onHash=()=>{const loc=locationInfo();visit(loc);if(loc)P(loc.page);M('');window.scrollTo(0,0)};window.addEventListener('hashchange',onHash);return()=>window.removeEventListener('hashchange',onHash)},[])
function openProduct(r:Entry,tab=0,version=r.version){
 remember('tool:'+r.id)
 const hash='#product/'+r.id+'/'+tab+'/'+version+'/'+page
 if(route)history.replaceState(history.state,'',hash)
 else history.pushState({product:true},'',hash)
 visit(locationInfo());M('');setDrawer(false);window.scrollTo(0,0)
}
function back(){
 if(history.state?.product)history.back()
 else{history.replaceState(null,'',location.href.split('#')[0]);visit(undefined)}
}

const [catalog,setCatalog]=state<typeof defaults>(()=>live?cloud.catalog:JSON.parse(localStorage.getItem(storageKey('prism-catalog'))||'null')||defaults)
const {people,tools}=catalog
const clients=people.map(r=>r.name),names=tools.map(r=>r.name),kind=tools.map(r=>r.type)
const [entry,setEntry]=state<Entry>(people[0]||empty(4,0)),[mode,setMode]=state<Mode>('详情')
const [storageError,setStorageError]=state('')


const [page,P]=state(locationInfo()?.page||(import.meta.env.DEV&&!live&&new URLSearchParams(location.search).get('preview')==='certs'?12:0)),[days,N]=state(Number(localStorage.getItem(storageKey('defaultDays')))||7),[modal,M]=state(''),[collapsed,B]=state(localStorage.getItem(storageKey('rail'))==='true'),[cust,C]=state(-1),[prod,R]=state(-1),[idx,J]=state(0),[size,setSize]=state(10),[revision,revise]=state(0),[notice,A]=state('')
const [keys,K]=state<Key[]>(()=>live?cloud.keys:JSON.parse(localStorage.getItem(storageKey('prism-demo'))||'null')||initial)
const [selected,H]=state<Key>(keys[0]),[event,E]=state(logs[0])
useEffect(()=>{const f=(e:KeyboardEvent)=>{if((e.metaKey||e.ctrlKey)&&e.key==='k'){e.preventDefault();M('全局搜索')}};window.addEventListener('keydown',f);return()=>window.removeEventListener('keydown',f)},[])
function go(i:number,c=-1,p=-1){if(!canViewPage(i))return;remember('page:'+i);if(route){history.replaceState(null,'',location.href.split('#')[0]);visit(undefined)}setRange([]);P(i);M('');C(c);R(p);J(0);revise(v=>v+1);window.scrollTo(0,0);setDrawer(false)}
useEffect(()=>{const open=()=>go(15);window.addEventListener('prism:accounts',open);return()=>window.removeEventListener('prism:accounts',open)},[])
const [savingKey,setSavingKey]=state(false)
async function save(k:Key){
 if(live){
 setSavingKey(true)
 try{const out=await persist('license',{key:k});K(prev=>[out.key,...prev.filter(x=>x.id!==out.key.id)]);H(out.key);showSecret(out.secret||'');A('');M('授权详情');J(0)}
 catch(e){A((e as Error).message)}
 finally{setSavingKey(false)}
 return
 }
 let list=[k,...keys.filter(x=>x.id!==k.id)];K(list);H(k);localStorage.setItem(storageKey('prism-demo'),JSON.stringify(list));if(modal==='新增授权'){J(0);keyDetail(k)}}
function keyDetail(k:Key){remember('license:'+k.id);showSecret('');H(k);A('');M('授权详情')}
const entryType=page===16?5:page
const productPage=page===16||page>=1&&page<=3
const entries=page===4?people:tools
const deleted=entries.filter(r=>r.type===entryType&&r.deleted)
function edit(r:Entry,m:Mode){
 if(m!=='详情'&&!canWrite())return
 if(r.type===4&&m==='详情')remember('customer:'+r.id)
 if(r.type!==4&&m==='详情'){openProduct(r);return}
 setEntry(r);setMode(m);setStorageError('')
 M(m==='详情'?labels[r.type]+'详情':m+labels[r.type])
}
function detail(c:number){edit(people[c],'详情')}
async function commit(r:Entry){
 const field=r.type===4?'people':'tools'
 const rows=[...catalog[field]]
 rows[r.id]=r
 const next={...catalog,[field]:rows}
 if(live){
 try{
 if(r.type===4)await persist('customers',{rows:[r]})
 else{
 const added=!tools[r.id],out=await persist('product',{id:added?null:r.id,row:r})
 if(added&&out.product.id!==r.id){r=out.product;await load();rows.splice(0,rows.length,...cloud.catalog.tools)}
 else{r=out.product;rows[r.id]=r}
 }
 }catch(e){setStorageError((e as Error).message);return}
 }else try{localStorage.setItem(storageKey('prism-catalog'),JSON.stringify(next))}
 catch{setStorageError('保存失败，请检查浏览器本地存储空间。');return}
 if(r.type!==4){if(!live)logProduct(r,(tools[r.id]?mode:'新增')+' · '+r.name+' v'+r.version,tools[r.id]);if(route)openProduct(r,route.tab,r.version)}
 setCatalog(next);M('')
 if(mode==='新增'&&productPage&&r.type!==entryType)go(r.type===5?16:r.type)
 if(productPage||page===4||page===7){J(0);revise(v=>v+1)}
}
modalOpen.current=!!modal
const entryPage=productPage||page===4
const licenseModal=modal==='新增授权'||modal==='授权详情'
const isPanel=modal===(mode==='详情'?labels[entry.type]+'详情':mode+labels[entry.type])
const [operation,chooseStatus]=state<StatusAction>('发布')
const [reason,setReason]=state(''),[savingStatus,setSavingStatus]=state(false)
const publishing=operation==='发布'
const [sharing,setSharing]=state<Entry|null>(null)
const rowActions=(r:Entry)=><Actions share={r.type!==4?()=>setSharing(r):undefined} status={r.type===4?'':publication(r)} change={op=>{
 setEntry(r);chooseStatus(op);setReason('');setStorageError('');M('更改发布状态')
}} customer={r.type===4} open={m=>edit(r,m)} history={()=>r.type===4?go(5,r.id):go(6,-1,r.id)}/>
async function applyStatus(){
 if(savingStatus)return
 setSavingStatus(true);setStorageError('')
 const status=publishing?'已发布':operation==='停用'?'已停用':'草稿'
 const text=operation+' · '+entry.identifier+' v'+entry.version+(reason.trim()?' · '+reason.trim():'')
 try{
  let product={...entry,status}
  if(live){
   const out=await persist('dev',{id:entry.id,version:entry.version,note:reason.trim(),action:publishing?'release':'status',status,text})
   product=out.product
  }
  const next={...catalog,tools:tools.map(t=>t.id===entry.id?product:t)}
  if(!live){
   localStorage.setItem(storageKey('prism-catalog'),JSON.stringify(next))
   logProduct(product,text,entry,true)
  }
  setCatalog(next);M('')
 }catch(e){setStorageError((e as Error).message)}
 finally{setSavingStatus(false)}
}
const [batchList,setBatchList]=state<Entry[]>([]),[batchCustomers,setBatchCustomers]=state<number[]>([]),[batchDone,setBatchDone]=state(0)
const batchPending=usePending(savingStatus?220:0)
const statusPending=usePending(savingStatus?220:0)
const batchStatus=(r:Entry)=>publication(r)
const batchReady=(op:string,rows:Entry[])=>rows.filter(r=>{
 const s=batchStatus(r)
 if(op==='发布')return s!=='已发布'&&s!=='已停用'&&canPublish(r)
 if(op==='撤回发布')return s==='已发布'||s==='待发布'
 if(op==='停用')return s!=='已停用'
 if(op==='恢复为草稿')return s==='已停用'
 if(op==='分配客户')return batchCustomers.some(id=>!(r.customerIds||[]).includes(id))
 return true
})
function openBatch(op:string,rows:Entry[]){setBatchList(rows);setBatchCustomers([]);setReason('');setStorageError('');M('批量'+op)}
function batchBar(rows:Entry[]){
 if(!canWrite())return null
 const n=(op:string)=>rows.filter(r=>{
  const s=batchStatus(r)
  if(op==='发布')return s!=='已发布'&&s!=='已停用'
  if(op==='撤回发布')return s==='已发布'||s==='待发布'
  if(op==='停用')return s!=='已停用'
  if(op==='恢复为草稿')return s==='已停用'
  return false
 }).length
 return <>
  {!!n('发布')&&<button type="button" onClick={()=>openBatch('发布',rows)}><Rocket size={14}/>发布</button>}
  {!!n('撤回发布')&&<button type="button" onClick={()=>openBatch('撤回发布',rows)}><Undo2 size={14}/>撤回发布</button>}
  {!!n('停用')&&<button type="button" onClick={()=>openBatch('停用',rows)}><PowerOff size={14}/>停用</button>}
  {!!n('恢复为草稿')&&<button type="button" onClick={()=>openBatch('恢复为草稿',rows)}><Undo2 size={14}/>恢复为草稿</button>}
  <button type="button" onClick={()=>openBatch('分配客户',rows)}><Users size={14}/>分配客户</button>
  <button type="button" className="dangerText" onClick={()=>openBatch('删除',rows)}><Trash2 size={14}/>删除</button>
 </>
}
async function applyBatch(){
 if(savingStatus||!modal.startsWith('批量'))return
 const op=modal.slice(2),targets=batchReady(op,batchList)
 if(!targets.length||op==='发布'&&!reason.trim()||op==='分配客户'&&!batchCustomers.length)return
 setSavingStatus(true);setStorageError('');setBatchDone(0)
 const nextTools=[...tools],failed:string[]=[]
 let done=0
 for(const r of targets){
  try{
   if(op==='删除'||op==='分配客户'){
    const product=op==='删除'?{...r,deleted:true}:{...r,customerIds:[...new Set([...(r.customerIds||[]),...batchCustomers])]}
    nextTools[r.id]=live?(await persist('product',{id:r.id,row:product})).product:product
   }else{
    const status=op==='发布'?'已发布':op==='停用'?'已停用':'草稿'
    const text=op+' · '+r.identifier+' v'+r.version+(reason.trim()?' · '+reason.trim():'')
    let product={...r,status}
    if(live)product=(await persist('dev',{id:r.id,version:r.version,note:reason.trim(),action:op==='发布'?'release':'status',status,text})).product
    else logProduct(product,text,r,true)
    nextTools[r.id]=product
   }
   done++;setBatchDone(done)
  }catch(e){failed.push(r.name+'：'+(e as Error).message)}
 }
 const next={...catalog,tools:nextTools}
 try{
  if(live){if(await reload()){setLogs(dated(cloud.logs));setCatalog(cloud.catalog)}else setCatalog(next)}
  else{localStorage.setItem(storageKey('prism-catalog'),JSON.stringify(next));setCatalog(next)}
 }catch(e){failed.push((e as Error).message)}
 J(0);revise(v=>v+1)
 if(failed.length)setStorageError('已完成 '+done+' 条。'+failed.join('；'))
 else M('')
 setSavingStatus(false)
}
const bin=canWrite()&&entryPage&&deleted.length>0?<button className="bin" onClick={()=>M('已删除')}>已删除 · {deleted.length}</button>:null

const [range,setRange]=state<string[]>([])
const current=logs.filter(l=>page===6&&range.length?l.t>=+new Date(range[0]+'T00:00:00')&&l.t<=+new Date(range[1]+'T23:59:59.999'):l.a<days),prev=logs.filter(l=>l.a>=days&&l.a<2*days)
function metrics(ls:typeof logs){return [ls.length,new Set(ls.map(x=>x.c+":"+x.task)).size,new Set(ls.map(x=>x.c)).size,ls.length?ls.filter(x=>x.ok).length/ls.length*100:0]}
const totals=metrics(current),last=metrics(prev)
const daily=Array.from({length:days},(_,i)=>{let a=days-1-i,m=metrics(current.filter(l=>l.a===a));return {label:date(now-a*day),v:m[0],tasks:m[1],m}})
const rank=names.map((name,p)=>({p,name,count:current.filter(x=>x.p===p).length})).filter(r=>!tools[r.p].deleted).sort((a,b)=>b.count-a.count)
const due=keys.filter(k=>!k.paused&&k.end!==null&&k.end>now&&k.end-now<=7*day)
const download=React.useRef<()=>void>(()=>{})
const company=(c:number)=><button className="link" onClick={()=>detail(c)}>{clients[c]}</button>
const nameCounts=new Map<string,number>()
for(const n of names)nameCounts.set(n,(nameCounts.get(n)||0)+1)
const productLabels=names.map((n,i)=>nameCounts.get(n)!>1?n+' · '+tools[i].identifier:n)
const assigned=(r:Entry)=>(r.customerIds||[]).map(id=>people[id]?.name+(people[id]?.deleted?'（已删除）':''))
const product=(p:number)=><button className="item" aria-label={productLabels[p]} onClick={()=>edit(tools[p],'详情')}>{kind[p]===5?<span className="tile" style={{background:"#eef3ff",color:"#476ada"}}><Monitor size={18}/></span>:<Logo p={p}/>}<span className="catalogName"><span title={names[p]}>{names[p]}</span><small title={tools[p].identifier}>{tools[p].identifier}</small></span></button>
const badge=(s:string)=><span className={'pill '+(['成功','正常','活跃','已发布'].includes(s)?'good':s==='失败'?'bad':'warn')}>{s}</span>
function exportData(){if(page===6||page===7)return download.current();writeLogs(current)}
function writeLogs(filtered:typeof logs){const quote=(v:string|number)=>typeof v==='number'?v:'"'+(/^[=+@-]/.test(v)?"'":"")+v.replaceAll('"','""')+'"';let csv=['时间,客户,产品,类型,任务编号,耗时ms,状态',...filtered.map(l=>[stamp(l.t),clients[l.c],productLabels[l.p],types[kind[l.p]],'T'+l.task,l.ms,l.ok?'成功':'失败'].map(quote).join(','))].join('\r\n');let a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv'}));a.download='调用记录.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500)}
const toolActions=<>{!route&&(page===6||page===7)&&<button className="primary" onClick={exportData}><Download size={16}/>导出记录</button>}{canWrite()&&!route&&page===5&&<button className="primary addEntry" onClick={()=>(A(''),M('新增授权'))}><Plus size={16}/>新增授权</button>}{canWrite()&&page===4&&<button onClick={()=>{setStorageError('');M('导入企业客户')}}>导入表格</button>}{canWrite()&&entryPage&&<button className="primary addEntry" onClick={()=>edit(empty(entryType,entries.length),'新增')}><Plus size={16}/>新增{labels[entryType]}</button>}</>
const shared={download,range,setRange,toolActions,bin,id:page,days,setDays:N,index:idx,size,jump:J,resize:setSize}
const initialFilters:Record<string,string[]>={}
if(cust>=0)initialFilters['企业客户']=[clients[cust]]
if(prod>=0)initialFilters['产品名称']=[productLabels[prod]]

const products=rank.filter(r=>!tools[r.p].deleted&&(page===7||kind[r.p]===entryType)).map(r=>({...r,entry:tools[r.p],m:metrics(current.filter(l=>l.p===r.p))}))
const customers=clients.map((n,c)=>{
 const ls=current.filter(l=>l.c===c)
 return {n,c,count:ls.length,num:keys.filter(k=>k.c===c).length,tasks:metrics(ls)[1],time:ls[0]?.t||0,status:ls.length?'活跃':'无上报'}
})
const keyStatus=(k:Key)=>k.paused?'已暂停':k.end!==null&&k.end<=now?'已到期':'正常'
const masked=(k:Key)=>(live?'pk_••••':'demo_••••')+k.id.slice(-4)
const analytics=page===7
const [reportId,showReport]=state<number|null>(null)
const [reportVersion,setReportVersion]=state('')
const reportTool=reportId===null?null:tools[reportId]
const reportVersions=reportTool?[reportTool,...reportTool.history||[]]:[]
const reportRow=reportVersions.find(v=>v.version===reportVersion)||reportVersions[0]
const inspectReport=(id:number)=>{showReport(id);setReportVersion(tools[id].version);window.scrollTo(0,0)}
const grid=<div className="panels"><section><header>调用趋势<div className="legend"><i/>调用次数<i/>业务任务</div></header><div className="chart"><Chart data={daily} id="main"/></div></section>
<section><header>产品调用排行<button className="more" onClick={()=>go(page?6:7)}>{page?'调用记录':'查看全部'} <ChevronRight size={15}/></button></header>
{rank.slice(0,5).map(({p,count,name},i)=><button key={p} className="rank" onClick={()=>go(6,-1,p)}><b>{i+1}</b><Logo p={p}/><span className="grow">{name}<span className="bar"><span style={{width:count/Math.max(rank[0].count,1)*100+'%',background:palette[p%5]}}/></span></span><strong>{fmt(count)}</strong></button>)}</section></div>
const [mobile,setMobile]=state(innerWidth<=950)
const [drawer,setDrawer]=state(false)

useEffect(()=>{
 const query=matchMedia('(max-width:950px)')
 const change=()=>{setMobile(query.matches);setDrawer(false)}
 query.addEventListener('change',change)
 return ()=>query.removeEventListener('change',change)
},[])
useEffect(()=>{if(modal)setDrawer(false)},[modal])
const compact=!mobile&&collapsed
const rail=useRef<HTMLElement>(null)
useEffect(()=>{
 const side=rail.current,mark=side?.querySelector<HTMLElement>('.sideMark')
 if(!side||!mark)return
 const place=(btn:HTMLElement|null)=>{
  if(!btn){mark.style.opacity='0';return}
  mark.style.opacity='1'
  mark.style.width=btn.offsetWidth+'px'
  mark.style.height=btn.offsetHeight+'px'
  mark.style.transform='translate('+btn.offsetLeft+'px,'+btn.offsetTop+'px)'
 }
 const active=()=>side.querySelector<HTMLElement>('.navItem.on')
 const itemAt=(node:EventTarget|null)=>node instanceof Element?node.closest<HTMLElement>('.navItem'):null
 const hover=()=>side.querySelector<HTMLElement>('.navItem:hover')
 let last:HTMLElement|null=null
 const move=(e:PointerEvent)=>{
  const btn=itemAt(e.target)
  if(!btn)return
  last=btn
  place(btn)
 }
 const leave=()=>{last=null;place(active())}
 const sync=()=>place(hover()||itemAt(document.activeElement)||last||active())
 place(active())
 side.classList.add('tracking')
 side.addEventListener('pointermove',move)
 side.addEventListener('pointerleave',leave)
 side.addEventListener('scroll',sync)
 side.addEventListener('focusin',sync)
 const watch=new ResizeObserver(sync)
 watch.observe(side)
 return ()=>{
  side.classList.remove('tracking')
  side.removeEventListener('pointermove',move)
  side.removeEventListener('pointerleave',leave)
  side.removeEventListener('scroll',sync)
  side.removeEventListener('focusin',sync)
  watch.disconnect()
 }
},[mobile,drawer,compact,page])
function item(i:number){
 const Icon=icons[i]
 return <button key={i} aria-label={pages[i]} aria-current={page===i?'page':undefined} title={compact?pages[i]:undefined} className={page===i?'navItem on':'navItem'} onClick={()=>{setDrawer(false);go(i)}}><Icon size={19}/><span className="txt">{pages[i]}</span></button>
}
const toggle=()=>{if(mobile)setDrawer(v=>!v);else{localStorage.setItem(storageKey('rail'),String(!collapsed));B(!collapsed)}}
const search=()=>{M('全局搜索')}
const account=(active:string)=><Account modal={active} open={M} count={tools.filter(t=>t.pack&&!t.deleted).length}/>
const sidebar=<aside ref={rail} className="side" aria-label="主导航">
<i className="sideMark" aria-hidden="true"/>
<div className="logo"><button aria-label="首页" onClick={()=>go(0)}><PrismMark/><span className="txt">棱镜 AI</span></button>
<button aria-label={mobile?'关闭导航':compact?'展开菜单':'折叠菜单'} onClick={toggle}><PanelLeft/></button></div>
<button className="query" title="搜索" onClick={search}><Search/><span className="txt">搜索…</span><kbd>Ctrl K</kbd></button>
<small>工作平台</small>{[0,4,1,2,3,16,13,7].map(item)}
<small>研发中心</small>{[8,9,10,11].map(item)}
<small>管理</small>{[5,14,6,15,12].filter(canViewPage).map(item)}
<div className="spacer"/>
<div className="news"><div><Sparkles/>工作提醒</div><button onClick={()=>M('到期提醒')}>即将到期 · {due.length}</button><button onClick={()=>go(4)}>客户跟进</button><button onClick={()=>go(6)}>全部调用记录</button></div>
<button title="帮助中心" onClick={()=>M('帮助中心')}><CircleHelp/><span className="txt">帮助中心</span></button>
<button title="指标说明" onClick={()=>M('指标说明')}><BookOpen/><span className="txt">指标说明</span></button>
{account("")}
</aside>
if(sessionStorage.getItem(storageKey('prism-exit'))==='1')return account('入口')
return <div className={compact?'app small':'app'}>
{mobile?<D.Root open={drawer} onOpenChange={setDrawer}><D.Portal><D.Overlay className="drawer-bg"/><D.Content aria-describedby={undefined} asChild><div><D.Title style={{position:'absolute',clipPath:'inset(100%)'}}>导航菜单</D.Title>{sidebar}</div></D.Content></D.Portal></D.Root>:sidebar}
<main><nav><button className="mobileToggle" aria-label="打开导航" onClick={toggle}><PanelLeft size={18}/></button><h1>{route?'产品详情':pages[page]}</h1>{!canWrite()&&<span className="pill warn">只读</span>}<div className="grow"/><div className="actions"><button onClick={()=>M('AI 运营简报')}><Sparkles size={16}/>AI 简报</button><button aria-label="更多操作" onClick={()=>M('更多操作')}><ChevronDown size={14}/></button></div></nav>
<article>
{!route&&page===15&&canViewPage(15)&&<Accounts/>}
{sharing&&<ProductShare product={sharing} status={publication(sharing)} keys={keys} clients={clients} close={()=>setSharing(null)} refresh={()=>reread().catch(()=>{})}/>}
{!route&&(page===13||page===14)&&<Shares key={page} page={page} keys={keys} clients={clients} go={go} refresh={()=>{reread().catch(()=>{})}}/>}
{(route||page>=8&&page<=12&&canViewPage(page))&&<Development refresh={()=>{if(live)reread().catch(()=>{})}} addSample={commit} key={page+'-'+(route?.id??'list')+'-'+(route?.tab??0)} route={route} page={page} tools={tools} clients={clients} customers={people.filter(p=>!p.deleted).map(p=>({id:p.id,name:p.name}))} keys={keys} logs={current} days={days} open={openProduct} back={back} go={go} edit={r=>edit(r,'编辑')}/>}
<div hidden={!!route}>{page===0?<Overview clients={clients} live={people.map(r=>!r.deleted)} logs={logs} go={go} detail={detail} open={M} people={people} licenses={keys}/>:null}
{analytics&&!route&&live&&<div className="vh vhAnalysis"><div className="vhTabs"><button aria-pressed={!reportTool} onClick={()=>showReport(null)}>用量概览</button><button disabled={!products.length} aria-pressed={!!reportTool} onClick={()=>{if(!reportTool||reportTool.deleted)inspectReport(products[0].p)}}>评测报告</button></div>
 {reportTool&&!reportTool.deleted&&reportRow&&<section><div className="vhPair">
 <label>产品<select aria-label="评测产品" value={reportId!} onChange={e=>inspectReport(+e.target.value)}>{products.map(x=><option key={x.p} value={x.p}>{productLabels[x.p]}</option>)}</select></label>
 <label>版本<select aria-label="评测版本" value={reportRow.version} onChange={e=>setReportVersion(e.target.value)}>{reportVersions.map(x=><option key={x.version} value={x.version}>v{x.version}</option>)}</select></label>
 <button className="blue" onClick={()=>openProduct(reportTool,2,reportRow.version)}>版本管理</button></div>
 {reportRow.pack&&cloud.dev[reportTool.id]?.tests?.[reportRow.version]?.result==='通过'?<Evaluation key={reportTool.id+'-'+reportRow.version} url={window.origin+'/main/api/prism/admin/evaluation/'+reportTool.id+'/'+encodeURIComponent(reportRow.version)} version={reportRow.version}/>:<button onClick={()=>openProduct(reportTool,3,reportRow.version)}>请先完成合规检查</button>}</section>}</div>}
{analytics&&(!live||!reportTool||reportTool.deleted)&&<><div className="cards">{['调用总次数','业务任务数','活跃客户数','调用成功率'].map((name,i)=>{let I=[Activity,Workflow,Users,CheckCheck][i],diff=last[i]?(totals[i]/last[i]-1)*100:0,color=[palette[0],palette[1],palette[3],palette[2]][i];return <section key={name}><div className="metric"><span className="tile" style={{color,background:color+'14'}}><I size={18}/></span>{name}</div><h2>{i===3?totals[i].toFixed(2)+'%':fmt(totals[i])}</h2><div className="diff">较上期 <span style={{color:diff<0?'#de665e':'#099f74'}}>{diff<0?<ArrowDownRight size={14}/>:<ArrowUpRight size={14}/>}{Math.abs(diff).toFixed(1)}%</span></div><div className="spark"><Chart mini color={color} id={'s'+i} data={daily.map(x=>({v:x.m[i]-Math.min(...daily.map(y=>y.m[i]))+0.01}))}/></div></section>})}</div>{grid}</>}
<div key={revision}>
{page===16&&<PagedTable {...shared} batch={rows=>batchBar(rows.map(r=>r.entry))} heads="系统名称 交付方式 内部仓库 所属客户 版本 状态 操作"
 data={products.sort((a,b)=>b.p-a.p)} identity={r=>String(r.p)} initial={{}}
 searchText={({entry:r})=>[r.identifier,r.owner,r.systemUrl,r.repo?.url,r.mirror?.url,r.installer?.file,r.pack?.file].join(' ')}
 facets={{'所属客户':({entry:r})=>r.customerIds?.length?assigned(r):['未分配'],'交付方式':({entry:r})=>r.runtime,'状态':({entry:r})=>publication(r)}}
 values={({entry:r})=>[r.name,r.runtime,r.repo?.commit||r.mirror?.commit||'',assigned(r).join('、')||'未分配','v'+r.version,publication(r)]}
 cells={({entry:r})=>{
  const git=r.repo||r.mirror
  return [product(r.id),<span title={r.systemUrl||r.installer?.file||r.pack?.file}>{r.runtime}</span>,
   git?.commit?<a className="blue" title={gitShown(git.url)+' · '+git.commit} href={gitOpen(git.url.replace(/\.git$/,'')+'/src/commit/'+git.commit)} target="_blank" rel="noopener noreferrer">{git.commit.slice(0,10)} ↗</a>:live?'未绑定':'本地预览',
   <span className="catalogClients" title={assigned(r).join('、')}>{assigned(r).join('、')||'未分配'}</span>,'v'+r.version,badge(publication(r)),rowActions(r)]
 }}/>}
{((page===7&&(!live||!reportTool||reportTool.deleted))||productPage&&page!==16)&&<PagedTable {...shared} batch={page!==7?rows=>batchBar(rows.map(r=>r.entry)):undefined} heads={page!==7?'产品名称 来源 所属客户 版本 调用次数 活跃客户 成功率 状态 操作':'产品名称 类型 版本 调用次数 活跃客户 成功率 状态 操作'}
 data={page===7?products:products.sort((a,b)=>b.p-a.p)} identity={r=>String(r.p)} initial={{}}
 searchText={r=>[r.entry.pack?.name,r.entry.pack?.hash,r.entry.pack?.file,r.entry.repo&&gitShown(r.entry.repo.url),r.entry.repo?.commit,r.entry.repo?.path,...(r.entry.history||[]).map(v=>[v.version,v.repo?.url,v.repo?.commit,v.pack?.hash,v.pack?.file].join(' '))].join(' ')+' '+r.entry.identifier+' '+r.entry.owner} facets={{...(page!==7?{'所属客户':({entry}:typeof products[number])=>entry.customerIds?.length?assigned(entry):['未分配'],'来源':(r:typeof products[number])=>sourceLabel(r.entry)}:{}),'状态':r=>publication(r.entry),'类型':r=>types[kind[r.p]],'成功率':r=>r.m[3]>=98?'98% 及以上':r.m[3]>=95?'95% 至 98% 以下':'低于 95%','版本':r=>'v'+r.entry.version}}
 values={({p,name,count,m})=>[name,...(page!==7?[sourceLabel(tools[p]),assigned(tools[p]).join('、')||'未分配']:[types[kind[p]]]),'v'+tools[p].version,count,m[2],+m[3].toFixed(1),publication(tools[p])]}
 cells={({p,count,m})=>[product(p),...(page!==7?[sourceLabel(tools[p]),<span className="catalogClients" title={assigned(tools[p]).join('、')}>{assigned(tools[p]).join('、')||'未分配'}</span>]:[types[kind[p]]]),'v'+tools[p].version,fmt(count),m[2],count?m[3].toFixed(1)+'%':'—',badge(publication(tools[p])),page!==7?rowActions(tools[p]):<div className="entryActions">{live&&<button className="blue" onClick={()=>inspectReport(p)}>评测报告</button>}<button className="blue" onClick={()=>go(6,-1,p)}>调用记录</button></div>]}/>}
{page===4&&<PagedTable {...shared} heads="企业客户 授权数 调用次数 业务任务 最近调用 状态 操作"
 data={customers.filter(r=>!people[r.c].deleted).sort((a,b)=>a.c<defaults.people.length&&b.c<defaults.people.length?a.c-b.c:b.c-a.c)} searchText={r=>[people[r.c].contact,people[r.c].email,people[r.c].owner].join(' ')} identity={r=>String(r.c)} initial={{}} facets={{'状态':r=>r.status,'调用次数':r=>!r.count?'无调用':r.count<100?'1 至 99 次':r.count<500?'100 至 499 次':'500 次及以上'}}
 values={r=>[r.n,r.num,r.count,r.tasks,r.time,r.status]}
 cells={r=>[company(r.c),r.num,r.count,r.tasks,r.time?stamp(r.time):'—',badge(r.status),rowActions(people[r.c])]}/>}
{page===5&&<PagedTable {...shared} heads="企业客户 授权密钥 套餐 到期日期 状态 操作" data={keys} identity={k=>k.id} initial={initialFilters}
 facets={{'企业客户':k=>clients[k.c],'套餐':k=>k.plan,'状态':keyStatus,'有效期':k=>k.end===null?'永久有效':k.end<=now?'已到期':k.end-now<=7*day?'7 天内到期':'超过 7 天'}}
 values={k=>[clients[k.c],masked(k),k.plan,k.end??Number.MAX_SAFE_INTEGER,keyStatus(k)]}
 cells={k=>[company(k.c),masked(k),k.plan,k.end===null?'永久有效':new Date(k.end).toLocaleDateString(),badge(keyStatus(k)),<button className="blue" onClick={()=>keyDetail(k)}>{canWrite()?'管理':'详情'}</button>]}/>}
{page===6&&<PagedTable {...shared} heads="调用时间 企业客户 产品名称 类型 耗时 状态 操作" data={current} identity={l=>l.id||l.task+'-'+l.t+'-'+l.ms} initial={initialFilters}
 facets={{'企业客户':l=>clients[l.c],'产品名称':l=>productLabels[l.p],'类型':l=>types[kind[l.p]],'状态':l=>l.ok?'成功':'失败'}}
 values={l=>[l.t,clients[l.c],productLabels[l.p],types[kind[l.p]],l.ms,l.ok?'成功':'失败']}
 searchText={l=>'T'+l.task+' '+stamp(l.t)} onExport={writeLogs}
 cells={l=>[stamp(l.t),company(l.c),product(l.p),types[kind[l.p]],(l.ms/1000).toFixed(2)+' s',badge(l.ok?'成功':'失败'),<button className="blue" onClick={()=>{E(l);M('调用详情')}}>详情</button>]}/>}
</div></div></article></main>
<D.Root open={!!modal} onOpenChange={v=>{if(!v&&!savingStatus&&!savingKey)M('')}}><D.Portal><D.Overlay className="overlay"/><D.Content aria-describedby={undefined} className={modal==='全局搜索'?'gs-modal':licenseModal?'dialog licenseGate':modal==='导入企业客户'?'dialog catalog importer':isPanel?'dialog catalog':'dialog'}>{modal==='全局搜索'?<GlobalSearch pages={pages} icons={icons} page={page} people={people} tools={tools} keys={keys} grants={cloud.dev} go={go} product={r=>openProduct(r)} customer={detail} license={keyDetail}/>:licenseModal?<AgentGate current={modal==='授权详情'?selected:undefined} clients={people} customer={cust>=0&&people[cust]&&!people[cust].deleted?cust:people.findIndex(r=>!r.deleted)} name={selected?clients[selected.c]:''} live={live} secret={secret} masked={selected?masked(selected):''} notice={notice} saving={savingKey} save={save}/>:<GateFrame title={modal} disabled={savingStatus}>
{modal==='更多操作'&&<><button className="row" onClick={search}>全局搜索</button>{canWrite()&&<button className="row" onClick={()=>(A(''),M('新增授权'))}>新增授权</button>}<button className="row" onClick={exportData}>{page===6||page===7?'导出筛选结果':'导出近 '+days+' 天调用记录'}</button></>}
{modal==='AI 运营简报'&&<><p>{live?'基于已上报的调用记录汇总':'本地演示 · 由模拟数据汇总'}</p><h3>近 {days} 天共有 {totals[2]} 家活跃客户</h3><p>完成 {totals[1]} 项业务任务，调用 {totals[0]} 次。{rank[0]?.count?rank[0].name+' 使用最多。':''}</p><button className="row" onClick={()=>M('到期提醒')}>未来 7 天有 {due.length} 份授权到期 <ChevronRight/></button></>}
{modal&&account(modal)}
 {modal.startsWith('批量')&&(()=>{
 const op=modal.slice(2),ready=batchReady(op,batchList),blocked=batchList.length-ready.length
 return <>
 {batchPending&&<ActionStatus phase={{working:'正在'+op+' '+ready.length+' 条',done:'已'+op,error:op+'失败'}} detail={'已处理 '+batchDone+' / '+ready.length+' 条'} status={storageError?'error':'working'}/>}
 <p>已选 {batchList.length} 条{op!=='分配客户'&&ready.length!==batchList.length?'，其中 '+ready.length+' 条可以'+op:''}。</p>
 {op==='发布'&&<>
  <p>发布后，已授权客户可使用对应版本。未通过检查的产品会留在原状态。</p>
  {!!ready.length&&<input placeholder="填写变更说明" maxLength={160} value={reason} onChange={e=>setReason(e.target.value)}/>}
  {!ready.length&&<p>这些产品还不能发布，请先在合规检查中完成版本检查。</p>}
 </>}
 {op==='分配客户'&&<><CustomerPicker people={people} selected={batchCustomers} disabled={savingStatus} update={setBatchCustomers}/><p>所选客户会追加到这些产品，已有归属保持不变。</p></>}
 {(op==='撤回发布'||op==='停用')&&<p>客户将无法继续下载或调用这些产品，已有授权关系保留。</p>}
 {op==='恢复为草稿'&&<p>恢复后仍需手动发布，客户才能使用。</p>}
 {op==='删除'&&<p>将从当前列表和全局搜索中移除，历史调用记录保留。可在本页的「已删除」中恢复。</p>}
 {!!blocked&&op!=='发布'&&op!=='分配客户'&&<p>其余 {blocked} 条当前状态不适用，会保持不变。</p>}
 <ul className="batchNames">{(op==='发布'||op==='分配客户'?batchList:ready).slice(0,8).map(r=><li key={r.id}>{r.name} · {r.identifier} · {batchStatus(r)}{op==='发布'&&!canPublish(r)?' · 未通过检查':''}</li>)}</ul>
 {batchList.length>8&&<p>还有 {batchList.length-8} 条未列出。</p>}
 {storageError&&<p role="alert">{storageError}</p>}
 <footer><button disabled={savingStatus} onClick={()=>M('')}>取消</button>
 <button className={'primary'+(op==='删除'||op==='撤回发布'||op==='停用'?' destructive':'')} disabled={savingStatus||!ready.length||op==='发布'&&!reason.trim()||op==='分配客户'&&!batchCustomers.length} aria-busy={savingStatus} onClick={applyBatch}>{savingStatus?<span className="busyDots">正在{op}</span>:'确认'+op+(ready.length?' · '+ready.length+' 条':'')}</button></footer>
 </>
})()}
{modal==='更改发布状态'&&<>
 <h3>{entry.name}</h3><p>{entry.identifier} · {publication(entry)} → {publishing?'已发布':operation==='停用'?'已停用':'草稿'}</p>
 {statusPending&&<ActionStatus phase={{working:'正在'+operation,done:operation+'完成',error:operation+'失败'}} detail={entry.identifier+' · v'+entry.version} status={storageError?'error':'working'}/>}
 {publishing?<><p>发布 v{entry.version} 后，已授权客户可使用此版本。</p>
 {canPublish(entry)?<input placeholder="填写变更说明" maxLength={160} value={reason} onChange={e=>setReason(e.target.value)}/>:<p>请先在合规检查中完成版本检查。</p>}</>:
 <p>{operation==='恢复为草稿'?'恢复后仍需手动发布，客户才能使用。':'客户将无法继续下载或调用该产品，已安装的 Guard 包会在下次验权时停止。已有授权关系保留。'}</p>}
 {storageError&&<p role="alert">{storageError}</p>}
 <footer><button disabled={savingStatus} onClick={()=>M('')}>取消</button>
 {publishing&&!canPublish(entry)?<button className="primary" onClick={()=>{M('');openProduct(entry,3)}}>前往检查</button>:
 <button className={'primary'+(['撤回发布','停用'].includes(operation)?' destructive':'')} disabled={savingStatus||publishing&&!reason.trim()} aria-busy={savingStatus} onClick={applyStatus}>{savingStatus?<span className="busyDots">正在{operation}</span>:'确认'+operation}</button>}</footer>
 </>}
{modal==='导入企业客户'&&<><Customers people={people} save={async list=>{
 const next={...catalog,people:[...people,...list]}
 try{if(live)await persist('customers',{rows:list});else localStorage.setItem(storageKey('prism-catalog'),JSON.stringify(next))}
 catch(e){setStorageError((e as Error).message);return}
 setCatalog(next);go(4)
}}/>{storageError&&<p role="alert">{storageError}</p>}</>}
{modal==='帮助中心'&&<p>按 Ctrl + K 搜索客户或产品。点击企业客户查看使用记录，在授权管理中发放、续期或暂停密钥。</p>}
{modal==='指标说明'&&<p>活跃客户按时间段内有调用记录的企业去重，业务任务按任务编号去重。月活跃和周活跃分别统计最近 30 天和 7 天。统计范围为最近 5 万条调用。</p>}
{modal==='留存明细'&&<p>留存率为上期活跃且本期仍有调用的客户占上期活跃客户的比例。</p>}
{modal==='跟进日程'&&<><p>本周演示日程</p>{Array.from({length:7},(_,i)=><React.Fragment key={i}>{[0,7].map((j)=>{let c=(i-new Date().getDay()+7)%7+j;return people[c]&&!people[c].deleted&&<button className="row" key={c} onClick={()=>detail(c)}>周{'日一二三四五六'[i]} {j?'10:30':'9:00'} <span>{clients[c]}</span></button>})}</React.Fragment>)}</>}
{modal==='到期提醒'&&(due.length?due.map(k=><button className="row" key={k.id} onClick={()=>keyDetail(k)}>{clients[k.c]}<span>{Math.ceil((k.end!-now)/day)} 天后到期</span></button>):'未来七天没有授权到期')}
{modal==='已删除'&&deleted.map(r=><button key={r.id} className="row" onClick={()=>edit(r,'恢复')}>{r.type===4?r.name:productLabels[r.id]}<span>恢复</span></button>)}
{isPanel&&<EntryPanel switchType={type=>edit(empty(type,entry.id),'新增')} people={people} key={mode+entry.id} entry={entry} mode={mode} all={entry.type===4?people:tools} change={m=>edit(entry,m)} commit={commit} cancel={()=>M('')}
 keys={keys.filter(k=>k.c===entry.id).length} days={days} stats={metrics(current.filter(l=>entry.type===4?l.c===entry.id:l.p===entry.id))}
 links={(entry.type===4?productLabels:clients).map((name,i)=>{
 const c=entry.type===4?entry.id:i,p=entry.type===4?i:entry.id
 return {name,count:current.filter(l=>l.c===c&&l.p===p).length,visit:()=>go(6,c,p)}
 }).filter(l=>l.count).sort((a,b)=>b.count-a.count)}
 history={()=>entry.type===4?go(6,entry.id):go(6,-1,entry.id)} licenses={()=>go(5,entry.id)}/>}
{isPanel&&storageError&&<p role="alert">{storageError}</p>}

{modal==='调用详情'&&<>{[['企业客户',clients[event.c]],['产品',names[event.p]],['调用时间',stamp(event.t)],['执行结果',event.ok?'成功':'失败'],['耗时',event.ms+' ms'],['版本',event.version||'—'],['任务编号','T'+event.task]].map(([s,v])=><div className="row" key={s}>{s}<strong>{v}</strong></div>)}<h3>同一业务任务</h3>{current.filter(l=>l.c===event.c&&l.task===event.task).map(l=><button key={l.t} className="row" onClick={()=>E(l)}>{names[l.p]} {stamp(l.t)}{badge(l.ok?'成功':'失败')}</button>)}</>}
</GateFrame>}
</D.Content></D.Portal></D.Root></div>}
const root=createRoot(document.getElementById('root')!)
function PrismMark({loading=false}:{loading?:boolean}){
 return <svg viewBox="221 202 583 583" fill="currentColor" aria-hidden="true">
  {loading&&<defs><linearGradient id="bootShine" gradientUnits="userSpaceOnUse" x1="0" x2="900" gradientTransform="skewX(-16)">
   <stop offset=".27" stopColor="#171924"/><stop offset=".4" stopColor="#5e43cf"/>
   <stop offset=".49" stopColor="#548bff"/><stop offset=".55" stopColor="#4adbd0"/><stop offset=".73" stopColor="#171924"/>
   <animateTransform attributeName="gradientTransform" type="translate" additive="sum" values="-400 0;-400 0;850 0;850 0" keyTimes="0;.16;.79;1" dur="2.6s" repeatCount="indefinite"/>
  </linearGradient></defs>}
  <path d="M470 235H555L673 442L565 572L527 547L507 403H375z"/>
  <path d="M496 416V544Q496 547 493 549L407 610L485 753H293Q286 753 282 747L235 665Q231 657 235 649L345 456z"/>
  <path d="M695 482L575 578L637 628L633 633L528 577Q515 571 502 577L424 613L534 753H731Q738 753 742 747L790 665Q794 657 790 649z"/>
 </svg>
}
const previewBoot=import.meta.env.DEV&&!live&&new URLSearchParams(location.search).get('preview')==='loading'
if(live||previewBoot)root.render(<div className="prismBoot" role="status" aria-label="正在加载棱镜 AI">
 <PrismMark loading/>
 <span aria-hidden="true">棱镜 AI</span>
</div>)
load().then(()=>{
 if(previewBoot)window.setTimeout(()=>root.render(<App/>),5000)
 else root.render(<App/>)
 if(live){
  // Role changes become visible in an existing tab without giving a stale UI more authority.
  const checkRole=async()=>{
   try{const next=await memberApi('portal');if(next.role!==profile?.role)location.reload()}catch{}
  }
  window.setInterval(()=>{if(!document.hidden)void checkRole()},15000)
  window.addEventListener('focus',checkRole)
 }
}).catch(e=>root.render(<div style={{padding:32}}><h3>棱镜 AI</h3><p>{e.message}</p><button onClick={()=>location.reload()}>重新加载</button><button onClick={()=>window.parent.postMessage('prism:return',window.origin)}>返回工作台</button></div>))
