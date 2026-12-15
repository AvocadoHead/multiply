import assert from 'node:assert/strict'
import {duration, largeSide, newBoard, pairCount, total} from '../src/game.js'

function lastQuestion(size) {
  const game = newBoard(()=>.99999,size)
  game.times = Array(game.deck.length-1).fill(1000)
  game.times[23]=250
  game.times[31]=99999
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
    const errors=[],requests=[]
    const time=ms=>duration(ms,String)+'.'+String(ms%1000).padStart(3,'0')
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey, content-type'}
    await page.route('**/rest/v1/rpc/world_board',route=>{
      const request=route.request()
      if(request.method()==='OPTIONS') return route.fulfill({headers,status:204})
      requests.push(request.postDataJSON())
      return route.fulfill({headers,json:{me:null,players:[
        {number:3,rank:1,nickname:null,country:null,best:124222},
        {number:4,rank:2,nickname:null,country:null,best:285112}
      ]}})
    })
    page.on('pageerror',error=>errors.push(error.message))
    page.setDefaultTimeout(10000)
    const saved = key=>page.evaluate(k=>JSON.parse(localStorage.getItem('multiply.v1.'+k)),key)
    const press = locator=>mobile ? locator.tap() : locator.click()
    const action = name=>press(page.locator(`[data-action="${name}"]`))
    const pair = ()=>page.locator('.equation').evaluate(el=>[+el.dataset.a,+el.dataset.b])
    const paper = page.locator('.board-window .paper-stack')
    const large = page.locator('main[data-size="100"]')
    const summary = page.locator('.summary')
    const results = summary.locator('.results')
    const range = page.locator('select[data-action=range]')
    const advance = ()=>press(summary.locator('[data-action=level]'))
    async function checkResults(count,product) {
      await results.locator('.result-head').waitFor()
      assert.deepEqual(await results.locator('.result-head span').allTextContents(),
        mobile ? ['פתרון','זמן'] : ['Solution','Time'])
      assert.equal(await summary.locator('[data-action=compare-world]').count(),count===pairCount?1:0)
      assert.equal(await summary.locator('[data-pace=fastest] time').innerText(),'00:00.25')
      assert.equal(await summary.locator('[data-pace=slowest] time').innerText(),'01:39.99')
      assert.ok(await results.locator('.result-scroll').evaluate(el=>el.clientHeight>=32))
      const newest=results.locator('li[aria-posinset="1"]')
      await newest.waitFor()
      assert.equal(await newest.getAttribute('aria-setsize'),String(count))
      assert.equal(await newest.locator('strong').innerText(),String(product))
      assert.match(await newest.locator('time').innerText(),/^\d+:\d\d\.\d\d$/)
      assert.ok(await results.locator('li').count()<count,'Only render the visible part of the result list')
    }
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
      await page.evaluate(()=>document.fonts.ready)
      const original=await paper.boundingBox()
      await action('study')
      await range.waitFor()
      assert.equal(await range.locator('option[value="1-100"]').count(),0)
      await action('study')
      await answer(100)
      await summary.waitFor()
      assert.deepEqual(await paper.boundingBox(),original,'Paper jumped at the last answer')
      await checkResults(pairCount,100)
      const classic=await saved('history')
      const solved=await saved('board')
      assert.equal(classic.count,1)
      assert.equal(solved.times.length,pairCount)
      for(const [key,index] of [['fastest',23],['slowest',31]]) {
        const [a,b]=solved.deck[index]
        assert.equal(await summary.locator('[data-pace='+key+'] bdi').innerText(),a+' × '+b+' = '+a*b)
      }
      assert.equal(await summary.locator('.total-time').innerText(),duration(total(solved.times),String))

      // Let the completed corner recede into the larger grid without any input.
      // The player can still read the classic results before continuing.
      await large.locator('.board-window .large-grid[data-filled="100"]').waitFor()
      assert.deepEqual(await paper.boundingBox(),original,'Paper jumped during expansion')
      await page.locator('.board-window .paper-stack:not(.unfolding)').waitFor()
      assert.deepEqual(await paper.boundingBox(),original,'Paper jumped after expansion')
      await checkResults(pairCount,100)
      assert.deepEqual(requests,[],'Finishing must not contact the world board')
      await action('compare-world')
      await page.locator('.projected-rank').waitFor()
      assert.equal(await page.locator('.projected-rank bdi').innerText(),'2')
      const ms=Math.round(total(solved.times))
      assert.equal(await page.locator('.round-comparison .score').innerText(),time(ms))
      assert.equal(await page.locator('.rank-gap .score').innerText(),time(ms-124222))
      assert.deepEqual(requests,[{action:'list'}])
      assert.equal(await saved('world'),null)
      assert.ok(await page.locator('.world').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      await page.keyboard.press('Escape')
      await page.locator('dialog').waitFor({state:'detached'})
      await checkResults(pairCount,100)
      assert.deepEqual(await saved('history'),classic)
      await advance()
      await large.locator('.equation').waitFor()
      assert.deepEqual(await paper.boundingBox(),original,'Paper jumped on continuation')
      const inherited=await saved('board100')
      assert.deepEqual(inherited.times,solved.times)
      assert.deepEqual(inherited.deck.slice(0,pairCount),solved.deck)
      assert.equal(await large.locator('.large-grid').getAttribute('data-filled'),'100')
      const [a,b]=await pair()
      assert.ok(a>10 || b>10,'The solved corner must not be asked again')
      await answer(a*b)
      const next=await pair()
      assert.deepEqual(next,inherited.deck[pairCount+1],'Advance during the large-board answer bloom')
      const filled=100+(a===b?1:2)
      assert.equal(await large.locator('.large-grid').getAttribute('data-filled'),String(filled))
      await page.keyboard.type('2')
      assert.equal(await large.locator('.equation input').inputValue(),'2')
      await action('study')
      await large.locator(`.study .large-grid[data-filled="${filled}"]`).waitFor()
      assert.equal(await range.inputValue(),'1-100')
      const pause=await saved('board100')
      assert.equal(pause.times.length,pairCount+1)
      assert.deepEqual(pause.deck[pairCount+1],next)
      assert.equal(await paper.getAttribute('data-reveal'),'true')
      assert.equal(await paper.getAttribute('data-open'),'false')
      await press(paper)
      assert.equal(await paper.getAttribute('data-open'),'true')
      assert.equal(await paper.getAttribute('data-zoom'),'1')
      assert.equal(await large.locator('.large-grid').getAttribute('data-filled'),String(filled))
      await paper.focus()
      for(let i=0;i<12;i++) await page.keyboard.press('+')
      assert.equal(await paper.getAttribute('data-zoom'),'24')
      await large.locator('.large-grid[data-detail="true"]').first().waitFor()
      const factors=page.locator('.studied-pair select')
      for(const index of [0,1]) await factors.nth(index).selectOption('100')
      assert.equal(await page.locator('.studied-pair strong').innerText(),'10000')
      assert.deepEqual(await saved('board100'),pause)
      await action('study')
      await large.locator('.entry').waitFor()
      assert.deepEqual(await pair(),next)
      assert.equal(await page.locator('.equation input').inputValue(),'2')
      assert.equal(await large.locator('.large-grid').getAttribute('data-filled'),String(filled))

      await action('study')
      await range.selectOption('1-10')
      await action('study')
      await summary.waitFor()
      assert.deepEqual(await saved('history'),classic)
      await advance()
      await large.locator('.entry').waitFor()
      assert.equal(await page.locator('.equation input').inputValue(),'2')
      await page.reload()
      await large.locator(`.progress[data-count="${pairCount+1}"]`).waitFor()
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
      await checkResults(restored.deck.length,10000)
      await results.locator('.result-scroll').evaluate(el=>{el.scrollTop=el.scrollHeight})
      const oldest=results.locator(`li[aria-posinset="${restored.deck.length}"]`)
      await oldest.waitFor()
      assert.equal(await oldest.locator('strong').innerText(),'1')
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
      // A deep scroll in a 5,050-row result list must not hide the 55
      // results when both boards are complete and we switch back.
      await advance()
      await page.locator('main[data-size="10"] .summary').waitFor()
      await checkResults(pairCount,100)
      assert.equal(await results.locator('.result-scroll').evaluate(el=>el.scrollTop),0)
      await advance()
      await large.locator('.summary').waitFor()
      await checkResults(restored.deck.length,10000)
      await page.reload()
      await large.locator('.summary').waitFor()
      assert.deepEqual(await saved('history.100'),result)
      assert.deepEqual(errors,[])
      console.log('Passed automatic 10→100, results, carried times, pause, factors, reload and separate records at '+width+'×'+height)
    } finally {await page.close()}
  }
}
