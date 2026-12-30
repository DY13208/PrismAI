import {X509Certificate,createPrivateKey,randomBytes} from 'node:crypto'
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
const siteFile=()=>dir+'/sites.json'
const listFile=()=>dir+'/sites.list'
const hostName=value=>String(value||'').trim().toLowerCase()
const reserved=()=>new Set(slots.map(hostOf).filter(Boolean))
function siteHost(value){
 const host=hostName(value)
 check(/^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(host),'请填写域名，例如 open.liangce.ai')
 check(!reserved().has(host),'这个域名已经用于工作台、Core、代码仓库或客户分享')
 return host
}
function siteUpstream(value){
 let url
 try{url=new URL(String(value||'').trim())}catch{check(false,'请填写内部地址，例如 https://192.168.0.188:18743')}
 check(url.protocol==='http:'||url.protocol==='https:','内部地址请使用 http 或 https')
 check(!url.username&&!url.password&&(!url.pathname||url.pathname==='/')&&!url.search&&!url.hash,'内部地址只填写协议、主机和端口')
 check(url.hostname&&url.hostname!=='localhost'&&url.hostname!=='127.0.0.1','内部地址要让网关容器访问得到，不要填 localhost')
 return url.origin
}
async function readSites(){
 try{
  const rows=JSON.parse(await readFile(siteFile(),'utf8'))
  return Array.isArray(rows)?rows.filter(row=>row&&/^site-[a-f0-9]{8}$/.test(row.id)) :[]
 }catch(e){if(e.code==='ENOENT')return [];throw e}
}
async function writeSites(rows){
 await mkdir(dir,{recursive:true})
 const stamp=Date.now()
 await writeFile(siteFile()+'.'+stamp,JSON.stringify(rows,null,2)+'\n',{mode:0o644})
 await rename(siteFile()+'.'+stamp,siteFile())
 await publishSites(rows)
}
export async function publishSites(rows){
 await mkdir(dir,{recursive:true}).catch(()=>{})
 const sites=rows||await readSites()
 const lines=[]
 for(const site of sites){
  if(!existsSync(paths(site.id).cert)||!existsSync(paths(site.id).key))continue
  lines.push([site.id,site.host,site.upstream,site.insecure?1:0].join(' '))
 }
 const stamp=Date.now()
 await writeFile(listFile()+'.'+stamp,lines.join('\n')+(lines.length?'\n':''),{mode:0o644})
 await rename(listFile()+'.'+stamp,listFile())
}
async function readSite(site){
 const file=paths(site.id)
 const base={id:site.id,title:site.title,host:site.host,upstream:site.upstream,insecure:!!site.insecure,custom:true}
 try{
  const cert=await readFile(file.cert,'utf8'),key=await readFile(file.key,'utf8')
  return {...base,ready:true,...inspect(cert,key,site.host)}
 }catch(e){
  if(e.code==='ENOENT')return {...base,ready:false}
  return {...base,ready:false,error:e.message||'证书无法使用'}
 }
}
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
 const sites=await Promise.all((await readSites()).map(readSite))
 await publishSites().catch(()=>{})
 const portal=hosts.find(x=>x.id==='portal')
 const needed=hosts.filter(x=>x.host&&x.id!=='core')
 const studio=(process.env.STUDIO_URL||'').replace(/\/+$/,'')
 return {hosts,sites,https:!!portal?.host&&!!portal.ready&&needed.every(x=>x.ready),address:studio|| (portal?.host?'https://'+portal.host:'')}
}
export async function saveSite(body){
 const sites=await readSites()
 check(sites.length<20||sites.some(x=>x.id===body.id),'最多添加 20 个域名')
 const title=String(body.title||'').trim()
 check(title&&title.length<=40,'请填写名称，不超过 40 个字')
 const host=siteHost(body.host),upstream=siteUpstream(body.upstream)
 check(!sites.some(x=>x.host===host&&x.id!==body.id),'这个域名已经添加过')
 const current=body.id?sites.find(x=>x.id===body.id):null
 check(!body.id||current,'这个域名不存在')
 const site={id:current?.id||('site-'+randomBytes(4).toString('hex')),title,host,upstream,insecure:upstream.startsWith('https://')&&body.insecure!==false}
 const next=current?sites.map(x=>x.id===site.id?site:x):[...sites,site]
 if(current&&current.host!==host){await rm(paths(site.id).cert,{force:true});await rm(paths(site.id).key,{force:true})}
 await writeSites(next)
 return certStatus()
}
export async function removeSite(id){
 const sites=await readSites()
 check(sites.some(x=>x.id===id),'这个域名不存在')
 await writeSites(sites.filter(x=>x.id!==id))
 await rm(paths(id).cert,{force:true})
 await rm(paths(id).key,{force:true})
 await publishSites()
 return certStatus()
}
export async function saveCert(body){
 const slot=slots.find(x=>x.id===body.id)
 const site=slot?null:(await readSites()).find(x=>x.id===body.id)
 check(slot||site,'未知的证书位置')
 const host=slot?hostOf(slot):site.host
 check(host,'还没有配置这个域名，请先在 .env 中填写对应地址')
 const cert=pem(body.cert,'证书'),key=pem(body.key,'私钥')
 inspect(cert,key,host)
 await mkdir(dir,{recursive:true})
 const file=paths(body.id),stamp=Date.now()
 await writeFile(file.cert+'.'+stamp,cert,{mode:0o644})
 await writeFile(file.key+'.'+stamp,key,{mode:0o600})
 await rename(file.cert+'.'+stamp,file.cert)
 await rename(file.key+'.'+stamp,file.key)
 await publishSites()
 return certStatus()
}
export async function removeCert(id){
 const known=slots.some(x=>x.id===id)||(await readSites()).some(x=>x.id===id)
 check(known,'未知的证书位置')
 const file=paths(id)
 await rm(file.cert,{force:true})
 await rm(file.key,{force:true})
 await publishSites()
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
