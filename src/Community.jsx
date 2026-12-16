import React, {useEffect, useMemo, useState} from 'react'
import agentLabels from './locales/agent.js'
import {ArrowUpRight, CodeXml, Monitor, Check, MessageCircle, RefreshCw, Trophy} from 'lucide-react'
import {roundText} from './locales/round-controls.js'
import finish from './locales/finish.js'
import {division,automated,eligible,minimumTime,rankingBest} from './division.js'
import {compareRound} from './results.js'
import {readHistory} from './history.js'
import {worldRequest, sendFeedback} from './online.js'
import {regions} from './regions.js'
import {duration} from './game.js'
import Privacy from './Privacy.jsx'
import './community.css'

export function Contact({language,labels,setPanel}) {
  return <footer className="contact">
    <button data-action="feedback" onClick={()=>setPanel('feedback')}><MessageCircle size={16}/>{labels[5]}</button>
    <a href="https://avocadohead.github.io/Eyal-Izenman-Showreel-Portfolio-Website-2026/"
      target="_blank" rel="noopener noreferrer" data-action="portfolio">
      {language==='he'?'איל איזנמן':'Eyal Izenman'}<ArrowUpRight size={14}/>
    </a>
  </footer>
}

const personal=/@|https?:\/\/|www\.|\d(?:[ .()-]*\d){6}/i
export function Feedback({language,labels}) {
  const [category,choose]=useState('bug')
  const [message,write]=useState('')
  const [status,setStatus]=useState('idle')
  const busy=status==='sending'
  const text=message.trim()
  async function submit(event) {
    event.preventDefault()
    if(!text || busy || personal.test(text)) return
    setStatus('sending')
    try {
      await sendFeedback(category,text)
      write('')
      setStatus('sent')
    } catch {setStatus('failed')}
  }
  if(status==='sent') return <p className="thanks" role="status"><Check/>{labels[11]}</p>
  return <form className="community note" aria-busy={busy} onSubmit={submit}>
    <div className="kinds">
      {['bug','idea'].map((kind,i)=><button key={kind} type="button" data-kind={kind}
        aria-pressed={category===kind} disabled={busy} onClick={()=>choose(kind)}>{labels[6+i]}</button>)}
    </div>
    <label>{labels[8]}
      <textarea dir="auto" maxLength={500} rows={5} value={message} required disabled={busy}
        autoComplete="off" onChange={event=>write(event.target.value)} aria-invalid={personal.test(text)}/>
    </label>
    <small className={personal.test(text)?'warning':''}>{labels[9]}</small>
    <button className="publish" data-action="send-feedback" disabled={!text || busy || personal.test(text)}>
      {busy?'…':status==='failed'?labels[14]:labels[10]}
    </button>
    <Privacy language={language}/>
  </form>
}

function countryNames(language) {
  const locale=language==='math'?'en':language
  const names=new Intl.DisplayNames(locale,{type:'region'})
  const compare=new Intl.Collator(locale).compare
  return new Map(regions.map(code=>[code,names.of(code)]).sort((a,b)=>compare(a[1],b[1])))
}

function Identity({player,countries,agentText}) {
  const {nickname,country,number,model,method}=player
  const mode=method==='code'?agentText?.[1]:method==='computer'?agentText?.[2]:null
  return <span className="player">
    <bdi>{nickname || 'Multiplyer'+(number??'…')}</bdi>
    {agentText && (model || mode) && <small className="attribution">
      {model && <bdi>{model}</bdi>}{model && mode && ' · '}{mode}
    </small>}
    {country && <small>{countries.get(country)}</small>}
  </span>
}

function Score({ms,format}) {
  return <bdi className="score" dir="ltr">{duration(ms,format)}<small>.{String(ms%1000).padStart(3,'0').replace(/\d/g,n=>format(Number(n)))}</small></bdi>
}

