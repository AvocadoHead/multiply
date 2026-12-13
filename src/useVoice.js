import {useCallback, useEffect, useRef, useState} from 'react'

export function useVoice(language, onAnswer, onFailure) {
  const [listening, setListening] = useState(false)
  const [asked, setAsked] = useState(false)
  const current = useRef(null)
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
  const stop = useCallback(()=>{
    const job=current.current
    if (!job) return
    current.current=null
    clearTimeout(job.timeout)
    job.mic.onresult=job.mic.onerror=job.mic.onend=null
    try { job.mic.abort() } catch { /* The browser already ended this request. */ }
    setListening(false)
  },[])

  useEffect(()=>{
    function onHidden() { if(document.hidden) stop() }
    document.addEventListener('visibilitychange',onHidden)
    return ()=>{
      document.removeEventListener('visibilitychange',onHidden)
      stop()
    }
  },[language,stop])

  // No autoplay, continuous listening, recording or automatic retries.
  function start() {
    if (!Recognition || current.current || document.hidden) return
    setAsked(true)
    try {
      const mic=new Recognition()
      const tag=language==='math' ? navigator.language : language
      const locale=new Intl.Locale(tag)
      mic.lang = tag==='pt' ? 'pt-BR' : locale.language + '-' + locale.maximize().region
      mic.continuous=false
      mic.interimResults=false
      mic.maxAlternatives=1
      const fail=()=>{
        if (current.current?.mic!==mic) return
        stop()
        onFailure()
      }
      mic.onresult=event=>{
        if(current.current?.mic!==mic) return
        const text=event.results[0]?.[0]?.transcript?.trim()
        stop()
        if(text) onAnswer(text)
        else onFailure()
      }
      mic.onerror=mic.onend=fail
      current.current={mic,timeout:setTimeout(fail,10000)}
      setListening(true)
      mic.start()
    } catch {
      stop()
      onFailure()
    }
  }
  return {available:Boolean(Recognition),listening,asked,start,stop}
}
