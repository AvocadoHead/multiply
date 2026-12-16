import React, {useEffect, useRef, useState, useMemo} from 'react'
import {division,rankingLink} from './division.js'
import divisions from './locales/divisions.js'
import {Bot, UserRound, ChevronLeft, Check, Flag, MonitorSmartphone, Play, RotateCcw, Search, X} from 'lucide-react'
import {Seconds} from './Clock.jsx'
import Microphone from './Microphone.jsx'
import community from './locales/community.js'
import {World, Feedback, Contact} from './Community.jsx'
import PracticeMenu, {pairLabels} from './PracticeMenu.jsx'
import History from './History.jsx'
import {RoundReport} from './Round.jsx'
import {readHistory} from './history.js'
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

export default function Dialog({kind, close, prepare, level, unlocked, selectMode, format, t, language, choice, automatic, select, voiceCopy, consent, copy, settings, error, historyProps,score,game,stats,lens,ranked,controls}) {
  const ref = useRef(null)
  const [panel,setPanel]=useState(null)
  const [localBoard,setLocalBoard]=useState(historyProps.size)
  const [,refreshLocal]=useState(0)
  const link=kind==='world' && rankingLink(location.hash)
  const [group,setGroup]=useState(link?.group || division)
  const divisionText=divisions[language] || divisions.en
  const [worldBoard,setWorldBoard]=useState(kind==='world' ? link?.size || ranked || 10 : historyProps.size)
  const labels=community[language] || community.en
  const page=panel || kind
  const previous=kind==='history'?(progress[language] || progress.en)[2]:kind==='round'?controls.round:t.help
  // Ranking fragments contain no credentials. Keep invitation and challenge links intact.
  useEffect(()=>{
    if(page!=='world' || (location.hash && !rankingLink(location.hash))) return
    const hash='#ranking='+group+'-'+worldBoard
    const path=location.pathname+location.search
    history.replaceState(history.state,'',path+hash)
    return ()=>{
      if(location.hash===hash) history.replaceState(history.state,'',path)
    }
  },[page,group,worldBoard])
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
  return <dialog ref={ref} data-view={page} aria-labelledby="dialog-heading" onCancel={e=>{if(panel){e.preventDefault();setPanel(null)}else close()}}
    onClick={e=>{if(e.target === e.currentTarget) close()}}>
    <div className="dialog-content">
      <header>
        {panel && <button className="tool community-back" data-action="back" aria-label={previous} onClick={()=>setPanel(null)}><ChevronLeft/></button>}
        <h2 id="dialog-heading" tabIndex={-1}>{page==='world' ? labels[0] : page==='feedback' ? labels[5] : page==='groups' ? (groups[language] || groups.en)[0] :
          page==='challenge' ? (progress[language] || progress.en)[7] :
          page==='history' ? (progress[language] || progress.en)[2] :
          page==='round' ? controls.round :
          page==='practice' ? lens[2] : page==='mic' ? voiceCopy[0] : page==='restart' ? (math ? '↻ ?' : t.confirm) : t[kind]}</h2>
        <button className="tool" aria-label={t.close} onClick={close}><X/></button>
      </header>
      {page==='challenge' && <div className="challenge-intro">
        <p><Flag size={24}/><Seconds ms={historyProps.target} language={language}/></p>
        <button className="primary" data-action="play-challenge" onClick={close}>
          <Play size={18}/>{math?'1 × 2':t.title}
        </button>
      </div>}
      {page==='world' && <>
        <div className="rank-division" role="group" aria-label={labels[0]}>
          {['human','agent'].map((kind,i)=><button key={kind} data-division={kind}
            aria-pressed={group===kind} onClick={()=>setGroup(kind)}>
            {!math && (i ? <Bot size={18}/> : <UserRound size={17}/>)}{divisionText[i]}
          </button>)}
        </div>
        <nav className="rank-switch" aria-label={controls.compare}>
          {[5,10,100].map(n=><button key={n} data-world-board={n} aria-pressed={worldBoard===n}
            onClick={()=>setWorldBoard(n)}><bdi dir="ltr">{format(1)}–{format(n)}</bdi></button>)}
        </nav>
        <World key={group+worldBoard} size={worldBoard} score={group===division && ranked===worldBoard?score:null}
          {...{language,format,labels,group,divisionText}}/>
      </>}
      {page==='round' && <RoundReport {...{game,stats,format,t,lens,language,ranked}}
        compare={()=>{setGroup(division);setWorldBoard(ranked);setPanel('world')}}/>}
      {page==='feedback' && <Feedback {...{language,labels}}/>}
      {page==='history' && <>
        <nav className="rank-switch" aria-label={controls.local}>
          {[5,10,100].map(n=><button key={n} data-local-board={n} aria-pressed={localBoard===n}
            onClick={()=>setLocalBoard(n)}><bdi dir="ltr">{format(1)}–{format(n)}</bdi></button>)}
        </nav>
        <History key={localBoard} {...{language,format,t,labels}} {...historyProps} size={localBoard}
          target={localBoard===10 ? historyProps.target : null}
          stats={localBoard===historyProps.size ? historyProps.stats : readHistory(localBoard)}
          setStats={next=>{if(localBoard===historyProps.size) historyProps.setStats(next);else refreshLocal(v=>v+1)}}
          setPanel={panel=>{if(panel==='world') {setGroup(division);setWorldBoard(localBoard)} setPanel(panel)}}/>
      </>}
      {page==='groups' && <Groups {...{language,format,t}} score={ranked===10?score:null}/>}
      {page==='language' && <LanguageMenu {...{language,choice,automatic,select,t}}/>}
      {page==='mic' && <Microphone {...{voiceCopy,copy,settings,error,t,close,consent,language}}/>}
      {page==='practice' && <PracticeMenu {...{format,language,level,unlocked,selectMode}}/>}
      {page==='help' && <div className="how">
        <div dir="ltr">{format(2)} × {format(3)} = {format(6)} <Check/></div>
        {!math && <p>{t.enter}</p>}
        <div dir="ltr">{format(2)} × {format(3)} = {format(3)} × {format(2)}</div>
        {!math && <><p>{game.ordered ? pairLabels(language,format)[2] : t.mirrors}</p><p>{t.relax}</p></>}
        <Contact {...{language,labels,setPanel}}/>
        <Privacy language={language}/>
      </div>}
      {page==='restart' && <div className="restart-ready">
        <p>{controls.replaces}</p>
        {game.range && <button className="primary" data-action="same-ready" onClick={()=>prepare(true)}><RotateCcw size={18}/>{controls.sameStart}</button>}
        <button className={game.range ? undefined : 'primary'} data-action="confirm-ready" onClick={()=>prepare(false)}><RotateCcw size={18}/>{controls.classicStart}</button>
        {!game.range && level==='1-100' && <button data-action="same-ready" onClick={()=>prepare(true)}>{controls.sameStart}</button>}
        <button onClick={close}>{math ? '×' : t.cancel}</button>
      </div>}
    </div>
  </dialog>
}
