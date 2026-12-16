import React, {useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback} from 'react'
import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
import {Globe2, Delete, Check, ChevronDown, Keyboard, CornerDownLeft, X, Mic, Square, CaseSensitive} from 'lucide-react'
import {Flag,RefreshCw,Play} from 'lucide-react'
import Round from './Round.jsx'
import {clearInk,cornerGrid,reverseExpansion} from './replay.js'
import lensText from './locales/lens.js'
import {currentChallenge} from './History.jsx'
import {openingGroup} from './Groups.jsx'
import {division,profile,rankingLink} from './division.js'
import divisions from './locales/divisions.js'
import {countPractice} from './online.js'
import {initAnalytics} from './analytics.js'
import {historySize,readHistory,recordFinish} from './history.js'
import progressText from './locales/progress.js'
import {roundText} from './locales/round-controls.js'
import {answerHint} from './locales/answer-hints.js'
import Clock from './Clock.jsx'
import practice from './locales/practice.js'
import zenText from './locales/zen.js'
import ZenProgress from './ZenProgress.jsx'
import StudyTools from './StudyTools.jsx'
import studyText from './locales/study.js'
import Board from './Board.jsx'
import Appearance from './Appearance.jsx'
import {getLook, palettes} from './appearance.js'
import Dialog from './Dialogs.jsx'
import {useChime} from "./useChime.js"
import toolNames from "./locales/tools.js"
import voiceNames from './locales/voice.js'
import {parseAnswer} from './words.js'
import {useVoice} from './useVoice.js'
import {digits, newBoard, newPractice, newOrdered, expandBoard, practiceRanges, pairCount as classicCount, boardSide, side, largeSide, restoreBoard, solve, total} from './game.js'
import {locales, detect, displayName, isRtl, getText, numberPrinter} from './i18n.js'
import './style.css'

const storage = {
  get(key) { try {return localStorage.getItem(profile+key)} catch {return null} },
  set(key,value) { try {localStorage.setItem(profile+key,value)} catch { /* Private browsing */ } }
}

const levelOf=game=>game.ordered ? 'ordered' : game.range?.join('-') || (boardSide(game)===largeSide ? '1-100' : '1-10')
const startPractice=level=>level==='ordered' ? newOrdered() : newPractice(...level.split('-').map(Number))
const boardKey=level=>level==='1-100'?'board100':level==='1-10'?'board':'board.'+level
function storedBoard(level) {
  const saved=restoreBoard(storage.get(boardKey(level)))
  return saved && levelOf(saved)===level ? saved : null
}
const won=game=>game?.times.length===classicCount && levelOf(game)==='1-10'
function initialState() {
  const classic=storedBoard('1-10')
  const prior=restoreBoard(storage.get('corner'))
  const corner=won(classic)?classic:won(prior)?prior:null
  const unlocked=!!corner || storage.get('unlocked')==='true' || readHistory().count>0
  const level=currentChallenge()?'10':storage.get('level')
  let game
  if(level==='100' && unlocked) {
    const existing=storedBoard('1-100')
    game=corner && storage.get('largeFresh')!=='true' ? expandBoard(corner,existing) : existing
  } else if(level==='ordered' || practiceRanges.includes(level)) game=storedBoard(level)
  return {game:game || classic || newBoard(),unlocked,corner}
}
function deviceLanguage() {
  const device = Intl.DateTimeFormat().resolvedOptions()
  return detect(navigator.languages || [navigator.language], device.locale, device.timeZone)
}

