// Walks the deployed 棱镜 AI module end to end against the real database, Gitea and MinIO.
// Refuses to run unless the module is empty, because the caller removes everything it created afterwards.
import {chromium} from 'playwright'
import {ZipWriter,TextReader,Uint8ArrayWriter} from '@zip.js/zip.js'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import {unpack} from './server-zip.mjs'
const origin='http://127.0.0.1:'+(process.argv.includes('--guard-isolated')?'18001':'13001')+'/main'
const b=await chromium.launch({channel:'chrome',args:['--no-proxy-server'],ignoreDefaultArgs:['--hide-scrollbars']})
const p=await b.newPage({viewport:{width:1366,height:680}})
try{
 p.setDefaultTimeout(20000)
 p.on('pageerror',e=>console.log('PAGE ERROR',e.message.slice(0,200)))
 p.on('response',r=>{if(r.status()>=400)console.log(r.status(),new URL(r.url()).pathname)})
 await p.goto(origin+'/prism',{waitUntil:'domcontentloaded'})
 await p.locator('input[type=password]').first().waitFor()
 await p.waitForTimeout(800)
 console.log('title',await p.title())
 await p.screenshot({path:'live-login.png'})
 await p.locator('input:not([type=password]):visible').first().fill('admin@core.local')
 await p.locator('input[type=password]').first().fill(fs.readFileSync('../.env','utf8').match(/^CORE_PASSWORD=(.*)$/m)[1].trim())
 await p.locator('input[type=password]').first().press('Enter')
 await p.locator('iframe[data-prism-user]').waitFor()
 const f=p.frameLocator('iframe[data-prism-user]')
 await f.locator('.side').waitFor()
 const state=()=>p.evaluate(()=>fetch('/main/api/prism/admin/state',{headers:{'x-prism':'1'}}).then(r=>r.json()))
 const first=await state()
 assert.equal(first.catalog.people.length+first.catalog.tools.length+first.keys.length,0,'module is not empty, stopping')
 console.log('empty database opens')
 assert.equal(await f.locator('.side').evaluate(e=>e.offsetWidth-e.clientWidth),0)
 await p.screenshot({path:'live-empty.png'})
 const side=f.locator('aside'),d=f.getByRole('dialog')
 const tap=(s,r=f)=>r.getByRole('button',{name:s,exact:true}).first().click()

 await tap('企业客户',side);await tap('新增企业客户')
 await d.getByPlaceholder('输入企业全称').fill('验收测试客户')
 await tap('确认新增',d);await d.waitFor({state:'hidden'})
 await f.getByText('验收测试客户').first().waitFor()
 console.log('customer saved')

 await tap('授权管理',side);await f.getByRole('button',{name:/新增授权/}).first().click()
 await tap('生成密钥',d)
 const secret=(await d.getByText(/^pk_[\w-]{43}$/).first().innerText()).trim()
 await p.keyboard.press('Escape');await d.waitFor({state:'hidden'})
 console.log('license issued')

 const id='acceptance-skill'
 const zip=new ZipWriter(new Uint8ArrayWriter())
 await zip.add('SKILL.md',new TextReader('---\nname: '+id+'\ndescription: 验收测试\n---\n# 验收'))
 await zip.add('scripts/main.py',new TextReader('# demo source'))
 await zip.add('scripts/run.mjs',new TextReader('console.log("GUARD-RUN-OK")'))
 const buffer=Buffer.from(await zip.close())
 await tap('Skills 技能',side);await tap('新增技能')
 await d.locator('input[type=file]').setInputFiles({name:id+'.zip',mimeType:'application/zip',buffer})
 await d.getByText(/基础检查通过/).waitFor()
 await tap('确认新增',d);await d.waitFor({state:'hidden',timeout:60000})
 await tap(id)
 console.log('skill archived')
 await f.locator('.devTabs').getByText('合规检查',{exact:true}).click()
 await f.locator('.prScore').waitFor()
 assert.equal(await f.locator('.prMetric').count(),5)

 await f.locator('.devTabs').getByText('版本管理',{exact:true}).click()
 await tap('发布 v1.0.0')
 await d.getByPlaceholder('填写变更说明').fill('验收');await tap('确认发布',d)
 await f.getByText('发布中').first().waitFor()
 console.log('released')
 await f.locator('.devTabs').getByText('客户授权',{exact:true}).click()
 const select=f.locator('main select').first()
 await select.selectOption({index:1})
 await tap('关联')
 await f.getByRole('button',{name:'解除关联'}).waitFor()
 console.log('granted')

 const call=(op,body)=>fetch(origin+'/api/prism/'+op,{method:'POST',headers:{authorization:'Bearer '+secret,'content-type':'application/json'},body:JSON.stringify(body)})
 assert.equal((await call('verify',{product:'skill.'+id})).status,200)
 assert.equal((await call('report',{product:'skill.'+id,ok:true,ms:321,task:'accept-1'})).status,200)
 const response=await call('package',{product:'skill.'+id})
 assert.equal(response.status,200)
 const files=await unpack(Buffer.from(await response.arrayBuffer()))
 assert(!files.some(f=>f.path.startsWith('scripts/')))
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'prism-live-'))
 const setLicense=async fields=>{
  const {revision,keys}=await state()
  const status=await p.evaluate(async body=>(await fetch('/main/api/prism/admin/change',{method:'POST',headers:{'x-prism':'1','Content-Type':'application/json'},body:JSON.stringify(body)})).status,
   {revision,op:'license',key:{...keys[0],...fields}})
  assert.equal(status,200)
 }
 try{
  for(const {path:name,content} of files){
   assert.equal(path.basename(name),name)
   assert(!content.includes(secret))
   fs.writeFileSync(path.join(dir,name),content)
  }
  const run=()=>spawnSync(process.execPath,['prism.mjs','run','scripts/run.mjs'],{cwd:dir,timeout:20000,encoding:'utf8'})
  assert.match(run().stdout,/GUARD-RUN-OK/)
  if(process.argv.includes('--guard-isolated')){
   await tap('Skills 技能',side)
   const row=f.locator('tr').filter({hasText:'skill.'+id}).first()
   for(const [action,status] of [['撤回发布','草稿'],['停用','已停用'],['恢复为草稿','草稿'],['发布','已发布']]){
    await row.getByLabel('更多行操作').click();await tap(action)
    if(action==='发布')await d.getByPlaceholder('填写变更说明').fill('重新发布验收')
    await tap('确认'+action,d);await d.waitFor({state:'hidden'})
    await row.getByText(status,{exact:true}).waitFor()
    if(action!=='发布')assert.match(run().stderr,/授权已停止/)
   }
   console.log('withdraw, disable, restore draft, republish from row menu passed')
  }
  await setLicense({paused:true})
  assert.match(run().stderr,/授权已停止/)
  await setLicense({paused:false})
  assert.match(run().stdout,/GUARD-RUN-OK/)
  await setLicense({end:Date.now()-60000})
  assert.match(run().stderr,/授权已停止/)
  console.log('guarded ZIP execution, pause, recovery and expiry passed')
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
 console.log('client API: verify, report, package')

 await p.reload();await f.locator('.side').waitFor()
 await tap('调用记录',side)
 await f.getByText('验收测试客户').first().waitFor()
 await p.screenshot({path:'live-calls.png'})
 const now=await state()
 assert.deepEqual([now.catalog.people.length,now.catalog.tools.length,now.keys.length,now.logs.length],[1,1,1,3])
 console.log('survives reload')
 if(process.argv.includes('--guard-isolated')){
  await tap('企业客户',side);await tap('新增企业客户')
  await d.getByPlaceholder('输入企业全称').fill('验收客户二')
  await tap('确认新增',d);await d.waitFor({state:'hidden'})
  const add=async(nav,button,expected)=>{
   await tap(nav,side);await tap(button)
   await d.locator('input[type=file]').setInputFiles({name:id+'.zip',mimeType:'application/zip',buffer})
   await d.getByText(expected,{exact:true}).waitFor()
   await tap('所属客户',d)
   for(const name of ['验收测试客户','验收客户二'])await f.locator('.customerChoices').getByRole('button',{name,exact:true}).click()
   await f.getByText('完成 · 已选 2 家').click()
   await tap('确认新增',d);await d.waitFor({state:'hidden',timeout:60000})
   const product=(await state()).catalog.tools.at(-1)
   assert.equal(product.name,id)
   assert.equal(product.identifier,expected)
   assert.deepEqual(product.customerIds,[0,1])
  }
  await add('AI 专家','新增AI 专家','expert.'+id)
  await add('Skills 技能','新增技能','skill.'+id+'-2')
  await f.locator('tr').filter({hasText:'skill.'+id+'-2'}).getByLabel('更多行操作').click()
  await tap('删除');await tap('确认删除',d);await d.waitFor({state:'hidden'})
  await add('Skills 技能','新增技能','skill.'+id+'-3')
  const products=(await state()).catalog.tools
  assert(products[2].deleted&&!products[3].deleted)
  console.log('same ZIP as expert and skill, multiple customers, delete and recreate passed')
 }

 await f.getByRole('button',{name:'账户菜单'}).click()
 await f.getByText('返回工作台',{exact:true}).click()
 await p.locator('iframe[data-prism-user]').waitFor({state:'detached'})
 await p.waitForTimeout(1200)
 await p.screenshot({path:'live-home.png'})
 console.log('live passed')
}catch(e){await p.screenshot({path:'live-fail.png'});throw e}
finally{await b.close()}
