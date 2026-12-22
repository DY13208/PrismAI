import {embedded} from './scope'
export {embedded as live}
const base=window.origin+'/main/api/prism/'
export async function api(path:string,body?:any){
 const binary=body instanceof Blob
 const r=await fetch(base+'admin/'+path,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',headers:{'x-prism':'1','Content-Type':binary?'application/zip':'application/json'},body:binary?body:body?JSON.stringify(body):undefined})
 if(r.ok&&(path==='devkit'||path.startsWith('zip/')))return new File([await r.blob()],'package.zip')
 const data=await r.json().catch(()=>null)
 if(!r.ok||!data)throw Error(data?.error||'连接失败，请重新登录')
 return data
}
export let cloud:any={}
const gitHome='http://127.0.0.1:13002'
/** Repository addresses are stored with a fixed origin; people see and type the one set as GIT_URL. */
export const gitShown=(url:string)=>url.replace(/^http:\/\/(127\.0\.0\.1|localhost):13002(?=\/|$)/,cloud.git||gitHome)
export const gitStored=(url:string)=>cloud.git&&url.startsWith(cloud.git+'/')?gitHome+url.slice(cloud.git.length):url
/** Opens a page of Gitea with the account already signed in here. */
export const gitOpen=(url=gitHome+'/')=>embedded?base+'git/open?next='+encodeURIComponent(url.replace(/^https?:\/\/[^/]+/,'')||'/'):gitShown(url)
export const gitLocal=()=>/\/\/(127\.0\.0\.1|localhost)[:/]/.test(gitShown(gitHome+'/'))
export const readDev=()=>structuredClone(cloud.dev)
export async function load(){
 if(embedded)cloud=await api('state')
}
export function dated(rows:any[]){
 return rows.map(x=>({...x,a:Math.floor((Date.now()-x.t)/86400000)}))
}
let busy=false
/** Reads everything again, unless something is being saved; false then. */
export async function reload(){
 if(busy)return false
 const next=await api('state')
 if(busy||next.revision<cloud.revision)return false
 cloud=next
 return true
}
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
