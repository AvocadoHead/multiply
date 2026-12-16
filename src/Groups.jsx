import React, {useState,useEffect} from 'react'
import {Check, Copy, LogOut, RefreshCw, Trash2, Trophy, Users} from 'lucide-react'
import {groupRequest,isCounting,setCounting} from './online.js'
import {analyticsAllowed,setAnalytics} from './analytics.js'
import analyticsCopy from './locales/analytics.js'
import {completeLogin,getAccessToken,isSignedIn,login,loginPending,signOut} from './account.js'
import groups from './locales/groups.js'
import {duration} from './game.js'
import Privacy from './Privacy.jsx'

const googleEnabled=import.meta.env.VITE_GOOGLE_LOGIN==='true'
const inviteKey='multiply.v1.invitation'
const valid=value=>typeof value==='string' && /^[0-9a-f]{64}$/.test(value)
function randomKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)),byte=>byte.toString(16).padStart(2,'0')).join('')
}

export function invitation() {
  const invite=location.hash.slice(7)
  return location.hash.startsWith('#group=') && valid(invite) ? invite : null
}

export function openingGroup() {
  return !!invitation() || (googleEnabled && loginPending())
}

// Local guest credentials are unique per room. A login in another profile
// can rejoin through the original link without exposing a Google identity.
const cache={}
function rooms(signed) {
  const key=signed?'multiply.v1.accountGroups':'multiply.v1.guestGroups'
  let saved=[]
  try {
    const storage=signed?sessionStorage:localStorage
    saved=cache[key] || JSON.parse(storage.getItem(key) || '[]')
  } catch {saved=cache[key] || []}
  return Array.isArray(saved) ? saved.filter(r=>r && valid(r.invite) && valid(r.device) &&
    (!r.expires || Date.parse(r.expires)>Date.now())) : []
}
function remember(signed,room,remove=false) {
  const key=signed?'multiply.v1.accountGroups':'multiply.v1.guestGroups'
  const rest=rooms(signed).filter(r=>r.invite!==room.invite)
  const list=remove ? rest : [room,...rest]
  try {
    const storage=signed?sessionStorage:localStorage
    storage.setItem(key,JSON.stringify(list))
    delete cache[key]
  } catch {cache[key]=list}
  return list
}

export function OnlineOptions({language,openGroups}) {
  const labels=groups[language] || groups.en
  const [enabled,setEnabled]=useState(isCounting)
  const [analytics,setChoice]=useState(analyticsAllowed)
  useEffect(()=>{
    const refresh=()=>setChoice(analyticsAllowed())
    window.addEventListener('storage',refresh)
    return ()=>window.removeEventListener('storage',refresh)
  },[])
  return <div className="online-options">
    <button className="primary" data-action="groups" onClick={openGroups}><Users size={18}/>{labels[0]}</button>
    <label>
      <input type="checkbox" data-action="usage" checked={enabled}
        onChange={event=>setEnabled(setCounting(event.target.checked))}/>
      <span>{labels[10]}<small>{labels[11]}</small></span>
    </label>
    <label>
      <input type="checkbox" data-action="analytics" checked={analytics}
        onChange={event=>setChoice(setAnalytics(event.target.checked))}/>
      <span><bdi dir="ltr">Google Analytics</bdi><small>{analyticsCopy[language] || analyticsCopy.en}</small></span>
    </label>
    <Privacy language={language}/>
  </div>
}

