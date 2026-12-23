// Tests Prism MCP with the official client, in a temporary schema. Run from the project directory; it fetches the client from npm:
// docker compose run --rm --no-deps -T -v ./apps/core-app/server/routes:/routes:ro -v ./scripts:/scripts:ro core sh -c "cp -r /routes /app/dist/prismtest && cp /scripts/prism-mcp-smoke.mjs /app/dist/prismtest/ && cd /app/dist/prismtest && npm i --no-save --prefix . @modelcontextprotocol/sdk@1 >/dev/null && node prism-mcp-smoke.mjs"
import {readFile,readdir,writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {createHash,randomUUID} from 'node:crypto'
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
const s='test_'+randomUUID().replaceAll('-',''),dir='/app/dist/prismtest/'
const db=knex({client:'pg',connection:{host:cfg.host,user:cfg.username,password:cfg.password,database:cfg.database}})
const s3=new S3Client({region:'us-east-1',endpoint:'http://minio:9000',forcePathStyle:true,credentials:{accessKeyId:process.env.PRISM_KEY,secretAccessKey:process.env.PRISM_SECRET}})
for(const f of await readdir(dir))if(/^prism.*\.mjs$/.test(f))await writeFile(dir+f.replace(/^prism/,'mcptest'),(await readFile(dir+f,'utf8')).replaceAll('prism.',s+'.').replaceAll("'./prism","'./mcptest"))
process.env.PRISM_SHARE_URL='http://127.0.0.1:18004'
const {default:routes}=await import(dir+'mcptest.mjs')
const app=routes.createRouter({config:{get:()=>({connections:{main:cfg}})},container:{resolve:t=>t===authenticationToken?{required:()=>async(c,next)=>{c.set('auth',{user:{id:'test',name:'test'}});await next()},isScopedSession:()=>false}:t===userAdministrationServiceToken?{}:{permissionSets:{getEffective:()=>[{key:'root'}]}}}})
const front=new Hono();front.route('/',app)
const web=serve({fetch:r=>{const u=new URL(r.url);u.pathname='/prism'+u.pathname;return front.fetch(new Request(u,r))},port:18004})

// A service with a session, which it forgets on demand, answering tool calls as an event stream.
let session=randomUUID(),seen=[]
const upstream=createServer(async(req,res)=>{
 let raw='';for await(const p of req)raw+=p
 if(req.headers.authorization!=='Bearer inner-secret')return res.writeHead(401).end()
 const m=JSON.parse(raw),send=(result,h={})=>{res.writeHead(200,{'content-type':'application/json',...h});res.end(JSON.stringify({jsonrpc:'2.0',id:m.id,result}))}
 if(m.method==='initialize')return send({protocolVersion:'2025-06-18',capabilities:{tools:{}},serverInfo:{name:'x',version:'1'}},{'mcp-session-id':session})
 if(req.headers['mcp-session-id']!==session)return res.writeHead(404).end()
 if(m.id===undefined)return res.writeHead(202).end()
 if(m.method==='tools/list')return send({tools:[{name:'add',description:'两数相加',inputSchema:{type:'object',properties:{a:{type:'number'},b:{type:'number'}}}},{name:'a_very_long_tool_name_that_goes_on_and_on_and_on',inputSchema:{type:'object'}}]})
 seen.push(m.params);res.writeHead(200,{'content-type':'text/event-stream'})
 res.write('event: message\ndata: {"jsonrpc":"2.0","method":"notifications/progress","params":{}}\n\n')
 res.end('event: message\ndata: '+JSON.stringify({jsonrpc:'2.0',id:m.id,result:{content:[{type:'text',text:String(m.params.arguments.a+m.params.arguments.b)}]}})+'\n\n')
}).listen(18005)

const hashes=[]
let revision=0
async function admin(path,body,status=200){
 const res=await app.request('/prism/admin/'+path,{method:body?'POST':'GET',headers:{'x-prism':'1',...Buffer.isBuffer(body)?{'content-length':String(body.length)}:{'content-type':'application/json'}},body:Buffer.isBuffer(body)?body:body&&JSON.stringify(body)})
 const data=await res.json();assert.equal(res.status,status,path+' '+JSON.stringify(data).slice(0,200));return data
}
const change=async(op,b)=>{const r=await admin('change',{revision,op,...b});revision=r.revision;return r}
// Archiving to Gitea is tested elsewhere, so products are written directly.
async function product(id,type,identifier,name,files,main){
 const zip=new JSZip();for(const [p,c] of Object.entries(files))zip.file(p,c)
 const bytes=await zip.generateAsync({type:'nodebuffer'}),{hash}=await admin('upload',bytes);hashes.push(hash)
 await db(s+'.products').insert({id,data:{id,type,identifier,name,description:name+'的说明',version:'1.0.0',status:'已发布',pack:{hash,path:main,file:'x.zip',size:bytes.length}},dev:{tests:{'1.0.0':{result:'通过',source:hash}},grants:[],audit:[],active:'1.0.0'}})
}
const connect=async key=>{const c=new Client({name:'t',version:'1'});await c.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:18004/mcp'),{requestInit:{headers:{Authorization:'Bearer '+key}}}));return c}
const said=r=>r.content.map(c=>c.text).join('\n')
let failed
try{
 await db.raw((await readFile('/scripts/prism.sql','utf8')).replaceAll('prism',s).replace('SET LOCAL ROLE core;',''))
 await change('customers',{rows:[{id:0,name:'甲',type:4},{id:1,name:'乙',type:4}]})
 const png=Buffer.from([137,80,78,71,0,1,2])
 await product(0,2,'skill.order','订单日报',{'order/SKILL.md':'---\nname: order\ndescription: d\n---\n读取 references/a.md','order/references/a.md':'规则甲','order/scripts/run.py':'print(1)','order/logo.png':png},'order/SKILL.md')
 await product(1,1,'expert.analyst','分析师',{'.codebuddy-plugin/plugin.json':JSON.stringify({name:'analyst',agentName:'analyst',agents:['./agents/analyst.md']}),'agents/analyst.md':'你是分析师'},'.codebuddy-plugin/plugin.json')
 await product(2,3,'mcp.calc','计算',{'server.json':'{"name":"calc","version":"1.0.0"}'},'server.json')
 await product(3,2,'skill.secret','未授权技能',{'SKILL.md':'秘密'},'SKILL.md')
 const a=await change('license',{key:{id:'',c:0,plan:'专业版',end:null,paused:false}}),b=await change('license',{key:{id:'',c:1,plan:'专业版',end:Date.now()+86400000,paused:false}})
 for(const id of [0,1,2])await change('dev',{id,action:'grants',grants:[a.key.id],text:'g'})

 // The service behind an MCP product: checked before it is saved, and its secret never comes back.
 assert.match((await admin('services',{product:2,url:'http://127.0.0.1:18005/mcp',headers:{}},400)).error,/拒绝访问/)
 assert.match((await admin('services',{product:2,url:'http://127.0.0.1:1/mcp',headers:{}},400)).error,/连接不上/)
 await admin('services',{product:0,url:'http://127.0.0.1:18005/mcp',headers:{}},400)
 const saved=await admin('services',{product:2,url:'http://127.0.0.1:18005/mcp',headers:{Authorization:'Bearer inner-secret'}})
 assert.deepEqual(saved.services[0].headers,['Authorization']);assert(!JSON.stringify(saved).includes('inner-secret'));assert.equal(saved.services[0].tools[0].name,'add')
 assert(!JSON.stringify(await db(s+'.upstreams')).includes('inner-secret'))
 await admin('services',{product:2,url:'http://127.0.0.1:18005/mcp',headers:{Authorization:null}})
 assert.match((await admin('services',{product:2,url:'http://other.local/mcp',headers:{Authorization:null}},400)).error,/重新填写/)

 // Without a valid key nothing is said.
 for(const key of ['pk_'+'x'.repeat(43),'']){const r=await fetch('http://127.0.0.1:18004/mcp',{method:'POST',headers:{authorization:'Bearer '+key,'content-type':'application/json'},body:'{}'});assert.equal(r.status,401)}
 const mine=await connect(a.secret),{tools}=await mine.listTools()
 assert.deepEqual(tools.map(t=>t.name).slice(0,3),['prism_list','prism_open','calc_add']);assert(tools.every(t=>t.name.length<=46));assert(tools[1].description.includes('订单日报')&&!tools[1].description.includes('未授权技能'))
 const list=said(await mine.callTool({name:'prism_list'}));assert.match(list,/永久有效/);assert(list.includes('skill.order')&&list.includes('expert.analyst')&&list.includes('calc_')&&!list.includes('secret'))
 const skill=said(await mine.callTool({name:'prism_open',arguments:{product:'skill.order'}}));assert(skill.includes('读取 references/a.md')&&skill.includes('- scripts/run.py')&&!skill.includes('规则甲'))
 assert.equal(said(await mine.callTool({name:'prism_open',arguments:{product:'order',path:'references/a.md'}})),'规则甲')
 assert(said(await mine.callTool({name:'prism_open',arguments:{product:'分析师'}})).includes('你是分析师'))
 for(const args of [{product:'skill.secret'},{product:'order',path:'../../etc/passwd'},{product:'order',path:'nope'},{}])assert.equal((await mine.callTool({name:'prism_open',arguments:args})).isError,true)
 const run=said(await mine.callTool({name:'prism_open',arguments:{product:'order',path:'scripts/run.py'}}));assert(run.includes('print(1)'))
 const image=said(await mine.callTool({name:'prism_open',arguments:{product:'order',path:'logo.png'}})).match(/http\S+/)[0]
 assert.deepEqual(Buffer.from(await (await fetch(image)).arrayBuffer()),png);assert.equal((await fetch(image.replace('/file/','/file/x'))).status,404)
 // Calls pass through, and a session the service has forgotten is opened again.
 assert.equal(said(await mine.callTool({name:'calc_add',arguments:{a:2,b:3}})),'5');session=randomUUID()
 assert.equal(said(await mine.callTool({name:'calc_add',arguments:{a:4,b:3}})),'7');assert.equal(seen.length,2)

 // The other customer has a valid key and no products.
 const other=await connect(b.secret);assert.deepEqual((await other.listTools()).tools.map(t=>t.name),['prism_list','prism_open'])
 assert.equal((await other.callTool({name:'prism_open',arguments:{product:'skill.order'}})).isError,true)
 await assert.rejects(other.callTool({name:'calc_add',arguments:{a:1,b:1}}));assert.equal(seen.length,2)

 // Everything stops at the next call, on the connection that is already open.
 await change('dev',{id:2,action:'grants',grants:[],text:'g'});await assert.rejects(mine.callTool({name:'calc_add',arguments:{a:1,b:1}}))
 await change('dev',{id:2,action:'grants',grants:[a.key.id],text:'g'});assert.equal(said(await mine.callTool({name:'calc_add',arguments:{a:1,b:1}})),'2')
 await change('license',{key:{...a.key,paused:true}})
 const no=await mine.callTool({name:'prism_open',arguments:{product:'skill.order'}});assert(no.isError&&/已暂停/.test(said(no)))
 assert.match(said(await mine.callTool({name:'calc_add',arguments:{a:1,b:1}})),/已暂停/);assert.equal((await fetch(image)).status,403);assert.equal(seen.length,3)
 await change('license',{key:{...a.key,paused:false}});assert(!(await mine.callTool({name:'prism_open',arguments:{product:'skill.order'}})).isError)
 await db(s+'.licenses').where({id:a.key.id}).update({data:{...a.key,end:Date.now()-1000}});assert.match(said(await mine.callTool({name:'prism_list'})),/到期/)

 const calls=await db(s+'.calls').orderBy('id');assert.equal(calls.length,6);assert(calls.every(c=>c.ok&&c.customer===0));assert.equal(new Set(calls.map(c=>c.task)).size,1)
 const zip=await JSZip.loadAsync(await (await fetch('http://127.0.0.1:18004/mcp/skill.zip')).arrayBuffer());assert(zip.file('prism/SKILL.md'))
 assert.equal((await fetch('http://127.0.0.1:18004/mcp',{headers:{authorization:'Bearer '+a.secret}})).status,405)
 console.log('Prism MCP smoke passed')
}catch(e){failed=e;console.error(e)}finally{
 for(const h of hashes)await s3.send(new DeleteObjectCommand({Bucket:'prism-packages',Key:h+'.zip'}))
 await db.raw('DROP SCHEMA IF EXISTS '+s+' CASCADE');await db.destroy();web.close();upstream.close()
}
process.exit(failed?1:0)
