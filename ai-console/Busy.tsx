import React,{useEffect,useState} from 'react'
import LatticeLoader from './LatticeLoader'
import './LatticeLoader.css'

/**
 * True while the action has been running for a moment. Very fast answers should not flash a
 * loader; anything slower than this shows that the page is working rather than stuck.
 */
export function usePending(ms=320){
 const [pending,set]=useState(false)
 useEffect(()=>{if(!ms)return;const id=setTimeout(()=>set(true),ms);return()=>clearTimeout(id)},[ms])
 return pending
}

export type Phase=string|{working:string;done:string;error:string}

/** Copy for the action bar, split so the button can reuse the "working" wording. */
export function phaseText(phase:Phase,fallback:string){
 return typeof phase==='string'?{working:fallback,done:fallback,error:fallback}:phase
}

/** A React Bits LatticeLoader row: wave of cells, live stopwatch and a short status line. */
export function ActionStatus({phase,detail,status='working'}:{phase:Phase;detail?:string;status?:'working'|'done'|'error'}){
 const text=typeof phase==='string'?phase:status==='done'?phase.done:status==='error'?phase.error:phase.working
 return <div className="busyActionBar" role="status" aria-live="off">
  <LatticeLoader label={text} status={status} pattern="orbit" grid={3} fontSize={13} cellSize={5} gap={2} step={80}/>
  {detail&&<span>{detail}</span>}
 </div>
}
