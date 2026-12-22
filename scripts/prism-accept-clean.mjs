// Removes what ai-console/test-live.mjs or test-live-repo.mjs created: its rows, its Gitea mirror and its MinIO object.
// Stops without deleting anything if the module holds any other customer, product or licence.
// Usage: docker cp to /app/dist/prismtest/ in the Core container, then node it with --apply.
import knex from 'knex'
import {createHash} from 'node:crypto'
import {S3Client,DeleteObjectCommand} from '@aws-sdk/client-s3'
import fs from 'node:fs'
import {parse} from 'yaml'
const apply=process.argv.includes('--apply')
const env=process.env
const cfg=parse(fs.readFileSync('/app/config.yml','utf8')).database.connections.main
const db=knex({client:'pg',connection:{host:cfg.host,user:cfg.username,password:cfg.password,database:cfg.database},pool:{min:0,max:1}})
const ID='skill.acceptance-skill',NAME='验收测试客户'
try{
 const customers=await db('prism.customers'),products=await db('prism.products'),licenses=await db('prism.licenses')
 const audit=await db('prism.audit').orderBy('id')
 console.log({customers:customers.map(r=>r.data.name),products:products.map(r=>r.data.identifier),licenses:licenses.length,calls:Number((await db('prism.calls').count('* as n').first()).n),revision:(await db('prism.revision').first()).value})
 console.log(audit.map(a=>a.id+' '+a.ts.toISOString()+' '+a.event).join('\n'))
 const foreign=customers.some(r=>r.data.name!==NAME)||products.some(r=>r.data.identifier!==ID)||licenses.some(l=>!customers.some(c=>c.id===l.customer))
 if(foreign)throw Error('other data present, nothing deleted')
 if(!apply||!(customers.length||products.length))process.exit(0)
 const since=audit.find(a=>a.event==='customers 1'||a.event.startsWith('新增 · acceptance-skill '))?.ts
 await db.transaction(async tx=>{
  await tx('prism.calls').whereIn('customer',customers.map(c=>c.id)).del()
  await tx('prism.licenses').whereIn('id',licenses.map(l=>l.id)).del()
  await tx('prism.products').whereIn('id',products.map(p=>p.id)).del()
  await tx('prism.customers').whereIn('id',customers.map(c=>c.id)).del()
  if(since)await tx('prism.audit').where('ts','>=',since).del()
 })
 const s3=new S3Client({region:'us-east-1',endpoint:'http://minio:9000',forcePathStyle:true,credentials:{accessKeyId:env.PRISM_KEY,secretAccessKey:env.PRISM_SECRET}})
 for(const p of products)await s3.send(new DeleteObjectCommand({Bucket:'prism-packages',Key:p.data.pack.hash+'.zip'}))
 if(products.length){
  const repo='product-'+createHash('sha256').update(ID).digest('hex').slice(0,20)
  const r=await fetch('http://gitea:3000/api/v1/repos/prism-bot/'+repo,{method:'DELETE',headers:{Authorization:'Basic '+Buffer.from('prism-bot:'+env.PRISM_GIT_PASSWORD).toString('base64')}})
  console.log('gitea',repo,r.status)
 }
 console.log('cleaned')
}finally{await db.destroy()}
