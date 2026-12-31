// Saving feedback: the confirm / create dialogs switch to the React Bits LatticeLoader row
// after a short delay, and the button label changes right away. Slow API responses show both.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs'
const page=fs.readFileSync('preview.html')
const now=Date.now(),repoUrl='http://127.0.0.1:13002/team/orders'
const customers=[{id:0,name:'广州云帆电商有限公司',deleted:false}]
let repos=[],tools=[],saved=null,delay=1500
const server=http.createServer(async(q,s)=>{
 const send=(o,c=200)=>{s.writeHead(c,{'Content-Type':'application/json'});s.end(JSON.stringify(o))}
 if(q.url==='/frame'){s.setHeader('Content-Type','text/html');return s.end(page)}
 if(q.url==='/'){s.setHeader('Content-Type','text/html');return s.end('<style>*{margin:0}iframe{border:0;width:100vw;height:100vh}</style><iframe data-prism-user="t" src="/frame"></iframe>')}
 const path=q.url.split('/admin/')[1]||''
 let b='';for await(const c of q)b+=c
 if(q.url.endsWith('/prism/portal'))return send({id:'u0',name:'管理员',role:'root'})
 if(path==='state')return send({revision:1,git:'http://192.168.0.9:13002',me:{id:'u0',name:'管理员',account:'admin'},catalog:{people:customers,tools},dev:{},keys:[],logs:[]})
 if(path==='logs')return send([])
 if(path==='repos/discover')return send({items:[],more:false})
 if(path.startsWith('developers'))return send([{id:'u0',account:'admin',name:'管理员'}])
 if(path.startsWith('repos/')&&path.endsWith('/members'))return send([])
 if(path==='repos'){
  if(q.method==='POST'){
   const {op,...rest}=JSON.parse(b)
   await new Promise(r=>setTimeout(r,delay))
   if(op==='create'){assert.equal(rest.name,'order-tools');repos=[{id:1,url:'http://127.0.0.1:13002/prism/'+rest.name,ref:'',commit:'',checked:now,synced:now,data:{managed:true,customer:0,items:[],error:''}}];return send({url:repos[0].url,failed:[],list:repos})}
   if(op==='add'){assert.match(rest.url,/team\/orders/);repos=[{id:1,url:repoUrl,ref:'main',commit:'',checked:now,synced:now,data:{managed:false,items:[],error:''}}];return send(repos)}
  }
  return send(repos)
 }
 if(path==='change'){
  const body=JSON.parse(b)
  await new Promise(r=>setTimeout(r,delay))
  if(body.op==='customers'){saved=body.rows[0];return send({revision:2})}
  if(body.op==='product'){saved=body.row;tools=[{...body.row,id:0,deleted:false}];return send({revision:2,product:{...body.row,id:0},dev:{tests:{},grants:[],audit:[]}})}
 }
 send({error:'?'},404)
}).listen(0)
const b=await chromium.launch({channel:'chrome',args:['--no-proxy-server']})
const p=await b.newPage({viewport:{width:1366,height:900}})
const errors=[];p.on('pageerror',e=>errors.push(e.message))
try{
 p.setDefaultTimeout(15000)
 await p.goto('http://127.0.0.1:'+server.address().port+'/')
 const f=p.frameLocator('iframe'),side=f.locator('aside')
 await side.getByRole('button',{name:'代码仓库'}).waitFor();await side.getByRole('button',{name:'代码仓库'}).click()
 const s=f.getByRole('region',{name:'自动同步'})
 await s.getByLabel('已有仓库').waitFor()
 // 1. new repository: the label changes at once, the lattice row appears after the short delay
 await s.getByRole('button',{name:'新建仓库'}).click()
 const d=f.getByRole('dialog')
 await d.getByRole('button',{name:'添加开发人员'}).click();await f.getByRole('option').first().waitFor();await f.getByRole('option').first().click()
 await d.getByLabel('仓库名').fill('order-tools')
 await p.waitForTimeout(200)
 await d.getByRole('button',{name:'创建仓库'}).click()
 const newRepo=d.getByRole('button',{name:'创建中'})
 await newRepo.waitFor()
 assert.equal(await d.locator('.lattice-loader').count(),0,'loader should wait a moment before appearing')
 await d.locator('.lattice-loader').waitFor()
 assert.match(await d.locator('.busyActionBar').innerText(),/正在创建仓库/)
 assert.equal(await d.locator('.lattice-loader').getAttribute('data-status'),'working')
 await p.waitForTimeout(500)
 await d.locator('.cloneLine code').filter({hasText:'order-tools'}).waitFor()
 assert.equal(await d.locator('.lattice-loader').count(),0)
 await d.getByRole('button',{name:'完成'}).click()
 // 2. product form: "确认新增" becomes "正在新增" and the lattice row shows the step
 await p.waitForTimeout(400)
 await side.getByRole('button',{name:'企业客户'}).click()
 await f.getByRole('button',{name:'新增企业客户'}).click()
 const e=f.getByRole('dialog')
 await e.getByLabel('企业名称').fill('杭州星禾科技有限公司')
 await e.getByRole('button',{name:'确认新增'}).click()
 const saving=e.getByRole('button',{name:'正在新增'})
 await saving.waitFor()
 await e.locator('.lattice-loader').waitFor()
 assert.match(await e.locator('.busyActionBar').innerText(),/正在保存修改/)
 assert.equal(await e.locator('.lattice-loader').getAttribute('data-status'),'working')
 await p.waitForTimeout(300)
 await e.waitFor({state:'hidden'})
 await f.getByText('杭州星禾科技有限公司').first().waitFor()
 assert.equal(saved.name,'杭州星禾科技有限公司')
 assert.equal(saved.type,4)
 await p.waitForTimeout(300)
 // 3. adding an existing repository shows the same row next to the sync form
 await side.getByRole('button',{name:'代码仓库'}).click()
 await s.getByRole('button',{name:'添加已有仓库'}).click()
 await s.getByLabel('已有仓库').fill('http://192.168.0.9:13002/team/orders')
 await s.getByRole('button',{name:'开始同步'}).click()
 await s.getByRole('button',{name:'读取中'}).waitFor()
 await s.locator('.lattice-loader').waitFor()
 assert.match(await s.locator('.busyActionBar').innerText(),/正在添加仓库同步/)
 await p.waitForTimeout(300)
 await s.getByRole('link',{name:'team/orders',exact:false}).first().waitFor()
 assert.deepEqual(errors,[])
 console.log('busy passed')
}finally{await b.close();server.close()}
