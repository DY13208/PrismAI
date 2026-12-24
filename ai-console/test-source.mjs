import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {ZipWriter,TextReader,Uint8ArrayWriter} from '@zip.js/zip.js'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import Excel from 'exceljs'
import {Uint8ArrayReader} from '@zip.js/zip.js'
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
 await zip.add('scripts/utils/read.py',new TextReader('print(42)'))
 await zip.add('scripts/main.py',new TextReader('# demo source'))
 if(label==='技能'){
  const book=new Excel.Workbook()
  book.addWorksheet('订单').addRows([['订单号','商品名称','数量'],['001','样品',2]])
  book.addWorksheet('说明').addRow(['核对订单'])
  await zip.add('references/订单信息模板.xlsx',new Uint8ArrayReader(await book.xlsx.writeBuffer()))
 }
 const buffer=Buffer.from(await zip.close())
 await d.locator('input[type=file]').setInputFiles({name:name+'.zip',mimeType:'application/zip',buffer})
 await d.getByText(/基础检查通过/).waitFor()
 if(title==='MCP 服务')await d.screenshot({path:'mcp-package.png'})
 await tap('确认新增',d)
 await tap(name)
 await tap('源代码');await p.locator('.ft-list button').first().waitFor()
 assert.equal(await p.locator('.ft-header b').innerText(),'文件目录')
 assert.equal(await p.locator('.ft-preview').count(),0)
 if(label==='技能'){
  await tap('订单信息模板.xlsx')
  await p.getByText('商品名称',{exact:true}).waitFor()
  await tap('说明',p.locator('.ft-sheets'));await p.getByText('核对订单').waitFor()
  await tap('返回文件树')
 }
 await tap('scripts');assert.equal(await p.locator('.ft-children[inert]').count(),1)
 await tap('scripts');await tap('read.py')
 await p.getByText('print(42)').waitFor();await tap('返回文件树')
 assert.match(await p.locator('.ft-list [aria-current=true]').innerText(),/read.py/)
 await tap('main.py')
 await p.locator('main pre').filter({hasText:'demo source'}).waitFor()
 await tap('返回文件树');await tap(path)
 if(path==='SKILL.md'){
  await p.locator('.ft-doc h1').getByText('商品分析').waitFor();await tap('原文')
 }
 assert.equal(await p.locator('.ft-preview pre').textContent(),content)
 await tap('返回文件树')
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
 await tap('main.py')
 await p.locator('.ft-preview pre').filter({hasText:'demo source'}).waitFor()
 await p.getByLabel('查看版本').selectOption('2.0.0')
 assert.equal(await p.locator('.ft-preview').count(),0)
 await p.getByLabel('查看版本').selectOption('1.0.0')
 await p.locator('.ft-list').getByRole('button',{name:'scripts',expanded:true}).waitFor()
 const [download]=await Promise.all([p.waitForEvent('download'),tap('下载压缩包')])
 assert(fs.readFileSync(await download.path()).equals(buffer))
 if(title==='MCP 服务')await p.screenshot({path:'source-history.png'})
 await tap('返回列表')
 console.log(title,'ok')
}
}finally{await b.close()}
