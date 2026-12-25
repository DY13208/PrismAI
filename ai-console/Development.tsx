import {packageHash} from './package-hash'
import {live,api,readDev,change as persist,cloud,gitShown} from './live'
import {storageKey} from './scope'
import {makeExample} from './sample'
import React,{useState} from 'react'
import {GitBranch,Package,ShieldCheck,CloudOff,Box,Building2,Link2,Unlink,ArrowLeft,ArrowRight,ChevronRight,FileArchive,Download,Pencil,Plus,Check,Clock3,KeyRound,Settings2,FolderGit2,ScrollText,Activity,History,FileCode2,Info} from 'lucide-react'
import {GateFrame} from './GateFrame'
import * as D from '@radix-ui/react-dialog'
import Sync from './Sync'
import {Connect,Service} from './Access'
import PagedTable from './PagedTable'
import {type Entry,labels} from './Catalog'
import {sourceLabel,Version,type Snapshot} from './Source'
import {inspect} from './inspect.mjs'
import {BlobReader,TextWriter,ZipReader} from '@zip.js/zip.js'
import {storePackage,downloadFile} from './Packages'
import './development.css'
import VersionHistory from './VersionHistory.jsx'
import Evaluation from './Evaluation.jsx'

const tabs=['基本信息','源代码','版本管理','合规检查','客户授权','使用统计','操作日志']
const tabIcons=[Info,FileCode2,History,ShieldCheck,KeyRound,Activity,ScrollText]
type Key={id:string,c:number,paused:boolean,end:number|null,plan:string}
type Log={c:number,t:number,ok:boolean,ms:number,p:number}
type Test={date:number,result:string,reason:string,source:string}
type Audit={date:number,text:string}
type RecordInfo={releases?:Record<string,{date:number,note:string}>,tests:Record<string,Test>,grants:string[],active?:string,audit:Audit[]}
type State=Record<string,RecordInfo>
const fresh=():RecordInfo=>({tests:{},grants:[],audit:[]})
export function canPublish(r:Entry){
 const test=testOf(read()[identity(r)]||fresh(),r)
 return test?.result==='通过'||(!live&&!!r.repo?.commit&&test?.result==='待人工复核')
}
export function publication(r:Entry){
 const active=read()[identity(r)]?.active
 return active===r.version?'已发布':active?'待发布':r.status
}
const dbKey=storageKey('prism-dev-v1')
const read=():State=>live?readDev():JSON.parse(localStorage.getItem(dbKey)||'{}')
const identity=(r:Entry)=>String(r.id)
const signature=(v:Snapshot)=>v.pack?.hash||JSON.stringify(v.repo)||'-'
const time=(n?:number)=>n?new Date(n).toLocaleString('zh-CN',{hour12:false}):'—'
const size=(n:number)=>n>1048576?(n/1048576).toFixed(1)+' MB':(n/1024).toFixed(1)+' KB'
const mark=(s:string)=><span className={'pill '+(['通过','已发布','已绑定','正常'].includes(s)?'good':s==='未通过'?'bad':'warn')}>{s}</span>
export function logProduct(r:Entry,text:string,previous?:Entry,statusChange=false){
 const data=read(),key=identity(r),d=data[key]||fresh()
 if(statusChange&&r.status==='已发布')d.active=r.version
 else if(statusChange||r.status==='已停用')delete d.active
 else if(previous?.status==='已发布'&&previous.version!==r.version&&!d.active)d.active=previous.version
 d.audit.unshift({text,date:Date.now()})
 data[key]=d
 localStorage.setItem(dbKey,JSON.stringify(data))
}
function versions(r:Entry):Snapshot[]{return [r,...r.history||[]]}
function testOf(d:RecordInfo,v:Snapshot){
 const t=d.tests[v.version]
 return t?.source===signature(v)?t:undefined
}
type Props={refresh:()=>void;addSample:(r:Entry)=>void;page:number;tools:Entry[];clients:string[];keys:Key[];logs:Log[];days:number;edit:(r:Entry)=>void;go:(i:number,c?:number,p?:number)=>void;open:(r:Entry,tab?:number,v?:string)=>void;back:()=>void;route?:{id:number,tab:number,version:string}}
export function Development(props:Props){
 const {page,tools,open,route,edit}=props
 const [,S]=useState(read),[msg,say]=useState(''),[busy,wait]=useState(false)
 const [idx,jump]=useState(0),[count,resize]=useState(10)
 const [picker,pick]=useState(false)
 async function sample(){
  wait(true)
  try{props.addSample(await makeExample(tools.length));jump(0);say('已生成本地示例技能及两个 ZIP 版本。')}
  catch{say('未能生成示例，请检查本机存储。')}finally{wait(false)}
 }
 const data=read()
 async function change(r:Entry,text:string,mutate:(d:RecordInfo)=>void,note=''){
  const db=read(),k=identity(r),d=db[k]||fresh()
  const before=d.active
  mutate(d);
  if(before!==d.active&&d.active){d.releases??={};d.releases[d.active]={date:Date.now(),note}}
  if(live){
   try{
    const out=await persist('dev',{id:r.id,text,note,action:before!==d.active?'release':'grants',version:d.active,grants:d.grants})
    S(read());say(text);props.refresh()
   }catch(e){say((e as Error).message)}
   return
  }
  d.audit.unshift({text,date:Date.now()});db[k]=d
  try{localStorage.setItem(dbKey,JSON.stringify(db));S(db);say(text)}catch{say('本地存储空间不足，操作未保存')}
 }
 async function check(r:Entry,v:Snapshot){
  wait(true);say('')
  if(live){
    try{const out=await persist('dev',{id:r.id,text:'检查 v'+v.version,action:'scan',version:v.version});S(read());say(out.dev.tests[v.version].reason)}
    catch(e){say((e as Error).message)}finally{wait(false)}
    return
  }
  let result='通过',reason=''
  try{
   if(v.pack){
    const file=await storePackage(v.pack.hash).catch(()=>{throw Error('找不到本机 ZIP，请在原浏览器检查。')})
    const hash=await packageHash(file)
    if(hash!==v.pack.hash)throw Error('文件指纹与绑定时不一致。')
    const report=await inspect(file,r.type)
    if(report.version&&report.version!==v.version)throw Error('配置版本与绑定版本不一致。')
    reason='已核对文件指纹、压缩包完整性、路径及入口文件 '+report.path+'，共 '+report.files+' 个文件。'
   }else if(v.repo){
    result='待人工复核'
    reason=v.repo.commit?'已登记提交 SHA。未连接远程仓库，无法检查实际文件。':'缺少固定提交 SHA，请编辑产品补充。'
   }else throw Error('尚未绑定 ZIP 或仓库。')
  }catch(e){result='未通过';reason=e instanceof Error?e.message:'检查失败'}
  change(r,'v'+v.version+' · 基础检查'+result,d=>{d.tests[v.version]={result,reason,date:Date.now(),source:signature(v)}})
  wait(false)
 }
 async function download(v:Snapshot){
  if(!v.pack)return
  try{downloadFile(await storePackage(v.pack.hash),v.pack.file)}catch{say('下载失败，请检查文件存储。')}
 }
 const rows=tools.filter(r=>!r.deleted).flatMap(r=>{
  const d=data[identity(r)]||fresh()
  return (page===8?[r]:versions(r)).filter(v=>page!==11||v.pack).map(v=>{
   const test=testOf(d,v)
   const status=d.active===v.version?'已发布':v!==r?'历史版本':d.active?'待发布':r.status
   return {r,v,d,status,test,source:sourceLabel(v),result:test?.result||(!v.pack&&!v.repo?'未绑定':'待检查')}
  })
 })
 const r=route&&tools[route.id]
 const toast=msg&&<button className="devNote" onClick={()=>say('')}>{msg}<span>×</span></button>
 if(r&&route)return <Product {...props} route={route} r={r} d={data[identity(r)]||fresh()} change={change} check={check} busy={busy} notice={toast}/>
 if(page===12)return live?<Services/>:<Connections/>
 rows.sort((a,b)=>(b.v.saved||0)-(a.v.saved||0)||b.r.id-a.r.id)
 const totals=page===8?[['在册产品',rows.length],['代码仓库',rows.filter(x=>x.v.repo).length],['ZIP 来源',rows.filter(x=>x.v.pack&&!x.v.repo).length],['待绑定',rows.filter(x=>x.source==='未绑定').length]]:
 page===9?[['版本总数',rows.length],['已发布',rows.filter(x=>x.status==='已发布').length],['草稿',rows.filter(x=>x.status==='草稿').length],['历史版本',rows.filter(x=>x.v!==x.r).length]]:
 page===10?[['版本总数',rows.length],...['通过','待检查','未通过'].map(s=>[s,rows.filter(x=>x.result===s).length])]:
 [[live?'归档安装包':'本机安装包',rows.length],['占用空间',size(rows.reduce((n,x)=>n+(x.v.pack?.size||0),0))],[live?'已归档':'已填托管链接',rows.filter(x=>live?x.v.pack:x.v.link).length],['覆盖产品',new Set(rows.map(x=>x.r.id)).size]]
 const sections=['产品名称 类型 来源 仓库或文件 当前版本 负责人 操作','产品名称 类型 版本 来源 绑定时间 发布状态 操作','产品名称 类型 版本 来源 最近检查 检查结果 操作','产品名称 类型 版本 文件名 文件大小 存储 操作']
 type Row=typeof rows[number]
 function values({r,v,status,result,test,source}:Row){
  return [r.name,labels[r.type],...[
   [source,v.repo?gitShown(v.repo.url):v.pack?.file||'—','v'+v.version,r.owner||'—'],
   ['v'+v.version,source,time(v.saved),status],
   ['v'+v.version,source,time(test?.date),result],
   ['v'+v.version,v.pack?.file||'',v.pack?.size||0,live?'MinIO':v.link?'已填写':'未填写']
  ][page-8]]
 }
 const extra=page===9?'发布状态':page===10?'检查结果':page===11?'托管链接':'来源'
 return <div className="dev">
 <div className="devHint">{live?<><ShieldCheck size={15}/>{["ZIP 自动归档至 Gitea，仓库来源锁定到提交","发布后已授权客户可下载，支持回滚","静态检查文件、路径、入口和版本，不执行脚本","MinIO 私有存储 · 在产品来源中生成 24 小时下载链接"][page-8]}</>:<><CloudOff size={15}/>本地工作空间 · {['集中管理产品来源，仓库信息仅登记','发布与回滚仅更新本机版本状态','仅做静态检查，不执行脚本，也不代替安全审计','ZIP 保存在当前浏览器，MinIO 未连接'][page-8]}</>}</div>
 <div className="devNumbers">{totals.map(([n,v])=><div key={n}>{n}<b>{v}</b></div>)}</div>
 {toast}
 {live&&page===8&&<Sync tools={tools} open={open} refresh={props.refresh}/>}
 <PagedTable id={page} days={7} setDays={()=>{}} range={[]} setRange={()=>{}} index={idx} jump={jump} size={count} resize={resize} data={rows} heads={sections[page-8]} initial={{}} identity={x=>x.r.id+'-'+x.v.version}
 toolActions={<>{!live&&!tools.some(r=>!r.deleted&&r.pack)&&<button onClick={sample} disabled={busy}>生成本地示例</button>}<button className="primary" onClick={()=>pick(true)}><Plus size={15}/>{page===8?'绑定来源':page===9?'新建版本':page===10?'选择产品检查':'导入安装包'}</button></>}
 facets={{'类型':x=>labels[x.r.type],[extra]:x=>page===8?x.source:String(values(x)[5])}}
 searchText={x=>[x.v.identifier,x.v.repo?.commit,x.v.repo&&gitShown(x.v.repo.url),x.v.pack?.hash].join(' ')} values={values}
 cells={x=>{
 const {r,v}=x,fields:React.ReactNode[]=values(x)
 const visit=()=>open(r,[1,2,3,1][page-8],v.version)
 fields[0]=<button className="link" onClick={visit}>{r.name}</button>
 if(page===8)fields[3]=<span className="ellipsis" title={String(fields[3])}>{String(fields[3])}</span>
 if(page===9||page===10)fields[5]=mark(String(fields[5]))
 if(page===11)fields[4]=size(v.pack!.size)
 return [...fields,<div className="entryActions"><button onClick={visit}>{page===9?'管理版本':page===10?'报告':'详情'}</button>
 {page===11?<button onClick={()=>download(v)}><Download size={14}/>下载</button>:!v.pack&&!v.repo?<button onClick={()=>edit(r)}>绑定</button>:page===10?<button disabled={busy} onClick={()=>check(r,v)}>检查</button>:null}</div>]
 }}/>
 {!rows.length&&<p className="devHint">选择上方操作按钮，为已有产品绑定文件或创建记录。</p>}
 <D.Root open={picker} onOpenChange={pick}><D.Portal><D.Overlay className="overlay"/><D.Content className="dialog" aria-describedby={undefined}><GateFrame title="选择产品">
 {tools.filter(r=>!r.deleted).map(r=><button key={r.id} className="row" onClick={()=>{pick(false);page===10?open(r,3):edit(r)}}>{r.name}<span>{labels[r.type]} · v{r.version}</span></button>)}
 <footer><D.Close>取消</D.Close></footer></GateFrame></D.Content></D.Portal></D.Root>
 </div>
}
type DetailProps=Props&{route:NonNullable<Props['route']>,r:Entry,d:RecordInfo,change:(r:Entry,s:string,fn:(d:RecordInfo)=>void,note?:string)=>void,check:(r:Entry,v:Snapshot)=>void,busy:boolean,notice:React.ReactNode}
function Product({r,d,clients,keys,logs,route,open,edit,go,back,change,check,busy,notice,days}:DetailProps){
 const {tab}=route,vs=versions(r),v=vs.find(x=>x.version===route.version)||r
 const activeTab=React.useRef<HTMLButtonElement>(null)
 React.useLayoutEffect(()=>{
  const item=activeTab.current,bar=item?.parentElement
  if(!item||!bar)return
  const reveal=()=>{
   const bounds=bar.getBoundingClientRect(),button=item.getBoundingClientRect()
   if(button.right>bounds.right-4)bar.scrollLeft+=button.right-bounds.right+4
   else if(button.left<bounds.left+4)bar.scrollLeft+=button.left-bounds.left-4
  }
  reveal()
  const observer=new ResizeObserver(reveal)
  observer.observe(bar)
  return ()=>observer.disconnect()
 },[tab])
 const t=testOf(d,v),ls=logs.filter(l=>l.p===r.id)
 const [confirm,set]=useState(false),[note,setNote]=useState('')
 const [keyId,choose]=useState('')
 const [grantPage,setGrantPage]=useState(0),[grantSize,setGrantSize]=useState(10)
 const grantStatus=(k:Key)=>k.paused?'已暂停':k.end!==null&&k.end<=Date.now()?'已到期':'正常'
 const maskedKey=(k:Key)=>'•••• '+k.id.slice(-4)
 const linked=keys.filter(k=>d.grants.includes(k.id))
 const available=keys.filter(k=>!d.grants.includes(k.id)&&grantStatus(k)==='正常')
 const grant=available.find(k=>k.id===keyId)
 const active=d.active||(!live&&r.status==='已发布'?r.version:'')
 const allowed=t?.result==='通过'||(!live&&v.repo?.commit&&t?.result==='待人工复核')
 const counts=[['调用次数',ls.length],['活跃客户',new Set(ls.map(l=>l.c)).size],['成功率',ls.length?(ls.filter(l=>l.ok).length/ls.length*100).toFixed(1)+'%':'—'],['平均耗时',ls.length?Math.round(ls.reduce((n,l)=>n+l.ms,0)/ls.length)+' ms':'—']]
 const selector=<select aria-label="查看版本" value={v.version} onChange={e=>open(r,tab,e.target.value)}>{vs.map(s=><option key={s.version} value={s.version}>v{s.version}</option>)}</select>
 return <div className="dev productPage">
 <button className="back" onClick={back}><ArrowLeft size={15}/>返回列表</button>
 <div className="productTitle"><span className="productMark"><Box size={24}/></span><div><h2>{r.name}</h2><small>{labels[r.type]}　·　{r.identifier}　·　v{r.version}</small></div>
 <div className="grow"/>{mark(active?'已发布':r.status)}{!r.deleted&&<button className="editProduct" onClick={()=>edit(r)}><Pencil size={14}/>编辑产品</button>}</div>
 <div className="devTabs" role="group" aria-label="产品详情导航">{tabs.map((n,i)=>{const Icon=tabIcons[i];return <button key={n} aria-current={i===tab?'page':undefined} ref={i===tab?activeTab:null} onClick={()=>open(r,i,v.version)}><Icon size={15}/>{n}</button>})}</div>
 {tab!==4&&notice}
 {tab===0&&<div className="devSplit"><section><header>产品资料</header><dl>{[['产品标识',r.identifier],['所属客户',r.customerIds?.map(id=>clients[id]).join('、')||'未分配'],['产品负责人',r.owner],['当前版本',r.version],['发布版本',active],['运行环境',r.runtime],['来源',sourceLabel(r)],['绑定时间',time(r.saved)],['功能说明',r.description]].map(([k,val])=><div key={k}><dt>{k}</dt><dd>{val||'—'}</dd></div>)}</dl></section>
 <section><header>研发与交付</header>{[['源代码',sourceLabel(r)],['版本管理',vs.length+' 个版本'],['合规检查',testOf(d,r)?.result||'未检查'],['客户授权',d.grants.length+' 条关联']].map(([n,val],i)=><button className="deliveryLink" key={n} onClick={()=>open(r,i+1,r.version)}>{n}<span>{val}<ChevronRight aria-hidden="true" size={16} strokeWidth={1.8}/></span></button>)}</section></div>}
 {tab===1&&<div className="sourceBrowser">{!v.pack&&<div className="ft-actions">{selector}</div>}{v.pack||v.repo?<Version key={v.version} v={v} selector={selector}/>:<button className="drop" disabled={r.deleted} onClick={()=>edit(r)}><FolderGit2 size={17}/>绑定 ZIP 或代码仓库</button>}</div>}
 {tab===2&&<section><header>版本历史<button className="primary" disabled={r.deleted} onClick={()=>edit(r)}>新建版本</button></header>
 <VersionHistory versions={vs} selected={v} active={active} releases={d.releases} onSelect={(s:Snapshot)=>open(r,2,s.version)}>
 <div className="devHint">选择要管理的版本。{live?'发布或回滚将切换授权下载版本，已安装的副本不会自动更新。':'发布或回滚仅更新演示记录。'}</div>
 <div className="devButtons"><button onClick={()=>open(r,1,v.version)}>查看来源</button><button onClick={()=>open(r,3,v.version)}>检查此版本</button>
 {active!==v.version&&!r.deleted&&<button className="primary" disabled={!allowed||r.status==='已停用'} onClick={()=>set(true)}>{v===r?'发布':'回滚至'} v{v.version}</button>}</div>
 {r.status==='已停用'&&<p>请先编辑产品并恢复为草稿。</p>}{!allowed&&active!==v.version&&<p>请先完成 ZIP 检查，或登记仓库提交并检查后人工复核。</p>}</VersionHistory></section>}
 {tab===3&&<section><header>评测报告 {selector}</header>
 {live&&t?.result==='通过'&&<Evaluation url={window.origin+'/main/api/prism/admin/evaluation/'+r.id+'/'+encodeURIComponent(v.version)} version={v.version}/>}
 <h3>合规检查</h3>
 <div className="devHint">归档检查 · 校验文件指纹、压缩包结构及入口</div>
 <div className="row">版本来源 {sourceLabel(v)} {mark(t?.result||'未检查')}</div>
 <p>{t?.reason||'点击下方按钮检查当前所选版本。'}</p>{t&&<p>{time(t.date)}</p>}
 <div className="devButtons">{!v.pack&&!v.repo?<button disabled={r.deleted} onClick={()=>edit(r)}>绑定来源</button>:<button disabled={busy} className="primary" onClick={()=>check(r,v)}>{busy?'检查中…':t?'重新检查':'开始检查'}</button>}<button onClick={()=>open(r,2,v.version)}>版本管理</button></div>
 </section>}
 {tab===4&&<div className="productGrants">
  <div className="grantHead">
   <div><h3>已关联授权 <span>{linked.length}</span></h3>
    {notice?<div className="grantNotice" role="status">{notice}</div>:<p>{live?'客户可使用已发布版本。密钥暂停、到期或解除关联后，下一次调用将被拒绝。':'选择已有演示密钥，关联到当前产品。'}</p>}
   </div>
   <div className="grantForm">
    <select aria-label="选择客户授权" disabled={!available.length||r.deleted||busy} value={grant?.id||''} onChange={e=>choose(e.target.value)}>
     <option value="">{available.length?'选择客户授权':'暂无可关联的密钥'}</option>
     {available.map(k=><option key={k.id} value={k.id}>{clients[k.c]} · {k.plan} · {k.id.slice(-4)}</option>)}
    </select>
    <button className="primary" disabled={!grant||r.deleted||busy} onClick={()=>{if(grant){change(r,'关联授权 · '+clients[grant.c],x=>x.grants.push(grant.id));choose('')}}}><Link2 size={15}/>关联</button>
   </div>
  </div>
  {linked.length?<PagedTable id={54} days={days} range={[]} setRange={()=>{}} setDays={()=>{}} index={grantPage} jump={setGrantPage} size={grantSize} resize={setGrantSize}
   heads="企业客户 授权密钥 套餐 到期日期 状态 操作" data={linked} identity={k=>k.id} initial={{}}
   facets={{套餐:k=>k.plan,状态:grantStatus}}
   values={k=>[clients[k.c],maskedKey(k),k.plan,k.end??Number.MAX_SAFE_INTEGER,grantStatus(k)]}
   cells={k=>[
    <button className="grantClient" title={clients[k.c]} onClick={()=>go(5,k.c)}><Building2 size={15}/><span>{clients[k.c]}</span></button>,
    <code>{maskedKey(k)}</code>,k.plan,k.end===null?'永久有效':new Date(k.end).toLocaleDateString(),mark(grantStatus(k)),
    <button className="unlinkGrant" disabled={busy} onClick={()=>change(r,'解除关联 · '+clients[k.c],x=>x.grants=x.grants.filter(i=>i!==k.id))}><Unlink size={14}/>解除关联</button>
   ]}/>:<div className="grantEmpty"><KeyRound size={23}/>尚未关联客户授权</div>}
 </div>}
 {live&&tab===4&&r.type===3&&<Service id={r.id} disabled={!!r.deleted}/>}
 {tab===5&&<><div className="devNumbers">{counts.map(([n,value])=><div key={n}>{n}<b>{value}</b></div>)}</div>
 <section><header>近 {days} 天客户用量<button className="more" onClick={()=>go(6,-1,r.id)}>全部记录 <ArrowRight size={14}/></button></header>
 {clients.map((name,c)=>({name,c,n:ls.filter(l=>l.c===c).length})).filter(x=>x.n).sort((a,b)=>b.n-a.n).slice(0,10).map(x=><button className="row" key={x.c} onClick={()=>go(6,x.c,r.id)}>{x.name}<span>{x.n} 次</span></button>)}
 {!ls.length&&<p>此期间没有调用记录。</p>}</section></>}
 {tab===6&&<section><header>操作日志</header>{d.audit.length?d.audit.map((a,i)=><div className="row" key={i}>{a.text}<span>{time(a.date)}</span></div>):<p>暂无操作记录。</p>}</section>}
 <D.Root open={confirm} onOpenChange={set}><D.Portal><D.Overlay className="overlay"/><D.Content className="dialog" aria-describedby={undefined}><GateFrame title={(v===r?'发布':'回滚')+' v'+v.version}><p>{live?'确认切换客户可下载的版本？':v.repo?'请确认已人工核对仓库提交和实际代码。':'此操作仅更新本机发布版本。'}</p><input placeholder="填写变更说明" value={note} onChange={e=>setNote(e.target.value)}/><footer><D.Close>取消</D.Close><button className="primary" disabled={!note.trim()} onClick={()=>{change(r,(v===r?'发布':'回滚至')+' v'+v.version+' · '+note,x=>x.active=v.version,note);set(false);setNote('')}}>确认{v.repo?'已复核并':''}{v===r?'发布':'回滚'}</button></footer></GateFrame></D.Content></D.Portal></D.Root>
 </div>
}
function Connections(){
 const [saved,set]=useState(false)
 const values=JSON.parse(localStorage.getItem(storageKey('prism-connections'))||'{}')
 return <form className="dev" onSubmit={e=>{e.preventDefault();localStorage.setItem(storageKey('prism-connections'),JSON.stringify(Object.fromEntries(new FormData(e.currentTarget))));set(true)}} onChange={()=>set(false)}>
 <div className="devHint"><CloudOff size={15}/>仅保存在此浏览器，不连接服务。请勿填写密钥。</div>
 <div className="devSplit">{['Gitea','MinIO'].map((s,i)=><section key={s}><header>{s}{mark('未连接')}</header><label>服务地址<input name={s} type="url" defaultValue={values[s]} placeholder={i?'https://storage.example.com':'http://127.0.0.1:13002'}/></label><label>{i?'存储桶':'默认组织'}<input name={s+'name'} defaultValue={values[s+'name']} placeholder={i?'prism-releases':'prism'}/></label></section>)}</div>
 <div className="devButtons"><button className="primary">保存设置</button>{saved&&'已保存在本机'}</div></form>
}

