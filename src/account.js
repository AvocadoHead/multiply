import {service, publishable} from './online.js'

const prefix = 'multiply.v1.auth.'
const pending = prefix + 'pending'
const signed = prefix + 'signed'
const channel = prefix + 'channel'
const loadSdk = import.meta.env?.PROD && import.meta.env.VITE_GOOGLE_LOGIN !== 'true'
  ? null : () => import('@supabase/auth-js')
let client

// Keep the SDK, its PKCE verifier and the session out of ordinary offline play.
async function auth() {
  if (!loadSdk) throw new Error('Sign-in unavailable')
  const {GoTrueClient} = await loadSdk()
  if (client) return client
  // The SDK also uses storageKey as a BroadcastChannel name. Scope it to this tab.
  const id = sessionStorage.getItem(channel) || crypto.randomUUID()
  sessionStorage.setItem(channel, id)
  const storageKey = prefix + id
  client = new GoTrueClient({
    url:service + '/auth/v1', headers:{apikey:publishable}, flowType:'pkce',
    detectSessionInUrl:false, skipAutoInitialize:true, autoRefreshToken:false,
    persistSession:true, storageKey,
    storage:{
      getItem:key => sessionStorage.getItem(key),
      removeItem:key => sessionStorage.removeItem(key),
      setItem(key, value) {
        // Only the Supabase session is used. Don't retain Google tokens or profile fields.
        if (key === storageKey) {
          const {access_token,refresh_token,expires_at} = JSON.parse(value)
          value = JSON.stringify({access_token,refresh_token,expires_at})
        }
        sessionStorage.setItem(key, value)
      }
    },
    fetch:(url, options) => fetch(url, {...options, credentials:'omit', cache:'no-store',
      referrerPolicy:'no-referrer', signal:AbortSignal.timeout(12000)})
  })
  return client
}

function clearAccount() {
  client?.dispose()
  client = undefined
  for (let i = sessionStorage.length - 1; i >= 0; i--) {
    const key = sessionStorage.key(i)
    if (key?.startsWith(prefix)) sessionStorage.removeItem(key)
  }
}

function callback() {
  const flowId = sessionStorage.getItem(pending)
  if (!flowId) return
  const url = new URL(location.href)
  const hash = new URLSearchParams(url.hash.slice(1))
  const failed = ['error','error_code','error_description'].some(key => url.searchParams.has(key) || hash.has(key))
  const code = url.searchParams.get('code')
  if (failed || code) return {flowId, code, failed}
}

export function loginPending() {
  try { return Boolean(callback()) } catch { return false }
}

export function isSignedIn() {
  try { return sessionStorage.getItem(signed) === '1' } catch { return false }
}

export async function login() {
  if (!globalThis.crypto?.subtle) throw new Error('Secure sign-in unavailable')
  clearAccount()
  try {
    const sdk = await auth()
    const {data,error} = await sdk.signInWithOAuth({
      provider:'google',
      options:{redirectTo:location.origin + location.pathname, skipBrowserRedirect:true}
    })
    if (error || !data.flowId || !data.url) throw new Error('Cannot start sign-in')
    sessionStorage.setItem(pending, data.flowId)
    location.assign(data.url)
  } catch (error) {
    clearAccount()
    throw error
  }
}

export async function completeLogin() {
  const result = callback()
  if (!result) throw new Error('No pending sign-in')
  try {
    // Consume the return URL before loading the SDK or issuing any request.
    history.replaceState(history.state, '', location.origin + location.pathname)
    sessionStorage.removeItem(pending)
    if (result.failed) throw new Error('Sign-in canceled')
    const sdk = await auth()
    const {data,error} = await sdk.exchangeCodeForSession(result.code, {flowId:result.flowId})
    if (error || !data.session?.access_token) throw new Error('Sign-in failed')
    sessionStorage.setItem(signed, '1')
  } catch (error) {
    clearAccount()
    throw error
  }
}

export async function getAccessToken() {
  if (!isSignedIn()) throw new Error('Sign-in required')
  const sdk = await auth()
  const {data,error} = await sdk.getSession()
  // Keep the explicit account choice until sign-out. A missing session must
  // never turn an account request into a guest request.
  if (error || !data.session?.access_token || !isSignedIn()) throw new Error('Sign-in required')
  return data.session.access_token
}

export async function signOut() {
  try {
    if (isSignedIn()) await (await auth()).signOut({scope:'local'})
  } finally {
    clearAccount()
  }
}
