import {chromium} from 'playwright'
import fs from 'node:fs'
const from='../apps/core-app/public/assets/',to='../config/studio-brand/'
fs.mkdirSync(to,{recursive:true})
const b=await chromium.launch({channel:'chrome'})
const p=await b.newPage({deviceScaleFactor:4,viewport:{width:400,height:100}})
for(const [src,out,h] of [['prism-logo','logo',32],['prism-logo-dark','logo-dark',32],['prism-mark','logo-mark',64],['prism-mark-dark','logo-mark-dark',64]]){
 await p.setContent('<body style="margin:0"><img style="display:block;height:'+h+'px" src="data:image/svg+xml;base64,'+fs.readFileSync(from+src+'.svg').toString('base64')+'">')
 await p.waitForTimeout(150)
 await p.locator('img').screenshot({path:to+out+'.png',omitBackground:true})
}
fs.copyFileSync(from+'favicon.ico',to+'favicon.ico')
await b.close()