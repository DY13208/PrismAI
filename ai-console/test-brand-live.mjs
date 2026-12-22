// Read-only look at the branding on the running Core, Studio and workbench.
import {chromium} from 'playwright'
import fs from 'node:fs'
const b=await chromium.launch({channel:'chrome',args:['--no-proxy-server'],ignoreDefaultArgs:['--hide-scrollbars']})
try{
 const p=await b.newPage({viewport:{width:1366,height:680},locale:'zh-CN'})
 const visible=async(name,scope=p)=>{
  const text=await scope.locator('body').innerText()
  console.log(name,'|',await p.title(),'|',text.split('\n').filter(l=>/nocobase/i.test(l)).join(' / ')||'no NocoBase text')
  await p.screenshot({path:'brand-'+name+'.png'})
 }
 await p.goto('http://127.0.0.1:13001/main/login')
 await p.locator('input[type=password]').waitFor()
 await visible('login')
 await p.locator('input:not([type=password]):visible').first().fill('admin@core.local')
 await p.locator('input[type=password]').fill(fs.readFileSync('../.env','utf8').match(/^CORE_PASSWORD=(.*)$/m)[1].trim())
 await p.locator('input[type=password]').press('Enter')
 await p.locator('#home-capabilities').waitFor()
 await p.waitForTimeout(800)
 await visible('core')
 await p.goto('http://127.0.0.1:13000/')
 await p.waitForTimeout(6000)
 await visible('workbench')
 for(const f of p.frames())console.log(' frame',f.url().slice(0,90))
 const dev=p.locator('button[data-pane=dev]')
 if(await dev.count()){await dev.click();await p.waitForTimeout(8000);const s=p.frameLocator('iframe[data-pane=dev]');await visible('studio',s);console.log('footer visible',await s.locator('[data-slot=sidebar-footer]:visible').count(),'artwork visible',await s.locator('.app-brand-surface>svg:visible').count())}
}finally{await b.close()}
