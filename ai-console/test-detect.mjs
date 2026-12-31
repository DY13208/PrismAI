// What the recogniser reads out of typical experts, skills and MCP projects.
import {ZipWriter,TextReader,BlobWriter,Uint8ArrayReader} from '@zip.js/zip.js'
import assert from 'node:assert/strict'
import {inspect} from './inspect.mjs'
import {identify} from './project-meta.mjs'
import {pack,unpack} from './server-zip.mjs'
async function read(type,files,name='upload.zip',options){
 const zip=new ZipWriter(new BlobWriter())
 for(const [path,text] of Object.entries(files))await zip.add(path,typeof text==='string'?new TextReader(text):new Uint8ArrayReader(text))
 return inspect(new File([await zip.close()],name),type,undefined,options)
}
const has=async(label,got,want)=>{const r=await got;for(const k in want)assert.deepEqual(r[k],want[k],label+' · '+k+': '+JSON.stringify(r[k]));console.log('ok',label)}
await has('skill',read(2,{'SKILL.md':'---\nname: order-report\ndescription: 汇总订单\nmetadata:\n  version: "1.2.0"\n---\n# 订单','scripts/a.py':'1'}),{name:'order-report',slug:'order-report',display:false,description:'汇总订单',version:'1.2.0',runtime:'Python'})
const named=await read(2,{'order-report/SKILL.md':'---\nname: order-report\ndescription: 汇总订单\ndisplayName:\n  zh: 订单汇总\n  en: Order Report\nmetadata:\n  version: "1.2.1"\n---\n# 订单'})
await has('skill display name',named,{name:'订单汇总',slug:'order-report',display:true,version:'1.2.1'})
assert.equal(identify(2,named,'order-report'),'skill.order-report')
await has('expert, plain markdown',read(1,{'AGENT.md':'# 供应链专家\n\n你是一名**供应链**顾问，负责库存与补货分析。\n\n- 步骤一'}),{name:'供应链专家',description:'你是一名供应链顾问，负责库存与补货分析。',runtime:undefined})
await has('expert, frontmatter and platform',read(1,{'AGENT.md':'---\nname: sales\ndescription: 销售复盘\nversion: 2.1.0\n---\n在 Claude Code 中使用','README.md':'# 别的标题\n\n别的说明'}),{name:'sales',description:'销售复盘',version:'2.1.0',runtime:'Claude Code',from:['AGENT.md']})
await has('expert, config without wording',read(1,{'expert.json':'{"name":"财务专家"}','README.md':'# 财务\n\n[![ci](a)](b)\n\n核对账单并生成月报。'}),{name:'财务专家',description:'核对账单并生成月报。',from:['expert.json','README.md']})
await has('mcp, package.json and SDK transport',read(3,{'package.json':'{"name":"@acme/orders-mcp","version":"1.4.0"}','README.md':'# Orders\n\n查询订单与物流状态。','src/index.ts':'const t=new StdioServerTransport()'}),{name:'orders-mcp',slug:'orders-mcp',display:false,version:'1.4.0',description:'查询订单与物流状态。',runtime:'stdio'})
await has('mcp display name',read(3,{'server.json':'{"name":"jbz-mcp","displayName":{"zh":"聚宝赞运营 MCP","en":"Jubaozan Ops MCP"},"version":"0.1.2","description":"聚宝赞开放平台 API 的 MCP Server"}','package.json':'{"name":"jbz-mcp","version":"0.1.0"}'}),{name:'聚宝赞运营 MCP',slug:'jbz-mcp',display:true,version:'0.1.2',description:'聚宝赞开放平台 API 的 MCP Server'})
await has('mcp, python source only',read(3,{'server.py':'mcp = FastMCP("库存查询")\nmcp.run(transport="streamable-http")'}),{name:'库存查询',runtime:'Streamable HTTP'})
await has('mcp, client config',read(3,{'mcp.json':'{"mcpServers":{"weather":{"type":"sse","url":"http://x/sse"}}}'}),{name:'weather',runtime:'SSE'})
await has('mcp, two transports stay open',read(3,{'server.py':'# demo','README.md':'# 双模式\n\n同时支持 stdio 与 SSE 接入。'}),{name:'双模式',runtime:undefined})
await has('mcp, readme naming one transport',read(3,{'main.py':'print(1)','README.md':'# 天气服务\n\n通过 stdio 启动。'}),{name:'天气服务',description:'通过 stdio 启动。',runtime:'stdio'})
await assert.rejects(read(2,{'a/SKILL.md':'x','b/SKILL.md':'y'}),/多个 SKILL/)
const basic='---\nname: example-skill\ndescription: 示例用途\n---\n# Example\n'
const sparse=await read(2,{'SKILL.md':basic+'仅供演示。'})
const upload=(files,type=2)=>read(type,files,'upload.zip',{manualUpload:true})
const installer=Buffer.from([0x4d,0x5a,0x00,0xff,0x0d,0x0a])
const inner=await pack([{path:'install.cmd',content:Buffer.from('@echo off\r\n')}])
const delivery={'wcpd-cli-setup/SKILL.md':basic.replace('example-skill','wcpd-cli-setup'),'wcpd-cli-setup/WCPD-Setup.exe':installer,'wcpd-cli-setup/.env.local':'TEST=private-value','wcpd-cli-setup/client.key':'dummy','wcpd-cli-setup/inner.zip':inner}
const checked=await upload(delivery)
assert.equal(checked.files,5)
assert.equal(checked.notes.length,3)
assert(!JSON.stringify(checked).includes('private-value'))
assert.deepEqual(await read(2,delivery),checked)
for(const [type,manifest] of [[1,{'AGENT.md':'# 安装专家\n负责安装。'}],[3,{'server.json':'{"name":"installer-mcp","version":"1.0.0"}'}],[5,{}]]){
 const files={...manifest,'setup.exe':installer,'setup.zip':inner,'.env.local':'TEST=private-value'}
 const synced=await read(type,files)
 assert.equal(synced.files,Object.keys(files).length)
 assert.equal(synced.notes.length,3)
 assert.deepEqual(await upload(files,type),synced)
 assert(!JSON.stringify(synced).includes('private-value'))
}
const fullZip=await pack(Object.entries(delivery).map(([path,content])=>({path,content:Buffer.from(content)})))
const preserved=new Map((await unpack(fullZip)).map(f=>[f.path,f.content]))
assert.deepEqual(preserved.get('wcpd-cli-setup/WCPD-Setup.exe'),installer)
assert.deepEqual(preserved.get('wcpd-cli-setup/inner.zip'),inner)
assert.equal((await inspect(new File([fullZip],'delivery.zip'),2)).files,5)
await assert.rejects(upload({...delivery,'../key.pem':'x'}),/异常路径|Unsafe filename/)
await assert.rejects(upload({...delivery,'.git/config':'x'}),/\.git/)
const detailed=await read(2,{'SKILL.md':basic+'请在授权后脱敏，注意事项。输入文件，输出结果。异常时重试并检查。预期结果示例。','tests/private.test.py':'private-test-body'})
assert.deepEqual(detailed.review.checks.map(a=>a.length),[5,5,5,5,5])
assert(detailed.review.checks.flat().filter(Boolean).length>sparse.review.checks.flat().filter(Boolean).length)
assert(!JSON.stringify(detailed.review).includes('private'))
console.log('detect passed')
