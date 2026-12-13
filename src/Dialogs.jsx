import React, {useEffect, useRef, useState, useMemo} from 'react'
import {Check, Flag, MonitorSmartphone, Play, RotateCcw, Search, X} from 'lucide-react'
import {Seconds} from './Clock.jsx'
import Microphone from './Microphone.jsx'
import History from './History.jsx'
import Groups from './Groups.jsx'
import Privacy from './Privacy.jsx'
import groups from './locales/groups.js'
import progress from './locales/progress.js'
import {autoName, locales, displayName, isRtl} from './i18n.js'

function LanguageMenu({language, choice, automatic, select, t}) {
  const [search,setSearch] = useState('')
  const entries = useMemo(()=>{
    const names = new Intl.Collator(language === 'math' ? 'en' : language)
    return locales.map(code=>({
      code, name:displayName(code), local:displayName(code,language), english:displayName(code,'en')
    })).sort((a,b)=>names.compare(a.local,b.local))
  },[language])
  const simplify = text => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
  const term = simplify(search.trim())
  const results = entries.filter(entry=>Object.values(entry).some(s=>simplify(s).includes(term)))
  return <>
    <label className="search">
      <Search size={18}/>
      <input type="search" aria-label={t.language} placeholder={t.language} dir="auto" value={search} onChange={e=>setSearch(e.target.value)}/>
    </label>
    <div className="languages">
      {!term && <button data-locale="auto" onClick={()=>select('auto')} aria-pressed={choice === 'auto'}>
        <MonitorSmartphone size={19}/><span>{autoName(language)}<small>{displayName(automatic)}</small></span>
        {choice==='auto' && <Check/>}
      </button>}
      {!term && <button data-locale="math" onClick={()=>select('math')} aria-pressed={choice==='math'}>
        <bdi dir="ltr">1 × 2 = 2</bdi>{choice==='math' && <Check/>}
      </button>}
      {results.map(({code,name,local})=>
        <button key={code} data-locale={code} onClick={()=>select(code)} aria-pressed={choice===code}>
          <span><bdi lang={code} dir={isRtl(code)?'rtl':'ltr'}>{name}</bdi>
            {name!==local && <small>{local}</small>}</span>
          {choice===code && <Check size={21}/>}
        </button>)}
      {results.length===0 && <button onClick={()=>setSearch('')}><Search size={18}/>0 <X size={18}/></button>}
    </div>
  </>
}

export default function Dialog({kind, close, restart, format, t, language, choice, automatic, select, voiceCopy, consent, copy, settings, error, historyProps,score}) {
  const ref = useRef(null)
  useEffect(()=>{
    const node = ref.current
    node.showModal()
    return ()=>node.close()
  },[])
  const math = language === 'math'
  return <dialog ref={ref} aria-labelledby="dialog-heading" onCancel={close}
    onClick={e=>{if(e.target === e.currentTarget) close()}}>
    <div className="dialog-content">
      <header>
        <h2 id="dialog-heading">{kind==='groups' ? (groups[language] || groups.en)[0] :
          kind==='challenge' ? (progress[language] || progress.en)[7] :
          kind==='history' ? (progress[language] || progress.en)[2] :
          kind==='mic' ? voiceCopy[0] : kind==='restart' ? (math ? '↻ ?' : t.confirm) : t[kind]}</h2>
        <button className="tool" aria-label={t.close} onClick={close}><X/></button>
      </header>
      {kind==='challenge' && <div className="challenge-intro">
        <p><Flag size={24}/><Seconds ms={historyProps.target} language={language}/></p>
        <button className="primary" data-action="play-challenge" onClick={close}>
          <Play size={18}/>{math?'1 × 2':t.title}
        </button>
      </div>}
      {kind==='history' && <History {...{language,format,t}} {...historyProps}/>}
      {kind==='groups' && <Groups {...{language,format,t,score}}/>}
      {kind==='language' && <LanguageMenu {...{language,choice,automatic,select,t}}/>}
      {kind==='mic' && <Microphone {...{voiceCopy,copy,settings,error,t,close,consent,language}}/>}
      {kind==='help' && <div className="how">
        <div dir="ltr">{format(6)} × {format(7)} = {format(42)} <Check/></div>
        {!math && <p>{t.enter}</p>}
        <div dir="ltr">{format(6)} × {format(7)} = {format(7)} × {format(6)}</div>
        {!math && <><p>{t.mirrors}</p><p>{t.relax}</p></>}
        <Privacy language={language}/>
      </div>}
      {kind==='restart' && <div className="actions">
        <button onClick={close}>{math ? '×' : t.cancel}</button>
        <button className="primary" onClick={restart} aria-label={t.restart}><RotateCcw size={18}/>{!math && t.restart}</button>
      </div>}
    </div>
  </dialog>
}
