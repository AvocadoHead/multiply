import React, {memo, useLayoutEffect, useRef, useState, useEffect} from 'react'
import {useReveal} from './useReveal.js'
import {cellKey, side, inRange} from './game.js'
import LargeGrid from './LargeGrid.jsx'
import {overview,pairFrame,frameTransform,classicCorner} from './camera.js'
import {useExplore} from './useExplore.js'
import './motion.css'

const range = Array.from({length:side}, (_,i)=>i+1)
const rows = [...range].reverse()
const bound = value => Math.max(-1, Math.min(1, value))

// The surface responds to a pointer or a swipe, then settles over the new pair.
// Use one focal band for the ink and keep the factors and current answer sharp.
function useLens(surface, tilted, a, b, paused, steady, ordered) {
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
    if(!table) return
    const lines=Array.from(table.tBodies[0].rows)
    const reduced=matchMedia('(prefers-reduced-motion: reduce)')
    const reset=()=>{
      sheet.style.removeProperty('--pose')
      sheet.style.removeProperty('--plane-shift')
      lines.forEach(line=>line.style.removeProperty('--softness'))
    }
    if(!tilted) {reset();return}
    const center = a ? (a+b)/2 : 5.5
    const homeX = ((ordered && b ? b : center)-5.5)/15
    const homeY = (5.5-(ordered && a ? a : center))/12
    const spread = a && !ordered ? Math.abs(a-b)*.35 : 0
    function aim(x, y, focus) {
      // Both angles stay positive, so the lower-left origin remains closest.
      const pitch=15 - y*3.6
      const yaw=12.6 + x*4.4
      const roll=-2.4 - x*1.6
      const width=sheet.clientWidth
      sheet.style.setProperty('--pose',`translate(-.1%,-1.2%) perspective(${width*2.65}px) rotateZ(${roll}deg) rotateX(${pitch}deg) rotateY(${yaw}deg) scale(var(--board-scale,.956))`)
      sheet.style.setProperty('--plane-shift',((focus-5)*width/11)+'px')
      lines.forEach((line,index)=>{
        const distance=Math.max(0,Math.abs(index-focus)-1.35-spread)
        const amount = Math.min(1.05, .05*distance**1.87) * Math.min(1,width/570)
        line.style.setProperty('--softness',amount.toFixed(2)+'px')
      })
    }
    const rest=()=>aim(homeX,homeY, a ? 4.5+homeY*5.4 : 4.5)
    let queued,frame
    const move=event=>{
      if(steady || reduced.matches || sheet.hasAttribute('data-paused')) return
      if(event.pointerType==='touch' && (!event.buttons || sheet.classList.contains('study'))) return
      queued={x:event.clientX,y:event.clientY}
      if(frame!=null) return
      frame=requestAnimationFrame(()=>{
        frame=null
        if(sheet.hasAttribute('data-paused') || reduced.matches) return
        const rect=sheet.getBoundingClientRect()
        const x=bound(2*(queued.x-rect.left)/rect.width-1)
        const y=bound(2*(queued.y-rect.top)/rect.height-1)
        aim(x,y,(y+1)*5.5-.5)
      })
    }
    const stopMove=()=>{
      cancelAnimationFrame(frame)
      frame=null
      rest()
    }
    const release=event=>{if(event.pointerType!=='mouse') stopMove()}
    const change=()=>{if(reduced.matches) reset();else rest()}
    change()
    const controller=new AbortController()
    const observer=new ResizeObserver(change)
    observer.observe(sheet)
    const options={passive:true,signal:controller.signal}
    sheet.addEventListener('pointermove',move,options)
    sheet.addEventListener('pointerdown',move,options)
    sheet.addEventListener('pointerleave',stopMove,options)
    sheet.addEventListener('pointercancel',stopMove,options)
    sheet.addEventListener('pointerup',release,options)
    reduced.addEventListener('change',change,options)
    return ()=>{cancelAnimationFrame(frame);controller.abort();observer.disconnect()}
  },[surface,tilted,a,b,steady,ordered])
}

// Show the array on the target itself if there is no mirror cell.
function DotArray({a,b}) {
  const dots=[]
  const grouped=n=>n+(n>5 ? .42 : 0)
  const r=Math.min(.24,Math.max(a,b)*.085)
  for(let y=0;y<a;y++) for(let x=0;x<b;x++)
    dots.push(<circle key={10*y+x} cx={grouped(x+1)-.5} cy={grouped(y+1)-.5} r={r}/>)
  return <svg className="array-mark" viewBox={`0 0 ${grouped(b)} ${grouped(a)}`} aria-hidden="true">{dots}</svg>
}

