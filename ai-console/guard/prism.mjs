// 棱镜授权检查。这个文件没有加密，欢迎查看。
// 只在使用时运行，只发送授权编号、产品标识和版本，不读取也不发送对话、文件或业务数据。
// 连不上授权服务时照常使用；只有服务方明确停止授权，才会停用。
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
 if(await ask()===false)quit(stopped)
 if(!fs.existsSync(saved))quit('第一次使用「'+info.name+'」需要联网激活，请检查网络后重试。')
 const b=fs.readFileSync(path.join(here,'prism.dat')),d=createDecipheriv('aes-256-gcm',Buffer.from(fs.readFileSync(saved,'utf8'),'base64url'),b.subarray(0,12))
 d.setAuthTag(b.subarray(12,28))
 try{return new Map(JSON.parse(brotliDecompressSync(Buffer.concat([d.update(b.subarray(28)),d.final()]))).map(([name,data])=>[name,Buffer.from(data,'base64')]))}
 catch{quit('「'+info.name+'」的文件不完整，请重新安装。')}
}
/** Programs need real files. They are removed again when the program ends. */
function unfold(files){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'prism-'))
 process.on('exit',()=>{try{fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100})}catch{}})
 for(const [name,data] of files){const to=path.join(dir,name);fs.mkdirSync(path.dirname(to),{recursive:true});fs.writeFileSync(to,data)}
 return dir
}
const programs={'.js':process.execPath,'.mjs':process.execPath,'.cjs':process.execPath,'.py':process.platform==='win32'?'python':'python3','.sh':'bash'}
function launch(files,file,args,stdio){
 const program=programs[path.extname(file)]
 if(!files.has(file)||!program)quit('不能运行：'+file)
 const child=spawn(program,[path.join(unfold(files),file),...args],{stdio,windowsHide:true})
 child.on('error',()=>quit('没有找到 '+program+'，请先安装。'))
 child.on('close',code=>process.exit(code??1))
 for(const s of ['SIGINT','SIGTERM'])process.on(s,()=>child.kill())
 return child
}

const [command,name='',...args]=process.argv.slice(2),file=name.replaceAll('\\','/').replace(/^\.\//,''),files=await unlock()
if(!command){
 console.log(files.get('SKILL.md').toString())
 const others=[...files.keys()].filter(f=>f!=='SKILL.md')
 if(others.length)console.log('\n---\n以上提到的文件都在授权包内，请用同一个 prism.mjs 打开：查看用 `read <文件>`，运行脚本用 `run <脚本> [参数]`。\n'+others.map(f=>'- '+f).join('\n'))
}else if(command==='read'){
 if(!files.has(file))quit('没有这个文件：'+file)
 process.stdout.write(files.get(file))
}else if(command==='run')launch(files,file,args,'inherit')
else if(command==='start'){
 const child=launch(files,info.start,[],['pipe','inherit','inherit'])
 let checked=Date.now(),off=false
 // The authorization is looked at again when a tool is used, at most once a minute. Nothing runs in between.
 for await(const line of createInterface({input:process.stdin})){
  let m
  try{m=JSON.parse(line)}catch{}
  if(m?.method==='tools/call'&&(off||Date.now()-checked>(Number(process.env.PRISM_RECHECK)||60000))){
   const answer=await ask();checked=Date.now()
   if(answer!==undefined)off=!answer
   if(off){process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:m.id,result:{content:[{type:'text',text:stopped}],isError:true}})+'\n');continue}
  }
  child.stdin.write(line+'\n')
 }
 child.stdin.end()
}else quit('未知命令：'+command)
