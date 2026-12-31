// The sync panel against a stand-in API: empty state, adding, results by state, removing, and lists that refresh.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs'
const page=fs.readFileSync('preview.html')
const now=Date.now(),url='http://127.0.0.1:13002/team/prism-products'
const tool=(id,type,name,identifier,version)=>({id,type,name,identifier,version,status:'草稿',owner:'dev',contact:'',email:'',description:'d',runtime:'WorkBuddy',deleted:false,saved:now,history:[],pack:{hash:'a'.repeat(64),file:'a.zip',size:9,files:1,name,path:'SKILL.md',version},repo:{url,ref:'main',commit:'b'.repeat(40),path:'skills/'+name}})
let tools=[],repos=[],fail=false,team={u1:'write','gitea:old-dev':'read'}
const staff=[{id:'u0',account:'admin',name:'管理员'},{id:'u1',account:'xiaoming',name:'王小明'},{id:'u2',account:'lihua',name:'李华'},{id:'u3',account:'zhang.wei',name:''}]
const customers=[{id:0,name:'广州云帆电商有限公司',deleted:false}]
const item=(o)=>({notes:[],text:'',...o})
const synced=()=>({id:1,url,ref:'',commit:'9f8e7d6c5b4a',checked:Date.now(),synced:Date.now(),data:{managed:true,error:'',ref:'main',author:'xiaoming',items:[
 item({path:'experts/price',type:1,name:'行情价管家',version:'1.0.0',product:0,state:'added',notes:['找不到头像文件 avatars/expert.png']}),
 item({path:'skills/order-report',type:2,name:'order-report',version:'1.3.0',product:1,state:'updated',text:'原版本 v1.2.0，客户仍使用 v1.2.0'}),
 item({path:'skills/pricing',type:2,name:'pricing',version:'1.0.0',state:'changed',text:'内容有变化，版本号仍是 1.0.0，请升高后再推送'}),
 item({path:'mcp/orders',type:3,name:'orders',version:'2.0.0',state:'same'}),
 item({path:'mcp/broken',type:3,name:'broken',state:'failed',text:'请移除敏感文件、可执行文件或嵌套压缩包：.env'})]}})
