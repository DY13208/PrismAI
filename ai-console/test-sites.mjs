import {access,mkdtemp,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'

async function opensslBin(){
 for(const bin of ['openssl','D:/Git/usr/bin/openssl.exe']){
  try{execFileSync(bin,['version'],{stdio:'ignore'});return bin}catch{}
 }
 throw Error('openssl is required to generate a test certificate')
}

const dir=await mkdtemp(join(tmpdir(),'prism-sites-'))
process.env.PRISM_CERT_DIR=dir
process.env.STUDIO_URL='https://x.example.com'
process.env.CORE_HOST='core.example.com'
process.env.GIT_HOST='git.example.com'
process.env.SHARE_HOST='share.example.com'

const {saveSite,removeSite,saveCert,certStatus}=await import('../apps/core-app/server/routes/prism-certs.mjs')

const key=join(dir,'gen.key'),cert=join(dir,'gen.crt')
execFileSync(await opensslBin(),['req','-x509','-newkey','rsa:2048','-keyout',key,'-out',cert,'-days','2','-nodes','-subj','/CN=open.example.com','-addext','subjectAltName=DNS:open.example.com'],{stdio:'ignore'})
const pemCert=await readFile(cert,'utf8'),pemKey=await readFile(key,'utf8')

await assert.rejects(()=>saveSite({title:'API',host:'open.example.com',upstream:'https://127.0.0.1:18743'}),/不要填 localhost/)
await assert.rejects(()=>saveSite({title:'API',host:'x.example.com',upstream:'https://192.168.0.188:18743'}),/已经用于/)
await assert.rejects(()=>saveSite({title:'API',host:'open.example.com',upstream:'https://192.168.0.188:18743/api'}),/只填写协议/)

let info=await saveSite({title:'Liangce API',host:'Open.Example.com',upstream:'https://192.168.0.188:18743',insecure:true})
assert.equal(info.sites.length,1)
assert.equal(info.sites[0].host,'open.example.com')
assert.equal(info.sites[0].ready,false)
assert.equal((await readFile(join(dir,'sites.list'),'utf8')).trim(),'')

await assert.rejects(()=>saveCert({id:info.sites[0].id,cert:pemCert,key:pemKey.replace('A','B')}),/无法读取|不匹配/)
info=await saveCert({id:info.sites[0].id,cert:pemCert,key:pemKey})
assert.equal(info.sites[0].ready,true)
const listed=(await readFile(join(dir,'sites.list'),'utf8')).trim().split(' ')
assert.equal(listed[0],info.sites[0].id)
assert.equal(listed[1],'open.example.com')
assert.equal(listed[2],'https://192.168.0.188:18743')
assert.equal(listed[3],'1')

const siteId=info.sites[0].id
info=await saveSite({id:siteId,title:'API Token',host:'open.example.com',upstream:'https://192.168.0.188:18743',insecure:false})
assert.equal(info.sites[0].title,'API Token')
assert.equal(info.sites[0].insecure,false)
assert.equal(info.sites[0].ready,true)
assert.equal((await readFile(join(dir,'sites.list'),'utf8')).trim().split(' ')[3],'0')
info=await saveSite({id:siteId,title:'Liangce API',host:'api.example.com',upstream:'http://192.168.0.188:18740'})
assert.equal(info.sites[0].ready,false)
assert.equal((await readFile(join(dir,'sites.list'),'utf8')).trim(),'')
await assert.rejects(()=>access(join(dir,siteId+'.crt')))
await assert.rejects(()=>saveCert({id:siteId,cert:pemCert,key:pemKey}),/证书不包含域名 api.example.com/)

info=await removeSite(siteId)
assert.equal(info.sites.length,0)
assert.equal((await certStatus()).sites.length,0)

await rm(dir,{recursive:true,force:true})
console.log('sites ok')
