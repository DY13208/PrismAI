import {api,live,canWrite} from './live'
import {CopyText} from './RepoDialogs'
import React,{useEffect,useRef,useState} from 'react'
import {GateFrame} from './GateFrame'
import {ActionStatus,usePending} from './Busy'
import * as D from '@radix-ui/react-dialog'
import {ExternalLink,Plus,Search,Share2,X} from 'lucide-react'
import ShareDateTime,{localDate} from './ShareDateTime'
import './shares.css'
import './busy-action.css'

type Key={id:string;c:number;end:number|null;paused:boolean;plan:string}
type Offer={visit?:boolean;id:number;type:string;name:string;grants:string[];online:boolean;active:string;versions:string[]}
type Bundle={id:number;name:string;text:string;version:string;updated:number;items:[number,string][]}
type Link={id:string;target:string;name:string;label:string;license:string|null;client?:string;note:string;uses:number;max:number|null;ends:number|null;shareEnds:number|null;aiExpiry:'share'|'24h';state:string;ways:string[];missing:number;created:number}
type Data={url:string;links:Link[];bundles:Bundle[];offers:Offer[];made?:{id?:string;code?:string}}
type Act=(path:string,body:any)=>Promise<Data>
export const BUNDLES=13,SHARES=14
const states:Record<string,[string,string]>={open:['生效中','good'],used:['次数用完','warn'],expired:['已到期','warn'],paused:['授权已暂停','warn'],empty:['内容不可用','bad'],stopped:['已停用','plain']}
const ways:Record<string,string>={visit:'访问系统',online:'在线使用',download:'下载'}
const date=(t:number|null)=>t===null?'永久有效':new Date(t).toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})
const State=({s}:{s:string})=><span className={'shareState '+states[s][1]}>{states[s][0]}</span>
const Given=({label,text,big,copy}:{label:string;text:string;big?:boolean;copy:string})=><div className="shareGiven"><span>{label}</span><code className={big?'big':''}>{text}</code><CopyText text={text} label={copy}>复制</CopyText></div>

function Modal({title,close,children}:{title:string;close:()=>void;children:React.ReactNode}){
 return <D.Root open onOpenChange={o=>!o&&close()}><D.Portal><D.Overlay className="overlay"/><D.Content className="dialog catalog shareDialog" aria-describedby={undefined}><GateFrame title={title} kind={title.includes('组合包')?title:'分享'}>{children}</GateFrame></D.Content></D.Portal></D.Root>
}
function Pick({name,value,set,options}:{name:string;value:any;set:(v:any)=>void;options:[any,string][]}){
 return <div className="sharePills" role="radiogroup" aria-label={name}>{options.map(([v,t])=><label key={t}><input type="radio" name={name} checked={value===v} onChange={()=>set(v)}/><span>{t}</span></label>)}</div>
}
const expiryOptions:[string,string][]=[['1','1 小时'],['24','24 小时'],['168','7 天'],['720','30 天'],['2160','90 天'],['custom','自定义'],['forever','永久']]
function expiryBody(value:string,custom:string){
 if(value==='forever')return {expiresAt:null}
 if(value==='custom'){
  const expiresAt=new Date(custom).getTime()
  if(!Number.isFinite(expiresAt)||expiresAt<=Date.now())throw Error('请选择未来的到期日期和时间。')
  return {expiresAt}
 }
 return {hours:Number(value)}
}
function Expiry({value,set,custom,setCustom}:{value:string;set:(v:string)=>void;custom:string;setCustom:(v:string)=>void}){
 return <fieldset className="shareExpiry"><legend>分享及下载链接有效期</legend>
 <Pick name="分享有效期" value={value} set={set} options={expiryOptions}/>
 {value==='custom'&&<ShareDateTime value={custom} onChange={setCustom}/>}
 <p className="shareTip">客户复制的 AI 下载地址继承此有效期，仍受下载次数、授权和停用状态限制。</p>
 </fieldset>
}
function Choice({type='radio',checked,disabled,set,title,text}:{type?:string;checked:boolean;disabled?:boolean;set:()=>void;title:string;text:string}){
 return <label className="shareChoice"><input type={type} name={type==='radio'?'mode':undefined} checked={checked} disabled={disabled} onChange={set}/><b>{title}</b><span>{text}</span></label>
}
const Local=({url}:{url:string})=>/\/\/(127\.0\.0\.1|localhost)(:|$)/.test(url)?<p className="shareTip warn">这个地址目前只能在本机打开。发给客户前，请先在 .env 中设置 SHARE_URL。</p>:null

