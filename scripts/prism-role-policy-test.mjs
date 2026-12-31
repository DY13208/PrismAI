import assert from 'node:assert/strict'
import {canPrismRequest} from '../apps/core-app/server/routes/prism-role-policy.mjs'
const allowed=(role,method,operation)=>canPrismRequest(role,method,'/api/prism/admin/'+operation)
for(const path of ['state','logs','repos','repos/discover','shares','evaluation/1/1.0.0','shares/id/log','services','devkit']){
 assert.equal(allowed('member','GET',path),true,path)
 assert.equal(allowed('member','POST',path),false,path)
}
for(const path of ['accounts','certs','health','mcp-tokens','zip/hash','repos/1/members','change','share','upload','detect','developers','unknown']){
 assert.equal(allowed('member','GET',path),false,path)
 assert.equal(allowed('member','POST',path),false,path)
}
assert.equal(allowed('admin','GET','accounts'),true)
assert.equal(allowed('admin','POST','accounts'),false)
assert.equal(allowed('admin','GET','certs'),false)
assert.equal(allowed('admin','POST','mcp-tokens'),false)
assert.equal(allowed('admin','POST','change'),true)
assert.equal(allowed('root','POST','accounts'),true)
assert.equal(allowed(undefined,'GET','state'),false)
console.log('Prism role policy: passed')
