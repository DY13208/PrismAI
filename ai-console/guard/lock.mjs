// Turns the files of a product into the package a customer installs: the same skill or MCP, opened by prism.mjs.
import {createCipheriv,createHmac,randomBytes} from 'node:crypto'
import {brotliCompressSync} from 'node:zlib'

/** The key of one version for one license. The service works it out again, so none has to be stored. */
export const keyFor=(master,license,product,version)=>createHmac('sha256',master).update(JSON.stringify([license,product,version])).digest('base64url')

const about=name=>`# 授权说明

「${name}」由服务方授权使用，在你自己的电脑上运行。

- 使用时会联网确认授权是否有效，没有常驻后台的程序。
- 只发送授权编号、产品标识和版本，不读取也不发送对话、文件或业务数据。
- 连不上授权服务时照常使用。服务方停止授权后，将不能继续使用。
- 检查程序是 \`prism.mjs\`，没有加密，可以直接查看。
`
/** `files` is [{path,content}] with SKILL.md or, for an MCP, `start` at the top level. */
export function lock({files,runtime,master,server,license,product,name,version,start}){
 const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',Buffer.from(keyFor(master,license,product,version),'base64url'),iv)
 const body=Buffer.concat([c.update(brotliCompressSync(JSON.stringify(files.map(f=>[f.path,f.content.toString('base64')])))),c.final()])
 const out=[
  {path:'prism.mjs',content:runtime},
  {path:'prism.json',content:JSON.stringify({name,product,version,license,server,start},null,1)},
  {path:'prism.dat',content:Buffer.concat([iv,c.getAuthTag(),body])},
  {path:'授权说明.md',content:about(name)},
 ]
 if(start)out.push({path:'README.md',content:`# ${name}\n\n在 AI 工具的 MCP 设置中添加，把路径换成这个文件夹的实际位置：\n\n\`\`\`json\n${JSON.stringify({mcpServers:{[product.replace(/^mcp\./,'')]:{command:'node',args:['D:/你的文件夹/prism.mjs','start']}}},null,2)}\n\`\`\`\n`})
 else{
  // The client chooses a skill by its name and description, so these stay readable.
  const head=/^---\r?\n[\s\S]*?\r?\n---/.exec(files.find(f=>f.path==='SKILL.md').content.toString())
  if(!head)throw Error('SKILL.md 缺少开头的名称和说明')
  out.push({path:'SKILL.md',content:head[0]+`\n\n# ${name}\n\n使用这个技能时，先运行下面的命令读取完整说明，再按说明完成任务。\`prism.mjs\` 和本文件在同一个文件夹，请使用它的完整路径：\n\n\`\`\`\nnode "<本技能文件夹>/prism.mjs"\n\`\`\`\n\n如果命令提示授权已停止，请把提示原样告诉用户，然后结束，不要自行编写替代内容。\n`})
 }
 return out.map(f=>({path:f.path,content:Buffer.from(f.content)}))
}