export function ProductShare({product,status,keys,clients,close,refresh}:{
 product:{id:number;name:string;type:number;version:string;systemUrl?:string};status:string;keys:Key[];clients:string[];close:()=>void;refresh:()=>void
}){
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState('')
 useEffect(()=>{
  if(!live)return
  let ignore=false
  api('shares').then(d=>{if(!ignore)setData(d)},e=>{if(!ignore)setError(e.message)})
  return ()=>{ignore=true}
 },[])
 const offer=data?.offers.find(o=>o.id===product.id)
 const preview=!live&&status==='已发布'
 if(!offer&&!preview)return <Modal title="创建分享" close={close}>
  <strong>{product.name}</strong>
  <p role={error?'alert':'status'} className="shareTip">{error||(live&&!data?'正在读取分享信息…':status==='已停用'?'产品已停用，恢复并发布后才能分享。':'暂无可分享的版本，请先通过合规检查并发布。')}</p>
  <footer><button type="button" onClick={close}>关闭</button></footer>
 </Modal>
 const source=data??{url:'',links:[],bundles:[],offers:[{...product,type:['','专家','技能','MCP','','系统'][product.type],visit:!!product.systemUrl,online:product.type!==3&&product.type!==5,grants:[],active:product.version,versions:[product.version]}]}
 const act:Act=async(path,body)=>{
  if(!live)throw Error('本地演示无法生成分享链接。')
  const result=await api(path,body)
  refresh()
  return result
 }
 return <Create data={source} keys={keys} clients={clients} preset={'p'+product.id} act={act} close={close}/>
}

