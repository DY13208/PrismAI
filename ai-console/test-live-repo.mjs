// Adds a skill from a Gitea address on the deployed page. Needs an empty module; clean up with prism-accept-clean.mjs.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const env=k=>fs.readFileSync('../.env','utf8').match(new RegExp('^'+k+'=(.*)$','m'))[1].trim()
const git=(path,method,body)=>fetch('http://127.0.0.1:13002/api/v1/'+path,{method,headers:{'Content-Type':'application/json',Authorization:'Basic '+Buffer.from('prism-bot:'+env('PRISM_GIT_PASSWORD')).toString('base64')},body:body&&JSON.stringify(body)})
const origin='http://127.0.0.1:13001/main',repo='acceptance-repo'
const b=await chromium.launch({channel:'chrome',args:['--no-proxy-server'],ignoreDefaultArgs:['--hide-scrollbars']})
const p=await b.newPage({viewport:{width:1366,height:760}})
try{
 p.setDefaultTimeout(20000)
 assert.equal((await git('user/repos','POST',{name:repo,private:true,auto_init:true,default_branch:'main'})).status,201)
 const file=(path,text)=>({operation:'create',path,content:Buffer.from(text).toString('base64')})
 const skill=(n,d)=>'---\nname: '+n+'\ndescription: '+d+'\nmetadata:\n  version: "1.3.0"\n---\n# '+n
 assert.equal((await git('repos/prism-bot/'+repo+'/contents','POST',{branch:'main',message:'demo',files:[file('skills/acceptance-skill/SKILL.md',skill('acceptance-skill','从仓库读取的验收技能。')),file('skills/acceptance-skill/run.py','1'),file('skills/other/SKILL.md',skill('other','另一个'))]})).status,201)
 await p.goto(origin+'/prism')
 await p.locator('input:not([type=password]):visible').first().fill('admin@core.local')
 await p.locator('input[type=password]').first().fill(env('CORE_PASSWORD'))
 await p.locator('input[type=password]').first().press('Enter')
 const f=p.frameLocator('iframe[data-prism-user]'),d=f.getByRole('dialog')
 await f.locator('.side').waitFor()
 const state=()=>p.evaluate(()=>fetch('/main/api/prism/admin/state',{headers:{'x-prism':'1'}}).then(r=>r.json()))
 assert.equal((await state()).catalog.tools.length,0,'module is not empty, stopping')
 const tap=(s,r=f)=>r.getByRole('button',{name:s,exact:true}).first().click()
 await tap('Skills 技能',f.locator('aside'));await tap('新增技能');await tap('代码仓库',d)
 const url=d.getByLabel('仓库地址')
 await url.fill('http://127.0.0.1:13002/prism-bot/missing-repo');await url.press('Enter')
 console.log('missing:',await d.getByRole('alert').first().innerText())
 await url.fill('http://127.0.0.1:13002/prism-bot/'+repo);await tap('读取',d)
 await d.locator('.repoChoices').waitFor();await p.waitForTimeout(300);await p.screenshot({path:'live-repo-choices.png'})
 await tap('skills/acceptance-skill',d);await d.locator('.found').waitFor()
 // A folder page's address goes straight to that skill.
 await url.fill('http://127.0.0.1:13002/prism-bot/'+repo+'/src/branch/main/skills/acceptance-skill');await url.press('Enter')
 await d.locator('.found').waitFor()
 const text=await d.locator('.found').innerText();for(const w of ['acceptance-skill','从仓库读取的验收技能。','1.3.0','Python'])assert(text.includes(w),w)
 await p.waitForTimeout(350);await p.screenshot({path:'live-repo-found.png'})
 await tap('确认新增',d);await d.waitFor({state:'hidden'})
 await p.reload();await f.locator('.side').waitFor()
 const [t]=(await state()).catalog.tools
 assert.equal(t.version,'1.3.0');assert.equal(t.repo.path,'skills/acceptance-skill');assert.match(t.repo.commit,/^[a-f0-9]{40}/);assert(t.pack.hash)
 // Editing without touching the source must keep working.
 await tap('Skills 技能',f.locator('aside'));await tap('acceptance-skill');await tap('编辑产品')
 await d.locator('textarea').fill('改过的说明');await tap('保存修改',d);await d.waitFor({state:'hidden'})
 await tap('编辑产品');await tap('读取',d);await d.getByRole('button',{name:'读取',exact:true}).waitFor();await tap('保存修改',d);await d.waitFor({state:'hidden'})
 console.log('live repo passed')
}catch(e){await p.screenshot({path:'live-fail.png'});throw e}
finally{console.log('temp repo removed',(await git('repos/prism-bot/'+repo,'DELETE')).status);await b.close()}
