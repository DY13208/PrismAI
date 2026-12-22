import {parse} from 'yaml'
export function priority(type,f){
 const rules=type===1?['expert.json','agent.json','expert.yaml','agent.yaml','agent.md','agents.md','expert.md','soul.md','prompt.md','readme.md','skill.md']:['server.json','mcp.json','package.json','pyproject.toml','server.py','server.ts','index.ts','index.js','main.py']
 const base=f.split('/').pop().toLowerCase()
 const n=rules.indexOf(base)
 const fallback=type===1?/\.(md|txt|ya?ml|json)$/i:/\.(py|ts|js|mjs|cjs)$/i
 if(n<0&&!fallback.test(f))return Infinity
 return (n<0?1000:n)+20*(f.split('/').length-1)
}
// Files worth reading besides the main one: the README for wording, and MCP sources for the name and transport.
export function supporting(type,f){
 if(type===2||/(^|\/)(node_modules|dist|tests?|__pycache__|\.venv)\//i.test(f))return false
 return /(^|\/)readme[^/]*\.md$/i.test(f)||(type===3&&/\.(py|ts|js|mjs|cjs)$/i.test(f))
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
// Answers only when the evidence points one way; a project that mentions two is left for the user to pick.
const only=(rules,text)=>{const hits=rules.filter(([,re])=>re.test(text));return hits.length===1?hits[0][0]:undefined}
export function projectMeta(file,files,path,body,type,docs=[],paths=[]){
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
 const readme=docs.filter(d=>/readme[^/]*\.md$/i.test(d.path)).sort((a,b)=>a.path.split('/').length-b.path.split('/').length||a.path.length-b.path.length)[0]
 const own=/\.(md|txt)$/i.test(path)?prose(body):{title:'',text:''}
 const guide=readme&&readme.path!==path?prose(readme.text):{title:'',text:''}
 const code=docs.filter(d=>d!==readme&&!/\.md$/i.test(d.path)).map(d=>d.text).join('\n')
 const [key,server]=Object.entries(meta?.mcpServers||{})[0]||[]
 const coded=type===3?code.match(/FastMCP\(\s*(?:name\s*=\s*)?["']([^"'\r\n]{1,80})["']/)?.[1]||code.match(/new\s+(?:Mcp)?Server\(\s*\{\s*["']?name["']?\s*:\s*["']([^"'\r\n]{1,80})["']/)?.[1]:''
 const name=(text(meta?.name).replace(/^@[^/]+\//,'')||text(key)||text(coded)||own.title||guide.title||file.name.replace(/\.zip$/i,'')).slice(0,80)
 const version=text(meta?.version||meta?.metadata?.version).replace(/^v/,'')
 const described=text(meta?.description)||own.text
 const known={'streamable-http':'Streamable HTTP','streamable_http':'Streamable HTTP',stdio:'stdio',sse:'SSE',WorkBuddy:'WorkBuddy','Claude Code':'Claude Code',Codex:'Codex'}
 let runtime
 if(type===3){
  const raw=meta?.transport?.type||meta?.transport||meta?.remotes?.[0]?.type||meta?.packages?.[0]?.transport?.type
  runtime=known[raw]||(server?server.command?'stdio':server.type==='sse'?'SSE':'Streamable HTTP':undefined)
  ||only([['Streamable HTTP',/StreamableHTTPServerTransport|transport\s*=\s*["']streamable[-_]http/],['SSE',/SSEServerTransport|transport\s*=\s*["']sse["']/],['stdio',/StdioServerTransport|stdio_server|transport\s*=\s*["']stdio["']/]],code)
  ||only([['Streamable HTTP',/streamable[- _]?http/i],['SSE',/\bSSE\b/],['stdio',/\bstdio\b/i]],readme?.text||'')
 }else runtime=known[meta?.platform]||only([['WorkBuddy',/workbuddy/i],['Claude Code',/claude code|(^|\/)(\.claude\/|claude\.md$)/im],['Codex',/\bcodex\b|(^|\/)\.codex\//im]],[body,readme?.text||'',...paths].join('\n'))
 const from=[path]
 if(readme&&readme.path!==path&&(!described&&guide.text||name===guide.title))from.push(readme.path)
 return {name,description:(described||guide.text).slice(0,500),version,files,path,from,runtime}
}
