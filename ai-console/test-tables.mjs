import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const b=await chromium.launch({channel:'chrome'})
try{
const p=await b.newPage({viewport:{width:1440,height:950}})
p.setDefaultTimeout(4000)
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
await p.goto(pathToFileURL('preview.html').href)
const nav=t=>p.locator('aside').getByRole('button',{name:t,exact:true}).click()
const tap=t=>p.getByRole('button',{name:t,exact:true}).first().click()
const menu=t=>p.locator('.tableMenu button').filter({hasText:t}).first().click()
const esc=()=>p.keyboard.press('Escape')
for(const t of ['企业客户','授权管理','Skills 技能','MCP 服务','AI 专家','使用分析','调用记录']){
 await nav(t)
 await p.locator('th button').first().click()
 await menu('降序')
 assert.equal(await p.locator('th[aria-sort=descending]').count(),1)
 await p.locator('th button').first().click();await menu('取消排序')
}
await tap('耗时排序');await menu('升序')
const val=async()=>Number((await p.locator('tbody tr').first().locator('td').nth(5).innerText()).split(' ')[0])
const first=await val()
await tap('末页');assert(await val()>first)
await tap('筛选状态');await menu('失败');await esc()
await tap('筛选类型');await menu('MCP');await esc()
const rows=await p.locator('tbody tr').allInnerTexts()
assert(rows.length&&rows.every(t=>t.includes('MCP')&&t.includes('失败')))
const [csv]=await Promise.all([p.waitForEvent('download'),tap('导出记录')])
const data=fs.readFileSync(await csv.path(),'utf8').trim().split('\n').slice(1)
assert(data.length&&data.every(t=>t.includes('MCP')&&t.includes('失败')))
await nav('调用记录')
await p.locator('thead input').check();await tap('下一页');await p.locator('tbody input').first().check()
assert.match(await p.locator('.selected').innerText(),/11/)
await tap('取消选择')
await tap('视图');await menu('耗时');await esc()
await p.reload();await nav('调用记录')
assert.equal(await p.locator('th').filter({hasText:'耗时'}).count(),0)
await tap('视图');await menu('恢复默认列');await esc()
await tap('调用时间排序');await menu('隐藏此列');await tap('视图');await menu('恢复默认列');await esc()
await p.locator('.tools input').fill('云帆')
await tap('筛选状态');await menu('成功');await esc()
await tap('视图')
await p.screenshot({path:'tables.png'})
assert.deepEqual(errors,[])
console.log('tables passed')
}finally{await b.close()}
