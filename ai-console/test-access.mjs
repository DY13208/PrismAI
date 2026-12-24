// The address of an MCP product's service, and the setup a customer receives with a new key, against a stand-in API.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs'
const page=fs.readFileSync('preview.html'),secret='pk_'+'k'.repeat(43)
const tool={id:0,type:3,name:'订单查询',identifier:'mcp.orders',version:'1.0.0',status:'已发布',owner:'dev',contact:'',email:'',description:'d',runtime:'Streamable HTTP',deleted:false,saved:Date.now(),history:[],pack:{hash:'a'.repeat(64),file:'a.zip',size:9,files:1,name:'x',path:'server.json',version:'1.0.0'}}
const client={id:0,type:4,name:'星河贸易',identifier:'',version:'',status:'',owner:'',contact:'',email:'',description:'',runtime:'',deleted:false}
let services=[],sent=[],refuse=true
const server=http.createServer(async(q,s)=>{
 const send=(o,c=200)=>{s.writeHead(c,{'Content-Type':'application/json'});s.end(JSON.stringify(o))}
 if(q.url==='/frame'){s.setHeader('Content-Type','text/html');return s.end(page)}
 if(q.url==='/'){s.setHeader('Content-Type','text/html');return s.end('<style>*{margin:0}iframe{border:0;width:100vw;height:100vh}</style><iframe data-prism-user="t" src="/frame"></iframe>')}
 const path=q.url.split('/admin/')[1]||''
 let b='';for await(const c of q)b+=c
 if(path==='state')return send({revision:1,git:'http://192.168.0.9:13002',catalog:{people:[client],tools:[tool]},dev:{0:{tests:{'1.0.0':{result:'通过',source:'a'.repeat(64),date:1,reason:''}},grants:[],audit:[],active:'1.0.0'}},keys:[],logs:[]})
 if(path==='health')return send({PostgreSQL:true,Gitea:true,MinIO:true})
 if(path==='change'){const {key}=JSON.parse(b);return send({revision:2,key:{...key,id:'lic_1kkkk'},secret})}
 if(path==='services'){
  if(q.method==='POST'){
   const r=JSON.parse(b);sent.push(r)
   if(refuse){refuse=false;return send({error:'没有连接成功：服务拒绝访问，请核对请求头中的密钥。未保存。'},400)}
   services=r.url===null?[]:[{product:0,url:r.url,headers:Object.keys(r.headers),tools:[{name:'find_order',text:'按订单号查询'},{name:'list_orders',text:'列出订单'}],checked:Date.now()}]
  }
  return send({address:'http://192.168.0.9:13004/mcp',skill:'http://192.168.0.9:13004/mcp/skill.zip',services})
 }
 if(['logs','repos','shares'].includes(path))return send(path==='shares'?{url:'',links:[],bundles:[],offers:[]}:[])
 send({error:'?'},404)
}).listen(0)
const b=await chromium.launch({channel:'chrome',args:['--no-proxy-server']})
const p=await b.newPage({viewport:{width:1366,height:900}})
const errors=[];p.on('pageerror',e=>errors.push(e.message))
try{
 p.setDefaultTimeout(10000)
 await p.goto('http://127.0.0.1:'+server.address().port+'/')
 const f=p.frameLocator('iframe'),menu=n=>f.locator('aside').getByRole('button',{name:n}).click()
 await menu('MCP');await f.getByRole('button',{name:'订单查询'}).first().click()
 await f.getByRole('button',{name:'客户授权'}).last().click()
 await f.getByLabel('服务地址').fill('http://192.168.1.20:3000/mcp')
 await f.getByRole('button',{name:'添加请求头'}).click();await f.getByLabel('请求头名称').fill('Authorization');await f.getByLabel('请求头的值').fill('Bearer x')
 await f.getByRole('button',{name:'连接并保存'}).click();assert.match(await f.getByRole('alert').innerText(),/拒绝访问/)
 await p.screenshot({path:'access-form.png'})
 await f.getByRole('button',{name:'连接并保存'}).click();await f.getByText('2 个工具').click();await f.getByText('按订单号查询').waitFor()
 assert.deepEqual(sent[1],{product:0,url:'http://192.168.1.20:3000/mcp',headers:{Authorization:'Bearer x'}})
 await p.waitForTimeout(200);await p.screenshot({path:'access-service.png'})
 await f.getByRole('button',{name:'修改'}).click();await f.getByText('已保存，点击更换').waitFor();await f.getByRole('button',{name:'连接并保存'}).click()
 await f.getByText('2 个工具').waitFor();assert.deepEqual(sent[2].headers,{Authorization:null})
 await f.getByRole('button',{name:'关闭在线服务'}).click();await f.getByRole('button',{name:'确认关闭'}).click();await f.getByRole('button',{name:'连接并保存'}).waitFor();assert.equal(sent[3].url,null)
 await f.getByRole('button',{name:'返回列表'}).click()
 await menu('授权管理')
 assert.match(await f.locator('.tableActions').innerText(),/新增授权\s*视图/)
 await f.getByRole('button',{name:'新增授权'}).click()
 const plan=f.getByRole('button',{name:'套餐',exact:true})
 assert.equal(await plan.innerText(),'体验版')
 await plan.click()
 await f.getByRole('button',{name:'专业版',exact:true}).click()
 assert.equal(await plan.innerText(),'专业版')
 const days=f.locator('#licenseDays'),permanent=f.getByLabel('永久有效')
 assert.equal(await days.inputValue(),'30')
 await f.getByRole('radio',{name:'按天授权'}).focus()
 await p.keyboard.press('ArrowRight')
 assert(await permanent.isChecked())
 await p.keyboard.press('ArrowLeft')
 assert(await days.isEnabled())
 await days.fill('');await permanent.check()
 assert(await days.isDisabled() && !await days.isVisible())
 await f.getByLabel('按天授权').check();assert(await days.isEnabled())
 await permanent.check()
 await f.getByRole('button',{name:'生成密钥'}).click()
 await f.locator('td').getByText('永久有效').waitFor()
 await f.getByRole('dialog',{name:'密钥已生成'}).waitFor()
 assert.match(await f.locator('.agent-gate__description').innerText(),/专业版/)
 assert.equal(await f.getByRole('button',{name:'复制授权密钥'}).innerText(),secret)
 assert.equal(await f.getByText('续期 30 天').count(),0)
 assert.equal(await f.getByRole('region',{name:'客户接入'}).count(),0)
 await f.getByText('在线接入配置（MCP，可选）').click()
 const c=f.getByRole('region',{name:'客户接入'});await c.waitFor()
 const code=()=>c.locator('pre').innerText()
 assert.deepEqual(JSON.parse(await code()),{mcpServers:{prism:{type:'http',url:'http://192.168.0.9:13004/mcp',headers:{Authorization:'Bearer '+secret}}}})
 await p.waitForTimeout(250);await p.screenshot({path:'access-key.png'})
 await c.getByRole('button',{name:'Claude Code'}).click();assert((await code()).startsWith('claude mcp add --transport http'))
 await c.getByRole('button',{name:'Codex'}).click();assert((await code()).includes('http_headers'))
 await p.setViewportSize({width:420,height:860});await p.waitForTimeout(200);await p.screenshot({path:'access-key-narrow.png'})
 assert(await f.getByRole('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth))
 await p.setViewportSize({width:1366,height:900});await p.keyboard.press('Escape')
 await f.getByRole('button',{name:'视图'}).click()
 const download=p.waitForEvent('download')
 await f.getByText(/导出筛选结果/).click()
 assert.match(fs.readFileSync(await (await download).path(),'utf8'),/永久有效/)
 await f.getByRole('button',{name:'新增授权'}).click()
 assert.equal(await permanent.isChecked(),false)
 assert.equal(await days.inputValue(),'30')
 await f.getByRole('button',{name:'生成密钥'}).click()
 await f.getByText('续期 30 天').waitFor()
 await f.getByText('设为永久').click()
 await f.getByText('确认设为永久').click()
 await f.getByText('续期 30 天').waitFor({state:'detached'})
 await f.locator('td').getByText('永久有效').waitFor()
 await p.keyboard.press('Escape')
 await menu('系统设置').catch(()=>{});await p.waitForTimeout(400);await p.screenshot({path:'access-settings.png'})
 assert.deepEqual(errors,[]);console.log('access passed')
}catch(e){await p.screenshot({path:'access-fail.png'});console.log(errors);throw e}
finally{await b.close();server.close()}
