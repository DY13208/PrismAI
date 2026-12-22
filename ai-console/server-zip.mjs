import {ZipReader,ZipWriter,BlobReader,Uint8ArrayWriter} from '@zip.js/zip.js'
export {inspect} from './inspect.mjs'
export async function unpack(bytes,sub){
 const reader=new ZipReader(new BlobReader(new Blob([bytes])),{useWebWorkers:false,checkSignature:true})
 const files=[]
 let total=0
 try{
 for await(const e of reader.getEntriesGenerator()){
  if(e.directory)continue
  const p=sub===undefined?e.filename:e.filename.split('/').slice(1).join('/')
  if(sub&&!p.startsWith(sub+'/'))continue
  const path=sub?p.slice(sub.length+1):p
  if(!path||e.symlink||e.encrypted||/(^|\/)\.{1,2}(\/|$)|[\\:\x00-\x1f]|^\//.test(path)||files.length>=500||(total+=e.uncompressedSize)>64*1024*1024)throw Error('非法路径、链接或超出解压限制')
  let n=0
  const pieces=[]
  await e.getData(new WritableStream({write(b){if((n+=b.length)>e.uncompressedSize)throw Error('文件大小异常');pieces.push(b)}}))
  files.push({path,content:Buffer.concat(pieces)})
 }
 }finally{await reader.close()}
 if(!files.length)throw Error('没有可用文件，请检查路径')
 if(sub===undefined)return files
 const writer=new ZipWriter(new Uint8ArrayWriter(),{useWebWorkers:false})
 for(const f of files)await writer.add(f.path,new BlobReader(new Blob([f.content])),{lastModDate:new Date('2000-01-01T00:00:00Z')})
 return Buffer.from(await writer.close())
}
