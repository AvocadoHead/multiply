import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright'
import {humanBrowser} from './division-browser.mjs'
import {newBoard} from '../src/game.js'

// Run after build:pages. The origin is realistic, but no request leaves Playwright.
const home='https://avocadohead.github.io/multiply/'
const id='G-MYNMVFF9CE'
const tag='https://www.googletagmanager.com/gtag/js?id='+id
const campaign=home+'?utm_source=reddit&utm_medium=social&utm_campaign=times_tables&utm_content=sideproject'
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const driver=await chromium.launch({executablePath:process.env.CHROME_PATH || (existsSync(chrome)?chrome:undefined)})
const browser=humanBrowser(driver,home)

async function check(width,locale) {
  const mobile=width<500
  const page=await browser.newPage({locale,viewport:{width,height:mobile?640:900},
    isMobile:mobile,hasTouch:mobile,serviceWorkers:'block',reducedMotion:'reduce'})
  const requests=[],errors=[]
  const action=name=>page.locator('[data-action="'+name+'"]')
  const consent=action('analytics')
  const layer=()=>page.evaluate(()=>(window.dataLayer || []).map(args=>Array.from(args)))
  const events=async()=> (await layer()).filter(([cmd])=>cmd==='event').map(([,name])=>name)
  const viewed=()=>page.waitForFunction(()=>window.dataLayer?.some(args=>args[0]==='event' && args[1]==='page_view'))
  const answer=async text=>{await page.keyboard.type(text);await page.keyboard.press('Enter')}
  try {
    page.setDefaultTimeout(7000)
    page.on('pageerror',error=>errors.push(error.message))
    await page.context().route('**/*',route=>{
      const request=route.request(),url=new URL(request.url())
      if(url.href.startsWith(home)) {
        const asset=url.pathname.slice('/multiply/'.length) || 'index.html'
        return route.fulfill({path:'docs/'+asset})
      }
      requests.push([url.href,request.headers().referer])
      if(url.href===tag) return route.fulfill({contentType:'application/javascript',body:'/* offline tag */'})
      return route.abort()
    })
    const board=newBoard(()=>.999)
    await page.addInitScript(game=>{
      if(!localStorage.getItem('multiply.v1.board')) localStorage.setItem('multiply.v1.board',JSON.stringify(game))
    },board)
    await page.goto(home)
    await action('history').click()
    assert.equal(await consent.isChecked(),false)
    await action('usage').check()
    await page.reload()
    await action('history').click()
    assert.equal(await consent.isChecked(),false,'Supabase consent cannot authorize Google')
    await action('usage').uncheck()
    await page.goto(campaign+'#challenge=66000')
    await action('play-challenge').click()
    await action('history').click()
    assert.deepEqual(requests,[])
    assert.deepEqual(await layer(),[])
    assert(await page.locator('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await consent.check()
    await viewed()
    assert.deepEqual(requests,[[tag,undefined]])
    const commands=await layer()
    const config=commands.find(([cmd,target])=>cmd==='config' && target===id)?.[2]
    assert.equal(config?.send_page_view,false)
    assert.equal(config.allow_google_signals,false)
    assert.equal(config.allow_ad_personalization_signals,false)
    assert.equal(config.page_location,campaign)
    assert.doesNotMatch(JSON.stringify(commands),/challenge=66000/)
    await page.keyboard.press('Escape')
    await answer('4')
    await page.locator('.entry.wrong').waitFor()
    assert.deepEqual(await events(),['page_view'])
    await answer('1')
    await page.locator('.equation[data-a="2"]').waitFor()
    await action('study').click()
    await page.locator('.study').waitFor()
    assert.deepEqual(await events(),['page_view','board_start','study_open'])

    board.times=Array(54).fill(1000)
    await page.evaluate(game=>localStorage.setItem('multiply.v1.board',JSON.stringify(game)),board)
    await page.reload()
    await viewed()
    await action('play-challenge').click()
    await answer('100')
    await page.locator('.summary').waitFor()
    assert.deepEqual(await events(),['page_view','board_complete'])
    assert.deepEqual(requests,[[tag,undefined],[tag,undefined]])

    // Each visit is a fresh document with the same allowed browser preference.
    for(const suffix of ['?agent=1','#group='+'a'.repeat(64),'?code=private-code','#error=access_denied']) {
      await page.goto(home+suffix)
      await page.locator('main').waitFor()
      assert.deepEqual(await layer(),[],suffix)
    }
    assert.equal(requests.length,2,'Agent, invitation and auth arrivals must not load the tag')
    await page.goto(home+'?utm_source=private-name&extra=private-value')
    await viewed()
    assert.doesNotMatch(JSON.stringify(await layer()),/private-name|private-value/)
    assert.deepEqual(await events(),['page_view'],'A reload must not replay a completed board')
    await action('history').click()
    assert(await consent.isChecked())
    await page.evaluate(()=>{document.cookie='multiply_ga=test; Path=/multiply/; Secure'})
    await consent.uncheck()
    assert(await page.evaluate(key=>window['ga-disable-'+key] && !document.cookie.includes('multiply_ga=')
      && !localStorage.getItem('multiply.v1.analytics'),id))
    await page.keyboard.press('Escape')
    await action('study').click()
    await page.locator('.study').waitFor()
    assert.deepEqual(await events(),['page_view'])
    await page.reload()
    await page.locator('main').waitFor()
    assert.deepEqual(await layer(),[])
    assert.deepEqual(requests,Array(3).fill([tag,undefined]))
    assert.deepEqual(errors,[])
    console.log('Passed offline Google Analytics consent, attribution and privacy checks',width,locale)
  } finally {await page.close()}
}
try {
  await check(320,'he-IL')
  await check(1440,'en-US')
} finally {await driver.close()}
