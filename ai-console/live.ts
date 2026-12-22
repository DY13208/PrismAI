import {embedded} from './scope'
export {embedded as live}
const base=window.origin+'/main/api/prism/'
export async function api(path:string,body?:any){
 const binary=body instanceof Blob
 const r=await fetch(base+'admin/'+path,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',headers:{'x-prism':'1','Content-Type':binary?'application/zip':'application/json'},body:binary?body:body?JSON.stringify(body):undefined})
 if(r.ok&&path.startsWith('zip/'))return new File([await r.blob()],'package.zip')
 const data=await r.json().catch(()=>null)
 if(!r.ok||!data)throw Error(data?.error||'连接失败，请重新登录')
 return data
}
export let cloud:any={}
export const readDev=()=>structuredClone(cloud.dev)
export async function load(){
 if(embedded)cloud=await api('state')
}
export function dated(rows:any[]){
 return rows.map(x=>({...x,a:Math.floor((Date.now()-x.t)/86400000)}))
}
let busy=false
export async function change(op:string,fields:any){
 if(busy)throw Error('上一项操作仍在保存')
 busy=true
 try{
 const out=await api('change',{revision:cloud.revision,op,...fields})
 cloud.revision=out.revision
 if(out.dev)cloud.dev[out.product.id]=out.dev
 return out
 }finally{busy=false}
}
export async function share(hash:string){
 const {ticket}=await api('share',{hash})
 return base+'download/'+ticket
}
