import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import Excel from 'exceljs'
import {BlobReader,BlobWriter,TextWriter,ZipReader,type Entry,type FileEntry} from '@zip.js/zip.js'
import {ArrowLeft,FolderTree} from 'lucide-react'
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
const getFileIcon = (extension?: string) => {
  const iconMap: Record<string, { color: string; icon: string }> = {
    tsx: { color: "oklch(0.65 0.18 220)", icon: "⚛" },
    ts: { color: "oklch(0.6 0.15 230)", icon: "◆" },
    jsx: { color: "oklch(0.7 0.2 200)", icon: "⚛" },
    js: { color: "oklch(0.8 0.18 90)", icon: "◆" },
    css: { color: "oklch(0.65 0.2 280)", icon: "◈" },
    json: { color: "oklch(0.75 0.15 85)", icon: "{}" },
    md: { color: "var(--ft-muted)", icon: "◊" },
    svg: { color: "oklch(0.7 0.15 160)", icon: "◐" },
    png: { color: "oklch(0.65 0.12 160)", icon: "◑" },
    default: { color: "var(--ft-muted)", icon: "◇" },
  }
  return extension && Object.hasOwn(iconMap,extension) ? iconMap[extension] : iconMap.default
}

function Branch({node,open,selected,depth=0}:{node:Node,open:Open,selected?:FileEntry,depth?:number}){
 const rows=[...node.children.entries()].sort(([,a],[,b])=>Number(!!a.file)-Number(!!b.file)||a.name.localeCompare(b.name,'zh-CN',{numeric:true}))
 return <ul>{rows.map(([key,child])=><FileItem key={key} node={child} depth={depth} open={open} selected={selected}/>)}</ul>
}
function FileItem({node,open,selected,depth}:{node:Node,open:Open,selected?:FileEntry,depth:number}){
 const [expanded,toggle]=useState(true)
 const {file,name}=node
 const icon=getFileIcon(name.split('.').pop()?.toLowerCase())
 return <li>
  <button type="button" aria-label={name} title={file?.filename||name} aria-expanded={file?undefined:expanded}
   style={{paddingLeft:depth*16+8,color:file?icon.color:'var(--ft-folder)'}}
   aria-current={file&&file===selected?'true':undefined} onClick={e=>file?open(file,e.currentTarget):toggle(!expanded)}>
   {depth>0&&<span className="ft-line" style={{left:depth*16}}/>}
   <span className="ft-mark" aria-hidden="true">{file?icon.icon:<svg
              width="6"
              height="8"
              viewBox="0 0 6 8"
              fill="none"
                          >
              <path
                d="M1 1L5 4L1 7"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>}</span>
   <span className="ft-icon" aria-hidden="true">{file?<svg width="14" height="16" viewBox="0 0 14 16" fill="currentColor" opacity="0.8">
              <path d="M1.5 0C0.671573 0 0 0.671573 0 1.5V14.5C0 15.3284 0.671573 16 1.5 16H12.5C13.3284 16 14 15.3284 14 14.5V4.5L9.5 0H1.5Z" />
              <path d="M9 0V4.5H14" fill="currentColor" fillOpacity="0.5" />
            </svg>:<svg width="16" height="14" viewBox="0 0 16 14" fill="currentColor">
              <path d="M1.5 1C0.671573 1 0 1.67157 0 2.5V11.5C0 12.3284 0.671573 13 1.5 13H14.5C15.3284 13 16 12.3284 16 11.5V4.5C16 3.67157 15.3284 3 14.5 3H8L6.5 1H1.5Z" />
            </svg>}</span>
   <span className="ft-name">{name}</span>
  </button>
  {!file&&node.children.size>0&&<div className="ft-children" inert={!expanded}>
   <Branch node={node} depth={depth+1} open={open} selected={selected}/>
  </div>}
 </li>
}

