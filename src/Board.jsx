import React, {memo, useLayoutEffect, useRef, useState, useEffect} from 'react'
import {keyOf, side} from './game.js'
import LargeGrid from './LargeGrid.jsx'
import {overview,pairFrame,frameTransform} from './camera.js'
import {useExplore} from './useExplore.js'
import './motion.css'

const range = Array.from({length:side}, (_,i)=>i+1)
const rows = [...range].reverse()
const bound = value => Math.max(-1, Math.min(1, value))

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
    const homeX = (center-5.5)/15
    const homeY = (5.5-center)/12
    function aim(x, y, focus) {
      // Both angles stay positive, so the lower-left origin remains closest.
      const pitch=15 - y*3.6
      const yaw=12.6 + x*4.4
      const roll=-2.4 - x*1.6
      const width=sheet.clientWidth
      sheet.style.setProperty('--pose',`translate(-.1%,-1.2%) perspective(${width*2.65}px) rotateZ(${roll}deg) rotateX(${pitch}deg) rotateY(${yaw}deg) scale(var(--board-scale,.956))`)
      sheet.style.setProperty('--plane-shift',((focus-5)*width/11)+'px')
      lines.forEach((line,index)=>{
        const distance=Math.max(0,Math.abs(index-focus)-1.35-(a ? Math.abs(a-b)*.35 : 0))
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
  study=false, zoom=1, onZoom, onInspect, cell, following, rapid=false, size, light, zoomBy, onPause, expansion}) {
  const surface = useRef(null)
  const [tracked,setTracked]=useState(null)
  const large=size!==side
  const manual=zoom>1
  const projected=tilted && !manual && !large
  const [a,b] = study && manual && cell ? [cell.row,cell.col] : (!study && pair) || []
  const fresh=study ? null : solvedPair
  const freshKey=fresh && keyOf(...fresh)
  const finished=!study && !pair

  // A new game object means an accepted answer. Pull back immediately,
  // then wait at full size. Rapid replies replace the pending destination
  // without blocking the next question or adding animation to a queue.
  useEffect(()=>{
    if(!following || study || !pair || manual || !game.times.length) return
    const delay=setTimeout(()=>setTracked(game),1750)
    return ()=>clearTimeout(delay)
  },[game,following,study,manual,!!pair])
  const tracking=following && !study && pair && !fresh && (!game.times.length || tracked===game)
  const auto=tracking ? pairFrame(pair,size) : overview
  const [controls,hand]=useExplore({surface,study,zoom,onZoom,paused,onInspect,cell,auto,zoomBy,onPause,
    enabled:!finished,size})
  const view=manual ? hand : auto
  const framing={'--travel':frameTransform(view)}
  useLens(surface,projected,rapid ? null : a,rapid ? null : b,paused,rapid)
  const boardClass = ['paper-stack', projected && 'tilted', finished && 'finished', finished && celebrate && 'celebrate',
    study && 'study', manual && 'inspecting', large && 'large', expansion && 'unfolding']
  return <div className="viewfinder"><div ref={surface} className={boardClass.filter(Boolean).join(' ')} {...controls}
    data-zoom={zoom} aria-label={study ? title : undefined}>
    <div className="board-camera" data-aim={!manual && tracking ? pair.join('-') : undefined}
      data-scale={view.scale} style={framing}>
      {expansion && <div className="origin" aria-hidden="true"><Grid game={expansion} format={format}/></div>}
      {!large && <div className="stock-plane" aria-hidden="true"><span/></div>}
      {large ? <LargeGrid {...{study,game,format,title,a,b,freshKey,celebrate,view,zoom,light}}/> :
        <Grid {...{study,game,format,title,a,b,freshKey,celebrate}}/>}
    </div>
  </div></div>
})

export default Board
