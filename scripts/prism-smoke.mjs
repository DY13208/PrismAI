// Tests the console's interface and repositories in a temporary schema and Gitea organisation. Run from the project directory:
// docker compose run --rm --no-deps -T -v ./apps/core-app/server/routes:/routes:ro -v ./scripts:/scripts:ro core sh -c "cp -r /routes /app/dist/prismtest && cp /scripts/prism-smoke.mjs /app/dist/prismtest/ && cd /app/dist/prismtest && node prism-smoke.mjs"
import {readFile,readdir,writeFile} from 'node:fs/promises'
import {parse} from 'yaml'
import JSZip from 'jszip'
import knex from 'knex'
import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'
import {S3Client,DeleteObjectCommand} from '@aws-sdk/client-s3'
import {authenticationToken,userAdministrationServiceToken} from '@nocobase/app-plugin-authentication'
const cfg=parse(await readFile('/app/config.yml','utf8')).database.connections.main
cfg.password=process.env.DB_PASSWORD||cfg.password
const s='test_'+randomUUID().replaceAll('-','')
const db=knex({client:'pg',connection:{host:cfg.host,user:cfg.username,password:cfg.password,database:cfg.database}})
const client=new S3Client({region:'us-east-1',endpoint:'http://minio:9000',forcePathStyle:true,credentials:{accessKeyId:process.env.PRISM_KEY,secretAccessKey:process.env.PRISM_SECRET}})
const org='t'+s.slice(-12),here='/app/dist/prismtest/'
for(const f of await readdir(here))if(/^prism(-(?!smoke|storage|guardkit)\w+)*\.mjs$/.test(f))await writeFile(here+f.replace(/^prism/,'demo'),(await readFile(here+f,'utf8')).replaceAll('prism.',s+'.').replace("org='prism'","org='"+org+"'").replace(/'\.\/prism-(?!storage|guardkit)/g,"'./demo-"))
process.env.PRISM_GIT_URL='http://127.0.0.1:13002'
const {default:r}=await import(here+'demo.mjs')
const person={id:'u1',name:'冒烟',username:'smoke.'+s.slice(-10),email:s.slice(-10)+'@smoke.invalid',disabledAt:null,kind:'person'}
const users={get:async id=>id==='u1'?person:undefined,listPeople:async()=>({items:[person]}),list:async()=>({items:[person]})}
const app=r.createRouter({config:{get:()=>({connections:{main:cfg}})},container:{resolve:t=>t===userAdministrationServiceToken?users:t===authenticationToken?{required:()=>async(c,next)=>{c.set('auth',{user:{id:'test',name:'test'}});await next()},isScopedSession:()=>false}:{permissionSets:{getEffective:({principal})=>principal.id==='test'?[{key:'root'}]:[]}}}})
const hash=x=>createHash('sha256').update(x).digest('hex')
const files=new Set(),repos=new Set()
let revision=0
async function call(url,body,secret,status=200){
 const res=await app.request('/prism/'+(secret?'':'admin/')+url,{method:body?'POST':'GET',headers:{...(Buffer.isBuffer(body)?{'Content-Length':String(body.length)}:{}),'X-Prism':'1',authorization:'Bearer '+secret,'Content-Type':'application/json'},body:Buffer.isBuffer(body)?body:body?JSON.stringify(body):undefined})
 console.log(url,res.status)
 if(res.status!==status)throw Error((await res.text()).slice(0,140))
 if(url==='package')return Buffer.from(await res.arrayBuffer())
 return res.json()
}
async function change(op,b){
 const result=await call('change',{revision,op,...b})
 revision=result.revision
 return result
}
try{
 await db.raw((await readFile('/scripts/prism.sql','utf8')).replaceAll('prism',s).replace('SET LOCAL ROLE core;',''))
 await call('state')
 await change('customers',{rows:[{id:0,name:s,type:4},{id:1,name:s+'-2',type:4}]})
 for(const type of [1,2,3]){
 const zip=new JSZip()
 zip.file(['','AGENT.md','SKILL.md','server.js'][type],type===2?'---\nname: test\ndescription: '+s+'\n---\nHello':'# '+s)
 const bytes=await zip.generateAsync({type:'nodebuffer'})
 const h=hash(bytes);files.add(h)
 const res=await call('upload',bytes)
 assert.equal(res.hash,h)
 const id=type-1,identifier=s+type
 repos.add('product-'+hash(identifier).slice(0,20))
 const {product}=await change('product',{id,row:{type,id,identifier,name:s,customerIds:[0,1],version:'1.0.0',pack:{hash:h,file:'test.zip'},status:'草稿'}})
 assert(product.mirror.commit)
 const evaluation=await call('evaluation/'+id+'/1.0.0')
 assert.equal(evaluation.review.checks.length,5)
 assert.deepEqual((await call('state')).catalog.tools[id].customerIds,[0,1])
 await call('change',{revision,op:'product',id,row:{...product,customerIds:[99]}},'',400)
 await change('product',{id,row:{...product,customerIds:[1]}})
 assert.deepEqual((await call('state')).catalog.tools[id].customerIds,[1])
 await change('dev',{id,action:'scan',version:'1.0.0',text:'scan'})
 // Reading a repository fills the form: the skill's folder is found on its own, several are offered as choices.
 const repo={url:product.mirror.url,ref:'',commit:'',path:type===2?'':product.mirror.path}
 const got=await call('detect',{type,repo})
 assert.equal(got.commit,product.mirror.commit);assert.equal(got.ref,'main');assert.equal(got.path,product.mirror.path)
 assert.equal(got.info.name,type===2?'test':type===1?s:'product-'+hash(identifier).slice(0,20))
 if(type===2){
 assert.equal(got.info.description,s)
 const res=await fetch('http://gitea:3000/api/v1/repos/prism-bot/product-'+hash(identifier).slice(0,20)+'/contents/skills/other/SKILL.md',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Basic '+Buffer.from('prism-bot:'+process.env.PRISM_GIT_PASSWORD).toString('base64')},body:JSON.stringify({branch:'main',message:'second skill',content:Buffer.from('---\nname: other\ndescription: second\n---\nHello').toString('base64')})})
 assert.equal(res.status,201)
 assert.deepEqual((await call('detect',{type,repo})).choices,['skills/other',product.mirror.path])
 assert.equal((await call('detect',{type,repo:{...repo,path:'skills/other'}})).info.name,'other')
 await call('detect',{type,repo:{...repo,path:'missing'}},'',400)
 await call('detect',{type,repo:{...repo,url:'https://example.com/a/b'}},'',400)
 }
 await change('dev',{id,action:'release',version:'1.0.0',text:'release'})
 const {key,secret}=await change('license',{key:{c:0,plan:'体验版',paused:false,end:Date.now()+60000}})
 const req={product:identifier,ms:123,ok:true}
 await call('verify',req,secret,403)
 await change('dev',{id,action:'grants',grants:[key.id],text:'add'})
 await call('verify',req,secret)
 await call('report',req,secret)
 const issued=await JSZip.loadAsync(await call('package',req,secret))
 assert(issued.file('prism.dat')&&issued.file('prism.mjs'))
 const proof=JSON.parse(await issued.file('prism.json').async('string'))
 assert.equal(proof.license,key.id)
 assert(proof.ticket&&!JSON.stringify(proof).includes(secret))
 const version='1.0.0'
 for(const status of ['草稿','已停用','草稿']){
  const result=await change('dev',{id,action:'status',status,version})
  assert.equal(result.product.status,status)
  assert(!result.dev.active)
  assert.deepEqual(result.dev.grants,[key.id])
  await call('verify',req,secret,403)
  await call('guard/check',{ticket:proof.ticket},secret,403)
  if(status==='已停用')await call('change',{revision,op:'dev',id,action:'release',version,text:'release'},'',400)
 }
 await change('dev',{id,action:'release',version,text:'republish'})
 await call('guard/check',{ticket:proof.ticket},secret)
 await change('license',{key:{...key,paused:true}})
 await call('verify',req,secret,403)
 await change('license',{key:{...key,end:Date.now()-1}})
 await call('verify',req,secret,403)
 const permanent=(await change('license',{key:{...key,end:null}})).key
 assert.equal(permanent.end,null)
 assert.equal((await call('verify',req,secret)).expires,null)
 await call('guard/check',{ticket:proof.ticket},secret)
 await change('license',{key:{...permanent,paused:true}})
 await call('verify',req,secret,403)
 await call('guard/check',{ticket:proof.ticket},secret,403)
 await change('license',{key:permanent})
 await call('verify',req,secret)
 if(type===3){
 const linked=await change('product',{id:3,row:{type,id:3,identifier:s+'link',name:s,version:'1.0.0',repo:{...product.mirror,commit:'',ref:'main'},status:'草稿'}})
 files.add(linked.product.pack.hash)
 assert.equal(linked.product.repo.commit,product.mirror.commit)
 }
 }
 assert.equal((await call('logs')).length,3)
 // Following a development repository.
 const dev='sync-'+s.slice(-12),url='http://127.0.0.1:13002/prism-bot/'+dev
 repos.add(dev)
 const gitea=async(path,method,body)=>{const r=await fetch('http://gitea:3000/api/v1/'+path,{method,headers:{'Content-Type':'application/json',Authorization:'Basic '+Buffer.from('prism-bot:'+process.env.PRISM_GIT_PASSWORD).toString('base64')},body:body&&JSON.stringify(body)});assert(r.ok,path+' '+r.status);return r.json()}
 const shas={}
 const push=async o=>{const r=await gitea('repos/prism-bot/'+dev+'/contents','POST',{branch:'main',message:'push',files:Object.entries(o).map(([path,text])=>({path,operation:text===null?'delete':shas[path]?'update':'create',sha:shas[path],content:text===null?undefined:Buffer.from(text).toString('base64')}))});Object.keys(o).forEach((p,i)=>{if(o[p]===null)delete shas[p];else shas[p]=r.files[i].sha})}
 const skill=(v,more='')=>'---\nname: '+s.replace('_','-')+'\ndescription: d'+more+'\n'+(v?'metadata:\n  version: "'+v+'"\n':'')+'---\nHello'
 const states=list=>Object.fromEntries(list[0].data.items.map(i=>[i.path,i.state]))
 const products=async()=>{const st=await call('state');for(const t of st.catalog.tools)for(const v of [t,...t.history||[]])files.add(v.pack.hash);return st}
 await call('repos',{op:'add',url:'https://example.com/a/b'},'',400)
 await call('repos',{op:'add',url:url+'-missing'},'',404)
 await gitea('user/repos','POST',{name:dev,private:true,default_branch:'main'})
 let list=await call('repos',{op:'add',url})
 assert.match(list[0].data.error,/空的/)
 const {id}=list[0],sync=async()=>{const l=await call('repos',{op:'sync',id});await products();return l}
 await call('repos',{op:'add',url:url+'.git'},'',400)
 await push({'README.md':'x','skills/a/SKILL.md':skill('1.0.0'),'skills/_draft/SKILL.md':'x','experts/e/.codebuddy-plugin/plugin.json':JSON.stringify({name:'e-'+s.slice(-8),version:'1.0.0',displayName:{zh:'专家'+s.slice(-8)}}),'mcp/m/server.js':'// no version','mcp/bad/.env':'A=1'})
 list=await sync()
 assert.deepEqual(states(list),{'experts/e':'added','mcp/bad':'failed','mcp/m':'added','skills/a':'added'})
 assert(list[0].data.items.find(i=>i.path==='experts/e').notes.length>3)
 let st=await products()
 const a=()=>st.catalog.tools.find(t=>t.repo?.path==='skills/a')
 assert.equal(a().status,'草稿');assert.equal(st.dev[a().id].active,undefined);assert.equal(st.dev[a().id].tests['1.0.0'].result,'通过')
 assert.equal(st.revision,revision,'a sync leaves the page able to save')
 // The published version stays with customers until someone releases the next one.
 await change('dev',{id:a().id,action:'release',version:'1.0.0',text:'release'})
 await push({'skills/a/SKILL.md':skill('1.0.0','2'),'mcp/m/server.js':'// changed'})
 assert.deepEqual(states(await sync()),{'experts/e':'same','mcp/bad':'failed','mcp/m':'changed','skills/a':'changed'})
 await push({'skills/a/SKILL.md':skill('1.1.0','2')})
 assert.equal(states(await sync())['skills/a'],'updated')
 st=await products()
 assert.equal(a().version,'1.1.0');assert.equal(a().history.length,1);assert.equal(st.dev[a().id].active,'1.0.0')
 assert.equal(states(await sync())['skills/a'],'same')
 await push({'skills/a/SKILL.md':skill('1.0.0')})
 assert.equal(states(await sync())['skills/a'],'older')
 // A folder that takes another product's identifier, and one that has gone.
 await push({'skills/b/SKILL.md':skill('3.0.0'),'mcp/m/server.js':null})
 list=await sync()
 assert.equal(states(list)['skills/b'],'conflict');assert.equal(states(list)['mcp/m'],'gone')
 // A page loaded before a sync can still add a product, which is then numbered by the server.
 const file=[...files][1]
 const late=await change('product',{id:null,row:{type:2,id:null,identifier:s+'late',name:s+'late',version:'9.0.0',pack:{hash:file,file:'t.zip'},status:'草稿'}})
 repos.add('product-'+hash(s+'late').slice(0,20))
 assert.equal(late.product.id,(await products()).catalog.tools.length-1)
 // Two syncs at once do not add anything twice.
 await push({'skills/c/SKILL.md':skill('1.0.0').replace(s.replace('_','-'),'c-'+s.slice(-8))})
 await Promise.all([sync(),sync()])
 assert.equal((await products()).catalog.tools.filter(t=>t.repo?.path==='skills/c').length,1)
 assert.equal((await call('repos',{op:'remove',id})).length,0)
 assert((await products()).catalog.tools.some(t=>t.repo?.path==='skills/c'))
 // Creating a repository from the template and deciding who may push.
 // People come from Core, here from a stand-in; their Gitea account is made when they first need it.
 assert.deepEqual((await call('developers')).map(u=>u.id+u.account),['u1'+person.username])
 await call('repos',{op:'create',name:'Bad Name'},'',400)
 const made=await call('repos',{op:'create',name:'order-tools',description:'订单工具',members:[{id:'u1',name:'冒烟',permission:'write'},{id:'nobody-here',name:'nobody-here',permission:'read'}]})
 assert.equal(made.failed.length,1);assert.match(made.failed[0],/nobody-here/)
 assert.equal(made.url,'http://127.0.0.1:13002/'+org+'/order-tools')
 const [own]=made.list;assert.equal(own.data.managed,true);assert.match(own.data.error,/还没有/)
 const paths=async r=>(await gitea('repos/'+org+'/'+r+'/git/trees/main?recursive=true&per_page=1000')).tree.map(f=>f.path)
 const got=await paths('order-tools')
 for(const f of ['AGENTS.md','CLAUDE.md','skills/README.md','.codebuddy/skills/prism-dev/SKILL.md','.codebuddy/skills/prism-dev/scripts/check.mjs','.codebuddy/skills/prism-dev/references/license.md'])assert(got.includes(f),f)
 const readme=Buffer.from((await gitea('repos/'+org+'/order-tools/contents/README.md')).content,'base64').toString()
 assert(readme.startsWith('# order-tools')&&readme.includes('订单工具')&&!readme.includes('${'),readme.slice(0,60))
 await call('repos',{op:'create',name:'order-tools'},'',409)
 assert.deepEqual((await call('repos/'+own.id+'/members')).map(m=>m.id+m.account+m.permission),['u1'+person.username+'write'])
 assert.equal((await call('repos',{op:'member',id:own.id,person:'u1',permission:'read'}))[0].permission,'read')
 assert.equal((await call('repos',{op:'member',id:own.id,person:'u1',permission:null})).length,0)
 // The team's own changes to the template survive; outdated rules do not.
 const change1=async(path,text)=>{const f=await gitea('repos/'+org+'/template/contents/'+path);await gitea('repos/'+org+'/template/contents/'+path,'PUT',{sha:f.sha,branch:'main',message:'edit',content:Buffer.from(text).toString('base64')})}
 await change1('AGENTS.md','# team rules');await change1('.codebuddy/skills/prism-dev/SKILL.md','old')
 await call('repos',{op:'create',name:'second'})
 const text=async p=>Buffer.from((await gitea('repos/'+org+'/second/contents/'+p)).content,'base64').toString()
 assert.equal(await text('AGENTS.md'),'# team rules');assert.match(await text('.codebuddy/skills/prism-dev/SKILL.md'),/name: prism-dev/)
 console.log('Prism smoke passed')
}finally{
 for(const path of ['repos/'+org+'/order-tools','repos/'+org+'/second','repos/'+org+'/template','orgs/'+org])await fetch('http://gitea:3000/api/v1/'+path,{method:'DELETE',headers:{Authorization:'Basic '+Buffer.from('prism-bot:'+process.env.PRISM_GIT_PASSWORD).toString('base64')}}).then(r=>{if(r.status!==204)console.log('cleanup',path,r.status)})
 await fetch('http://gitea:3000/api/v1/admin/users/'+person.username+'?purge=true',{method:'DELETE',headers:{Authorization:'Basic '+Buffer.from('nbowner:'+process.env.PRISM_GIT_ADMIN_PASSWORD).toString('base64')}}).then(r=>{if(r.status!==204)console.log('cleanup',person.username,r.status)})
 for(const name of repos){
 const resp=await fetch('http://gitea:3000/api/v1/repos/prism-bot/'+name,{method:'DELETE',headers:{Authorization:'Basic '+Buffer.from('prism-bot:'+process.env.PRISM_GIT_PASSWORD).toString('base64')}})
 if(![204,404].includes(resp.status))console.log('cleanup',resp.status,name)
 }
 for(const h of files)await client.send(new DeleteObjectCommand({Bucket:'prism-packages',Key:h+'.zip'}))
 await db.raw('DROP SCHEMA IF EXISTS '+s+' CASCADE')
 await db.destroy()
}
process.exit(0)