const images:Record<string,string>={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp'}
function Preview({file,back,actions}:{file:FileEntry,back:()=>void,actions?:React.ReactNode}){
 const [result,set]=useState<{book?:Excel.Workbook,text?:string,image?:string,message?:string}>({})
 const [raw,showRaw]=useState(false)
 const md=/\.(md|markdown)$/i.test(file.filename)
 useEffect(()=>{
  let active=true,url=''
  const ext=file.filename.split('.').pop()!.toLowerCase()
  const mime=Object.hasOwn(images,ext)?images[ext]:undefined
  async function read(){
   if(ext==='xlsx'||ext==='xltx')return readWorkbook(file)
   if(file.uncompressedSize>(mime?5*1024:256)*1024)return {message:'文件较大，请下载压缩包后查看。'}
   if(mime){
    const blob=await file.getData(new BlobWriter(mime),{checkSignature:true})
    if(active)url=URL.createObjectURL(blob)
    return {image:url}
   }
   if(!/\.(md|markdown|txt|jsonl?|toml|[cm]?[tj]sx?|py|css|html?|sh|ya?ml|xml|svg|csv|ini|sql|go|rs|java|rb|ps1|bat|vue|log|cfg|conf|tsv|properties|gitignore)$|(^|\/)(Dockerfile|LICENSE|README|Makefile)$/i.test(file.filename))return {message:'此文件类型暂不支持预览，请下载压缩包后查看。'}
   return {text:await file.getData(new TextWriter(),{checkSignature:true})}
  }
  read().then(value=>{if(active)set(value)}).catch(()=>{if(active)set({message:'无法读取文件，请下载压缩包后检查。'})})
  return ()=>{active=false;if(url)URL.revokeObjectURL(url)}
 },[file])
 const path=file.filename.split(/[\\/]/).filter(Boolean)
 const name=path.pop()
 return <>
  <div className="ft-bar">
   <button autoFocus type="button" className="ft-back" onClick={back} title="返回文件树" aria-label="返回文件树"><ArrowLeft size={17}/></button>
   <div className="ft-identity" title={file.filename}>
    <b className="ft-name">{name}</b>
    <div className="ft-meta"><span className="ft-name">{path.join(' / ')||'根目录'}</span><span className="ft-size">{size(file.uncompressedSize)}</span></div>
   </div>
   {md&&!!result.text&&<button type="button" className="ft-raw" onClick={()=>showRaw(!raw)}>{raw?'预览':'原文'}</button>}
   {actions}
  </div>
  <div className="ft-preview" tabIndex={0}>
   {result.book?<SheetView book={result.book}/>:result.image?<img src={result.image} alt={file.filename} onError={()=>set({message:'图片读取失败'})}/>:
    result.text===undefined?<div role="status">{result.message||'正在读取文件…'}</div>:
    !result.text?<div role="status">空文件</div>:md&&!raw?<DocumentView text={result.text}/>:<pre>{result.text}</pre>}
  </div>
 </>
}

export function FileTree({hash,actions}:{hash:string,actions?:React.ReactNode}){
 const [root,setRoot]=useState<Node>()
 const [count,setCount]=useState(0)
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
   if(active){setRoot(tree(entries));setCount(entries.filter(e=>!e.directory).length)}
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
  <div className="ft-explorer" hidden={preview}>
   <div className="ft-bar ft-header">
    <span className="ft-folderMark"><FolderTree size={18}/></span>
    <b>文件目录</b>
    {root&&<span className="ft-count">{count} 个文件</span>}
    {!preview&&actions}
   </div>
   <div className="ft-list" ref={list}>
    {error?<div role="status">读取压缩包失败，请检查文件是否可用。<button type="button" onClick={()=>{fail(false);retry(attempt+1)}}>重试</button></div>:
     !root?<div role="status">正在读取目录…</div>:!root.children.size?<div role="status">目录为空</div>:
     <Branch node={root} open={open} selected={selected}/>}
   </div>
  </div>
  {preview&&selected&&<Preview actions={actions} file={selected} back={()=>show(false)}/>}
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

async function readWorkbook(file:FileEntry){
 const large={message:'工作簿较大，请下载压缩包后查看。'}
 if(file.uncompressedSize>5*1024*1024)return large
 const blob=await file.getData(new BlobWriter(),{checkSignature:true})
 const archive=new ZipReader(new BlobReader(blob),{useWebWorkers:false})
 try{
  const entries=await archive.getEntries()
  if(entries.length>1000||entries.reduce((n,e)=>n+e.uncompressedSize,0)>20*1024*1024)return large
 }finally{await archive.close()}
 const book=new Excel.Workbook()
 await book.xlsx.load(await blob.arrayBuffer())
 return {book}
}

function cellText(cell:Excel.Cell){
 if(cell.type===Excel.ValueType.Merge)return ''
 const value=cell.value
 if(value instanceof Date)return value.toISOString().replace('T',' ').replace(/( 00:00:00)?\.000Z$/,'')
 if(cell.type===Excel.ValueType.Formula)return String(cell.result??('='+cell.formula))
 return cell.text
}

function SheetView({book}:{book:Excel.Workbook}){
 const sheets=book.worksheets.filter(s=>s.state==='visible')
 const [index,choose]=useState(0)
 const sheet=sheets[index]
 if(!sheet)return <div role="status">没有可见的工作表</div>
 const rows=Math.min(sheet.rowCount,200),cols=Math.min(sheet.columnCount,50)
 const columns=Array.from({length:cols},(_,i)=>sheet.getColumn(i+1))
 return <div className="ft-book">
  <div className="ft-sheets">{sheets.map((s,i)=><button type="button" key={s.id} aria-pressed={i===index} onClick={()=>choose(i)}>{s.name}</button>)}</div>
  {sheet.rowCount>rows||sheet.columnCount>cols?<div>仅显示前 {rows} 行、{cols} 列</div>:null}
  {!rows||!cols?<div role="status">此工作表为空</div>:<div key={index} className="ft-grid">
   <table aria-label={sheet.name}><thead><tr><th/>{columns.map(c=><th key={c.number}>{c.letter}</th>)}</tr></thead>
    <tbody>{Array.from({length:rows},(_,i)=>{
     const row=sheet.getRow(i+1)
     return <tr key={i}><th>{i+1}</th>{columns.map(c=><td key={c.number}>{cellText(row.getCell(c.number))}</td>)}</tr>
    })}</tbody>
   </table>
  </div>}
 </div>
}
