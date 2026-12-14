import React, {useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback} from 'react'
import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
import {Globe2, Aperture, RotateCcw, CircleHelp, Delete, Check, Sun, Moon, ChevronDown, Keyboard, CornerDownLeft, X, Mic, Square, CaseSensitive} from 'lucide-react'
import {BookOpen, Play, Pause, Scan, Focus, Flag, Trophy, Minus, Plus, Expand} from 'lucide-react'
import {currentChallenge} from './History.jsx'
import {openingGroup} from './Groups.jsx'
import {countPractice} from './online.js'
import {readHistory,recordFinish} from './history.js'
import progressText from './locales/progress.js'
import Clock, {Seconds} from './Clock.jsx'
import practice from './locales/practice.js'
import zenText from './locales/zen.js'
import ZenProgress from './ZenProgress.jsx'
import StudyTools from './StudyTools.jsx'
import studyText from './locales/study.js'
import Board from './Board.jsx'
import Dialog from './Dialogs.jsx'
import {useChime} from "./useChime.js"
import toolNames from "./locales/tools.js"
import voiceNames from './locales/voice.js'
import {parseAnswer} from './words.js'
import {useVoice} from './useVoice.js'
import {digits, duration, newBoard, boardSide, side, largeSide, restoreBoard, solve, total} from './game.js'
import {locales, detect, displayName, isRtl, getText, numberPrinter} from './i18n.js'
import './style.css'

const storage = {
  get(key) { try {return localStorage.getItem('multiply.v1.'+key)} catch {return null} },
  set(key,value) { try {localStorage.setItem('multiply.v1.'+key,value)} catch { /* Private browsing */ } }
}

const boardKey=size=>size===largeSide ? 'board100' : 'board'
function loadBoard(size) {
  const saved=restoreBoard(storage.get(boardKey(size)))
  return boardSide(saved)===size ? saved : newBoard(Math.random,size)
}
function deviceLanguage() {
  const device = Intl.DateTimeFormat().resolvedOptions()
  return detect(navigator.languages || [navigator.language], device.locale, device.timeZone)
}

// Persist only active practice time, excluding study, dialogs and ink transitions.
function useClock(game, running) {
  const read = useRef(()=>game.elapsed)
  const previous = useRef(null)
  const persist = useRef(null)
  const lastSaved = useRef({})
  const key=boardKey(boardSide(game))
  const [elapsed,setElapsed] = useState(game.elapsed)
  useLayoutEffect(()=>{
    let accumulated = previous.current?.game === game ? previous.current.elapsed : game.elapsed
    let start=null, interval
    const current = () => accumulated + (start===null ? 0 : performance.now()-start)
    read.current = current
    const save = () => {
      // A background tab must not replace a newer board from another tab.
      if (lastSaved.current[key] !== undefined && storage.get(key) !== lastSaved.current[key]) return
      lastSaved.current[key]=JSON.stringify({...game,elapsed:current()})
      storage.set(key,lastSaved.current[key])
    }
    persist.current=save
    const sync = () => {
      accumulated=current()
      start=running && !document.hidden ? performance.now() : null
      clearInterval(interval)
      setElapsed(accumulated)
      save()
      if(start!==null) interval=setInterval(()=>setElapsed(current()),250)
    }
    sync()
    document.addEventListener('visibilitychange',sync)
    window.addEventListener('pagehide',save)
    return ()=>{
      clearInterval(interval)
      document.removeEventListener('visibilitychange',sync)
      window.removeEventListener('pagehide',save)
      previous.current={game,elapsed:current()}
    }
  },[game,running])
  return [elapsed,()=>read.current(),()=>persist.current()]
}

function Tool({action,label,children,...props}) {
  return <button className="tool" data-action={action} aria-label={label} title={label} {...props}>{children}</button>
}

const defaultVolume=.45
function savedVolume(key,allowMute=false) {
  const raw=storage.get(key)
  const value=Number(raw)
  return raw && value<=1 && (value>0 || (allowMute && value===0)) ? value : defaultVolume
}

