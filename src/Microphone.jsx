import React, {useEffect, useRef, useState} from 'react'
import {AudioLines, Mic, Square} from 'lucide-react'
import {canChooseInput, failureType, openInput, release} from './useVoice.js'

export default function Microphone({voiceCopy, copy, consent, settings, error, t, close, language}) {
  const [deviceId,setDeviceId]=useState(settings?.deviceId || '')
  const [continuous,setContinuous]=useState(settings?.continuous || false)
  const [devices,setDevices]=useState([])
  const [failure,setFailure]=useState(error)
  const [testing,setTesting]=useState(false)
  const [level,setLevel]=useState(0)
  const preview=useRef(null)
  const canSelect=canChooseInput()
  const Audio=window.AudioContext || window.webkitAudioContext
  const canTest=Boolean(navigator.mediaDevices?.getUserMedia && Audio)
  async function listInputs() {
    if(!canSelect) return
    try {
      const list=await navigator.mediaDevices.enumerateDevices()
      setDevices(list.filter(item=>item.kind==='audioinput' && item.deviceId && item.deviceId!=='default'))
    } catch { /* Default input still works. */ }
  }
  function stopTest() {
    const active=preview.current
    if(!active) return
    preview.current=null
    clearInterval(active.interval)
    clearTimeout(active.timer)
    release(active.stream)
    active.audio?.close().catch(()=>{})
    setTesting(false)
    setLevel(0)
  }
  useEffect(()=>{
    listInputs()
    const hide=()=>{if(document.hidden) stopTest()}
    document.addEventListener('visibilitychange',hide)
    window.addEventListener('pagehide',stopTest)
    navigator.mediaDevices?.addEventListener?.('devicechange',listInputs)
    return ()=>{
      document.removeEventListener('visibilitychange',hide)
      window.removeEventListener('pagehide',stopTest)
      navigator.mediaDevices?.removeEventListener?.('devicechange',listInputs)
      stopTest()
    }
  },[])

  // A short, local level check. Nothing is routed to speakers or recognition.
  async function test(id) {
    stopTest()
    setFailure(null)
    setTesting(true)
    const active={}
    preview.current=active
    try {
      const audio=active.audio=new Audio()
      if(audio.state==='suspended') audio.resume().catch(()=>{})
      const stream=await openInput(id)
      if(preview.current!==active) return release(stream)
      active.stream=stream
      listInputs()
      const meter=audio.createAnalyser()
      meter.fftSize=1024
      audio.createMediaStreamSource(stream).connect(meter)
      const data=new Float32Array(meter.fftSize)
      active.interval=setInterval(()=>{
        meter.getFloatTimeDomainData(data)
        const rms=Math.sqrt(data.reduce((sum,n)=>sum+n*n,0)/data.length)
        setLevel(Math.min(1,Math.sqrt(rms*4)))
      },80)
      active.timer=setTimeout(stopTest,12000)
    } catch(err) {
      if(preview.current!==active) return
      stopTest()
      setFailure(failureType(err.name))
    }
  }
  function select(id) {
    setDeviceId(id)
    setFailure(null)
    if(testing) test(id)
  }
  const revealHint={
    he:'בדיקת המיקרופון תציג את מקורות הקלט הזמינים אחרי אישור הגישה.',
    en:'Test your microphone to allow access and see the available inputs.'
  }[language]
  const missing=deviceId && !devices.some(d=>d.deviceId===deviceId)
  return <>
    <label className="hands-free">
      <input type="checkbox" id="hands-free" checked={continuous} onChange={e=>setContinuous(e.target.checked)}/>
      {copy[9]}
    </label>
    <p className="mic-notice">{continuous ? copy[10] : voiceCopy[4]}</p>
    {canSelect && <label className="input-choice">
      {copy[3]}
      <select id="mic-input" value={deviceId} onChange={e=>select(e.target.value)}>
        <option value="">{copy[5]}</option>
        {missing && <option disabled value={deviceId}>—</option>}
        {devices.map((item,i)=><option key={item.deviceId} value={item.deviceId}>
          {item.label || voiceCopy[0]+' '+(i+1)}
        </option>)}
      </select>
    </label>}
    {canSelect && !devices.length && !failure && !testing && revealHint && <p className="mic-notice">{revealHint}</p>}
    {canTest && <button data-test-mic="" className="mic-test" aria-pressed={testing}
      onClick={()=>testing ? stopTest() : test(deviceId)}>
      {testing ? <Square size={15} fill="currentColor"/> : <AudioLines size={18}/>}
      {testing ? copy[6] : copy[4]}
      <meter aria-label={copy[6]} min="0" max="1" value={level}/>
    </button>}
    {!canSelect && <p className="mic-notice">{copy[8]}</p>}
    {failure && <p role="alert">{failure==='denied' ? copy[7] :
      failure==='service' ? (language==='he' ? 'הדפדפן לא מאפשר להשתמש בשירות זיהוי הדיבור. אפשר להקליד תשובה.' :
        language==='en' ? 'The browser blocked the speech service. You can still type answers.' : voiceCopy[3]) :
      failure==='language' ? (language==='he' ? 'שירות זיהוי הדיבור לא תומך בשפה שנבחרה. אפשר להקליד או להחליף שפה.' :
        language==='en' ? 'Speech recognition is unavailable in this language. Type an answer or switch languages.' :
        t.language+' · '+voiceCopy[3]) :
      language==='he' ? 'לא התקבל שמע. בדקו שהמיקרופון מחובר ונסו לבחור מקור קלט אחר.' :
      language==='en' ? 'No audio input. Check the connection or try another microphone.' :
      copy[3]+' · '+voiceCopy[3]}</p>}
    <div className="actions">
      <button onClick={close}>{t.cancel}</button>
      <button className="primary" disabled={!!missing} onClick={()=>{stopTest();consent({deviceId,continuous})}}>
        <Mic size={18}/>{voiceCopy[5]}
      </button>
    </div>
  </>
}
