import { mark } from './mark.mjs'

const faces = [
  ['470 235 555 235 673 442 507 403', '#d6faff', '#4a93fa'],
  ['375 403 470 235 507 403', '#8fe9fa', '#4198ed'],
  ['507 403 673 442 565 572 527 547', '#4354ba', '#86caff'],
  ['345 456 496 416 407 610 235 665', '#b9ceff', '#606def'],
  ['496 416 496 550 407 610', '#8985ff', '#3e39b5'],
  ['235 665 407 610 485 753 282 753', '#8d70f6', '#4e3ac1'],
  ['424 613 515 570 637 628 534 753', '#403da9', '#798aff'],
  ['575 578 695 482 790 649 637 628', '#9aeeff', '#539afd'],
  ['534 753 637 628 790 649 742 753', '#5542dd', '#338af6'],
]

export default function Sculpture({ open }) {
  return <div className={'sculpture' + (open ? ' illuminated' : '')} aria-hidden="true">
    <svg viewBox="150 140 725 740">
      <defs>
        <clipPath id="prismCut"><path d={mark}/></clipPath>
        {faces.map(([, start, end], i) => <linearGradient key={i} id={'facet'+i} x2="75%" y2="100%">
          <stop stopColor={start}/><stop offset="1" stopColor={end}/>
        </linearGradient>)}
        <linearGradient id="glint" x2="100%" y2="0%">
          <stop stopColor="white" stopOpacity="0"/><stop offset=".5" stopColor="white" stopOpacity=".42"/>
          <stop offset="1" stopColor="white" stopOpacity="0"/>
        </linearGradient>
        <radialGradient id="prismShadow"><stop stopColor="#3944a5" stopOpacity=".22"/><stop offset="1" stopColor="#5869c0" stopOpacity="0"/></radialGradient>
      </defs>
      <ellipse cx="512" cy="829" rx="267" ry="34" fill="url(#prismShadow)"/>
      <g className="prismGem">
        {[8,6,4,2].map(y => <path key={y} d={mark} fill="#37399b" transform={`translate(0 ${y})`}/> )}
        <g clipPath="url(#prismCut)">
          <path d={mark} fill="#5969da"/>
          {faces.map(([points], i) => <polygon key={i} points={points} fill={'url(#facet'+i+')'} stroke="#fff" strokeOpacity=".32" strokeWidth="2"/>)}
          <path d="M325 516 510 360 746 520 510 420Z" fill="#fff" opacity=".13"/>
          <path d={mark} fill="none" stroke="#fff" strokeOpacity=".56" strokeWidth="5"/>
          <g transform="skewX(-16)"><rect className="prismGlint" width="250" height="800" fill="url(#glint)"/></g>
        </g>
      </g>
    </svg>
  </div>
}
