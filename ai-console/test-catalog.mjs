import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'chrome'})
try{
 const p=await b.newPage({viewport:{width:1440,height:920}})
 p.setDefaultTimeout(3500)
 const errors=[]
 p.on('pageerror',e=>{console.log(e.message);errors.push(e)})
 await p.goto(pathToFileURL('preview.html').href)
 const tap=(s,root=p)=>root.getByRole('button',{name:s,exact:true}).first().click()
 const d=p.getByRole('dialog')
 for(const [nav,title] of [['企业客户','企业客户'],['AI 专家','AI 专家'],['Skills 技能','技能'],['MCP 服务','MCP 服务']]){
  await tap(nav,p.locator('aside'))
  await tap('新增'+title)
  const name='演示'+title
  if(title==='企业客户'){await d.locator('input:visible').first().fill(name);await d.locator('input:visible').nth(1).fill('林先生')}
  else{
   assert.equal(await d.getByPlaceholder(/输入.*名称/).count(),0,'form waits for a source')
   assert(await d.getByRole('button',{name:'确认新增'}).isDisabled())
   await tap('代码仓库',d)
   await d.getByPlaceholder(/输入.*名称/).fill(name);await d.getByPlaceholder(/^(expert|skill|mcp)\./).fill('example.'+title.length+nav.length)
await d.getByPlaceholder('https://github.com/team/project').fill('https://github.com/example/product');await d.getByPlaceholder('完整的 Git 提交哈希').fill('a'.repeat(40));await tap('发布状态');await tap('已发布')}
  if(title==='技能')await p.screenshot({path:'catalog.png'})
  await tap('确认新增')
  const row=p.locator('tbody tr').filter({hasText:name})
  await tap('详情',row)
  if(title==='企业客户')await tap('编辑',d);else await tap('编辑产品')
  await d.getByPlaceholder(title==='企业客户'?'输入企业全称':/输入.*名称/).fill(name+'修改')
  await tap('保存修改')
  await p.reload();await tap(nav,p.locator('aside'))
  await tap(name+'修改',row)
  if(title==='企业客户')await p.keyboard.press('Escape');else await tap('返回列表')
  if(title!=='企业客户'){
   await tap('更多行操作',row);await tap('撤回发布');await tap('取消',d)
   await row.getByText('已发布',{exact:true}).waitFor()
   for(const [action,status] of [['撤回发布','草稿'],['停用','已停用'],['恢复为草稿','草稿']]){
    await tap('更多行操作',row);await tap(action);await tap('确认'+action,d)
    await row.getByText(status,{exact:true}).waitFor()
   }
   await tap('更多行操作',row);await tap('发布');await d.getByText('前往检查').waitFor()
   await tap('取消',d)
  }
  await tap('更多行操作',row);await tap('删除');await tap('取消')
  await tap('更多行操作',row);await tap('删除');await tap('确认删除')
  assert.equal(await row.count(),0)
  await tap('已删除 · 1');await d.locator('.row').first().click();await tap('确认恢复')
  await tap('详情',row);if(title==='企业客户')await p.keyboard.press('Escape');else await tap('返回列表')
  console.log(title,'passed')
 }
 await p.setViewportSize({width:390,height:810})
 await tap('新增MCP 服务')
 assert(await d.evaluate(n=>n.scrollWidth<=n.clientWidth))
 assert.equal(errors.length,0)
}finally{await b.close()}