function Entry({best,me,countries,labels,format,busy,request,allowCountry,divisionName,agentText}) {
  const [name,setName]=useState(me?.nickname||'')
  const [country,setCountry]=useState(me?.country||'')
  const [modelName,setModelName]=useState(me?.model||'')
  const [method,setMethod]=useState(me?.method||null)
  const model=modelName.trim().normalize('NFC')
  const invalidModel=model && (!/^[\p{L}\p{N}][\p{L}\p{N} ._+-]{0,39}$/u.test(model) || /(?:[0-9][ ._-]*){7}|www\./i.test(model))
  const nickname=name.trim().normalize('NFC')
  const invalid=nickname && (!/^[\p{L}\p{N}_-]{1,18}$/u.test(nickname) || /\d{5}|^(multiplyer|multiplier)\d+$/i.test(nickname))
  const entry={nickname:nickname||null,country:country||null,score:best}
  if(agentText) Object.assign(entry,{model:model||null,method})
  const changed=!me || best<me.best || me.nickname!==entry.nickname || me.country!==entry.country ||
    (agentText && ((me.model??null)!==entry.model || (me.method??null)!==method))
  return <form className="world-entry" onSubmit={event=>{
    event.preventDefault()
    if(changed && !invalid && !invalidModel && !busy) request('share',entry)
  }}>
    <small><strong>{divisionName}</strong> · {labels[4]} {labels[19]}</small>
    <div className="player-details" data-agent={!!agentText}>
      <label>{labels[16]}
        <input dir="auto" autoComplete="off" spellCheck="false" value={name} maxLength={18}
          placeholder={me?'Multiplyer'+me.number:'Multiplyer…'} aria-invalid={!!invalid}
          onChange={event=>setName(event.target.value)}/>
      </label>
      {agentText && <label>{agentText[0]}
        <input name="model" dir="auto" autoComplete="off" spellCheck="false" value={modelName} maxLength={40}
          aria-invalid={!!invalidModel} onChange={event=>setModelName(event.target.value)}/>
      </label>}
      {allowCountry && <label>{labels[17]}
        <select value={country} onChange={event=>setCountry(event.target.value)}>
          <option value="">—</option>
          {Array.from(countries,([code,label])=><option key={code} value={code}>{label}</option>)}
        </select>
      </label>}
    </div>
    {agentText && <div className="kinds agent-method" role="group" aria-label={agentText[3]}>
      {['code','computer'].map((key,i)=><button key={key} data-method={key} type="button"
        disabled={busy} aria-pressed={method===key} onClick={()=>setMethod(method===key?null:key)}>
        {i?<Monitor size={16}/>:<CodeXml size={16}/>}{agentText[1+i]}
      </button>)}
    </div>}
    {invalidModel && <small className="warning" role="alert">A–Z · 0–9 · . _ + –</small>}
    {invalid && <small className="warning" role="alert">A–Z · 0–9 · _ · –</small>}
    <div className="preview">
      <Identity player={{...entry,number:me?.number}} {...{countries,agentText}}/>
      <Score ms={best} format={format}/>
    </div>
    <button className="publish" data-action="share-world" disabled={busy || !!invalid || !!invalidModel || !changed}>
      {!changed && <Check size={18}/>}{!changed?labels[11]:me?labels[18]:labels[1]}
    </button>
  </form>
}

