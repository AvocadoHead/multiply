import {useLayoutEffect,useRef} from 'react'

// Store the lens in board units. Reading the transformed cell under the
// pointer keeps the aperture on the ink, even on the tilted paper.
export function useReveal({surface,study,size,cell,zoom,ripple,setRipple,onInspect,onPause}) {
  const pointer=useRef(null)
  const span=size+1
  const clamp=n=>Math.min(size,Math.max(1,n))
  function point(clientX,clientY) {
    const td=size===10 && document.elementFromPoint(clientX,clientY)?.closest('td')
    const box=(td || surface.current.querySelector('.board-camera')).getBoundingClientRect()
    const x=(clientX-box.left)/box.width, y=(clientY-box.top)/box.height
    return td ? {x:+td.dataset.col+x,y:size-td.dataset.row+y} : {x:x*span,y:y*span}
  }
  const center=cell ? {x:cell.col+.5,y:size-cell.row+.5} : {x:span/2,y:span/2}
  function focus({x,y}) {
    const style=surface.current.style
    style.setProperty('--look-x',x)
    style.setProperty('--look-y',y)
  }
  useLayoutEffect(()=>{
    if(!study) return
    const sheet=surface.current
    const p=pointer.current
    focus(ripple || (p && !cell ? point(p.x,p.y) : center))
    if(ripple) {pointer.current=null;return}
    function follow(e) {
      if(e.isPrimary===false || sheet.hasAttribute('data-dragging')) return
      pointer.current={x:e.clientX,y:e.clientY}
      focus(point(e.clientX,e.clientY))
    }
    const controller=new AbortController()
    for(const name of ['pointermove','pointerdown']) sheet.addEventListener(name,follow,{passive:true,signal:controller.signal})
    return ()=>{controller.abort(); pointer.current=null}
  },[surface,study,size,cell,zoom,ripple])

  function pause(event) {
    pointer.current={x:event.clientX,y:event.clientY}
    onPause()
  }
  // Freeze the source when the wave opens. A second tap returns the lens
  // to the new touch point without changing the magnification.
  function wave(event) {
    const origin=event ? point(event.clientX,event.clientY) : center
    if(event) pointer.current={x:event.clientX,y:event.clientY}
    const {x,y}=origin
    focus(origin)
    setRipple(ripple ? null : origin)
    const row=clamp(size-Math.floor(y)),col=clamp(Math.floor(x))
    const clear=ripple && zoom===1
    if(clear) onInspect(null)
    else onInspect(row,col)
    return {row,col}
  }
  return {wave,pause}
}
