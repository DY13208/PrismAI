import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'

const dir=mkdtempSync(join(tmpdir(),'prism-env-'))
const env=join(dir,'.env')
const setup=mode=>spawnSync(process.execPath,['deploy/setup-env.mjs',dir,mode])
const template=readFileSync('.env.example','utf8')
try{
 writeFileSync(join(dir,'.env.example'),template)
 writeFileSync(env,template.replace(/^SHARE_URL=.*$/m,'SHARE_URL=https://demo.example.org'))
 assert.equal(setup('existing').status,1)
 assert.equal(setup('new').status,0)
 const saved=readFileSync(env,'utf8')
 assert.match(saved,/^SHARE_URL=https:\/\/demo\.example\.org$/m)
 for(const [,key] of template.matchAll(/^(\w+)=自动生成\r?$/gm)){
  assert(new RegExp('^'+key+'=[a-f0-9]{32,64}$','m').test(saved),key)
 }
 assert.equal(setup('existing').status,0)
 assert.equal(readFileSync(env,'utf8')===saved,true)
 console.log('Fresh server settings and existing secret preservation passed')
}finally{rmSync(dir,{recursive:true,force:true})}
