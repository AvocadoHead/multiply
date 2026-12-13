import {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react'
import {speechLanguages, speechReader} from './speech.js'

// The optional start(track) overload has no feature flag. Calling start() to
// probe for it could open an unintended microphone on default-only browsers.
export function canChooseInput() {
  const ua=navigator.userAgent
  return Boolean(navigator.mediaDevices?.getUserMedia && navigator.mediaDevices.enumerateDevices &&
    !/Android|Mobile|iPhone|iPad/.test(ua) &&
    (Number(ua.match(/Chrom(?:e|ium)\/(\d+)/)?.[1])>=135 || Number(ua.match(/Firefox\/(\d+)/)?.[1])>=160))
}

export function openInput(deviceId) {
  return navigator.mediaDevices.getUserMedia({audio:deviceId ? {deviceId:{exact:deviceId}} : true, video:false})
}
export function release(stream) {
  stream?.getTracks().forEach(track=>track.stop())
}

export function failureType(code) {
  if(code==='service-not-allowed') return 'service'
  if(code==='language-not-supported') return 'language'
  if(['not-allowed','NotAllowedError','SecurityError'].includes(code)) return 'denied'
  return 'input'
}

// Detach first. A recognizer may still deliver a queued end/error after abort.
function retire(job,abort=true) {
  clearTimeout(job.timer)
  const mic=job.mic
  job.mic=null
  if(!mic) return
  mic.onresult=mic.onerror=mic.onend=mic.onstart=mic.onaudiostart=mic.onspeechstart=mic.onaudioend=null
  if(abort) {
    try {mic.abort()} catch { /* Already ended. */ }
  }
}

export function useVoice(language,onAnswer,onFailure) {
  const [listening,setListening]=useState(false)
  const [settings,setSettings]=useState(null)
  const [partial,setPartial]=useState(null)
  const [recovering,setRecovering]=useState(false)
  const current=useRef(null)
  const callbacks=useRef(null)
  useLayoutEffect(()=>{callbacks.current={onAnswer,onFailure}})
  const Recognition=window.SpeechRecognition || window.webkitSpeechRecognition
  const stop=useCallback(()=>{
    const job=current.current
    if(!job) return
    current.current=null
    retire(job)
    release(job.stream)
    setPartial(null)
    setRecovering(false)
    setListening(false)
  },[])

  useEffect(()=>{
    function onHidden() {if(document.hidden) stop()}
    document.addEventListener('visibilitychange',onHidden)
    window.addEventListener('pagehide',stop)
    return ()=>{
      document.removeEventListener('visibilitychange',onHidden)
      window.removeEventListener('pagehide',stop)
      stop()
    }
  },[language,stop])

  async function start(options=settings) {
    if(!Recognition || current.current || document.hidden || !options) return
    const {deviceId,continuous}=options
    const languages=speechLanguages(language,navigator.languages || [navigator.language])
    const job={failures:0,locale:0,started:false}
    current.current=job
    setSettings(options)
    setListening(true)
    const fail=reason=>{
      if(current.current!==job) return
      stop()
      callbacks.current.onFailure(reason)
    }
    function listen() {
      if(current.current!==job) return
      if(document.hidden) return stop()
      const started=performance.now()
      try {
        const mic=new Recognition()
        job.mic=mic
        mic.lang=languages[job.locale]
        mic.continuous=continuous
        mic.interimResults=continuous
        mic.maxAlternatives=3
        const read=speechReader(language==='math' ? mic.lang : language)
        const active=()=>current.current===job && job.mic===mic
        let error,received=false,lastPreview,startedListening=false,closing=false
        // Only time pending operations. A healthy, silent microphone can stay
        // open indefinitely without prompting the OS to signal a new session.
        function arm(ms,fn) {
          clearTimeout(job.timer)
          job.timer=setTimeout(()=>{if(active()) fn()},ms)
        }
        function renew(ended=false) {
          if(!active()) return
          if(document.hidden) return stop()
          const languageRetry=error==='language-not-supported' && job.locale+1<languages.length
          if(languageRetry) job.locale++
          else if(!continuous) return fail('speech')
          else if(error==='language-not-supported') return fail('language')
          else if((error && error!=='no-speech') ||
            (!received && (performance.now()-started<1500 || (closing && !ended)))) job.failures++
          else job.failures=0
          if(job.failures>=4) return fail(error==='audio-capture' ? 'input' : 'speech')
          retire(job,!ended)
          setPartial(null)
          setRecovering(true)
          job.timer=setTimeout(listen,job.failures ? 350*2**(job.failures-1) : 120)
        }
        function ready() {
          if(!active() || error || startedListening) return
          startedListening=true
          job.started=true
          setRecovering(false)
          if(continuous && !closing) clearTimeout(job.timer)
        }
        function requestFinal() {
          closing=true
          arm(2200,()=>renew())
          try {mic.stop()} catch {renew()}
        }
        mic.onstart=mic.onaudiostart=ready
        mic.onspeechstart=()=>{
          if(!active() || error || closing) return
          ready()
          if(continuous) arm(6500,requestFinal)
        }
        mic.onresult=event=>{
          if(!active() || error) return
          const {finals,partial:preview}=read(event)
          if(!finals.length && preview===lastPreview) return
          lastPreview=preview
          ready()
          if(continuous) {
            setPartial(preview ?? null)
            // Give feedback immediately but never score a half-spoken number.
            // If a provisional result stalls, ask the engine to finish it.
            // A late final after audioend is valid but capture is still over.
            if(!closing) {
              if(preview!==undefined) arm(1800,requestFinal)
              else clearTimeout(job.timer)
            }
          }
          if(!finals.length) return
          received=true
          job.failures=0
          for(const value of finals) {
            // A previous answer in this batch can finish the board and stop capture.
            if(!active()) break
            if(!continuous) stop()
            if(value!=null) callbacks.current.onAnswer(String(value))
            else callbacks.current.onFailure('speech')
          }
        }
        mic.onerror=event=>{
          if(!active()) return
          error=event.error
          if(error==='language-not-supported') {
            if(job.locale+1>=languages.length) return fail('language')
          } else if(!continuous || !(['aborted','network','no-speech'].includes(error) ||
              (error==='audio-capture' && job.started))) {
            return fail(['audio-capture','service-not-allowed','not-allowed'].includes(error) ? failureType(error) : 'speech')
          }
          // A few mobile engines never send end after silence or a network error.
          arm(220,()=>renew())
        }
        mic.onend=()=>renew(true)
        mic.onaudioend=()=>{
          if(!active() || !continuous || error || closing) return
          closing=true
          arm(1800,()=>renew())
        }
        // Do not keep reopening an unanswered permission request.
        arm(continuous ? 14000 : 10000,()=>{
          if(!continuous || !job.started) return fail('speech')
          error='startup-timeout'
          renew()
        })
        if(job.stream) mic.start(job.stream.getAudioTracks()[0])
        else mic.start()
      } catch(error) { fail(failureType(error.name)) }
    }

    if(deviceId) {
      try {
        const stream=await openInput(deviceId)
        if(current.current!==job) return release(stream)
        job.stream=stream
        const track=stream.getAudioTracks()[0]
        if(track?.readyState!=='live') return fail('input')
        track.addEventListener('ended',()=>fail('input'),{once:true})
      } catch(error) {return fail(failureType(error.name))}
    }
    listen()
  }
  return {available:Boolean(Recognition),listening,settings,partial,recovering,start,stop}
}
