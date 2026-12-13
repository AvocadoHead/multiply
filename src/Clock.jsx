import React, {useEffect, useMemo, useRef} from 'react'
import {Bell, RotateCcw, Timer, VolumeX} from 'lucide-react'

export function Seconds({ms,language}) {
  const value=Math.floor(ms/1000)
  const print=useMemo(()=>new Intl.NumberFormat(language==='math' ? 'en' : language,{
    style:'unit',unit:'second',unitDisplay:'long',numberingSystem:language==='ar'?'arab':undefined
  }).format,[language])
  return <time dateTime={'PT'+value+'S'}>{language==='math' ? value+'″' : print(value)}</time>
}

export default function Clock({ms,language,copy,soundLabel,t,mode,change,open,setOpen,restart}) {
  const wrap=useRef(null)
  const second=Math.floor(ms/1000)%60
  useEffect(()=>{
    if(!open) return
    const outside=e=>{if(!wrap.current.contains(e.target)) setOpen(false)}
    function escape(e) {
      if(e.key!=='Escape') return
      setOpen(false)
      wrap.current.querySelector('button').focus()
    }
    document.addEventListener('pointerdown',outside)
    document.addEventListener('focusin',outside)
    document.addEventListener('keydown',escape)
    return ()=>{
      document.removeEventListener('pointerdown',outside)
      document.removeEventListener('focusin',outside)
      document.removeEventListener('keydown',escape)
    }
  },[open,setOpen])
  const label=t.time+' · '+soundLabel
  return <div className="clock" ref={wrap}>
    <button className="tool" data-action="clock" aria-label={label} aria-expanded={open} title={label}
      onClick={()=>setOpen(!open)}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden="true">
        <circle cx="12" cy="12" r="10" opacity=".55"/>
        <circle cx="12" cy="12" r="10" pathLength="60" strokeDasharray={second+' 60'}
          transform="rotate(-90 12 12)" stroke="var(--signal)"/>
        <path d="M12 6v6l3.5 2"/>
      </svg>
    </button>
    {open && <section className="clock-panel" aria-label={label}>
      <Seconds {...{ms,language}}/>
      <div className="sounds" role="group" aria-label={soundLabel}>
        {['tick','bell','off'].map((name,i)=>{
          const Icon=[Timer,Bell,VolumeX][i]
          return <button key={name} data-mode={name} aria-pressed={mode===name}
            onClick={event=>change(event,name)}><Icon size={18}/>{copy[i]}</button>
        })}
      </div>
      <button className="reset" onClick={restart}><RotateCcw size={16}/>{t.restart}</button>
    </section>}
  </div>
}
