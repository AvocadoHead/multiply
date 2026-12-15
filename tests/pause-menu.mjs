import assert from 'node:assert/strict'
import {newBoard} from '../src/game.js'

// Measure the camera mount, not its animated transform. Both toolbar targets
// and the area reserved for the paper should survive the menu transition.
function layout() {
  const box=selector=>{
    const {x,y,width,height}=document.querySelector(selector).getBoundingClientRect()
    return {x,y,width,height}
  }
  const camera=document.querySelector('.board-camera')
  return {
    window:box('.board-window'),paper:box('.paper-stack'),
    mount:[camera.offsetLeft,camera.offsetTop,camera.offsetWidth,camera.offsetHeight],
    pause:box('[data-action=study]'),history:box('[data-action=history]')
  }
}

function checkRange(game,low,high) {
  assert.deepEqual(game.range,[low,high])
  assert.equal(game.deck.length,40)
  const cells=new Set()
  for(const [a,b] of game.deck) {
    cells.add(a+','+b)
    cells.add(b+','+a)
  }
  assert.equal(cells.size,75)
  const inside=n=>n>=low && n<=high
  for(let a=1;a<=10;a++) for(let b=1;b<=10;b++)
    assert.equal(cells.has(a+','+b),inside(a)||inside(b),`Unexpected coverage for ${a} × ${b}`)
}

export async function checkPauseMenu(browser,url) {
  for(const [width,height] of [[390,844],[1440,900]]) {
    const mobile=width===390
    const page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,
      locale:mobile?'he-IL':'en-US',timezoneId:mobile?'Asia/Jerusalem':'America/New_York',
      reducedMotion:'no-preference',serviceWorkers:'block'})
    const errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    page.setDefaultTimeout(8000)
    const saved=key=>page.evaluate(k=>JSON.parse(localStorage.getItem('multiply.v1.'+k)),key)
    const action=name=>page.locator(`[data-action="${name}"]`)
    const press=el=>mobile ? el.tap() : el.click()
    const stage=page.locator('.paper-stack')
    const filled=()=>stage.locator('td[data-filled=true]').count()
    const range=page.locator('select[data-action=range]')
    const pause=async()=>{
      await press(action('study'))
      await page.locator('main.study-mode .paper-stack.study').waitFor()
      await range.waitFor()
    }
    const resume=async()=>{
      await press(action('study'))
      await page.locator('main:not(.study-mode) .equation').waitFor()
    }
    const answer=async ([a,b])=>{
      await page.locator(`.equation[data-a="${a}"][data-b="${b}"]`).waitFor()
      if(mobile) {
        for(const digit of String(a*b)) await page.locator(`[data-key="${digit}"]`).tap()
        await page.locator('[data-key=enter]').tap()
      } else {
        const input=page.locator('.equation input')
        await input.fill(String(a*b))
        await input.press('Enter')
      }
      // Allow an immediate pause with the previous solution still glowing.
      // Advancing the test clock here would hide a feedback lock.
    }
    try {
      const board=newBoard(()=>.99999)
      await page.clock.install()
      await page.addInitScript(game=>{
        if(localStorage.getItem('multiply.v1.board')) return
        localStorage.setItem('multiply.v1.board',JSON.stringify(game))
        localStorage.setItem('multiply.v1.sound','off')
        localStorage.setItem('multiply.v1.follow','true')
      },board)
      assert.ok((await page.goto(url)).ok())
      await page.locator('.equation').waitFor()
      await page.evaluate(()=>document.fonts.ready)
      await page.clock.fastForward(3500)
      const fixed=await page.evaluate(layout)
      const steady=async phase=>assert.deepEqual(await page.evaluate(layout),fixed,`${phase} shifted at ${width}px`)
      assert.equal(await filled(),0)
      assert.equal(await action('level').count(),0)
      await pause()
      await steady('Pause')
      const stopped=await saved('board')
      assert.ok(stopped.elapsed>=3000)
      assert.equal(await range.inputValue(),'1-10')
      assert.equal(await range.locator('option[value="1-100"]').count(),0)
      assert.equal(await action('level').count(),0)
      assert.equal(await action('reveal').getAttribute('aria-pressed'),'false')
      assert.notEqual(await stage.getAttribute('data-reveal'),'true')
      assert.equal(await filled(),0)

      await press(action('reveal'))
      await page.locator('.paper-stack[data-reveal=true]').waitFor()
      assert.equal(await action('reveal').getAttribute('aria-pressed'),'true')
      const {x,y,width:size}=fixed.paper
      if(mobile) await page.touchscreen.tap(x+size/2,y+size/2)
      else await page.mouse.move(x+size/2,y+size/2)
      assert.equal(await filled(),0,'Local exploration must not solve any cells')
      await steady('Reveal')
      await page.clock.fastForward(30000)
      assert.deepEqual(await saved('board'),stopped)
      await resume()
      await steady('Resume')
      assert.notEqual(await stage.getAttribute('data-reveal'),'true')
      assert.equal(await filled(),0)
      await page.clock.fastForward(2000)
      await answer(board.deck[0])
      const classic=await saved('board')
      assert.equal(classic.times.length,1)
      const delta=classic.times[0]-stopped.elapsed
      assert.ok(delta>=1900 && delta<10000,`Expected only active time after resume, got ${delta} ms`)

      await pause()
      assert.equal(await action('reveal').getAttribute('aria-pressed'),'false')
      assert.equal(await filled(),1)
      await range.selectOption('1-5')
      const lower=await saved('board.1-5')
      checkRange(lower,1,5)
      await resume()
      await answer(lower.deck[0])
      await pause()
      const progress=await saved('board.1-5')
      assert.equal(progress.times.length,1)
      await range.selectOption('6-10')
      const upper=await saved('board.6-10')
      checkRange(upper,6,10)
      assert.equal(upper.times.length,0)
      await range.selectOption('1-5')
      assert.deepEqual(await saved('board.1-5'),progress)
      await range.selectOption('1-10')
      await resume()

      // Finish the other range from its actual persisted deck in this browser.
      upper.times=Array(upper.deck.length-1).fill(1200)
      await page.evaluate(game=>localStorage.setItem('multiply.v1.board.6-10',JSON.stringify(game)),upper)
      await page.reload()
      await page.locator('.equation').waitFor()
      await pause()
      await range.selectOption('6-10')
      await resume()
      const beforeFinish=await stage.boundingBox()
      await answer(upper.deck.at(-1))
      await page.locator('.summary').waitFor()
      assert.deepEqual(await stage.boundingBox(),beforeFinish,'Paper jumped when the round ended')
      assert.equal((await saved('board.6-10')).times.length,40)
      await page.clock.fastForward(12000)
      assert.equal(await action('level').count(),0)
      assert.notEqual(await saved('unlocked'),true)
      assert.equal(await saved('board100'),null)
      assert.equal(await saved('history'),null,'Range scores must stay out of the classic record')
      await pause()
      assert.equal(await range.locator('option[value="1-100"]').count(),0)
      assert.equal(await action('level').count(),0)
      await range.selectOption('1-10')
      await resume()
      assert.deepEqual((await saved('board')).times,classic.times)
      assert.deepEqual((await saved('board')).deck,classic.deck)
      assert.equal(await filled(),1)
      assert.deepEqual(errors,[])
      console.log(`Passed stable pause, local lens, reveal, timer and practice ranges at ${width}×${height}`)
    } finally {await page.close()}
  }
}
