import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
const browser=await chromium.launch({channel:'chrome'})
try{
 const p=await browser.newPage({viewport:{width:1440,height:960}})
 p.setDefaultTimeout(5000)
 await p.goto(pathToFileURL('preview.html').href)
 await p.getByText('安装包管理',{exact:true}).first().click()
 await p.getByText('生成本地示例').click()
 await p.locator('tbody tr').nth(1).waitFor()
 await p.screenshot({path:'packages-view.png'})
 await p.locator('tbody .link').first().click()
 await p.locator('main summary').first().click()
 await p.locator('pre').waitFor()
 await p.screenshot({path:'dev-source.png'})
 console.log('sample passed')
}finally{await browser.close()}
