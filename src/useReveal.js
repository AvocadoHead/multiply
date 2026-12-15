import {useLayoutEffect} from 'react'

// Keep the window in board coordinates. Its radius is measured in screen
// space so the lens stays under the fingertip even as the camera settles.
export function useReveal(surface,reveal,size,cell,zoom) {
  useLayoutEffect(()=>{
    if(!reveal) return
    const sheet=surface.current
    const camera=sheet.querySelector('.board-camera')
    const span=size+1
    function focus(x,y) {
      sheet.style.setProperty('--look-x',x)
      sheet.style.setProperty('--look-y',y)
    }
    focus(cell ? cell.col+.5 : span/2,cell ? size-cell.row+.5 : span/2)
    function follow(e) {
      if(e.isPrimary===false || sheet.hasAttribute('data-dragging')) return
      const td=size===10 && document.elementFromPoint(e.clientX,e.clientY)?.closest('td')
      const box=(td || camera).getBoundingClientRect()
      const x=(e.clientX-box.left)/box.width,y=(e.clientY-box.top)/box.height
      if(td) focus(+td.dataset.col+x,size-td.dataset.row+y)
      else focus(x*span,y*span)
    }
    const controller=new AbortController()
    for(const name of ['pointermove','pointerdown']) sheet.addEventListener(name,follow,{passive:true,signal:controller.signal})
    return ()=>controller.abort()
  },[surface,reveal,size,cell,zoom])
}
