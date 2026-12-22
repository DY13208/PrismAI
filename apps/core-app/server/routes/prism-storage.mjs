import {S3Client,HeadBucketCommand,CreateBucketCommand,PutObjectCommand,GetObjectCommand} from '@aws-sdk/client-s3'
import {createHash, randomBytes} from 'node:crypto'
import {inspect,unpack} from './prism-zip.mjs'
export const sha=b=>createHash('sha256').update(b).digest('hex')
export const token=()=>randomBytes(32).toString('base64url')
export function check(ok,msg,status=400){if(!ok)throw Object.assign(Error(msg),{status,public:true})}
const Bucket='prism-packages'
const s3=new S3Client({region:'us-east-1',endpoint:'http://minio:9000',forcePathStyle:true,credentials:{accessKeyId:process.env.PRISM_KEY,secretAccessKey:process.env.PRISM_SECRET}})
const bot='prism-bot'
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
export async function scan(v,type){
 try{
 const result=await inspect(new File([await get(v.pack.hash)],v.pack.file||'product.zip'),type)
 check(!result.version||result.version===v.version,'包内版本与产品版本不一致')
 return result
 }catch(e){check(false,e.public?e.message:'ZIP 检查失败，请核对文件与入口配置')}
}
async function locate(r){
 let u
 try{u=new URL(r.url)}catch{check(false,'仓库地址无效')}
 check(['127.0.0.1:13002','localhost:13002','gitea:3000'].includes(u.host)&&!u.username&&!u.password,'仅支持本机 Gitea，请将私有仓库读取权限授予 prism-bot')
 const repo=u.pathname.slice(1).replace(/\.git$/,'')
 check(/^[\w-]+\/[\w.-]+$/.test(repo)&&!repo.includes('..'),'仓库路径无效')
 const base='repos/'+repo
 const ref=r.ref||(await git(base)).default_branch
 const commit=(await git(base+'/git/commits/'+encodeURIComponent(r.commit||ref))).sha
 check(/^[a-f0-9]{40,64}$/.test(commit),'无法锁定提交')
 return {base,name:repo.split('/')[1],ref,commit}
}
/**
 * Reads a repository without saving anything: what the product form needs to fill itself in. A skill may sit in a
 * subdirectory; the only one is used, and several come back as `choices` for the user to pick from.
 */
export async function detect(r,type){
 const {base,name,ref,commit}=await locate(r)
 const archive=await git(base+'/archive/'+commit+'.zip',null,false,true)
 let path=String(r.path||'').replace(/^\/+|\/+$/g,'')
 try{
 let zip=await unpack(archive,path)
 if(type===2){
 const skills=(await unpack(zip)).map(f=>f.path).filter(p=>/(^|\/)SKILL\.md$/.test(p)).map(p=>p.split('/').slice(0,-1).join('/'))
 if(!skills.includes('')&&skills.length){
 const dirs=skills.map(d=>path?path+'/'+d:d).sort()
 if(dirs.length>1)return {choices:dirs.slice(0,100),ref,commit}
 path=dirs[0]
 zip=await unpack(archive,path)
 }
 }
 return {info:await inspect(new File([zip],name+'.zip'),type),ref,commit,path}
 }catch(e){check(false,/[\u4e00-\u9fff]/.test(e.message)?e.message:'仓库内容无法读取，请核对子目录和文件。')}
}
export async function source(v){
 const r=v.repo
 if(r){
 const {base,ref,commit}=await locate(r)
 r.ref=ref
 const zip=await unpack(await git(base+'/archive/'+commit+'.zip',null,false,true),r.path||'')
 const hash=await put(zip)
 v.pack={hash,file:v.identifier+'-'+v.version+'.zip',size:zip.length}
 r.commit=commit
 }
 check(v.pack?.hash,'请上传 ZIP 或绑定本机 Gitea')
 const info=await scan(v,v.type)
 Object.assign(v.pack,{name:info.name,files:info.files,path:info.path,version:info.version||''})
 if(!r){
 const bytes=await get(v.pack.hash)
 v.pack.size=bytes.length
 const name='product-'+sha(v.identifier).slice(0,20)
 const base='repos/'+bot+'/'+name
 if(!await git(base,null,true))await git('user/repos',{name,auto_init:true,default_branch:'main',private:true,description:'棱镜 AI · '+v.identifier})
 const dir='versions/'+v.pack.hash
 const url='http://127.0.0.1:13002/'+bot+'/'+name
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
