import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {ZipWriter,TextReader,Uint8ArrayWriter} from '@zip.js/zip.js'
import assert from 'node:assert/strict'
import fs from 'node:fs'
let b=await chromium.launch({channel:'chrome'})
try{
let p=await b.newPage({viewport:{width:1440,height:1050}})
p.setDefaultTimeout(5000)
p.on('pageerror',e=>console.log(e.message))
await p.goto(pathToFileURL('preview.html').href)
const d=p.getByRole('dialog')
const tap=(s,r=p)=>r.getByRole('button',{name:s,exact:true}).first().click()
for(const [title,label,name,path,content] of [
 ['AI 专家','AI 专家','sales-advisor','agent.json','{"name":"sales-advisor","version":"1.0.0","description":"销售复盘专家"}'],
 ['Skills 技能','技能','product-insights','SKILL.md','---\nname: product-insights\ndescription: 商品分析\n---\n# 商品分析'],
 ['MCP 服务','MCP 服务','orders-mcp','package.json','{"name":"orders-mcp","version":"1.0.0","description":"订单数据查询服务"}']
]){
 await tap(title,p.locator('aside'));await tap('新增'+label)
 const zip=new ZipWriter(new Uint8ArrayWriter())
 await zip.add(path,new TextReader(content))
 await zip.add('scripts/main.py',new TextReader('# demo source'))
 const buffer=Buffer.from(await zip.close())
 await d.locator('input[type=file]').setInputFiles({name:name+'.zip',mimeType:'application/zip',buffer})
 await d.getByText(/基础检查通过/).waitFor()
 if(title==='MCP 服务')await d.screenshot({path:'mcp-package.png'})
 await tap('确认新增',d)
 await tap(name)
 await tap('源代码');await p.locator('main summary').first().click()
 await tap('scripts/main.py')
 await p.locator('main pre').filter({hasText:'demo source'}).waitFor()
 await tap('编辑产品')
 await tap('代码仓库',d)
 await d.getByPlaceholder('https://github.com/team/project').fill('https://github.com/example/'+name)
 await d.getByPlaceholder('完整的 Git 提交哈希').fill('b'.repeat(40))
 await tap('保存修改',d)
 await d.getByRole('alert').waitFor()
 await d.getByPlaceholder('1.0.0').fill('2.0.0')
 await tap('保存修改',d)
 await p.reload();await tap(title,p.locator('aside'));await tap(name)
 await tap('源代码');await p.getByLabel('查看版本').selectOption('1.0.0')
 const [download]=await Promise.all([p.waitForEvent('download'),tap('下载 ZIP')])
 assert(fs.readFileSync(await download.path()).equals(buffer))
 if(title==='MCP 服务')await p.screenshot({path:'source-history.png'})
 await tap('返回列表')
 console.log(title,'ok')
}
}finally{await b.close()}
