import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {ZipWriter,TextReader,Uint8ArrayWriter} from '@zip.js/zip.js'
import assert from 'node:assert/strict'
let b=await chromium.launch({channel:'chrome'})
try{
let p=await b.newPage({viewport:{width:1440,height:940}})
p.setDefaultTimeout(6000)
p.on('pageerror',e=>console.log(e.message))
await p.goto(pathToFileURL('preview.html').href)
const tap=(s,r=p)=>r.getByRole('button',{name:s,exact:true}).first().click()
const d=p.getByRole('dialog'),side=p.locator('aside'),main=p.locator('main')
await tap('Skills 技能',side)
await tap('新增技能')
for(const v of ['1.0.0','2.0.0']){
 const zip=new ZipWriter(new Uint8ArrayWriter())
 await zip.add('SKILL.md',new TextReader('---\nname: sales-recap\ndescription: 按渠道整理本周销售数据，汇总订单及退货情况。\nmetadata:\n  version: "'+v+'"\n---\n# 周度销售复盘'))
 await zip.add('scripts/analysis.py',new TextReader('# demo source'))
 await zip.add(v==='1.0.0'?'old.txt':'new.txt',new TextReader('sample'))
 await d.locator('input[type=file]').setInputFiles({name:'sales-recap-'+v+'.zip',mimeType:'application/zip',buffer:Buffer.from(await zip.close())})
 await d.getByText(/基础检查通过/).waitFor()
 if(v==='1.0.0'){await d.locator('.found h3').filter({hasText:'sales-recap'}).waitFor();await tap('修改',d);await d.getByPlaceholder('输入技能名称').fill('周度销售复盘');await tap('确认新增');await tap('周度销售复盘');await p.screenshot({path:'product-detail.png'})}
 else await tap('保存修改')
 await tap('合规检查',main);await tap('开始检查');await p.getByText('通过',{exact:true}).waitFor()
 await tap('版本管理',p.locator('.devTabs'));await tap('发布 v'+v)
 await d.locator('input').fill('版本发布验证');await tap('确认发布')
 if(v==='1.0.0')await tap('新建版本')
}
await tap('版本对比')
await p.locator('.vhLines').waitFor()
assert.deepEqual(await p.locator('.vhCounts b').allTextContents(),['1','1','1','1'])
assert.equal(await p.locator('.vhLines [data-op="+"]').count(),1)
assert.equal(await p.locator('.vhLines [data-op="-"]').count(),1)
await p.screenshot({path:'version-lines.png'})
await tap('交换对比版本')
await p.locator('.vhLines [data-op="+"]').filter({hasText:'1.0.0'}).waitFor()
await tap('下一个文件')
await p.getByLabel('选择对比文件').selectOption('3')
await p.getByText('# demo source').first().waitFor()
await p.screenshot({path:'version-compare.png'})
await tap('版本列表')
await p.locator('.productPage button.row').last().click()
await tap('回滚至 v1.0.0');await d.locator('input').fill('回滚测试');await tap('确认回滚')
await tap('源代码',main);await main.locator('summary').first().click();await main.locator('pre').waitFor()
await tap('客户授权',main);await main.getByLabel('选择客户授权').selectOption({index:1});await tap('关联')
await tap('使用统计',main);await tap('操作日志',main)
await p.reload();await main.getByText(/回滚测试/).waitFor()
await tap('返回列表')
for(const s of ['代码仓库','合规检查','安装包管理','版本发布','系统设置']){
 await tap(s,side)
 if(s==='安装包管理')await Promise.all([p.waitForEvent('download'),tap('下载')])
 if(s==='版本发布')await p.screenshot({path:'dev-releases.png'})
}
await p.setViewportSize({width:390,height:810})
await tap('打开导航');await tap('代码仓库',side);await tap('周度销售复盘',main)
assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth))
console.log('dev passed')
}finally{await b.close()}
