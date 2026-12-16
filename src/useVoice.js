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
  clearTimeout(job.idle)
  clearTimeout(job.settle)
  job.settle=null
  job.confirm=null
  job.discard=null
  const mic=job.mic
  job.mic=null
  if(!mic) return
  mic.onresult=mic.onnomatch=mic.onerror=mic.onend=mic.onstart=mic.onaudiostart=mic.onspeechstart=mic.onspeechend=mic.onaudioend=null
  if(abort) {
    try {mic.abort()} catch { /* Already ended. */ }
  }
}

export function useVoice(language,onAnswer,onFailure,max=100,expected=null,blocked=()=>false) {
  const [listening,setListening]=useState(false)
  const [settings,setSettings]=useState(null)
  const [quiet,setQuiet]=useState(false)
  const [partial,setPartial]=useState(null)
  const [recovering,setRecovering]=useState(false)
  const current=useRef(null)
  const callbacks=useRef(null)
  useLayoutEffect(()=>{callbacks.current={onAnswer,onFailure,expected,blocked}})
  const Recognition=window.SpeechRecognition || window.webkitSpeechRecognition
  const confirm=useCallback(()=>current.current?.confirm?.() ?? false,[])
  const discard=useCallback(()=>current.current?.discard?.(),[])
  const stop=useCallback(()=>{
    const job=current.current
    if(!job) return
    current.current=null
    retire(job)
    release(job.stream)
    setPartial(null)
    setRecovering(false)
    setQuiet(false)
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
      try {
        const mic=new Recognition()
        job.mic=mic
        mic.lang=languages[job.locale]
        mic.continuous=continuous
        // Show tentative numbers immediately, including in one-answer mode.
        mic.interimResults=true
        mic.maxAlternatives=3
        const read=speechReader(language==='math' ? mic.lang : language,max)
        const active=()=>current.current===job && job.mic===mic
        let error,receivedNumber=false,lastPreview,startedListening=false,closing=false,pendingSpeech=false
        let previewSince,speechEnded=false,ended=false,requestedStop=false,ignoreUtterance=false
        // Only time pending operations. A healthy, silent microphone can stay
        // open indefinitely without prompting the OS to signal a new session.
        function arm(ms,fn) {
          clearTimeout(job.timer)
          job.timer=setTimeout(()=>{if(active()) fn()},ms)
        }
        function renew(ended=false) {
          if(!active()) return
          // An end event already guarantees disconnection. Even a terminal
          // failure should not send another cancellation to the device.
          retire(job,!ended)
          if(document.hidden) return stop()
          const languageRetry=error==='language-not-supported' && job.locale+1<languages.length
          if(languageRetry) job.locale++
          else if(!continuous) return fail('speech')
          else if(error==='language-not-supported') return fail('language')
          // Some Android services end after several seconds of silence.
          // Count *all* empty sessions so the system can't chime indefinitely.
          else if(!receivedNumber || (error && error!=='no-speech')) job.failures++
          else job.failures=0
          if(job.failures>=4) return fail(error==='audio-capture' ? 'input' : 'speech')
          setPartial(null)
          setRecovering(true)
          job.timer=setTimeout(listen,job.failures ? 350*2**(job.failures-1) : 120)
        }
        // A completely silent service is indistinguishable from a child
        // thinking. Offer one-tap recovery without cycling a healthy mic.
        function activity() {
          if(!continuous || closing) return
          clearTimeout(job.idle)
          setQuiet(false)
          job.idle=setTimeout(()=>{if(active()) setQuiet(true)},15000)
        }
        function ready() {
          if(!active() || error || startedListening) return
          startedListening=true
          job.started=true
          setRecovering(false)
          if(continuous && !closing) clearTimeout(job.timer)
          activity()
        }
        function requestFinal() {
          requestedStop=true
          closing=true
          arm(2200,()=>renew())
          try {mic.stop()} catch {renew()}
        }
        function deliver(value) {
          if(callbacks.current.blocked()) return
          if(!continuous) stop()
          if(value==null) callbacks.current.onFailure('speech')
          else {
            receivedNumber=true
            job.failures=0
            callbacks.current.onAnswer(String(value))
          }
        }
        job.discard=()=>{
          if(!active()) return
          // A manual answer supersedes this utterance but doesn't close the mic.
          if(!read.confirmPreview() && (pendingSpeech || speechEnded)) ignoreUtterance=true
          cancelPreview()
        }
        // A tap on ✓ can accept any live preview. Share the same result slot
        // with automatic recovery so a delayed final never scores it twice.
        job.confirm=()=>{
          if(!active() || error || document.hidden || callbacks.current.blocked() || lastPreview==null) return false
          const answer=lastPreview
          read.confirmPreview()
          cancelPreview()
          pendingSpeech=false
          speechEnded=false
          if(continuous && !closing) clearTimeout(job.timer)
          activity()
          if(ended && !continuous) retire(job,false)
          deliver(answer)
          if(ended && active()) renew(true)
          return true
        }
        // Some engines withdraw an interim or finish speaking without
        // delivering a final. Only recover the exact answer at a boundary.
        // Give revisions time to turn e.g. "forty" into "forty two".
        function settlePreview() {
          if(lastPreview==null || lastPreview!==callbacks.current.expected ||
              requestedStop || error || document.hidden || callbacks.current.blocked()) return false
          if(job.settle!=null) return true
          if(continuous && !closing) clearTimeout(job.timer)
          const wait=Math.max(160,800-(performance.now()-previewSince))
          job.settle=setTimeout(()=>{
            job.settle=null
            if(!active() || error || document.hidden) return
            if(lastPreview===callbacks.current.expected) job.confirm()
            else if(ended) renew(true)
          },wait)
          return true
        }
        function cancelPreview() {
          clearTimeout(job.settle)
          job.settle=null
          lastPreview=undefined
          setPartial(null)
        }
        mic.onstart=mic.onaudiostart=ready
        mic.onspeechstart=()=>{
          if(!active() || error || closing) return
          ready()
          if(speechEnded || job.settle!=null) cancelPreview()
          speechEnded=false
          ignoreUtterance=false
          read.beginSpeech()
          if(!continuous || pendingSpeech) return
          pendingSpeech=true
          arm(6500,requestFinal)
        }
        mic.onspeechend=()=>{
          if(!active() || error || closing) return
          speechEnded=pendingSpeech || lastPreview!=null
          if(settlePreview()) {pendingSpeech=false;return}
          if(!continuous || !pendingSpeech) return
          pendingSpeech=false
          // Speech ended but the engine has not sent a usable result.
          arm(2600,requestFinal)
        }
        mic.onnomatch=()=>{
          if(!active() || error || closing) return
          ready()
          if(continuous) clearTimeout(job.timer)
          pendingSpeech=false
          ignoreUtterance=false
          if(!settlePreview()) cancelPreview()
        }
        mic.onresult=event=>{
          if(!active() || error || ended) return
          const {finals,partial:preview}=read(event)
          ready()
          if(ignoreUtterance || callbacks.current.blocked()) {
            if(preview!==undefined) read.confirmPreview()
            cancelPreview()
            if(finals.length || preview===undefined) {
              ignoreUtterance=pendingSpeech=speechEnded=false
              if(continuous && !closing) clearTimeout(job.timer)
            }
            return
          }
          if(!finals.length && preview===undefined && settlePreview()) return
          const changed=finals.length || preview!==lastPreview
          if(changed) {
            cancelPreview()
            previewSince=performance.now()
            if(preview!=null) setPartial(preview)
            lastPreview=preview
          }
          if(continuous && !closing) {
            // Music or room noise can trigger speechstart followed by an
            // unrecognized, withdrawn or replayed result. The service is still
            // responding. Don't stop and reopen it for those events.
            if(preview==null) {
              pendingSpeech=false
              clearTimeout(job.timer)
            } else if(changed) arm(3200,requestFinal)
          }
          if(finals.length) speechEnded=false
          if(speechEnded || closing) settlePreview()
          if(!finals.length) return
          pendingSpeech=false
          activity()
          for(const value of finals) {
            // A previous answer in this batch can finish the board and stop capture.
            if(!active()) break
            deliver(value)
          }
        }
        mic.onerror=event=>{
          if(!active()) return
          error=event.error
          // A browser's own stop button may report "aborted". Never reopen
          // the microphone automatically after that explicit cancellation.
          if(error==='aborted') {
            retire(job,false)
            return fail('speech')
          }
          if(error==='language-not-supported') {
            if(job.locale+1>=languages.length) return fail('language')
          } else if(!continuous || !(['network','no-speech'].includes(error) ||
              (error==='audio-capture' && job.started))) {
            return fail(['audio-capture','service-not-allowed','not-allowed'].includes(error) ? failureType(error) : 'speech')
          }
          // A few mobile engines never send end after silence or a network error.
          arm(220,()=>renew())
        }
        mic.onend=()=>{
          if(!active()) return
          ended=closing=true
          clearTimeout(job.timer)
          if(!settlePreview()) renew(true)
        }
        mic.onaudioend=()=>{
          if(!active() || error || closing) return
          closing=true
          settlePreview()
          if(continuous) arm(1800,()=>renew())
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
  function retry() {
    if(!current.current || !settings?.continuous || document.hidden) return
    stop()
    start(settings)
  }
  return {available:Boolean(Recognition),listening,settings,partial,recovering,quiet,confirm,discard,retry,start,stop}
}