function Create({data,keys,clients,preset,act,close}:{data:Data;keys:Key[];clients:string[];preset:string;act:Act;close:()=>void}){
 const [target,aim]=useState(preset),[mode,setMode]=useState('code'),[license,setLicense]=useState('')
 const [note,setNote]=useState(''),[expiry,setExpiry]=useState('24'),[custom,setCustom]=useState(''),[max,setMax]=useState<number|null>(5)
 const [way,setWay]=useState<string[]>(['online','download'])
 const [ask,setAsk]=useState(''),[answer,setAnswer]=useState('')
 const [error,warn]=useState(''),[busy,wait]=useState(false),[made,done]=useState<Link&{code?:string}|null>(null)
 const pending=usePending(busy?220:0)
 const ids=target[0]==='b'?data.bundles.find(b=>'b'+b.id===target)?.items.map(i=>i[0])||[]:target?[Number(target.slice(1))]:[]
 const items=data.offers.filter(o=>ids.includes(o.id)),offline=items.filter(o=>!o.online),none=!!items.length&&offline.length===items.length,chosen=way.filter(w=>w!=='online'||!none)
 const system=items.length===1&&items[0].type==='系统'?items[0]:undefined
 const single=preset.startsWith('p')?items[0]:undefined
 const key=mode==='key'?keys.find(k=>k.id===license):undefined,lacking=key?items.filter(o=>!o.grants.includes(key.id)):[]
 const usable=(k:Key)=>!k.paused&&(k.end===null||k.end>Date.now())
 async function submit(e:React.FormEvent){
  e.preventDefault()
  if(!target)return warn('请选择要分享的内容。')
  if(mode==='key'&&!key)return warn('请选择客户授权。')
  if(mode==='key'&&!system&&!chosen.length)return warn('请至少选择一种使用方式。')
  wait(true);warn('')
  try{
   const out=await act('shares',{op:'create',target,mode,license,note,...expiryBody(expiry,custom),max:system?.visit?null:max,ways:system?[system.visit?'visit':'download']:chosen,ask,answer})
   done({...out.links.find(l=>l.id===out.made!.id)!,code:out.made!.code})
  }catch(e){warn((e as Error).message)}finally{wait(false)}
 }
 if(made){
  const url=data.url+'/s/'+made.id
  return <Modal title="分享已创建" close={close}><Given label="链接" text={url} copy="复制链接"/>
  <p className="shareTip">有效期：{date(made.ends)}{made.license&&'（不超过客户授权有效期）'}</p>
  {made.code?<><Given label="提取码" text={made.code} copy="复制提取码" big/><p className="shareTip">提取码只显示这一次，请现在保存。建议和链接分开发，链接被转发时别人也打不开。</p></>
   :<p className="shareTip">{made.client}用现有的授权密钥 打开，末四位是 {made.license!.slice(-4)}。客户找不到密钥 时，请到「授权管理」重新生成。</p>}
  <Local url={data.url}/>
  <footer><a className="shareOpen" href={url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14}/>打开客户页</a><button className="primary" onClick={close}>完成</button></footer></Modal>
 }
 return <Modal title="创建分享" close={close}><form className="entry" onSubmit={submit} noValidate aria-busy={busy}>
 {pending&&<ActionStatus phase={{working:'正在生成链接',done:'分享已创建',error:'创建失败'}} detail="正在生成提取码和访问地址" status={error?'error':'working'}/>}
 {single?<div className="shareProduct"><span>分享内容</span><strong>{single.name}</strong><span>{single.type} · 已发布版本</span></div>:<label>分享内容<select autoFocus value={target} onChange={e=>{aim(e.target.value);warn('')}}><option value="">请选择</option>
 {!!data.bundles.length&&<optgroup label="组合包">{data.bundles.map(b=><option key={b.id} value={'b'+b.id}>{b.name}</option>)}</optgroup>}
 {['技能','专家','MCP','系统'].map(t=>{const list=data.offers.filter(o=>o.type===t);return !!list.length&&<optgroup key={t} label={t}>{list.map(o=><option key={o.id} value={'p'+o.id}>{o.name}</option>)}</optgroup>})}</select></label>}
 {!data.offers.length&&<p className="shareTip">还没有可分享的产品。请先在「版本发布」中发布一个版本。</p>}
 <fieldset><legend>客户怎么打开</legend><div className="shareChoices">
 <Choice checked={mode==='code'} set={()=>{setMode('code');warn('')}} title="提取码" text="适合试用，不用先建客户"/>
 <Choice checked={mode==='key'} set={()=>{setMode('key');warn('')}} title="授权密钥" text="适合正式客户，受授权有效期限制"/></div></fieldset>
 {mode==='key'?<><label>客户授权<select title={key?`${clients[key.c]} · ${key.plan} · 末四位 ${key.id.slice(-4)}`:undefined} value={license} onChange={e=>{setLicense(e.target.value);warn('')}}><option value="">请选择客户授权</option>
 {keys.map(k=><option key={k.id} value={k.id} disabled={!usable(k)}>{clients[k.c]}，{k.plan}，末四位 {k.id.slice(-4)}{k.paused?'（已暂停）':k.end!==null&&k.end<=Date.now()?'（已到期）':''}</option>)}</select></label>
 {!keys.length&&<p className="shareTip">还没有客户授权。请先到「授权管理」新增。</p>}
 {key&&<p className="shareTip">授权有效期：{date(key.end)}。分享不会超过授权有效期。只有这个密钥能打开链接。{!!lacking.length&&<> 目前还没有{lacking.map(o=>'「'+o.name+'」').join('')}的权限，<b>创建时会一并开通</b>。</>}</p>}</>:null}
 <Expiry value={expiry} set={setExpiry} custom={custom} setCustom={setCustom}/>
 {mode==='code'&&!system?.visit&&<fieldset><legend>下载次数</legend><Pick name="下载次数" value={max} set={setMax} options={[[1,'1 次'],[5,'5 次'],[20,'20 次'],[null,'不限']]}/></fieldset>}
 {system?<p className="shareTip">{system.visit?'解锁后可打开系统网址。暂停分享无法阻止客户直接访问已知网址，登录权限由目标系统管理。':'解锁后可下载系统安装包。暂停分享可阻止后续下载，已下载的安装包仍可使用。'}</p>:mode==='code'?<p className="shareTip">提取码只能下载。要让客户在线使用，请选择授权密钥。</p>
 :<fieldset><legend>客户怎么使用</legend><div className="shareChoices">
 <Choice type="checkbox" checked={chosen.includes('online')} disabled={none} set={()=>{warn('');setWay(way.includes('online')?way.filter(w=>w!=='online'):[...way,'online'])}} title="在线使用" text="配置一次即可使用，暂停授权后立即失效。"/>
 <Choice type="checkbox" checked={chosen.includes('download')} set={()=>{warn('');setWay(way.includes('download')?way.filter(w=>w!=='download'):[...way,'download'])}} title="下载" text="本地运行，联网验证授权。暂停后，下次调用即失效。"/></div>
 {!!offline.length&&<p className="shareTip warn">{offline.map(o=>'「'+o.name+'」').join('')}还没有连接在线服务，客户只能下载。可在产品详情中连接。</p>}</fieldset>}
 <label>备注（可选）<input value={note} maxLength={40} placeholder="只有你能看到" onChange={e=>setNote(e.target.value)}/></label>
 <details className="shareMore"><summary>效果示例（可选）</summary><label>客户问<input value={ask} maxLength={200} placeholder="例如：上周退货最多的是哪款？" onChange={e=>{setAsk(e.target.value);warn('')}}/></label><label>AI 答<textarea value={answer} maxLength={600} onChange={e=>{setAnswer(e.target.value);warn('')}}/></label></details>
 {error&&<p role="alert" className="dangerText">{error}</p>}
 {!live&&<p className="shareTip">本地仅供预览，请在棱镜 AI 中生成分享链接。</p>}
 <footer><button type="button" onClick={close} disabled={busy}>取消</button><button className="primary" disabled={busy||!live} aria-busy={busy}>{busy?<span className="busyDots">创建中</span>:'生成链接'}</button></footer></form></Modal>
}

