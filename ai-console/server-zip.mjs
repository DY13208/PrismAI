import {ZipReader,ZipWriter,BlobReader,Uint8ArrayWriter} from '@zip.js/zip.js'
export {inspect} from './inspect.mjs'
export {identify} from './project-meta.mjs'
export * from './discover.mjs'
export {pathsOf,changes} from './version-files.mjs'
const unsafe=path=>/(^|\/)\.{1,2}(\/|$)|[\\:\x00-\x1f]|^\//.test(path)
const refuse=()=>{throw Error('非法路径、链接或超出解压限制')}
async function entries(bytes,{rename,max,size,bad}){
 const reader=new ZipReader(new BlobReader(new Blob([bytes])),{useWebWorkers:false,checkSignature:true})
 const files=[]
 let total=0
 try{
 for await(const e of reader.getEntriesGenerator()){
  if(e.directory)continue
  const path=rename(e.filename)
  if(path===null)continue
  if(!path||files.length>=max||(total+=e.uncompressedSize)>size)refuse()
  if(e.symlink||e.encrypted||unsafe(path)){files.push(bad(path));continue}
  let n=0
  const pieces=[]
  await e.getData(new WritableStream({write(b){if((n+=b.length)>e.uncompressedSize)throw Error('文件大小异常');pieces.push(b)}}))
  files.push({path,content:Buffer.concat(pieces)})
 }
 }finally{await reader.close()}
 return files
}
const inner=f=>f.split('/').slice(1).join('/')
/** Every file of a repository archive. A link only spoils the product that contains it, so it is marked, not refused. */
export const tree=bytes=>entries(bytes,{rename:inner,max:5000,size:256*1024*1024,bad:path=>({path,content:Buffer.alloc(0),bad:true})})
/** The same files always give the same bytes, which is how a sync tells whether a product changed. */
export async function pack(files){
 if(files.length>500||files.some(f=>f.bad)||files.reduce((n,f)=>n+f.content.length,0)>64*1024*1024)refuse()
 const writer=new ZipWriter(new Uint8ArrayWriter(),{useWebWorkers:false})
 for(const f of files)await writer.add(f.path,new BlobReader(new Blob([f.content])),{lastModDate:new Date('2000-01-01T00:00:00Z')})
 return Buffer.from(await writer.close())
}
export async function unpack(bytes,sub){
 const files=await entries(bytes,{max:500,size:64*1024*1024,bad:refuse,rename:f=>{
  if(sub===undefined)return f
  const p=inner(f)
  return !sub?p:p.startsWith(sub+'/')?p.slice(sub.length+1):null
 }})
 if(!files.length)throw Error('没有可用文件，请检查路径')
 return sub===undefined?files:pack(files)
}
