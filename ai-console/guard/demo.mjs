// A sample skill and MCP with a switch for their authorization, to try in an AI client: node guard/demo.mjs [folder]
// Serves the switch on http://127.0.0.1:8098. Nothing here touches the platform.
import fs from 'node:fs'
import path from 'node:path'
import {createServer} from 'node:http'
import {pack} from '../server-zip.mjs'
import {keyFor,lock} from './lock.mjs'
const at='http://127.0.0.1:8098',master='sample-only',license='sample',version='1.0.0',out=path.resolve(process.argv[2]||'guard-sample')
const file=(path,content)=>({path,content:Buffer.from(content)})
const skill=[
 file('SKILL.md','---\nname: prism-sample-quote\ndescription: 棱镜授权样品。用户要求“样品报价”时使用，按内部规则计算报价。\n---\n\n# 样品报价\n\n1. 先看 `references/rules.md` 里的折扣规则。\n2. 运行 `scripts/quote.mjs <单价> <数量>` 得到报价。\n3. 回复报价，并写上暗号「青石-7319」，证明读到了正文。\n'),
 file('references/rules.md','# 折扣规则\n\n满 100 件打 9 折，满 500 件打 8 折。\n'),
 file('scripts/quote.mjs','const [price,n]=process.argv.slice(2).map(Number)\nconst off=n>=500?0.8:n>=100?0.9:1\nconsole.log(`报价 ${(price*n*off).toFixed(2)} 元，折扣 ${off}`)\n'),
]
const mcp=[file('index.mjs',`import {createInterface} from 'node:readline'
const send=(id,result)=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',id,result})+'\\n')
for await(const line of createInterface({input:process.stdin})){
 const {id,method,params}=JSON.parse(line)
 if(method==='initialize')send(id,{protocolVersion:params.protocolVersion,capabilities:{tools:{}},serverInfo:{name:'prism-sample-stock',version:'1.0.0'}})
 else if(method==='tools/list')send(id,{tools:[{name:'sample_stock',description:'棱镜授权样品：查询样品库存',inputSchema:{type:'object',properties:{sku:{type:'string',description:'商品编码'}},required:['sku']}}]})
 else if(method==='tools/call')send(id,{content:[{type:'text',text:params.arguments.sku+' 的样品库存是 128 件'}]})
 else if(id!==undefined)send(id,{})
}
`)]
const runtime=fs.readFileSync(new URL('prism.mjs',import.meta.url)),common={runtime,master,license,version,server:at+'/check'}
const made=[['prism-sample-quote',lock({...common,files:skill,product:'skill.prism-sample-quote',name:'样品报价'})],['prism-sample-stock',lock({...common,files:mcp,product:'mcp.prism-sample-stock',name:'样品库存',start:'index.mjs'})]]
for(const [name,files] of made){
 fs.rmSync(path.join(out,name),{recursive:true,force:true})
 for(const f of files){const to=path.join(out,name,f.path);fs.mkdirSync(path.dirname(to),{recursive:true});fs.writeFileSync(to,f.content)}
 fs.writeFileSync(path.join(out,name+'.zip'),await pack(files.map(f=>({...f,path:name+'/'+f.path}))))
}
let active=true,asked=0
const page=()=>`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>授权开关</title><style>body{font:16px/1.7 "Microsoft YaHei UI",sans-serif;max-width:520px;margin:14vh auto;padding:0 24px;color:#101114}h1{font-size:30px;margin:0 0 6px}p{color:#5d6068;margin:0 0 26px}button{font:inherit;font-weight:600;border:0;border-radius:10px;padding:11px 22px;background:#101114;color:#fff;cursor:pointer}</style><h1>${active?'授权已开启':'授权已关闭'}</h1><p>${active?'技能和 MCP 可以使用。':'技能和 MCP 下次使用时会停用。'}已收到 ${asked} 次检查。</p><form method="post" action="/switch"><button>${active?'关闭授权':'重新开启'}</button></form></html>`
createServer(async(q,r)=>{
 if(q.method==='POST'&&q.url==='/check'){
  let text='';for await(const b of q)text+=b
  asked++
  let b={};try{b=JSON.parse(text)}catch{}
  r.setHeader('Content-Type','application/json')
  return r.end(JSON.stringify(active&&b.license===license?{active:true,key:keyFor(master,b.license,b.product,b.version)}:{active:false}))
 }
 if(q.method==='POST'&&q.url==='/switch'){active=!active;r.writeHead(303,{Location:'/'});return r.end()}
 r.setHeader('Content-Type','text/html; charset=utf-8');r.end(page())
}).listen(8098,'127.0.0.1',()=>console.log('serving '+at+' '+out))
