import React, {memo, useLayoutEffect, useRef} from 'react'
import {keyOf, side} from './game.js'
import './motion.css'

const range = Array.from({length:side}, (_,i)=>i+1)
const rows = [...range].reverse()
const bound = value => Math.max(-1, Math.min(1, value))

// Distances are fractions of the board width, measured from its centre.
// This keeps the same part of the table in view after a resize or rotation.
function useStudy(surface, study, zoom, onZoom, paused, onInspect, selection) {
  const view = useRef({x:0,y:0,scale:1})
  const pointers = useRef(new Map())
  const dragged = useRef(false)
  const pinch = useRef(1)

  function position(scale,x,y,cell) {
    const limit=(scale-1)/2
    const clamp=n=>Math.min(limit,Math.max(-limit,n))
    const next={scale,x:clamp(x),y:clamp(y)}
    // The origin is bottom left. An edge square can be selected by tapping it
    // even when the camera cannot centre it without showing empty space.
    const nearest=offset=>Math.min(side,Math.max(1,Math.round(side/2+offset*(side+1)/scale)))
    const row=cell?.row ?? nearest(next.y)
    const col=cell?.col ?? nearest(-next.x)
    if(scale>1) {
      next.row=row
      next.col=col
      if(row!==selection?.row || col!==selection?.col) onInspect(row,col)
    }
    view.current=next
    const camera=surface.current.querySelector('.board-camera')
    camera.style.transform=scale===1 ? '' : `translate(${next.x*100}%,${next.y*100}%) scale(${scale})`
  }
  function frame(scale,row,col) {
    const center=n=>scale*(.5-(n+.5)/(side+1))
    position(scale,center(col),-center(row),{row,col})
    if(zoom!==scale) onZoom(scale)
  }
  useLayoutEffect(()=>{
    const {scale,row,col}=view.current
    const next=study ? zoom : 1
    // Do not recenter during a drag or pinch. The hand already placed the
    // camera, even if its exact centre is between two squares.
    if(next===1) {
      if(scale!==1) position(1,0,0)
    } else if(selection && (next!==scale || selection.row!==row || selection.col!==col)) {
      frame(next,selection.row,selection.col)
    } else if(next!==scale) position(next,0,0)
  },[study,zoom,selection])
  useLayoutEffect(()=>{
    if(!study || paused) {
      pointers.current.clear()
      surface.current.removeAttribute('data-dragging')
    }
  },[study,paused,surface])
  if(!study || paused) return {}

  function change(scale,x,y) {
    const before=view.current.scale
    position(scale,x,y)
    if(scale!==before) onZoom(scale)
  }
  const points=pointers.current
  function anchor() {
    const [a,b=a]=points.values()
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,span:Math.hypot(a.x-b.x,a.y-b.y)}
  }
  function down(event) {
    if(event.button!==0 || points.size>=2) return
    dragged.current=points.size>0
    points.set(event.pointerId,{x:event.clientX,y:event.clientY})
    if(points.size===2) pinch.current=view.current.scale
    event.target.setPointerCapture(event.pointerId)
  }
  function move(event) {
    if(!points.has(event.pointerId)) return
    const before=anchor()
    if(!dragged.current && Math.hypot(event.clientX-before.x,event.clientY-before.y)<5) return
    dragged.current=true
    points.set(event.pointerId,{x:event.clientX,y:event.clientY})
    const after=anchor()
    const sheet=surface.current
    sheet.toggleAttribute('data-dragging',true)
    const rect=sheet.getBoundingClientRect()
    const {x,y,scale}=view.current
    // Retain sub-step motion between events, but keep the slider in hundredths.
    if(before.span) pinch.current=Math.min(3,Math.max(1,pinch.current*after.span/before.span))
    const next=before.span ? Math.round(pinch.current*100)/100 : scale
    // Keep the point between the fingers under their moving midpoint.
    const pan=(offset,a,b,start)=>offset+(b-a)/rect.width+
      ((a-start)/rect.width-.5-offset)*(1-next/scale)
    change(next,pan(x,before.x,after.x,rect.left),pan(y,before.y,after.y,rect.top))
  }
  function up(event) {
    if(points.delete(event.pointerId) && !points.size) surface.current.removeAttribute('data-dragging')
  }
  function tap(event) {
    const cell=event.target.closest('td')
    if(!cell || (event.detail && dragged.current)) return
    frame(Math.max(2,view.current.scale),Number(cell.dataset.row),Number(cell.dataset.col))
    surface.current.focus({preventScroll:true})
  }
  function key(event) {
    if(event.altKey || event.metaKey || event.ctrlKey) return
    const {scale,row=5,col=5}=view.current
    const step=(r,c)=>frame(scale===1?2:scale,Math.min(side,Math.max(1,r)),Math.min(side,Math.max(1,c)))
    switch(event.key) {
      case 'ArrowLeft': step(row,col-1); break
      case 'ArrowRight': step(row,col+1); break
      case 'ArrowUp': step(row+1,col); break
      case 'ArrowDown': step(row-1,col); break
      case 'Enter': case ' ': change(scale===1?2:1,0,0); break
      case 'Escape': case '0':
        if(scale===1) return
        change(1,0,0)
        break
      default: return
    }
    event.preventDefault()
    event.stopPropagation()
  }
  return {
    tabIndex:0,role:'group','aria-keyshortcuts':'ArrowLeft ArrowRight ArrowUp ArrowDown Enter 0 Escape',
    onPointerDown:down,onPointerMove:move,onPointerUp:up,onPointerCancel:up,
    onLostPointerCapture:up,onClick:tap,onKeyDown:key
  }
}

