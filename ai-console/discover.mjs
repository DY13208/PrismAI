// Finds the products inside a development repository. Shared by the server's sync and the developer skill's checker.
const kinds={skills:2,experts:1,mcp:3}
const isMcp=files=>{
 if(files.some(f=>/^(server|mcp)\.json$/i.test(f.path)))return true
 const deps=files.find(f=>/^(package\.json|pyproject\.toml|requirements\.txt)$/i.test(f.path)&&/@modelcontextprotocol\/|fastmcp|^\s*["']?mcp\b/im.test(f.content.toString('utf8')))
 return !!deps
}
/**
 * `files` is [{path,content}] relative to the repository root. Each direct child of skills/, experts/ and mcp/ is one
 * product, and what an expert package contains belongs to that expert. A repository may also be a single product.
 */
export function discover(files){
 const has=re=>files.some(f=>re.test(f.path))
 const manifest=files.find(f=>/^\.(codebuddy|workbuddy|claude)-plugin\/plugin\.json$/i.test(f.path))
 if(manifest&&(has(/^agents\/[^/]+\.md$/i)||/"expertType"/.test(manifest.content.toString('utf8')))||has(/^(expert\.(json|ya?ml|md)|agent\.(json|ya?ml|md))$/i))return [{type:1,path:'',files}]
 if(has(/^SKILL\.md$/))return [{type:2,path:'',files}]
 const found=new Map()
 for(const f of files){
  const [root,name,...rest]=f.path.split('/')
  if(!Object.hasOwn(kinds,root)||!rest.length||/^[._]/.test(name))continue
  const path=root+'/'+name
  if(!found.has(path))found.set(path,{type:kinds[root],path,files:[]})
  found.get(path).files.push({...f,path:rest.join('/')})
 }
 if(found.size)return [...found.values()].sort((a,b)=>a.path<b.path?-1:1)
 return isMcp(files)?[{type:3,path:'',files}]:[]
}
export const validVersion=v=>/^\d+(\.\d+){1,3}([-+][\w.-]+)?$/.test(v)
/** Negative, zero or positive, like a sort callback; 1.0.0-beta comes before 1.0.0. */
export function compareVersions(a,b){
 const split=v=>{const [,n,pre='']=/^([\d.]+)(?:-([^+]*))?/.exec(v)||[,'0'];return [n.split('.').map(Number),pre]}
 const [x,p]=split(a),[y,q]=split(b)
 for(let i=0;i<4;i++)if((x[i]||0)!==(y[i]||0))return (x[i]||0)-(y[i]||0)
 return p===q?0:!p?1:!q?-1:p.localeCompare(q,'en',{numeric:true})
}