// Persist only active practice time, excluding study and dialogs.
function useClock(game, running) {
  const read = useRef(()=>game.elapsed)
  const previous = useRef(null)
  const persist = useRef(null)
  const lastSaved = useRef({})
  const key=boardKey(levelOf(game))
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

function Keypad({format, t, press, empty}) {
  return <div className="keypad" dir="ltr">
    {[1,2,3,4,5,6,7,8,9,'backspace',0,'enter'].map(key=>{
      const back = key==='backspace', enter=key==='enter'
      return <button key={key} data-key={key} disabled={(back || enter) && empty}
        aria-label={back?t.erase:enter?t.check:format(key)} onClick={()=>press(key)}>
        {back ? <Delete/> : enter ? <Check strokeWidth={3}/> : format(key)}
      </button>
    })}
  </div>
}

function App() {
  const [initial]=useState(initialState)
  const [game,setGame]=useState(initial.game)
  const corner=useRef(initial.corner)
  const size=boardSide(game)
  const large=size===largeSide
  const pairCount=game.deck.length
  const ranked=historySize(game)
  const [stats,setStats]=useState(()=>readHistory(ranked))
  const [unlocked,setUnlocked]=useState(initial.unlocked)
  const [showcase,setShowcase]=useState(null)
  const [ripple,setRipple]=useState(null)
  const sessions=useRef({})
  const [expansion,setExpansion]=useState(null)
  const [returning,setReturning]=useState(null)
  const boardWindow=useRef(null)
  const replaying=!!(returning?.wipe || returning?.corner)
  const returningNow=!!returning && !expansion && (!returning.wipe || !!returning.corner)
  const erasing=returning?.wipe && !expansion
  useEffect(()=>{
    if(!expansion || returning?.reverse) return
    const id=setTimeout(()=>setExpansion(null),2500)
    return ()=>clearTimeout(id)
  },[expansion,returning?.reverse])
  useEffect(()=>{
    if(!returningNow || erasing) return
    const id=setTimeout(()=>{
      if(returning.corner) setReturning({...returning,wipe:true})
      else returning.finish()
    },900)
    return ()=>clearTimeout(id)
  },[returning,returningNow,erasing])
  const [target,setTarget]=useState(currentChallenge)
  const [groupVisit,setGroupVisit]=useState(0)
  useEffect(()=>{
    const changed=()=>{
      if(!large && !game.range) setTarget(currentChallenge())
      if(division==='human' && openingGroup()) {
        // A new invite may arrive while the previous group is still open.
        setGroupVisit(visit=>visit+1)
        open('groups')
      } else if(rankingLink(location.hash)) {
        setGroupVisit(visit=>visit+1)
        open('world')
      }
    }
    window.addEventListener('hashchange',changed)
    return ()=>window.removeEventListener('hashchange',changed)
  },[large,game.range])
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
  const [dialog,setDialog] = useState(()=>division==='human' && openingGroup() ? 'groups' :
    rankingLink(location.hash) ? 'world' : target && game.times.length<pairCount ? 'challenge' : null)
  const [look,setLook] = useState(()=>getLook(storage.get("theme")))
  const [lookOpen,setLookOpen]=useState(false)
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
  // Older versions stored a manual fit as a permanent camera preference.
  // Follow each new question unless the user requests reduced motion.
  const [follow,setFollow] = useState(()=>!matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [study,setStudy]=useState(false)
  const [ready,setReady]=useState(()=>storage.get('ready')===levelOf(initial.game) && initial.game.times.length===0 && initial.game.elapsed===0)
  const readyButton=useRef(null)
  useLayoutEffect(()=>{
    storage.set('ready',ready ? levelOf(game) : '')
    if(ready && !dialog) readyButton.current?.focus({preventScroll:true})
  },[ready,dialog,ranked,game.ordered])
  const [previewPending,setPreviewPending]=useState(false)
  useEffect(()=>{
    const motion=matchMedia('(prefers-reduced-motion: reduce)')
    function quiet() {setFollow(!motion.matches)}
    motion.addEventListener('change',quiet)
    return ()=>motion.removeEventListener('change',quiet)
  },[])
  const [zoom,setZoom]=useState(1)
  const [fitted,setFitted]=useState(null)
  const zoomBy=useRef(null)
  const [cell,setCell]=useState(null)
  const inspect=useCallback((row,col)=>setCell(row ? {row,col} : null),[])
  const [celebrate,setCelebrate]=useState(false)
  const [micError,setMicError]=useState(null)
  const [keypad,setKeypad] = useState(false)
  const [words,setWords] = useState(false)
  const [answer,setAnswer] = useState('')
  const [feedback,setFeedback] = useState('')
  const [bloom,setBloom] = useState(null)
  const language = choice==='auto' ? automatic : choice
  const math=language==='math'
  const controls=roundText(language)
  const inputHint=answerHint[language]
  const t=useMemo(()=>getText(language),[language])
  const format=useMemo(()=>numberPrinter(language),[language])
  const lens=lensText[language] || lensText.en
  const otherLabel=[1,large || game.range?side:largeSide].map(n=>format(n)).join('–')
  const count=game.times.length, wrong=feedback==='wrong'
  const feedbackStyle=feedback || (bloom && !answer ? 'right' : '')
  const complete=count===pairCount
  const pair=game.deck[count]
  const [elapsed,readTime,saveTime]=useClock(game,!returning && !ready && !study && !complete && !dialog && !lookOpen)
  const accumulated=total(game.times)
  const voiceCopy = voiceNames[language] || voiceNames.en
  const copy = practice[language] || practice.en
  const zen=zenText[language] || zenText.en
  const labels=studyText[language] || studyText.en
  const progress=progressText[language] || progressText.en
  const manualPair=useRef(null)
  const voice = useVoice(language,raw=>flushSync(()=>submit(raw,true)),reason=>{
    if(reason==='speech') {
      if(!complete) setFeedback('speech')
    } else {
      setMicError(reason)
      setDialog('mic')
    }
  },size*size,pair ? pair[0]*pair[1] : null,
    ()=>!!(returning || ready || study || complete || dialog || clockOpen || lookOpen || (pair && manualPair.current===pair)))
  const previewAnswer=(!answer || wrong) ? voice.partial : null
  const displayed=previewAnswer!=null ? String(previewAnswer) : answer
  const handsFree=voice.listening && voice.settings?.continuous
  const touchPlay=matchMedia('(pointer: coarse)').matches
  const rapid=!ready && !study && !complete && (touchPlay || voice.listening || words || !!bloom?.quick)
  // A manual fit holds the overview until the next question.
  const following=!ready && !replaying && !expansion && follow && game!==fitted
  const playing=!returning && !ready && !study && !dialog && !complete && !lookOpen
  const {preview,confirm:playAnswer,previewConfirm,enableMusic}=useChime(sound,
    playing && !voice.listening,accumulated+elapsed,volume,answers,
    {music,playing,listening:voice.listening})
  const [,soundLabel,keyLabel]=toolNames[language] || toolNames.en
  const theme=look
  const light=theme!=="dark" && theme!=="forest"
  const input=useRef(null)
  useLayoutEffect(()=>{
    document.documentElement.dataset.theme=theme
    document.documentElement.dataset.ink=light?"print":"glow"
    document.querySelector("meta[name=theme-color]").content=palettes[theme]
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
    if(!bloom) return
    const id=setTimeout(()=>setBloom(null),bloom.quick ? 280 : 950)
    return ()=>clearTimeout(id)
  },[bloom])
  useEffect(()=>{
    if(!celebrate || replaying || study || dialog || clockOpen || lookOpen) return
    const id=setTimeout(()=>setCelebrate(false),4000)
    return ()=>clearTimeout(id)
  },[celebrate,replaying,study,dialog,clockOpen,lookOpen])
  useEffect(()=>{
    if(!previewPending || !won(game) || study || dialog || clockOpen || lookOpen) return
    const id=setTimeout(()=>{
      setPreviewPending(false)
      setShowcase(nextLarge())
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches) setExpansion(game)
    },9000)
    return ()=>clearTimeout(id)
  },[previewPending,game,study,dialog,clockOpen,lookOpen])

  function submit(raw,spoken=false) {
    if (returning || ready || study || dialog || clockOpen || lookOpen || complete || !raw.trim()) return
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
    const inherited=large && count===classicCount && game.deck.slice(0,count).every(([a,b])=>a<=side && b<=side)
    if(next.times.length===1 || inherited) countPractice('start')
    if(finished) {
      voice.stop()
      if(won(next)) {
        corner.current=next
        storage.set('corner',JSON.stringify(next))
        storage.set('unlocked','true')
        setUnlocked(true)
        setPreviewPending(true)
      }
      if(ranked) setStats(recordFinish(next))
      countPractice('finish')
    }
    // Accept the next answer while the solved squares are lighting up.
    setBloom(finished ? null : {pair,quick:touchPlay || spoken || words})
    if(finished) setCelebrate(true)
    setAnswer('')
    setFeedback('')
  }
  function editAnswer(next) {
    // Typed input owns this question while it has a draft, not the mic session.
    if(manualPair.current!==pair) voice.discard()
    manualPair.current=next ? pair : null
    setAnswer(next)
    setFeedback('')
  }
  function press(key) {
    if (returning || ready || study || dialog || clockOpen || lookOpen || complete) return
    if(key==='enter') {
      if(previewAnswer!=null) {
        voice.confirm()
        return
      }
      if(!answer.trim()) return
      voice.discard()
      manualPair.current=null
      flushSync(()=>submit(answer))
    } else {
      editAnswer(key==='backspace' ? answer.slice(0,-1) : digits((wrong || (words && /\p{L}/u.test(answer)) ? '' : answer)+key,large ? 5 : 3))
    }
  }
  useEffect(()=>{
    function handle(event) {
      if(returning || dialog || clockOpen || lookOpen || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return
      const key=event.key
      if(ready) {
        if(key===' ' && !event.target.closest?.('button')) {
          event.preventDefault()
          if(!event.repeat) startReady()
        }
        return
      }
      if(key===' ' && !words && !complete && !event.target.closest?.('button,select,summary,input[type=range]')) {
        event.preventDefault()
        if(!event.repeat) toggleStudy()
        return
      }
      if((study || (!complete && !words)) && ['+','=','-'].includes(key) && !event.target.closest?.('select')) {
        event.preventDefault()
        zoomBy.current?.((key==='-'?-1:1)*increment)
        return
      }
      if(study) {
        if(key==='Escape') zoom>1 ? handZoom(1) : toggleStudy()
        return
      }
      if(complete) return
      if(key==='Escape' && zoom>1) { handZoom(1); return }
      if(key==='Escape') {voice.stop();setWords(false);editAnswer('');return}
      if(key==='Enter' && previewAnswer!=null && event.target.closest?.('[data-action=mic]')) {
        event.preventDefault()
        if(!event.repeat) press('enter')
        return
      }
      if(key==='Enter' && event.target.closest?.('button,summary')) return
      if(words && event.target===input.current && key!=='Enter') return
      if(/^\p{L}$/u.test(key)) {
        event.preventDefault()
        setWords(true)
        editAnswer((wrong || !words ? '' : answer)+key)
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

  function nextLarge() {
    const existing=sessions.current['1-100']?.game || storedBoard('1-100')
    return corner.current && storage.get('largeFresh')!=='true' ? expandBoard(corner.current,existing) : existing || newBoard(Math.random,largeSide)
  }
  function choose(level,stayPaused=true) {
    if(level==='1-100' && !unlocked) return
    saveTime()
    sessions.current[levelOf(game)]={game:{...game,elapsed:readTime()},answer,words}
    const saved=sessions.current[level]
    const next=level==='1-100' ? showcase || nextLarge() :
      saved?.game || storedBoard(level) || startPractice(level)
    const sameQuestion=saved && saved.game.deck[saved.game.times.length]===next.deck[next.times.length]
    if(target) dismissTarget()
    storage.set('level',level==='1-100'?'100':level==='1-10'?'10':level)
    resetPlay()
    if(!stayPaused && level==='1-100' && won(game) && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setExpansion(showcase ? expansion : game)
    }
    if(ready && !stayPaused && !next.times.length && !next.elapsed) setReady(true)
    setStudy(stayPaused)
    setGame(next)
    setStats(readHistory(historySize(next)))
    if(sameQuestion) {
      setWords(saved.words)
      setAnswer(saved.answer)
    }
  }
  function returnToClassic(finish) {
    if(returning) return
    if((large || showcase) && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      voice.stop()
      setReturning({finish})
    } else finish()
  }
  function startReady() {
    setReady(false)
    requestAnimationFrame(()=>input.current?.focus({preventScroll:true}))
  }
  function replay(same=false) {
    if(returning) return
    const back=!!showcase || (large && !same)
    if(!follow || (!back && !game.times.length)) return prepare(same)
    voice.stop()
    setPreviewPending(false)
    setDialog(null)
    setStudy(false)
    setRipple(null)
    setCell(null)
    setBloom(null)
    setZoom(1)
    if(words) setKeypad(false)
    setReturning({finish:()=>prepare(same),wipe:!back,
      corner:back ? (showcase ? game : cornerGrid(game)) : null,
      reverse:!!(expansion && showcase)})
  }
  // Keep the old board mounted until its ink has cleared. The existing
  // ready screen owns the new game and still waits for an explicit start.
  useLayoutEffect(()=>{
    if(!erasing && !returning?.reverse) return
    const sheet=boardWindow.current
    const animations=returning.reverse ? reverseExpansion(sheet) :
      clearInk(sheet.querySelector('.replay-corner') || sheet,game)
    let active=true
    const finish=()=>{
      if(!active) return
      active=false
      if(returning.reverse && !document.hidden) {
        setShowcase(null)
        setExpansion(null)
        setReturning({finish:returning.finish,wipe:true,flat:true})
      } else returning.finish()
    }
    Promise.allSettled(animations.map(a=>a.finished)).then(finish)
    document.addEventListener('visibilitychange',finish)
    return ()=>{
      active=false
      document.removeEventListener('visibilitychange',finish)
      animations.forEach(a=>a.cancel())
    }
  },[returning,erasing])
  function prepare(same=false) {
    const current=levelOf(game)
    if(current!=='1-10' && !same) {
      saveTime()
      sessions.current[current]={game:{...game,elapsed:readTime()},answer,words}
    }
    const level=same ? current : '1-10'
    const next=level==='1-100' ? newBoard(Math.random,largeSide) : startPractice(level)
    // Keep the unlocked expansion and any separate large session intact.
    if(level==='1-100') storage.set('largeFresh','true')
    delete sessions.current[level]
    if(target) dismissTarget()
    resetPlay()
    storage.set('level',level==='1-10'?'10':level==='1-100'?'100':level)
    setGame(next)
    setStats(readHistory(historySize(next)))
    setReady(true)
  }
  function resetPlay() {
    setRipple(null)
    setShowcase(null)
    setExpansion(null)
    voice.stop()
    setCelebrate(false)
    setPreviewPending(false)
    setReturning(null)
    setReady(false)
    setLookOpen(false)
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

  function chooseLook(next) {
    storage.set('theme',next)
    setLook(next)
  }
  function toggleMusic(event) {
    if(!music) enableMusic(event.nativeEvent)
    storage.set('music',String(!music))
    setMusic(!music)
  }
  function handZoom(value) {
    if(value===1) {
      setCell(null)
      if(!study) setFitted(game)
    }
    setZoom(value)
  }
  function toggleStudy() {
    setRipple(null)
    setFitted(null)
    if(returning) return
    if(ready) return startReady()
    if(!study) countPractice('study')
    voice.stop()
    setBloom(null)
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
    setLookOpen(false)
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
    manualPair.current=null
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
    input.current?.blur()
    flushSync(()=>{
      setWords(!words)
      editAnswer('')
    })
    if(!words) input.current?.focus()
  }

  const visible=showcase || game
  const boardSize=boardSide(visible)
  const manual=zoom>1
  const increment=large ? 2 : .25
  const heading=division==='agent' ? divisions[language][1] : math ? '1 × 2' : t.title
  const mode=[ready && 'ready-mode',study && 'study-mode',words?'word-mode':keypad && 'show-keys',complete && 'round-end'].filter(Boolean).join(' ')
  return <>
    <main data-division={division} data-size={boardSize} className={mode} data-returning={returning ? true : undefined} data-replay={replaying ? erasing ? 'erase' : 'return' : undefined}>
      <header className="masthead" inert={!!returning}>
        <div className="identity">
          <h1 className={heading.length>14?'long':''}>
            <button type="button" data-action="practice" title={lens[2]} aria-haspopup="dialog"
              aria-label={heading+' · '+lens[2]} onClick={()=>open('practice')}>
              <span>{heading}</span><ChevronDown size={16} aria-hidden="true"/>
            </button>
          </h1>
          <button className={'count-button'+(target?' challenge':'')} data-action="history"
            title={target?progress[7]:progress[2]} aria-haspopup="dialog" onClick={()=>open('history')}
            aria-label={zen[3]+' · '+progress[2]+' · '+t.pairs+' '+format(count)+' / '+format(pairCount)}>
            <span className="progress" data-count={count}>
              <ZenProgress game={game}/>
              <bdi dir="ltr">{target && <Flag/>}<span>{format(count)}</span> / {format(pairCount)}</bdi>
            </span>
          </button>
        </div>
        <nav>
          <Appearance {...{look,chooseLook,language,tilted}} flatLabel={t.flat} tiltLabel={t.tilt}
            canTilt={boardSize!==largeSide} toggleTilt={flipTilt} open={lookOpen} setOpen={setLookOpen}/>
          {large && <button className="tool classic-return" data-action="return-classic" aria-label={controls.classic} title={controls.classic}
            onClick={()=>returnToClassic(()=>choose('1-10',false))}><bdi dir="ltr">1–10</bdi></button>}
          <Clock ms={accumulated+elapsed} musicLabel={zen[2]} {...{music,toggleMusic,language,copy,soundLabel,t,labels,volume,changeVolume,mute,answers,toggleAnswers}}
            hearLevel={event=>{if(!voice.listening && answers) previewConfirm(event)}}
            mode={sound} change={changeSound} open={clockOpen} setOpen={setClockOpen}
            restart={()=>open('restart')} {...{study,controls,toggleStudy,complete,ready}}/>
          <div className="divider"/>
          <Tool action="language" label={t.language} onClick={()=>open('language')}>
            <Globe2/><span>{displayName(language)}</span>
          </Tool>
        </nav>
      </header>
      <div className="play" data-rapid={rapid || undefined}>
        <div ref={boardWindow} inert={ready || replaying} aria-hidden={ready || undefined} className={'board-window'+((following || manual) && !study && !complete ? ' following':'')}>
          <Board key={boardSize} game={visible} size={boardSize} pair={ready || replaying ? null : pair} tilted={tilted && !ready && !returning?.flat}
            replayCorner={returningNow && returning.corner} {...{format,celebrate,study,zoom,rapid,cell,following,light,zoomBy,expansion,ripple,setRipple}}
            hint={lens[ripple?4:1]} onZoom={handZoom} onInspect={inspect} onPause={toggleStudy} fresh={bloom?.pair} waiting={ready} returning={returningNow} paused={ready || !!dialog || clockOpen || !!returning} title={t.title}/>
        </div>
        <div className="console" inert={!!returning}>
          <div id="practice-menu" inert={!study}>
            <StudyTools {...{labels,format,cell,inspect,size,lens,ripple,choose,unlocked,t,open,zen,toggleStudy}} range={game.range} ordered={game.ordered} language={language}/>
          </div>
          {ready ? <section className="race-ready" aria-label={controls.ready}>
            <p><bdi dir="ltr">{game.ordered ? format(1)+'–'+format(10)+' · '+format(100) : levelOf(game).replace('-','–')}</bdi> · {controls.ready}</p>
            <button className="primary" data-action="start-ready" ref={readyButton} onClick={startReady}><Play size={18}/>{controls.start}</button>
            <small>{controls.readyHint}</small>
          </section> : complete ? !study && <Round key={levelOf(game)} {...{game,format,t,math,language,stats,target,otherLabel,progress,lens,zen,ranked}}
            prepare={()=>replay(!!game.ordered)}
            advance={()=>large ? returnToClassic(()=>choose('1-10',false)) : choose(game.range?'1-10':'1-100',false)} showRound={()=>open('round')}
            showHistory={()=>open('history')} showWorld={()=>open('world')}/> :
          <div className="answers" inert={study}>
          <div className={'entry '+feedbackStyle}>
            <div className="input-tools">
              <Tool action="keyboard" label={keyLabel} aria-pressed={keypad} onClick={()=>setKeypad(!keypad)}><Keyboard/></Tool>
              {voice.available && <>
                <Tool action="input" label={copy[3]} onClick={()=>open('mic')}><ChevronDown/></Tool>
                <Tool action="mic" aria-pressed={voice.listening}
                  label={voice.listening ? t.close+' · '+voiceCopy[0] : voiceCopy[0]} onClick={speak}>
                  {voice.listening?<Square fill="currentColor"/>:<Mic/>}
                </Tool>
              </>}
            </div>
            <div className="equation" dir="ltr" data-a={pair[0]} data-b={pair[1]} aria-live="polite" aria-atomic="true">
              <span className="factors">{format(pair[0])}<i>×</i>{format(pair[1])}<i>=</i></span>
              <input ref={input} type="text" dir="auto" inputMode={words?'text':'none'} enterKeyHint="done" maxLength={80} autoComplete="off" spellCheck="false"
                aria-label={t.answer+' '+format(pair[0])+' × '+format(pair[1])+' = ?'} aria-invalid={wrong}
                aria-describedby={inputHint ? 'answer-hint' : undefined}
                onFocus={e=>e.target.select()}
                placeholder={previewAnswer!=null ? format(previewAnswer) : words || voice.listening ? '' : '?'}
                value={(previewAnswer!=null ? '' : answer).replace(/[0-9]/g,d=>format(Number(d)))}
                onChange={event=>{
                  const text=event.target.value
                  const hasWords=/\p{L}/u.test(text)
                  if(hasWords) setWords(true)
                  editAnswer(words || hasWords ? text : digits(text,large ? 5 : 3))
                }}/>
            </div>
            <div className="input-tools">
              <Tool action="words" label={words?keyLabel:voiceCopy[1]} aria-pressed={words} onClick={toggleWords}>
                {words?<Keyboard/>:<CaseSensitive/>}
              </Tool>
              <Tool action="submit" label={t.check} disabled={!displayed} onClick={()=>press('enter')}>
                {displayed || feedbackStyle==='right'?<Check/>:<CornerDownLeft/>}
              </Tool>
            </div>
            {inputHint && <p id="answer-hint" className="answer-hint" dir="auto">{inputHint}</p>}
            <div className={'feedback '+feedbackStyle} role="status">
              {voice.recovering ? <span className="reconnecting">{voiceCopy[2]}</span> :
                voice.listening && previewAnswer!=null ? voiceCopy[2] :
                handsFree && voice.quiet ? <button data-action="retry-voice" onClick={voice.retry}>
                  <RefreshCw size={14}/>{t.retry} · {voiceCopy[0]}
                </button> :
                voice.listening && feedback==='speech' ? t.retry :
                voice.listening && !feedback ? (handsFree ? copy[9] : voiceCopy[2]) :
                feedback==='speech' ? voiceCopy[3] :
                feedbackStyle && <>{wrong?<X size={14}/>:<Check size={14}/>}{!math && (wrong?t.retry:t.correct)}</>}
            </div>
          </div>
          <Keypad {...{format,t,press}} empty={!displayed}/>
          </div>}
        </div>
      </div>
    </main>
    {dialog && <Dialog key={groupVisit} {...{t,language,choice,automatic,select,format,voiceCopy,copy,controls,lens,game,stats}}
      historyProps={{stats,setStats,size:ranked || side,target,dismissTarget,openGroups:()=>open('groups')}}
      level={levelOf(game)} unlocked={unlocked} selectMode={level=>{
        if(level===levelOf(game)) return closeDialog()
        choose(level,study)
      }}
      prepare={replay}
      ranked={ranked} sameLevel={levelOf(game)!=='1-10'}
      score={complete && ranked ? Math.round(accumulated) : null} settings={voice.settings} error={micError}
      kind={dialog} consent={startVoice} close={closeDialog}/>}
  </>
}

initAnalytics()
createRoot(document.getElementById('root')).render(<App/>)
