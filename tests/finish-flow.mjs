import assert from 'node:assert/strict'
import {newBoard,newPractice} from '../src/game.js'

export async function checkFinishFlow(browser,url) {
  for(const width of [320,390,1440]) {
    const isMobile=width<500
    const page=await browser.newPage({viewport:{width,height:width===320?640:844},isMobile,hasTouch:isMobile,
      locale:'he-IL',timezoneId:'Asia/Jerusalem',reducedMotion:'reduce'})
    const requests=[]
    try {
      page.setDefaultTimeout(7000)
      await page.route('**/rest/v1/rpc/world_board*',async route=>{
        const r=route.request()
        const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,content-type'}
        if(r.method()==='OPTIONS') return route.fulfill({status:204,headers})
        const body=r.postDataJSON()
        requests.push(body)
        if(body.board===100) return route.fulfill({status:404,headers,json:{code:'PGRST202'}})
        return route.fulfill({headers,json:{players:[{rank:1,best:body.board===5?13000:48000,number:1}],me:null}})
      })
      const board=newBoard(()=>.999)
      board.times=Array(board.deck.length-1).fill(950)
      const small=newPractice(1,5,()=>.999)
      small.times=Array(small.deck.length-1).fill(1700)
      await page.addInitScript(({board,small})=>{
        const k='multiply.v1.'
        if(localStorage.getItem(k+'board')) return
        localStorage.setItem(k+'board',JSON.stringify(board))
        localStorage.setItem(k+'board.1-5',JSON.stringify(small))
        localStorage.setItem(k+'sound','off')
      },{board,small})
      await page.goto(url)
      const action=name=>page.locator('[data-action="'+name+'"]')
      const game=(key='board')=>page.evaluate(key=>JSON.parse(localStorage.getItem('multiply.v1.'+key)),key)
      const solve=async()=>{
        const field=page.locator('.equation input')
        const solution=await field.evaluate(input=>+input.parentElement.dataset.a*+input.parentElement.dataset.b)
        await field.fill(String(solution))
        await field.press('Enter')
      }
      const close=()=>page.locator('dialog header button').last().click()
      if(!isMobile) {
        const sheet=page.locator('.paper-stack')
        await sheet.waitFor()
        const {x,y,width:span,height}=await sheet.boundingBox()
        const clock=await action('study').boundingBox()
        await page.mouse.move(x+span*.25,y+height*.45,{steps:8})
        await page.mouse.move(x+span*.7,y+height*.6,{steps:12})
        assert.deepEqual(await action('study').boundingBox(),clock)
      }
      await solve()
      await action('round-result').click()
      await page.locator('dialog[data-view=round] .result-scroll').waitFor()
      assert.equal(await page.locator('dialog .report-metrics strong').count()>=3,true)
      assert.ok(await page.locator('dialog').evaluate(el=>parseFloat(getComputedStyle(el).borderRadius)>=16))
      if(process.env.FINISH_SCREENSHOT && width===390) await page.screenshot({path:process.env.FINISH_SCREENSHOT+'/round.png'})
      await close()
      await action('round-times').click()
      await page.locator('dialog[data-view=round]').waitFor()
      await page.locator('dialog [data-action=compare-world]').click()
      await page.locator('.projected-rank').waitFor()
      assert.deepEqual(requests,[{action:'list'}])
      await page.locator('[data-world-board="5"]').click()
      await page.locator('.leaders').waitFor()
      assert.match(await page.locator('.world-head span').innerText(),/1–5/u)
      assert.equal(await page.locator('.round-comparison').count(),0)
      await page.locator('[data-world-board="100"]').click()
      await page.getByText('הדירוג המקוון ללוח הזה עדיין לא זמין.',{exact:false}).waitFor()
      assert.match(await page.locator('.world-head span').innerText(),/1–100/u)
      assert.deepEqual(requests.map(x=>[x.action,x.board??10]),[['list',10],['list',5],['list',100]])
      await close()
      await action('study').click()
      await action('range').selectOption('1-5')
      await action('resume').click()
      await solve()
      await action('round-result').waitFor()
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('multiply.v1.history.5')).count),1)
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('multiply.v1.history')).count),1)
      await action('history').click()
      await page.locator('.history[data-size="5"]').waitFor()
      await page.locator('[data-local-board="10"]').click()
      await page.locator('.history[data-size="10"]').waitFor()
      await close()
      await page.locator('.play-again').click()
      await action('start-ready').waitFor()
      assert.equal((await game('board.1-5')).elapsed,0)
      assert.equal(await page.locator('.equation').count(),0)
      await page.reload()
      await action('start-ready').waitFor()
      assert.equal((await game('board.1-5')).elapsed,0)
      if(process.env.FINISH_SCREENSHOT && width===390) await page.screenshot({path:process.env.FINISH_SCREENSHOT+'/ready.png'})
      await action('start-ready').click()
      await page.locator('.equation input').waitFor()
      await solve()
      assert.equal((await game('board.1-5')).times.length,1)
      await action('restart').click()
      await action('confirm-ready').click()
      await action('start-ready').waitFor()
      assert.equal((await game()).times.length,0)
      assert.equal((await game()).elapsed,0)
      await action('start-ready').click()
      await action('study').click()
      await action('range').selectOption('1-100')
      await action('resume').click()
      await action('return-classic').waitFor()
      assert.equal(await page.locator('.masthead nav').evaluate(el=>{
        const r=el.getBoundingClientRect()
        return r.left>=0 && r.right<=innerWidth && !document.elementFromPoint(r.left+4,r.top+12)?.closest('.identity')
      }),true)
      await action('return-classic').click()
      await page.locator('main[data-size="10"] .equation').waitFor()
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      assert.ok(requests.every(entry=>entry.action==='list'))
      console.log('Passed results dialogs, opt-in rankings routing, separate 1–5 records, zero-clock Ready, and return from 100 at '+width+'px')
    } finally {await page.close()}
  }
}


