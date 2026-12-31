// Keep operational visibility separate from authority to change records or account/security settings.
const memberReads=/^(?:state|logs|repos|repos\/discover|shares|services|evaluation\/[^/]+\/[^/]+|shares\/[^/]+\/log|devkit)$/
export function canPrismRequest(role,method,path){
 const operation=path.split('/prism/admin/').pop()
 if(role==='root')return true
 if(role==='member')return method==='GET'&&memberReads.test(operation||'')
 if(role==='admin'){
  if(operation==='accounts')return method==='GET'
  return operation!=='certs'&&operation!=='mcp-tokens'
 }
 return false
}
