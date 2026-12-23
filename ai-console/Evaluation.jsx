import React,{useState,useEffect} from 'react'
import {ShieldCheck,Activity,SlidersHorizontal,BookOpen,Target,Info,ChevronDown,Check,Minus} from 'lucide-react'
import './evaluation.css'

const metrics=[
 ['T','可信任度','Trust',ShieldCheck,['归档文件指纹一致','通过 ZIP 路径及文件类型检查','隐私或敏感数据说明','权限或授权提示','安全注意事项']],
 ['R','可靠性','Reliability',Activity,['声明版本号','错误或失败说明','异常恢复或终止策略','结果校验步骤','测试文件或测试样例目录']],
 ['A','适用性','Adaptability',SlidersHorizontal,['用途说明','触发场景','输入要求','依赖或运行环境','使用示例']],
 ['C','规范性','Convention',BookOpen,['可识别名称','可识别描述','可识别版本号','文档层级或 README','标准入口且无清单提醒']],
 ['E','有效性','Effectiveness',Target,['输入要求','输出说明','执行步骤','同时提供示例与输出说明','预期结果或验收条件']]
]
const point=(i,r)=>[170+r*Math.sin(i*2*Math.PI/5),120-r*Math.cos(i*2*Math.PI/5)]
const polygon=values=>values.map((v,i)=>point(i,v*17).join(',')).join(' ')
function Radar({scores}){
 return <svg className="prRadar" viewBox="0 0 340 238" role="img" aria-label={metrics.map((m,i)=>m[1]+scores[i]+'分').join('，')}>
 {[5,4,3,2,1].map(v=><polygon key={v} fill={v===5?'#f8f8ff':'none'} stroke="#e2e3f4" points={polygon(Array(5).fill(v))}/>)}
 {metrics.map(([key,name],i)=>{
  const [x,y]=point(i,85),[a,b]=point(i,109)
  return <g key={key}><line x1="170" y1="120" x2={x} y2={y} stroke="#dedff1"/>
   <text x={a} y={b+5} fontSize="13" fill="#505672" textAnchor="middle">{key} {name}</text></g>
 })}
 <polygon points={polygon(scores)} stroke="#6555ed" strokeLinejoin="round" strokeWidth="2.2" fill="#7261fb" fillOpacity=".22"/>
 {scores.map((v,i)=><circle key={i} cx={point(i,v*17)[0]} cy={point(i,v*17)[1]} r="4" stroke="white" strokeWidth="1.5" fill="#6555ed"/>)}
 </svg>
}
export default function Evaluation({url,version}){
 const [data,set]=useState(),[retry,again]=useState(0)
 useEffect(()=>{
  const controller=new AbortController()
  set(undefined)
  fetch(url,{signal:controller.signal,headers:{'x-prism':'1'}}).then(async r=>{
   if(!r.ok)throw Error()
   const result=await r.json()
   if(result.version!==version||result.review?.checks?.length!==5)throw Error()
   if(!controller.signal.aborted)set(result.review)
  }).catch(()=>{if(!controller.signal.aborted)set(null)})
  return ()=>controller.abort()
 },[url,version,retry])
 if(!data)return <div className="prEval prWaiting">{data===null?<>暂时无法读取该版本的评测。<button type="button" onClick={()=>again(n=>n+1)}>重新加载</button></>:'正在读取版本评测…'}</div>
 const scores=data.checks.map(a=>a.filter(Boolean).length),total=scores.reduce((a,b)=>a+b,0)
 const missing=data.checks.flatMap((a,i)=>metrics[i][4].filter((_,j)=>!a[j]))
 const best=metrics.filter((_,i)=>scores[i]===Math.max(...scores)).map(m=>m[1])
 return <div className="prEval">
 <div className="prSummary"><Radar scores={scores}/><div className="prVerdict">
 <div className="prCaption">综合评分 <span>·</span> 静态评测</div>
 <div className="prScore"><strong>{(total/5).toFixed(1)}</strong> / 5 <b>{total>=22?'资料完备':total>=17?'较为完整':'建议补充'}</b></div>
 <p>共检查 {data.files} 个文件，符合 {total} / 25 项指标。{scores.some(v=>v!==scores[0])&&best.slice(0,2).join('、')+'方面的依据较充分。'}{missing.length?'建议优先补充'+[...new Set(missing)].slice(0,2).join('和')+'。':'建议结合实际任务验证输出质量。'}</p>
 </div></div>
 <div className="prMethod"><Info size={16}/><div>根据归档校验、文件结构和入口文档关键词计分，每项 1 分，综合分取五维平均。未执行代码，不代表安全审计或实际任务成功率。</div></div>
 <div className="prLabel">评测详情<small>v{version}</small></div>
 {metrics.map(([key,name,en,Icon,items],i)=>{
  const yes=items.filter((_,j)=>data.checks[i][j]),no=items.filter((_,j)=>!data.checks[i][j])
  return <details className="prMetric" key={key}><summary><div className="prMetricHead"><i><Icon size={17}/></i><b>{name}</b><small>{key} · {en}</small><strong>{scores[i]}.0 <small>/ 5</small></strong><ChevronDown size={15}/></div>
 <div className="prReason">{yes.length?'已识别'+yes.slice(0,2).join('、')+(yes.length>2?'等 '+yes.length+' 项':'')+'。':''}{no.length?'未识别到'+no.slice(0,2).join('、')+'。':'本维度五项依据均已识别。'}</div></summary>
 <ul>{items.map((label,j)=><li key={j}>{data.checks[i][j]?<Check color="#059669"/>:<Minus color="#979caf"/>}{label}<span>{data.checks[i][j]?'已识别':'未识别'}</span></li>)}</ul>
 </details>
 })}
 </div>
}
