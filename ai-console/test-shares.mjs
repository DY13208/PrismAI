// Bundles, sharing and the customer page in a real browser, against the real server code in a temporary schema.
// Build first: node build.mjs --core
import {chromium} from 'playwright'
import {spawn} from 'node:child_process'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const at='http://127.0.0.1:8099',secret='pk_'+'k'.repeat(39)+'7Qx2'
const server=spawn('docker',['compose','run','--rm','--no-deps','-T','-p','127.0.0.1:8099:8099','-e','PRISM_SHARE_URL='+at,'-v','./apps/core-app/server/routes:/routes:ro','-v','./scripts:/scripts:ro','-v','./apps/core-app/client/pages/prism/console.txt:/console.txt:ro','core','sh','-c','cp -r /routes /app/dist/prismtest && cp /scripts/prism-share-smoke.mjs /app/dist/prismtest/ && node /app/dist/prismtest/prism-share-smoke.mjs --serve'],{cwd:'..',stdio:['ignore','pipe','inherit']})
await new Promise((ok,no)=>{server.stdout.on('data',d=>{process.stdout.write(d);if(String(d).includes('serving'))ok()});server.on('exit',c=>no(Error('server stopped '+c)))})
const b=await chromium.launch({channel:'chrome',args:['--no-proxy-server','--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']})
const errors=[]
const watch=p=>{p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/status of 40[0134]/.test(m.text()))errors.push(m.text())});return p}
const shot=async(p,name)=>{await p.waitForTimeout(500);await p.screenshot({path:'share-'+name+'.png'})}
/** What a customer's browser looks like: its own cookies. */
const guest=async(options={})=>watch(await (await b.newContext({viewport:{width:1366,height:900},acceptDownloads:true,permissions:['clipboard-read','clipboard-write'],...options})).newPage())
try{
 const p=await guest();await p.goto(at)
 const f=p.frameLocator('iframe'),side=f.locator('aside.side'),d=f.getByRole('dialog'),tap=(name,where=f)=>where.getByRole('button',{name,exact:true}).click()
 await tap('组合包',side);await f.getByRole('heading',{name:'还没有组合包'}).waitFor();await shot(p,'bundles-empty')
 await tap('新建组合包');await tap('创建',d);await d.getByText('请填写名称').waitFor()
 await d.getByLabel('名称').fill('财务自动化套装');await d.getByLabel('一句话介绍').fill('从对账到周报，一次装好')
 for(const n of ['财务对账助手','经营分析专家','订单查询'])await d.getByRole('checkbox',{name:n}).check()
 await d.getByLabel('财务对账助手的版本').selectOption('1.2.0');await shot(p,'bundle-edit');await tap('创建',d)
 await f.getByText('「财务对账助手」有新版本 v1.3.0').waitFor();await shot(p,'bundles')
 await tap('升级');await f.getByText('有新版本').waitFor({state:'hidden'});assert.equal(await f.locator('.shareName span').innerText(),'v1.1.0')
 console.log('bundle: create, pin, upgrade')

 // With a license.
 await tap('分享');await d.getByRole('radio',{name:/授权 key/}).check();await d.getByLabel('客户授权').selectOption({index:1})
 assert(await d.getByRole('radio',{name:'24 小时',exact:true}).isChecked())
 await d.getByText('创建时会一并开通').waitFor();await d.getByText('「订单查询」还没有连接在线服务').waitFor()
 const online=d.getByRole('checkbox',{name:/在线使用/}),files=d.getByRole('checkbox',{name:/^下载/});await online.uncheck();await files.uncheck()
 await tap('生成链接',d);await d.getByText('请至少选择一种使用方式').waitFor();await online.check();await files.check()
 await d.getByText('效果示例').click();await d.getByLabel('客户问').fill('这周的账对上了吗？');await d.getByLabel('AI 答').fill('核对了 1,284 笔，3 笔对不上，合计差 268.50 元。\n明细已经列在表格里。')
 await shot(p,'create-key');await tap('生成链接',d);await d.getByText('分享已创建').waitFor()
 const keyUrl=await d.locator('code').first().innerText();assert(keyUrl.startsWith(at+'/s/'));await d.getByText('只能在本机打开').waitFor();await tap('完成',d)
 // With a code.
 await tap('分享管理',side);await f.getByRole('cell',{name:'广州云帆电商有限公司'}).waitFor();await tap('创建分享')
 await d.getByLabel('分享内容').selectOption({label:'财务对账助手'});await d.getByRole('radio',{name:'5 次',exact:true}).check();await d.getByRole('radio',{name:'1 次',exact:true}).check();await d.getByLabel('备注').fill('展会试用')
 assert(await d.getByRole('radio',{name:'24 小时',exact:true}).isChecked())
 await d.getByRole('radio',{name:'永久',exact:true}).check()
 await shot(p,'create-code');await tap('生成链接',d);await d.getByText('提取码只显示这一次').waitFor()
 const [codeUrl,code]=await d.locator('code').allInnerTexts();await shot(p,'created');await tap('完成',d);await shot(p,'list')
 console.log('shares: key and code')

 const c=await guest();await c.goto(keyUrl);await c.getByRole('heading',{name:'财务自动化套装'}).waitFor();await c.waitForTimeout(900);await shot(c,'customer-locked')
 assert.equal(await c.title(),'财务自动化套装 · 棱镜')
 assert.equal(await c.getByText('评测报告').count(),0)
 await c.locator('.sculpture').waitFor()
 await c.getByRole('button',{name:'查看详情'}).click()
 await c.getByRole('dialog').getByText(/v1\.1\.0/).waitFor()
 await c.keyboard.press('Escape')
 assert.equal(await c.getByRole('dialog').count(),0)
 await c.getByRole('button',{name:'版本历史'}).click()
 await c.getByRole('button',{name:'版本对比'}).click()
 await c.getByText('请先解锁，再查看版本之间的文件变化。').waitFor()
 await c.getByRole('button',{name:'版本历史'}).click()
 const box=c.getByLabel('授权 key');await c.getByRole('button',{name:'解锁'}).click();await c.getByText('请粘贴授权 key').waitFor()
 await box.fill('pk_'+'z'.repeat(43));await box.press('Enter');await c.getByText('这个 key 不能打开此链接').waitFor()
 await box.fill(secret);await box.press('Enter');await c.getByText('已授权给广州云帆电商有限公司').waitFor();await c.waitForTimeout(1500);await shot(c,'customer-open')
 assert(!(await c.locator('body').innerText()).includes(secret));assert.equal(await c.getByText('换一个').count(),0)
 await c.getByRole('button',{name:'版本历史'}).click()
 await c.getByRole('button',{name:'版本对比'}).click()
 await c.locator('.vhCounts').waitFor()
 assert.deepEqual(await c.locator('.vhCounts b').allTextContents(),['0','0','1','1'])
 assert.equal(await c.locator('.vhLines,.prEval').count(),0)
 await c.getByRole('button',{name:'版本历史'}).click()
 const clip=()=>c.evaluate(()=>navigator.clipboard.readText())
 const copied=async()=>{await c.getByRole('button',{name:'复制配置'}).click();await c.getByText('已复制').waitFor();const text=(await clip()).replaceAll('\r','');await c.getByText('已复制').waitFor({state:'hidden'});return text},tab=name=>c.getByRole('button',{name,exact:true}).click()
 assert.deepEqual(JSON.parse(await copied()).mcpServers.prism,{type:'http',url:at+'/mcp',headers:{Authorization:'Bearer '+secret}});await c.getByText('包含 3 项').waitFor()
 await tab('Claude Code');assert((await copied()).startsWith('claude mcp add --transport http --scope user prism '+at+'/mcp '));await tab('Codex');assert((await copied()).includes('[mcp_servers.prism]\nurl = "'+at+'/mcp"'))
 await c.getByRole('button',{name:/装到你自己/}).click();await shot(c,'customer-download')
 await c.getByRole('button',{name:'复制给 AI 安装'}).click();for(let i=0;i<50&&!(await clip()).startsWith('请帮我安装');i++)await c.waitForTimeout(100)
 const prompt=await clip();assert(prompt.startsWith('请帮我安装')&&!prompt.includes('pk_'));assert.match(prompt,/下载地址（有效至 /);const zip=await fetch(/http\S+/.exec(prompt)[0]);assert.equal(zip.status,200);assert.equal(Buffer.from(await zip.arrayBuffer()).subarray(0,2).toString(),'PK')
 const save=async(act,name)=>{const [file]=await Promise.all([c.waitForEvent('download'),act()]);assert.equal(file.suggestedFilename(),name);assert.equal(fs.readFileSync(await file.path()).subarray(0,2).toString(),'PK')}
 await save(()=>c.getByRole('button',{name:'下载全部'}).click(),'财务自动化套装-1.1.0.zip')
 const folder=c.locator('.packFolder')
 const pickItem=async name=>{
  const toggle=folder.getByRole('button',{name:/folder$/i})
  if(await toggle.getAttribute('aria-expanded')==='false')await toggle.click()
  await folder.locator('.folder-item').filter({hasText:name}).click()
 }
 await save(()=>pickItem('经营分析专家'),'经营分析专家-2.0.0.zip')
 await save(()=>pickItem('订单查询'),'订单查询-1.1.0.zip');await c.screenshot({path:'share-customer-full.png',fullPage:true})
 // A refresh stays open, but the key was only in the tab.
 await c.reload();await c.getByText('已授权给广州云帆电商有限公司').waitFor();await c.getByText('换成完整的 key').waitFor();assert((await copied()).includes('Bearer 你的授权 key'))
 console.log('customer: unlock, copy, download, refresh')

 const m=await guest({viewport:{width:390,height:844}});await m.goto(codeUrl)
 await m.getByRole('button',{name:'查看详情'}).click()
 await m.getByRole('button',{name:'关闭详情'}).click()
 await m.getByLabel('提取码').fill(code.toLowerCase());await m.getByText('还可以下载 1 次').waitFor()
 await m.getByRole('button',{name:'复制给 AI 安装'}).click()
 for(let i=0;i<50&&!(await m.evaluate(()=>navigator.clipboard.readText())).includes('下载地址（永久有效）');i++)await m.waitForTimeout(100)
 assert.match(await m.evaluate(()=>navigator.clipboard.readText()),/下载地址（永久有效）/)
 await m.waitForTimeout(1500);await shot(m,'customer-phone');assert(await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await Promise.all([m.waitForEvent('download'),m.getByRole('button',{name:'下载 ZIP'}).click()]);await m.getByText('下载次数已用完，需要再次下载').waitFor();assert(await m.getByRole('button',{name:'下载 ZIP'}).isDisabled())
 const w=await guest();await w.goto(codeUrl);await w.getByRole('heading',{name:'下载次数已用完'}).waitFor();await w.goto(at+'/s/zzzzzzzzzz');await w.getByRole('heading',{name:'链接不存在'}).waitFor()

 // Managing it.
 const row=f.getByRole('row',{name:/展会试用/});await tap('管理',row);await d.getByText('用提取码解锁').waitFor();await d.getByText('次数用完').waitFor();await shot(p,'detail')
 await tap('增加 5 次',d);await d.getByText('最多 6 次').waitFor();await tap('更换提取码',d);await tap('确认更换',d);await d.getByText('旧的提取码已失效').waitFor()
 const fresh=(await d.locator('code').allInnerTexts())[1];assert.notEqual(fresh,code);await m.reload();await m.getByLabel('提取码').fill(code);const badCode=m.getByRole('alert').filter({hasText:'提取码不正确'});await badCode.waitFor();await badCode.waitFor({state:'hidden'})
 await m.getByLabel('提取码').fill(fresh);await m.getByText('还可以下载 5 次').waitFor()
 await tap('停用分享',d);await d.getByText('已停用').waitFor();await m.getByRole('button',{name:'下载 ZIP'}).click();await m.getByRole('heading',{name:'这个分享已停用'}).waitFor()
 await d.getByRole('button',{name:'关闭'}).click();await f.getByLabel('搜索分享').fill('云帆');assert.equal(await f.getByRole('row').count(),2)
 // Pausing the license in the console closes the customer's page. The grant made while sharing must not block this save.
 await f.getByRole('row',{name:/云帆/}).getByRole('button',{name:'管理'}).click();await tap('到授权管理暂停 key',d);await tap('管理',f.getByRole('row',{name:/云帆/}));await tap('暂停授权',d);await d.getByRole('button',{name:'恢复授权'}).waitFor()
 await c.reload();await c.getByRole('heading',{name:'这个授权已暂停'}).waitFor();await shot(c,'customer-paused')
 console.log('manage: more, replace, stop, pause')
 await p.keyboard.press('Escape');await p.setViewportSize({width:390,height:844});await f.getByRole('button',{name:'打开导航'}).click();await tap('组合包',f.locator('aside.side'));await f.getByRole('heading',{name:'财务自动化套装'}).waitFor();await shot(p,'bundles-phone')
 assert.deepEqual(errors,[]);console.log('Share UI passed')
}catch(e){console.log(errors);for(const [i,x] of b.contexts().entries())await x.pages()[0]?.screenshot({path:'share-fail'+i+'.png'}).catch(()=>{});process.exitCode=1;console.log(e)}
finally{await b.close();await fetch(at+'/stop').catch(()=>{});await new Promise(r=>server.once('exit',r))}
process.exit()
