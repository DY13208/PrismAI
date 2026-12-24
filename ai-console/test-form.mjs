// The add form for all three products: source first, then a summary of what was read, then the full form on request.
import {chromium} from 'playwright'
import {openPreview} from './test-preview.mjs'
import {ZipWriter,TextReader,Uint8ArrayWriter} from '@zip.js/zip.js'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'chrome',ignoreDefaultArgs:['--hide-scrollbars']})
try{
 const p=await b.newPage({viewport:{width:1366,height:760}})
 p.setDefaultTimeout(5000)
 p.on('pageerror',e=>{throw e})
 await openPreview(p)
 const d=p.getByRole('dialog'),tap=(s,r=p)=>r.getByRole('button',{name:s,exact:true}).first().click()
 const pack=async files=>{const z=new ZipWriter(new Uint8ArrayWriter());for(const [k,v] of Object.entries(files))await z.add(k,new TextReader(v));return Buffer.from(await z.close())}
 const choose=async(name,files)=>d.locator('input[type=file]').setInputFiles({name,mimeType:'application/zip',buffer:files instanceof Buffer?files:await pack(files)})
 for(const [nav,add,file,files,want] of [
  ['Skills 技能','新增技能','a.zip',{'SKILL.md':'---\nname: stock-check\ndescription: 盘点各仓库存并提示补货。\n---\n# 库存','scripts/a.py':'1'},['stock-check','盘点各仓库存并提示补货。','skill.stock-check','Python']],
  ['AI 专家','新增AI 专家','supply-expert.zip',{'AGENT.md':'# 仓配规划专家\n\n负责库存与补货分析，给出采购建议。'},['仓配规划专家','负责库存与补货分析','expert.supply-expert']],
  ['MCP 服务','新增MCP 服务','m.zip',{'server.py':'mcp = FastMCP("orders")\nmcp.run(transport="streamable-http")','README.md':'# 订单服务\n\n查询订单与物流状态。'},['orders','查询订单与物流状态。','mcp.orders','Streamable HTTP']]
 ]){
  await tap(nav,p.locator('aside'));await tap(add)
  assert.equal(await d.locator('fieldset').count(),0)
  if(add==='新增技能')await d.screenshot({path:'form-empty.png'})
  await choose('broken.zip',Buffer.from('broken'));await d.getByRole('alert').first().waitFor()
  assert.equal(await d.locator('.found').count(),0);assert(await d.getByRole('button',{name:'确认新增'}).isDisabled())
  await choose(file,files)
  const card=d.locator('.found');await card.waitFor()
  const text=await card.innerText();for(const w of want)assert(text.includes(w),add+' missing '+w+' in '+text)
  assert.equal(await d.locator('fieldset').count(),0)
  await p.waitForTimeout(350);await d.screenshot({path:'form-'+(add==='新增技能'?'skill':add.includes('MCP')?'mcp':'expert')+'.png'})
  await tap('修改',d);assert.equal(await d.locator('fieldset input').first().inputValue(),want[0])
  await choose(file,{...files});await card.waitFor()
  await tap('确认新增',d);await d.waitFor({state:'hidden'});await p.getByText(want[0]).first().waitFor()
  console.log('ok',add)
 }
 // A Chinese skill gets a default identifier even with a Chinese filename.
 await tap('Skills 技能',p.locator('aside'));await tap('新增技能')
 await choose('费用报销单.zip',await pack({'费用报销单/SKILL.md':'---\nname: Bad Name\ndescription: x\n---\n# x'}))
 await d.getByRole('alert').first().waitFor()
 await choose('费用报销单.zip',{'费用报销单/SKILL.md':'---\nname: 费用报销单\ndescription: 把发票整理成报销单。\n---\n# 报销','费用报销单/scripts/a.py':'1'})
 await d.locator('.found').waitFor();const firstId=(await d.locator('.found').innerText()).match(/skill\.[a-z0-9-]+/)[0]
 await tap('所属客户',d);const picks=p.locator('.customerChoices button');await picks.first().click();await picks.first().click();await p.getByText('完成 · 已选 2 家').click()
 await tap('确认新增',d);await d.waitFor({state:'hidden'});await p.getByText('费用报销单').first().waitFor()
 console.log('ok 中文技能名')
 const row=p.locator('tr').filter({hasText:firstId}).first()
 const clients=await row.locator('.catalogClients').innerText()
 assert.equal(clients.split('、').length,2)
 await row.getByLabel('更多行操作').click();await tap('编辑')
 assert.equal((await d.locator('.customerTag span').allTextContents()).join('、'),clients)
 await tap('取消',d)
 const duplicate=async suffix=>{
  await tap('新增技能')
  await choose('费用报销单.zip',{'SKILL.md':'---\nname: 费用报销单\ndescription: 报销申请\n---\n# 报销'})
  await d.locator('.found').waitFor()
  assert((await d.locator('.found').innerText()).includes(firstId+suffix))
  await tap('确认新增',d);await d.waitFor({state:'hidden'})
 }
 await duplicate('-2')
 await p.locator('tr').filter({hasText:firstId+'-2'}).getByLabel('更多行操作').click();await tap('删除');await tap('确认删除',d);await d.waitFor({state:'hidden'})
 await duplicate('-3')
 await tap('筛选所属客户')
 await p.getByRole('menuitemcheckbox').filter({hasText:clients.split('、')[1]}).click()
 await p.keyboard.press('Escape')
 assert.equal(await p.locator('tr').filter({hasText:firstId}).count(),1)
 await row.getByLabel('更多行操作').click();await tap('编辑');await tap('所属客户',d)
 await tap('移除'+clients.split('、')[1],d);await p.getByText('完成 · 已选 1 家').click()
 await tap('保存修改',d);await d.waitFor({state:'hidden'})
 await p.locator('tr').filter({hasText:firstId+'-3'}).waitFor()
 assert.equal(await p.locator('tr').filter({hasText:firstId}).last().locator('.catalogClients').innerText(),clients.split('、')[0])
 await tap('AI 专家',p.locator('aside'));await tap('新增AI 专家')
 await choose('报销.zip',{'README.md':'# 其他说明','资料/SKILL.md':'---\nname: 费用报销单\ndescription: 报销申请\nmetadata:\n  version: 1.2\n---\n# 报销'})
 await d.locator('.found').waitFor()
 for(const v of ['费用报销单','报销申请','expert.','1.2','资料/SKILL.md'])assert((await d.locator('.found').innerText()).includes(v),v)
 await tap('确认新增',d);await d.waitFor({state:'hidden'})
 console.log('ok assignments, duplicate names and deleted entries, skill as expert')
 const kinds=['','AI 专家','技能','MCP 服务']
 const filesByType=[{}, {'AGENT.md':'# Expert demo'},{'SKILL.md':'---\nname: switch-skill\ndescription: 示例\n---\n# 测试'},{'server.json':'{"name":"switch-mcp","version":"1.0.0"}'}]
 for(const [from,to] of [[1,2],[2,3],[3,1],[2,1],[3,2],[1,3]]){
  await tap(from===2?'Skills 技能':kinds[from],p.locator('aside'));await tap('新增'+kinds[from])
  await tap('所属客户',d);await p.locator('.customerChoices button').first().click();await p.getByText('完成 · 已选 1 家').click()
  const selected=await d.locator('.customerTag span').innerText()
  const archive=await pack(filesByType[to])
  await choose(from===1&&to===2?'费用报销单.zip':'demo.zip',archive)
  await tap('切换为'+kinds[to],d)
  await d.locator('.found').waitFor()
  assert((await d.locator('.found').innerText()).includes(['','expert.','skill.','mcp.'][to]))
  assert.equal(await d.locator('.customerTag span').innerText(),selected)
  await tap('确认新增',d);await d.waitFor({state:'hidden'})
  await p.locator('main h1').getByText(to===2?'Skills 技能':kinds[to],{exact:true}).waitFor()
  const hash=createHash('sha256').update(archive).digest('hex')
  assert(await p.evaluate(h=>Object.values(localStorage).some(data=>data.includes(h)),hash),'saved ZIP must match the server digest')
  console.log('switch',from,to)
 }
}finally{await b.close()}
