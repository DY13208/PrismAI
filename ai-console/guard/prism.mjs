// 棱镜授权检查。这个文件没有加密，欢迎查看。
// 正式包每次校验并上报结果，不发送对话或文件。
// 无 ticket 的演示包保留离线模式。
//
//   node prism.mjs                    显示技能正文
//   node prism.mjs read <文件>        显示包内的其他文件
//   node prism.mjs run <脚本> [参数]  运行包内的脚本
//   node prism.mjs start              启动 MCP
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {createDecipheriv,createHash} from 'node:crypto'
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {brotliDecompressSync} from 'node:zlib'

const here=import.meta.dirname
const info=JSON.parse(fs.readFileSync(path.join(here,'prism.json'),'utf8'))
const saved=path.join(os.homedir(),'.prism',createHash('sha256').update(info.license+' '+info.product+' '+info.version).digest('hex').slice(0,24))
const stopped='「'+info.name+'」的授权已停止，请联系服务方。'
const quit=text=>{console.error(text);process.exit(1)}

/** true or false is the answer of the service; undefined means that there was none. */
async function ask(){
 try{
  const r=await fetch(info.server,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({license:info.license,product:info.product,version:info.version}),signal:AbortSignal.timeout(5000)})
  const b=await r.json()
  if(b.active===true&&/^[\w-]{43}$/.test(b.key)){
   fs.mkdirSync(path.dirname(saved),{recursive:true});fs.writeFileSync(saved,b.key,{mode:0o600})
   return true
  }
  if(b.active===false){fs.rmSync(saved,{force:true});return false}
 }catch{}
}
async function unlock(){
 if(info.ticket){
  const result=await authorize(info)
  if(result.error)quit(result.error)
  return decode(result.key)
 }
 if(await ask()===false)quit(stopped)
 if(!fs.existsSync(saved))quit('第一次使用「'+info.name+'」需要联网激活，请检查网络后重试。')
 return decode(fs.readFileSync(saved,'utf8'))
}
function decode(key){
 const b=fs.readFileSync(path.join(here,'prism.dat')),d=createDecipheriv('aes-256-gcm',Buffer.from(key,'base64url'),b.subarray(0,12))
 d.setAuthTag(b.subarray(12,28))
 try{return new Map(JSON.parse(brotliDecompressSync(Buffer.concat([d.update(b.subarray(28)),d.final()]))).map(([name,data])=>[name,Buffer.from(data,'base64')]))}
 catch{quit('「'+info.name+'」的文件不完整，请重新安装。')}
}
/** Programs need real files. They are removed again when the program ends. */
function unfold(files){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'prism-'))
 process.on('exit',()=>{try{fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100})}catch{}})
 for(const [name,data] of files){const to=path.resolve(dir,name);if(!to.startsWith(dir+path.sep))quit('文件路径无效');fs.mkdirSync(path.dirname(to),{recursive:true});fs.writeFileSync(to,data)}
 return dir
}
const programs={'.js':process.execPath,'.mjs':process.execPath,'.cjs':process.execPath,'.py':process.platform==='win32'?'python':'python3','.sh':'bash'}
const reports=new Set()
function launch(files,file,args,stdio){
 const program=programs[path.extname(file)]
 if(!files.has(file)||!program)quit('不能运行：'+file)
 const dir=unfold(files)
 const child=spawn(program,[path.join(dir,file),...args],{stdio,windowsHide:true,cwd:dir})
 child.on('error',()=>console.error('没有找到 '+program+'，请先安装。'))
 child.on('close',async code=>{
  if(command==='run')await report(info,began,code===0)
  await Promise.allSettled([...reports])
  process.exit(code===0?0:1)
 })
 for(const s of ['SIGINT','SIGTERM'])process.on(s,()=>child.kill())
 return child
}

const [command,name='',...args]=process.argv.slice(2),file=name.replaceAll('\\','/').replace(/^\.\//,''),files=await unlock(),began=Date.now()
if(!command){
 const main=info.main||'SKILL.md'
 if(!files.has(main))quit('请使用 start 启动 MCP。')
 console.log(files.get(main).toString())
 const others=[...files.keys()].filter(f=>f!==main)
 await report(info,began,true)
 if(others.length)console.log('\n---\n以上提到的文件都在授权包内，请用同一个 prism.mjs 打开：查看用 `read <文件>`，运行脚本用 `run <脚本> [参数]`。\n'+others.map(f=>'- '+f).join('\n'))
}else if(command==='read'){
 if(!files.has(file))quit('没有这个文件：'+file)
 process.stdout.write(files.get(file))
}else if(command==='run')launch(files,file,args,'inherit')
else if(command==='start'){
 const child=launch(files,info.start,[],['pipe','pipe','inherit'])
 const pending=new Map()
 createInterface({input:child.stdout}).on('line',line=>{
  process.stdout.write(line+'\n')
  let msg
  try{msg=JSON.parse(line)}catch{return}
  if(msg.method||!pending.has(msg.id))return
  const from=pending.get(msg.id)
  pending.delete(msg.id)
  const job=report(info,from,!msg.error&&!msg.result?.isError)
  reports.add(job);job.finally(()=>reports.delete(job))
 })
 let checked=Date.now(),off=false
 // The authorization is looked at again when a tool is used, at most once a minute. Nothing runs in between.
 for await(const line of createInterface({input:process.stdin})){
  let m
  try{m=JSON.parse(line)}catch{}
  if(info.ticket&&m?.method==='tools/call'){
   const decision=await authorize(info)
   if(decision.error){process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:m.id,result:{content:[{type:'text',text:decision.error}],isError:true}})+'\n');continue}
   pending.set(m.id,Date.now())
  }else if(m?.method==='tools/call'&&(off||Date.now()-checked>(Number(process.env.PRISM_RECHECK)||60000))){
   const answer=await ask();checked=Date.now()
   if(answer!==undefined)off=!answer
   if(off){process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:m.id,result:{content:[{type:'text',text:stopped}],isError:true}})+'\n');continue}
  }
  child.stdin.write(line+'\n')
 }
 child.stdin.end()
}else quit('未知命令：'+command)

// 正式包只在内存中使用本次校验返回的密钥。运行结果只包括状态、耗时和随机任务编号。
import {randomUUID} from 'node:crypto'
export async function authorize(info){
 try{
  const r=await fetch(info.server,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticket:info.ticket}),signal:AbortSignal.timeout(8000)})
  const result=await r.json()
  if(r.status===403&&result.active===false)return {error:'「'+info.name+'」的授权已停止，请联系服务方。'}
  if(r.ok&&result.active===true&&/^[\w-]{43}$/.test(result.key))return {key:result.key}
 }catch{}
 return {error:'无法确认授权，请检查网络和授权服务后重试。'}
}
export async function report(info,from,ok){
 if(!info.ticket)return
 try{
  const r=await fetch(new URL('report',info.server),{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(3500),
   body:JSON.stringify({ticket:info.ticket,task:randomUUID(),ms:Math.max(0,Math.min(86400000,Date.now()-from)),ok})})
  if(!r.ok)throw Error()
 }catch{console.error('棱镜运行记录未送达。')}
}
