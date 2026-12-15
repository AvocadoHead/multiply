import React, {memo, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react'
import {largeSide as size, keyOf} from './game.js'
import './large-grid.css'

const span=size+1
const detailAt=20
const box=`0 0 ${span} ${span}`
const percent=n=>n*100/span+'%'
const ranges=Array.from({length:size},(_,i)=>i+1)
const tens=ranges.filter(n=>n%10===0)
function lines(values) {
  return values.map(n=>`M${1+n} 0v${size}M1 ${size-n}h${size}`).join('')
}
const minor=lines(ranges.filter(n=>n%10))
const major=lines(tens)

// The overview uses one ink mark per filled cell. The drawn grid and the
// detail layer share the same 101-unit coordinate system, including axes.
const Overview=memo(function Overview({filled,ink}) {
  const map=useRef(null)
  useLayoutEffect(()=>{
    const canvas=map.current
    const ctx=canvas.getContext('2d')
    ctx.clearRect(0,0,canvas.width,canvas.height)
    ctx.fillStyle=ink
    for(let r=1;r<=size;r++) for(let c=1;c<=size;c++) {
      if(!filled[r*span+c]) continue
      const radius=r===c ? 3 : (r%10===0 || c%10===0) ? 2 : 1.6
      ctx.fillRect(c*8+4-radius,(size-r)*8+4-radius,radius*2,radius*2)
    }
  },[filled,ink])
  return <canvas ref={map} className="large-map" width={span*8} height={span*8}/>
})

// Only rasterize numbers in the visible area with enough overscan to pan.
// Reuse the same tile until a cell boundary is crossed. A 24× study zoom
// never allocates a screen-sized bitmap multiplied by 24 in each dimension.
const Detail=memo(function Detail({filled,format,ink,left,top,count,pitch}) {
  const tile=useRef(null)
  useLayoutEffect(()=>{
    // On pullback, let the last tile fade with the camera before the map
    // takes its place. No detail redraws are needed at overview scale.
    if(!count) return
    const canvas=tile.current
    const pixels=pitch*count
    if(canvas.width!==pixels) canvas.width=canvas.height=pixels
    Object.assign(canvas.style,{left:percent(left),top:percent(top),width:percent(count),height:percent(count)})
    const ctx=canvas.getContext('2d')
    ctx.clearRect(0,0,pixels,pixels)
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.fillStyle=ink
    ctx.font='450 '+pitch*.36+'px DM,Heebo,system-ui,sans-serif'
    for(let y=0;y<count;y++) {
      const r=size-top-y
      for(let x=0;x<count;x++) {
        const c=left+x
        if(!r || !c || filled[r*span+c]) {
          const text=r&&c ? format(r*c) : r||c ? format(r||c) : '×'
          ctx.fillText(text,(x+.5)*pitch,(y+.52)*pitch,pitch*.88)
        }
      }
    }
  },[filled,format,ink,left,top,count,pitch])
  return <canvas ref={tile} className="large-ink"/>
})

function Marks({pair,format,solved,study}) {
  const [a,b]=pair
  const reflected=a!==b
  const gap=Math.abs(a-b)
  const radius=.43
  return (reflected ? [[a,b],[b,a]] : [[a,b]]).map(([row,col],i)=>{
    const x=col+.5, y=size-row+.5
    const kind=solved?'fresh':i?'mirror':study?'inspected':'target'
    if(study) return <circle key={i} cx={x} cy={y} r=".46" fill="none" stroke="var(--signal)" style={{strokeWidth:.04}}/>
    const label=solved ? format(row*col) : i ? '' : '?'
    return <g key={i} className={kind} data-row={row} data-col={col} transform={`translate(${x} ${y})`}>
      <rect x="-.49" y="-.46" width=".98" height=".92" fill="var(--stock)" className="large-value"/>
      <g className="large-mark" style={{'--limit':gap ? gap*1.35 : 7}}>
        {solved && <circle r="1" className="large-glow"/>}
        <circle r={radius} fill="var(--stock)" stroke="var(--signal)" style={{strokeWidth:.05}}/>
        <circle r={radius} fill="var(--signal)" opacity={i ? .07 : .18}/>
        {label && <text y=".026" fontSize={solved||study ? .36 : .56} className={solved||study?'large-value':undefined}
          textLength={label.length>=4 ? .73 : undefined} lengthAdjust="spacingAndGlyphs">{label}</text>}
        {label!=='?' && <circle r=".18" className={label?'large-dot':undefined}/>}
      </g>
    </g>
  })
}

const LargeGrid=memo(function LargeGrid({game,format,title,study,a,b,freshKey,celebrate,view,zoom,light,reveal}) {
  const sheet=useRef(null)
  const [width,setWidth]=useState(0)
  const [ink,setInk]=useState('')
  // The theme is applied by the parent layout effect. Read its ink once
  // after that commit, independently of pan and voice activity.
  useEffect(()=>setInk(getComputedStyle(sheet.current).color),[light])
  useLayoutEffect(()=>{
    const measure=()=>setWidth(sheet.current.clientWidth)
    measure()
    const observer=new ResizeObserver(measure)
    observer.observe(sheet.current)
    return ()=>observer.disconnect()
  },[])
  const {filled,total}=useMemo(()=>{
    const filled=new Uint8Array(span*span)
    let total=0
    for(let i=0;i<game.times.length;i++) {
      const [r,c]=game.deck[i]
      filled[r*span+c]=filled[c*span+r]=1
      total+=r===c?1:2
    }
    return {filled,total}
  },[game])
  const missing=useMemo(()=>reveal ? filled.map(n=>1-n) : null,[filled,reveal])
  const {x=0,y=0,scale=zoom||1}=view||{}
  const cell=Math.max(1,width*scale/span)
  const detail=cell>=detailAt
  const count=Math.min(span,Math.ceil(span*(study?1:2)/scale)+4)
  const start=offset=>Math.max(0,Math.min(span-count,Math.round(span*(.5-offset/scale)-count/2)))
  const pitch=Math.min(Math.ceil(cell*(window.devicePixelRatio||1)),Math.floor(2048/count))
  const fresh=!study && freshKey!=null && game.deck[game.times.length-1]
  const current=a && b && keyOf(a,b)!==freshKey
  const label=a && b ? format(a)+' × '+format(b)+(study?' = '+format(a*b):'') : ''
  return <div className="large-grid" ref={sheet} role="img" aria-label={label ? title+' · '+label : title}
    dir="ltr" data-filled={total} data-detail={detail}
    style={{'--tile-px':cell,'--detail-at':detailAt}}>
    <svg viewBox={box} fill="none" aria-hidden="true">
      <path d={minor} stroke="var(--hair)" style={{strokeWidth:'min(.082px,.8px / var(--tile-px))'}}/>
      <path d={major} stroke="var(--axis)" style={{strokeWidth:'min(.14px,1px / var(--tile-px))'}}/>
      <path d={`M1 0v${size}h${size}`} stroke="var(--axis)" style={{strokeWidth:'min(.24px,1.5px / var(--tile-px))'}}/>
      {a && b && <path d={`M1 ${size-a+.5}h${b} M${b+.5} ${size}v-${a}`} stroke="var(--wash)" style={{strokeWidth:1}}/>}
      <g className="large-dot" fill="var(--quiet)" style={{fontSize:'max(.58px,8.3px / var(--tile-px))'}}>
        {tens.map(n=><g key={n}>
          {(!a || Math.abs(a-n)*cell>12) && <text x=".56" textAnchor="end" y={size-n+.5}>{format(n)}</text>}
          {(!b || Math.abs(b-n)*cell>19) && <text x={n+.5} y={size+.5+5/cell}>{format(n)}</text>}
        </g>)}
        {a && b && <g fill="var(--signal)" style={{fontSize:'max(.64px,10px / var(--tile-px))'}}>
          <text x=".56" textAnchor="end" y={size-a+.5}>{format(a)}</text>
          <text x={b+.5} y={size+.5+5/cell}>{format(b)}</text>
        </g>}
      </g>
    </svg>
    {ink && <Overview {...{filled,ink}}/>}
    {ink && <Detail {...{filled,format,ink,pitch}} count={detail ? count : 0} left={start(x)} top={start(y)}/>}
    {ink && reveal && <div className="large-peek" aria-hidden="true">
      <Overview filled={missing} ink={ink}/>
      <Detail filled={missing} {...{format,ink,pitch}} count={detail ? count : 0} left={start(x)} top={start(y)}/>
    </div>}
    <svg viewBox={box} fill="var(--signal)" aria-hidden="true">
      {current && <Marks pair={[a,b]} {...{format,study}}/>}
      {fresh && <Marks key={freshKey} pair={fresh} format={format} solved/>}
    </svg>
    {celebrate && <div className="large-ripple"/>}
  </div>
})

export default LargeGrid