function Detail({link,data,act,close,licenses}:{link:Link;data:Data;act:Act;close:()=>void;licenses:()=>void}){
 const [log,read]=useState<{event:string;t:number}[]|null>(null),[code,show]=useState(''),[sure,ask]=useState(false),[busy,wait]=useState(false),[error,warn]=useState('')
 const [editing,setEditing]=useState(false),[expiry,setExpiry]=useState('24'),[custom,setCustom]=useState('')
 const url=data.url+'/s/'+link.id
 useEffect(()=>{api('shares/'+link.id+'/log').then(read,e=>warn(e.message))},[link])
 async function run(op:string){
  wait(true);warn('');ask(false)
  try{const out=await act('shares',{op,id:link.id,...(op==='expiry'?expiryBody(expiry,custom):{})});if(out.made?.code)show(out.made.code);if(op==='expiry')setEditing(false)}
  catch(e){warn((e as Error).message)}finally{wait(false)}
 }
 return <Modal title={link.name} close={close}><Given label="链接" text={url} copy="复制链接"/>
 {code&&<><Given label="新提取码" text={code} copy="复制提取码" big/><p className="shareTip">旧的提取码已失效。新的只显示这一次。</p></>}
 <Local url={data.url}/>
 <dl className="shareFacts"><div><dt>状态</dt><dd><State s={link.state}/></dd></div>
 <div><dt>打开方式</dt><dd>{link.license?link.client+'的授权密钥，末四位 '+link.license.slice(-4):'提取码'}</dd></div>
 <div><dt>到期</dt><dd>{date(link.ends)}{link.license&&'（受客户授权限制）'} <button className="link" type="button" disabled={busy} onClick={()=>{setExpiry('24');setCustom(link.shareEnds!==null&&link.shareEnds>Date.now()?localDate(link.shareEnds):'');setEditing(true)}}>修改</button></dd></div>
 <div><dt>AI 下载地址</dt><dd>{link.aiExpiry==='share'?'跟随分享有效期':'每次复制后最多 24 小时'}</dd></div>
 <div><dt>已下载</dt><dd>{link.uses} 次{link.max!==null&&'，最多 '+link.max+' 次'}</dd></div>
 {link.license&&<div><dt>使用方式</dt><dd>{link.ways.map(w=>ways[w]).join('、')}</dd></div>}
 {link.note&&<div><dt>备注</dt><dd>{link.note}</dd></div>}</dl>
 {editing&&<><Expiry value={expiry} set={setExpiry} custom={custom} setCustom={setCustom}/><div className="shareActs"><button disabled={busy} onClick={()=>setEditing(false)}>取消修改</button><button className="primary" disabled={busy} onClick={()=>run('expiry')}>保存有效期</button></div></>}
 {link.missing>0&&<p className="shareTip warn">有 {link.missing} 项内容已下架、未发布或没有授权，客户看不到。</p>}
 {link.license&&<p className="shareTip">停用分享只会关闭这个链接，{link.client}的 key 仍然有效。要停止使用，请<button className="link" onClick={licenses}>到授权管理暂停密钥</button>。</p>}
 <h3>访问记录</h3>{log?log.length?<ol className="shareLog">{log.map((r,i)=><li key={i}><time>{new Date(r.t).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})}</time>{r.event}</li>)}</ol>:<p className="shareTip">还没有人打开过。</p>:<p className="shareTip">正在读取…</p>}
 {error&&<p role="alert" className="dangerText">{error}</p>}
 {!canWrite()?<footer><button onClick={close}>关闭</button></footer>:sure?<footer><span className="shareSure">旧提取码会立即失效，已打开的页面也要重新输入。</span><button onClick={()=>ask(false)}>取消</button><button className="primary" onClick={()=>run('code')}>确认更换</button></footer>
 :<footer><button disabled={busy} onClick={()=>run(link.state==='stopped'?'resume':'stop')}>{link.state==='stopped'?'恢复分享':'停用分享'}</button>
 {!link.license&&<button disabled={busy} onClick={()=>ask(true)}>更换提取码</button>}{link.max!==null&&<button disabled={busy} onClick={()=>run('more')}>增加 5 次</button>}
 <a className="shareOpen dark" href={url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14}/>打开客户页</a></footer>}</Modal>
}

