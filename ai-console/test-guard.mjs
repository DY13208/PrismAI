// Tests packages with an authorization check the way a client uses them: node test-guard.mjs [path of another node]
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import {spawn,spawnSync} from 'node:child_process'
import {createInterface} from 'node:readline'
const at='http://127.0.0.1:8098',node=process.argv[2]||process.execPath,dir=fs.mkdtempSync(path.join(os.tmpdir(),'guard-test-'))
// A home and a temporary folder of its own, with spaces and Chinese characters as customers have them.
const home=path.join(dir,'张 三'),tmp=path.join(dir,'临时 文件');fs.mkdirSync(home);fs.mkdirSync(tmp)
const env={...process.env,USERPROFILE:home,HOME:home,TEMP:tmp,TMP:tmp,TMPDIR:tmp,PRISM_RECHECK:'1'}
let server
const up=async()=>{server=spawn(process.execPath,['guard/demo.mjs',path.join(dir,'包 裹')],{stdio:['ignore','pipe','inherit']});await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',()=>no(Error('port 8098 is in use')))})}
const down=()=>new Promise(r=>{server.removeAllListeners('exit');server.once('exit',r);server.kill()})
const flip=()=>fetch(at+'/switch',{method:'POST',redirect:'manual'})
const box=n=>path.join(dir,'包 裹',n)
const use=(...a)=>{const r=spawnSync(node,[path.join(box('prism-sample-quote'),'prism.mjs'),...a],{env,encoding:'utf8',cwd:home});return {code:r.status,text:r.stdout+r.stderr}}
const clean=()=>assert.deepEqual(fs.readdirSync(tmp),[],'left files behind')
let mcp
try{
 await up()
 // Nothing readable in the package except what the client needs.
 for(const n of ['prism-sample-quote','prism-sample-stock'])for(const f of fs.readdirSync(box(n))){const t=fs.readFileSync(path.join(box(n),f),'latin1');assert(!t.includes(Buffer.from('青石').toString('latin1'))&&!t.includes('sample_stock'),f)}
 assert.match(fs.readFileSync(path.join(box('prism-sample-quote'),'SKILL.md'),'utf8'),/^---\nname: prism-sample-quote\n/)
 await down();assert.match(use().text,/需要联网激活/)
 await up();let r=use();assert.equal(r.code,0);assert.match(r.text,/青石-7319[\s\S]*- references\/rules\.md/)
 assert.match(use('read','references/rules.md').text,/满 100 件打 9 折/);assert.equal(use('read','../prism.json').code,1)
 r=use('run','scripts/quote.mjs','10','100');assert.equal(r.text.trim(),'报价 900.00 元，折扣 0.9');clean()
 console.log('ok skill')
 // The service cannot be reached: it keeps working.
 await down();assert.equal(use().code,0);await up();console.log('ok unreachable')
 mcp=spawn(node,[path.join(box('prism-sample-stock'),'prism.mjs'),'start'],{env,stdio:['pipe','pipe','inherit']})
 const lines=createInterface({input:mcp.stdout})[Symbol.asyncIterator]();let id=0
 const ask=async(method,params)=>{mcp.stdin.write(JSON.stringify({jsonrpc:'2.0',id:++id,method,params})+'\n');const m=JSON.parse((await lines.next()).value);assert.equal(m.id,id);return m.result}
 const stock=()=>ask('tools/call',{name:'sample_stock',arguments:{sku:'A1'}})
 assert.equal((await ask('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'t',version:'1'}})).serverInfo.name,'prism-sample-stock')
 assert.equal((await ask('tools/list')).tools.length,1);assert.match((await stock()).content[0].text,/128 件/);console.log('ok mcp')
 // Stopped by the service: at once, also without a connection afterwards, and back when it is resumed.
 await flip();r=await stock();assert(r.isError);assert.match(r.content[0].text,/授权已停止/);r=use();assert.equal(r.code,1);assert.match(r.text,/授权已停止/);assert(!r.text.includes('青石'))
 const again=spawnSync(node,[path.join(box('prism-sample-stock'),'prism.mjs'),'start'],{env,encoding:'utf8',input:''});assert.equal(again.status,1)
 await flip();assert.match((await stock()).content[0].text,/128 件/);assert.equal(use().code,0)
 await flip();assert.equal(use().code,1);await down();assert.equal(use().code,1);console.log('ok stop, resume, stay stopped')
 mcp.stdin.end();await new Promise(r=>mcp.once('exit',r));mcp=null;clean()
 console.log('Guard passed on '+spawnSync(node,['-v'],{encoding:'utf8'}).stdout.trim())
}finally{mcp?.kill();server?.kill();await new Promise(r=>setTimeout(r,300));fs.rmSync(dir,{recursive:true,force:true})}