export function World({language,format,labels,score,size,group,divisionText}) {
  const [table,setTable]=useState(null)
  const [busy,setBusy]=useState(true)
  const [error,setError]=useState(false)
  const [unavailable,setUnavailable]=useState(false)
  const [editing,setEditing]=useState(false)
  const own=group===division
  const human=group==='human'
  const divisionName=divisionText[human?0:1]
  const agentText=human ? null : agentLabels[language] || agentLabels.en
  const [local]=useState(()=>own ? readHistory(size) : null)
  const countries=useMemo(()=>countryNames(language),[language])
  async function request(action,entry) {
    setBusy(true)
    setError(false)
    setUnavailable(false)
    try {
      const next=await worldRequest(action,entry,size,group)
      setTable(next)
      setEditing(false)
    } catch (error) {if(error.boardUnavailable) setUnavailable(true);else setError(true)}
    finally {setBusy(false)}
  }
  useEffect(()=>{request('list')},[])
  const me=own ? table?.me : null
  const minimum=minimumTime(size,group)
  const valid=eligible(score,size,group)
  const comparison=valid && table && compareRound(score,table)
  const words=finish[language] || finish.en
  const controls=roundText(language)
  const best=own ? rankingBest(local,score,me?.best,size,group) : null
  const boardName=format(1)+'–'+format(size)
  const boardNote=size===10 ? labels[3] : labels[3].includes('1–10') ?
    labels[3].replace('1–10',boardName) : <bdi dir="ltr">{boardName}</bdi>
  return <div className="community world" aria-busy={busy}>
    {!editing && <div className="world-head">
      <span>{boardNote}
        {agentText && <small className="qualifying-time">{agentText[3]}</small>}
        {human && (score==null || score>=minimum) && <small className="qualifying-time">{divisionText[2]} <bdi dir="ltr">{duration(minimum,format)}</bdi></small>}
      </span>
      <button className="tool" data-action="refresh-world" disabled={busy}
        aria-label={labels[18]} onClick={()=>request('list')}><RefreshCw size={17}/></button>
    </div>}
    {!editing && score!=null && <div className="round-comparison" aria-live="polite">
      <div><span>{words[2]}</span><Score ms={score} format={format}/></div>
      {comparison ? <div className="projected-rank">
        <span>{comparison.shared ? labels[15] : words[3]}</span>
        <bdi dir="ltr">{format(comparison.rank)}{comparison.lowerBound?'+':''}</bdi>
      </div> : !valid && score<minimum ? <div className="warning">
        <span>{divisionText[2]}</span><bdi dir="ltr">{duration(minimum,format)}</bdi>
      </div> : busy && <span>…</span>}
    </div>}
    {score==null && busy && !table && <p role="status">…</p>}
    {error && <p role="alert">{labels[14]}</p>}
    {unavailable && <p role="status">{controls.waiting}</p>}
    {table && <>
      {comparison?.gap && !editing && <p className="rank-gap">
        {words[5]} <bdi dir="ltr">−<Score ms={comparison.gap} format={format}/></bdi>
      </p>}
      {me && !editing && !comparison?.shared && <p className="rank" role="status"><Trophy size={19}/>{labels[15]} · {format(me.rank)}</p>}
      {best!=null && score!=null && best!==score && valid && !editing && <div className="faster-board">
        <span>{words[4]}</span><Score ms={best} format={format}/>
      </div>}
      {best && (editing ?
        <Entry {...{best,me,countries,labels,format,busy,request,divisionName,agentText}} allowCountry={human && size===10}/> :
        <button className="publish" data-action="open-entry" disabled={busy} onClick={()=>setEditing(true)}>
          {me?labels[18]:labels[1]}<Score ms={best} format={format}/>
        </button>)}
      {me && <button className="unshare" data-action="remove-world" disabled={busy} onClick={()=>request('remove')}>{labels[2]}</button>}
      {table.players.length===0 ? <p className="empty">{labels[12]}</p> :
        <ol className="leaders">
          {table.players.concat(me && !table.players.some(p=>p.number===me.number)?[me]:[]).map(player=>
            <li key={player.number} aria-current={me?.number===player.number?'true':undefined}>
              <bdi>{format(player.rank)}</bdi>
              <Identity {...{player,countries,agentText}}/>
              <Score ms={player.best} format={format}/>
            </li>)}
        </ol>}
    </>}
    {!own && !automated && <a className="division-link" data-action="play-division" href={human?'./':'?agent=1'}>
      {language==='he' ? (human?'חזרה למשחק הרגיל':'משחק כסוכן AI') :
        language==='en' ? (human?'Return to human play':'Play as an AI agent') :
        <><span aria-hidden="true">▶</span> {divisionName}</>} <ArrowUpRight size={15}/>
    </a>}
    {size!==10 && table && <small className="local-label">{controls.selfReported}</small>}
    <Privacy language={language}/>
  </div>
}