// The surface responds to a pointer or a swipe, then settles over the new pair.
// Use one focal band for the ink and keep the factors and current answer sharp.
function useLens(surface, tilted, a, b, paused, steady) {
  useLayoutEffect(()=>{
    const sheet=surface.current
    const sync=()=>sheet.toggleAttribute('data-paused',paused || document.hidden)
    sync()
    document.addEventListener('visibilitychange',sync)
    return ()=>document.removeEventListener('visibilitychange',sync)
  },[surface,paused])

  useLayoutEffect(()=>{
    const sheet=surface.current
    const table=sheet.querySelector('table')
    const lines=Array.from(table.tBodies[0].rows)
    const reduced=matchMedia('(prefers-reduced-motion: reduce)')
    const reset=()=>{
      sheet.style.removeProperty('--pose')
      sheet.style.removeProperty('--plane-shift')
      sheet.style.removeProperty('--lamp-x')
      sheet.style.removeProperty('--lamp-y')
      lines.forEach(line=>line.style.removeProperty('--softness'))
    }
    if(!tilted) {reset();return}
    const homeX = a ? (b-5.5)/15 : 0
    const homeY = a ? (5.5-a)/12 : 0
    function aim(x, y, focus) {
      // Both angles stay positive, so the lower-left origin remains closest.
      const pitch=15 - y*3.6
      const yaw=12.6 + x*4.4
      const roll=-2.4 - x*1.6
      const width=sheet.clientWidth
      sheet.style.setProperty('--pose',`translate(.7%,-1.9%) perspective(${width*2.65}px) rotateZ(${roll}deg) rotateX(${pitch}deg) rotateY(${yaw}deg) scale(var(--board-scale,.98))`)
      sheet.style.setProperty('--plane-shift',((focus-5)*width/11)+'px')
      sheet.style.setProperty('--lamp-x', (39 + x*21)+'%')
      sheet.style.setProperty('--lamp-y', (61 + y*25)+'%')
      lines.forEach((line,index)=>{
        const distance=Math.max(0,Math.abs(index-focus)-1.35)
        const amount = Math.min(1.05, .05*distance**1.87) * Math.min(1,width/570)
        line.style.setProperty('--softness',amount.toFixed(2)+'px')
      })
    }
    const rest=()=>aim(homeX,homeY, a ? 4.5+homeY*5.4 : 4.5)
    const move=event=>{
      if(steady || reduced.matches || sheet.hasAttribute('data-paused')) return
      if(event.pointerType==='touch' && (!event.buttons || sheet.classList.contains('study'))) return
      const rect=sheet.getBoundingClientRect()
      const x=bound(2*(event.clientX-rect.left)/rect.width-1)
      const y=bound(2*(event.clientY-rect.top)/rect.height-1)
      aim(x,y,(y+1)*5.5-.5)
    }
    const release=event=>{if(event.pointerType!=='mouse') rest()}
    const change=()=>{if(reduced.matches) reset();else rest()}
    change()
    const controller=new AbortController()
    const observer=new ResizeObserver(change)
    observer.observe(sheet)
    const options={passive:true,signal:controller.signal}
    sheet.addEventListener('pointermove',move,options)
    sheet.addEventListener('pointerdown',move,options)
    sheet.addEventListener('pointerleave',rest,options)
    sheet.addEventListener('pointercancel',rest,options)
    sheet.addEventListener('pointerup',release,options)
    reduced.addEventListener('change',change,options)
    return ()=>{controller.abort();observer.disconnect()}
  },[surface,tilted,a,b,steady])
}

