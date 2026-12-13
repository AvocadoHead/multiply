import assert from 'node:assert/strict'
import {newBoard, total} from '../src/game.js'

const saved=(page,key)=>page.evaluate(name=>JSON.parse(localStorage.getItem('multiply.v1.'+name)),key)
const action=(page,name)=>page.locator(`[data-action="${name}"]`)

async function openHistory(page) {
  await page.locator('.masthead [data-action=history]').click()
  await page.locator('dialog[open] .history').waitFor()
}

export async function checkHistory(browser,url) {
  for(const [width,height] of [[390,844],[1440,900]]) {
    const mobile=width===390
    const options={viewport:{width,height},isMobile:mobile,hasTouch:mobile,serviceWorkers:'block',
      locale:mobile?'he-IL':'en-US',timezoneId:mobile?'Asia/Jerusalem':'America/New_York'}
    // browser.newPage creates an isolated context for each device.
    const page=await browser.newPage(options)
    const guest=await browser.newPage(options)
    const errors=[]
    try {
      for(const device of [page,guest]) {
        device.setDefaultTimeout(5500)
        device.on('pageerror',error=>errors.push(error.message))
      }
      const seed=newBoard(()=>.999)
      seed.times=Array(54).fill(1000)
      seed.elapsed=3000
      await page.clock.setFixedTime(new Date('2026-12-13T12:00:00Z'))
      await page.addInitScript(board=>{
        Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}})
        if(sessionStorage.getItem('seeded')) return
        sessionStorage.setItem('seeded','1')
        localStorage.setItem('multiply.v1.board',JSON.stringify(board))
        localStorage.setItem('multiply.v1.sound','off')
        localStorage.setItem('multiply.v1.answers','false')
      },seed)
      await page.goto(url)
      await page.locator('.equation[data-a="10"][data-b="10"]').waitFor()
      await page.keyboard.type('100')
      await page.keyboard.press('Enter')
      await page.locator('.summary').waitFor()
      const board=await saved(page,'board')
      const ms=total(board.times)
      assert.equal(board.times.length,55)
      assert.ok(ms>=57000)
      const history={count:1,total:ms,best:ms,recent:[{day:'2026-12-13',ms,
        hardest:[[10,10,board.times[54]],[1,1,1000],[2,1,1000]]}]}
      assert.deepEqual(await saved(page,'history'),history)

      await page.reload()
      await page.locator('.summary').waitFor()
      await openHistory(page)
      assert.deepEqual(await saved(page,'history'),history,'Reload recorded a duplicate finish')
      await action(page,'challenge').click()
      await page.waitForFunction(()=>typeof window.copied==='string')
      const link=await page.evaluate(()=>window.copied)
      const expected=new URL(page.url())
      expected.search=''
      expected.hash='challenge='+Math.round(ms)
      assert.equal(link,expected.href,'Only the target time belongs in the shared link')

      await guest.goto(link)
      await guest.locator('.challenge-intro').waitFor()
      assert.equal(await guest.locator('.challenge-intro time').getAttribute('datetime'),'PT'+Math.floor(Math.round(ms)/1000)+'S')
      await action(guest,'play-challenge').click()
      await openHistory(guest)
      const target=guest.locator('.history .challenge-target')
      await target.waitFor()
      assert.equal(await saved(guest,'history'),null)
      assert.deepEqual((await saved(guest,'board')).times,[])

      await action(page,'clear-history').click()
      assert.deepEqual(await saved(page,'history'),history)
      await action(page,'confirm-clear').click()
      await page.waitForFunction(()=>localStorage.getItem('multiply.v1.history')===null)
      assert.deepEqual(await saved(page,'board'),board,'Clearing history reset the board')
      assert.ok(await target.isVisible())
      await target.locator('button').click()
      assert.equal(new URL(guest.url()).hash,'')
      assert.equal(await target.count(),0)
      await guest.goto(url+'#challenge=-1')
      await guest.reload()
      await guest.locator('table').waitFor()
      assert.equal(await guest.locator('dialog[open]').count(),0)
      assert.deepEqual(errors,[])
      console.log('Passed private history and challenge at '+width+'×'+height)
    } finally {
      await Promise.all([page.close(),guest.close()])
    }
  }
}
