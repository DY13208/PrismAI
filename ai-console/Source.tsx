import {live,share,gitOpen,gitShown,gitStored} from './live'
import React,{useState} from 'react'
import {FileArchive,GitBranch,LoaderCircle,ScanText,ArrowUpRight,Download,Link2,History,FolderOpen} from 'lucide-react'
import {ZipReader,BlobReader,TextWriter} from '@zip.js/zip.js'
import {storePackage,downloadFile,type Pack} from './Packages'
import type {Entry} from './Catalog'
import './source.css'
export type Repo={url:string;ref:string;commit:string;path:string}
export type Snapshot=Pick<Entry,'name'|'identifier'|'version'|'owner'|'pack'|'repo'|'link'|'saved'>
export function sourceLabel(r:Snapshot){return r.repo?'代码仓库':r.pack?'ZIP 包':'未绑定'}
export function snapshot({name,identifier,version,owner,pack,repo,link,saved}:Entry):Snapshot{
 return {name,identifier,version,owner,pack,repo,link,saved}
}
function safeUrl(raw:string){
 try{const url=new URL(gitStored(raw));return (live?['127.0.0.1:13002','localhost:13002'].includes(url.host)&&url.protocol==='http:':url.protocol==='https:')&&!url.username&&!url.password&&!url.search&&!url.hash&&url.pathname!=='/'}
 catch{return false}
}
export function bind(entry:Entry,r:Entry){
 if(!r.pack&&!r.repo)return '请上传 ZIP 或填写代码仓库。'
 if(r.repo){
  const g=r.repo
  if(!safeUrl(g.url))return '请填写有效的仓库地址，不要包含凭据、查询参数或锚点。'
  if(live&&!g.commit)return '请先点「读取」识别仓库内容。'
  if(!g.commit&&!g.ref)return '请填写分支、标签或提交 SHA。'
  if(g.commit&&!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(g.commit))return '请使用完整的 40 或 64 位提交 SHA。'
  if(!live&&!g.commit&&r.status==='已发布')return '发布前请填写完整提交 SHA，避免分支变更后版本无法追溯。'
  if(g.path&&g.path.split('/').some(n=>!n||n==='..'||n==='.'||/[\\:]/.test(n)))return '请填写仓库内相对路径，例如 skills/orders，根目录请留空。'
 }
 const signature=(x:Entry)=>x.repo?JSON.stringify(x.repo):x.pack?.hash
 const diff=signature(r)!==signature(entry)
 if(entry.repo||entry.pack){
  if(diff&&r.version===entry.version){
   if(!(entry.repo&&!entry.repo.commit&&entry.status==='草稿'))return '来源发生变化，请填写新版本号以保留原版本。'
  }
  if(!diff&&r.version!==entry.version)return '请为新版本更换 ZIP 或更新仓库提交。'
 }
 if(r.history?.some(h=>h.version===r.version))return '该版本已在来源历史中，请使用其他版本号。'
 if(diff||!entry.saved)r.saved=Date.now()
 if(r.version!==entry.version&&(entry.repo||entry.pack))r.history=[snapshot(entry),...(entry.history||[])]
 return ''
}
export const blankRepo=():Repo=>({url:'',ref:live?'':'main',commit:'',path:''})
/** Accepts the address of a folder or commit page in Gitea as well as the repository's own. */
export function parseRepo(repo:Repo):Repo{
 try{
  const u=new URL(repo.url)
  const [owner,name,src,kind,ref,...path]=u.pathname.split('/').filter(Boolean).map(decodeURIComponent)
  if(!owner||!name)return repo
  const url=gitStored(u.origin+'/'+owner+'/'+name.replace(/\.git$/i,''))
  if(src!=='src'||!ref)return {...repo,url}
  return kind==='commit'?{url,ref:'',commit:ref,path:path.join('/')}:{url,ref,commit:'',path:path.join('/')}
 }catch{return repo}
}
export function LiveRepo({r,set,read,busy,error,choices}:{r:Entry;set:(repo:Repo)=>void;read:(repo:Repo)=>void;busy:boolean;error:string;choices:string[]}){
 const repo=r.repo!
 const field=(k:keyof Repo,label:string,ph:string)=><label>{label}<input maxLength={180} placeholder={ph} value={repo[k]} disabled={busy} onChange={e=>set({...repo,...(k==='ref'?{commit:''}:{}),[k]:e.target.value.trim()})} onKeyDown={enter}/></label>
 const enter=(e:React.KeyboardEvent)=>{if(e.key==='Enter'){e.preventDefault();go()}}
 const go=()=>{if(!busy&&repo.url)read(parseRepo(repo))}
 return <>
 <label htmlFor="repoUrl">仓库地址</label>
 <div className="repoRead"><input id="repoUrl" maxLength={512} placeholder={gitShown('http://127.0.0.1:13002/owner/project')} value={repo.commit?gitShown(repo.url):repo.url} disabled={busy} onChange={e=>set({url:e.target.value.trim(),ref:'',commit:'',path:''})} onKeyDown={enter}/>
 <button type="button" className="primary" disabled={busy||!repo.url} onClick={go}>{busy?<LoaderCircle size={15} className="spin"/>:<ScanText size={15}/>}{busy?'读取中':'读取'}</button></div>
 {error&&<p role="alert" className="dangerText">{error}</p>}
 {choices.length>0&&<div className="repoChoices"><b>仓库里有 {choices.length} 个技能，选择要导入的一个</b>{choices.map(path=><button type="button" key={path} disabled={busy} onClick={()=>read({...repo,path})}><FolderOpen size={15}/>{path}</button>)}</div>}
 <details className="repoMore"><summary>指定分支、子目录或提交</summary>
 <div className="pair">{field('ref','分支或标签','默认分支')}{field('path','子目录','自动查找')}</div>
 {field('commit','提交 SHA','默认取最新提交')}</details>
 <p>支持平台自带的 Gitea，也可以直接粘贴某个文件夹页面的地址。私有仓库请先授予 prism-bot 读取权限。</p></>
}
export function RepoFields({r,set}:{r:Entry;set:(next:Entry)=>void}){
 const repo=r.repo!
 function field(k:keyof Repo,label:string,ph:string){
 return <label>{label}<input maxLength={k==='url'?512:180} placeholder={ph} value={repo[k]} onChange={e=>set({...r,pack:live?undefined:r.pack,repo:{...repo,[k]:e.target.value.trim()}})} onBlur={()=>{
 if(k!=='url'||!safeUrl(repo.url))return
 const slug=new URL(repo.url).pathname.split('/').filter(Boolean).pop()!.replace(/\.git$/i,'')
 set({...r,name:r.name||slug,identifier:r.identifier||['','expert.','skill.','mcp.'][r.type]+slug.replace(/[^a-z0-9_-]/gi,'-')})
 }}/></label>}
 return <>{field('url','仓库地址 *','https://github.com/team/project')}
 <div className="pair">{field('ref','分支或标签','main')}{field('path','子目录（可选）','skills/orders')}</div>
 {field('commit','提交 SHA（可选）','完整的 Git 提交哈希')}
 <p>{live?'保存时会锁定提交并归档 ZIP。请授予 prism-bot 仓库读取权限。':'仅登记来源，请勿填写令牌。'}</p></>
}
function Files({pack}:{pack:Pack}){
 const [files,list]=useState<string[]>([]),[message,show]=useState('')
 const pending=React.useRef(0)
 async function read(path?:string){
  const seq=++pending.current
  try{
   const zip=new ZipReader(new BlobReader(await storePackage(pack.hash)),{useWebWorkers:false})
   try{
    const entries=await zip.getEntries()
    list(entries.filter(f=>!f.directory).map(f=>f.filename))
    if(!path)return
    const file=entries.find(f=>f.filename===path)
    if(!file||!("getData" in file)||file.uncompressedSize>256*1024||!/[.](md|txt|json|toml|tsx?|jsx?|mjs|cjs|py|css|html|sh|ya?ml)$/i.test(path))return show('此文件不支持在线预览，请下载原包查看。')
    const text=await file.getData(new TextWriter(),{checkSignature:true})
    if(seq===pending.current)show(path+'\n\n'+text)
   }finally{await zip.close()}
  }catch{show('本机未找到文件或读取失败，请重新导入。')}
 }
 return <details onToggle={e=>{if(e.currentTarget.open&&!files.length)read(pack.path)}}>
 <summary>查看文件清单和源码 · {pack.files} 个文件</summary>
 <div className="fileTree">{files.map(p=><button key={p} onClick={()=>read(p)}>{p}</button>)}</div>
 {message&&<pre>{message}</pre>}</details>
}
export function Version({v}:{v:Snapshot}){
 const [msg,say]=useState('')
 const {pack,repo}=v
 return <div className="versionInfo">
 <b>{v.identifier} · v{v.version}</b>
 {v.saved&&<small>{new Date(v.saved).toLocaleString()} · {v.owner||'未指定负责人'}</small>}
 {pack&&<><div>{pack.file} · {(pack.size/1024).toFixed(1)} KB</div>
 <Files pack={pack}/><details><summary>SHA-256 文件指纹</summary>{pack.hash}</details>
 <div className="packButtons"><button onClick={async()=>{try{downloadFile(await storePackage(pack.hash),pack.file)}catch{say('文件不可用')}}}><Download size={14}/>下载 ZIP</button>
 {live&&<button onClick={async()=>{try{const url=await share(pack.hash);try{await navigator.clipboard.writeText(url);say('已复制，持链接者 24 小时内可下载')}catch{say(url)}}catch(e){say((e as Error).message)}}}><Link2 size={14}/>复制 24 小时下载链接</button>}
 {!live&&v.link&&<button onClick={async()=>{try{await navigator.clipboard.writeText(v.link!);say('已复制托管链接')}catch{say(v.link!)}}}><Link2 size={14}/>复制下载链接</button>}</div>{msg}</>}
 {live&&(v as any).mirror&&<p>Gitea 归档 · <a href={gitOpen((v as any).mirror.url+'/src/commit/'+(v as any).mirror.commit+'/'+(v as any).mirror.path)} target="_blank" rel="noopener noreferrer">{(v as any).mirror.commit.slice(0,12)} ↗</a></p>}
 {repo&&<><a href={live?gitOpen(repo.url):repo.url} target="_blank" rel="noopener noreferrer">{gitShown(repo.url)}<ArrowUpRight size={13}/></a><div>{repo.ref||'未指定分支'} · {repo.path||'根目录'}</div><div>提交 SHA　{repo.commit||'未锁定'}</div><small>{live?'Gitea · 已锁定提交':'手动登记 · 未在线核验'}</small></>}
 </div>
}
export function Sources({r,edit}:{r:Entry;edit:()=>void}){
 return <div className="sources">{!r.pack&&!r.repo?<button className="drop" disabled={r.deleted} onClick={edit}><FolderOpen size={16}/>绑定 ZIP 或代码仓库</button>:<>
 <h4>{r.repo?<GitBranch size={15}/>:<FileArchive size={15}/>}当前来源</h4>
 <Version v={r}/>
 {!!r.history?.length&&<><h4><History size={15}/>历史版本</h4>{r.history.map(h=><details key={h.version}><summary>v{h.version} · {sourceLabel(h)} · {h.name}</summary><Version v={h}/></details>)}</>}</>}
 </div>
}
