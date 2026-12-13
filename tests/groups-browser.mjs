import assert from 'node:assert/strict'
import {newBoard} from '../src/game.js'

const rpc='https://eliqmxuidcrqweevidbq.supabase.co/rest/v1/rpc/'
const button=(page,name)=>page.locator(`[data-action="${name}"]`)
const token=/^[a-f0-9]{64}$/

export async function checkGroups(browser,url) {
  await checkPrivacy(browser,url)
  const owner=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,
    locale:'he-IL',timezoneId:'Asia/Jerusalem',serviceWorkers:'block'})
  const guest=await browser.newPage({viewport:{width:1440,height:900},locale:'en-US',serviceWorkers:'block'})
  const errors=[],calls=[],usage=[],players=[]
  const origin=new URL(url).origin
  const headers={'access-control-allow-origin':origin,'access-control-allow-methods':'POST, OPTIONS',
    'access-control-allow-headers':'apikey, authorization, content-type, x-client-info'}
  try {
    for(const page of [owner,guest]) {
      page.setDefaultTimeout(5500)
      page.on('pageerror',error=>errors.push(error.message))
      await page.route('**/*',route=>{
        const req=route.request(),endpoint=req.url()
        if(new URL(endpoint).origin===origin) return route.continue()
        if(![rpc+'play_group',rpc+'count_practice'].includes(endpoint)) {
          errors.push('Unexpected external request '+endpoint)
          return route.abort()
        }
        if(req.method()==='OPTIONS') return route.fulfill({status:204,headers})
        if(req.method()!=='POST') {
          errors.push('Unexpected RPC method '+req.method())
          return route.abort()
        }
        const body=req.postDataJSON()
        if(endpoint===rpc+'count_practice') {
          usage.push(body)
          return route.fulfill({headers,json:{}})
        }
        calls.push(body)
        const me=page===owner?1:2
        if(['create','join'].includes(body.action)) players.push({number:me,best:null,count:0})
        if(body.action==='score') Object.assign(players[me-1],{best:body.score,count:1})
        if(body.action==='leave') players.pop()
        const json=['leave','delete'].includes(body.action)?{}:{me,owner:me===1,players}
        return route.fulfill({headers,json})
      })
    }
    async function send(page,name,endpoint='play_group') {
      await Promise.all([page.waitForResponse(r=>r.url()===rpc+endpoint && r.request().method()==='POST'),
        button(page,name).click()])
    }
    const board=newBoard(()=>.999)
    board.times=Array(55).fill(1000)
    await owner.addInitScript(game=>{
      localStorage.setItem('multiply.v1.board',JSON.stringify(game))
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}})
    },board)
    await owner.goto(url)
    await owner.locator('.summary').waitFor()
    await button(owner,'study').click()
    await button(owner,'study').click()
    await button(owner,'history').click()
    const optIn=owner.locator('.history input[data-action=usage]')
    assert.equal(await optIn.isChecked(),false)
    assert.deepEqual(usage,[])
    await optIn.check()
    await owner.keyboard.press('Escape')
    await send(owner,'study','count_practice')
    await button(owner,'study').click()
    await button(owner,'history').click()
    await optIn.uncheck()
    await button(owner,'groups').click()
    await owner.locator('dialog[open] .groups').waitFor()
    assert.deepEqual(calls,[])
    await send(owner,'create-group')
    await button(owner,'copy-invite').click()
    await owner.waitForFunction(()=>typeof window.copied==='string')
    const link=await owner.evaluate(()=>window.copied)
    const {invite,device}=calls[0]
    assert.match(invite,token)
    assert.match(device,token)
    assert.notEqual(invite,device)
    assert.equal(link,origin+new URL(owner.url()).pathname+'#group='+invite)
    await guest.goto(link)
    await button(guest,'join-group').waitFor()
    assert.deepEqual(calls,[{action:'create',invite,device}],'Joining and sharing require explicit actions')
    await send(guest,'join-group')
    const other=calls[1].device
    assert.match(other,token)
    assert.ok(other!==device && other!==invite)
    await send(owner,'share-score')
    await send(guest,'refresh-group')
    await button(guest,'leave-group').click()
    assert.equal(calls.length,4,'Leaving requires confirmation')
    await send(guest,'confirm-leave')
    await button(owner,'delete-group').click()
    assert.equal(calls.length,5,'Deleting requires confirmation')
    await send(owner,'confirm-leave')
    assert.deepEqual(calls.slice(1),[
      {action:'join',invite,device:other},{action:'score',invite,device,score:55000},
      {action:'list',invite,device:other},{action:'leave',invite,device:other},{action:'delete',invite,device}
    ])
    assert.deepEqual(usage,[{event:'study'}])
    assert.deepEqual(errors,[])
    console.log('Passed isolated guest groups, private score sharing and anonymous study opt-in')
  } finally {
    await Promise.all([owner.close(),guest.close()])
  }
}

async function checkPrivacy(browser,url) {
  const page=await browser.newPage({viewport:{width:320,height:640},locale:'en-US',serviceWorkers:'block'})
  try {
    const events=[],errors=[]
    page.setDefaultTimeout(5500)
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/*',route=>{
      const req=route.request()
      if(new URL(req.url()).origin===new URL(url).origin) return route.continue()
      if(req.url()===rpc+'count_practice' && req.method()==='POST') {
        const headers=req.headers()
        events.push([req.postDataJSON(),headers.referer,headers.authorization,headers.cookie])
      } else if(req.url()!==rpc+'play_group') errors.push(req.url())
      return route.abort('internetdisconnected')
    })
    const board=newBoard(()=>.999)
    await page.addInitScript(game=>{
      if(!localStorage.getItem('multiply.v1.board')) localStorage.setItem('multiply.v1.board',JSON.stringify(game))
    },board)
    await page.goto(url)
    await button(page,'history').click()
    await button(page,'usage').check()
    await page.keyboard.press('Escape')
    await page.reload()
    await page.locator('.equation').waitFor()
    await page.keyboard.type('4')
    await page.keyboard.press('Enter')
    await page.locator('.entry.wrong').waitFor()
    assert.deepEqual(events,[])
    await page.keyboard.type('1')
    await page.keyboard.press('Enter')
    await page.locator('.equation[data-a="2"]').waitFor()
    board.times=Array(54).fill(1000)
    await page.evaluate(value=>localStorage.setItem('multiply.v1.board',JSON.stringify(value)),board)
    await page.reload()
    await page.locator('.equation[data-a="10"]').waitFor()
    await page.keyboard.type('100')
    await page.keyboard.press('Enter')
    await page.locator('.summary').waitFor()
    await page.reload()
    await page.locator('.summary').waitFor()
    await button(page,'history').click()
    await button(page,'usage').uncheck()
    await button(page,'groups').click()
    await button(page,'create-group').click()
    await page.locator('.groups [role=alert]').waitFor()
    await page.keyboard.press('Escape')
    await button(page,'study').click()
    await page.locator('.study').waitFor()
    assert.deepEqual(events,['start','finish'].map(event=>[{event},undefined,undefined,undefined]))
    assert.deepEqual(errors,[])
    console.log('Passed opt-in persistence, minimal counter payloads, opt-out and offline play')
  } finally {await page.close()}
}
