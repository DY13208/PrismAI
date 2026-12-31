import {packageHash} from './package-hash'
import {live,api} from './live'
import {storageKey} from './scope'
import {blankRepo,RepoFields,LiveRepo,type Repo} from './Source'
import {UploadCard} from './UploadCard'
import React,{useState,useRef} from 'react'
import {FileArchive,GitBranch} from 'lucide-react'
import {inspect} from './inspect.mjs'
import {identify,availableIdentifier} from './project-meta.mjs'
import {empty,labels,type Entry} from './Catalog'
export type Pack={hash:string;file:string;name:string;files:number;size:number;version:string;path:string}
export type Info={name:string;slug?:string;display?:boolean;description:string;version:string;files:number;path:string;from:string[];runtime?:string;notes?:string[]}
export function storePackage(hash:string,file?:File){
 if(live)return file?api('upload',file).then(r=>{if(r.hash!==hash)throw Error('文件指纹不一致');return file}):api('zip/'+hash)
 return new Promise<File>((resolve,reject)=>{
 const req=indexedDB.open(storageKey('prism-packages'),1)
 req.onupgradeneeded=()=>req.result.createObjectStore('zip')
 req.onerror=()=>reject(req.error)
 req.onsuccess=()=>{
 const db=req.result,tx=db.transaction('zip',file?'readwrite':'readonly'),store=tx.objectStore('zip')
 const op=file?store.put(file,hash):store.get(hash)
 tx.onabort=()=>{db.close();reject(tx.error)}
 tx.oncomplete=()=>{db.close();if(file||op.result)resolve(file||op.result);else reject()}
 }
 })
}
export function downloadFile(blob:Blob,name:string){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
export function PackageInput({r,set,update,busy,found,report,products,switchType}:{switchType:(t:number)=>void,products:Entry[],r:Entry,set:(v:Entry)=>void,update:(f:File|null,pending:boolean,bad?:boolean)=>void,busy:boolean,found:(i:Info|null)=>void,report:boolean}){
 const [error,warn]=useState(''),[choices,offer]=useState<string[]>([])
 const [suggestion,suggest]=useState<{type:number,file:File}>()
 const original=useRef(r)
 // The commit the server resolved, as opposed to one the user typed: reading again then looks for a newer one.
 const locked=useRef(r.repo?.commit||'')
 const bound=!!(original.current.pack||original.current.repo)
 /** The entry with what was read filled in. A bound product keeps its name and identifier. */
 const fill=(info:Info,fallback:string,type=r.type)=>{
  if(r.type===2&&original.current.pack&&original.current.pack.name!==(info.slug||info.name))throw Error('技能名称与已绑定的 '+original.current.pack.name+' 不一致，请单独新增技能。')
  const base=original.current
  return {...r,type,name:bound?r.name:info.name,identifier:bound?r.identifier:availableIdentifier(identify(type,info,fallback),products),description:info.description||(bound?r.description:''),runtime:type===5?r.runtime:info.runtime||(bound?r.runtime:base.runtime),version:info.version||(bound?r.version:base.version)}
 }
 const read=async(repo:Repo)=>{
  warn('');offer([]);found(null);update(null,true)
  try{
   const got=await api('detect',{type:r.type,repo:{...repo,commit:repo.commit===locked.current?'':repo.commit}})
   const next={...repo,ref:got.ref,commit:got.commit}
   locked.current=got.commit
   if(got.choices){set({...r,repo:{...next,commit:''},pack:undefined});offer(got.choices);return update(null,false,true)}
   next.path=got.path
   const was=original.current.repo
   const same=!!was&&(['url','commit','path'] as const).every(k=>was[k]===next[k])
   set({...fill(got.info,next.url.split('/').pop()!),repo:same?was:next,pack:same?original.current.pack:undefined,link:''})
   found(got.info);update(null,false)
  }catch(e){set({...r,repo:{...repo,commit:''},pack:undefined});warn(e instanceof Error?e.message:'读取失败');update(null,false,true)}
 }
 const load=async(file?:File,type=r.type)=>{
 if(!file||busy)return
 warn('');suggest(undefined);found(null);update(null,true)
 try{
 if(!file.name.toLowerCase().endsWith('.zip'))throw Error('请选择 ZIP 压缩包。')
 const info=await inspect(file,type,(detected:number)=>{
  if(type===5||!detected||detected===type)return
  if(!report)suggest({type:detected,file})
  if(type===1&&detected===2)return
  throw Error('识别为'+labels[detected]+'包，'+(report?'请在对应产品列表新增。':'请切换类型后继续。'))
 },{manualUpload:true})
 if(type!==r.type){
  original.current=empty(type,r.id)
  switchType(type)
 }
 const hash=await packageHash(file)
 set({...fill(info,file.name.replace(/\.zip$/i,''),type),repo:undefined,link:'',pack:{name:type===2?(info.slug||info.name):info.name,path:info.path,file:file.name,size:file.size,files:info.files,hash,version:info.version}})
 found(info);update(file,false)
 }catch(e){set({...r,pack:original.current.pack});warn(e instanceof Error?e.message:'无法读取 ZIP');update(null,false,true)}
 }
 const toggle=(repo:boolean)=>{
 if(repo===!!r.repo)return
 update(null,false);warn('');offer([]);suggest(undefined);found(null)
 set({...r,repo:repo?original.current.repo||blankRepo():undefined,pack:undefined,link:repo?'':original.current.link})
 }
 return <div className="packZone">
 <div className="sourceTabs">
 <button type="button" disabled={busy} aria-pressed={!r.repo} onClick={()=>toggle(false)}><FileArchive size={15}/>上传 ZIP</button>
 <button type="button" disabled={busy} aria-pressed={!!r.repo} onClick={()=>toggle(true)}><GitBranch size={15}/>代码仓库</button>
 </div>
 {r.repo?live?<LiveRepo r={r} busy={busy} error={error} choices={choices} read={read} set={repo=>{set({...r,repo,pack:undefined});found(null);offer([]);warn('');update(null,false)}}/>:<RepoFields r={r} set={set}/>:<>
 <UploadCard product={r.type} zip busy={busy} error={error} load={load} replace={!!original.current.pack} clear={()=>{suggest(undefined);set({...original.current,customerIds:r.customerIds,repo:undefined});found(null);warn('');update(null,false)}}/>
 {suggestion&&<div className="zipKind">
 <span>{r.type===1&&suggestion.type===2?'识别为技能包，可直接保留为专家。':'切换后将重新读取当前文件。'}</span>
 <button className="blue" type="button" disabled={busy} onClick={()=>load(suggestion.file,suggestion.type)}>切换为{labels[suggestion.type]}</button>
 </div>}
  {r.pack&&report?<div className="report"><b>基础检查通过 · {r.pack.files} 个文件</b><br/>{r.pack.name} · {r.pack.file}<br/>识别文件 · {r.pack.path}。未执行代码，请人工复核。</div>:!r.pack&&!error&&<p>{['','上传后自动读取 WorkBuddy 专家包、SKILL.md、AGENT.md 或 expert.json，识别名称、说明和平台。','上传后自动读取 SKILL.md，识别名称、说明、版本和脚本环境。','上传后自动读取 server.json、package.json、README.md 和源码，识别名称、说明和传输协议。'][r.type]}</p>}
 {!live&&r.type!==5&&r.pack&&<label>已托管的 ZIP 下载地址（可选）<input type="url" placeholder="https://…" value={r.link||''} onChange={e=>set({...r,link:e.target.value.trim()})}/></label>}
 </>}
 </div>
}
