import {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react'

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

const permissionError = code => ['not-allowed','service-not-allowed','NotAllowedError','SecurityError'].includes(code)
export const failureType = code => permissionError(code) ? 'denied' : 'input'

export function useVoice(language, onAnswer, onFailure) {
  const [listening,setListening] = useState(false)
  const [settings,setSettings] = useState(null)
  const current=useRef(null)
  const callbacks=useRef(null)
  useLayoutEffect(()=>{callbacks.current={onAnswer,onFailure}})
  const Recognition=window.SpeechRecognition || window.webkitSpeechRecognition
  const stop=useCallback(()=>{
    const job=current.current
    if(!job) return
    current.current=null
    clearTimeout(job.timer)
    const mic=job.mic
    if(mic) {
      mic.onresult=mic.onerror=mic.onend=null
      try {mic.abort()} catch { /* Already ended. */ }
    }
    release(job.stream)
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

  // Only the microphone button or the disclosure's confirmation starts a job.
  // A job owns its stream, and any short gaps between browser recognition sessions.
  async function start(options=settings) {
    if(!Recognition || current.current || document.hidden || !options) return
    const {deviceId,continuous}=options
    const job={rapidEnds:0}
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
        const tag=language==='math' ? navigator.language : language
        const locale=new Intl.Locale(tag)
        mic.lang=tag==='pt' ? 'pt-BR' : locale.language+'-'+locale.maximize().region
        mic.continuous=continuous
        mic.interimResults=false
        mic.maxAlternatives=1
        let consumed=0
        mic.onresult=event=>{
          if(current.current!==job || job.mic!==mic) return
          // Continuous results include earlier turns. Submit one new final only.
          const index=event.results.length-1
          const result=event.results[index]
          if(index<Math.max(consumed,event.resultIndex || 0) || !result || result.isFinal===false) return
          consumed=index+1
          job.rapidEnds=0
          const text=result[0]?.transcript?.trim().replace(/[.!?。！？؟]+$/u,'')
          if(!continuous) stop()
          if(text) callbacks.current.onAnswer(text)
          else callbacks.current.onFailure('speech')
        }
        mic.onerror=event=>{
          if(continuous && event.error==='no-speech') return // onend renews the session
          const code=event.error
          fail(permissionError(code) || code==='audio-capture' ? failureType(code) : 'speech')
        }
        mic.onend=()=>{
          if(current.current!==job || job.mic!==mic) return
          job.mic=null
          if(!continuous) return fail('speech')
          // Android may end even a continuous session after a single utterance.
          // Bound rapid empty endings so a broken service cannot spin indefinitely.
          job.rapidEnds=!consumed && performance.now()-started<1500 ? job.rapidEnds+1 : 0
          if(job.rapidEnds>=3) return fail('speech')
          job.timer=setTimeout(listen,job.rapidEnds ? 750 : 240)
        }
        if(!continuous) job.timer=setTimeout(()=>fail('speech'),10000)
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
  return {available:Boolean(Recognition),listening,settings,start,stop}
}
