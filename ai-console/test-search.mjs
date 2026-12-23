import fs from 'node:fs'
import {chromium} from 'playwright'
import {openPreview} from './test-preview.mjs'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'chrome'})
try{
 const p=await b.newPage({viewport:{width:1120,height:740}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.setDefaultTimeout(3600)
 await openPreview(p)
 const press=k=>p.keyboard.press(k)
 const d=p.getByRole('dialog'),q=d.getByRole('combobox'),rows=d.getByRole('option')
 const open=async()=>{await press('Control+k');await q.waitFor();assert(await q.evaluate(el=>el===document.activeElement))}
 const photo=async name=>{
  await p.waitForTimeout(320)
  if(process.env.SEARCH_SHOTS){
   await p.screenshot({path:process.env.SEARCH_SHOTS+'/'+name+'.jpg',quality:96})
   await d.screenshot({path:process.env.SEARCH_SHOTS+'/'+name+'.png'})
  }
 }
 await p.locator('aside').getByRole('button',{name:'企业客户'}).click()
 await p.locator('tbody tr').first().getByText('详情').click()
 await press('Escape')
 await open()
 assert.equal(await rows.count(),7)
 await photo('jump')
 await press('ArrowDown');await press('ArrowRight')
 assert.equal(await rows.nth(2).getAttribute('aria-selected'),'true')
 await q.fill('  广州 电商 ')
 assert.match(await rows.first().innerText(),/云帆/)
 await q.fill('云帆');await photo('found')
 await q.fill('skill.orders')
 assert.match(await rows.first().innerText(),/订单数据分析/)
 await q.fill('2833')
 assert.match(await rows.first().innerText(),/2833/)
 await press('Enter')
 await d.getByText('授权详情').waitFor()
 await press('Escape')
 await open()
 await d.getByRole('switch').click()
 await q.fill('2833')
 await d.getByText('没有找到匹配项').waitFor()
 await press('Escape')
 await p.setViewportSize({width:360,height:680})
 await open()
 await photo('phone')
 assert(await d.evaluate(el=>el.scrollWidth<=el.clientWidth))
 await q.fill('skill.orders')
 await press('Enter')
 await p.locator('.productPage').waitFor()
 assert.deepEqual(errors,[])

 // A product granted through a license is discoverable by the customer's name.
 const embedded=await b.newPage()
 embedded.setDefaultTimeout(5000)
 await embedded.route('http://portal.test/**',r=>{
  const path=new URL(r.request().url()).pathname
  if(path==='/')return r.fulfill({contentType:'text/html',body:'<iframe width="1000" height="710" data-prism-user="test" src="/frame"></iframe>'})
  if(path==='/frame')return r.fulfill({contentType:'text/html',body:fs.readFileSync('preview.html')})
  if(path.endsWith('/state'))return r.fulfill({json:{
   revision:1,git:'http://portal.test',logs:[],
   catalog:{people:[{id:0,type:4,name:'星河贸易'}],tools:[{id:0,type:3,name:'订单查询',identifier:'mcp.orders',status:'已发布',version:'1.0.0'}]},
   keys:[{id:'lic_1kkkk',c:0,plan:'专业版',end:null,paused:false}],
   dev:{0:{tests:{},audit:[],grants:['lic_1kkkk'],active:'1.0.0'}}
  }})
  return r.fulfill({json:[]})
 })
 await embedded.goto('http://portal.test/')
 const f=embedded.frameLocator('iframe')
 await f.getByTitle('搜索',{exact:true}).click()
 await f.getByRole('combobox',{name:'全局搜索'}).fill('星河')
 const hits=f.getByRole('option')
 assert.equal(await hits.count(),3)
 await f.getByRole('switch',{name:'仅搜产品'}).click()
 assert.equal(await hits.count(),1)
 assert.match(await hits.first().innerText(),/订单查询/)
 console.log('search passed')
}finally{await b.close()}