const server=http.createServer(async(q,s)=>{
 const send=(o,c=200)=>{s.writeHead(c,{'Content-Type':'application/json'});s.end(JSON.stringify(o))}
 if(q.url==='/frame'){s.setHeader('Content-Type','text/html');return s.end(page)}
 if(q.url==='/'){s.setHeader('Content-Type','text/html');return s.end('<style>*{margin:0}iframe{border:0;width:100vw;height:100vh}</style><iframe data-prism-user="t" src="/frame"></iframe>')}
 const path=q.url.split('/admin/')[1]||''
 let b='';for await(const c of q)b+=c
 if(q.url.endsWith('/prism/portal'))return send({id:'u0',name:'管理员',role:'root'})
 if(path==='state')return send({revision:1,git:'http://192.168.0.9:13002',me:{id:'u0',name:'管理员',account:'admin'},catalog:{people:customers,tools},dev:Object.fromEntries(tools.map(t=>[t.id,{tests:{},grants:[],audit:[]}])),keys:[],logs:[]})
 if(path==='logs')return send([])
 if(path==='devkit'){s.setHeader('Content-Type','application/zip');return s.end('zip')}
 if(path==='repos/discover')return send({items:[{path:'team/prism-products',url,ref:'main',private:true,description:'已有仓库',canSync:true},{path:'liangce/hidden',url:'http://127.0.0.1:13002/liangce/hidden',ref:'main',private:true,description:'未授权仓库',canSync:false}].filter(r=>!repos.some(x=>x.url===r.url)),more:false})
 if(path.startsWith('developers'))return send(staff)
 const members=()=>Object.entries(team).map(([id,permission])=>({...staff.find(p=>p.id===id)||{id,account:'old-dev',name:''},permission}))
 if(path==='repos/1/members')return send(members())
 if(path==='repos'){
  if(q.method==='POST'){
   if(fail)return send({error:'找不到仓库，请核对地址，并把读取权限授予 prism-bot'},404)
   const {op,...rest}=JSON.parse(b)
   if(op==='create'){assert.equal(rest.customer,0);assert.deepEqual(rest.members,[{id:'u0',name:'管理员',permission:'admin'},{id:'u2',name:'李华',permission:'write'}]);repos=[{...synced(),url:'http://127.0.0.1:13002/prism/'+rest.name,data:{managed:true,customer:0,items:[],error:'还没有技能、专家或 MCP。按 skills/、experts/、mcp/ 放好并推送后，会自动出现在这里'}}];return send({url:repos[0].url,failed:['小陈：找不到这个账号，或账号已停用'],list:repos})}
   if(op==='member'){if(rest.permission)team[rest.person]=rest.permission;else delete team[rest.person];return send(members())}
   if(op==='customer'){repos=repos.map(r=>r.id===rest.id?{...r,data:{...r.data,customer:rest.customer}}:r)}
   if(op==='add'){assert.equal(rest.url,url);assert.equal(rest.customer,null);tools=[tool(0,1,'行情价管家','expert.price','1.0.0'),tool(1,2,'order-report','skill.order-report','1.3.0')];repos=[synced()]}
   if(op==='sync')await new Promise(r=>setTimeout(r,400)),repos=[synced()]
   if(op==='remove')repos=[]
  }
  return send(repos)
 }
 send({error:'?'},404)
}).listen(0)
const b=await chromium.launch({channel:'chrome',args:['--no-proxy-server']})
const p=await b.newPage({viewport:{width:1366,height:900}})
const errors=[];p.on('pageerror',e=>errors.push(e.message))
try{
 p.setDefaultTimeout(10000)
 await p.goto('http://127.0.0.1:'+server.address().port+'/')
 const f=p.frameLocator('iframe')
 await f.locator('aside').getByRole('button',{name:'代码仓库'}).click()
 const s=f.getByRole('region',{name:'自动同步'})
 await s.getByRole('link',{name:'team/prism-products'}).waitFor()
 assert(await s.locator('.syncDiscoveredRepo').filter({hasText:'liangce/hidden'}).getByRole('button',{name:'添加同步'}).isDisabled())
 await s.getByLabel('已有仓库').waitFor();await p.waitForTimeout(200);await p.screenshot({path:'sync-empty.png'})
 await s.getByRole('button',{name:'新建仓库'}).click()
 const d=f.getByRole('dialog')
 await d.getByLabel('仓库名').fill('Bad Name');assert(await d.getByRole('button',{name:'创建仓库'}).isDisabled())
 const pick=async(label,level)=>{await d.getByLabel(label).click();await f.getByRole('listbox',{name:label}).getByRole('option',{name:level}).click()}
 await d.getByLabel('仓库名').fill('order-tools');await d.getByLabel('说明').fill('订单工具');await d.getByLabel('管理员 的权限').waitFor();assert.match(await d.getByLabel('管理员 的权限').innerText(),/管理/);assert.equal(await d.getByLabel('李华 的权限').count(),0);await d.getByRole('button',{name:'所属客户'}).click();await f.getByRole('button',{name:'广州云帆电商有限公司'}).click();await d.getByRole('button',{name:'添加开发人员'}).click();await f.getByRole('option',{name:/李华/}).click();await d.getByLabel('李华 的权限').waitFor();assert.equal(await d.getByRole('link',{name:'查看模板库'}).count(),0);assert.equal(await f.getByRole('button',{name:'去账号管理添加人员'}).count(),1);await f.getByLabel('搜索开发人员').press('Escape')
 await p.waitForTimeout(250);await p.screenshot({path:'repo-create.png'})
 await d.getByRole('button',{name:'创建仓库'}).click();await d.locator('.cloneLine code').filter({hasText:'git clone http://192.168.0.9:13002/prism/order-tools.git'}).waitFor();assert(!await d.getByText('只能在本机').count());assert.match(await d.locator('.repoPrompt pre').innerText(),/AGENTS\.md/);assert.match(await d.locator('.repoPrompt pre').innerText(),/仓库说明：订单工具/);await d.getByRole('button',{name:'复制开发提示词'}).waitFor()
 await p.waitForTimeout(200);await p.screenshot({path:'repo-created.png'});await d.getByRole('button',{name:'完成'}).click()
 await s.getByText('会自动出现在这里').waitFor();assert.equal(await s.locator('.syncError').count(),0);assert.equal(await s.locator('.syncEmpty code').count(),3)
 await s.getByRole('button',{name:'更改所属客户'}).filter({hasText:'广州云帆电商有限公司'}).waitFor()
 await s.getByRole('button',{name:'成员'}).click();await d.getByLabel('王小明 的权限').waitFor();assert.match(await d.getByLabel('王小明 的权限').innerText(),/可推送/);assert.match(await d.getByLabel('old-dev 的权限').innerText(),/只读/)
 await d.getByRole('button',{name:'添加开发人员'}).click();await f.getByRole('option',{name:/李华/}).click();await d.getByLabel('李华 的权限').waitFor();await pick('李华 的权限','只读');await d.getByLabel('李华 的权限').filter({hasText:'只读'}).waitFor();await p.waitForTimeout(250);await p.screenshot({path:'repo-members.png'})
 await pick('王小明 的权限','未加入');await p.waitForTimeout(150);assert.deepEqual(team,{'gitea:old-dev':'read',u2:'read'})
 await d.getByRole('button',{name:'完成'}).click();await p.screenshot({path:'repo-new-row.png'})
 await s.getByRole('button',{name:'新建仓库'}).click();await d.getByRole('button',{name:'添加开发人员'}).click();await f.getByRole('button',{name:'去账号管理添加人员'}).click();await f.getByRole('heading',{name:'账号管理'}).waitFor();assert.equal(await d.count(),0)
 await f.locator('aside').getByRole('button',{name:'代码仓库'}).click();await s.getByRole('button',{name:'新建仓库'}).waitFor()
 await s.getByRole('button',{name:'移除仓库'}).click();await d.getByRole('button',{name:'停止同步'}).click()
 fail=true
 await s.getByLabel('已有仓库').fill(url.replace('127.0.0.1','192.168.0.9')+'/src/branch/main/skills');await s.getByRole('button',{name:'开始同步'}).click()
 assert.match(await s.getByRole('alert').innerText(),/prism-bot/)
 fail=false
 await s.locator('.syncDiscoveredRepo').filter({hasText:'team/prism-products'}).getByRole('button',{name:'添加同步'}).click()
 assert.equal(await s.getByLabel('已有仓库').inputValue(),url.replace('127.0.0.1','192.168.0.9'))
 await s.getByRole('button',{name:'开始同步'}).click()
 await s.getByText('2 项需要处理').waitFor();assert.equal(await s.locator('.syncRepo .syncHead a').getAttribute('href').then(h=>new URL(h).pathname+new URL(h).search),'/main/api/prism/git/open?next=%2Fteam%2Fprism-products');assert.match(await s.getByRole('link',{name:'打开 Gitea'}).getAttribute('href'),/git\/open\?next=%2F$/);assert(await s.getByText('2 项更新').isVisible())
 assert.equal(await s.locator('.syncDiscovery').getByRole('link',{name:'team/prism-products'}).count(),0)
 assert.match(await s.locator('li').first().innerText(),/需升版本号|未通过/)
 await s.getByRole('button',{name:'行情价管家'}).waitFor()
 await p.waitForTimeout(300);await p.screenshot({path:'sync-list.png',fullPage:true})
 const [dl]=await Promise.all([p.waitForEvent('download'),s.getByRole('button',{name:'下载开发技能'}).click()]);assert.equal(dl.suggestedFilename(),'prism-dev.zip')
 await s.getByRole('button',{name:'立即同步'}).click();await s.getByText('同步中').waitFor();await s.getByRole('button',{name:'立即同步'}).waitFor()
 await s.getByRole('button',{name:'order-report'}).click();await f.getByRole('heading',{name:'order-report'}).waitFor();await f.getByRole('button',{name:'返回列表'}).click()
 // The skill list knows the synced product without reloading the page.
 await f.locator('aside').getByRole('button',{name:'Skills 技能'}).click();await f.getByRole('button',{name:'order-report'}).first().waitFor()
 await f.locator('aside').getByRole('button',{name:'代码仓库'}).click()
 await p.setViewportSize({width:760,height:900});await s.getByText('2 项需要处理').waitFor();await p.waitForTimeout(200);await p.screenshot({path:'sync-narrow.png'})
 assert.equal(await f.locator('html').evaluate(e=>e.scrollWidth>e.clientWidth),false,'no sideways scrolling')
 await p.setViewportSize({width:1366,height:900})
 await s.getByRole('button',{name:'移除仓库'}).click();await f.getByRole('dialog').getByRole('button',{name:'停止同步'}).click()
 await s.getByLabel('已有仓库').waitFor()
 assert.deepEqual(errors,[]);console.log('sync passed')
}catch(e){await p.screenshot({path:'sync-fail.png'});console.log(errors);throw e}
finally{await b.close();server.close()}
