// Which products a repository holds, version order, repeatable packing, and WorkBuddy expert packages.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {discover,compareVersions,pack,unpack,tree,inspect,identify} from './server-zip.mjs'
const files=o=>Object.entries(o).map(([path,text])=>({path,content:Buffer.from(text)}))
const list=o=>discover(files(o)).map(p=>p.type+':'+p.path)
const skill='---\nname: a\ndescription: b\n---\nc'
assert.deepEqual(list({'README.md':'x','skills/README.md':'x','skills/a/SKILL.md':skill,'skills/a/x/y.py':'1','skills/_template/SKILL.md':skill,'experts/e/.codebuddy-plugin/plugin.json':'{}','experts/e/skills/z/SKILL.md':skill,'mcp/m/server.py':'1','.agents/skills/prism-dev/SKILL.md':skill,'docs/a/SKILL.md':skill}),['1:experts/e','3:mcp/m','2:skills/a'])
assert.deepEqual(list({'SKILL.md':skill,'skills/a/SKILL.md':skill}),['2:'])
assert.deepEqual(list({'.codebuddy-plugin/plugin.json':'{"expertType":"agent"}','skills/a/SKILL.md':skill}),['1:'])
assert.deepEqual(list({'.claude-plugin/plugin.json':'{"name":"bundle"}','skills/a/SKILL.md':skill}),['2:skills/a'])
assert.deepEqual(list({'package.json':'{"dependencies":{"@modelcontextprotocol/sdk":"1"}}','index.js':'1'}),['3:'])
assert.deepEqual(list({'package.json':'{"dependencies":{"react":"1"}}','AGENTS.md':'rules'}),[])
assert.deepEqual(['1.10.0','1.2.0','2.0','1.2.0-beta.2','1.2.0-beta.10'].sort(compareVersions),['1.2.0-beta.2','1.2.0-beta.10','1.2.0','1.10.0','2.0'])
assert.equal(compareVersions('1.0','1.0.0'),0)
const repo=files({'r/skills/a/SKILL.md':skill,'r/skills/a/b.py':'1'}),zip=await pack(repo)
const [found]=discover(await tree(zip))
assert.deepEqual(await pack(found.files),await unpack(zip,'skills/a'),'sync and manual reading must agree on the hash')
await assert.rejects(pack([{path:'l',content:Buffer.alloc(0),bad:true}]),/非法路径/)
const read=(o,name='x.zip')=>pack(files(o)).then(b=>inspect(new File([b],name),1))
const plugin={name:'price-keeper',version:'1.2.0',expertType:'agent',agentName:'price-keeper',displayName:{zh:'行情价管家',en:'P'},profession:{zh:'顾问'},displayDescription:{zh:'沉淀价格台账。'},defaultInitPrompt:{zh:'一'},avatar:'avatars/expert.png',skills:['./skills/k'],tags:[1,2,3],quickPrompts:[{zh:'一'},{zh:'二'},{zh:'三'}]}
const pkg=(extra={},more={})=>({'.codebuddy-plugin/plugin.json':JSON.stringify({...plugin,...extra}),'agents/price-keeper.md':'---\nname: price-keeper\n---\n正文','avatars/expert.png':'x','skills/k/SKILL.md':skill,'README.md':'# 别的',...more})
let info=await read(pkg())
assert.deepEqual([info.name,info.display,info.description,info.version,info.runtime,identify(1,info,'x'),info.notes],['行情价管家',true,'沉淀价格台账。','1.2.0','WorkBuddy','expert.price-keeper',[]])
info=await read(pkg({agentName:'other',tags:[]}));assert.equal(info.notes.length,2,info.notes.join())
info=await read(pkg({},{'agents/price-keeper.md':'---\nname: wrong\ntools: [Bash]\n---\nx'}));assert.equal(info.notes.length,2,info.notes.join())
// Experts installed on this machine, when there are any.
const dir=path.join(os.homedir(),'.workbuddy/plugins/cache/experts')
if(fs.existsSync(dir))for(const name of fs.readdirSync(dir))for(const v of fs.readdirSync(path.join(dir,name))){
 const base=path.join(dir,name,v)
 const all=fs.readdirSync(base,{recursive:true,withFileTypes:true}).filter(f=>f.isFile()).map(f=>path.join(f.parentPath,f.name)).filter(f=>!/[\\/]\.(in_use|downloaded_at)/.test(f)).map(f=>({path:path.relative(base,f).replaceAll('\\','/'),content:fs.readFileSync(f)}))
 assert.equal(discover(all)[0].type,1)
 const i=await inspect(new File([await pack(all)],name+'.zip'),1)
 console.log(i.name,'|',identify(1,i,name),'|',i.version,'|',i.runtime,'|',i.description.slice(0,24),'|',i.notes)
}
console.log('discover passed')
