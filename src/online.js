import {division,profile,minimumTime,eligible} from './division.js'
import {measurePractice} from './analytics.js'

// Public client configuration. Neither value grants access to database rows.
export const service = 'https://eliqmxuidcrqweevidbq.supabase.co'
export const publishable = 'sb_publishable_OXt3lZitgt7p0v9m5mP6qg_LJgL3_gI'

async function call(name,body,token) {
  const headers={apikey:publishable,'Content-Type':'application/json'}
  if(token) headers.Authorization='Bearer '+token
  const response=await fetch(service+'/rest/v1/rpc/'+name,{
    method:'POST',headers,body:JSON.stringify(body),referrerPolicy:'no-referrer',
    credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(12000)
  })
  if(!response.ok) {
    const error=new Error('Request failed: '+response.status)
    if((name==='world_board_v2' || name==='world_board_agents') && response.status===404) error.boardUnavailable=true
    if(response.status===400) {
      const reason=await response.json().catch(()=>null)
      error.unavailable=reason?.code==='P0001' && reason.message==='unavailable'
    }
    throw error
  }
  if(name==='play_group' || name.startsWith('world_board')) return response.json()
}

// This capability is created only on explicit publication. Never reuse the
// group, analytics or Google identity, and keep access for later removal.
const worldKey=profile+'world'
export function worldRequest(action,entry={},size=10,group=division) {
  minimumTime(size,group)
  if(action!=='list' && group!==division) throw new RangeError('Read-only ranking')
  const {score,nickname}=entry
  if(action==='share' && !eligible(score,size,group)) throw new RangeError('Ineligible time')
  let device
  if(group===division) {
    try {device=localStorage.getItem(worldKey)} catch { /* browsing still works */ }
  }
  const agent=group==='agent'
  if(!(agent ? /^agent:[a-f0-9]{64}$/ : /^[a-f0-9]{64}$/).test(device)) {
    device=undefined
    if(action==='share') {
      device=(agent?'agent:':'')+Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('')
      localStorage.setItem(worldKey,device)
      if(localStorage.getItem(worldKey)!==device) throw new Error('Storage unavailable')
    }
  }
  if(agent) return call('world_board_agents',{action,board:size,device,score,nickname,
    model:entry.model,method:entry.method})
  if(size===10) return call('world_board',{action,device,score,nickname,country:entry.country})
  return call('world_board_v2',{action,board:size,device,score,nickname})
}

export const sendFeedback=(category,message)=>call('send_feedback',{category,message})

export function groupRequest(action,invite,device,score,token) {
  return call('play_group',{action,invite,device,score},token)
}

const consent='multiply.v1.usage'
export function isCounting() {
  try {return localStorage.getItem(consent)==='true'} catch {return false}
}
export function setCounting(value) {
  try {localStorage.setItem(consent,String(value))} catch { /* stays off */ }
  return isCounting()
}
export function countPractice(event) {
  measurePractice(event)
  if(division==='agent' || !isCounting()) return
  // No group, account or session identifier. Failures never affect practice.
  call('count_practice',{event}).catch(()=>{})
}
