import {chromium} from 'playwright'
const b=await chromium.launch({channel:'chrome'}),p=await b.newPage({viewport:{width:1440,height:920}})
try{await p.goto('https://shadcn-admin.netlify.app/tasks',{waitUntil:'domcontentloaded'});await p.waitForTimeout(3000);console.log((await p.locator('body').innerText()).slice(-450));await p.screenshot({path:'pager-reference.png',clip:{x:220,y:690,width:1220,height:230}})}finally{await b.close()}