function Keypad({format, t, press, locked, empty}) {
  return <div className="keypad" dir="ltr">
    {[1,2,3,4,5,6,7,8,9,'backspace',0,'enter'].map(key=>{
      const back = key==='backspace', enter=key==='enter'
      return <button key={key} data-key={key} disabled={locked || ((back || enter) && empty)}
        aria-label={back?t.erase:enter?t.check:format(key)} onClick={()=>press(key)}>
        {back ? <Delete/> : enter ? <Check strokeWidth={3}/> : format(key)}
      </button>
    })}
  </div>
}

function Summary({game,format,t,math,language,restart,stats,target,showHistory,switchLevel,otherLabel}) {
  const heading = useRef(null)
  const [expanded,setExpanded]=useState(false)
  const area=boardSide(game)**2
  const copy=progressText[language] || progressText.en
  const achieved=target && Math.floor(total(game.times)/1000)<=Math.floor(target/1000)
  useEffect(()=>{heading.current.focus({preventScroll:true})},[])
  return <section className="summary">

    <h2 ref={heading} tabIndex={-1}>
      <span>{math?area+' / '+area:language==='he'?'השלמת את הלוח':t.complete}</span>
      <span>{language==='he'?'ב־':''}<Seconds ms={total(game.times)} language={language}/></span>
    </h2>
    <button className="primary level-button" data-action="level" onClick={switchLevel}><Expand size={19}/><bdi dir="ltr">{otherLabel}</bdi></button>
    <button className="primary play-again" onClick={restart} aria-label={t.again}><RotateCcw size={19}/>{!math && t.again}</button>
    {(target || stats.best!==null) && <button className="record" onClick={showHistory}>
      {target ? (achieved ? <Check size={17}/> : <Flag size={17}/>) : <Trophy size={17}/>}
      {target ? copy[7] : copy[2]} <bdi dir="ltr">{duration(target || stats.best,format)}</bdi>
    </button>}
    <details onToggle={event=>setExpanded(event.currentTarget.open)}>
      <summary>{math ? '× ⏱' : t.perPair}</summary>
      <p>{t.time} <time dir="ltr">{duration(total(game.times),format)}</time></p>
      {expanded && <ol dir="ltr">{game.deck.map(([a,b],i)=><li key={i}>
        <span>{format(a)} × {format(b)} = {format(a*b)}</span>
        <time>{duration(game.times[i],format)}</time>
      </li>)}</ol>}
    </details>
  </section>
}

