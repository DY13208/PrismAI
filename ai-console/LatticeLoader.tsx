/*
 * LatticeLoader — adapted from React Bits (https://www.reactbits.dev/micro/lattice-loader).
 *
 * Keeps the original wave of cells and the live stopwatch; the agent "Thinking / Done in"
 * captions are replaced by a single label and the timer is deliberately not spoken, so the
 * component can label a saving action without announcing a duration to assistive tech.
 * Licensed under MIT + Commons Clause (see React Bits LICENSE.md).
 */
import React,{useEffect,useLayoutEffect,useRef,type CSSProperties} from 'react'

export type LatticeStatus='working'|'done'|'error'
export type LatticePatternName='arrow'|'dots'|'orbit'|'ripple'|'snake'|'spiral'|'sweep'|'spin'|'rain'|'pulse'
export type LatticeGrid=3|4

type ResolvedPattern={cells:(number|null)[];loop:number;scale:number;lit?:number}

const PATTERNS:Record<LatticePatternName,Partial<Record<LatticeGrid,ResolvedPattern>>>={
 arrow:{3:{cells:[1,2,3,0,1,2,1,2,3],loop:7.2,scale:1}},
 dots:{3:{cells:[0,1,2,0,1,2,0,1,2],loop:3,scale:2.4}},
 ripple:{3:{cells:[2,1,2,1,0,1,2,1,2],loop:4.8,scale:1.5}},
 spiral:{3:{cells:[0,1,2,7,8,3,6,5,4],loop:9,scale:1.2,lit:.35}},
 orbit:{
  3:{cells:[0,1,2,7,null,3,6,5,4],loop:8,scale:1.2},
  4:{cells:[0,1,2,3,11,null,null,4,10,null,null,5,9,8,7,6],loop:6,scale:1.2,lit:.45}
 },
 snake:{
  3:{cells:[0,1,2,5,4,3,6,7,8],loop:9,scale:1,lit:.35},
  4:{cells:[0,1,2,3,7,6,5,4,8,9,10,11,15,14,13,12],loop:16,scale:1,lit:.25}
 },
 sweep:{4:{cells:[0,1,2,3,1,2,3,4,2,3,4,5,3,4,5,6],loop:5,scale:1,lit:.45}},
 spin:{4:{cells:[0,0,1,1,0,0,1,1,3,3,2,2,3,3,2,2],loop:4,scale:1.6,lit:.35}},
 rain:{4:{cells:[0,2,1,3,1,3,2,4,2,4,3,5,3,5,4,6],loop:4,scale:1.2,lit:.35}},
 pulse:{4:{cells:[2,1,1,2,1,0,0,1,1,0,0,1,2,1,1,2],loop:2.4,scale:2.5,lit:.45}}
}
const DEFAULT_PATTERN:Record<LatticeGrid,LatticePatternName>={3:'orbit',4:'sweep'}
const MARKS:Record<LatticeGrid,Record<'done'|'error',number[]>>={
 3:{done:[2,3,5,7],error:[0,2,4,6,8]},
 4:{done:[7,8,10,13],error:[0,3,5,6,9,10,12,15]}
}
const resolvePattern=(pattern:LatticePatternName,grid:LatticeGrid)=>(PATTERNS[pattern]&&PATTERNS[pattern][grid])||(PATTERNS[DEFAULT_PATTERN[grid]][grid] as ResolvedPattern)
const fmt=(ds:number)=>ds<600?`${(ds/10).toFixed(1)}s`:`${Math.floor(ds/600)}m ${((ds%600)/10).toFixed(1)}s`

export interface LatticeLoaderProps{
 label?:string
 status?:LatticeStatus
 pattern?:LatticePatternName
 grid?:LatticeGrid
 shape?:'square'|'round'
 color?:string
 doneColor?:string
 errorColor?:string
 cellSize?:number
 gap?:number
 fontSize?:number
 step?:number
 idleOpacity?:number
 showTimer?:boolean
 className?:string
 style?:CSSProperties
}

export default function LatticeLoader({
 label='处理中',
 status='working',
 pattern='orbit',
 grid=3,
 shape='round',
 color='currentColor',
 doneColor='#22c55e',
 errorColor='#ef4444',
 cellSize=6,
 gap=2,
 fontSize=14,
 step=90,
 idleOpacity=.15,
 showTimer=true,
 className='',
 style
}:LatticeLoaderProps){
 const n:LatticeGrid=grid===4?4:3
 const pat=resolvePattern(pattern,n)
 const marks=MARKS[n]
 const d=step*pat.scale
 const cycle=Math.round(pat.loop*d)
 const timerRef=useRef<HTMLSpanElement>(null)
 const dsRef=useRef(0)
 const markRef=useRef<'done'|'error'>('done')
 const mark=status==='working'?markRef.current:status
 markRef.current=mark
 const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion:reduce)').matches

 useEffect(()=>{
  if(status!=='working')return
  const startedAt=performance.now()
  const paint=()=>{const ds=Math.floor((performance.now()-startedAt)/100);dsRef.current=ds;if(timerRef.current)timerRef.current.textContent=fmt(ds)}
  paint()
  const id=setInterval(paint,100)
  return ()=>clearInterval(id)
 },[status])

 useLayoutEffect(()=>{if(timerRef.current&&status!=='working')timerRef.current.textContent=fmt(dsRef.current)},[status])

 return <span role="status" aria-live="off" className={`lattice-loader${className?' '+className:''}`} data-status={status} data-shape={shape} data-motion={reduced?'reduce':'full'}
  style={{'--ll-n':n,'--ll-cell':`${cellSize}px`,'--ll-gap':`${gap}px`,'--ll-font':`${fontSize}px`,'--ll-color':color,'--ll-mark':status==='error'?errorColor:doneColor,'--ll-idle':idleOpacity,'--ll-cycle':`${cycle}ms`,...style} as CSSProperties}>
  <span className="lattice-loader__grid" aria-hidden="true">
   <span className="lattice-loader__layer lattice-loader__run">
    {pat.cells.map((unit,i)=><span key={i} className="lattice-loader__cell" data-hole={unit==null?'':undefined} data-lit={pat.lit&&pat.lit!==.62?Math.round(pat.lit*100):undefined} style={unit==null?undefined:{animationDelay:`${Math.round(unit*d)-cycle*2}ms`}}/>)}
   </span>
   <span className="lattice-loader__layer lattice-loader__mark">
    {pat.cells.map((_,i)=><span key={i} className="lattice-loader__cell" data-on={marks[mark].includes(i)?'':undefined}/>)}
   </span>
  </span>
  <span className="lattice-loader__label" aria-hidden="true">{label}</span>
  {showTimer?<span ref={timerRef} className="lattice-loader__timer" aria-hidden="true">0s</span>:null}
 </span>
}
