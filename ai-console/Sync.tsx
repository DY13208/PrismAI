import {api,gitOpen,gitShown,canWrite} from './live'
import {parseRepo} from './Source'
import {downloadFile} from './Packages'
import {CopyText,CreateRepo,Members,RepoCustomer,type Customer} from './RepoDialogs'
import {labels,type Entry} from './Catalog'
import React,{useEffect,useState} from 'react'
import {GateFrame} from './GateFrame'
import {ActionStatus,usePending} from './Busy'
import './busy-action.css'
import * as D from '@radix-ui/react-dialog'
import {ArrowUpRight,ChevronDown,Download,FolderGit2,Plus,RefreshCw,Trash2,Users} from 'lucide-react'
import './sync.css'
type Item={path:string;type:number;name:string;version?:string;product?:number;state:string;text?:string;notes?:string[]}
type Repo={id:number;url:string;ref:string;commit?:string;checked?:number;synced?:number;data:{items:Item[];error:string;ref?:string;author?:string;managed?:boolean;customer?:number|null}}
type DiscoveredRepo={path:string;url:string;ref:string;private:boolean;description:string;canSync?:boolean;permission?:'read'|'write'|'admin'}
const states:Record<string,[string,string]>={added:['新增草稿','good'],updated:['新版本','good'],same:['已同步','plain'],changed:['需升版本号','warn'],older:['版本较低','warn'],conflict:['有冲突','warn'],failed:['未通过','bad'],skipped:['已跳过','plain'],gone:['已移出仓库','plain']}
const attention=['changed','older','conflict','failed']
const ago=(t?:number)=>{
 if(!t)return '尚未检查'
 const m=Math.floor((Date.now()-t)/60000)
 return m<1?'刚刚检查':m<60?m+' 分钟前检查':m<1440?Math.floor(m/60)+' 小时前检查':new Date(t).toLocaleDateString('zh-CN')+' 检查'
}
export default function Sync({tools,open,refresh,customers}:{tools:Entry[];open:(r:Entry,tab?:number,v?:string)=>void;refresh:()=>void;customers:Customer[]}){
 const [repos,set]=useState<Repo[]|null>(null),[error,warn]=useState('')
 const [adding,add]=useState(false),[url,type]=useState(''),[customer,assign]=useState<number|null>(null),[busy,wait]=useState<number|null>(null)
 const addPending=usePending(busy===0?240:0)
 const [gone,drop]=useState<Repo|null>(null)
 const [making,make]=useState(false),[team,manage]=useState<Repo|null>(null)
 const [discovered,setDiscovered]=useState<DiscoveredRepo[]>([]),[discovering,setDiscovering]=useState(false),[discoverError,setDiscoverError]=useState(''),[discoverMore,setDiscoverMore]=useState(false)
 const discoveryRunning=React.useRef(false)
 const seen=React.useRef<string|null>(null)
 const show=(list:Repo[])=>{
  set(list)
  // The product lists only need reading again when a sync has actually run.
  const mark=list.map(r=>r.id+':'+r.synced).join()
  if(seen.current!==null&&seen.current!==mark)refresh()
  seen.current=mark
 }
 useEffect(()=>{
  if(!canWrite()){
   readDiscovery()
   const timer=setInterval(()=>{if(!document.hidden)readDiscovery()},20000)
   return ()=>clearInterval(timer)
  }
  const read=()=>{if(!document.hidden)api('repos').then(show).catch(e=>warn(e.message))}
  read();readDiscovery()
  const timer=setInterval(read,20000)
  const discoveryTimer=setInterval(()=>{if(!document.hidden)readDiscovery()},60000)
  return ()=>{clearInterval(timer);clearInterval(discoveryTimer)}
 },[])
 async function readDiscovery(){
  if(discoveryRunning.current)return
  discoveryRunning.current=true;setDiscovering(true);setDiscoverError('')
  try{const data=await api('repos/discover');setDiscovered(data.items||[]);setDiscoverMore(!!data.more);if(!canWrite())show(data.registered||[])}
  catch(e){setDiscoverError((e as Error).message);if(!canWrite()){setDiscovered([]);set([])}}
  finally{discoveryRunning.current=false;setDiscovering(false)}
 }
 async function act(id:number,body:any){
  if(busy!==null)return false
  wait(id);warn('')
  try{show(await api('repos',body));if(['add','remove'].includes(body.op))readDiscovery();return true}
  catch(e){warn((e as Error).message);return false}
  finally{wait(null)}
 }
 async function submit(e:React.FormEvent){
  e.preventDefault()
  const {url:clean,ref}=parseRepo({url:url.trim(),ref:'',commit:'',path:''})
  if(await act(0,{op:'add',url:clean,ref,customer})){type('');assign(null);add(false)}
 }
 async function devkit(){try{downloadFile(await api('devkit'),'prism-dev.zip')}catch(e){warn((e as Error).message)}}
 const form=canWrite()&&(adding||repos?.length===0)
 const registeredPaths=new Set(repos?.map(r=>new URL(r.url).pathname.slice(1).replace(/\.git$/i,'').toLowerCase()))
 const existing=discovered.filter(r=>!registeredPaths.has(r.path.toLowerCase()))
 return <section className="sync" aria-label="自动同步">
 <header><span>自动同步</span><div><a href={gitOpen()} target="_blank" rel="noopener noreferrer"><ArrowUpRight size={14}/>打开 Gitea</a><button onClick={devkit}><Download size={14}/>下载开发技能</button>{canWrite()&&<>{!!repos?.length&&<button aria-expanded={adding} onClick={()=>add(!adding)}><FolderGit2 size={14}/>添加已有仓库</button>}<button className="dark" onClick={()=>make(true)}><Plus size={14}/>新建仓库</button></>}</div></header>
 <p>每分钟检查一次新提交。新内容和新版本都先存为草稿，发布仍由你确认。</p>
 {form&&<form onSubmit={submit} aria-busy={busy===0}>
 {addPending&&<ActionStatus phase={{working:'正在添加仓库同步',done:'同步已添加',error:'添加失败'}} detail="正在读取仓库内容" status={error&&busy===0?'error':'working'}/>}
 <div><label htmlFor="syncUrl">{repos?.length?'已有仓库的地址':'已有仓库？填写地址直接同步'}</label><div className="syncAdd"><input id="syncUrl" autoFocus={adding} maxLength={512} placeholder={gitShown('http://127.0.0.1:13002/owner/project')} value={url} disabled={busy!==null} onChange={e=>{type(e.target.value);warn('')}}/>
 <button type="submit" className="primary" disabled={!url.trim()||busy!==null} aria-busy={busy===0}>{busy===0?<span className="busyDots">读取中</span>:'开始同步'}</button></div>
 <RepoCustomer customers={customers} value={customer} change={assign} disabled={busy!==null}/>
 <small>支持平台自带的 Gitea。私有仓库请先把读取权限授予 prism-bot。</small></div>
 <pre aria-label="仓库目录约定">{`skills/   每个文件夹一个技能
experts/  每个文件夹一个专家
mcp/      每个文件夹一个 MCP`}</pre></form>}
 {error&&<p role="alert" className="dangerText">{error}</p>}
 {repos?.map(r=>{
 const {items}=r.data,count=(s:string[])=>items.filter(i=>s.includes(i.state)).length
 const todo=count(attention),news=count(['added','updated'])
 const vacant=!items.length&&(!r.data.error||r.data.error.startsWith('还没有技能'))
 return <div className="syncRepo" key={r.id}>
 <div className="syncHead"><FolderGit2 size={18}/><div className="grow"><a href={gitOpen(r.url)} target="_blank" rel="noopener noreferrer">{new URL(r.url).pathname.slice(1)}<ArrowUpRight size={13}/></a>
 <span className="syncMeta">{[r.data.ref||r.ref||'默认分支',r.commit?.slice(0,8),r.data.author,ago(r.checked)].filter(Boolean).map(text=><i key={text}>{text}</i>)}</span></div>
 {canWrite()?<RepoCustomer compact customers={customers} value={Number.isInteger(r.data.customer)?r.data.customer!:null} change={id=>act(r.id,{op:'customer',id:r.id,customer:id})} disabled={busy!==null}/>:<span>{customers.find(c=>c.id===r.data.customer)?.name||'未分配客户'}</span>}
 {canWrite()&&r.data.managed&&<button onClick={()=>manage(r)}><Users size={14}/>成员</button>}
 <CopyText text={'git clone '+gitShown(r.url)+'.git'} label="复制克隆命令">克隆命令</CopyText>
 {canWrite()&&<><button disabled={busy!==null} onClick={()=>act(r.id,{op:'sync',id:r.id})}><RefreshCw size={14} className={busy===r.id?'spin':''}/>{busy===r.id?'同步中':'立即同步'}</button>
 <button aria-label="移除仓库" title="移除仓库" disabled={busy!==null} onClick={()=>drop(r)}><Trash2 size={14}/></button></>}</div>
 {r.data.error&&!vacant&&<p className="syncError">{r.data.error}</p>}
 {vacant&&<div className="syncEmpty"><p>还没有可同步的内容。把文件夹放进下面三个目录并推送后，会自动出现在这里。</p><div><span><code>skills/</code>技能</span><span><code>experts/</code>专家</span><span><code>mcp/</code>MCP</span></div></div>}
 {!!items.length&&<details open={todo+news>0||items.length<=5}><summary><ChevronDown size={14}/>{items.length} 项内容{news>0&&<b className="good">{news} 项更新</b>}{todo>0&&<b className="warn">{todo} 项需要处理</b>}</summary>
 <ul>{[...items].sort((a,b)=>Number(attention.includes(b.state))-Number(attention.includes(a.state))).map(i=>{
 const p=i.product===undefined?undefined:tools[i.product],[label,tone]=states[i.state]||[i.state,'plain']
 return <li key={i.path+i.state}><em>{labels[i.type]}</em><div className="grow"><span>{p&&!p.deleted?<button className="link" onClick={()=>open(p,i.state==='updated'||i.state==='added'?2:0)}>{i.name}</button>:i.name}{i.version&&<small>v{i.version}</small>}</span>
 <small>{i.path||'仓库根目录'}</small>
 {i.text&&<small className={attention.includes(i.state)?'say':''}>{i.text}</small>}
 {i.notes?.map(n=><small className="say" key={n}>提醒：{n}</small>)}</div><b className={tone}>{label}</b></li>})}</ul></details>}
 </div>})}
 <div className="syncDiscovery">
 <div className="syncDiscoveryTitle"><div><b>{canWrite()?'Gitea 已有仓库':'我的仓库'}</b><small>{canWrite()?'未开启同步的仓库，可直接打开或添加同步。':'自己创建或有协作权限、尚未登记同步的 Gitea 仓库。'}</small></div><button type="button" disabled={discovering} onClick={readDiscovery}><RefreshCw size={14} className={discovering?'spin':''}/>刷新仓库列表</button></div>
 {discoverError?<p className="syncDiscoveryNotice">无法读取仓库列表：{discoverError}</p>:!existing.length?<p className="syncDiscoveryNotice">{discovering?'正在读取 Gitea 仓库…':'没有其他可见的仓库。'}</p>:existing.map(r=><div key={r.path} className="syncHead syncDiscoveredRepo"><FolderGit2 size={18}/><div className="grow"><a href={gitOpen(r.url)} target="_blank" rel="noopener noreferrer">{r.path}<ArrowUpRight size={13}/></a><span className="syncMeta"><i>{r.ref||'默认分支'}</i><i>{r.private?'私有':'公开'}</i><i>{canWrite()&&!r.canSync?'需授予 prism-bot 读取权限':'未同步'}</i>{r.permission&&<i>{{read:'只读',write:'可推送',admin:'管理'}[r.permission]}</i>}</span>{r.description&&<small>{r.description}</small>}</div>{canWrite()?<button type="button" disabled={busy!==null||!r.canSync} title={r.canSync?'添加到自动同步':'请先在 Gitea 为 prism-bot 设置读取权限'} onClick={()=>{type(gitShown(r.url));assign(null);add(true);warn('');requestAnimationFrame(()=>document.getElementById('syncUrl')?.focus())}}><Plus size={14}/>添加同步</button>:<CopyText text={'git clone '+gitShown(r.url)+'.git'} label="复制克隆命令">克隆命令</CopyText>}</div>)}
 {discoverMore&&<small>仓库过多，仅显示本次读取的结果。{canWrite()&&'也可直接填写仓库地址添加。'}</small>}
 </div>
 <CreateRepo open={making} close={()=>make(false)} created={list=>{show(list);readDiscovery()}} customers={customers}/>
 <Members repo={team} close={()=>manage(null)}/>
 <D.Root open={!!gone} onOpenChange={o=>!o&&drop(null)}><D.Portal><D.Overlay className="overlay"/><D.Content className="dialog" aria-describedby={undefined}><GateFrame title="停止同步这个仓库？">
 <p>{gone&&new URL(gone.url).pathname.slice(1)} 之后的提交不再读取，已经同步的产品和版本都会保留。</p>
 <footer><D.Close>取消</D.Close><button className="primary" onClick={()=>{const id=gone!.id;drop(null);act(id,{op:'remove',id})}}>停止同步</button></footer></GateFrame></D.Content></D.Portal></D.Root>
 </section>
}
