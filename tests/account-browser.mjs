import {humanBrowser} from './division-browser.mjs'
import {chromium} from 'playwright'
import {build,preview} from 'vite'
import {existsSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {service} from '../src/online.js'
// Build separately so tests cannot turn on a provider in the published app.
process.env.VITE_GOOGLE_LOGIN='true'
await build({base:'./',build:{outDir:'.review/login-preview'}})
const server=await preview({build:{outDir:'.review/login-preview'},preview:{host:'127.0.0.1',port:0,strictPort:true}})
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const driver=await chromium.launch({executablePath:process.env.CHROME_PATH || (existsSync(chrome) ? chrome : undefined)})
const base='http://127.0.0.1:'+server.httpServer.address().port
const browser=humanBrowser(driver,base)
const invite='a'.repeat(64)
try {
 for (const [width,locale] of [[320,'he-IL'],[1440,'en-US']]){
  const p=await browser.newPage({locale,viewport:{width,height:width>500?900:640},isMobile:width<500,hasTouch:width<500,serviceWorkers:'block'})
  p.setDefaultTimeout(10000)
  const errs=[],events=[]
  p.on('pageerror',e=>errs.push(e.message))
  const headers={'access-control-allow-origin':base,'access-control-allow-methods':'POST,GET,OPTIONS','access-control-allow-headers':'apikey, authorization, content-type, x-client-info, x-supabase-api-version'}
  let challenge,guestDevice
  await p.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url())
   if(url.origin===base) return route.continue()
   if(url.origin!==service){errs.push('unexpected origin');return route.abort()}
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers})
   events.push(url.pathname)
   if(url.pathname==='/auth/v1/authorize'){
    if(url.searchParams.get('provider')!=='google'||url.href.includes(invite)||url.searchParams.get('redirect_to')!==base+'/'||url.searchParams.has('scopes'))errs.push('redirect')
    challenge=url.searchParams.get('code_challenge')
    return route.fulfill({status:200,contentType:'text/html',body:'<a href="'+base+'/?code=mock">Approve test</a><a href="'+base+'/#error=access_denied">Cancel test</a>'})
   }
   if(url.pathname==='/auth/v1/token'){
    const {code_verifier,auth_code}=req.postDataJSON()
    if(auth_code!=='mock'||createHash('sha256').update(code_verifier).digest('base64url')!==challenge)errs.push('verifier')
    return route.fulfill({headers,json:{access_token:'mock-access',refresh_token:'mock-refresh',expires_in:3600,token_type:'bearer',provider_token:'discard-this',user:{id:'test-user'}}})
   }
   if(url.pathname==='/rest/v1/rpc/play_group'){
    const body=req.postDataJSON()
    if(body.invite!==invite)errs.push('wrong invite')
    if(req.headers().authorization){
      if(req.headers().authorization!=='Bearer mock-access'||body.device===guestDevice)errs.push('bad account')
    }else{
      if(guestDevice && guestDevice!==body.device)errs.push('guest identity lost')
      guestDevice=body.device
    }
    return route.fulfill({headers,json:{me:1,owner:false,players:[{number:1,best:null,count:0}]}})
   }
   if(url.pathname==='/auth/v1/logout')return route.fulfill({status:204,headers})
   errs.push('unexpected endpoint')
   return route.abort()
  })
  const btn=name=>p.locator('[data-action="'+name+'"]')
  await p.goto(base+'/#group='+invite)
  await btn('google').waitFor()
  const initial=await btn('google').innerText()
  assert.match(initial,/Google/)
  assert.equal(await p.locator('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth),true)
  await btn('google').click()
  await p.getByText('Approve test').click()
  await p.waitForFunction(()=>document.querySelector('[data-action=google]')&&!document.querySelector('[data-action=google]').textContent.includes('Google'))
  assert.equal(p.url(),base+'/')
  assert.deepEqual(events,['/auth/v1/authorize','/auth/v1/token'])
  await btn('join-group').click()
  await btn('refresh-group').waitFor()
  assert.equal(await p.evaluate(()=>JSON.stringify(sessionStorage).includes('discard-this')||JSON.stringify(localStorage).includes('mock-access')),false)
  await p.reload()
  await btn('history').click()
  await btn('groups').click()
  await btn('refresh-group').waitFor()
  await btn('google').click()
  await btn('create-group').waitFor()
  assert.equal(await btn('google').innerText(),initial)
  assert.equal(await p.evaluate(()=>Object.keys(sessionStorage).some(k=>k.includes('multiply.v1.auth.')||k.endsWith('accountGroups'))),false)
  assert.deepEqual(events,['/auth/v1/authorize','/auth/v1/token','/rest/v1/rpc/play_group','/rest/v1/rpc/play_group','/auth/v1/logout'])
  assert.deepEqual(errs,[])
  // Guest opens an existing group and cancels Google. Returning should
  // preserve the join action but should never create a second membership.
  await p.goto(base+'/#group='+invite)
  await btn('join-group').click()
  await btn('refresh-group').waitFor()
  assert.ok(guestDevice)
  await btn('google').click()
  await p.getByText('Cancel test').click()
  await p.locator('.groups [role=alert]').waitFor()
  assert.equal(p.url(),base+'/')
  assert.equal(await p.evaluate(()=>sessionStorage.getItem('multiply.v1.invitation')),null)
  assert.equal(events.at(-1),'/auth/v1/authorize')
  await btn('join-group').click()
  await btn('refresh-group').waitFor()
  await btn('google').click()
  await p.getByText('Approve test').click()
  await p.waitForFunction(()=>document.querySelector('[data-action=google]')&&!document.querySelector('[data-action=google]').textContent.includes('Google'))
  assert.equal(events.at(-1),'/auth/v1/token')
  await btn('join-group').click()
  await btn('refresh-group').waitFor()
  assert.deepEqual(errs,[])
  await p.close()
  console.log('Passed simulated Google flow, private invitation, explicit join, reload and sign-out at',width,locale)
 }
}finally{await browser.close();await server.close()}
