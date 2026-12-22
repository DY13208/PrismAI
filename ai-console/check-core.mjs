import { chromium } from 'playwright'
import fs from 'node:fs'
const b=await chromium.launch({channel:'chrome',args:['--no-proxy-server']})
try{
const p=await b.newPage({viewport:{width:1440,height:765}})
p.setDefaultTimeout(30000)
p.on('pageerror',err=>console.log(err.message.slice(0,140)))
p.on('response',r=>{if(r.status()>=400) console.log(r.status(),new URL(r.url()).pathname.slice(0,80))})
await p.goto('http://127.0.0.1:13001/main/prism',{waitUntil:'domcontentloaded'})
await p.locator('input[type=password]').first().waitFor()
console.log('guest',new URL(p.url()).pathname)
await p.locator('input:not([type=password]):visible').first().fill('admin@core.local')
await p.locator('input[type=password]').first().fill(fs.readFileSync('../.env','utf8').match(/^CORE_PASSWORD=(.*)$/m)[1].trim())
await p.locator('input[type=password]').first().press('Enter')
await p.locator('iframe[data-prism-user]').waitFor()
console.log(new URL(p.url()).pathname,(await p.locator('body').innerText()).slice(0,160))
if(process.argv.includes('--portal'))await p.goto('http://127.0.0.1:13000/#prism')

const app=process.argv.includes('--portal')?p.frameLocator('iframe[data-pane=prism]'):p
const f=app.frameLocator('iframe[data-prism-user]')
const click=t=>f.getByText(t,{exact:true}).first().click()
await click('代码仓库')
await f.getByText('研发中心',{exact:true}).first().waitFor()
console.log((await f.locator('body').innerText()).slice(0,180))
// The live database may hold no products yet, so opening one is checked only when there is one.
await click('Skills 技能')
if(await f.getByText('详情',{exact:true}).count()){
 await click('详情')
 await f.getByText('返回列表',{exact:true}).first().waitFor()
 console.log('product detail opens')
}
const portal=process.argv.includes('--portal')
if(portal)await p.locator('header').first().waitFor({state:'hidden'})
const rect=await app.locator('iframe[data-prism-user]').boundingBox()
console.log('Prism bounds',rect)
if(rect.width!==1440||rect.height!==765||rect.x||rect.y)throw Error('shell still visible')
const account=f.getByRole('button',{name:'账户菜单'})
const box=await account.boundingBox()
if(!box||box.y+box.height>766)throw Error('avatar out of view')
await account.click()
await f.getByText('返回工作台',{exact:true}).waitFor()
await p.screenshot({path:'core-check.png'})
await click('返回工作台')
if(portal){
 await p.locator('button[data-pane=prism]').waitFor()
 await p.waitForURL('**/#biz')
 await p.locator('button[data-pane=prism]').click()
 await f.getByText('代码仓库',{exact:true}).first().waitFor()
 await p.locator('header').first().waitFor({state:'hidden'})
}else{
 await p.locator('iframe[data-prism-user]').waitFor({state:'detached'})
 await p.getByText('首页',{exact:true}).first().waitFor()
}
console.log('return passed')
}finally{await b.close()}


