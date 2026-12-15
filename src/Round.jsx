import React, {memo, useRef, useEffect, useState} from 'react'
import {Play, RotateCcw, Trophy, Flag} from 'lucide-react'
import {boardArea, total, duration} from './game.js'
import {Seconds} from './Clock.jsx'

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
          const [a,b]=game.deck[i]
          const cs=Math.floor(game.times[i]/10)%100
          return <li key={i} aria-setsize={count} aria-posinset={count-i}>
            <bdi dir="ltr">{format(a)} × {format(b)} = <strong>{format(a*b)}</strong></bdi>
            <time dir="ltr">{duration(game.times[i],format)}<small>.{format(Math.floor(cs/10))}{format(cs%10)}</small></time>
          </li>
        })}
      </ol>
    </div>
  </section>
})

export default function Round({game,format,t,math,language,restart,stats,target,showHistory,advance,otherLabel,progress,lens,zen}) {
  const heading=useRef(null)
  const area=boardArea(game)
  useEffect(()=>{heading.current.focus({preventScroll:true})},[])
  return <section className="summary">
    <div className="outcome">
      <h2 ref={heading} tabIndex={-1}>
        <span>{math || game.range ? <bdi>{format(area)} / {format(area)}</bdi> : language==='he'?'השלמת את הלוח':t.complete}</span>
        <span>{language==='he'?'ב־':''}<Seconds ms={total(game.times)} language={language}/></span>
      </h2>
      <div className="next-steps">
        <button className="primary level-button" data-action={game.range?'classic':'level'} onClick={advance}
          aria-label={zen[1]+' '+otherLabel}><Play size={16}/><bdi dir="ltr">{otherLabel}</bdi></button>
        <button className="tool play-again" onClick={restart} title={t.again} aria-label={t.again}><RotateCcw size={17}/></button>
        {!game.range && (target || stats.best!==null) && <button className="tool record" onClick={showHistory}
          aria-label={(target?progress[7]:progress[2])+' '+duration(target||stats.best,format)} title={target?progress[7]:progress[2]}>
          {target ? <Flag size={17}/> : <Trophy size={17}/>}
        </button>}
      </div>
    </div>
    <Results {...{game,format,lens,t}}/>
  </section>
}
