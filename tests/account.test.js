import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {service, publishable} from '../src/online.js'

const home = 'https://avocadohead.github.io/multiply/'
const fakeSession = {
  access_token:'sample-access', refresh_token:'sample-refresh', expires_in:3600,
  token_type:'bearer', provider_token:'unused-google-token', user:{id:'sample-profile'}
}

// Run the real SDK with an in-memory tab and no external transport.
function tab(t) {
  const entries = new Map([['multiply.v1.invite','private-invite']])
  const requests = [], redirects = []
  const globals = {
    sessionStorage:{
      get length() { return entries.size },
      key:i => [...entries.keys()][i],
      setItem:(key,value) => entries.set(key,String(value)),
      getItem:key => entries.get(key) ?? null,
      removeItem:key => entries.delete(key)
    },
    location:Object.assign(new URL(home + '?theme=dark#group=private-invite'), {
      assign:url => redirects.push(new URL(url))
    }),
    history:{replaceState:(_state,_name,url) => { location.href = url }},
    fetch:async (url, options) => {
      requests.push({url:new URL(url),options,from:location.href})
      if (url.includes('/logout')) return new Response(null,{status:204})
      if (JSON.parse(options.body).auth_code === 'invalid')
        return Response.json({error:'invalid_grant',message:'Rejected'},{status:400})
      return Response.json(fakeSession)
    }
  }
  for (const [key,value] of Object.entries(globals)) {
    const prior = Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{configurable:true,value})
    t.after(() => {
      if (prior) Object.defineProperty(globalThis,key,prior)
      else delete globalThis[key]
    })
  }
  return {entries,requests,redirects}
}

test('unrelated codes or provider errors cannot start sign-in or a token request', async t => {
  const {requests,redirects} = tab(t)
  const account = await import('../src/account.js?guest')
  for (const suffix of ['?code=unknown','#error=denied','?error_description=cancel']) {
    location.href = home + suffix
    assert.equal(account.loginPending(),false)
    await assert.rejects(account.completeLogin())
    assert.equal(location.href,home + suffix)
  }
  assert.equal(account.isSignedIn(),false)
  await assert.rejects(account.getAccessToken())
  await account.signOut()
  assert.deepEqual([requests,redirects],[[],[]])
})

test('PKCE round trip excludes the invite, uses a one-time verifier, and logs out locally', async t => {
  const {entries,requests,redirects} = tab(t)
  const page = await import('../src/account.js?begin')
  await page.login()
  assert.equal(page.loginPending(),false)
  assert.equal(requests.length,0)
  const [url] = redirects
  assert.equal(url.origin + url.pathname,service + '/auth/v1/authorize')
  assert.equal(url.searchParams.get('provider'),'google')
  assert.equal(url.searchParams.get('redirect_to'),home)
  assert.equal(url.searchParams.has('scopes'),false)
  assert.equal(url.searchParams.get('code_challenge_method').toLowerCase(),'s256')
  assert.doesNotMatch(url.href,/private-invite|theme|group=/)
  location.href = home + '?code=sample'
  const returned = await import('../src/account.js?callback')
  assert.equal(returned.loginPending(),true)
  await returned.completeLogin()
  assert.equal(returned.loginPending(),false)
  assert.equal(returned.isSignedIn(),true)
  assert.equal(requests.length,1)
  const [request] = requests
  assert.equal(request.from,home)
  assert.equal(request.url.href,service + '/auth/v1/token?grant_type=pkce')
  assert.equal(request.options.credentials,'omit')
  assert.equal(request.options.referrerPolicy,'no-referrer')
  assert.equal(new Headers(request.options.headers).get('apikey'),publishable)
  const {auth_code,code_verifier} = JSON.parse(request.options.body)
  assert.equal(auth_code,'sample')
  assert.equal(createHash('sha256').update(code_verifier).digest('base64url'),url.searchParams.get('code_challenge'))
  assert.doesNotMatch([...entries.values()].join(' '),/sample-profile|unused-google-token/)
  assert.ok(![...entries.values()].some(value => value.includes(code_verifier)))
  await assert.rejects(returned.completeLogin())
  const reload = await import('../src/account.js?reload')
  assert.equal(await reload.getAccessToken(),fakeSession.access_token)
  assert.equal(requests.length,1)
  await reload.signOut()
  assert.equal(requests[1].url.href,service + '/auth/v1/logout?scope=local')
  assert.equal(reload.isSignedIn(),false)
  assert.deepEqual([...entries],[['multiply.v1.invite','private-invite']])
  await assert.rejects(reload.getAccessToken())
})

test('provider cancellations in the query or fragment and a rejected code clean up pending state', async t => {
  const {entries,requests} = tab(t)
  const account = await import('../src/account.js?failure')
  for (const suffix of ['#error=access_denied','?error_description=canceled','?code=invalid']) {
    await account.login()
    location.href = home + suffix
    assert.equal(account.loginPending(),true)
    await assert.rejects(account.completeLogin())
    assert.equal(location.href,home)
    assert.equal(account.isSignedIn(),false)
    assert.deepEqual([...entries],[['multiply.v1.invite','private-invite']])
  }
  assert.equal(requests.length,1)
})

test('a missing account session cannot silently switch the player to a guest', async t => {
  const {entries,requests} = tab(t)
  const account = await import('../src/account.js?lost')
  await account.login()
  location.href = home + '?code=sample'
  await account.completeLogin()
  for (const [key,value] of entries) if (value.includes(fakeSession.access_token)) entries.delete(key)
  await assert.rejects(account.getAccessToken())
  assert.equal(account.isSignedIn(),true)
  assert.equal(requests.length,1)
  await account.signOut()
  assert.equal(account.isSignedIn(),false)
})

test('a lost PKCE verifier prevents the code from being sent', async t => {
  const {entries,requests} = tab(t)
  const account = await import('../src/account.js?missing-verifier')
  await account.login()
  for (const key of entries.keys()) if (key.endsWith('-code-verifier')) entries.delete(key)
  location.href = home + '?code=sample'
  await assert.rejects(account.completeLogin())
  assert.equal(location.href,home)
  assert.equal(requests.length,0)
  assert.equal(account.isSignedIn(),false)
})

test('an expired session only refreshes when the game requests an access token', async t => {
  const {entries,requests} = tab(t)
  const account = await import('../src/account.js?expiration')
  await account.login()
  location.href = home + '?code=sample'
  await account.completeLogin()
  for (const [key,value] of entries) {
    if (value.includes(fakeSession.access_token)) entries.set(key,JSON.stringify({...JSON.parse(value),expires_at:1}))
  }
  const reload = await import('../src/account.js?expired')
  assert.equal(reload.isSignedIn(),true)
  assert.equal(requests.length,1)
  assert.equal(await reload.getAccessToken(),fakeSession.access_token)
  assert.equal(requests[1].url.href,service + '/auth/v1/token?grant_type=refresh_token')
  assert.equal(JSON.parse(requests[1].options.body).refresh_token,fakeSession.refresh_token)
})
