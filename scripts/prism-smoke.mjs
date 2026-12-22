import {readFile} from 'node:fs/promises'
import {parse} from 'yaml'
import JSZip from 'jszip'
import knex from 'knex'
import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'
import {S3Client,DeleteObjectCommand} from '@aws-sdk/client-s3'
import {authenticationToken} from '@nocobase/app-plugin-authentication'
const cfg=parse(await readFile('/app/config.yml','utf8')).database.connections.main
const s='test_'+randomUUID().replaceAll('-','')
const db=knex({client:'pg',connection:{host:cfg.host,user:cfg.username,password:cfg.password,database:cfg.database}})
const client=new S3Client({region:'us-east-1',endpoint:'http://minio:9000',forcePathStyle:true,credentials:{accessKeyId:process.env.PRISM_KEY,secretAccessKey:process.env.PRISM_SECRET}})
const source=await readFile('/app/dist/prismtest/prism.mjs','utf8')
const {writeFile}=await import('node:fs/promises')
await writeFile('/app/dist/prismtest/demo.mjs',source.replaceAll('prism.',s+'.').replace('./prism-storage.mjs','/app/dist/prismtest/prism-storage.mjs'))
const {default:r}=await import('/app/dist/prismtest/demo.mjs')
const app=r.createRouter({config:{get:()=>({connections:{main:cfg}})},container:{resolve:t=>t===authenticationToken?{required:()=>async(c,next)=>{c.set('auth',{user:{id:'test',name:'test'}});await next()},isScopedSession:()=>false}:{permissionSets:{getEffective:()=>[{key:'root'}]}}}})
const hash=x=>createHash('sha256').update(x).digest('hex')
const files=new Set(),repos=new Set()
let revision=0
async function call(url,body,secret,status=200){
 const res=await app.request('/prism/'+(secret?'':'admin/')+url,{method:body?'POST':'GET',headers:{...(Buffer.isBuffer(body)?{'Content-Length':String(body.length)}:{}),'X-Prism':'1',authorization:'Bearer '+secret,'Content-Type':'application/json'},body:Buffer.isBuffer(body)?body:body?JSON.stringify(body):undefined})
 console.log(url,res.status)
 if(res.status!==status)throw Error((await res.text()).slice(0,140))
 if(url==='package')return Buffer.from(await res.arrayBuffer())
 return res.json()
}
async function change(op,b){
 const result=await call('change',{revision,op,...b})
 revision=result.revision
 return result
}
try{
 await db.raw((await readFile('/tmp/prism.sql','utf8')).replaceAll('prism',s).replace('SET LOCAL ROLE core;',''))
 await call('state')
 await change('customers',{rows:[{id:0,name:s,type:4}]})
 for(const type of [1,2,3]){
 const zip=new JSZip()
 zip.file(['','AGENT.md','SKILL.md','server.js'][type],type===2?'---\nname: test\ndescription: '+s+'\n---\nHello':'# '+s)
 const bytes=await zip.generateAsync({type:'nodebuffer'})
 const h=hash(bytes);files.add(h)
 const res=await call('upload',bytes)
 assert.equal(res.hash,h)
 const id=type-1,identifier=s+type
 repos.add('product-'+hash(identifier).slice(0,20))
 const {product}=await change('product',{id,row:{type,id,identifier,name:s,version:'1.0.0',pack:{hash:h,file:'test.zip'},status:'草稿'}})
 assert(product.mirror.commit)
 await change('dev',{id,action:'scan',version:'1.0.0',text:'scan'})
 // Reading a repository fills the form: the skill's folder is found on its own, several are offered as choices.
 const repo={url:product.mirror.url,ref:'',commit:'',path:type===2?'':product.mirror.path}
 const got=await call('detect',{type,repo})
 assert.equal(got.commit,product.mirror.commit);assert.equal(got.ref,'main');assert.equal(got.path,product.mirror.path)
 assert.equal(got.info.name,type===2?'test':type===1?s:'product-'+hash(identifier).slice(0,20))
 if(type===2){
 assert.equal(got.info.description,s)
 const res=await fetch('http://gitea:3000/api/v1/repos/prism-bot/product-'+hash(identifier).slice(0,20)+'/contents/skills/other/SKILL.md',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Basic '+Buffer.from('prism-bot:'+process.env.PRISM_GIT_PASSWORD).toString('base64')},body:JSON.stringify({branch:'main',message:'second skill',content:Buffer.from('---\nname: other\ndescription: second\n---\nHello').toString('base64')})})
 assert.equal(res.status,201)
 assert.deepEqual((await call('detect',{type,repo})).choices,['skills/other',product.mirror.path])
 assert.equal((await call('detect',{type,repo:{...repo,path:'skills/other'}})).info.name,'other')
 await call('detect',{type,repo:{...repo,path:'missing'}},'',400)
 await call('detect',{type,repo:{...repo,url:'https://example.com/a/b'}},'',400)
 }
 await change('dev',{id,action:'release',version:'1.0.0',text:'release'})
 const {key,secret}=await change('license',{key:{c:0,plan:'体验版',paused:false,end:Date.now()+60000}})
 const req={product:identifier,ms:123,ok:true}
 await call('verify',req,secret,403)
 await change('dev',{id,action:'grants',grants:[key.id],text:'add'})
 await call('verify',req,secret)
 await call('report',req,secret)
 assert.deepEqual(await call('package',req,secret),bytes)
 await change('license',{key:{...key,paused:true}})
 await call('verify',req,secret,403)
 await change('license',{key:{...key,end:Date.now()-1}})
 await call('verify',req,secret,403)
 await change('license',{key})
 await call('verify',req,secret)
 if(type===3){
 const linked=await change('product',{id:3,row:{type,id:3,identifier:s+'link',name:s,version:'1.0.0',repo:{...product.mirror,commit:'',ref:'main'},status:'草稿'}})
 files.add(linked.product.pack.hash)
 assert.equal(linked.product.repo.commit,product.mirror.commit)
 }
 }
 assert.equal((await call('logs')).length,3)
 console.log('Prism smoke passed')
}finally{
 for(const name of repos){
 const resp=await fetch('http://gitea:3000/api/v1/repos/prism-bot/'+name,{method:'DELETE',headers:{Authorization:'Basic '+Buffer.from('prism-bot:'+process.env.PRISM_GIT_PASSWORD).toString('base64')}})
 if(![204,404].includes(resp.status))console.log('cleanup',resp.status,name)
 }
 for(const h of files)await client.send(new DeleteObjectCommand({Bucket:'prism-packages',Key:h+'.zip'}))
 await db.raw('DROP SCHEMA IF EXISTS '+s+' CASCADE')
 await db.destroy()
}
process.exit(0)
