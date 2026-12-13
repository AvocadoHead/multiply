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
    if(response.status===400) {
      const reason=await response.json().catch(()=>null)
      error.unavailable=reason?.code==='P0001' && reason.message==='unavailable'
    }
    throw error
  }
  if(name==='play_group') return response.json()
}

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
  if(!isCounting()) return
  // No group, account or session identifier. Failures never affect practice.
  call('count_practice',{event}).catch(()=>{})
}
