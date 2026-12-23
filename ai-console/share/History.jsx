import {useEffect,useState} from 'react'
import {ChevronDown,ArrowRight,FileClock} from 'lucide-react'
import '../versions.css'

function Versions({url,open}){
 const [list,set]=useState(),[compare,mode]=useState(false),[left,L]=useState(1),[right,R]=useState(0),[counts,show]=useState()
 useEffect(()=>{let ok=true
  fetch(url).then(r=>r.ok?r.json():null).then(rows=>{if(ok)set(rows)}).catch(()=>{if(ok)set(null)})
  return ()=>{ok=false}
 },[url])
 useEffect(()=>{
  if(!compare||!open||!list?.[left]||!list[right])return
  let ok=true
  show(undefined)
  fetch(url+'?'+new URLSearchParams({from:list[left].version,to:list[right].version})).then(r=>r.ok?r.json():null)
   .then(value=>{if(ok)show(value?.counts||null)}).catch(()=>{if(ok)show(null)})
  return ()=>{ok=false}
 },[url,open,compare,left,right,list])
 if(!list)return <p>{list===null?'版本暂不可用，请刷新后重试。':'正在读取…'}</p>
 const field=(title,i,j,change)=><label>{title}<select aria-label={title} value={i} onChange={e=>change(+e.target.value)}>{list.map(({version},k)=><option key={version} disabled={k===j} value={k}>v{version}</option>)}</select></label>
 return <div className="vh">
 <div className="vhTabs">{['版本列表','版本对比'].map((name,i)=><button key={name} aria-pressed={compare===!!i} onClick={()=>mode(!!i)}>{name}</button>)}</div>
 {!compare?list.map((v,i)=><div className="vhEntry" key={v.version} data-current={!i}>
 <div className="row"><b>v{v.version}</b>{!i&&<small>当前分享</small>}<time>{v.date?new Date(v.date).toLocaleDateString('zh-CN'):''}</time></div>
 <p>{[v.files&&v.files+' 个文件',v.size&&Math.ceil(v.size/1024)+' KB'].filter(Boolean).join(' · ')}</p></div>):
 list.length<2?<p>当前仅有一个可见版本，暂时无法对比。</p>:!open?<p>请先解锁，再查看版本之间的文件变化。</p>:<>
 <div className="vhPair">{field('基准版本',left,right,L)}<ArrowRight/>{field('目标版本',right,left,R)}</div>
 {counts?<div className="vhCounts">{['新增','删除','修改','未变'].map((name,i)=><div key={name}><b>{counts[i]}</b>{name}</div>)}</div>:<p>{counts===null?'版本已变化或授权失效，请刷新后重试。':'正在对比…'}</p>}
 </>}
 </div>
}
export default function History({base,items,open}){
 const [visible,toggle]=useState(false),[id,select]=useState()
 const item=items.find(i=>i.id===id)||items[0]
 if(!item)return null
 return <div className="shareHistory"><button type="button" aria-expanded={visible} onClick={()=>toggle(!visible)}><span><FileClock/>版本历史</span><ChevronDown/></button>
 {visible&&<>{items.length>1&&<select aria-label="选择产品" value={item.id} onChange={e=>select(+e.target.value)}>{items.map(i=><option key={i.id} value={i.id}>{i.name}</option>)}</select>}
 <Versions key={item.id+':'+item.version} url={base+'/history/'+item.id} open={open}/></>}
 </div>
}
