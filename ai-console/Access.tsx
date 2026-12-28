import {api} from './live'
import {CopyText} from './RepoDialogs'
import React,{useEffect,useState} from 'react'
import {Plus,X} from 'lucide-react'
import './access.css'
type Info={address:string;skill:string;services:{product:number;url:string;headers:string[];tools:{name:string;text:string}[];checked:number}[]}
const useInfo=()=>{
 const [info,set]=useState<Info|null>(null),[error,warn]=useState('')
 useEffect(()=>{api('services').then(set).catch(e=>warn(e.message))},[])
 return {info,set,error}
}
const json=(address:string,key:string,name='prism')=>JSON.stringify({mcpServers:{[name]:{type:'http',url:address,headers:{Authorization:'Bearer '+key}}}},null,2)
const clients:[string,string,(address:string,key:string,name?:string)=>string][]=[
 ['WorkBuddy','在 MCP 设置中添加下面的配置，保存后启用。',json],
 ['Claude Code','在终端运行一次，然后重新打开 Claude Code。',(a,k,name='prism')=>`claude mcp add --transport http --scope user ${name} ${a} --header "Authorization: Bearer ${k}"`],
 ['Codex','加到 ~/.codex/config.toml 的末尾，然后重新打开 Codex。',(a,k,name='prism')=>`[mcp_servers.${name}]\nurl = "${a}"\nhttp_headers = { Authorization = "Bearer ${k}" }`],
 ['其他','支持 Streamable HTTP 和自定义请求头的 AI 工具都可以使用。',json],
]
const local=(a:string)=>/\/\/(127\.0\.0\.1|localhost)[:/]/.test(a)
/** What a customer needs to use the products of a license from their own AI client. */
export function Connect({secret}:{secret:string}){
 const {info,error}=useInfo(),[at,pick]=useState(0)
 if(error)return <p role="alert" className="dangerText">{error}</p>
 if(!info)return <p>正在读取接入地址…</p>
 const key=secret||'pk_客户的密钥',[name,hint,make]=clients[at],code=make(info.address,key)
 return <div role="region" className="connect" aria-label="客户接入">
 <div className="connectHead"><b>客户接入</b><div role="group" aria-label="选择 AI 工具">{clients.map(([n],i)=><button type="button" key={n} aria-pressed={i===at} onClick={()=>pick(i)}>{n}</button>)}</div></div>
 <p>{hint}</p>
 <div className="connectCode"><pre>{code}</pre><CopyText text={code} label={'复制 '+name+' 配置'}/></div>
 <small>{secret?'配置里已经填好密钥，只发给这位客户。':'把「pk_客户的密钥」换成创建授权时复制的密钥。'}{local(info.address)&&'当前地址只能在这台电脑使用，给其他电脑用请先设置 SHARE_URL。'}</small>
 <small>WorkBuddy 等工具没有主动使用棱镜时，可以再安装<a href={info.skill} download>棱镜入口技能</a>。</small>
 </div>
}
type AdminInfo={address:string;tokens:{id:string;created:number;used:number|null}[];secret?:string}
/** Admin MCP for operating the console from an AI client. Customer keys cannot use this address. */
export function AdminConnect(){
 const [info,set]=useState<AdminInfo|null>(null),[error,warn]=useState(''),[busy,wait]=useState(false),[at,pick]=useState(0),[secret,show]=useState('')
 useEffect(()=>{api('mcp-tokens').then(set).catch(e=>warn(e.message))},[])
 async function send(body:any){
  wait(true);warn('')
  try{const next=await api('mcp-tokens',body);set(next);show(next.secret||'')}
  catch(e){warn((e as Error).message)}finally{wait(false)}
 }
 if(error&&!info)return <section className="connect" aria-label="管理 MCP"><p role="alert" className="dangerText">{error}</p></section>
 if(!info)return <section className="connect" aria-label="管理 MCP"><p>正在读取管理 MCP…</p></section>
 const key=secret||'pa_管理凭证',[name,hint,make]=clients[at],code=make(info.address,key,'prism-admin')
 return <section className="connect" aria-label="管理 MCP">
 <div className="connectHead"><b>管理 MCP</b><div role="group" aria-label="选择 AI 工具">{clients.map(([n],i)=><button type="button" key={n} aria-pressed={i===at} onClick={()=>pick(i)}>{n}</button>)}</div></div>
 <p>给管理员自己的 AI 工具使用，可以查看和操作棱镜的产品、客户、授权、仓库、组合包和分享。客户的授权 key 不能连接这个地址。</p>
 <p>{hint}</p>
 <div className="connectCode"><pre>{code}</pre><CopyText text={code} label={'复制管理 '+name+' 配置'}/></div>
 {secret?<small>凭证只显示这一次。配置里已经填好，请立即复制保存。</small>:<small>先创建凭证，再把「pa_管理凭证」换成完整值。</small>}
 {error&&<p role="alert" className="dangerText">{error}</p>}
 <div className="devButtons"><button className="primary" disabled={busy} onClick={()=>send({})}>{busy?'正在创建…':'创建凭证'}</button></div>
 {!!info.tokens.length&&<ul className="adminTokens">{info.tokens.map(t=><li key={t.id}><code>{t.id}</code><span>{new Date(t.created).toLocaleString('zh-CN',{hour12:false})}</span><button type="button" disabled={busy} onClick={()=>send({op:'revoke',id:t.id})}>撤销</button></li>)}</ul>}
 </section>
}
type Header={name:string;value:string|null}
/** Where an MCP product runs. Customers never see this address; the platform checks their key and passes calls on. */
export function Service({id,disabled}:{id:number;disabled:boolean}){
 const {info,set,error}=useInfo()
 const saved=info?.services.find(s=>s.product===id)
 const [editing,edit]=useState(false),[url,type]=useState(''),[headers,put]=useState<Header[]>([])
 const [busy,wait]=useState(false),[problem,warn]=useState(''),[closing,close]=useState(false)
 function start(){type(saved?.url||'');put((saved?.headers||[]).map(name=>({name,value:null})));warn('');edit(true)}
 async function send(body:any){
  wait(true);warn('')
  try{set(await api('services',{product:id,...body}));edit(false);close(false)}
  catch(e){warn((e as Error).message)}finally{wait(false)}
 }
 const form=editing||(!!info&&!saved)
 return <section className="service"><header>在线服务{saved&&!form&&<button className="more" disabled={disabled} onClick={start}>修改</button>}</header>
 {error?<p role="alert" className="dangerText">{error}</p>:!info?<p>正在读取…</p>:form?<form onSubmit={e=>{e.preventDefault();send({url,headers:Object.fromEntries(headers.filter(h=>h.name.trim()).map(h=>[h.name.trim(),h.value]))})}}>
 <p>填写这个 MCP 实际运行的地址。客户只会看到棱镜的地址，每次调用都先验证授权。</p>
 <label>服务地址<input required maxLength={500} placeholder="http://192.168.1.20:3000/mcp" value={url} disabled={busy||disabled} onChange={e=>type(e.target.value)}/></label>
 {headers.map((h,i)=><div className="serviceHeader" key={i}>
 <input aria-label="请求头名称" placeholder="Authorization" value={h.name} disabled={busy||h.value===null} onChange={e=>put(headers.map((x,j)=>j===i?{...x,name:e.target.value}:x))}/>
 {h.value===null?<button type="button" className="kept" disabled={busy} onClick={()=>put(headers.map((x,j)=>j===i?{...x,value:''}:x))}>已保存，点击更换</button>:
 <input aria-label="请求头的值" type="password" autoComplete="off" placeholder="Bearer …" value={h.value} disabled={busy} onChange={e=>put(headers.map((x,j)=>j===i?{...x,value:e.target.value}:x))}/>}
 <button type="button" aria-label="移除请求头" disabled={busy} onClick={()=>put(headers.filter((_,j)=>j!==i))}><X size={14}/></button></div>)}
 {headers.length<10&&<button type="button" className="addHeader" disabled={busy||disabled} onClick={()=>put([...headers,{name:'',value:''}])}><Plus size={14}/>服务需要密钥时，添加请求头</button>}
 {problem&&<p role="alert" className="dangerText">{problem}</p>}
 <div className="devButtons"><button className="primary" disabled={busy||disabled||!url.trim()}>{busy?'正在连接…':'连接并保存'}</button>{saved&&<button type="button" disabled={busy} onClick={()=>edit(false)}>取消</button>}</div>
 <small>需要支持 Streamable HTTP。只有 stdio 的 MCP 要先改成网络服务，或让客户下载后自己运行。</small></form>:<>
 <dl><div><dt>服务地址</dt><dd>{saved!.url}</dd></div>{!!saved!.headers.length&&<div><dt>请求头</dt><dd>{saved!.headers.join('、')}（已加密保存）</dd></div>}</dl>
 <details><summary>{saved!.tools.length} 个工具</summary><ul>{saved!.tools.map(t=><li key={t.name}><code>{t.name}</code><small>{t.text}</small></li>)}</ul></details>
 {problem&&<p role="alert" className="dangerText">{problem}</p>}
 <div className="devButtons">{closing?<><span>关闭后客户立即不能使用这些工具。</span><button disabled={busy} onClick={()=>send({url:null})}>确认关闭</button><button disabled={busy} onClick={()=>close(false)}>取消</button></>:<button disabled={disabled} onClick={()=>close(true)}>关闭在线服务</button>}</div></>}
 </section>
}
