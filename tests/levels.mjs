import assert from 'node:assert/strict'
import {largeSide, newBoard, pairCount, total} from '../src/game.js'

function lastQuestion(size) {
  const game = newBoard(()=>.99999,size)
  game.times = Array(game.deck.length-1).fill(1000)
  game.elapsed = 2500
  return game
}

export async function checkLevels(browser,url) {
  for(const [width,height] of [[320,640],[1440,900]]) {
    const mobile = width===320
    const page = await browser.newPage({
      viewport:{width,height},isMobile:mobile,hasTouch:mobile,serviceWorkers:'block',
      locale:mobile?'he-IL':'en-US',timezoneId:mobile?'Asia/Jerusalem':'America/New_York'
    })
    const errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    page.setDefaultTimeout(10000)
    const saved = key=>page.evaluate(k=>JSON.parse(localStorage.getItem('multiply.v1.'+k)),key)
    const press = locator=>mobile ? locator.tap() : locator.click()
    const action = name=>press(page.locator(`[data-action="${name}"]`))
    const pair = ()=>page.locator('.equation').evaluate(el=>[+el.dataset.a,+el.dataset.b])
    const answer = async n=>{
      if(mobile) {
        for(const digit of String(n)) await press(page.locator(`[data-key="${digit}"]`))
        await press(page.locator('[data-key="enter"]'))
      } else {
        await page.keyboard.type(String(n))
        await page.keyboard.press('Enter')
      }
    }
    try {
      // Seed once in the isolated browser context so subsequent reloads exercise real persistence.
      await page.addInitScript(board=>{
        if(localStorage.getItem('multiply.v1.board')) return
        localStorage.setItem('multiply.v1.board',JSON.stringify(board))
        localStorage.setItem('multiply.v1.sound','off')
      },lastQuestion(10))
      await page.goto(url)
      await page.locator('main[data-size="10"] .progress[data-count="54"]').waitFor()
      assert.equal(await page.locator('[data-action=level]').count(),0)
      await answer(100)
      await page.locator('.summary [data-action=level]').waitFor()
      const classic=await saved('history')
      assert.equal(classic.count,1)
      assert.equal((await saved('board')).times.length,pairCount)

      await action('level')
      const large = page.locator('main[data-size="100"]')
      await large.locator('.large-grid[data-filled="0"]').waitFor()
      const [a,b]=await pair()
      await answer(a*b)
      await large.locator('.entry:not(.right)').waitFor()
      const next=await pair()
      const filled=a===b?1:2
      assert.equal(await large.locator('.large-grid').getAttribute('data-filled'),String(filled))
      await page.keyboard.type('2')
      await action('study')
      await large.locator('.study .large-grid[data-filled="10000"]').waitFor()
      const pause=await saved('board100')
      assert.equal(pause.times.length,1)
      assert.deepEqual(pause.deck[1],next)
      await action('zoom-in')
      await page.locator('.zoom-tools input').press('End')
      await large.locator('.large-grid[data-detail="true"]').waitFor()
      const factors=page.locator('.studied-pair select')
      for(const index of [0,1]) await factors.nth(index).selectOption('100')
      assert.equal(await page.locator('.studied-pair strong').innerText(),'10000')
      assert.deepEqual(await saved('board100'),pause)
      await action('study')
      await large.locator('.entry').waitFor()
      assert.deepEqual(await pair(),next)
      assert.equal(await page.locator('.equation input').inputValue(),'2')
      assert.equal(await large.locator('.large-grid').getAttribute('data-filled'),String(filled))

      await action('level')
      await page.locator('main[data-size="10"] .summary').waitFor()
      assert.deepEqual(await saved('history'),classic)
      await action('level')
      await large.locator('.entry').waitFor()
      assert.equal(await page.locator('.equation input').inputValue(),'2')
      await page.reload()
      await large.locator('.progress[data-count="1"]').waitFor()
      assert.deepEqual(await pair(),next)
      const restored=await saved('board100')
      assert.deepEqual(restored.times,pause.times)
      assert.deepEqual(restored.deck,pause.deck)
      assert.equal(await saved('history.100'),null)

      // Replace only this page's large-board fixture. Keep the classic result for comparison.
      await page.evaluate(board=>localStorage.setItem('multiply.v1.board100',JSON.stringify(board)),lastQuestion(largeSide))
      await page.reload()
      await large.locator('.equation[data-a="100"][data-b="100"]').waitFor()
      await answer(10000)
      await large.locator('.summary').waitFor()
      assert.equal(await large.locator('.enso').getAttribute('data-filled'),'10000')
      assert.equal(await large.locator('.large-grid').getAttribute('data-filled'),'10000')
      const result=await saved('history.100')
      assert.equal(result.count,1)
      assert.equal(result.best,total((await saved('board100')).times))
      assert.deepEqual(await saved('history'),classic)
      await action('history')
      await page.locator('.history[data-size="100"]').waitFor()
      assert.equal(await page.locator('[data-action=challenge],.challenge-target').count(),0)
      await page.keyboard.press('Escape')
      await page.reload()
      await large.locator('.summary').waitFor()
      assert.deepEqual(await saved('history.100'),result)
      assert.deepEqual(errors,[])
      console.log('Passed 10→100, pause, factors, resume, reload, 10000 and separate records at '+width+'×'+height)
    } finally {await page.close()}
  }
}
