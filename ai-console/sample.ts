import {ZipWriter,Uint8ArrayWriter,TextReader} from '@zip.js/zip.js'
import {storePackage} from './Packages'
import {empty,type Entry} from './Catalog'
import {inspect} from './inspect.mjs'
export async function makeExample(id:number):Promise<Entry>{
 const name='prism-demo-'+id
 async function build(version:string){
 const zip=new ZipWriter(new Uint8ArrayWriter(),{useWebWorkers:false})
 await zip.add('SKILL.md',new TextReader(['---','name: '+name,'description: 按渠道整理每周销售额和退款，标注需跟进的异常订单。','metadata:','  version: "'+version+'"','---','# 销售周报','读取用户提供的订单表，按渠道汇总销售与退款。','使用 references/columns.md 核对字段，不输出客户个人信息。'].join('\n')))
 await zip.add('references/columns.md',new TextReader('# 字段说明\n渠道、成交金额、退款金额'+(version==='1.1.0'?'、退款原因':'')))
 const file=new File([new Uint8Array(await zip.close())],name+'-'+version+'.zip',{type:'application/zip'})
 const info=await inspect(file,2)
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),v=>v.toString(16).padStart(2,'0')).join('')
 await storePackage(hash,file)
 return {name:'销售周报 · 示例 '+id,identifier:'skill.'+name,owner:'演示管理员',saved:Date.now(),version,pack:{name,version,hash,files:info.files,size:file.size,path:info.path,file:file.name}}
 }
 const first=await build('1.0.0'),second=await build('1.1.0')
 return {...empty(2,id),...second,description:'按渠道整理销售与退款数据，生成周报。此示例仅在本地生成，包含两个可下载版本。',runtime:'其他',history:[first]}
}
