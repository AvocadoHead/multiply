import React, {memo, useRef, useEffect, useState} from 'react'
import {Earth, Play, RotateCcw, Trophy, Flag} from 'lucide-react'
import {boardArea, boardSide, side, total, duration} from './game.js'
import {extremes} from './results.js'
import {Seconds} from './Clock.jsx'
import finish from './locales/finish.js'
import community from './locales/community.js'

function Solution({game,index,format}) {
  const [a,b]=game.deck[index]
  return <bdi dir="ltr">{format(a)} × {format(b)} = <strong>{format(a*b)}</strong></bdi>
}

function Split({ms,format}) {
  const cs=Math.floor(ms/10)%100
  return <time dir="ltr">{duration(ms,format)}<small>.{format(Math.floor(cs/10))}{format(cs%10)}</small></time>
}

const Highlights=memo(function Highlights({game,format,words}) {
  return <div className="highlights">
    {extremes(game.times).map((index,i)=>
      <div key={i} data-pace={i?'slowest':'fastest'}>
        <div><span>{words[i]}</span><Split ms={game.times[index]} format={format}/></div>
        <Solution {...{game,index,format}}/>
      </div>)}
  </div>
})

// Keep even a 5,050-row result list bounded. Rows are newest first.
const Results=memo(function Results({game,format,lens,t}) {
  const [start,setStart]=useState(0)
  const count=game.times.length
  const step=32
  const first=Math.max(0,start-4),last=Math.min(first+18,count)
  return <section className="results" aria-label={t.perPair}>
    <div className="result-head"><span>{lens[3]}</span><span>{t.time}</span></div>
    <div className="result-scroll" tabIndex={0} onScroll={e=>setStart(Math.floor(e.currentTarget.scrollTop/step))}>
      <ol style={{paddingTop:first*step,paddingBottom:(count-last)*step}}>
        {Array.from({length:last-first},(_,offset)=>{
          const i=count-1-first-offset
          return <li key={i} aria-setsize={count} aria-posinset={count-i}>
            <Solution game={game} index={i} format={format}/>
            <Split ms={game.times[i]} format={format}/>
          </li>
        })}
      </ol>
    </div>
  </section>
})

export default function Round({game,format,t,math,language,restart,stats,target,showHistory,showWorld,advance,otherLabel,progress,lens,zen}) {
  const heading=useRef(null)
  const area=boardArea(game)
  const ms=total(game.times)
  const classic=!game.range && boardSide(game)===side
  const words=finish[language] || finish.en
  const ranking=(community[language] || community.en)[0]
  const record=target || stats.best
  const label=target?progress[7]:words[4]
  useEffect(()=>{heading.current.focus({preventScroll:true})},[])
  return <section className="summary">
    <div className="outcome">
      <div className="finish-time">
        <h2 ref={heading} tabIndex={-1}>
          <span>{math || game.range ? <bdi>{format(area)} / {format(area)}</bdi> : language==='he'?'השלמת את הלוח':t.complete}</span>
          <bdi className="total-time" dir="ltr" aria-hidden="true">{duration(ms,format)}</bdi>
          <span className="spoken-time"><Seconds ms={ms} language={language}/></span>
        </h2>
        {classic && <button className="tool globe" data-action="compare-world" aria-label={ranking}
          title={ranking} aria-haspopup="dialog" onClick={showWorld}><Earth/></button>}
      </div>
      <div className="next-steps">
        {!game.range && record!=null && <button className="tool record" onClick={showHistory}
          aria-label={label+' '+duration(record,format)} title={label} aria-haspopup="dialog">
          {target ? <Flag size={16}/> : <Trophy size={16}/>}
          <bdi dir="ltr">{duration(record,format)}</bdi>
        </button>}
        <button className="tool play-again" onClick={restart} title={t.again} aria-label={t.again}><RotateCcw size={17}/></button>
        <button className="primary level-button" data-action={game.range?'classic':'level'} onClick={advance}
          aria-label={zen[1]+' '+otherLabel}><Play size={16}/><bdi dir="ltr">{otherLabel}</bdi></button>
      </div>
    </div>
    <Highlights {...{game,format,words}}/>
    <Results {...{game,format,lens,t}}/>
  </section>
}