function Services(){
 const [health,set]=useState<any>({})
 const [error,warn]=useState('')
 function refresh(){set({});warn('');api('health').then(set).catch(e=>warn(e.message))}
 React.useEffect(refresh,[])
 return <div className="dev"><div className="devButtons"><button onClick={refresh}>重新检测</button>{error}</div><div className="devSplit">
 {['PostgreSQL','Gitea','MinIO'].map((k,i)=><section key={k}><header>{k}{mark(health[k]===undefined?'检测中':health[k]?'正常':'未连接')}</header><p>{['Core 数据库 · prism','本机私有仓库 · prism-bot','私有桶 · prism-packages'][i]}</p></section>)}
 </div><Certs/><Connect secret=""/></div>
}
type CertHost={id:string,title:string,host:string,ready:boolean,expires?:string,names?:string[],error?:string}
async function readCertZip(file:File){
 if(file.size>1024*1024)throw Error('压缩包超过 1 MB')
 const zip=new ZipReader(new BlobReader(file),{useWebWorkers:false,checkSignature:true})
 const found:{name:string,text:string}[]=[]
 try{
  for await(const entry of zip.getEntriesGenerator()){
   const name=entry.filename.split('/').pop()||''
   if(entry.directory||entry.encrypted||!/\.(pem|crt|cer|key|txt)$/i.test(name))continue
   if(entry.uncompressedSize>65536)throw Error('压缩包里的证书或私钥超过 64 KB')
   found.push({name,text:await entry.getData!(new TextWriter())})
  }
 }finally{await zip.close()}
 const key=found.find(x=>/BEGIN (?:RSA |EC )?PRIVATE KEY/.test(x.text)&&!/ENCRYPTED/.test(x.text))
 const certs=found.filter(x=>x.text.includes('BEGIN CERTIFICATE'))
 const cert=certs.find(x=>/bundle\.pem$/i.test(x.name))||certs.find(x=>/bundle\.crt$/i.test(x.name))||certs.find(x=>/\.pem$/i.test(x.name))||certs[0]
 if(!cert||!key)throw Error('压缩包里没有找到证书和未加密私钥')
 return {cert:new File([cert.text],cert.name),key:new File([key.text],key.name)}
}
function Certs(){
 const [info,set]=useState<{hosts:CertHost[],https:boolean,address:string}|null>(null)
 const [error,warn]=useState(''),[busy,wait]=useState('')
 const [files,setFiles]=useState<Record<string,{cert?:File,key?:File}>>({})
 const [stamp,bump]=useState(0)
 function refresh(){warn('');api('certs').then(set).catch(e=>warn(e.message))}
 React.useEffect(refresh,[])
 async function pick(id:string,kind:'cert'|'key',file?:File){
  if(!file)return
  warn('')
  try{
   if(/\.zip$/i.test(file.name)){const got=await readCertZip(file);setFiles(current=>({...current,[id]:got}));return}
   setFiles(current=>({...current,[id]:{...current[id],[kind]:file}}))
  }catch(e:any){warn(e.message||'压缩包无法读取')}
 }
 async function upload(id:string){
  const picked=files[id]
  if(!picked?.cert||!picked?.key){warn('请选择证书和私钥，或直接选择 Nginx 压缩包');return}
  wait(id);warn('')
  try{
   set(await api('certs',{id,cert:await picked.cert.text(),key:await picked.key.text()}))
   setFiles(current=>({...current,[id]:{}}));bump(n=>n+1)
  }catch(e:any){warn(e.message)}
  finally{wait('')}
 }
 async function remove(id:string){
  if(!confirm('移除后，这个地址会回到 HTTP。继续吗？'))return
  wait(id);warn('')
  try{set(await api('certs',{op:'remove',id}));setFiles(current=>({...current,[id]:{}}));bump(n=>n+1)}
  catch(e:any){warn(e.message)}
  finally{wait('')}
 }
 const hosts=info?.hosts||[]
 const waiting=hosts.filter(x=>x.host&&!x.ready).map(x=>x.title)
 const note=!info?'正在读取证书':info.https&&info.address?'13000 已改为 HTTPS。浏览器若不信任证书，点继续访问即可。':waiting.length?'还差 '+waiting.join('、')+'。齐了之后，13000 会一起改为 HTTPS。':!hosts.some(x=>x.host)?'先在 .env 填好域名，再上传证书和私钥。':!hosts.find(x=>x.id==='core')?.host?'已保存的证书会留着。Core 域名还没配置，13000 暂时保持 HTTP。':'已配置的地址都有证书了。13000 会一起改为 HTTPS。'
 return <section className="certs">
  <header><div><b>HTTPS 证书</b><p>{note}{info?.https&&info.address&&<> 地址 <a href={info.address}>{info.address}</a></>}</p><p>可直接选择 Nginx 压缩包，会自动识别证书和私钥。</p></div><span className={'certState'+(info?.https?' on':'')}><i/>{info?.https?'已启用':'未启用'}</span></header>
  {error&&<p className="certError">{error}</p>}
  <div className="certRows">{hosts.map(host=>{
   const picked=files[host.id]||{}
   const state=!host.host?'未配置':host.error?'无法使用':host.ready?'已上传':'待上传'
   return <div className={'certRow'+(host.host?'':' idle')} key={host.id}>
    <div className="certMeta"><strong>{host.title}</strong><code>{host.host||'未配置域名'}</code>{host.ready&&<small>至 {host.expires}{host.names?.length?' · '+host.names.join('、'):''}</small>}{host.error&&<small className="certError">{host.error}</small>}</div>
    <span className={'certMark'+(host.ready?' on':host.error?' bad':'')}>{state}</span>
    {host.host?<div className="certPicks">
     <label className={'certPick'+(picked.cert?' picked':'')} title={picked.cert?.name||'选择证书或压缩包'}><FileCode2 size={14}/><span>{picked.cert?.name||'选择证书'}</span><input key={stamp+host.id+'c'} type="file" accept=".pem,.crt,.cer,.txt,.zip" disabled={!!busy} onChange={e=>pick(host.id,'cert',e.target.files?.[0])}/></label>
     <label className={'certPick'+(picked.key?' picked':'')} title={picked.key?.name||'选择私钥或压缩包'}><KeyRound size={14}/><span>{picked.key?.name||'选择私钥'}</span><input key={stamp+host.id+'k'} type="file" accept=".pem,.key,.txt,.zip" disabled={!!busy} onChange={e=>pick(host.id,'key',e.target.files?.[0])}/></label>
     <button className="primary" disabled={!!busy} onClick={()=>upload(host.id)}>{busy===host.id?'保存中':'上传'}</button>
     {host.ready&&<button className="certQuiet" disabled={!!busy} onClick={()=>remove(host.id)}>移除</button>}
    </div>:<small className="certIdle">在 .env 填好域名后即可上传</small>}
   </div>
  })}</div>
 </section>
}