function EditBundle({bundle,data,act,close}:{bundle?:Bundle;data:Data;act:Act;close:()=>void}){
 const [name,call]=useState(bundle?.name||''),[text,tell]=useState(bundle?.text||''),[items,set]=useState<[number,string][]>(bundle?.items||[])
 const [error,warn]=useState(''),[busy,wait]=useState(false)
 const pending=usePending(busy?220:0)
 const gone=items.filter(([id,v])=>!data.offers.find(o=>o.id===id)?.versions.includes(v)),used=data.links.some(l=>l.target==='b'+bundle?.id)
 async function save(body:any){
  wait(true);warn('')
  try{await act('bundles',body);close()}catch(e){warn((e as Error).message);wait(false)}
 }
 function submit(e:React.FormEvent){
  e.preventDefault()
  if(!name.trim())return warn('请填写名称。')
  if(items.length<2)return warn('请至少选择两项内容。')
  save({id:bundle?.id,name,text,items})
 }
 return <Modal title={bundle?'编辑组合包':'新建组合包'} close={close}><form className="entry" onSubmit={submit} noValidate aria-busy={busy}>
 {pending&&<ActionStatus phase={bundle?{working:'正在保存组合包',done:'组合包已保存',error:'保存失败'}:{working:'正在创建组合包',done:'组合包已创建',error:'创建失败'}} detail={items.length?'已选 '+items.length+' 项内容':'正在写入组合包信息'} status={error?'error':'working'}/>}
 <label>名称<input autoFocus value={name} maxLength={30} placeholder="例如：财务自动化套装" onChange={e=>{call(e.target.value);warn('')}}/></label>
 <label>一句话介绍<input value={text} maxLength={60} placeholder="客户会在分享页看到" onChange={e=>tell(e.target.value)}/></label>
 <fieldset><legend>包含内容{!!items.length&&'，已选 '+items.length+' 项'}</legend>
 {!!gone.length&&<p className="shareTip warn">有 {gone.length} 项的版本已不可用。<button type="button" className="link" onClick={()=>set(items.filter(i=>!gone.includes(i)))}>移除它们</button></p>}
 {data.offers.length?<ul className="sharePicker">{['技能','专家','MCP'].map(type=>{const list=data.offers.filter(o=>o.type===type);return !!list.length&&<li className="shareGroup" key={type}><b>{type}</b><span>{list.length}</span><ul>{list.map(o=>{const at=items.find(i=>i[0]===o.id),version=at?.[1]||o.versions[0],kind=o.name===type||o.name.endsWith(type)||o.name.endsWith(' '+type)?'':type;return <li key={o.id}>
 <label><input type="checkbox" checked={!!at} onChange={()=>{warn('');set(at?items.filter(i=>i!==at):[...items,[o.id,o.versions[0]]])}}/><b title={o.name}>{o.name}</b>{kind&&<span>{kind}</span>}</label>
 <select aria-label={o.name+'的版本'} disabled={!at} value={version} onChange={e=>set(items.map(i=>i[0]===o.id?[o.id,e.target.value]:i))}>{at&&!o.versions.includes(at[1])&&<option value={at[1]}>v{at[1]}（不可用）</option>}{o.versions.map((v,n)=><option key={v} value={v}>v{v}{n?'':'（最新）'}</option>)}</select></li>})}</ul></li>})}</ul>
 :<p className="shareTip">还没有已发布的产品。请先在「版本发布」中发布。</p>}
 <p className="shareTip">版本固定后，产品更新不影响客户下载到的内容，由你决定什么时候升级。在线使用始终是已发布的版本。</p></fieldset>
 {used&&<p className="shareTip">这个组合包已有分享，保存后客户会看到新的内容。</p>}
 {error&&<p role="alert" className="dangerText">{error}</p>}
 <footer>{bundle&&!used&&<button type="button" className="shareDrop" disabled={busy} onClick={()=>save({op:'delete',id:bundle.id})}>删除</button>}<button type="button" onClick={close} disabled={busy}>取消</button><button className="primary" disabled={busy} aria-busy={busy}>{busy?<span className="busyDots">{bundle?'正在保存':'正在创建'}</span>:bundle?'保存':'创建'}</button></footer></form></Modal>
}

