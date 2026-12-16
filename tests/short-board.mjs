import assert from 'node:assert/strict'

export async function checkShortBoard(browser,url) {
  for(const width of [390,1440]) {
    const mobile=width<500
    const page=await browser.newPage({viewport:{width,height:844},isMobile:mobile,hasTouch:mobile,
      locale:mobile?'he-IL':'en-US',reducedMotion:'reduce',serviceWorkers:'block'})
    try {
      page.setDefaultTimeout(3500)
      await page.goto(url)
      const click=selector=>mobile?page.locator(selector).tap():page.locator(selector).click()
      const equation=page.locator('.equation')
      const active=async questions=>{
        await page.locator('.progress').waitFor()
        assert.match(await page.locator('.progress').innerText(), new RegExp('/ *'+questions+'$'))
        await equation.waitFor()
        const [a,b]=await equation.evaluate(el=>[+el.dataset.a,+el.dataset.b])
        if(questions===15) assert.ok(a<=5 && b<=5)
        return a*b
      }
      await click('.identity h1 button')
      await click('[data-level="1-5"]')
      for(let i=0;i<15;i++) {
        await page.locator('.progress[data-count="'+i+'"]').waitFor()
        const answer=await active(15)
        await equation.locator('input').fill(String(answer))
        await equation.locator('input').press('Enter')
      }
      await click('.play-again')
      await page.locator('.race-ready').waitFor()
      assert.match(await page.locator('.race-ready bdi').innerText(), /1–5/)
      await page.reload()
      await click('[data-action=start-ready]')
      await active(15)
      await click('[data-action=restart]')
      assert.equal(await page.locator('dialog button.primary').getAttribute('data-action'),'same-ready')
      await click('dialog button.primary')
      await click('[data-action=start-ready]')
      await active(15)
      await click('[data-action=restart]')
      await click('[data-action=confirm-ready]')
      await click('[data-action=start-ready]')
      await active(55)
      // A missing/corrupt board save must not change the chosen drill.
      await page.evaluate(()=>{
        localStorage.setItem('multiply.v1.level','1-5')
        localStorage.removeItem('multiply.v1.board.1-5')
      })
      await page.reload()
      await active(15)
      console.log('Passed 1–5 selection, full round, replay, reload and explicit classic restart at '+width+'px')
    } finally {await page.close()}
  }
}
