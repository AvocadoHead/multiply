import React, {memo, useLayoutEffect, useRef} from 'react'
import {keyOf, side} from './game.js'
import './motion.css'

const range = Array.from({length:side}, (_,i)=>i+1)
const rows = [...range].reverse()
const bound = value => Math.max(-1, Math.min(1, value))

// The surface responds to a pointer or a swipe, then settles over the new pair.
// Use one focal band for the ink and keep the factors and current answer sharp.
function useLens(surface, tilted, a, b, paused) {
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
      const pitch=14 - y*4
      const yaw=12 + x*5
      const roll=-2.2 - x*1.8
      const width=sheet.clientWidth
      sheet.style.setProperty('--pose',`perspective(${width*2.25}px) rotateZ(${roll}deg) rotateX(${pitch}deg) rotateY(${yaw}deg) scale(.91)`)
      sheet.style.setProperty('--plane-shift',((focus-5)*width/11)+'px')
      sheet.style.setProperty('--lamp-x', (39 + x*21)+'%')
      sheet.style.setProperty('--lamp-y', (61 + y*25)+'%')
      lines.forEach((line,index)=>{
        const distance=Math.max(0,Math.abs(index-focus)-1.35)
        const amount = Math.min(1.28, .058*distance**1.87) * (width<450?.68:1)
        line.style.setProperty('--softness',amount.toFixed(2)+'px')
      })
    }
    const rest=()=>aim(homeX,homeY, a ? 4.5+homeY*5.4 : 4.5)
    const move=event=>{
      if(reduced.matches || sheet.hasAttribute('data-paused')) return
      if(event.pointerType==='touch' && !event.buttons) return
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
  },[surface,tilted,a,b])
}

const Board = memo(function Board({game, pair, fresh, format, title, tilted, paused=false, celebrate=false}) {
  const [a,b] = pair || []
  const freshKey=fresh && keyOf(...fresh)
  const surface = useRef(null)
  useLens(surface,tilted,a,b,paused)
  const solved = new Set(game.deck.slice(0,game.times.length).map(p=>keyOf(...p)))
  const heading = (n,selected) => <span className={selected ? 'selected' : ''}>{format(n)}</span>
  const boardClass = ['paper-stack', tilted && 'tilted', !pair && 'finished', !pair && celebrate && 'celebrate']
  return <div ref={surface} className={boardClass.filter(Boolean).join(' ')}>
    <div className="stock-plane" aria-hidden="true"/>
    <table aria-label={title} dir="ltr">
      <tbody>{rows.map(r=><tr key={r}>
        <th scope="row">{heading(r,a === r)}</th>
        {range.map(c=>{
          const filled = solved.has(keyOf(r,c))
          const primary = a===r && b===c
          const mirror = b===r && a===c
          const classes = [
            r===a && c<=b ? 'across':'',
            c===b && r<=a ? 'up':'',
            primary ? 'target' : mirror ? 'mirror' : '',
            freshKey===keyOf(r,c) ? 'fresh':''
          ].join(' ')
          const wave = celebrate ? {'--delay':Math.round(Math.hypot(r-1,c-1)*92)+'ms'} : undefined
          return <td key={c} data-row={r} data-col={c} className={classes} data-filled={filled} style={wave}>
            {filled ? <span className="product">{format(r*c)}</span> :
              primary ? <span className="mystery">?</span> : mirror ? <span className="ghost"/> : null}
          </td>
        })}
      </tr>)}</tbody>
      <tfoot><tr><th scope="col" className="corner">×</th>
        {range.map(n=><th key={n} scope="col">{heading(n,b===n)}</th>)}
      </tr></tfoot>
    </table>
  </div>
})

export default Board
