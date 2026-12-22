// The add form for all three products: source first, then a summary of what was read, then the full form on request.
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {ZipWriter,TextReader,Uint8ArrayWriter} from '@zip.js/zip.js'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'chrome',ignoreDefaultArgs:['--hide-scrollbars']})
try{
 const p=await b.newPage({viewport:{width:1366,height:760}})
 p.setDefaultTimeout(5000)
 p.on('pageerror',e=>{throw e})
 await p.goto(pathToFileURL('preview.html').href)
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
 // A Chinese skill name is accepted; its identifier cannot be derived, so the user has to type one.
 await tap('Skills 技能',p.locator('aside'));await tap('新增技能')
 await choose('费用报销单.zip',await pack({'费用报销单/SKILL.md':'---\nname: Bad Name\ndescription: x\n---\n# x'}))
 await d.getByRole('alert').first().waitFor()
 await choose('费用报销单.zip',{'费用报销单/SKILL.md':'---\nname: 费用报销单\ndescription: 把发票整理成报销单。\n---\n# 报销','费用报销单/scripts/a.py':'1'})
 await d.locator('.found').waitFor();assert((await d.locator('.found').innerText()).includes('需要填写'))
 await tap('修改',d);await d.locator('fieldset input').nth(1).fill('skill.expense-report')
 await tap('确认新增',d);await d.waitFor({state:'hidden'});await p.getByText('费用报销单').first().waitFor()
 console.log('ok 中文技能名')
}finally{await b.close()}
