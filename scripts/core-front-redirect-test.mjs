// Regression test for Core mounted under /core on the portal host.
import assert from 'node:assert/strict'
import http from 'node:http'
import {once} from 'node:events'
import {spawn} from 'node:child_process'

const upstream=http.createServer((req,res)=>{
 const locations={
  '/main/api/prism/git/open':'https://git.example.test/main/_git/enter?pass=test&next=%2Fliangce%2Fmain',
  '/main/local':'/main/settings?next=/main/profile',
  '/main/external':'//git.example.test/main/_git/enter?pass=test',
 }
 if(locations[req.url]){res.writeHead(302,{Location:locations[req.url]});return res.end()}
 if(req.url==='/main/api/prism/admin/repos/discover'){
  res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify({items:[{path:'liangce/main',url:'http://127.0.0.1:13002/liangce/main'}]}))
 }
 res.writeHead(200,{'Content-Type':'text/html'});res.end('<a href="/main/settings">Settings</a>')
}).listen(0,'127.0.0.1')
await once(upstream,'listening')
const spare=http.createServer().listen(0,'127.0.0.1')
await once(spare,'listening')
const port=spare.address().port
await new Promise(resolve=>spare.close(resolve))
const front=spawn(process.execPath,['gateway/core-front.mjs'],{env:{...process.env,CORE_UPSTREAM_HOST:'127.0.0.1',CORE_UPSTREAM_PORT:String(upstream.address().port),CORE_FRONT_PORT:String(port)},stdio:'inherit'})
const get=path=>fetch(`http://127.0.0.1:${port}/core${path}`,{redirect:'manual'})
try{
 let ready=false
 for(let i=0;i<50;i++){
  try{await get('/main');ready=true;break}catch{await new Promise(r=>setTimeout(r,100))}
 }
 assert(ready,'Core front failed to start')
 assert.equal((await get('/main/api/prism/git/open')).headers.get('location'),'https://git.example.test/main/_git/enter?pass=test&next=%2Fliangce%2Fmain')
 assert.equal((await get('/main/local')).headers.get('location'),'/core/main/settings?next=/main/profile')
 assert.equal((await get('/main/external')).headers.get('location'),'//git.example.test/main/_git/enter?pass=test')
 assert.deepEqual(await (await get('/main/api/prism/admin/repos/discover')).json(),{items:[{path:'liangce/main',url:'http://127.0.0.1:13002/liangce/main'}]})
 assert.match(await (await get('/main')).text(),/href="\/core\/main\/settings"/)
 console.log('Core front redirect and repository paths passed')
}finally{
 front.kill();upstream.close()
}
