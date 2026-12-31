import {review} from './review.mjs'
import {priority,projectMeta,supporting,titled,zh} from './project-meta.mjs'
import {ZipReader,BlobReader} from '@zip.js/zip.js'
import {parse} from 'yaml'

// Use the package's main entry, not scripts or skills bundled inside an expert.
export function packageKind(paths){
 const files=paths.filter(p=>!/(^|\/)(__MACOSX|node_modules|\.git|\.venv|tests?)\//i.test(p))
 const depth=p=>p.split('/').length
 const rank=re=>Math.min(Infinity,...files.filter(p=>re.test(p)).map(depth))
 const expert=Math.min(rank(/(^|\/)(expert|agent)\.(md|json|ya?ml)$/i),rank(/(^|\/)\.(codebuddy|workbuddy|claude)-plugin\/plugin\.json$/i)-1)
 const skill=rank(/(^|\/)SKILL\.md$/i)
 const mcp=rank(/(^|\/)(mcp|server)\.json$/i)
 if(expert<Infinity&&expert<=Math.min(skill,mcp))return 1
 if(skill<Infinity&&skill<=mcp)return 2
 if(mcp<Infinity||files.some(p=>/(^|\/)(package\.json|pyproject\.toml|server\.(py|[cm]?js|ts))$/i.test(p)))return 3
 if(files.some(p=>/(^|\/)(agents|soul|prompt)\.md$/i.test(p)))return 1
 return 0
}

// Repository sync and direct ZIP uploads intentionally use the same file-type policy.
// Keep the fourth argument compatible with older callers.
export async function inspect(file,type=2,onKind,_options={}){
 let sensitive=false,executable=false,archive=false
 if(!file.size||file.size>20*1024*1024)throw Error('请使用 20 MB 以内的非空 ZIP。')
 const reader=new ZipReader(new BlobReader(file),{useWebWorkers:false,checkSignature:true,checkOverlappingEntry:true})
 let total=0,md='',path='',py=false,js=false,files=0
 const paths=new Set(),seen=[],docs=[]
 let read=0,multiple=false,mcpSource=false
 try{
  for await(const item of reader.getEntriesGenerator()){
   const f=item.filename
   if(paths.size>=500)throw Error('文件和目录总数不能超过 500。')
   if(item.encrypted||item.symlink||/^[\\/]|[\\:\x00-\x1f]|(^|\/)\.{1,2}(\/|$)|[. ](\/|$)|\/\//.test(f))throw Error('不支持加密、符号链接或异常路径：'+f)
   const canonical=f.normalize('NFC').toLowerCase()
   if(paths.has(canonical))throw Error('文件路径重复：'+f)
   paths.add(canonical)
   if(item.directory)continue
   if(/(^|\/)\.git\//i.test(f))throw Error('请移除 .git 目录：'+f)
   archive ||= /\.(zip|rar|7z|tar|gz|tgz|bz2|xz)$/i.test(f)
   sensitive ||= /(^|\/)(\.env($|\.)|id_rsa$)|\.(pem|pfx|key)$/i.test(f)
   executable ||= /\.(exe|dll|msi|scr|bat|cmd)$/i.test(f)
   total+=item.uncompressedSize
   if(total>64*1024*1024)throw Error('解压总量超过 64 MB。')
   const score=priority(type,f)
   const manifest=type!==2?score<Infinity&&(!path||score<priority(type,path))&&item.uncompressedSize<=512*1024:/(^|\/)SKILL\.md$/.test(f)
   if(type===2&&manifest&&path)multiple=true
   if(manifest&&item.uncompressedSize>512*1024)throw Error('SKILL.md 超过 512 KB。')
   const extra=!manifest&&supporting(type,f)&&item.uncompressedSize<=256*1024&&(read+=item.uncompressedSize)<=2*1024*1024
   const probe=!!onKind&&/\.(py|[cm]?js|ts)$/i.test(f)&&item.uncompressedSize<=128*1024&&!mcpSource
   let n=0,content=''
   const decoder=new TextDecoder('utf-8',{fatal:manifest})
   await item.getData(new WritableStream({write(chunk){
    n+=chunk.length
    if(n>item.uncompressedSize)throw Error('解压大小异常。')
    if(manifest||extra||probe)content+=decoder.decode(chunk,{stream:true})
   }}))
   if(n!==item.uncompressedSize)throw Error('文件大小不匹配。')
   if(manifest||extra||probe)content+=decoder.decode()
   if(probe&&/FastMCP|@modelcontextprotocol\/|from mcp\.server/.test(content))mcpSource=true
   if(manifest){md=content;path=f}
   if(extra||(manifest&&supporting(type,f)))docs.push({path:f,text:content})
   seen.push(f)
   files++
   py ||= /\.py$/i.test(f)
   js ||= /\.(mjs|cjs|js|ts)$/i.test(f)
  }
 }finally{await reader.close()}
 onKind?.(packageKind(seen)||(mcpSource?3:0))
 if(multiple)throw Error('检测到多个 SKILL.md，请每次只导入一个技能。')
 const finish=info=>{
  const notes=[...info.notes||[]]
  if(sensitive)notes.push('可能含敏感配置或密钥，将随包保存并交付，请核对接收人')
  if(executable)notes.push('含可执行文件，请确认来源可信')
  if(archive)notes.push('含内嵌压缩包，将保留原文件，不自动解压')
  return {...info,notes,review:review(info,seen,[md,...docs.filter(d=>d.path!==path&&/\.md$/i.test(d.path)).map(d=>d.text)].join('\n'))}
 }
 if(type!==2)return finish(projectMeta(file,files,path,md,type,docs,seen))
 if(!path)throw Error('未找到 SKILL.md，请放在根目录或一个技能文件夹中。')
 const match=/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*\r?\n([\s\S]*)$/.exec(md)
 if(!match||!match[2].trim())throw Error('SKILL.md 需要以 --- 包围的 YAML 信息和非空正文。')
 let meta
 try{meta=parse(match[1],{maxAliasCount:0})}catch{throw Error('SKILL.md 的 YAML 格式有误，请检查缩进和重复字段。')}
 const {name,description,displayName}=meta||{}
 if(typeof name!=='string'||name.length>64||!/^[\p{Ll}\p{Lo}\p{N}]+(-[\p{Ll}\p{Lo}\p{N}]+)*$/u.test(name))throw Error('SKILL.md 里的 name 须为 1–64 位中文、小写字母或数字，可用单个连字符分隔，不能有空格或大写字母。')
 if(typeof description!=='string'||!description.trim()||[...description].length>1024)throw Error('description 必须为 1–1024 字的说明。')
 if(path!=='SKILL.md'&&(path!==name+'/SKILL.md'||seen.some(f=>!f.startsWith(name+'/')&&!f.startsWith('__MACOSX/'))))throw Error('请使用根目录或唯一的同名文件夹 '+name+'/ 存放技能。')
 if(displayName!=null&&typeof displayName!=='string'&&(typeof displayName!=='object'||Array.isArray(displayName)))throw Error('displayName 须为 {"zh":"中文名","en":"English name"}。')
 const version=String(meta.metadata?.version??meta.version??'').replace(/^v/i,'')
 const notes=displayName!=null&&!zh(displayName)?['displayName 需要 zh 或 en']:[]
 return finish({name:titled(displayName,name),slug:name,display:!!zh(displayName),description,version,files,path,from:[path],runtime:py&&js?'Python + Node.js':py?'Python':js?'Node.js':'其他',notes})
}