export default function Shares({page,keys,clients,go,refresh}:{page:number;keys:Key[];clients:string[];go:(i:number,c?:number)=>void;refresh:()=>void}){
 const [data,set]=useState<Data|null>(null),[error,warn]=useState(''),[find,seek]=useState('')
 const [modal,open]=useState<{create?:string;link?:string;bundle?:Bundle|true}|null>(null)
 const busy=useRef(false);busy.current=!!modal
 useEffect(()=>{
  if(!live)return
  const read=()=>{if(!document.hidden&&!busy.current)api('shares').then(d=>{if(!busy.current)set(d);warn('')},e=>warn(e.message))}
  read()
  const timer=setInterval(read,30000)
  window.addEventListener('focus',read)
  return ()=>{clearInterval(timer);window.removeEventListener('focus',read)}
 },[])
 const manage=(id:string)=>{open({link:id});api('shares').then(set,()=>{})}
 const act:Act=async(path,body)=>{const out=await api(path,body);set(out);refresh();return out}
 if(!live)return <p className="shareTip">独立预览没有分享数据，请在棱镜 AI 中使用。</p>
 if(!data)return <p className="shareTip" role={error?'alert':'status'}>{error||'正在读取…'}</p>
 const q=find.trim().toLowerCase(),rows=data.links.filter(l=>[l.name,l.client,l.note,l.id].some(x=>x?.toLowerCase().includes(q)))
 const link=data.links.find(l=>l.id===modal?.link),offer=(id:number)=>data.offers.find(o=>o.id===id)
 const add=!canWrite()?null:page===SHARES?<button className="primary" onClick={()=>open({create:''})}><Plus size={16}/>创建分享</button>:<button className="primary" onClick={()=>open({bundle:true})}><Plus size={16}/>新建组合包</button>
 return <div className="shares">{error&&<p role="alert" className="dangerText">{error}</p>}
 {page===SHARES?data.links.length?<><div className="shareTop"><label><Search size={15}/><input aria-label="搜索分享" placeholder="搜索内容、客户或备注" value={find} onChange={e=>seek(e.target.value)}/></label>{add}</div>
 <div className="paged"><div className="scroll"><table><thead><tr>{['内容','给谁','打开方式','下载','到期','状态','操作'].map(h=><th key={h}>{h}</th>)}</tr></thead>
 <tbody>{rows.map(l=><tr key={l.id}><td><button className="link" onClick={()=>manage(l.id)}>{l.name}</button><small>{l.label}</small></td>
 <td>{l.client||l.note||<i>未备注</i>}{l.client&&l.note&&<small>{l.note}</small>}</td><td>{l.license?'授权密钥':'提取码'}</td><td>{l.uses}{l.max!==null&&' / '+l.max}</td><td>{date(l.ends)}</td><td><State s={l.state}/></td>
 <td><div className="shareActs"><CopyText text={data.url+'/s/'+l.id} label={'复制'+l.name+'的链接'}>复制链接</CopyText><button onClick={()=>manage(l.id)}>{canWrite()?'管理':'详情'}</button></div></td></tr>)}</tbody></table>{!rows.length&&<center>没有符合「{find}」的分享。</center>}</div></div></>
 :<div className="shareEmpty"><Share2 size={22}/><h2>还没有分享</h2><p>选好技能、专家、MCP、系统或组合包，生成一个要凭提取码或授权密钥 打开的链接。</p>{add}</div>
 :data.bundles.length?<><div className="shareTop"><p>把多个产品打包成一份，用一个链接交给客户。</p>{add}</div><ul className="shareBundles">{data.bundles.map(b=>{
  const old=b.items.filter(([id,v])=>offer(id)&&offer(id)!.versions[0]!==v),lost=b.items.filter(([id,v])=>!offer(id)?.versions.includes(v)),count=data.links.filter(l=>l.target==='b'+b.id&&l.state!=='stopped').length
  return <li key={b.id}><div className="shareName"><h2>{b.name}</h2><span>v{b.version}</span></div>{b.text&&<p>{b.text}</p>}
  <ul>{b.items.map(([id,v])=><li key={id}><b>{offer(id)?.name||'已下架的产品'}</b><span>{offer(id)?.type}</span><span>v{v}</span></li>)}</ul>
  {lost.length?<div className="shareFresh"><p>有 {lost.length} 项内容已不可用，客户看不到，请编辑。</p></div>
  :!!old.length&&<div className="shareFresh"><p>{old.map(([id])=>'「'+offer(id)!.name+'」有新版本 v'+offer(id)!.versions[0]).join('，')}</p>{canWrite()&&<button onClick={()=>act('bundles',{id:b.id,name:b.name,text:b.text,items:b.items.map(([id])=>[id,offer(id)!.versions[0]])}).catch(e=>warn(e.message))}>升级</button>}</div>}
  <div className="shareFoot"><span>{count?count+' 个分享在用':'还没有分享'}</span>{canWrite()&&<><button onClick={()=>open({bundle:b})}>编辑</button><button disabled={!!lost.length} onClick={()=>open({create:'b'+b.id})}><Share2 size={14}/>分享</button></>}</div></li>})}</ul></>
 :<div className="shareEmpty"><h2>还没有组合包</h2><p>把几个技能、专家或 MCP 打包成一份，用一个链接交给客户。</p>{add}</div>}
 {modal?.create!==undefined&&<Create data={data} keys={keys} clients={clients} preset={modal.create} act={act} close={()=>open(null)}/>}
 {link&&<Detail link={link} data={data} act={act} close={()=>open(null)} licenses={()=>go(5,keys.find(k=>k.id===link.license)?.c)}/>}
 {modal?.bundle&&<EditBundle bundle={modal.bundle===true?undefined:modal.bundle} data={data} act={act} close={()=>open(null)}/>}
 </div>
}
