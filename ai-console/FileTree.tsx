import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import {BlobReader,BlobWriter,TextWriter,ZipReader,type Entry,type FileEntry} from '@zip.js/zip.js'
import {ChevronLeft,ChevronRight,FileText,Folder,FolderOpen,Files} from 'lucide-react'
import {storePackage} from './Packages'
import './file-tree.css'

// Adapted from File Tree by @jatin-yadav05 (21st.dev), with ZIP entries as leaves.
type Node={name:string,children:Map<string,Node>,file?:FileEntry}
function tree(entries:Entry[]){
 let root:Node={name:'',children:new Map()}
 for(const entry of entries){
  const parts=entry.filename.split(/[\\/]/).filter(s=>s&&s!=='.')
  let parent=root
  parts.forEach((name,i)=>{
   const file=i===parts.length-1&&'getData' in entry?entry:undefined
   const key=(file?'file:':'dir:')+name
   if(!parent.children.has(key))parent.children.set(key,{name,children:new Map(),file})
   parent=parent.children.get(key)!
  })
 }
 // Open a single enclosing package directory at its contents.
 if(root.children.size===1){
  const [only]=root.children.values()
  if(!only.file)root=only
 }
 return root
}
function size(bytes:number){
 if(bytes<1024)return bytes+' B'
 return bytes<1048576?(bytes/1024).toFixed(1)+' KB':(bytes/1048576).toFixed(1)+' MB'
}
type Open=(file:FileEntry,button:HTMLButtonElement)=>void
function Branch({node,open,selected}:{node:Node,open:Open,selected?:FileEntry}){
 const rows=[...node.children.entries()].sort(([,a],[,b])=>Number(!!a.file)-Number(!!b.file)||a.name.localeCompare(b.name,'zh-CN',{numeric:true}))
 return <ul>{rows.map(([key,child])=><FileItem key={key} node={child} open={open} selected={selected}/>)}</ul>
}
function FileItem({node,open,selected}:{node:Node,open:Open,selected?:FileEntry}){
 const [expanded,toggle]=useState(false)
 const {file,name}=node
 const Icon=file?FileText:expanded?FolderOpen:Folder
 return <li>
  <button type="button" aria-label={name} title={file?.filename||name} aria-expanded={file?undefined:expanded}
   aria-current={file&&file===selected?'true':undefined} onClick={e=>file?open(file,e.currentTarget):toggle(!expanded)}>
   {file?<span className="ft-space"/>:<ChevronRight className="ft-arrow" size={14}/>}
   <Icon size={17}/><span className="ft-name">{name}</span>
   {file&&<span className="ft-size">{size(file.uncompressedSize)}</span>}
  </button>
  {expanded&&<Branch node={node} open={open} selected={selected}/>}
 </li>
}

