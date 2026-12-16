import assert from 'node:assert/strict'
import {newBoard} from '../src/game.js'

// The normal game tests simulate a non-automated player on the game origin.
// Exercise real Playwright sessions separately below, with all RPCs mocked.
export function humanBrowser(browser,url) {
  async function human(target) {
    await target.addInitScript(origin=>{
      if(location.origin===origin) Object.defineProperty(navigator,'webdriver',{value:false})
    },new URL(url).origin)
    return target
  }
  return {
    newPage:async options=>human(await browser.newPage(options)),
    newContext:async options=>human(await browser.newContext(options)),
    close:()=>browser.close()
  }
}

export async function checkDivisions(browser,url) {
  for(const [width,locale,automated] of [[320,'he-IL',false],[1440,'en-US',false],[390,'ar-EG',true],[360,'ko-KR',true]]) {
    const mobile=width<500
    const client=automated?browser:humanBrowser(browser,url)
    const page=await client.newPage({viewport:{width,height:mobile?650:900},isMobile:mobile,hasTouch:mobile,locale,
      reducedMotion:'reduce',serviceWorkers:'block'})
    const requests=[],errors=[]
    const action=key=>page.locator('[data-action="'+key+'"]')
    const toggle=group=>page.locator('button[data-division="'+group+'"]')
    const loaded=()=>page.locator('.world[aria-busy=false]').waitFor()
    const shot=async name=>{
      assert(await page.locator('dialog').evaluate(el=>[el,...el.querySelectorAll('.community,.rank-division,button')]
        .every(e=>e.scrollWidth<=e.clientWidth+1)),name+' '+width)
      if(process.env.SCREENSHOTS==='1') await page.screenshot({path:'.review/division-'+name+'-'+width+'.png'})
    }
    try {
      page.setDefaultTimeout(7500)
      page.on('pageerror',e=>errors.push(e.message))
      const humanKey='e'.repeat(64)
      let agent=null
      await page.route('**/*',route=>{
        const req=route.request()
        const endpoint=new URL(req.url())
        if(endpoint.origin===new URL(url).origin) return route.continue()
        if(!/\/rpc\/world_board(_v2|_agents)?$/.test(endpoint.pathname)) {
          errors.push('Unexpected network request')
          return route.abort()
        }
        const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey, content-type'}
        if(req.method()==='OPTIONS') return route.fulfill({status:204,headers})
        const body=req.postDataJSON()
        const agents=endpoint.pathname.endsWith('_agents')
        requests.push({agents,...body})
        if(body.action!=='list' && !agents) errors.push('Human data modified')
        if(body.action==='share') agent={number:14,rank:2,best:body.score,nickname:body.nickname,country:null,model:body.model,method:body.method}
        if(body.action==='remove') agent=null
        const first={number:1,best:agents?800:60000,rank:1,nickname:agents?'Orbit':'Cloud',country:null}
        const me=agents && body.device ? agent : null
        return route.fulfill({headers,json:{players:me?[first,me]:[first],me}})
      })
      const fast=newBoard(()=>.9999),slow=newBoard(()=>.9999)
      fast.times=Array(55).fill(180)
      slow.times=Array(55).fill(2000)
      await page.addInitScript(({fast,slow,humanKey,locale})=>{
        if(localStorage.getItem('multiply.v1.board')) return
        const k='multiply.v1.'
        for(const profile of [k,k+'agent.']) {
          localStorage.setItem(profile+'language',locale.split('-')[0])
          localStorage.setItem(profile+'theme',locale==='en-US'?'dark':'light')
        }
        localStorage.setItem(k+'board',JSON.stringify(fast))
        localStorage.setItem(k+'world',humanKey)
        localStorage.setItem(k+'agent.board',JSON.stringify(slow))
      },{fast,slow,humanKey,locale})
      await page.goto(url)
      await action('compare-world').click()
      await loaded()
      if(!automated) {
        assert.deepEqual(requests,[{agents:false,action:'list',device:humanKey}])
        assert.equal(await page.locator('.projected-rank').count(),0)
        assert.equal(await action('open-entry').count(),0)
        assert.equal(await page.locator('.warning bdi').innerText(),'00:11')
        await shot('floor')
        await toggle('agent').click()
        await loaded()
        assert.deepEqual(requests.at(-1),{agents:true,action:'list',board:10})
        assert.equal(await action('open-entry').count(),0)
        assert.equal(await page.locator('.round-comparison').count(),0)
        await shot('browse')
        await action('play-division').click()
        await page.locator('main[data-division=agent]').waitFor()
        await action('compare-world').click()
        await loaded()
      }
      assert.equal(await toggle('agent').getAttribute('aria-pressed'),'true')
      assert.deepEqual(requests.at(-1),{agents:true,action:'list',board:10})
      assert.equal(await page.locator('.projected-rank').count(),1)
      assert.equal(await page.evaluate(()=>localStorage.getItem('multiply.v1.agent.world')),null)
      await action('open-entry').click()
      await page.locator('.world-entry input').first().fill('Orbit2')
      const model=page.locator('input[name=model]')
      await model.fill('info@domain')
      assert(await action('share-world').isDisabled())
      await model.fill('Example 4.1 Mini')
      const method=mobile?'computer':'code'
      await page.locator('[data-method='+method+']').click()
      assert.equal(await page.locator('.world-entry select').count(),0)
      await shot('share')
      await action('share-world').click()
      await action('remove-world').waitFor()
      const device=requests.at(-1).device
      assert.match(device,/^agent:[0-9a-f]{64}$/)
      assert.deepEqual(requests.at(-1),{agents:true,action:'share',board:10,device,nickname:'Orbit2',score:110000,model:'Example 4.1 Mini',method})
      assert.match(await page.locator('.leaders [aria-current=true] .attribution').innerText(),/Example 4.1 Mini/)
      await shot('agent')
      await toggle('human').click()
      await loaded()
      assert.deepEqual(requests.at(-1),{agents:false,action:'list'})
      assert.equal(await page.locator('.round-comparison,.projected-rank,[data-action=open-entry],[data-action=remove-world]').count(),0)
      assert.equal(await page.locator('.player bdi').innerText(),'Cloud')
      await toggle('agent').click()
      await loaded()
      await action('remove-world').click()
      await loaded()
      assert.deepEqual(requests.at(-1),{agents:true,action:'remove',board:10,device})
      for(const board of [5,100]) {
        await page.locator('[data-world-board="'+board+'"]').click()
        await loaded()
        assert.deepEqual(requests.at(-1),{agents:true,action:'list',board,device})
        assert.equal(new URL(page.url()).hash,'#ranking=agent-'+board)
      }
      assert.equal(await page.evaluate(()=>localStorage.getItem('multiply.v1.world')),humanKey)
      assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('multiply.v1.board')).times),fast.times)
      const target=automated?'human':'agent'
      await page.goto(url+'#ranking='+target+'-5')
      await page.locator('[data-world-board="5"][aria-pressed=true]').waitFor()
      await loaded()
      assert.deepEqual(requests.at(-1),{agents:!automated,action:'list',board:5})
      await page.reload()
      await page.locator('[data-world-board="5"][aria-pressed=true]').waitFor()
      await loaded()
      assert.equal(await toggle(target).getAttribute('aria-pressed'),'true')
      assert.equal(await page.locator('main').getAttribute('data-division'),automated?'agent':'human')
      assert.equal(await action('open-entry').count(),0)
      await page.keyboard.press('Escape')
      await page.locator('dialog').waitFor({state:'hidden'})
      assert.equal(new URL(page.url()).hash,'')
      assert.deepEqual(errors,[])
      console.log('Passed isolated divisions, floor, explicit publication and removal',width,locale,automated)
    } finally {await page.close()}
  }
}
