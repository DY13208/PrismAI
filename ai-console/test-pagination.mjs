import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'chrome'})
try{
const p=await b.newPage({viewport:{width:1440,height:950}})
p.setDefaultTimeout(4000)
await p.goto(pathToFileURL('preview.html').href)
const nav=t=>p.locator('aside').getByRole('button',{name:t,exact:true}).click()
const tap=t=>p.locator('.steps').getByRole('button',{name:t,exact:true}).click()
const count=async n=>assert.equal(await p.locator('.paged tbody tr').count(),n)
const first=async()=>assert.equal(await p.locator('.steps [aria-current]').innerText(),'1')
await nav('企业客户');await count(10);await tap('下一页');await count(6)
await p.getByPlaceholder('搜索客户').fill('云帆');await first();await count(1)
await p.getByPlaceholder('搜索客户').fill('不存在');await count(0)
await nav('授权管理');await tap('第 2 页');await count(6)
await nav('调用记录');await count(10)
await p.screenshot({path:'pagination.png',fullPage:true})
await tap('第 4 页');await tap('末页');assert(await p.getByRole('button',{name:'下一页'}).isDisabled())
await tap('上一页');await tap('首页');await first()
await tap('下一页');await p.getByLabel('每页条数').selectOption('50');await first();await count(50)
await tap('下一页');await p.getByLabel('筛选状态',{exact:true}).click();await p.locator('.choices button').filter({hasText:'失败'}).click();await p.keyboard.press('Escape');await first()
await p.setViewportSize({width:390,height:844});await p.waitForTimeout(400)
assert(await p.locator('.pager').evaluate(el=>el.scrollWidth<=el.clientWidth))
console.log('pagination passed')
}finally{await b.close()}
