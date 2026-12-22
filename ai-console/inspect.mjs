import {priority,projectMeta,supporting} from './project-meta.mjs'
import {ZipReader,BlobReader} from '@zip.js/zip.js'
import {parse} from 'yaml'

export async function inspect(file,type=2){
 if(!file.size||file.size>20*1024*1024)throw Error('请使用 20 MB 以内的非空 ZIP。')
 const reader=new ZipReader(new BlobReader(file),{useWebWorkers:false,checkSignature:true,checkOverlappingEntry:true})
 let total=0,md='',path='',py=false,js=false,files=0
 const paths=new Set(),seen=[],docs=[]
 let read=0
 try{
  for await(const item of reader.getEntriesGenerator()){
   const f=item.filename
   if(paths.size>=500)throw Error('文件和目录总数不能超过 500。')
   if(item.encrypted||item.symlink||/^[\\/]|[\\:\x00-\x1f]|(^|\/)\.{1,2}(\/|$)|[. ](\/|$)|\/\//.test(f))throw Error('不支持加密、符号链接或异常路径：'+f)
   const canonical=f.normalize('NFC').toLowerCase()
   if(paths.has(canonical))throw Error('文件路径重复：'+f)
   paths.add(canonical)
   if(item.directory)continue
   if(/(^|\/)(\.env($|\.)|id_rsa$|\.git\/)|\.(pem|pfx|key|exe|dll|msi|scr|bat|cmd|zip|rar|7z)$/i.test(f))throw Error('请移除敏感文件、可执行文件或嵌套压缩包：'+f)
   total+=item.uncompressedSize
   if(total>64*1024*1024)throw Error('解压总量超过 64 MB。')
   const score=priority(type,f)
   const manifest=type!==2?score<Infinity&&(!path||score<priority(type,path))&&item.uncompressedSize<=512*1024:/(^|\/)SKILL\.md$/.test(f)
   if(type===2&&manifest&&path)throw Error('检测到多个 SKILL.md，请每次只导入一个技能。')
   if(manifest&&item.uncompressedSize>512*1024)throw Error('SKILL.md 超过 512 KB。')
   const extra=!manifest&&supporting(type,f)&&item.uncompressedSize<=256*1024&&(read+=item.uncompressedSize)<=2*1024*1024
   let n=0,content=''
   const decoder=new TextDecoder('utf-8',{fatal:manifest})
   await item.getData(new WritableStream({write(chunk){
    n+=chunk.length
    if(n>item.uncompressedSize)throw Error('解压大小异常。')
    if(manifest||extra)content+=decoder.decode(chunk,{stream:true})
   }}))
   if(n!==item.uncompressedSize)throw Error('文件大小不匹配。')
   if(manifest||extra)content+=decoder.decode()
   if(manifest){md=content;path=f}
   if(extra||(manifest&&supporting(type,f)))docs.push({path:f,text:content})
   seen.push(f)
   files++
   py ||= /\.py$/i.test(f)
   js ||= /\.(mjs|cjs|js|ts)$/i.test(f)
  }
 }finally{await reader.close()}
 if(type!==2)return projectMeta(file,files,path,md,type,docs,seen)
 if(!path)throw Error('未找到 SKILL.md，请放在根目录或一个技能文件夹中。')
 const match=/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*\r?\n([\s\S]*)$/.exec(md)
 if(!match||!match[2].trim())throw Error('SKILL.md 需要以 --- 包围的 YAML 信息和非空正文。')
 let meta
 try{meta=parse(match[1],{maxAliasCount:0})}catch{throw Error('SKILL.md 的 YAML 格式有误，请检查缩进和重复字段。')}
 const {name,description}=meta||{}
 if(typeof name!=='string'||name.length>64||!/^[\p{Ll}\p{Lo}\p{N}]+(-[\p{Ll}\p{Lo}\p{N}]+)*$/u.test(name))throw Error('SKILL.md 里的 name 须为 1–64 位中文、小写字母或数字，可用单个连字符分隔，不能有空格或大写字母。')
 if(typeof description!=='string'||!description.trim()||[...description].length>1024)throw Error('description 必须为 1–1024 字的说明。')
 if(path!=='SKILL.md'&&(path!==name+'/SKILL.md'||seen.some(f=>!f.startsWith(name+'/')&&!f.startsWith('__MACOSX/'))))throw Error('请使用根目录或唯一的同名文件夹 '+name+'/ 存放技能。')
 const version=String(meta.metadata?.version??meta.version??'').replace(/^v/i,'')
 return {name,description,version,files,path,from:[path],runtime:py&&js?'Python + Node.js':py?'Python':js?'Node.js':'其他'}
}
