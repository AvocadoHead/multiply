import React, {useState, useEffect, useLayoutEffect, useRef, useMemo} from 'react'
import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
import {Globe2, Aperture, RotateCcw, CircleHelp, Delete, Check, Sun, Moon, ChevronDown, Keyboard, CornerDownLeft, X, Mic, Square, CaseSensitive} from 'lucide-react'
import Clock, {Seconds} from './Clock.jsx'
import practice from './locales/practice.js'
import Board from './Board.jsx'
import Dialog from './Dialogs.jsx'
import {useChime} from "./useChime.js"
import toolNames from "./locales/tools.js"
import voiceNames from './locales/voice.js'
import {parseAnswer} from './words.js'
import {useVoice} from './useVoice.js'
import {digits, duration, newBoard, pairCount, restoreBoard, solve, total} from './game.js'
import {locales, detect, displayName, isRtl, getText, numberPrinter} from './i18n.js'
import './style.css'

const storage = {
  get(key) { try {return localStorage.getItem('multiply.v1.'+key)} catch {return null} },
  set(key,value) { try {localStorage.setItem('multiply.v1.'+key,value)} catch { /* Private browsing */ } }
}

function deviceLanguage() {
  const device = Intl.DateTimeFormat().resolvedOptions()
  return detect(navigator.languages || [navigator.language], device.locale, device.timeZone)
}

