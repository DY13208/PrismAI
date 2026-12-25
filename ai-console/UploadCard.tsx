import React,{useRef,useState} from 'react'
import {CloudUpload,Trash2,CircleCheck,CircleAlert,LoaderCircle} from 'lucide-react'
import './upload.css'
type Props={product?:number,zip?:boolean,busy:boolean,error:string,load:(f:File)=>void,clear:()=>void,replace?:boolean}
export function UploadCard({product=2,zip=false,busy,error,load,clear,replace}:Props){
 const ref=useRef<HTMLInputElement>(null)
 const [drag,hover]=useState(false),[file,set]=useState<File>()
 const ext=zip?'ZIP':'XLSX'
 function choose(f?:File){if(!f||busy)return;set(f);load(f)}
 const Icon=busy?LoaderCircle:error?CircleAlert:CircleCheck
 return <div className="uploadCard">
 <input ref={ref} hidden type="file" accept={'.'+ext.toLowerCase()} aria-label={zip?['','专家 ZIP','技能 ZIP','MCP ZIP','','系统 ZIP'][product]:'选择客户表格'} onChange={e=>{choose(e.target.files?.[0]);e.target.value=''}}/>
 <button className={'fileDrop '+(drag?'drag ':'')+(file?'hasFile':'')} disabled={busy} type="button" onClick={()=>ref.current?.click()} onDragOver={e=>{e.preventDefault();hover(true)}} onDragLeave={()=>hover(false)} onDrop={e=>{e.preventDefault();hover(false);choose(e.dataTransfer.files[0])}}>
 <CloudUpload size={file?22:36} strokeWidth={1.65}/>
 <strong>{drag?'松开以选择文件':file?'拖入新文件替换':replace?'更换 ZIP 或拖放到这里':'选择文件或拖放到这里'}</strong>
 <small>{ext} 格式 · 最大 {zip?'20 MB':'4 MB'}{zip?['',' · 提示词或专家配置',' · 包含 SKILL.md',' · 项目配置或源码','',' · 系统项目或安装包'][product]:' · 最多 1,000 家企业'}</small>
 <span>{file?'重新选择':'浏览文件'}</span>
 </button>
 {file&&<div className="fileInfo"><b>{ext}</b><div><strong title={file.name}>{file.name}</strong><small>{(file.size/1024).toFixed(1)} KB · <em className={error?'err':''}>{busy?'检查中':error?'检查失败':'已读取'}</em></small></div>
 <Icon color={error?'#cf3636':'#0ba26c'} size={17}/><button aria-label="移除所选文件" type="button" disabled={busy} onClick={()=>{set(undefined);clear()}}><Trash2 size={16}/></button></div>}
 {error&&<p role="alert" className="dangerText">{error}</p>}
 </div>
}