// The grid only needs to repaint when the square under inspection changes.
const Grid = memo(function Grid({study,game,format,title,a,b,freshKey,celebrate}) {
  const solved = !study && new Set(game.deck.slice(0,game.times.length).map(p=>keyOf(...p)))
  const heading = (n,selected) => <span className={selected ? 'selected' : ''}>{format(n)}</span>
  return <table aria-label={title} dir="ltr">
    <tbody>{rows.map(r=><tr key={r}>
      <th scope="row">{heading(r,a === r)}</th>
      {range.map(c=>{
        const filled = study || solved.has(keyOf(r,c))
        const primary = a===r && b===c
        const mirror = b===r && a===c
        const selected = study && primary
        const classes = [
          selected ? 'inspected':'',
          r===a && c<=b ? 'across':'',
          c===b && r<=a ? 'up':'',
          primary && !study ? 'target' : mirror && !primary ? 'mirror' : '',
          freshKey===keyOf(r,c) ? 'fresh':''
        ].join(' ')
        const wave = celebrate ? {'--delay':Math.round(Math.hypot(r-1,c-1)*92)+'ms'} : undefined
        return <td key={c} data-row={r} data-col={c} className={classes} data-filled={filled}
          aria-current={selected || undefined} style={wave}>
          {study ? <button type="button" className="product" tabIndex={-1}
            aria-label={`${format(r)} × ${format(c)} = ${format(r*c)}`}>{format(r*c)}</button> :
            filled ? <span className="product">{format(r*c)}</span> :
            primary ? <span className="mystery">?</span> : mirror ? <span className="ghost"/> : null}
        </td>
      })}
    </tr>)}</tbody>
    <tfoot><tr><th scope="col" className="corner">×</th>
      {range.map(n=><th key={n} scope="col">{heading(n,b===n)}</th>)}
    </tr></tfoot>
  </table>
})

const Board = memo(function Board({game, pair, fresh:solvedPair, format, title, tilted, paused=false, celebrate=false,
  study=false, zoom=1, onZoom, onInspect, cell, following, rapid=false}) {
  const inspecting=study && zoom>1
  const projected=tilted && !inspecting
  const [a,b] = inspecting && cell ? [cell.row,cell.col] : (!study && pair) || []
  const fresh=study ? null : solvedPair
  const freshKey=fresh && keyOf(...fresh)
  // Frame the actual square, including the left and bottom axes. Leave
  // some of its position in the frame so corners still feel like corners.
  // A spoken answer advances the input immediately. Let its light settle
  // before tracking the next question, with no queued animation callbacks.
  const aim=following && !study && (fresh || pair)
  const scale=fresh ? 2.02 : 1.69
  // The far edge recedes with the tilt. Keep more of the grid in frame there.
  const offset=n=>(side/2-n)*(scale-(n>side/2 ? .75 : .65))*100/(side+1)
  const framing=aim ? {
    '--travel':`translate3d(${offset(aim[1])}%,${-offset(aim[0])}%,0) scale(${scale})`
  } : undefined
  const surface = useRef(null)
  // Retain the slow drift, but keep a fixed focal plane between spoken answers.
  useLens(surface,projected,rapid ? null : a,rapid ? null : b,paused,rapid)
  const controls=useStudy(surface,study,zoom,onZoom,paused,onInspect,cell)
  const finished=!study && !pair
  const boardClass = ['paper-stack', projected && 'tilted', finished && 'finished', finished && celebrate && 'celebrate',
    study && 'study', inspecting && 'inspecting']
  return <div className="viewfinder"><div ref={surface} className={boardClass.filter(Boolean).join(' ')} {...controls}
    data-zoom={study ? zoom : undefined} aria-label={study ? title : undefined}>
    <div className="board-camera" data-focus={rapid ? undefined : freshKey} data-aim={aim ? aim.join('-') : undefined} style={framing}>
      <div className="stock-plane" aria-hidden="true"/>
      <Grid {...{study,game,format,title,a,b,freshKey,celebrate}}/>
    </div>
  </div></div>
})

export default Board
