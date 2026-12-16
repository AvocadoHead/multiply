import assert from 'node:assert/strict'
import {newBoard} from '../src/game.js'

export async function checkAppearance(browser,url) {
  for(const width of [320,390,1440]){
    const mobile=width<500
    const ctx=await browser.newContext({viewport:{width,height:width===320?640:844},locale:mobile?'he-IL':'en-US',
      isMobile:mobile,hasTouch:mobile,reducedMotion:'no-preference'})
    const page=await ctx.newPage()
    try{
      await page.route('**/*',route=>new URL(route.request().url()).origin===new URL(url).origin ? route.continue() : route.abort())
      await page.addInitScript(seed=>{
        localStorage.setItem('multiply.v1.board',JSON.stringify(seed))
        localStorage.setItem('multiply.v1.sound','off')
        localStorage.setItem('multiply.v1.tilt','false')
      },newBoard(()=>.998))
      const action=name=>page.locator('[data-action='+name+']')
      const look=name=>page.locator('[data-look='+name+']')
      const moment=()=>page.locator('.equation').evaluate(el=>({a:+el.dataset.a,b:+el.dataset.b,x:el.offsetLeft,w:el.offsetWidth}))
      const palette=name=>page.locator('html[data-theme='+name+']').waitFor()
      await page.goto(url)
      await palette('light')
      const before=await moment()
      await action('theme').click()
      await look('forest').click()
      await palette('forest')
      assert.equal(await look('forest').getAttribute('aria-pressed'),'true')
      assert.equal(await action('tilt').isVisible(),true)
      await action('tilt').click()
      assert.equal(await action('tilt').getAttribute('aria-pressed'),'true')
      await action('tilt').click()
      await look('gold').click()
      await palette('gold')
      assert.deepEqual(await moment(),before)
      const fits=await page.locator('#appearance-panel').evaluate(el=>{
        const r=el.getBoundingClientRect()
        return r.left>=0 && r.right<=innerWidth && r.bottom<=innerHeight && document.documentElement.scrollWidth<=innerWidth
      })
      assert.equal(fits,true)
      if(process.env.SCREENSHOTS==='1' && width===390) await page.screenshot({path:'.review/gold-menu.png'})
      await page.keyboard.press('Escape')
      assert.equal(await action('theme').evaluate(el=>el===document.activeElement),true)
      await page.reload()
      await palette('gold')
      await action('theme').click()
      assert.equal(await look('cycle').count(),0)
      assert.equal(await look('gold').getAttribute('aria-pressed'),'true')
      await action('theme').click()
      async function answer(n) {
        if(mobile) {
          for(const digit of String(n)) await page.locator(`[data-key="${digit}"]`).tap()
          await page.locator('[data-key="enter"]').tap()
        } else {
          await page.keyboard.type(String(n))
          await page.keyboard.press('Enter')
        }
      }
      const expected=before.a*before.b
      await answer(expected===1?2:1)
      await page.locator('input[aria-invalid=true]').waitFor()
      await palette('gold')
      await answer(expected)
      await palette('gold')
      await page.locator('.progress[data-count="1"]').waitFor()
      assert.equal(await page.locator('td[data-filled=true] .product').count(),before.a===before.b?1:2)
      const next=await moment()
      await answer(next.a*next.b)
      await palette('gold')
      await page.locator('.progress[data-count="2"]').waitFor()
      console.log('Passed appearance, keyboard dismissal, correct and wrong answer flow at '+width+'px')
    }finally{await ctx.close()}
  }
}
