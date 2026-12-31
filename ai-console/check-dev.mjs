// Source of prism-dev/scripts/check.mjs: what the platform would read from a development repository, before pushing.
import fs from 'node:fs'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {discover,pack,tree,inspect,identify,validVersion,compareVersions} from './server-zip.mjs'
const labels=['','专家','技能','MCP']
const root=path.resolve(process.argv[2]||'.')
const git=(...args)=>execFileSync('git',['-c','core.quotepath=off',...args],{cwd:root,stdio:['ignore','pipe','ignore'],maxBuffer:256*1024*1024})
const attempt=fn=>{try{return fn()}catch{return undefined}}
const lines=b=>b.toString('utf8').split('\0').filter(Boolean)
const top=attempt(()=>git('rev-parse','--show-toplevel').toString().trim())
if(top&&fs.realpathSync.native(top)!==fs.realpathSync.native(root)){console.error('请在仓库根目录运行：'+top);process.exit(2)}
function walk(dir,base=''){
 return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>['.git','node_modules','.venv','__pycache__'].includes(e.name)?[]:e.isDirectory()?walk(path.join(dir,e.name),base+e.name+'/'):[base+e.name])
}
// Ignored files never reach the platform, so only what Git would push is read.
const names=top?[...new Set(lines(git('ls-files','-z','-co','--exclude-standard')))].filter(f=>fs.lstatSync(path.join(root,f),{throwIfNoEntry:false})):walk(root)
const files=names.map(f=>{
 const full=path.join(root,f),link=!fs.lstatSync(full).isFile()
 return {path:f,content:link?Buffer.alloc(0):fs.readFileSync(full),bad:link}
})
const found=discover(files)
if(!found.length){console.error('没有找到技能、专家或 MCP。请按 skills/<名称>/、experts/<名称>/、mcp/<名称>/ 放置。');process.exit(1)}
// What the server already has, so that a change without a higher version is caught here and not after the push.
const upstream=top&&attempt(()=>git('rev-parse','--abbrev-ref','@{u}').toString().trim())
const pushed=upstream?discover(await tree(git('archive','--format=zip','--prefix=x/','@{u}'))):[]
const read=async p=>inspect(new File([await pack(p.files)],(p.path.split('/').pop()||path.basename(root))+'.zip'),p.type)
let failed=0
const ids=new Map()
for(const p of found){
 const where=p.path||'仓库根目录'
 try{
  const info=await read(p),id=identify(p.type,info,p.path.split('/').pop()||path.basename(root))
  const problems=[],notes=[...info.notes||[]]
  if(!id)problems.push('无法生成产品标识，请使用英文文件夹名')
  if(ids.has(id))problems.push('标识与 '+ids.get(id)+' 重复');ids.set(id,where)
  if(info.version&&!validVersion(info.version))problems.push('版本号格式不对：'+info.version)
  if(!info.version)notes.push('没有版本号，首次按 1.0.0 登记，之后的改动无法同步')
  if(!info.description)notes.push('没有读到说明')
  const before=pushed.find(o=>o.type===p.type&&o.path===p.path)
  if(before){
   const spec=p.path||'.'
   const changed=git('diff','--name-only','@{u}','--',spec).length||git('ls-files','-o','--exclude-standard','--',spec).length
   const old=await read(before).catch(()=>null)
   if(changed&&old){
    if(p.type===2&&(old.slug||old.name)!==(info.slug||info.name))problems.push('技能名称由 '+(old.slug||old.name)+' 改成了 '+(info.slug||info.name)+'，平台会拒绝。请放到新的文件夹作为新技能')
    if(old.version&&(!info.version||compareVersions(info.version,old.version)<=0))problems.push('内容有变化，但版本号没有升高（已推送 '+old.version+'，当前 '+(info.version||'无')+'）')
   }
  }
  console.log((problems.length?'✗ ':'✓ ')+labels[p.type]+'  '+info.name+'  v'+(info.version||'1.0.0（默认）')+'  '+id+'\n    '+where+' · '+info.files+' 个文件')
  for(const n of problems)console.log('    ✗ '+n)
  for(const n of notes)console.log('    ! '+n)
  if(problems.length)failed++
 }catch(e){failed++;console.log('✗ '+labels[p.type]+'  '+where+'\n    ✗ '+e.message)}
}
console.log('\n'+(failed?failed+' 项需要修正，修正后重新检查。':'共 '+found.length+' 项，平台可以识别。'+(upstream?'':'尚未设置上游分支，没有比较版本号。')))
process.exit(failed?1:0)