export async function checkCornerReturn(browser,url) {
  for(const width of [390,1440]) {
    const page=await browser.newPage({viewport:{width,height:844},locale:'en-US',isMobile:width<500,hasTouch:width<500,
      reducedMotion:'no-preference'})
    try {
      page.setDefaultTimeout(14500)
      const board=newBoard(()=>.99999)
      board.times=Array(board.deck.length-1).fill(1200)
      await page.addInitScript(board=>{
        const k='multiply.v1.'
        localStorage.setItem(k+'board',JSON.stringify(board))
        localStorage.setItem(k+'sound','off')
      },board)
      await page.goto(url)
      await page.locator('.equation input').fill('100')
      await page.locator('.equation input').press('Enter')
      await page.locator('.summary').waitFor()
      await page.locator('main[data-size="100"] .paper-stack:not(.unfolding)').waitFor()
      await page.locator('.play-again').click()
      const returning=page.locator('main[data-size="100"][data-returning] .paper-stack.returning .board-camera')
      await returning.waitFor()
      const frame=await returning.evaluate(async camera=>{
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
        const motion=camera.getAnimations().find(a=>a.transitionProperty==='transform')
        motion.pause()
        motion.currentTime=400
        const matrix=new DOMMatrix(getComputedStyle(camera).transform)
        motion.currentTime=motion.effect.getTiming().duration
        const end=new DOMMatrix(getComputedStyle(camera).transform)
        const box=camera.getBoundingClientRect()
        return {height:box.height/end.d,width:box.width/end.a,duration:motion.effect.getTiming().duration,
          x:matrix.m41,y:matrix.m42,scale:matrix.a,endX:end.m41,endY:end.m42,endScale:end.a}
      })
      assert.ok(frame.scale>1 && frame.scale<frame.endScale,'Intermediate scale is between the two layouts')
      assert.ok(frame.x>0 && frame.y<0,'Camera centers toward the lower-left of the source')
      const scale=101/11
      assert.equal(frame.duration,860)
      assert.ok(Math.abs(frame.endScale-scale)<.001,JSON.stringify(frame))
      assert.ok(Math.abs(frame.endX/frame.width-(scale-1)/2)<.001,JSON.stringify(frame))
      assert.ok(Math.abs(frame.endY/frame.height+(scale-1)/2)<.001,JSON.stringify(frame))
      await page.locator('main[data-size="10"] [data-action=start-ready]').waitFor()
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('multiply.v1.board')).elapsed),0)
      assert.equal(await page.locator('.equation').count(),0)
      console.log('Passed gradual victory-to-replay lower-left zoom at '+width+'px')
    } finally {await page.close()}
  }
}
