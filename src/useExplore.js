import {useLayoutEffect, useRef, useState} from 'react'
import {overview} from './camera.js'

// Pan is a fraction of the paper width, measured from its centre. A pinch,
// a wheel gesture and a tap all use the same bottom-left origin.
export function useExplore({surface,size,study,reveal,zoom,onZoom,paused,onInspect,cell,auto,zoomBy,onPause,enabled}) {
  const [view,setView]=useState(overview)
  const current=useRef(overview)
  const pointers=useRef(new Map())
  const dragged=useRef(false)
  const pinch=useRef(1)
  const span=size+1
  const limit=size===10 ? 3 : 24
  const clamp=n=>Math.min(size,Math.max(1,Math.round(n)))
  const points=pointers.current
  const detail=()=>size===10 ? 2 : Math.min(20,Math.max(9,Math.ceil(4200/surface.current.clientWidth)))

  function position(scale,x,y,selection) {
    const edge=(scale-1)/2
    const bound=n=>Math.min(edge,Math.max(-edge,n))
    const next={scale,x:bound(x),y:bound(y)}
    if(scale>1 && study && reveal) {
      next.row=selection?.row ?? clamp(size/2+next.y*span/scale)
      next.col=selection?.col ?? clamp(size/2-next.x*span/scale)
      if(next.row!==cell?.row || next.col!==cell?.col) onInspect(next.row,next.col)
    }
    current.current=next
    setView(next)
    if(scale!==zoom || (!study && scale===1 && auto.scale>1)) onZoom(scale)
  }
  function frame(scale,row,col) {
    const center=n=>scale*(size/2-n)/span
    position(scale,center(col),-center(row),{row,col})
  }
  function magnify(from,factor,pt={x:0,y:0},dx=0,dy=0) {
    const scale=Math.min(limit,Math.max(1,Math.round(from.scale*factor*100)/100))
    const pivot=(offset,at)=>at+(offset-at)*scale/from.scale
    position(scale,pivot(from.x,pt.x)+dx,pivot(from.y,pt.y)+dy)
  }
  function origin(pt) {
    const rect=surface.current.getBoundingClientRect()
    return {x:(pt.x-rect.left)/rect.width-.5,y:(pt.y-rect.top)/rect.height-.5}
  }
  useLayoutEffect(()=>{
    const {scale,row,col}=current.current
    if(zoom===1) {
      if(scale!==1) position(1,0,0)
    } else if(study && reveal && !cell) {
      magnify(current.current,zoom/scale)
    } else if(study && reveal && cell && (zoom!==scale || cell.row!==row || cell.col!==col)) {
      frame(zoom,cell.row,cell.col)
    } else if(zoom!==scale) magnify(current.current,zoom/scale)
  },[zoom,cell,study,reveal])

  const handlers=useRef(null)
  useLayoutEffect(()=>{
    const start=()=>current.current.scale>1 ? current.current : auto
    const change=delta=>{
      const base=start()
      if(delta<0 && base.scale===1) return onZoom(1)
      magnify(base,(base.scale+delta)/base.scale)
    }
    zoomBy.current=change
    handlers.current=event=>{
      if(!enabled || paused || !event.deltaY || event.altKey || event.metaKey) return
      const unit=event.deltaMode===1 ? 18 : event.deltaMode===2 ? 360 : 1
      const d=Math.max(-240,Math.min(240,event.deltaY*unit))
      event.preventDefault()
      magnify(start(),Math.exp(-d*(event.ctrlKey ? .009 : .0026)),origin({x:event.clientX,y:event.clientY}))
    }
  })
  useLayoutEffect(()=>{
    const sheet=surface.current
    const wheel=event=>handlers.current(event)
    sheet.addEventListener('wheel',wheel,{passive:false})
    return ()=>sheet.removeEventListener('wheel',wheel)
  },[surface])
  useLayoutEffect(()=>{
    points.clear()
    surface.current.removeAttribute('data-dragging')
  },[study,paused,enabled])
  if(!enabled || paused) return [{},view]
  function anchor() {
    const [a,b=a]=points.values()
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,span:Math.hypot(a.x-b.x,a.y-b.y)}
  }
  function down(event) {
    if(event.button!==0 || points.size>=2) return
    dragged.current=points.size>0
    points.set(event.pointerId,{x:event.clientX,y:event.clientY})
    if(points.size===2) pinch.current=(zoom>1?zoom:auto.scale)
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
    const base=current.current.scale>1 ? current.current : auto
    if(!before.span && zoom===1) return
    sheet.toggleAttribute('data-dragging',true)
    if(before.span) pinch.current=Math.min(limit,Math.max(1,pinch.current*after.span/before.span))
    magnify(base,before.span?pinch.current/base.scale:1,origin(before),
      (after.x-before.x)/sheet.clientWidth,(after.y-before.y)/sheet.clientWidth)
  }
  function up(event) {
    if(points.delete(event.pointerId) && !points.size) surface.current.removeAttribute('data-dragging')
  }
  function tap(event) {
    if(event.detail && dragged.current) return
    if(!study) return onPause()
    if(!reveal) return
    const cell=event.target.closest('td')
    const grid=event.target.closest('.large-grid')
    if(cell) frame(Math.max(detail(),zoom),Number(cell.dataset.row),Number(cell.dataset.col))
    else if(grid) {
      const rect=grid.getBoundingClientRect()
      const col=Math.floor((event.clientX-rect.left)/rect.width*span)
      const row=size-Math.floor((event.clientY-rect.top)/rect.height*span)
      frame(Math.max(detail(),zoom),clamp(row),clamp(col))
    } else return
    surface.current.focus({preventScroll:true})
  }
  function key(event) {
    if(!study || !reveal || event.altKey || event.metaKey || event.ctrlKey) return
    const {row=size/2,col=size/2}=current.current
    const step=(r,c)=>frame(zoom===1?detail():zoom,clamp(r),clamp(c))
    switch(event.key) {
      case 'ArrowLeft': step(row,col-1); break
      case 'ArrowRight': step(row,col+1); break
      case 'ArrowUp': step(row+1,col); break
      case 'ArrowDown': step(row-1,col); break
      case 'Enter': case ' ': position(zoom===1?detail():1,0,0); break
      case 'Escape': case '0':
        if(zoom===1) return
        position(1,0,0)
        break
      default: return
    }
    event.preventDefault()
    event.stopPropagation()
  }
  return [{
    ...(study?{tabIndex:0,role:'group','aria-keyshortcuts':'ArrowLeft ArrowRight ArrowUp ArrowDown Enter 0 Escape'}:{}),
    onPointerDown:down,onPointerMove:move,onPointerUp:up,onPointerCancel:up,
    onLostPointerCapture:up,onClick:tap,onKeyDown:key
  },view]
}
