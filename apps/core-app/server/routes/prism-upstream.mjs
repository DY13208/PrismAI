const latest='2025-06-18'
const fail=text=>{throw Object.assign(Error(text),{public:true,status:502})}

/** The answer to request `id`, from a JSON body or an event stream; anything else the service sends is ignored. */
async function answer(res,id){
 const stream=(res.headers.get('content-type')||'').includes('text/event-stream')
 const text=new TextDecoder()
 let size=0,rest=''
 const pick=raw=>{
  let m
  try{m=JSON.parse(raw)}catch{return}
  return [m].flat().find(x=>x?.id===id&&('result' in x||'error' in x))
 }
 if(!res.body)fail('服务没有返回内容')
 for await(const part of res.body){
  if((size+=part.length)>8*1024*1024)fail('服务返回的内容超过 8 MB')
  rest+=text.decode(part,{stream:true})
  if(!stream)continue
  const events=rest.split(/\r?\n\r?\n/)
  rest=events.pop()
  for(const e of events){
   const hit=pick(e.split(/\r?\n/).filter(l=>l.startsWith('data:')).map(l=>l.slice(5).trimStart()).join('\n'))
   if(hit){res.body.cancel?.().catch(()=>{});return hit}
  }
 }
 return pick(stream?rest.split(/\r?\n/).filter(l=>l.startsWith('data:')).map(l=>l.slice(5).trimStart()).join('\n'):rest)||fail('服务没有按 MCP 协议回答')
}

/** A client for one MCP service over Streamable HTTP. It connects when first used and again when its session is gone. */
export function connect(url,headers={}){
 let session,version,ready,n=0
 async function send(body,wait){
  const res=await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(wait),body:JSON.stringify(body),headers:{...headers,'Content-Type':'application/json',Accept:'application/json, text/event-stream',...session?{'Mcp-Session-Id':session}:{},...version?{'MCP-Protocol-Version':version}:{}}}).catch(e=>fail(e.name==='TimeoutError'?'服务没有及时回答':'连接不上服务'))
  return res
 }
 async function ask(method,params,wait){
  const id=++n,res=await send({jsonrpc:'2.0',id,method,...params?{params}:{}},wait)
  if(!res.ok){
   res.body?.cancel().catch(()=>{})
   // The service has forgotten the session, so it has not run anything and may be asked again.
   if(res.status===404&&session)throw Object.assign(Error('session'),{again:true})
   fail(res.status===401||res.status===403?'服务拒绝访问，请核对请求头中的密钥':'服务返回了 '+res.status)
  }
  const m=await answer(res,id)
  if(m.error)throw Object.assign(Error(String(m.error.message||'服务返回了错误').slice(0,500)),{public:true,status:502})
  return {result:m.result,res}
 }
 const start=()=>ready??=(async()=>{
  session=version=undefined
  const {result,res}=await ask('initialize',{protocolVersion:latest,capabilities:{},clientInfo:{name:'prism',version:'1.0.0'}},20000)
  session=res.headers.get('mcp-session-id')||undefined
  version=result?.protocolVersion||latest
  await (await send({jsonrpc:'2.0',method:'notifications/initialized'},20000)).body?.cancel()
 })().catch(e=>{ready=undefined;throw e})
 async function run(method,params,wait){
  await start()
  try{return (await ask(method,params,wait)).result}
  catch(e){
   if(!e.again)throw e
   ready=undefined
   await start()
   return (await ask(method,params,wait)).result
  }
 }
 return {
  async tools(){
   const all=[]
   let cursor
   do{
    const r=await run('tools/list',cursor?{cursor}:{},20000)
    if(!Array.isArray(r?.tools))fail('服务没有返回工具列表')
    all.push(...r.tools);cursor=r.nextCursor
   }while(cursor&&all.length<200)
   return all.slice(0,200).filter(t=>typeof t?.name==='string'&&t.inputSchema?.type==='object').map(({name,title,description,inputSchema,outputSchema,annotations})=>({name,title,description,inputSchema,outputSchema,annotations}))
  },
  call:(name,args)=>run('tools/call',{name,arguments:args||{}},300000),
 }
}
