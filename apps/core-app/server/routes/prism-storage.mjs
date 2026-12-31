import {S3Client,HeadBucketCommand,CreateBucketCommand,PutObjectCommand,GetObjectCommand} from '@aws-sdk/client-s3'
import {createHash, randomBytes} from 'node:crypto'
import {inspect,unpack} from './prism-zip.mjs'
import {httpsOrigin} from './prism-certs.mjs'
export const sha=b=>createHash('sha256').update(b).digest('hex')
export const token=()=>randomBytes(32).toString('base64url')
export function check(ok,msg,status=400){if(!ok)throw Object.assign(Error(msg),{status,public:true})}
const Bucket='prism-packages'
const s3=new S3Client({region:'us-east-1',endpoint:'http://minio:9000',forcePathStyle:true,credentials:{accessKeyId:process.env.PRISM_KEY,secretAccessKey:process.env.PRISM_SECRET}})
export const bot='prism-bot'
/** Repository addresses are stored with this origin and shown with GIT_URL, so moving to a domain changes no data. */
export const gitHome='http://127.0.0.1:13002'
const gitConfigured=(()=>{
 try{return new URL(process.env.PRISM_GIT_URL||gitHome).origin}
 catch{console.error('GIT_URL is not a valid address, using '+gitHome);return gitHome}
})()
export const gitUrl=gitConfigured
export const gitOrigin=()=>httpsOrigin('git',process.env.GIT_HOST,gitConfigured)
/** Any address of the platform's own Gitea, in the form it is stored. */
export function stored(raw){
 let u
 try{u=new URL(String(raw).trim())}catch{check(false,'仓库地址无效')}
 const shown=gitOrigin()
 check([gitHome,'http://localhost:13002','http://gitea:3000',gitConfigured,shown].includes(u.origin)&&!u.username&&!u.password,'仅支持平台自带的 Gitea（'+shown+'），请将私有仓库读取权限授予 prism-bot')
 return gitHome+u.pathname
}
const gitAuth='Basic '+Buffer.from(bot+':'+process.env.PRISM_GIT_PASSWORD).toString('base64')
async function git(path,body,optional=false,binary=false){
 const res=await fetch('http://gitea:3000/api/v1/'+path,{method:body?'POST':'GET',headers:{Authorization:gitAuth,'Content-Type':'application/json'},body:body&&JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(45000)})
 if(optional&&res.status===404)return null
 check(res.ok,'Gitea 请求失败（'+res.status+'），请核对仓库权限、路径与版本。',502)
 if(!binary)return res.json()
 const parts=[];let n=0
 for await(const b of res.body){check((n+=b.length)<=20971520,'仓库压缩包超过 20 MB');parts.push(b)}
 return Buffer.concat(parts)
}
/** For calls whose failures mean something to the user: the caller looks at the status. */
export async function gitea(method,path,body,asAdmin=false){
 const authorization=asAdmin?'Basic '+Buffer.from('nbowner:'+process.env.PRISM_GIT_ADMIN_PASSWORD).toString('base64'):gitAuth
 const res=await fetch('http://gitea:3000/api/v1/'+path,{method,headers:{Authorization:authorization,'Content-Type':'application/json'},body:body&&JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(45000)})
 return {ok:res.ok,status:res.status,data:await res.json().catch(()=>null)}
}
/** Read exactly the repositories available to the mapped Gitea identity. */
export async function giteaPersonRepos(login,page){
 check(typeof login==='string'&&/^[\w.-]{1,100}$/.test(login)&&login!==bot&&login!=='nbowner','代码仓库账号不可用',403)
 // Same trusted, internal reverse-proxy identity header that the gateway
 // uses for /api/v1/user after a Core session has been verified.
 const identityHeader='X-Prism-'+process.env.PRISM_GIT_PASSWORD
 const params=new URLSearchParams({limit:'50',page:String(page)})
 const res=await fetch('http://gitea:3000/api/v1/user/repos?'+params,{headers:{[identityHeader]:login},redirect:'error',signal:AbortSignal.timeout(30000)})
 check(res.ok,'无法读取个人仓库列表（Gitea '+res.status+'）',502)
 return res.json()
}
async function bucket(){
 try{await s3.send(new HeadBucketCommand({Bucket}))}
 catch(e){if(e.$metadata?.httpStatusCode!==404)throw e
 try{await s3.send(new CreateBucketCommand({Bucket}))}catch(err){if(err.name!=='BucketAlreadyOwnedByYou')throw err}}
}
export async function health(){
 const [g,m]=await Promise.allSettled([git('user'),bucket()])
 return {Gitea:g.value?.login===bot,MinIO:m.status==='fulfilled',PostgreSQL:true}
}
function key(hash){check(/^[a-f0-9]{64}$/.test(hash),'无效文件指纹');return {Bucket,Key:hash+'.zip'}}
export async function put(bytes){
 check(bytes.length>0&&bytes.length<=20971520,'仅支持 20 MB 以内的 ZIP')
 const hash=sha(bytes)
 await bucket()
 await s3.send(new PutObjectCommand({...key(hash),Body:bytes,ContentType:'application/zip'}))
 return hash
}
export async function get(hash){
 const obj=await s3.send(new GetObjectCommand(key(hash)))
 const b=Buffer.from(await obj.Body.transformToByteArray())
 check(sha(b)===hash,'ZIP 完整性校验失败',409)
 return b
}
const reviews=new Map()
export function evaluate(v,type){
 const key=[type,v.version,v.pack.hash].join(':')
 if(!reviews.has(key)){
  if(reviews.size>=128)reviews.delete(reviews.keys().next().value)
  reviews.set(key,scan(v,type).then(info=>info.review).catch(e=>{reviews.delete(key);throw e}))
 }
 return reviews.get(key)
}
export async function scan(v,type){
 try{
 const result=await inspect(new File([await get(v.pack.hash)],v.pack.file||'product.zip'),type,undefined,{manualUpload:!v.repo})
 check(!result.version||result.version===v.version,'包内版本与产品版本不一致')
 return result
 }catch(e){check(false,e.public?e.message:'ZIP 检查失败，请核对文件与入口配置')}
}
/** With `lenient`, a repository that has no commits yet is accepted. */
export async function locate(r,lenient=false){
 const repo=new URL(stored(r.url)).pathname.slice(1).replace(/\.git$/,'')
 check(/^[\w.-]+\/[\w.-]+$/.test(repo)&&!repo.includes('..'),'仓库路径无效')
 const base='repos/'+repo
 const home=await git(base,null,true)
 check(home,'找不到仓库，请核对地址，并把读取权限授予 prism-bot',404)
 const managed=!!home.permissions?.admin
 // Registration must not depend on a branch/commit being readable yet. The
 // subsequent sync reports that failure without losing the repository record.
 if(lenient)return {managed}
 check(!home.empty,'仓库还是空的，推送后会自动读取')
 const ref=r.ref||home.default_branch
 const head=await git(base+'/git/commits/'+encodeURIComponent(r.commit||ref),null,true)
 check(head,'找不到分支、标签或提交：'+(r.commit||ref),404)
 check(/^[a-f0-9]{40,64}$/.test(head.sha),'无法锁定提交')
 return {base,name:repo.split('/')[1],managed,ref,commit:head.sha,author:String(head.author?.login||head.commit?.author?.name||'').slice(0,80)}
}
export const archive=at=>git(at.base+'/archive/'+at.commit+'.zip',null,false,true)
export const packed=(v,hash,size,info)=>({hash,file:v.identifier+'-'+v.version+'.zip',size,name:v.type===2?(info.slug||info.name):info.name,files:info.files,path:info.path,version:info.version||''})
/**
 * Reads a repository without saving anything: what the product form needs to fill itself in. A skill may sit in a
 * subdirectory; the only one is used, and several come back as `choices` for the user to pick from.
 */
