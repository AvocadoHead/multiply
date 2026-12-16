import React, {useEffect, useMemo, useRef} from 'react'
import {Bell, RotateCcw, SlidersHorizontal, Timer, Volume2, VolumeX} from 'lucide-react'

export function Seconds({ms,language}) {
  const value=Math.floor(ms/1000)
  const print=useMemo(()=>new Intl.NumberFormat(language==='math' ? 'en' : language,{
    style:'unit',unit:'second',unitDisplay:'long',numberingSystem:language==='ar'?'arab':undefined
  }).format,[language])
  return <time dateTime={'PT'+value+'S'}>{language==='math' ? value+'″' : print(value)}</time>
}

export default function Clock({ms,language,copy,soundLabel,t,mode,change,open,setOpen,restart,
  labels,volume,changeVolume,mute,answers,toggleAnswers,hearLevel,music,toggleMusic,musicLabel,study,controls,toggleStudy,complete,ready}) {
  const wrap=useRef(null)
  const second=Math.floor(ms/1000)%60
  useEffect(()=>{
    if(!open) return
    const outside=e=>{if(!wrap.current.contains(e.target)) setOpen(false)}
    function escape(e) {
      if(e.key!=='Escape') return
      setOpen(false)
      wrap.current.querySelector('[data-action=clock]').focus()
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
  const stopped=study || ready
  const studyLabel=ready?controls.start:study?controls.resume:controls.pause
  return <div className="clock" ref={wrap}>
    <button type="button" className="tool clock-dial" data-action="study"
      aria-label={t.time+' · '+studyLabel} title={t.time+' · '+studyLabel}
      aria-pressed={stopped} aria-expanded={study} aria-controls="practice-menu" onClick={toggleStudy}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="10" opacity=".55"/>
        <circle cx="12" cy="12" r="10" pathLength="60" strokeDasharray={second+' 60'}
          transform="rotate(-90 12 12)" stroke="var(--signal)"/>
        <path opacity={stopped ? 0 : 1} d={complete ? 'M8.5 12l2.2 2.2 4.8-4.8' : 'M10 8.5v7m4-7v7'}/>
        <path opacity={stopped ? 1 : 0} d="M10 8.5l6 3.5-6 3.5z"/>
      </svg>
      {language!=='math' && <span className="pause-title">{studyLabel}</span>}
    </button>
    <button type="button" className="tool clock-restart" data-action="restart" aria-haspopup="dialog"
      aria-label={controls.restart} title={controls.restart} onClick={restart}><RotateCcw size={18}/></button>
    <button type="button" className="tool clock-settings" data-action="clock" aria-label={label}
      aria-expanded={open} title={label} onClick={()=>setOpen(!open)}>
      <SlidersHorizontal/>
    </button>
    {open && <section className="clock-panel" aria-label={label}>
      <Seconds {...{ms,language}}/>
      <div className="sounds" role="group" aria-label={label}>
        {['tick','bell','off'].map((name,i)=>{
          const Icon=[Timer,Bell,VolumeX][i]
          return <button key={name} data-mode={name} aria-pressed={mode===name}
            onClick={event=>change(event,name)}><Icon size={18}/>{copy[i]}</button>
        })}
      </div>
      <label className="answer-sounds">
        <input type="checkbox" checked={answers} onChange={toggleAnswers}/>
        {labels[6]}
      </label>
      <label className="music-sounds">
        <input type="checkbox" data-action="music" checked={music} onChange={toggleMusic}/>
        {musicLabel}
      </label>
      <div className="level">
        <button className="tool" data-action="mute" aria-pressed={!volume} aria-label={copy[2]+' · '+labels[5]}
          title={copy[2]+' · '+labels[5]} onClick={mute}>{volume ? <Volume2/> : <VolumeX/>}</button>
        <input dir="ltr" type="range" min="0" max="100" value={Math.round(volume*100)} aria-label={labels[5]}
          onChange={event=>changeVolume(event.target.valueAsNumber/100)} onPointerUp={hearLevel}/>
      </div>

    </section>}
  </div>
}
