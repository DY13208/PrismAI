// The sidebar never draws a scrollbar, yet every entry stays reachable in a short window.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const b=await chromium.launch({channel:'chrome',ignoreDefaultArgs:['--hide-scrollbars']})
try{
 const p=await b.newPage({viewport:{width:1280,height:680}})
 await p.goto(pathToFileURL('preview.html').href)
 await p.getByText('AI 专家',{exact:true}).first().click()
 for(const height of [900,680,420]){
  await p.setViewportSize({width:1280,height})
  const m=await p.locator('.side').evaluate(e=>({bar:e.offsetWidth-e.clientWidth,extra:e.scrollHeight-e.clientHeight}))
  console.log(height,m)
  assert.equal(m.bar,0)
  if(height===680)await p.screenshot({path:'sidebar.png'})
  if(m.extra>0){
   await p.mouse.move(80,200);await p.mouse.wheel(0,2000);await p.waitForTimeout(300)
   assert(await p.locator('.side').evaluate(e=>e.scrollTop)>0,'sidebar must still scroll')
  }
 }
 console.log('sidebar passed')
}finally{await b.close()}