function App() {
  const [game,setGame] = useState(()=>loadBoard(!currentChallenge() && storage.get('level')==='100' ? largeSide : side))
  const size=boardSide(game)
  const large=size===largeSide
  const pairCount=game.deck.length
  const [stats,setStats]=useState(()=>readHistory(size))
  const [unlocked,setUnlocked]=useState(()=>large || stats.count>0 || game.times.length===pairCount || storage.get('unlocked')==='true')
  const sessions=useRef({})
  const [expansion,setExpansion]=useState(null)
  useEffect(()=>{
    if(!expansion) return
    const id=setTimeout(()=>setExpansion(null),2100)
    return ()=>clearTimeout(id)
  },[expansion])
  const [target,setTarget]=useState(currentChallenge)
  const [groupVisit,setGroupVisit]=useState(0)
  useEffect(()=>{
    const changed=()=>{
      if(!large) setTarget(currentChallenge())
      if(openingGroup()) {
        // A new invite may arrive while the previous group is still open.
        setGroupVisit(visit=>visit+1)
        open('groups')
      }
    }
    window.addEventListener('hashchange',changed)
    return ()=>window.removeEventListener('hashchange',changed)
  },[large])
  function dismissTarget() {
    history.replaceState(null,'',location.pathname+location.search)
    setTarget(null)
  }
  const [choice,setChoice] = useState(()=>{
    const saved = storage.get('language')
    return locales.includes(saved) || saved==='math' ? saved : 'auto'
  })
  const [automatic,setAutomatic] = useState(deviceLanguage)
  const [tilted,setTilted] = useState(()=>!matchMedia("(prefers-reduced-motion: reduce)").matches && storage.get("tilt")!=="false")
  const [dialog,setDialog] = useState(()=>openingGroup() ? 'groups' : target && game.times.length<pairCount ? 'challenge' : null)
  const [theme,setTheme] = useState(()=>storage.get("theme")==="light" ? "light":"dark")
  const [sound,setSound] = useState(()=>{
    const saved=storage.get('sound')
    return saved==='bell' ? 'bell' : ['false','off'].includes(saved) ? 'off' : 'tick'
  })
  const [clockOpen,setClockOpen]=useState(false)
  const [volume,setVolume]=useState(()=>savedVolume('volume',true))
  const [answers,setAnswers]=useState(()=>{
    const saved=storage.get('answers')
    return saved===null ? sound!=='off' : saved==='true'
  })
  const [music,setMusic] = useState(()=>storage.get('music')==='true')
  const [follow,setFollow] = useState(()=>{
    const saved=storage.get('follow')
    if(matchMedia('(prefers-reduced-motion: reduce)').matches) return false
    return saved===null ? null : saved==='true'
  })
  const [study,setStudy]=useState(false)
  useEffect(()=>{
    const motion=matchMedia('(prefers-reduced-motion: reduce)')
    function quiet() {if(motion.matches) setFollow(false)}
    motion.addEventListener('change',quiet)
    return ()=>motion.removeEventListener('change',quiet)
  },[])
  const [zoom,setZoom]=useState(1)
  const zoomBy=useRef(null)
  const [cell,setCell]=useState(null)
  const inspect=useCallback((row,col)=>setCell({row,col}),[])
  const [celebrate,setCelebrate]=useState(false)
  const [micError,setMicError]=useState(null)
  const [keypad,setKeypad] = useState(false)
  const [words,setWords] = useState(false)
  const [answer,setAnswer] = useState('')
  const [feedback,setFeedback] = useState('')
  const [bloom,setBloom] = useState(null)
  const language = choice==='auto' ? automatic : choice
  const math=language==='math'
  const t=useMemo(()=>getText(language),[language])
  const format=useMemo(()=>numberPrinter(language),[language])
  const otherLabel=[1,large?side:largeSide].map(n=>format(n)).join('–')
  const count=game.times.length, success=feedback==='right', wrong=feedback==='wrong'
  const complete=count===pairCount && !success
  const pair=game.deck[count - Number(success)]
  const [elapsed,readTime,saveTime]=useClock(game,!study && !complete && !success && !dialog)
  const accumulated=total(game.times)
  const voiceCopy = voiceNames[language] || voiceNames.en
  const copy = practice[language] || practice.en
  const zen=zenText[language] || zenText.en
  const labels=studyText[language] || studyText.en
  const progress=progressText[language] || progressText.en
  const voice = useVoice(language,raw=>flushSync(()=>submit(raw,true)),reason=>{
    if(reason==='speech') {
      if(!success && !complete) setFeedback('speech')
    } else {
      setMicError(reason)
      setDialog('mic')
    }
  },size*size)
  const handsFree=voice.listening && voice.settings?.continuous
  const rapid=!study && !complete && (voice.listening || words || !!bloom)
  // Start with an overview. Follow the action from the first solution onward.
  const following=!expansion && (follow ?? (count>0 || voice.listening))
  const playing=!study && !dialog && !complete
  const {preview,confirm:playAnswer,previewConfirm,enableMusic}=useChime(sound,
    playing && !voice.listening && !success,accumulated+elapsed,volume,answers,
    {music,playing,listening:voice.listening})
  const [lightLabel,soundLabel,keyLabel]=toolNames[language] || toolNames.en
  const light = theme==="light"
  const input=useRef(null)
  useLayoutEffect(()=>{
    document.documentElement.dataset.theme=theme
    document.querySelector("meta[name=theme-color]").content=light?"#f6f0df":"#20211f"
  },[theme,light])

  useLayoutEffect(()=>{
    document.documentElement.lang=math?'zxx':language
    document.documentElement.dir=isRtl(language)?'rtl':'ltr'
    document.title=math?'1 × 2':t.title
  },[language,t,math])
  useEffect(()=>{
    const change=()=>setAutomatic(deviceLanguage())
    window.addEventListener('languagechange',change)
    return ()=>window.removeEventListener('languagechange',change)
  },[])
  useEffect(()=>{
    if(!success) return
    const id=setTimeout(()=>{
      if(count===pairCount) setCelebrate(true)
      setAnswer('')
      setFeedback('')
    },950)
    return ()=>clearTimeout(id)
  },[success,count])
  useEffect(()=>{
    if(!bloom) return
    const id=setTimeout(()=>setBloom(null),280)
    return ()=>clearTimeout(id)
  },[bloom])
  useEffect(()=>{
    if(!celebrate) return
    const id=setTimeout(()=>setCelebrate(false),3400)
    return ()=>clearTimeout(id)
  },[celebrate])

  function submit(raw,spoken=false) {
    if (study || success || complete || !raw.trim()) return
    const value=parseAnswer(raw,language,size*size)
    if (spoken && value==null) return setFeedback('speech')
    const next=solve(game,String(value),readTime())
    if(next===game) {
      setBloom(null)
      if(value!=null) setAnswer(String(value))
      setFeedback('wrong')
      if(words) requestAnimationFrame(()=>input.current?.select())
      return
    }
    const finished=next.times.length===pairCount
    setZoom(1)
    setCell(null)
    setExpansion(null)
    playAnswer(finished)
    setGame(next)
    if(next.times.length===1) countPractice('start')
    if(finished) {
      voice.stop()
      if(!large) {
        storage.set('unlocked','true')
        setUnlocked(true)
      }
      setStats(recordFinish(next))
      countPractice('finish')
    }
    // Spoken and written words can arrive faster than the ink settles.
    // Let the next question accept input while the solved pair lights up.
    if(spoken || words) {
      setBloom(finished ? null : pair)
      if(finished) setCelebrate(true)
      setAnswer('')
      setFeedback('')
    } else {
      setBloom(null)
      setAnswer(String(value))
      setFeedback('right')
    }
  }
  function press(key) {
    if (study || dialog || success || complete) return
    voice.stop()
    if (key==='enter') submit(answer)
    else {
      setAnswer(key==='backspace' ? answer.slice(0,-1) : digits((wrong?'':answer)+key,large ? 5 : 3))
      setFeedback('')
    }
  }
  useEffect(()=>{
    function handle(event) {
      if(dialog || clockOpen || success || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return
      const key=event.key
      if(key===' ' && !words && !complete && !event.target.closest?.('button,select,summary,input[type=range]')) {
        event.preventDefault()
        if(!event.repeat) toggleStudy()
        return
      }
      if(study) {
        if(key==='Escape') zoom>1 ? setZoom(1) : toggleStudy()
        return
      }
      if(complete) return
      if(key==='Escape') {voice.stop();setWords(false);setAnswer('');setFeedback('');return}
      if(key==='Enter' && event.target.closest?.('button,summary')) return
      if(words && event.target===input.current && key!=='Enter') return
      if(/^\p{L}$/u.test(key)) {
        event.preventDefault()
        voice.stop()
        setWords(true)
        setAnswer((wrong || !words ? '' : answer)+key)
        setFeedback('')
        input.current?.focus({preventScroll:true})
        return
      }
      if(key==='Enter' || key==='Backspace' || (key.length<=2 && digits(key))) {
        event.preventDefault()
        if(key!=='Enter') input.current?.focus({preventScroll:true})
        if(event.repeat && key==='Enter') return
        press(key.toLowerCase())
      }
    }
    window.addEventListener('keydown',handle)
    return ()=>window.removeEventListener('keydown',handle)
  })

  function switchLevel() {
    const destination=large ? side : largeSide
    saveTime()
    sessions.current[size]={game:{...game,elapsed:readTime()},answer:success?'':answer,words}
    const saved=sessions.current[destination]
    if(target) dismissTarget()
    storage.set('level',String(destination))
    resetPlay()
    if(!large && complete && !matchMedia('(prefers-reduced-motion: reduce)').matches) setExpansion(game)
    setGame(saved?.game || loadBoard(destination))
    setStats(readHistory(destination))
    setWords(saved?.words || false)
    setAnswer(saved?.answer || '')
  }
  function restart() {
    resetPlay()
    setGame(newBoard(Math.random,size))
  }
  function resetPlay() {
    setExpansion(null)
    voice.stop()
    setCelebrate(false)
    setClockOpen(false)
    setDialog(null)
    setFeedback('')
    setAnswer('')
    setBloom(null)
    setCell(null)
    setZoom(1)
    setStudy(false)
    setWords(false)
  }
  function select(code) {
    storage.set('language',code)
    setChoice(code)
    setDialog(null)
  }
  function flipTilt() {
    storage.set('tilt',String(!tilted))
    setTilted(!tilted)
  }

  function flipTheme() {
    const next=light?'dark':'light'
    storage.set('theme',next)
    setTheme(next)
  }
  function toggleMusic(event) {
    if(!music) enableMusic(event.nativeEvent)
    storage.set('music',String(!music))
    setMusic(!music)
  }
  function handZoom(value) {
    setExpansion(null)
    if(!study && value===1) setFollow(false)
    setZoom(value)
  }
  function toggleFollow() {
    setExpansion(null)
    if(zoom>1) {
      setZoom(1)
      setCell(null)
      setFollow(false)
      return
    }
    storage.set('follow',String(!following))
    setFollow(!following)
  }
  function toggleStudy() {
    setExpansion(null)
    if(success) {
      setAnswer('')
      setFeedback('')
    }
    if(!study) countPractice('study')
    voice.stop()
    setBloom(null)
    setCelebrate(false)
    setClockOpen(false)
    if(feedback==='speech') setFeedback('')
    setCell(null)
    setZoom(1)
    setStudy(!study)
  }
  function changeSound(event,mode) {
    if(!voice.listening) preview(event,mode)
    storage.set('answers',String(answers))
    storage.set('sound',mode)
    setSound(mode)
  }
  function changeVolume(level) {
    if(level>0) storage.set('lastVolume',String(level))
    storage.set('volume',String(level))
    setVolume(level)
  }
  function mute(event) {
    const level=volume ? 0 : savedVolume('lastVolume')
    changeVolume(level)
    if(!voice.listening && answers) previewConfirm(event,level)
  }
  function toggleAnswers(event) {
    if(!answers && !voice.listening) previewConfirm(event)
    storage.set('answers',String(!answers))
    setAnswers(!answers)
  }
  function open(kind) {
    voice.stop()
    setClockOpen(false)
    setMicError(null)
    setDialog(kind)
  }
  function closeDialog() {
    if(dialog==='groups' && location.hash.startsWith('#group=')) history.replaceState(null,'',location.pathname)
    setDialog(null)
  }
  function startVoice(options) {
    setDialog(null)
    setFeedback('')
    setAnswer('')
    voice.start(options)
  }
  function speak() {
    if(voice.listening) {
      voice.stop()
      if(feedback==='speech') setFeedback('')
      return
    }
    if(voice.settings) startVoice(voice.settings)
    else open('mic')
  }
  function toggleWords() {
    voice.stop()
    input.current?.blur()
    flushSync(()=>{
      setWords(!words)
      setAnswer('')
      setFeedback('')
    })
    if(!words) input.current?.focus()
  }

  const manual=zoom>1
  const reach=large ? 24 : 3
  const increment=large ? 2 : .25
  const studyLabel=complete ? labels[study?1:0] : zen[study?1:0]
  const heading=math ? '1 × 2' : study ? labels[0] : t.title
  return <>
    <main data-size={size} className={study ? 'study-mode' : words && !complete ? 'word-mode' : keypad && !complete ? 'show-keys':''}>
      <header className="masthead">
        <div className="identity">
          <h1 className={heading.length>14?'long':''}>{heading}</h1>
          {!study && <button className={'count-button'+(target?' challenge':'')} data-action="history"
            title={target?progress[7]:progress[2]} aria-haspopup="dialog" onClick={()=>open('history')}
            aria-label={zen[3]+' · '+progress[2]+' · '+t.pairs+' '+format(count)+' / '+format(pairCount)}>
            <span className="progress" data-count={count}>
              <ZenProgress game={game}/>
              <bdi dir="ltr">{target && <Flag/>}<span>{format(count)}</span> / {format(pairCount)}</bdi>
            </span>
          </button>}
        </div>
        <nav>
          {(study || complete) && <Tool action="study" label={studyLabel} onClick={toggleStudy}>
            {study ? <Play/> : <BookOpen/>}
            {!math && <span>{studyLabel}</span>}
          </Tool>}
          {!large && <Tool action="tilt" label={tilted?t.flat:t.tilt} aria-pressed={tilted && zoom===1} disabled={zoom>1} onClick={flipTilt}><Aperture/></Tool>}
          <Tool action="theme" label={lightLabel} aria-pressed={light} onClick={flipTheme}>{light?<Moon/>:<Sun/>}</Tool>
          {!study && <Clock ms={accumulated+elapsed} musicLabel={zen[2]} {...{music,toggleMusic,language,copy,soundLabel,t,labels,volume,changeVolume,mute,answers,toggleAnswers}}
            hearLevel={event=>{if(!voice.listening && answers) previewConfirm(event)}}
            mode={sound} change={changeSound} open={clockOpen} setOpen={setClockOpen}
            restart={()=>open('restart')}/>}
          <div className="divider"/>
          <Tool action="language" label={t.language} onClick={()=>open('language')}>
            <Globe2/><span>{displayName(language)}</span>
          </Tool>
          {!study && <>
            <Tool action="restart" label={t.restart} onClick={()=>open('restart')}><RotateCcw/></Tool>
            <Tool action="help" label={t.help} onClick={()=>open('help')}><CircleHelp/></Tool>
          </>}
        </nav>
      </header>
      <div className="play" data-rapid={rapid || undefined}>
        {!study && !complete && <div className="board-tools">
          <Tool action="study" label={studyLabel} onClick={toggleStudy}>
            <Pause/>{!math && <span>{studyLabel}</span>}
          </Tool>
          {unlocked && <button className="level-button" data-action="level" onClick={switchLevel}>
            <Expand size={15}/><bdi dir="ltr">{otherLabel}</bdi>
          </button>}
          <div dir="ltr" className="play-zoom">
            <Tool action="minus" label={labels[3]} disabled={!manual && !following}
              onClick={()=>zoomBy.current?.(-increment)}><Minus/></Tool>
            <Tool action="follow" aria-pressed={following && !manual} label={manual || following ? labels[4] : zen[4]}
              onClick={toggleFollow}>{manual || following ? <Scan/> : <Focus/>}</Tool>
            <Tool action="plus" label={labels[2]} disabled={zoom>=reach}
              onClick={()=>zoomBy.current?.(increment)}><Plus/></Tool>
          </div>
        </div>}
        <div className={'board-window'+((following || manual) && !study && !complete ? ' following':'')}>
          <Board key={size} {...{game,pair,format,tilted,celebrate,study,zoom,rapid,cell,following,size,light,zoomBy,expansion}} onZoom={handZoom} onInspect={inspect}
            onPause={toggleStudy} fresh={success ? pair : bloom} paused={!!dialog || clockOpen} title={t.title}/>
        </div>
        {study ? <StudyTools {...{labels,zen,zoom,setZoom,format,math,cell,inspect,size,reach,increment}}/> :
        complete ? <Summary {...{game,format,t,math,language,restart,stats,target,switchLevel,otherLabel}} showHistory={()=>open('history')}/> : <>
          <div className={'entry '+feedback}>
            <div className="input-tools">
              <Tool action="keyboard" label={keyLabel} aria-pressed={keypad} onClick={()=>setKeypad(!keypad)}><Keyboard/></Tool>
              {voice.available && <>
                <Tool action="input" label={copy[3]} disabled={success} onClick={()=>open('mic')}><ChevronDown/></Tool>
                <Tool action="mic" disabled={success && !voice.listening} aria-pressed={voice.listening}
                  label={voice.listening ? t.close+' · '+voiceCopy[0] : voiceCopy[0]} onClick={speak}>
                  {voice.listening?<Square fill="currentColor"/>:<Mic/>}
                </Tool>
              </>}
            </div>
            <div className="equation" dir="ltr" data-a={pair[0]} data-b={pair[1]} aria-live="polite" aria-atomic="true">
              <span className="factors">{format(pair[0])}<i>×</i>{format(pair[1])}<i>=</i></span>
              <input ref={input} type="text" dir="auto" inputMode={words?'text':'none'} enterKeyHint="done" maxLength={80} autoComplete="off" spellCheck="false"
                aria-label={t.answer+' '+format(pair[0])+' × '+format(pair[1])+' = ?'} aria-invalid={wrong} readOnly={success}
                onFocus={e=>e.target.select()}
                onClick={()=>voice.stop()}
                placeholder={voice.partial!=null ? format(voice.partial) : ''}
                value={(voice.partial!=null ? '' : answer).replace(/[0-9]/g,d=>format(Number(d)))}
                onChange={event=>{
                  voice.stop()
                  const text=event.target.value
                  if(/\p{L}/u.test(text)) setWords(true)
                  setAnswer(words || /\p{L}/u.test(text) ? text : digits(text,large ? 5 : 3))
                  setFeedback('')
                }}/>
            </div>
            <div className="input-tools">
              <Tool action="words" label={words?keyLabel:voiceCopy[1]} disabled={success} aria-pressed={words} onClick={toggleWords}>
                {words?<Keyboard/>:<CaseSensitive/>}
              </Tool>
              <Tool action="submit" label={t.check} disabled={success || !answer} onClick={()=>press('enter')}>
                {success?<Check/>:<CornerDownLeft/>}
              </Tool>
            </div>
            <div className={'feedback '+feedback} role="status">
              {voice.recovering ? <span className="reconnecting">{voiceCopy[2]}</span> :
                voice.listening && voice.partial!=null ? voiceCopy[2] :
                voice.listening && feedback==='speech' ? t.retry :
                voice.listening && !feedback ? (handsFree ? copy[9] : voiceCopy[2]) :
                feedback==='speech' ? voiceCopy[3] :
                feedback && <>{wrong?<X size={14}/>:<Check size={14}/>}{!math && (wrong?t.retry:t.correct)}</>}
            </div>
          </div>
          <Keypad {...{format,t,press}} locked={success} empty={!answer}/>
        </>}
      </div>
    </main>
    {dialog && <Dialog key={groupVisit} {...{t,language,choice,automatic,select,format,restart,voiceCopy,copy}}
      historyProps={{stats,setStats,size,target,dismissTarget,openGroups:()=>open('groups')}}
      score={complete && !large ? Math.round(accumulated) : null} settings={voice.settings} error={micError}
      kind={dialog} consent={startVoice} close={closeDialog}/>}
  </>
}

createRoot(document.getElementById('root')).render(<App/>)
