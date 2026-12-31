// The developer skill as downloaded: valid itself, its templates are recognised, and the checker compares versions.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {execFileSync,spawnSync} from 'node:child_process'
import devkit from '../apps/core-app/server/routes/prism-devkit.mjs'
import {inspect,unpack} from './server-zip.mjs'
const zip=Buffer.from(devkit,'base64'),info=await inspect(new File([zip],'prism-dev.zip'),2)
assert.equal(info.name,'prism-dev')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'prism-dev-'))
try{
 for(const f of await unpack(zip)){const to=path.join(dir,'kit',f.path);fs.mkdirSync(path.dirname(to),{recursive:true});fs.writeFileSync(to,f.content)}
 const repo=path.join(dir,'repo'),remote=path.join(dir,'remote.git'),kit=path.join(dir,'kit/prism-dev')
 const git=(...a)=>execFileSync('git',['-c','user.name=t','-c','user.email=t@t','-c','core.autocrlf=true',...a],{cwd:repo,stdio:'pipe'})
 const check=()=>{const r=spawnSync(process.execPath,[path.join(kit,'scripts/check.mjs')],{cwd:repo,encoding:'utf8'});return {code:r.status,out:r.stdout+r.stderr}}
 fs.mkdirSync(repo);execFileSync('git',['init','--bare','-q',remote])
 git('init','-q','-b','main')
 let r=check();assert.equal(r.code,1,r.out);assert.match(r.out,/没有找到/)
 for(const [from,to] of [['skill','skills/my-skill'],['expert','experts/my-expert'],['mcp','mcp/my-mcp']])fs.cpSync(path.join(kit,'templates',from),path.join(repo,to),{recursive:true})
 fs.renameSync(path.join(repo,'skills/my-skill/SKILL.template.md'),path.join(repo,'skills/my-skill/SKILL.md'))
 fs.writeFileSync(path.join(repo,'.gitignore'),'node_modules\n')
 fs.mkdirSync(path.join(repo,'mcp/my-mcp/node_modules'));fs.writeFileSync(path.join(repo,'mcp/my-mcp/node_modules/a.exe'),'x')
 r=check();console.log(r.out);assert.equal(r.code,0)
 for(const w of ['skill.my-skill','expert.my-expert','mcp.my-mcp','找不到头像文件'])assert(r.out.includes(w),w)
 // The checker compares the remote-tracking snapshot, not the transport.
 // Set that snapshot directly so this fixture also works in Windows sandboxes
 // where Git's MSYS child process cannot launch a local receive-pack.
 git('add','.');git('commit','-qm','a');git('remote','add','origin',remote);git('update-ref','refs/remotes/origin/main','HEAD');git('branch','--set-upstream-to=origin/main')
 r=check();assert.equal(r.code,0,r.out)
 const skill=path.join(repo,'skills/my-skill/SKILL.md'),text=fs.readFileSync(skill,'utf8')
 fs.writeFileSync(skill,text+'\n更多内容\n')
 r=check();assert.equal(r.code,1);assert.match(r.out,/版本号没有升高（已推送 1\.0\.0，当前 1\.0\.0）/)
 fs.writeFileSync(skill,(text+'\n更多内容\n').replace('"1.0.0"','"1.1.0"'))
 r=check();assert.equal(r.code,0,r.out)
 git('add','.');git('commit','-qm','b');git('update-ref','refs/remotes/origin/main','HEAD')
 fs.writeFileSync(skill,fs.readFileSync(skill,'utf8').replace('zh: 技能名称','zh: 订单技能'))
 r=check();assert.equal(r.code,1);assert.match(r.out,/版本号没有升高/)
 fs.writeFileSync(skill,fs.readFileSync(skill,'utf8').replace('"1.1.0"','"1.1.1"'))
 r=check();assert.equal(r.code,0,r.out);assert.match(r.out,/订单技能/);assert.match(r.out,/skill\.my-skill/)
 fs.writeFileSync(skill,fs.readFileSync(skill,'utf8').replace('name: my-skill','name: other-skill').replace('"1.1.1"','"1.1.2"'))
 r=check();assert.equal(r.code,1);assert.match(r.out,/技能名称由 my-skill 改成了 other-skill/)
 fs.writeFileSync(skill,fs.readFileSync(skill,'utf8').replace('name: other-skill','name: my-skill'))
 fs.writeFileSync(path.join(repo,'skills/my-skill/setup.exe'),Buffer.from([0x4d,0x5a,0x00,0xff]))
 fs.writeFileSync(path.join(repo,'skills/my-skill/installer.zip'),zip)
 fs.writeFileSync(path.join(repo,'skills/my-skill/.env.example'),'EXAMPLE=1')
 r=check();assert.equal(r.code,0,r.out)
 for(const warning of ['含可执行文件','含内嵌压缩包','可能含敏感配置'])assert(r.out.includes(warning),warning)
 if(process.argv.includes('--mcp')){
  // Starts the MCP template for real; downloads its dependencies.
  const mcp=path.join(repo,'mcp/my-mcp');fs.rmSync(path.join(mcp,'node_modules'),{recursive:true})
  execFileSync('npm',['install','--no-audit','--no-fund'],{cwd:mcp,shell:true,stdio:'pipe'})
  const input=[{jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'t',version:'1'}}},{jsonrpc:'2.0',method:'notifications/initialized'},{jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'echo',arguments:{text:'你好'}}}].map(m=>JSON.stringify(m)).join('\n')+'\n'
  const out=spawnSync(process.execPath,['index.js'],{cwd:mcp,input,encoding:'utf8',timeout:15000})
  assert.match(out.stdout,/你好/,out.stderr);console.log('mcp template answers')
 }
 console.log('devkit passed',zip.length)
}finally{fs.rmSync(dir,{recursive:true,force:true})}
