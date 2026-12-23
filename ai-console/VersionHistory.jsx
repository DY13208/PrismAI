import React,{useEffect,useMemo,useState} from 'react'
import {ChevronLeft,ChevronRight,ArrowLeftRight,Download,GitCompare,History} from 'lucide-react'
import {BlobReader,ZipReader,Uint8ArrayWriter} from '@zip.js/zip.js'
import {diffLines} from 'diff'
import {pathsOf,changes} from './version-files.mjs'
import {storePackage,downloadFile} from './Packages'
import './versions.css'

const names=['新增','删除','修改','未变']
async function index(v){
 if(!v.pack?.hash)throw Error('该版本没有归档 ZIP，暂时无法比较。')
 const file=await storePackage(v.pack.hash)
 const zip=new ZipReader(new BlobReader(file),{useWebWorkers:false,checkSignature:true})
 const hashes=new Map(),texts=new Map()
 try{
  const entries=(await zip.getEntries()).filter(e=>!e.directory)
  const paths=pathsOf(entries.map(e=>e.filename))
  let size=0
  for(const entry of entries){
   const name=paths.get(entry.filename)
   if(!name)continue
   if((size+=entry.uncompressedSize)>64*1024*1024)throw Error('解压内容过大')
   const bytes=await entry.getData(new Uint8ArrayWriter())
   hashes.set(name,new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)).join('.'))
   if(bytes.length>200000){texts.set(name,null);continue}
   try{const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);texts.set(name,text.includes('\0')?null:text)}
   catch{texts.set(name,null)}
  }
  return {hashes,texts}
 }finally{await zip.close()}
}
function Lines({before,after,kind}){
 const rows=useMemo(()=>{
  if(before===null||after===null)return null
  const chunks=diffLines(before??'',after??'',{timeout:250,maxEditLength:1800})
  if(!chunks)return null
  let l=0,r=0
  const rows=[]
  for(const part of chunks){
   const lines=part.value.split('\n')
   if(lines.at(-1)==='')lines.pop()
   if(lines.length+rows.length>4000)return null
   for(const text of lines)rows.push([part.added?'':++l,part.removed?'':++r,part.added?'+':part.removed?'-':' ',text])
  }
  return rows
 },[before,after])
 if(!rows)return <p>二进制文件、较大文件或差异过多，请下载对应版本后查看。</p>
 if(!rows.length)return <p>空文件</p>
 return <div className="vhLines" tabIndex={0} aria-label="文件内容差异">{kind===2&&before===after&&<p>文件编码有变化，文本内容一致。</p>}
 {rows.map(([a,b,op,line],i)=><div key={i} data-op={op}><span>{a}</span><span>{b}</span><em>{op}</em><code>{line}</code></div>)}</div>
}
function Comparison({older,newer}){
 const [result,set]=useState(null),[pos,move]=useState(0)
 useEffect(()=>{
  let current=true
  Promise.all([index(older),index(newer)]).then(([a,b])=>{
   if(current)set({a,b,files:changes(a.hashes,b.hashes)})
  }).catch(e=>{if(current)set({error:e?.message||'无法读取版本文件，请检查归档。'})})
  return ()=>{current=false}
 },[older.pack?.hash,newer.pack?.hash])
 if(!result||result.error)return <p role="status">{result?.error||'正在比较归档文件…'}</p>
 const {a,b,files}=result,f=files[pos]
 return <>
 <div className="vhCounts">{names.map((n,k)=><div key={n}><b>{files.filter(x=>x.kind===k).length}</b>{n}</div>)}</div>
 {f&&<><div className="vhFiles">
 <button aria-label="上一个文件" disabled={!pos} onClick={()=>move(pos-1)}><ChevronLeft size={16}/></button>
 <select aria-label="选择对比文件" value={pos} onChange={e=>move(Number(e.target.value))}>{files.map((x,i)=><option key={x.path} value={i}>{names[x.kind]}　{x.path}</option>)}</select>
 <span>{pos+1} / {files.length}</span><button aria-label="下一个文件" disabled={pos===files.length-1} onClick={()=>move(pos+1)}><ChevronRight size={16}/></button>
 </div><div className="vhDiff"><div>文件内容 <small>v{older.version} → v{newer.version}</small></div>
 <Lines key={pos} kind={f.kind} before={a.texts.get(f.path)} after={b.texts.get(f.path)}/></div></>}
 </>
}
export default function VersionHistory({versions,active,selected,onSelect,releases,children}){
 const [compare,set]=useState(false),[left,L]=useState(1),[right,R]=useState(0),[error,warn]=useState('')
 const selector=(label,n,other,update)=><label>{label}<select aria-label={label} value={n} onChange={e=>update(Number(e.target.value))}>{versions.map((v,i)=><option key={v.version} disabled={i===other} value={i}>v{v.version}</option>)}</select></label>
 const download=async v=>{warn('');try{downloadFile(await storePackage(v.pack.hash),v.identifier+'-'+v.version+'.zip')}catch{warn('读取安装包失败，请检查归档。')}}
 return <div className="vh">
 <div className="vhTabs"><button aria-pressed={!compare} onClick={()=>set(false)}><History size={15}/>版本列表</button><button aria-pressed={compare} onClick={()=>set(true)}><GitCompare size={15}/>版本对比</button></div>
 {!compare?<>{versions.map((s,i)=><div className="vhEntry" key={s.version} data-current={selected===s}>
 <button className="row" aria-pressed={selected===s} onClick={()=>onSelect(s)}>
 <b>v{s.version}</b>{!i&&<small>最新</small>}{active===s.version&&<small>发布中</small>}
 <time>{s.saved?new Date(s.saved).toLocaleDateString('zh-CN'):'—'}</time>
 </button>
 {s.pack&&<button className="vhDownload" aria-label={'下载原包 v'+s.version} title="下载原包" onClick={()=>download(s)}><Download size={16}/></button>}
 <p>{s.repo?'代码仓库':'ZIP 包'}{s.pack?' · '+s.pack.files+' 个文件':''}{releases?.[s.version]?.note?' · '+releases[s.version].note:''}</p>
 </div>)}{error&&<p role="alert">{error}</p>}{children}</>:versions.length<2?<p>当前只有一个版本。新建版本后即可对比文件变化。</p>:<>
 <div className="vhPair">{selector('基准版本',left,right,L)}<button className="vhSwap" aria-label="交换对比版本" onClick={()=>{L(right);R(left)}}><ArrowLeftRight size={16}/></button>{selector('目标版本',right,left,R)}</div>
 <Comparison key={versions[left].version+'-'+versions[right].version} older={versions[left]} newer={versions[right]}/>
 </>}
 </div>
}
