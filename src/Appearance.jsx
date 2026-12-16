import React, {useEffect, useRef} from 'react'
import {Aperture, Check, Palette, Shuffle} from 'lucide-react'
import {looks} from './appearance.js'

const copy = {
  he: ['מראה הלוח','נייר','לילה','צבע','ירוק יער','כתום־זהב','כסף','מתחלף','ערכה חדשה אחרי תשובה נכונה'],
  en: ['Board appearance','Paper','Night','Color','Forest','Amber gold','Silver','Rotate themes','A new palette after a correct answer'],
}

export default function Appearance({language, flatLabel, tiltLabel, tilted, toggleTilt, canTilt, look, chooseLook, open, setOpen}) {
  const [title, ...labels] = copy[language] || copy.en
  const wrapper = useRef(null)
  const trigger = useRef(null)
  useEffect(()=>{
    if(!open) return
    function outside(e) {
      if(!wrapper.current?.contains(e.target)) setOpen(false)
    }
    function escape(e) {
      if(e.key!=='Escape') return
      setOpen(false)
      trigger.current?.focus({preventScroll:true})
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

  return <div className="appearance" ref={wrapper}>
    <button ref={trigger} type="button" className="tool" data-action="theme" aria-label={title}
      title={title} aria-expanded={open} aria-controls={open?'appearance-panel':undefined}
      onClick={()=>setOpen(!open)}><Palette/></button>
    {open && <section id="appearance-panel" className="appearance-panel" aria-label={title}>
      <h2>{title}</h2>
      <div className="theme-options" role="group" aria-label={title}>
        {looks.map((name,i)=><button key={name} type="button" data-look={name}
          aria-pressed={look===name} aria-describedby={name==='cycle'?'rotate-help':undefined}
          onClick={()=>chooseLook(name)}>
          <span className="theme-swatch" aria-hidden="true">{name==='cycle'&&<Shuffle size={15}/>}</span>
          <span>{labels[i]}</span>
          {look===name&&<Check className="theme-check" aria-hidden="true" size={15}/>}
        </button>)}
      </div>
      <p id="rotate-help">{labels[7]}</p>
      <button className="appearance-tilt" type="button" data-action="tilt"
        aria-pressed={tilted && canTilt} disabled={!canTilt} onClick={toggleTilt}>
        <Aperture size={18}/>{tilted ? flatLabel : tiltLabel}
      </button>
    </section>}
  </div>
}
