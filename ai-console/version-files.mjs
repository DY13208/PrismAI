export function pathsOf(names){
 const paths=names.filter(p=>!p.startsWith('__MACOSX/')&&!/(^|\/)\.DS_Store$/.test(p))
 const root=paths[0]?.split('/')[0]+'/'
 const strip=paths.every(p=>p.startsWith(root))&&paths.some(p=>p.slice(root.length).indexOf('/')===-1)
 return new Map(paths.map(p=>[p,strip?p.slice(root.length):p]))
}
export function changes(before,after){
 const paths=new Set([...before.keys(),...after.keys()])
 return [...paths].map(path=>({path,kind:!before.has(path)?0:!after.has(path)?1:before.get(path)!==after.get(path)?2:3}))
 .sort((a,b)=>([1,2,0,3][a.kind]-[1,2,0,3][b.kind])||a.path.localeCompare(b.path))
}
