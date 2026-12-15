import React from 'react'
import {practiceRanges as ranges} from './game.js'
import {ArrowLeftRight, ChevronDown, CircleHelp, Play, RotateCcw} from 'lucide-react'

function Factor({size,value,format,label,change}) {
  return <label className="factor">
    {format(value)}
    <select aria-label={label} value={value} onChange={e=>change(Number(e.target.value))}>
      {Array.from({length:size},(_,i)=><option key={i} value={i+1}>{format(i+1)}</option>)}
    </select>
  </label>
}

const labelFor=(value,format)=>{
  const [a,b]=value.split('-').map(Number)
  if(a===b) return format(a)+' × …'
  const interval=format(a)+'–'+format(b)
  return value==='1-5' ? interval+' × '+interval : value==='6-10' ? interval+' × '+format(1)+'–'+format(10) : interval
}

export default function StudyTools({labels,format,cell,inspect,size,range,lens,ripple,choose,unlocked,t,open,zen,toggleStudy}) {
  const value=size===100?'1-100':range?.join('-')||'1-10'
  return <section className="study-tools" aria-label={labels[0]}>
    <div className="practice-settings">
      <label className="range-picker" title={lens[2]}>
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="16" height="16" stroke="currentColor" opacity=".4" rx="1"/>
          <path fill="currentColor" opacity=".8" d={value==='6-10'?'M2 2H18V18H10V10H2Z':value==='1-5'?'M2 10H10V18H2Z':range?'M2 9H18V12H2ZM8 2H11V18H8Z':'M2 2H18V18H2Z'}/>
        </svg>
        <bdi dir="ltr">{labelFor(value,format)}</bdi><ChevronDown size={14}/>
        <select dir="ltr" data-action="range" aria-label={lens[2]} value={value} onChange={e=>choose(e.target.value)}>
          {(unlocked ? [...ranges,'1-100'] : ranges).map(v=><option key={v} value={v}>{labelFor(v,format)}</option>)}
        </select>
      </label>
      <button className="tool" data-action="restart" aria-label={t.restart} title={t.restart} onClick={()=>open('restart')}><RotateCcw/></button>
      <button className="tool" data-action="help" aria-label={t.help} title={t.help} onClick={()=>open('help')}><CircleHelp/></button>
    </div>
    <div className="study-caption">
      {cell ?
        <div dir="ltr" className="studied-pair">
          <Factor size={size} value={cell.row} format={format} label={'? × '+format(cell.col)} change={row=>inspect(row,cell.col)}/>
          <button data-action="swap" disabled={cell.row===cell.col}
            aria-label={format(cell.col)+' × '+format(cell.row)} onClick={()=>inspect(cell.col,cell.row)}>
            ×<ArrowLeftRight size={14}/>
          </button>
          <Factor size={size} value={cell.col} format={format} label={format(cell.row)+' × ?'} change={col=>inspect(cell.row,col)}/>{' = '}
          <strong aria-live="polite">{format(cell.row*cell.col)}</strong>
        </div>
        : <p>{lens[ripple?4:1]}</p>}
    </div>
    <button className="resume" data-action="resume" onClick={toggleStudy}>
      <Play size={19} fill="currentColor" aria-hidden="true"/>{zen[1]}
    </button>
  </section>
}