const images:Record<string,string>={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp'}
function Preview({file,back}:{file:FileEntry,back:()=>void}){
 const [result,set]=useState<{text?:string,image?:string,message?:string}>({})
 const [raw,showRaw]=useState(false)
 const md=/\.(md|markdown)$/i.test(file.filename)
 useEffect(()=>{
  let active=true,url=''
  const ext=file.filename.split('.').pop()!.toLowerCase()
  const mime=Object.hasOwn(images,ext)?images[ext]:undefined
  async function read(){
   if(file.uncompressedSize>(mime?5*1024:256)*1024)return {message:'文件较大，请下载 ZIP 后查看。'}
   if(mime){
    const blob=await file.getData(new BlobWriter(mime),{checkSignature:true})
    if(active)url=URL.createObjectURL(blob)
    return {image:url}
   }
   if(!/\.(md|markdown|txt|jsonl?|toml|[cm]?[tj]sx?|py|css|html?|sh|ya?ml|xml|svg|csv|ini|sql|go|rs|java|rb|ps1|bat|vue|log|cfg|conf|tsv|properties|gitignore)$|(^|\/)(Dockerfile|LICENSE|README|Makefile)$/i.test(file.filename))return {message:'此文件类型暂不支持预览，请下载 ZIP 后查看。'}
   return {text:await file.getData(new TextWriter(),{checkSignature:true})}
  }
  read().then(value=>{if(active)set(value)}).catch(()=>{if(active)set({message:'无法读取文件，请下载 ZIP 后检查。'})})
  return ()=>{active=false;if(url)URL.revokeObjectURL(url)}
 },[file])
 return <>
  <div className="ft-bar">
   <button autoFocus type="button" onClick={back}><ChevronLeft size={16}/>返回文件树</button>
   <span className="ft-name" title={file.filename}>{file.filename}</span>
   {md&&!!result.text&&<button type="button" onClick={()=>showRaw(!raw)}>{raw?'预览':'原文'}</button>}
   <span className="ft-size">{size(file.uncompressedSize)}</span>
  </div>
  <div className="ft-preview" tabIndex={0}>
   {result.image?<img src={result.image} alt={file.filename} onError={()=>set({message:'图片读取失败'})}/>:
    result.text===undefined?<div role="status">{result.message||'正在读取文件…'}</div>:
    !result.text?<div role="status">空文件</div>:md&&!raw?<DocumentView text={result.text}/>:<pre>{result.text}</pre>}
  </div>
 </>
}

export function FileTree({hash}:{hash:string}){
 const [root,setRoot]=useState<Node>()
 const [error,fail]=useState(false)
 const [attempt,retry]=useState(0)
 const [selected,select]=useState<FileEntry>()
 const [preview,show]=useState(false)
 const last=useRef<HTMLButtonElement|null>(null)
 const list=useRef<HTMLDivElement>(null)
 const scroll=useRef(0)
 useEffect(()=>{
  let active=true,zip:ZipReader<Blob>|undefined
  async function load(){
   const blob=await storePackage(hash)
   if(!active)return
   zip=new ZipReader(new BlobReader(blob),{useWebWorkers:false})
   const entries=await zip.getEntries()
   if(active)setRoot(tree(entries))
  }
  load().catch(()=>{if(active)fail(true)})
  return ()=>{active=false;void zip?.close()}
 },[hash,attempt])
 useLayoutEffect(()=>{
  if(!preview&&last.current&&list.current){
   list.current.scrollTop=scroll.current
   last.current.focus({preventScroll:true})
  }
 },[preview])
 function open(file:FileEntry,button:HTMLButtonElement){
  scroll.current=list.current!.scrollTop
  last.current=button
  select(file)
  show(true)
 }
 return <div className="ft-panel">
  <div hidden={preview}>
   <div className="ft-bar"><Files size={16}/>{root?.name||'文件树'}</div>
   <div className="ft-list" ref={list}>
    {error?<div role="status">读取 ZIP 失败，请检查文件是否可用。<button type="button" onClick={()=>{fail(false);retry(attempt+1)}}>重试</button></div>:
     !root?<div role="status">正在读取目录…</div>:!root.children.size?<div role="status">目录为空</div>:
     <Branch node={root} open={open} selected={selected}/>}
   </div>
  </div>
  {preview&&selected&&<Preview file={selected} back={()=>show(false)}/>}
 </div>
}

// Render common Markdown blocks as text-only React elements. Never mount package HTML.
function DocumentView({text}:{text:string}){
 const lines=text.split(/\r?\n/)
 const blocks:React.ReactNode[]=[]
 let start=0
 if(lines[0]==='---'){
  const end=lines.indexOf('---',1)
  if(end>0){
   blocks.push(<details key="meta"><summary>文档属性</summary><pre>{lines.slice(1,end).join('\n')}</pre></details>)
   start=end+1
  }
 }
 function inline(line:string){
  return line.split(/(\*\*[^*]+\*\*|\x60[^\x60]+\x60)/).map((s,i)=>i%2===0?s:s.startsWith('**')?<strong key={i}>{s.slice(2,-2)}</strong>:<code key={i}>{s.slice(1,-1)}</code>)
 }
 for(let i=start;i<lines.length;i++){
  const line=lines[i]
  if(!line.trim())continue
  const heading=line.match(/^(#{1,6})\s+(.+)/)
  if(heading)blocks.push(React.createElement('h'+heading[1].length,{key:i},inline(heading[2])))
  else if(/^(\x60{3}|~~~)/.test(line)){
   const fence=line.slice(0,3),begin=++i
   while(i<lines.length&&!lines[i].startsWith(fence))i++
   blocks.push(<pre key={i}>{lines.slice(begin,i).join('\n')}</pre>)
  }else if(/^[-*+]\s/.test(line)){
   const items=[]
   while(i<lines.length&&/^[-*+]\s/.test(lines[i])){
    items.push(<li key={i}>{inline(lines[i].slice(2))}</li>)
    i++
   }
   i--
   blocks.push(<ul key={i}>{items}</ul>)
  }else if(line==='---')blocks.push(<hr key={i}/>)
  else blocks.push(<p key={i}>{inline(line)}</p>)
 }
 return <div className="ft-doc">{blocks}</div>
}
