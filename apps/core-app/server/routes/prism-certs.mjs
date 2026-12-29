import {X509Certificate,createPrivateKey} from 'node:crypto'
import {existsSync} from 'node:fs'
import {mkdir,readFile,rename,rm,writeFile} from 'node:fs/promises'
function check(ok,msg,status=400){if(!ok)throw Object.assign(Error(msg),{status,public:true})}

const dir=process.env.PRISM_CERT_DIR||'/certs'
const slots=[
 {id:'portal',title:'工作台',env:'STUDIO_URL',fallback:()=>process.env.PUBLIC_HOST||''},
 {id:'core',title:'Core',env:'CORE_HOST'},
 {id:'git',title:'代码仓库',env:'GIT_HOST'},
 {id:'share',title:'客户分享',env:'SHARE_HOST'},
]
const hostOf=slot=>{
 if(slot.env==='STUDIO_URL'){
  try{return new URL(process.env.STUDIO_URL||'').hostname||slot.fallback()}
  catch{return slot.fallback()}
 }
 const host=String(process.env[slot.env]||'').trim()
 return host&&!host.endsWith('.invalid')?host:''
}
const paths=id=>({cert:dir+'/'+id+'.crt',key:dir+'/'+id+'.key'})
const pem=(text,label)=>{
 const value=String(text||'').trim()
 check(value.length>0&&value.length<=65536,label+'为空或超过 64 KB')
 return value+'\n'
}
function inspect(certPem,keyPem,host){
 let cert
 try{cert=new X509Certificate(certPem)}
 catch{check(false,'证书文件无法读取，请上传 PEM 格式的证书')}
 try{createPrivateKey(keyPem)}
 catch{check(false,'私钥文件无法读取，请上传未加密的 PEM 私钥')}
 check(cert.checkPrivateKey(createPrivateKey(keyPem)),'证书和私钥不匹配')
 check(Date.parse(cert.validTo)>Date.now(),'证书已过期')
 check(Date.parse(cert.validFrom)<=Date.now()+86400000,'证书尚未生效')
 if(host){
  const ip=/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)||host.includes(':')
  check(ip?cert.checkIP(host):cert.checkHost(host),'证书不包含'+(ip?'地址 ':'域名 ')+host)
 }
 const names=String(cert.subjectAltName||'').split(/,\s*/).flatMap(x=>x.startsWith('DNS:')?[x.slice(4)]:x.startsWith('IP Address:')?[x.slice(11)]:[])
 return {subject:cert.subject,expires:new Date(cert.validTo).toLocaleString('zh-CN',{hour12:false,timeZone:'Asia/Shanghai'}),names,host}
}
async function readSlot(slot){
 const host=hostOf(slot),file=paths(slot.id)
 try{
  const cert=await readFile(file.cert,'utf8'),key=await readFile(file.key,'utf8')
  return {id:slot.id,title:slot.title,host,ready:true,...inspect(cert,key,host)}
 }catch(e){
  if(e.code==='ENOENT')return {id:slot.id,title:slot.title,host,ready:false}
  return {id:slot.id,title:slot.title,host,ready:false,error:e.message||'证书无法使用'}
 }
}
export async function certStatus(){
 await mkdir(dir,{recursive:true}).catch(()=>{})
 const hosts=await Promise.all(slots.map(readSlot))
 const ready=id=>hosts.find(x=>x.id===id)?.ready
 const portal=hosts.find(x=>x.id==='portal')
 const needed=hosts.filter(x=>x.host&&x.id!=='core')
 const studio=(process.env.STUDIO_URL||'').replace(/\/+$/,'')
 return {hosts,https:!!portal?.host&&!!portal.ready&&needed.every(x=>x.ready),address:studio|| (portal?.host?'https://'+portal.host:'')}
}
export async function saveCert(body){
 const slot=slots.find(x=>x.id===body.id)
 check(slot,'未知的证书位置')
 const host=hostOf(slot)
 check(host,'还没有配置这个域名，请先在 .env 中填写对应地址')
 const cert=pem(body.cert,'证书'),key=pem(body.key,'私钥')
 inspect(cert,key,host)
 await mkdir(dir,{recursive:true})
 const file=paths(slot.id),stamp=Date.now()
 await writeFile(file.cert+'.'+stamp,cert,{mode:0o644})
 await writeFile(file.key+'.'+stamp,key,{mode:0o600})
 await rename(file.cert+'.'+stamp,file.cert)
 await rename(file.key+'.'+stamp,file.key)
 return certStatus()
}
export async function removeCert(id){
 check(slots.some(x=>x.id===id),'未知的证书位置')
 const file=paths(id)
 await rm(file.cert,{force:true})
 await rm(file.key,{force:true})
 return certStatus()
}
export function certReady(id){
 try{return existsSync(dir+'/'+id+'.crt')&&existsSync(dir+'/'+id+'.key')}
 catch{return false}
}
export function httpsOrigin(id,host,fallback){
 const name=String(host||'').trim()
 if(!(name&&!name.endsWith('.invalid')&&certReady(id)))return fallback
 try{
  const configured=new URL(fallback)
  if(configured.protocol==='https:'&&configured.hostname===name)return configured.origin
 }catch{}
 return 'https://'+name
}