export default function Groups({language,format,t,score}) {
  const label=groups[language] || groups.en
  const [signed,setSigned]=useState(()=>googleEnabled && isSignedIn())
  const [saved,setSaved]=useState(()=>rooms(signed))
  const [incoming,setIncoming]=useState(invitation)
  const [room,setRoom]=useState(()=>incoming ? saved.find(r=>r.invite===incoming) : saved[0])
  const [table,setTable]=useState(null)
  const [busy,setBusy]=useState(false)
  const [confirm,setConfirm]=useState(false)
  const [error,setError]=useState(false)
  const [copied,setCopied]=useState(false)
  const [manual,setManual]=useState('')
  const shared=score && room?.shared===score

  function forget(current) {
    setSaved(remember(signed,current,true))
    setIncoming(null)
    setRoom(null)
    setTable(null)
    setManual('')
    setCopied(false)
  }

  async function request(action,current=room) {
    if(busy) return
    setBusy(true)
    setError(false)
    setConfirm(false)
    try {
      const invite=current?.invite || incoming || randomKey()
      // Returning from canceled sign-in should reuse this guest's membership.
      const member=action==='join' ? saved.find(r=>r.invite===invite) : current
      const device=member?.device || randomKey()
      let token
      if(googleEnabled) {
        if(signed) token=await getAccessToken()
      }
      const result=await groupRequest(action,invite,device,action==='score'?score:undefined,token)
      if(action==='leave' || action==='delete') {
        forget(current)
        return
      }
      const next={device,invite,expires:result.expires,shared:action==='score'?score:member?.shared}
      setSaved(remember(signed,next))
      setRoom(next)
      setTable(result)
      if(incoming) {
        history.replaceState(null,'',location.pathname)
        setIncoming(null)
      }
    } catch (reason) {
      if(current && reason.unavailable && (action==='list' || action==='score')) forget(current)
      setError(true)
    } finally {setBusy(false)}
  }

  useEffect(()=>{
    if(googleEnabled && loginPending()) {
      setBusy(true)
      // Restore only the invitation, on success or cancellation. An account
      // must explicitly join, even if a guest already belongs to this group.
      const link=sessionStorage.getItem(inviteKey)
      sessionStorage.removeItem(inviteKey)
      setIncoming(valid(link)?link:null)
      setRoom(null)
      completeLogin().then(()=>{
        setSigned(true)
        setSaved(rooms(true))
      }).catch(()=>setError(true)).finally(()=>setBusy(false))
    } else if(room) request('list')
  },[])

  async function account() {
    setBusy(true)
    try {
      if(!signed) {
        const invite=incoming || room?.invite
        if(invite) sessionStorage.setItem(inviteKey,invite)
        else sessionStorage.removeItem(inviteKey)
        await login()
      } else {
        await signOut()
        sessionStorage.removeItem('multiply.v1.accountGroups')
        delete cache['multiply.v1.accountGroups']
        setSigned(false)
        setRoom(null)
        setSaved(rooms(false))
        setTable(null)
        setManual('')
        setCopied(false)
        setConfirm(false)
      }
    } catch {setError(true)} finally {setBusy(false)}
  }
  async function copy() {
    const url=location.origin+location.pathname+'#group='+room.invite
    try {await navigator.clipboard.writeText(url);setCopied(true)}
    catch {setManual(url)}
  }
  function switchRoom(event) {
    const selected=saved[Number(event.target.value)]
    setRoom(selected)
    setTable(null)
    setCopied(false)
    setManual('')
    setConfirm(false)
    setError(false)
    if(selected) request('list',selected)
  }
  return <div className="groups" aria-busy={busy}>
    <p>{label[7]}</p>
    {!incoming && saved.length>0 && <select value={room?saved.findIndex(r=>r.invite===room.invite):-1}
      aria-label={label[0]} disabled={busy} onChange={switchRoom}>
      {saved.map((r,i)=><option key={r.invite} value={i}>{label[0]} · {r.invite.slice(0,5).toUpperCase()}</option>)}
      <option value="-1">+ {label[1]}</option>
    </select>}
    {table && <>
      <div className="group-row">
        <button disabled={busy} data-action="copy-invite" onClick={copy}>
          {copied?<Check size={17}/>:<Copy size={17}/>}{copied?label[17]:label[3]}
        </button>
        <button disabled={busy} className="tool" data-action="refresh-group" aria-label={label[5]}
          title={label[5]} onClick={()=>request('list')}><RefreshCw/></button>
      </div>
      {manual && <input readOnly dir="ltr" aria-label={label[3]} onFocus={e=>e.target.select()} value={manual}/>}
      <ol>{table.players.map(({number,best},index)=>
        <li key={number} aria-current={number===table.me}>
          <span><bdi dir="ltr">#{format(number)}</bdi> {number===table.me && label[8]}</span>
          {index===0 && best!=null && <Trophy size={15}/>}
          <bdi dir="ltr">{best==null?'—':duration(best,format)}</bdi>
        </li>)}</ol>
      {table.players.every(p=>p.best==null) && <small>{label[15]}</small>}
      {score>0 && score<1e9 && <button data-action="share-score" className="primary" disabled={!!shared || busy}
        onClick={()=>request('score')}>{shared && <Check size={17}/>}{label[6]} <bdi dir="ltr">{duration(score,format)}</bdi></button>}
      {confirm ? <div className="actions">
        <button onClick={()=>setConfirm(false)}>{t.cancel}</button>
        <button className="primary" data-action="confirm-leave" disabled={busy}
          onClick={()=>request(table.owner?'delete':'leave')}>{table.owner?label[14]:label[4]}</button>
      </div> : <button className="group-exit" data-action={table.owner?'delete-group':'leave-group'} disabled={busy}
        onClick={()=>setConfirm(true)}>{table.owner?<Trash2 size={14}/>:<LogOut size={14}/>}{table.owner?label[14]:label[4]}</button>}
    </>}
    {!table && !room && <button className="primary" data-action={incoming?'join-group':'create-group'}
      disabled={busy} onClick={()=>request(incoming?'join':'create')}><Users size={18}/>{label[incoming?2:1]}</button>}
    {error && <p role="alert">{label[9]}{room && <button className="tool" aria-label={label[5]} onClick={()=>request('list')}><RefreshCw/></button>}</p>}
    <small>{label[16]}{table?.expires && <> · {new Date(table.expires).toLocaleDateString(language==='math'?'en':language)}</>}</small>
    {googleEnabled && <div className="account-choice">
      {!signed && <small lang={language==='he'?'he':'en'} dir="auto">
        {language==='he'
          ? 'אפשר לשחק גם כאורחים. כדי לחזור לקבוצה במכשיר אחר עם קישור ההזמנה, אפשר להיכנס באמצעות האימייל והפרופיל הבסיסי ב־Google.'
          : 'You can play as a guest. To return on another device with your invitation, sign in with your Google email and basic profile.'}
      </small>}
      <button disabled={busy} data-action="google" onClick={account}>{label[signed?13:12]}</button>
    </div>}
    <Privacy language={language}/>
  </div>
}
