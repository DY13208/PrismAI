import assert from 'node:assert/strict'
import {memberRepoScope} from '../apps/core-app/server/routes/prism-repo-scope.mjs'

const home='http://127.0.0.1:13002'
const registered=[{id:1,url:home+'/Prism/Team-Tools',data:{items:[]}},{id:2,url:home+'/other/private',data:{items:[]}}]
const repos=[
 {full_name:'alice/my-private',private:true,default_branch:'main',permissions:{admin:true}},
 {full_name:'prism/team-tools',private:true,permissions:{push:true}},
 {full_name:'prism/template',private:true},
 {full_name:'prism-bot/product-123',private:true},
 {full_name:'invalid/path/extra'},
]
const pages=[]
const scope=await memberRepoScope({registered,gitHome:home,fetchPage:async page=>{pages.push(page);return repos}})
assert.deepEqual(pages,[1])
assert.deepEqual(scope.registered,[registered[0]],'only Gitea-visible registered repositories are returned')
assert.deepEqual(scope.items.map(r=>[r.path,r.permission]),[['alice/my-private','admin']],'personal private repositories are included and internal repositories hidden')
assert.equal(scope.more,false)
const full=Array.from({length:50},(_,i)=>({full_name:'alice/project-'+i}))
const paginated=await memberRepoScope({registered,gitHome:home,fetchPage:async page=>page===1?full:[{full_name:'alice/last'}]})
assert.equal(paginated.items.length,51)
assert.equal(paginated.more,false)
await assert.rejects(memberRepoScope({registered,gitHome:home,fetchPage:async()=>({error:'forbidden'})}),/列表格式无效/)
await assert.rejects(memberRepoScope({registered,gitHome:home,fetchPage:async()=>{throw Error('Gitea offline')}}),/Gitea offline/)
console.log('Prism member repository scope: passed')
