import React, {useState} from 'react'
import {Check, Copy, Earth, Flag, Trash2, Trophy, X} from 'lucide-react'
import finish from './locales/finish.js'
import {duration, side} from './game.js'
import {Seconds} from './Clock.jsx'
import {Contact} from './Community.jsx'
import {OnlineOptions} from './Groups.jsx'
import {division} from './division.js'
import {clearHistory} from './history.js'
import progress from './locales/progress.js'

export function currentChallenge() {
  const target=Number(/^#challenge=([1-9]\d{0,8})$/.exec(location.hash)?.[1])
  return target>0 ? target : null
}

function Share({best,label}) {
  const [copied,setCopied]=useState(false)
  const [manual,setManual]=useState('')
  async function copy() {
    const url=new URL(location.href)
    url.search=division==='agent'?'?agent=1':''
    url.hash='challenge='+Math.round(best)
    try {
      await navigator.clipboard.writeText(url.href)
      setCopied(true)
    } catch {setManual(url.href)}
  }
  return <>
    <button data-action="challenge" className="primary" onClick={copy}>
      {copied?<Check size={17}/>:<Copy size={17}/>} {label}
    </button>
    {manual && <input readOnly dir="ltr" aria-label={label} onFocus={e=>e.target.select()} value={manual}/>}
  </>
}

export default function History({language,format,t,stats,setStats,target,dismissTarget,openGroups,labels,setPanel,size=side}) {
  const [confirm,setConfirm]=useState(false)
  const [device,completed,record,recent,pairs,clear,share,goal]=progress[language] || progress.en
  const {count,best,total}=stats
  const last=stats.recent.slice(0,5)
  const recentTimes=last.map(entry=>entry.ms)
  const longest=Math.max(1,...recentTimes)
  const words=finish[language] || finish.en
  const date=new Intl.DateTimeFormat(language==='math'?'en':language,{day:'numeric',month:'short'})
  const classic=size===side
  return <div className="history" data-size={size}>
    {!classic && <bdi dir="ltr">{format(size)} × {format(size)}</bdi>}
    {classic && target && <div className="challenge-target">
      <Flag size={17}/>{goal} <Seconds ms={target} language={language}/>
      <button className="tool" aria-label={t.close} onClick={dismissTarget}><X size={15}/></button>
    </div>}
    <small className="local-label">{device}</small>
    <dl>
      <div><dt>{completed}</dt><dd>{format(count)}</dd></div>
      <div><dt>{t.time}</dt><dd dir="ltr">{duration(total,format)}</dd></div>
      <div><dt><Trophy size={16}/>{record}</dt><dd>{count ? <Seconds ms={best} language={language}/> : '—'}</dd></div>
    </dl>
    <button className="primary world-link" data-action="world" onClick={()=>setPanel('world')}>
      <Earth size={18}/>{labels[0]}
    </button>
    {count>0 && <>
      {classic && Math.round(best)>0 && best<1e9 && <Share best={best} label={share}/>}
      <h3>{recent}</h3>
      {stats.recent.length>1 && <div className="recent-limit">
        {[Math.min(...recentTimes),Math.max(...recentTimes)].map((ms,i)=>
          <span key={i}>{words[i]} <bdi dir="ltr">{duration(ms,format)}</bdi></span>)}
      </div>}
      <ol>{last.map(({day,ms},i)=><li key={i}>
        <time dateTime={day}>{date.format(new Date(day+'T12:00:00'))}</time>
        <i aria-hidden="true"><b style={{width:(100*ms/longest)+'%'}}/></i>
        <bdi dir="ltr">{duration(ms,format)}</bdi>
      </li>)}</ol>
      <h3>{pairs}</h3>
      <div className="review-pairs" dir="ltr">{last[0].hardest.map(([a,b])=>
        <span key={a+'-'+b}>{format(a)} × {format(b)} = {format(a*b)}</span>)}</div>
      {confirm ? <div className="actions">
        <button onClick={()=>setConfirm(false)}>{t.cancel}</button>
        <button className="primary" data-action="confirm-clear" onClick={()=>{
          setStats(clearHistory(size))
          setConfirm(false)
        }}><Trash2 size={16}/>{clear}</button>
      </div> : <button className="clear-history" data-action="clear-history" onClick={()=>setConfirm(true)}>
        <Trash2 size={15}/>{clear}
      </button>}
    </>}
    {division==='human' && <OnlineOptions {...{language,openGroups}}/>}
    <Contact {...{language,labels,setPanel}}/>
  </div>
}