export async function detect(r,type){
 const at=await locate(r),{name,ref,commit}=at
 const bytes=await archive(at)
 let path=String(r.path||'').replace(/^\/+|\/+$/g,'')
 try{
 let zip=await unpack(bytes,path)
 if(type===2){
 const skills=(await unpack(zip)).map(f=>f.path).filter(p=>/(^|\/)SKILL\.md$/.test(p)).map(p=>p.split('/').slice(0,-1).join('/'))
 if(!skills.includes('')&&skills.length){
 const dirs=skills.map(d=>path?path+'/'+d:d).sort()
 if(dirs.length>1)return {choices:dirs.slice(0,100),ref,commit}
 path=dirs[0]
 zip=await unpack(bytes,path)
 }
 }
 return {info:await inspect(new File([zip],name+'.zip'),type),ref,commit,path}
 }catch(e){check(false,/[\u4e00-\u9fff]/.test(e.message)?e.message:'仓库内容无法读取，请核对子目录和文件。')}
}
export async function source(v){
 const r=v.repo
 if(r){
 const at=await locate(r),{ref,commit}=at
 r.ref=ref
 r.url=stored(r.url)
 const zip=await unpack(await archive(at),r.path||'')
 const hash=await put(zip)
 v.pack={hash,file:v.identifier+'-'+v.version+'.zip',size:zip.length}
 r.commit=commit
 }
 check(v.pack?.hash,'请上传 ZIP 或绑定代码仓库')
 const info=await scan(v,v.type)
 Object.assign(v.pack,{name:v.type===2?(info.slug||info.name):info.name,files:info.files,path:info.path,version:info.version||''})
 if(!r){
 const bytes=await get(v.pack.hash)
 v.pack.size=bytes.length
 const name='product-'+sha(v.identifier).slice(0,20)
 const base='repos/'+bot+'/'+name
 if(!await git(base,null,true))await git('user/repos',{name,auto_init:true,default_branch:'main',private:true,description:'棱镜 AI · '+v.identifier})
 const dir='versions/'+v.pack.hash
 const url=gitHome+'/'+bot+'/'+name
 let commit=(await git(base+'/commits?limit=1&path='+encodeURIComponent(dir),null,true))?.[0]?.sha
 if(!commit){
 const files=(await unpack(bytes)).map(f=>({operation:'create',path:dir+'/'+f.path,content:f.content.toString('base64')}))
 const out=await git(base+'/contents',{branch:'main',message:v.identifier+' v'+v.version,files})
 commit=out.commit.sha
 }
 v.mirror={url,commit,path:dir}
 }else delete v.mirror
 return info
}
