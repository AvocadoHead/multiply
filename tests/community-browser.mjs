import assert from 'node:assert/strict'
import {locales} from '../src/i18n.js'
import {newBoard} from '../src/game.js'
import community from '../src/locales/community.js'

const action=(page,name)=>page.locator('[data-action="'+name+'"]')
const headers={'access-control-allow-origin':'*','access-control-allow-methods':'POST, OPTIONS',
  'access-control-allow-headers':'apikey, content-type'}
const first={number:1,nickname:'Cloud',country:'KR',best:51234,rank:1}
export async function checkCommunity(browser,url) {
  for(const code of [...locales,'math']) {
    assert.equal(community[code]?.length,20,code)
    assert.ok(community[code].every(label=>label.trim().length>0))
  }
  for(const [locale,width,height] of [['he-IL',390,844],['ar-EG',320,640],['ko-KR',360,720],['en-US',1440,900]]) {
    const page=await browser.newPage({viewport:{width,height},locale,hasTouch:width<900,isMobile:width<900,serviceWorkers:'block'})
    const errors=[],requests=[]
    const click=name=>width<900?action(page,name).tap():action(page,name).click()
    let me=null,reject=true
    const shot=async key=>{
      assert.ok(await page.locator('dialog').evaluate(d=>[d,...d.querySelectorAll('.history,.community,.how')].every(e=>e.scrollWidth<=e.clientWidth+1)),key)
      if(process.env.SCREENSHOTS==='1') await page.screenshot({path:'.review/social-'+key+'-'+width+'.png'})
    }
    try {
      page.on('pageerror',e=>errors.push(e.message))
      page.setDefaultTimeout(6500)
      await page.route('**/*',route=>{
        const r=route.request()
        if(new URL(r.url()).origin===new URL(url).origin) return route.continue()
        if(!/\.supabase\.co\/rest\/v1\/rpc\/(world_board|send_feedback)$/.test(r.url())) {
          errors.push('Unexpected request')
          return route.abort()
        }
        if(r.method()==='OPTIONS') return route.fulfill({headers,status:204})
        if(r.headers().authorization || r.headers().referer || r.headers().cookie) errors.push('Unexpected identifier')
        const body=r.postDataJSON()
        requests.push(body)
        if(r.url().endsWith('send_feedback')) {
          if(reject) {reject=false;return route.fulfill({headers,status:503})}
          return route.fulfill({headers,status:204})
        }
        if(body.action==='share') me={number:27,rank:2,best:body.score,nickname:body.nickname,country:body.country}
        if(body.action==='remove') me=null
        return route.fulfill({headers,json:{players:me?[first,me]:[first],me}})
      })
      await page.addInitScript(locale=>{
        localStorage.setItem('multiply.v1.language',locale.split('-')[0])
        localStorage.setItem('multiply.v1.theme',locale==='he-IL' || locale==='ko-KR'?'light':'dark')
      },locale)
      await page.goto(url)
      await click('history')
      assert.deepEqual(requests,[])
      await shot('history')
      await click('world')
      await page.locator('.leaders li').waitFor()
      assert.deepEqual(requests,[{action:'list'}])
      assert.equal(await action(page,'open-entry').count(),0)
      await page.evaluate(()=>{
        localStorage.setItem('multiply.v1.history',JSON.stringify({count:1,total:65234,best:65234,
          recent:[{ms:65234,day:'2026-12-14',hardest:[[1,2,1800],[2,3,1600],[3,4,1500]]}]}))
      })
      // The ranking now has its own shareable URL. Reloading it reopens
      // the ranking, so return to the board before testing the history menu.
      assert.equal(new URL(page.url()).hash,'#ranking=human-10')
      await page.reload()
      await page.locator('dialog[data-view="world"] .leaders li').waitFor()
      await page.keyboard.press('Escape')
      await page.locator('dialog').waitFor({state:'detached'})
      await click('history')
      await click('world')
      await click('open-entry')
      assert.deepEqual(requests.at(-1),{action:'list'})
      const profile=page.locator('.world-entry input')
      const country=page.locator('.world-entry select')
      assert.equal(await profile.inputValue(),'')
      assert.equal(await country.inputValue(),'')
      await shot('entry')
      await click('share-world')
      const mine=page.locator('.leaders [aria-current=true]')
      await mine.waitFor()
      assert.match(await mine.innerText(),/Multiplyer27/)
      const device=requests.at(-1).device
      assert.match(device,/^[0-9a-f]{64}$/)
      assert.deepEqual(requests.at(-1),{action:'share',device,nickname:null,country:null,score:65234})
      await click('open-entry')
      await profile.fill('a@b')
      assert.ok(await action(page,'share-world').isDisabled())
      await profile.fill('כוכבית')
      await country.selectOption('IL')
      await click('share-world')
      await page.locator('.leaders [aria-current=true]').getByText('כוכבית').waitFor()
      assert.deepEqual(requests.at(-1),{action:'share',device,nickname:'כוכבית',country:'IL',score:65234})
      await shot('ranking')
      await click('remove-world')
      await mine.waitFor({state:'detached'})
      assert.deepEqual(requests.at(-1),{action:'remove',device})
      await page.keyboard.press('Escape')
      await page.locator('.history').waitFor()
      await page.keyboard.press('Escape')
      await click('study')
      await click('help')
      await shot('help')
      assert.match(await action(page,'portfolio').getAttribute('href'),/Eyal-Izenman-Showreel-Portfolio-Website-2026/)
      await click('feedback')
      await page.locator('[data-kind=idea]').click()
      const note=page.locator('textarea')
      await note.fill('hello@example.test')
      assert.ok(await action(page,'send-feedback').isDisabled())
      await note.fill('אפשר לוח של חילוק?')
      await shot('idea')
      await click('send-feedback')
      await page.waitForSelector('.note[aria-busy=false]')
      assert.equal(await note.inputValue(),'אפשר לוח של חילוק?')
      await click('send-feedback')
      await page.locator('.thanks').waitFor()
      assert.deepEqual(requests.at(-1),{category:'idea',message:'אפשר לוח של חילוק?'})
      await click('back')
      await page.locator('.how').waitFor()
      await page.keyboard.press('Escape')
      await click('resume')
      await page.locator('main:not(.study-mode)').waitFor()
      // A slower round should be compared as played. The optional share
      // button still offers only the earlier personal best.
      const finished=newBoard(()=>.999)
      finished.times=Array(finished.deck.length).fill(2000)
      await page.evaluate(board=>{
        localStorage.setItem('multiply.v1.board',JSON.stringify(board))
        const records=JSON.parse(localStorage.getItem('multiply.v1.history'))
        records.recent.unshift({day:'2026-12-15',ms:110000,hardest:[[1,1,2000],[2,1,2000],[3,1,2000]]})
        records.total+=110000
        records.count++
        localStorage.setItem('multiply.v1.history',JSON.stringify(records))
      },finished)
      const before=requests.length
      await page.reload()
      await click('compare-world')
      await page.locator('.projected-rank').waitFor()
      assert.deepEqual(requests.slice(before),[{action:'list',device}])
      await shot('round')
      const best=await action(page,'open-entry').locator('.score').textContent()
      assert.equal(await page.locator('.faster-board .score').textContent(),best)
      assert.notEqual(await page.locator('.round-comparison .score').textContent(),best)
      if(locale==='en-US') {
        assert.equal(best,'01:05.234')
        assert.equal(await page.locator('.round-comparison .score').textContent(),'01:50.000')
      }
      await page.keyboard.press('Escape')
      await click('history')
      assert.equal(await page.locator('.recent-limit span').count(),2)
      if(locale==='en-US') assert.deepEqual(await page.locator('.recent-limit bdi').allTextContents(),['01:05','01:50'])
      assert.deepEqual(errors,[])
      console.log('Passed opt-in world scores, profile, removal and feedback with simulated API',locale,width)
    } finally {await page.close()}
  }
}
