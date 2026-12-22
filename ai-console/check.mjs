import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
const b=await chromium.launch({channel:'chrome'})
try{
const p=await b.newPage({viewport:{width:1440,height:1050}})
p.setDefaultTimeout(4000)
await p.goto(pathToFileURL('preview.html').href)
const tap=name=>p.getByRole('button',{name,exact:true}).first().click()
await p.waitForTimeout(500)
await p.screenshot({path:'dashboard.png',fullPage:true})
await tap('折叠菜单');await tap('AI 专家');await tap('展开菜单')
await p.keyboard.press('Control+k');await p.getByRole('dialog').getByRole('textbox').fill('云帆');await tap('广州云帆电商有限公司');await p.keyboard.press('Escape')
await tap('运营概览');await tap('查看日程');await p.keyboard.press('Escape')
await p.setViewportSize({width:390,height:810});await tap('打开导航');await tap('授权管理');await tap('新增授权')
console.log('ok')
}finally{await b.close()}
