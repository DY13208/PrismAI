// Tests the admin MCP with the official client, in a temporary schema. Run from the project directory:
// docker compose run --rm --no-deps -T -v ./apps/core-app/server/routes:/routes:ro -v ./scripts:/scripts:ro -v ./apps/core-app/client/pages/prism/console.txt:/console.txt:ro core sh -c "cp -r /routes /app/dist/prismtest && cp /scripts/prism-admin-mcp-smoke.mjs /app/dist/prismtest/ && cd /app/dist/prismtest && npm i --no-save --prefix . @modelcontextprotocol/sdk@1 >/dev/null && node prism-admin-mcp-smoke.mjs"
import {readFile,readdir,writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {parse} from 'yaml'
import JSZip from 'jszip'
import knex from 'knex'
import {Hono} from 'hono'
import {serve} from '@hono/node-server'
import {S3Client,DeleteObjectCommand} from '@aws-sdk/client-s3'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import {authenticationToken,userAdministrationServiceToken} from '@nocobase/app-plugin-authentication'

const cfg=parse(await readFile('/app/config.yml','utf8')).database.connections.main
cfg.password=process.env.DB_PASSWORD||cfg.password
const s='test_'+randomUUID().replaceAll('-',''),dir='/app/dist/prismtest/',serveUi=process.argv.includes('--serve')
const db=knex({client:'pg',connection:{host:cfg.host,user:cfg.username,password:cfg.password,database:cfg.database}})
const s3=new S3Client({region:'us-east-1',endpoint:'http://minio:9000',forcePathStyle:true,credentials:{accessKeyId:process.env.PRISM_KEY,secretAccessKey:process.env.PRISM_SECRET}})
for(const f of await readdir(dir))if(/^prism.*\.mjs$/.test(f))await writeFile(dir+f.replace(/^prism/,'admintest'),(await readFile(dir+f,'utf8')).replaceAll('prism.',s+'.').replaceAll("'./prism","'./admintest"))
const {default:routes}=await import(dir+'admintest.mjs')
const person={id:'test',name:'test',kind:'person',username:'test',email:'test@example.com'}
const users={get:async id=>id==='test'?person:null,list:async()=>({items:[person],total:1}),listPeople:async()=>({items:[person]})}
const app=routes.createRouter({config:{get:()=>({connections:{main:cfg}})},container:{resolve:t=>t===authenticationToken?{required:()=>async(c,next)=>{c.set('auth',{user:{id:'test',name:'test'}});await next()},isScopedSession:()=>false}:t===userAdministrationServiceToken?users:{permissionSets:{getEffective:()=>[{key:'root'}]}}}})
const front=new Hono();front.route('/',app)
await db.raw((await readFile('/scripts/prism.sql','utf8')).replaceAll('prism',s).replace('SET LOCAL ROLE core;',''))
if(serveUi){
 const console_=await readFile('/console.txt')
 createServer(async(q,out)=>{
  if(q.url==='/console'){out.setHeader('Content-Type','text/html');return out.end(console_)}
  if(q.url==='/'){out.setHeader('Content-Type','text/html');return out.end('<style>*{margin:0}iframe{border:0;width:100vw;height:100vh}</style><iframe data-prism-user="t" src="/console"></iframe>')}
  const body=[];for await(const b of q)body.push(b)
  const r=await app.request(q.url.replace(/^\/main\/api(?=\/)/,''),{method:q.method,headers:q.headers,body:body.length?Buffer.concat(body):undefined})
  out.writeHead(r.status,Object.fromEntries(r.headers));out.end(Buffer.from(await r.arrayBuffer()))
 }).listen(8098,()=>console.log('serving'))
}else{
const web=serve({fetch:r=>{const u=new URL(r.url);u.pathname='/prism'+u.pathname;return front.fetch(new Request(u,r))},port:18014})
const hashes=[]
async function admin(path,body,status=200){
 const res=await app.request('/prism/admin/'+path,{method:body?'POST':'GET',headers:{'x-prism':'1','content-type':'application/json'},body:body&&JSON.stringify(body)})
 const data=await res.json();assert.equal(res.status,status,path+' '+JSON.stringify(data).slice(0,240));return data
}
const said=r=>r.content.map(c=>c.text).join('\n')
const connect=async key=>{const c=new Client({name:'t',version:'1'});await c.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:18014/admin-mcp'),{requestInit:{headers:{Authorization:'Bearer '+key}}}));return c}
let failed
try{
 const made=await admin('mcp-tokens',{})
 assert.match(made.secret,/^pa_[\w-]{43}$/);assert.equal(made.tokens.length,1)
 assert(!JSON.stringify(await admin('mcp-tokens')).includes(made.secret))
 for(const key of ['','pk_'+'x'.repeat(43),'pa_'+'x'.repeat(43)]){
  const r=await fetch('http://127.0.0.1:18014/admin-mcp',{method:'POST',headers:{authorization:'Bearer '+key,'content-type':'application/json'},body:'{}'})
  assert.equal(r.status,401)
 }
 const client=await connect(made.secret),listed=await client.listTools()
 assert(listed.tools.some(t=>t.name==='admin_overview')&&listed.tools.some(t=>t.name==='admin_license_save'))
 assert.match(said(await client.callTool({name:'admin_overview'})),/"customers": 0/)
 const customer=JSON.parse(said(await client.callTool({name:'admin_customer_save',arguments:{name:'广州云帆电商有限公司'}})))
 assert.equal(typeof customer.revision,'number')
 assert.match(said(await client.callTool({name:'admin_customers'})),/广州云帆电商有限公司/)
 const license=JSON.parse(said(await client.callTool({name:'admin_license_save',arguments:{customer:0,plan:'专业版'}})))
 assert.match(license.secret,/^pk_/)
 const zip=new JSZip();zip.file('order/SKILL.md','---\nname: order\ndescription: 日报\nversion: 1.0.0\n---\n订单日报')
 const bytes=await zip.generateAsync({type:'nodebuffer'}),uploaded=JSON.parse(said(await client.callTool({name:'admin_upload',arguments:{file:'order.zip',zip:bytes.toString('base64')}})))
 hashes.push(uploaded.hash)
 const product=JSON.parse(said(await client.callTool({name:'admin_product_save',arguments:{type:2,name:'订单日报',identifier:'skill.order',version:'1.0.0',hash:uploaded.hash,file:'order.zip'}})))
 assert.equal(product.product.identifier,'skill.order')
 await client.callTool({name:'admin_product_action',arguments:{id:product.product.id,action:'scan',version:'1.0.0'}})
 await client.callTool({name:'admin_product_action',arguments:{id:product.product.id,action:'release',version:'1.0.0',note:'首次发布'}})
 await client.callTool({name:'admin_product_action',arguments:{id:product.product.id,action:'grants',grants:[license.key.id],text:'授权'}})
 const pause=await client.callTool({name:'admin_license_save',arguments:{id:license.key.id,plan:'专业版',paused:true}})
 assert.match(said(pause),/confirm/)
 const ticket=said(pause).trim().split('\n').pop()
 const paused=JSON.parse(said(await client.callTool({name:'admin_license_save',arguments:{id:license.key.id,plan:'专业版',paused:true,confirm:ticket}})))
 assert.equal(paused.key.paused,true)
 const again=await client.callTool({name:'admin_license_save',arguments:{id:license.key.id,plan:'专业版',paused:true,confirm:ticket}})
 assert.match(said(again),/confirm/)
 await admin('mcp-tokens',{op:'revoke',id:made.id})
 await assert.rejects(client.callTool({name:'admin_overview'}))
 console.log('Prism admin MCP smoke passed')
}catch(e){failed=e;console.error(e)}finally{
 for(const h of hashes)await s3.send(new DeleteObjectCommand({Bucket:'prism-packages',Key:h+'.zip'}))
 await db.raw('DROP SCHEMA IF EXISTS '+s+' CASCADE');await db.destroy();web.close()
}
process.exit(failed?1:0)
}
