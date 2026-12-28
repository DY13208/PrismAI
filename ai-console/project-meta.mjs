import {parse} from 'yaml'
// An expert package for WorkBuddy, CodeBuddy or Claude Code: the manifest sits in its own folder.
const manifest=/^(.*\/)?\.(codebuddy|workbuddy|claude)-plugin\/plugin\.json$/i
export function priority(type,f){
 if(type===5){
  const rank=['system.json','package.json','readme.md','index.html','docker-compose.yml','compose.yaml'].indexOf(f.split('/').pop().toLowerCase())
  return rank<0?Infinity:rank+10*(f.split('/').length-1)
 }
 const rules=type===1?['expert.json','agent.json','expert.yaml','agent.yaml','agent.md','agents.md','expert.md','soul.md','prompt.md','skill.md','readme.md']:['server.json','mcp.json','package.json','pyproject.toml','server.py','server.ts','index.ts','index.js','main.py']
 if(type===1&&manifest.test(f))return -1-1/f.split('/').length
 const base=f.split('/').pop().toLowerCase()
 const n=rules.indexOf(base)
 const fallback=type===1?/\.(md|txt|ya?ml|json)$/i:/\.(py|ts|js|mjs|cjs)$/i
 if(n<0&&!fallback.test(f))return Infinity
 if(type===1&&n>=0)return n+1-1/f.split('/').length
 return (n<0?1000:n)+20*(f.split('/').length-1)
}
// Files worth reading besides the main one: the README for wording, and MCP sources for the name and transport.
export function supporting(type,f){
 if(type===2||/(^|\/)(node_modules|dist|tests?|__pycache__|\.venv)\//i.test(f))return false
 return /(^|\/)readme[^/]*\.md$/i.test(f)||(type===1&&/(^|\/)agents\/[^/]+\.md$/i.test(f))||(type===3&&/\.(py|ts|js|mjs|cjs)$/i.test(f))
}
const clean=s=>s.replace(/!\[[^\]]*\]\([^)]*\)/g,'').replace(/\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/<[^>]+>/g,'').replace(/\*\*|`/g,'').trim()
/** The first heading and the first ordinary paragraph of a Markdown document. */
export function prose(md=''){
 const body=md.replace(/^---\s*\n[\s\S]*?\n---[ \t]*\r?\n/,'').replace(/```[\s\S]*?```/g,'')
 const title=clean(body.match(/^#\s+(.+)$/m)?.[1]||'')
 for(const block of body.split(/\r?\n[ \t]*\r?\n/)){
  const text=block.split(/\r?\n/).filter(l=>!/^\s*(#|[-*+]\s|\d+[.)]\s|\||<|=+\s*$|-+\s*$)/.test(l)).map(l=>clean(l.replace(/^\s*>\s?/,''))).filter(Boolean).join(' ')
  if(text.length>=4)return {title,text}
 }
 return {title,text:''}
}
/** The product identifier: the declared name when it is plain ASCII, otherwise the file or folder name. */
export function identify(type,info,fallback){
 const slug=[info.slug||'',info.name,fallback].map(s=>s.toLowerCase().replace(/[^a-z0-9._-]+/g,'-').replace(/^[._-]+|[._-]+$/g,'').slice(0,60)).find(Boolean)
 const fallbackId=Array.from(info.name||fallback||'new').slice(0,8).map(c=>c.codePointAt(0).toString(36)).join('-')
 return ['','expert.','skill.','mcp.','','system.'][type]+(slug||fallbackId)
}
export function availableIdentifier(base,entries){
 const taken=new Set(entries.map(x=>x.identifier.toLowerCase()))
 let id=base
 for(let n=2;taken.has(id.toLowerCase());n++)id=base+'-'+n
 return id
}
export const zh=v=>String((v&&typeof v==='object'?v.zh||v.en:v)||'').trim()
/** List and detail title: displayName.zh, then displayName.en, then the identity name. */
export const titled=(display,fallback)=>(zh(display)||String(fallback||'').trim()).slice(0,80)
/** What WorkBuddy would reject or show wrongly. The package can still be stored, so these are reminders. */
function expertNotes(meta,base,docs,paths){
 const notes=[],has=p=>paths.includes(base+p.replace(/^\.\//,''))
 if(!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(meta.name||''))notes.push('name 应为小写字母、数字和连字符')
 if(!/^\d+\.\d+\.\d+/.test(meta.version||''))notes.push('缺少 version，例如 1.0.0')
 if(!['agent','team'].includes(meta.expertType))notes.push('expertType 应为 agent 或 team')
 for(const k of ['displayName','profession','displayDescription','defaultInitPrompt'])if(!zh(meta[k]))notes.push('缺少 '+k)
 const agent=docs.find(d=>d.path===base+'agents/'+meta.agentName+'.md')
 if(!agent)notes.push('找不到 agentName 对应的 agents/'+(meta.agentName||'…')+'.md')
 else{
  let front={}
  try{front=parse(agent.text.match(/^---\s*\n([\s\S]*?)\r?\n---/)?.[1]||'',{maxAliasCount:0})||{}}catch{notes.push(agent.path.slice(base.length)+' 的 YAML 格式有误')}
  if(front.name!==meta.agentName)notes.push('agents/'+meta.agentName+'.md 里的 name 应与 agentName 一致')
  if(front.tools!==undefined)notes.push('agents/'+meta.agentName+'.md 不应声明 tools')
 }
 if(!meta.avatar||!has(meta.avatar))notes.push('找不到头像文件 '+(meta.avatar||'avatars/expert.png'))
 for(const s of [meta.skills].flat().filter(s=>typeof s==='string'))if(!has(s.replace(/\/$/,'')+'/SKILL.md'))notes.push('找不到 '+s+'/SKILL.md')
 const mcp=meta.dependencies?.mcpServers
 if(typeof mcp==='string'&&!has(mcp))notes.push('找不到 '+mcp)
 for(const k of ['tags','quickPrompts'])if(meta[k]?.length!==3)notes.push(k+' 应为 3 项')
 if(meta.quickPrompts?.length&&zh(meta.quickPrompts[0])!==zh(meta.defaultInitPrompt))notes.push('defaultInitPrompt 应与第一条 quickPrompts 相同')
 if(meta.expertType==='team'&&(!meta.teamInfo||!meta.members))notes.push('团队专家需要 teamInfo 和 members')
 return notes
}
// Answers only when the evidence points one way; a project that mentions two is left for the user to pick.
const only=(rules,text)=>{const hits=rules.filter(([,re])=>re.test(text));return hits.length===1?hits[0][0]:undefined}
export function projectMeta(file,files,path,body,type,docs=[],paths=[]){
 if(type===5&&!files)throw Error('系统压缩包内没有文件。')
 if(type===5&&(!path||!body.trim()))return {name:file.name.replace(/\.zip$/i,''),description:'',version:'',files,path:paths[0],from:['文件名']}
 if(!path||!body.trim())throw Error(type===1?'请提供包含专家说明、提示词或配置文件的 ZIP。':'请提供包含 MCP 配置、Python 或 Node.js 源码的 ZIP。')
 let meta={}
 const front=body.match(/^---\s*\n([\s\S]*?)\r?\n---[\r\n]/)
 try{
  if(/\.json$/i.test(path))meta=JSON.parse(body)
  else if(/\.ya?ml$/i.test(path)||front)meta=parse(front?.[1]||body,{maxAliasCount:0})
  else if(/\.toml$/i.test(path)){
   for(const [,key,value] of body.matchAll(/^\s*(name|version|description)\s*=\s*["']([^'"\r\n]+)/gm))meta[key]=value
  }
 }catch{throw Error('无法解析 '+path+'，请检查文件格式。')}
 const text=v=>typeof v==='string'?v.trim():''
 const plugin=type===1?manifest.exec(path):null
 const readme=docs.filter(d=>/readme[^/]*\.md$/i.test(d.path)).sort((a,b)=>a.path.split('/').length-b.path.split('/').length||a.path.length-b.path.length)[0]
 const own=/\.(md|txt)$/i.test(path)?prose(body):{title:'',text:''}
 const guide=readme&&readme.path!==path?prose(readme.text):{title:'',text:''}
 const code=docs.filter(d=>d!==readme&&!/\.md$/i.test(d.path)).map(d=>d.text).join('\n')
 const [key,server]=Object.entries(meta?.mcpServers||{})[0]||[]
 const coded=type===3?code.match(/FastMCP\(\s*(?:name\s*=\s*)?["']([^"'\r\n]{1,80})["']/)?.[1]||code.match(/new\s+(?:Mcp)?Server\(\s*\{\s*["']?name["']?\s*:\s*["']([^"'\r\n]{1,80})["']/)?.[1]:''
 const identity=text(meta?.name).replace(/^@[^/]+\//,'')||text(key)||text(coded)||own.title||guide.title||file.name.replace(/\.zip$/i,'')
 const name=titled(meta?.displayName,identity)
 const version=String(meta?.version||meta?.metadata?.version||'').trim().replace(/^v/,'')
 const described=plugin&&zh(meta.displayDescription)||text(meta?.description)||own.text
 const known={'streamable-http':'Streamable HTTP','streamable_http':'Streamable HTTP',stdio:'stdio',sse:'SSE',WorkBuddy:'WorkBuddy','Claude Code':'Claude Code',Codex:'Codex'}
 let runtime
 if(type===5)runtime=undefined
 else if(type===3){
  const raw=meta?.transport?.type||meta?.transport||meta?.remotes?.[0]?.type||meta?.packages?.[0]?.transport?.type
  runtime=known[raw]||(server?server.command?'stdio':server.type==='sse'?'SSE':'Streamable HTTP':undefined)
  ||only([['Streamable HTTP',/StreamableHTTPServerTransport|transport\s*=\s*["']streamable[-_]http/],['SSE',/SSEServerTransport|transport\s*=\s*["']sse["']/],['stdio',/StdioServerTransport|stdio_server|transport\s*=\s*["']stdio["']/]],code)
  ||only([['Streamable HTTP',/streamable[- _]?http/i],['SSE',/\bSSE\b/],['stdio',/\bstdio\b/i]],readme?.text||'')
 }else if(plugin)runtime=plugin[2].toLowerCase()==='claude'&&!meta.expertType?'Claude Code':'WorkBuddy'
 else runtime=known[meta?.platform]||only([['WorkBuddy',/workbuddy/i],['Claude Code',/claude code|(^|\/)(\.claude\/|claude\.md$)/im],['Codex',/\bcodex\b|(^|\/)\.codex\//im]],[body,readme?.text||'',...paths].join('\n'))
 const from=[path]
 if(readme&&readme.path!==path&&(!described&&guide.text||name===guide.title))from.push(readme.path)
 return {name,description:(described||guide.text).slice(0,500),version,files,path,from,runtime,slug:text(meta?.name).replace(/^@[^/]+\//,''),display:!!zh(meta?.displayName),notes:plugin?expertNotes(meta,plugin[1]||'',docs,paths):[]}
}
