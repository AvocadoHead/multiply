import React, {useEffect, useRef, useState, useMemo} from 'react'
import {ChevronLeft, Check, Flag, MonitorSmartphone, Play, RotateCcw, Search, X} from 'lucide-react'
import {Seconds} from './Clock.jsx'
import Microphone from './Microphone.jsx'
import community from './locales/community.js'
import {World, Feedback, Contact} from './Community.jsx'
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
  const [panel,setPanel]=useState(null)
  const labels=community[language] || community.en
  const page=panel || kind
  const previous=kind==='history'?(progress[language] || progress.en)[2]:t.help
  const last=useRef(null)
  useEffect(()=>{
    if(panel) ref.current.querySelector('#dialog-heading').focus({preventScroll:true})
    else if(last.current) ref.current.querySelector('[data-action='+last.current+']')?.focus()
    last.current=panel
  },[panel])
  useEffect(()=>{
    const node = ref.current
    node.showModal()
    return ()=>node.close()
  },[])
  const math = language === 'math'
  return <dialog ref={ref} aria-labelledby="dialog-heading" onCancel={e=>{if(panel){e.preventDefault();setPanel(null)}else close()}}
    onClick={e=>{if(e.target === e.currentTarget) close()}}>
    <div className="dialog-content">
      <header>
        {panel && <button className="tool community-back" data-action="back" aria-label={previous} onClick={()=>setPanel(null)}><ChevronLeft/></button>}
        <h2 id="dialog-heading" tabIndex={-1}>{page==='world' ? labels[0] : page==='feedback' ? labels[5] : page==='groups' ? (groups[language] || groups.en)[0] :
          page==='challenge' ? (progress[language] || progress.en)[7] :
          page==='history' ? (progress[language] || progress.en)[2] :
          page==='mic' ? voiceCopy[0] : page==='restart' ? (math ? '↻ ?' : t.confirm) : t[kind]}</h2>
        <button className="tool" aria-label={t.close} onClick={close}><X/></button>
      </header>
      {page==='challenge' && <div className="challenge-intro">
        <p><Flag size={24}/><Seconds ms={historyProps.target} language={language}/></p>
        <button className="primary" data-action="play-challenge" onClick={close}>
          <Play size={18}/>{math?'1 × 2':t.title}
        </button>
      </div>}
      {page==='world' && <World {...{language,format,labels,score}}/>}
      {page==='feedback' && <Feedback {...{language,labels}}/>}
      {page==='history' && <History {...{language,format,t,labels,setPanel}} {...historyProps}/>}
      {page==='groups' && <Groups {...{language,format,t,score}}/>}
      {page==='language' && <LanguageMenu {...{language,choice,automatic,select,t}}/>}
      {page==='mic' && <Microphone {...{voiceCopy,copy,settings,error,t,close,consent,language}}/>}
      {page==='help' && <div className="how">
        <div dir="ltr">{format(2)} × {format(3)} = {format(6)} <Check/></div>
        {!math && <p>{t.enter}</p>}
        <div dir="ltr">{format(2)} × {format(3)} = {format(3)} × {format(2)}</div>
        {!math && <><p>{t.mirrors}</p><p>{t.relax}</p></>}
        <Contact {...{language,labels,setPanel}}/>
        <Privacy language={language}/>
      </div>}
      {page==='restart' && <div className="actions">
        <button onClick={close}>{math ? '×' : t.cancel}</button>
        <button className="primary" onClick={restart} aria-label={t.restart}><RotateCcw size={18}/>{!math && t.restart}</button>
      </div>}
    </div>
  </dialog>
}
