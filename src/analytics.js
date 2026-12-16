import {division,rankingLink} from './division.js'

// A separate decision from Supabase's anonymous daily totals. Only this
// deployment may load the tag, even if a fork copies the static build.
const id='G-MYNMVFF9CE'
const home='https://avocadohead.github.io/multiply/'
const preference='multiply.v1.analytics'
const disable='ga-disable-'+id
const events={start:'board_start',finish:'board_complete',study:'study_open'}
const campaigns={
  source:['reddit','facebook','instagram','linkedin','youtube','x','whatsapp','codrops','minimalgallery','designspells','optopia'],
  medium:['social','organic','referral','video','qr','test'],
  campaign:['times_tables','multiply'],
  content:['sideproject','alphaandbetausers','playmygame','tzipi','ai_class','chatgpt_israel','reel','shorts','profile','post','verification']
}

// Read once, before the login flow can remove a code or invitation. Never
// forward an incoming URL, search text, score, private path or arbitrary UTM.
export function landing(url,referrer) {
  const {origin,pathname,hash,searchParams}=new URL(url)
  if(origin+pathname!==home && origin+pathname!==home+'index.html') return null
  if(hash && !/^#challenge=[1-9]\d{0,8}$/.test(hash) && !rankingLink(hash)) return null
  for(const key of searchParams.keys()) {
    if(/^(code|state|error.*|.*token|invite|group|session|email|password)$/i.test(key)) return null
  }
  const safe=new URL(home)
  for(const [key,allowed] of Object.entries(campaigns)) {
    const value=searchParams.get('utm_'+key)?.toLowerCase()
    if(allowed.includes(value)) safe.searchParams.set('utm_'+key,value)
  }
  let source=''
  try {
    const {hostname}=new URL(referrer)
    const site=['reddit.com','redd.it','facebook.com','instagram.com','linkedin.com','lnkd.in',
      'youtube.com','youtu.be','x.com','t.co','twitter.com','google.com','tympanus.net',
      'minimal.gallery','designspells.com'].find(host=>hostname===host || hostname.endsWith('.'+host))
    if(site) source='https://'+site+'/'
  } catch { /* No referring site */ }
  return {page_location:safe.href,page_referrer:source,page_title:'Multiply · Times Tables'}
}

export function analyticsAllowed() {
  try {return division==='human' && localStorage.getItem(preference)==='true'}
  catch {return false}
}

let page, script, active=false, ready=false, pending=[]
function tag() {window.dataLayer.push(arguments)}
function send(name) {
  if(!active || !analyticsAllowed()) return
  if(!ready) pending.push(name)
  else tag('event',name,{send_to:id,...page})
}
export function measurePractice(event) {
  if(Object.hasOwn(events,event)) send(events[event])
}

function start() {
  if(active || !page || !analyticsAllowed()) return
  active=true
  window[disable]=false
  if(!script) {
    window.dataLayer=window.dataLayer || []
    tag('consent','default',{analytics_storage:'granted',ad_storage:'denied',
      ad_user_data:'denied',ad_personalization:'denied'})
    // The stream's Google tag can initialize its destination on the js
    // command itself. Set the defaults before it can read the raw URL or
    // create root cookies, then configure the stream before the download.
    const options={...page,send_page_view:false,allow_google_signals:false,
      allow_ad_personalization_signals:false,cookie_domain:'none',cookie_path:'/multiply/',
      cookie_prefix:'multiply',cookie_expires:30*86400,cookie_update:false,
      cookie_flags:'SameSite=Lax;Secure'}
    tag('set',options)
    tag('js',new Date())
    tag('config',id,options)
    script=document.createElement('script')
    script.async=true
    script.referrerPolicy='no-referrer'
    script.src='https://www.googletagmanager.com/gtag/js?id='+id
    script.onload=()=>{
      ready=true
      for(const name of pending) send(name)
      pending=[]
    }
    script.onerror=()=>{active=false;pending=[];script.remove();script=null}
    document.head.append(script)
  } else if(ready) {
    tag('consent','update',{analytics_storage:'granted'})
  }
  send('page_view')
}
function stop() {
  active=false
  pending=[]
  window[disable]=true
  if(ready) tag('consent','update',{analytics_storage:'denied'})
  try {
    for(const entry of document.cookie.split(';')) {
      const name=entry.trim().split('=')[0]
      if(/^multiply_+ga(_[A-Z0-9]+)?$/.test(name))
        document.cookie=name+'=;Max-Age=0;Path=/multiply/;Secure;SameSite=Lax'
    }
  } catch { /* Cookie storage unavailable */ }
}
export function setAnalytics(enabled) {
  try {
    if(enabled) localStorage.setItem(preference,'true')
    else localStorage.removeItem(preference)
  } catch {stop();return false}
  if(enabled) start()
  else stop()
  return analyticsAllowed()
}
export function initAnalytics() {
  if(division!=='human' || window[disable]===true) return
  page=landing(location.href,document.referrer)
  if(!page) return
  const sync=()=>{if(analyticsAllowed()) start();else if(active) stop()}
  window.addEventListener('storage',event=>{
    if(event.key===preference || event.key===null) sync()
  })
  window.addEventListener('pageshow',sync)
  sync()
}