// The grid only needs to repaint when the square under inspection changes.
const Grid = memo(function Grid({study,game,format,title,a,b,freshKey,celebrate,reveal}) {
  const solved = new Set(game.deck.slice(0,game.times.length).map(p=>cellKey(game,...p)))
  const heading = (n,selected) => <span className={selected ? 'selected' : ''}>{format(n)}</span>
  return <table aria-label={title} dir="ltr">
    <tbody>{rows.map(r=><tr key={r}>
      <th scope="row">{heading(r,a === r)}</th>
      {range.map(c=>{
        const key = cellKey(game,r,c)
        const filled = solved.has(key)
        const active=inRange([r,c],game.range)
        const primary = a===r && b===c
        const mirror = !game.ordered && b===r && a===c
        const selected = study && primary
        const classes = [
          selected ? 'inspected':'',
          active ? '' : 'outside',
          r===a && c<=b ? 'across':'',
          c===b && r<=a ? 'up':'',
          primary && !study ? 'target' : mirror && !primary ? 'mirror' : '',
          freshKey===key ? 'fresh':''
        ].join(' ')
        const wave = celebrate ? {'--delay':Math.round(Math.hypot(r-1,c-1)*92)+'ms'} : undefined
        return <td key={c} data-row={r} data-col={c} className={classes} data-filled={filled}
          aria-current={selected || undefined} style={wave}>
          {filled ? <span className="product">{format(r*c)}</span> :
            !study && primary ? <span className="mystery">?</span> :
            reveal && (study || !mirror) && <span className="peek" aria-hidden="true" style={{'--col':c,'--top':side-r}}>{format(r*c)}</span>}
          {!study && !filled && (game.ordered ? primary : mirror) && <DotArray a={a} b={b}/>}
        </td>
      })}
    </tr>)}</tbody>
    <tfoot><tr><th scope="col" className="corner">×</th>
      {range.map(n=><th key={n} scope="col">{heading(n,b===n)}</th>)}
    </tr></tfoot>
  </table>
})

const Board = memo(function Board({game, pair, fresh:solvedPair, format, title, tilted, paused=false, celebrate=false,
  study=false, zoom=1, onZoom, onInspect, cell, following, rapid=false, size, light, zoomBy, onPause, expansion, ripple, setRipple, hint, waiting=false, returning=false, replayCorner}) {
  const surface = useRef(null)
  const [tracked,setTracked]=useState(null)
  const [afterglow,setAfterglow]=useState(false)
  useEffect(()=>{
    if(study) {setAfterglow(true);return}
    if(!afterglow) return
    const id=setTimeout(()=>setAfterglow(false),310)
    return ()=>clearTimeout(id)
  },[study,afterglow])
  const large=size!==side
  const manual=zoom>1
  const projected=tilted && !large && !(celebrate && !study && !game.range)
  const [a,b] = study && cell ? [cell.row,cell.col] : (!study && pair) || []
  const fresh=study ? null : solvedPair
  const freshKey=fresh && cellKey(game,...fresh)
  const finished=!study && !pair && !waiting

  const tracking=following && !study && pair && tracked===game
  const auto=tracking ? pairFrame(pair,size,game.ordered) : overview
  const {wave,pause}=useReveal({surface,study,size,cell,zoom,ripple,setRipple,onInspect,onPause})
  const [controls,hand]=useExplore({surface,study,wave,zoom,onZoom,paused,onInspect,cell,auto,zoomBy,onPause:pause,
    enabled:!finished,size})
  const reveal=study || afterglow
  const view=returning && large ? classicCorner(size) : manual ? hand : auto
  // Let the whole sheet come back into view before the next close-up.
  // A wide pair or a fast answer may have left the camera at full size.
  const priorScale=useRef(1)
  useEffect(()=>{
    const pullback=priorScale.current>1
    priorScale.current=view.scale
    if(!following || study || !pair || manual || tracking) return
    const delay=setTimeout(()=>setTracked(game),pullback ? 760 : 100)
    return ()=>clearTimeout(delay)
  },[game,following,study,manual,tracking,view.scale,!!pair])
  const framing={'--travel':frameTransform(view)}
  const reach=ripple ? Math.hypot(Math.max(ripple.x,size+1-ripple.x),Math.max(ripple.y,size+1-ripple.y))/(size+1) : 0
  const aperture={'--lens':21/zoom+'cqw','--edge-width':13/zoom+'cqw',...(ripple && {'--reach':reach*100+'cqw'})}
  useLens(surface,projected,rapid || study ? null : a,rapid || study ? null : b,paused,rapid || study,game.ordered)
  const boardClass = ['paper-stack', projected && 'tilted', finished && 'finished', finished && celebrate && 'celebrate',
    study && 'study', manual && 'inspecting', large && 'large', expansion && 'unfolding', returning && large && 'returning']
  return <div className="viewfinder"><div ref={surface} className={boardClass.filter(Boolean).join(' ')} {...controls}
    data-zoom={zoom} data-reveal={study} data-open={!!ripple} style={aperture} aria-label={study ? title+' · '+hint : undefined}>
    <div className="board-camera" data-aim={!returning && !manual && tracking ? pair.join('-') : undefined}
      data-scale={view.scale} style={framing}>
      {expansion && <div className="origin" aria-hidden="true"><Grid game={expansion} format={format}/></div>}
      {!large && <div className="stock-plane" aria-hidden="true"><span/></div>}
      {large ? <LargeGrid {...{study,game,format,title,a,b,freshKey,celebrate,view,zoom,light,reveal}}/> :
        <Grid {...{study,game,format,title,a,b,freshKey,celebrate,reveal}}/>}
    </div>
    {replayCorner && <div className="replay-corner" aria-hidden="true"><Grid game={replayCorner} format={format}/></div>}
  </div></div>
})

export default Board
