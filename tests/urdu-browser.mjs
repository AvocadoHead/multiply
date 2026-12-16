import assert from 'node:assert/strict'
import {newBoard,keyOf} from '../src/game.js'

export async function checkUrdu(browser,url) {
  for (const width of [320,390,1440]) {
    const page=await browser.newPage({viewport:{width,height:width===320?640:850},
      isMobile:width<500,hasTouch:width<500,locale:'ur-PK',reducedMotion:'reduce'})
    try {
      const board=newBoard(()=>.999)
      const pairs=[[6,5],[1,6]]
      board.deck=[...pairs,...board.deck.filter(p=>!pairs.some(x=>keyOf(...x)===keyOf(...p)))]
      await page.addInitScript(board=>{
        localStorage.setItem('multiply.v1.language','ur')
        localStorage.setItem('multiply.v1.board',JSON.stringify(board))
        localStorage.setItem('multiply.v1.sound','off')
      },board)
      await page.goto(url)
      const equation=page.locator('.equation')
      const input=equation.locator('input')
      const hint=page.locator('#answer-hint')
      const pause=page.locator('[data-action=study]')
      await hint.waitFor()
      assert.equal(await page.locator('html').getAttribute('dir'),'rtl')
      assert.equal(await equation.evaluate(x=>getComputedStyle(x).direction),'ltr')
      assert.equal(await hint.evaluate(x=>getComputedStyle(x).direction),'rtl')
      assert.equal(await hint.innerText(),'ہندسوں یا لفظوں میں')
      assert.equal(await input.getAttribute('aria-describedby'),'answer-hint')
      assert.equal(await page.locator('h1').innerText(),'پہاڑے')
      assert.match(await pause.getAttribute('aria-label'),/روکیں/u)
      await pause.click()
      assert.match(await pause.getAttribute('aria-label'),/جاری رکھیں/u)
      await hint.waitFor({state:'hidden'})
      await pause.click()
      const field=await input.boundingBox(), caption=await hint.boundingBox()
      assert.ok(caption.y>=field.y+field.height-1,'The hint should not overlap the answer')
      assert.ok(caption.x>=0 && caption.x+caption.width<=width+1)
      assert.equal(await equation.getAttribute('data-a'),'6')
      await input.fill('30')
      await input.press('Enter')
      for (const [row,col] of [[6,5],[5,6]]) {
        const cell=page.locator(`td[data-row="${row}"][data-col="${col}"] .product`)
        await cell.waitFor()
        assert.equal(await cell.innerText(),'30')
      }
      assert.equal(await equation.getAttribute('data-a'),'1')
      await page.locator('[data-action=words]').click()
      await input.fill('چھ')
      await input.press('Enter')
      await page.waitForFunction(()=>JSON.parse(localStorage.getItem('multiply.v1.board')).times.length===2)
      assert.equal(await page.locator('.progress').getAttribute('data-count'),'2')
    } finally {await page.close()}
  }
}
