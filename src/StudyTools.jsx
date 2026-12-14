import React from 'react'
import {Minus, Plus, Scan, ArrowLeftRight} from 'lucide-react'

function Factor({size,value,format,label,change}) {
  // The select stays native so a phone can use its own number picker.
  return <label className="factor">
    {format(value)}
    <select aria-label={label} value={value} onChange={e=>change(Number(e.target.value))}>
      {Array.from({length:size},(_,i)=><option key={i} value={i+1}>{format(i+1)}</option>)}
    </select>
  </label>
}

export default function StudyTools({labels,zen,zoom,setZoom,format,math,cell,inspect,size,reach,increment}) {
  return <section className="study-tools" aria-label={labels[0]}>
    {zoom>1 && cell ?
      <div dir="ltr" className="studied-pair">
        <Factor size={size} value={cell.row} format={format} label={'? × '+format(cell.col)} change={row=>inspect(row,cell.col)}/>{' '}
        <button data-action="swap" disabled={cell.row===cell.col}
          aria-label={format(cell.col)+' × '+format(cell.row)} onClick={()=>inspect(cell.col,cell.row)}>
          ×<ArrowLeftRight size={14}/>
        </button>{' '}
        <Factor size={size} value={cell.col} format={format} label={format(cell.row)+' × ?'} change={col=>inspect(cell.row,col)}/>{' = '}
        <strong aria-live="polite">{format(cell.row*cell.col)}</strong>
      </div>
      : !math && <p>{zen[5]}</p>}
    <div dir="ltr" className="zoom-tools">
      <button className="tool" data-action="zoom-out" disabled={zoom<=1} aria-label={labels[3]} title={labels[3]}
        onClick={()=>setZoom(Math.max(1,zoom-increment))}><Minus/></button>
      <input type="range" min="1" max={reach} step=".01" value={zoom} aria-label={labels[2]}
        aria-valuetext={format(Math.round(zoom*100))+'%'} onChange={event=>setZoom(event.target.valueAsNumber)}/>
      <button className="tool" data-action="zoom-in" disabled={zoom>=reach} aria-label={labels[2]} title={labels[2]}
        onClick={()=>setZoom(Math.min(reach,zoom+increment))}><Plus/></button>
      <button className="tool" data-action="fit" disabled={zoom===1} aria-label={labels[4]} title={labels[4]}
        onClick={()=>setZoom(1)}><Scan/></button>
    </div>
  </section>
}