// Persist only the active play time. Dialogs, background tabs and the ink transition pause it.
function useClock(game, running) {
  const read = useRef(()=>game.elapsed)
  const previous = useRef(null)
  const lastSaved = useRef(undefined)
  const [elapsed,setElapsed] = useState(game.elapsed)
  useLayoutEffect(()=>{
    let accumulated = previous.current?.game === game ? previous.current.elapsed : game.elapsed
    let start=null, interval
    const current = () => accumulated + (start===null ? 0 : performance.now()-start)
    read.current = current
    const save = () => {
      // A background tab must not replace a newer board from another tab.
      if (lastSaved.current !== undefined && storage.get('board') !== lastSaved.current) return
      lastSaved.current=JSON.stringify({...game,elapsed:current()})
      storage.set('board',lastSaved.current)
    }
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
  return [elapsed,()=>read.current()]
}

function Tool({action,label,children,...props}) {
  return <button className="tool" data-action={action} aria-label={label} title={label} {...props}>{children}</button>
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

function Summary({game,format,t,math,language,restart}) {
  const heading = useRef(null)
  useEffect(()=>{heading.current.focus({preventScroll:true})},[])
  return <section className="summary">

    <h2 ref={heading} tabIndex={-1}>
      <span>{math?'100 / 100':language==='he'?'השלמת את הלוח':t.complete}</span>
      <span>{language==='he'?'ב־':''}<Seconds ms={total(game.times)} language={language}/></span>
    </h2>
    <button className="primary play-again" onClick={restart} aria-label={t.again}><RotateCcw size={19}/>{!math && t.again}</button>
    <details>
      <summary>{math ? '× ⏱' : t.perPair}</summary>
      <p>{t.time} <time dir="ltr">{duration(total(game.times),format)}</time></p>
      <ol dir="ltr">{game.deck.map(([a,b],i)=><li key={i}>
        <span>{format(a)} × {format(b)} = {format(a*b)}</span>
        <time>{duration(game.times[i],format)}</time>
      </li>)}</ol>
    </details>
  </section>
}

function App() {
  const [game,setGame] = useState(()=>restoreBoard(storage.get('board')) || newBoard())
  const [choice,setChoice] = useState(()=>{
    const saved = storage.get('language')
    return locales.includes(saved) || saved==='math' ? saved : 'auto'
  })
  const [automatic,setAutomatic] = useState(deviceLanguage)
  const [tilted,setTilted] = useState(()=>!matchMedia("(prefers-reduced-motion: reduce)").matches && storage.get("tilt")!=="false")
  const [dialog,setDialog] = useState(null)
  const [theme,setTheme] = useState(()=>storage.get("theme")==="light" ? "light":"dark")
  const [sound,setSound] = useState(()=>{
    const saved=storage.get('sound')
    return saved==='bell' ? 'bell' : ['false','off'].includes(saved) ? 'off' : 'tick'
  })
  const [clockOpen,setClockOpen]=useState(false)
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
  const count=game.times.length, success=feedback==='right', wrong=feedback==='wrong'
  const complete=count===pairCount && !success
  const pair=game.deck[count - Number(success)]
  const [elapsed,readTime]=useClock(game,!complete && !success && !dialog)
  const accumulated=total(game.times)
  const voiceCopy = voiceNames[language] || voiceNames.en
  const copy = practice[language] || practice.en
  const voice = useVoice(language,raw=>flushSync(()=>submit(raw,true)),reason=>{
    if(reason==='speech') {
      if(!success && !complete) setFeedback('speech')
    } else {
      setMicError(reason)
      setDialog('mic')
    }
  })
  const handsFree=voice.listening && voice.settings?.continuous
  const preview = useChime(sound,!voice.listening && !dialog && !success && !complete,accumulated+elapsed)
  const [lightLabel,soundLabel,keyLabel]=toolNames[language] || toolNames.en
  const light = theme==="light"
  const input=useRef(null)
  useLayoutEffect(()=>{
    document.documentElement.dataset.theme=theme
    document.querySelector("meta[name=theme-color]").content=light?"#f4eedf":"#20211f"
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
    },handsFree ? 465 : 950)
    return ()=>clearTimeout(id)
  },[success,count,handsFree])
  useEffect(()=>{
    if(!bloom) return
    const id=setTimeout(()=>setBloom(null),460)
    return ()=>clearTimeout(id)
  },[bloom])
  useEffect(()=>{
    if(!celebrate) return
    const id=setTimeout(()=>setCelebrate(false),2700)
    return ()=>clearTimeout(id)
  },[celebrate])

  function submit(raw,spoken=false) {
    if (success || complete || !raw.trim()) return
    const value=parseAnswer(raw,language)
    if (spoken && value==null) return setFeedback('speech')
    const next=solve(game,String(value),readTime())
    // In hands-free play the next question is ready immediately, while the
    // last pair is still growing. A late result cannot land in a locked input.
    if(next!==game && spoken && handsFree && next.times.length<pairCount) {
      setBloom(pair)
      setAnswer('')
      setFeedback('')
      setGame(next)
      return
    }
    setBloom(null)
    if (value!=null) setAnswer(String(value))
    setFeedback(next===game?'wrong':'right')
    if(next!==game) {
      if(next.times.length===pairCount) voice.stop()
      setGame(next)
    }
    else if(words) requestAnimationFrame(()=>input.current?.select())
  }
  function press(key) {
    if (dialog || success || complete) return
    voice.stop()
    if (key==='enter') submit(answer)
    else {
      setAnswer(key==='backspace' ? answer.slice(0,-1) : digits((wrong?'':answer)+key))
      setFeedback('')
    }
  }
  useEffect(()=>{
    function handle(event) {
      if(dialog || clockOpen || success || complete || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return
      const key=event.key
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

  function restart() {
    voice.stop()
    setCelebrate(false)
    setClockOpen(false)
    setDialog(null)
    setFeedback('')
    setAnswer('')
    setBloom(null)
    setGame(newBoard())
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
  function changeSound(event,mode) {
    if(!voice.listening) preview(event,mode)
    storage.set('sound',mode)
    setSound(mode)
  }
  function open(kind) {
    voice.stop()
    setClockOpen(false)
    setMicError(null)
    setDialog(kind)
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

  return <>
    <main className={words && !complete ? 'word-mode' : keypad && !complete ? 'show-keys':''}>
      <header className="masthead">
        <div className="identity">
          <h1 className={t.title.length>14?'long':''}>{math?'1 × 2':t.title}</h1>
          <div className="progress" data-count={count} role="progressbar" aria-label={t.pairs}
            aria-valuemax={pairCount} aria-valuemin={0} aria-valuenow={count}>
            <bdi dir="ltr"><span>{format(count)}</span> / {format(pairCount)}</bdi>
          </div>
        </div>
        <nav>
          <Tool action="tilt" label={tilted?t.flat:t.tilt} aria-pressed={tilted} onClick={flipTilt}><Aperture/></Tool>
          <Tool action="theme" label={lightLabel} aria-pressed={light} onClick={flipTheme}>{light?<Moon/>:<Sun/>}</Tool>
          <Clock ms={accumulated+elapsed} {...{language,copy,soundLabel,t}}
            mode={sound} change={changeSound} open={clockOpen} setOpen={setClockOpen}
            restart={()=>open('restart')}/>
          <div className="divider"/>
          <Tool action="language" label={t.language} onClick={()=>open('language')}>
            <Globe2/><span>{displayName(language)}</span>
          </Tool>
          <Tool action="restart" label={t.restart} onClick={()=>open('restart')}><RotateCcw/></Tool>
          <Tool action="help" label={t.help} onClick={()=>open('help')}><CircleHelp/></Tool>
        </nav>
        <div className="hairline" style={{width:(100*count/pairCount)+'%'}}/>
      </header>
      <div className="play" data-rapid={handsFree || undefined}>
        <Board {...{game,pair,format,tilted,celebrate}} fresh={success ? pair : bloom} paused={!!dialog || clockOpen} title={t.title}/>
        {complete ? <Summary {...{game,format,t,math,language,restart}}/> : <>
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
                  setAnswer(words || /\p{L}/u.test(text) ? text : digits(text))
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
    {dialog && <Dialog {...{t,language,choice,automatic,select,format,restart,voiceCopy,copy}} settings={voice.settings} error={micError} kind={dialog} consent={startVoice} close={()=>setDialog(null)}/>}
  </>
}

createRoot(document.getElementById('root')).render(<App/>)
