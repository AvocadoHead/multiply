import {checkDivisions,humanBrowser} from './division-browser.mjs'
import {checkUrdu} from './urdu-browser.mjs'
import {checkFinishFlow,checkCornerReturn} from './finish-flow.mjs'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { checkInputLatency, checkSingleVoiceLatency } from './input-latency.mjs'
import { checkMotion } from './motion.mjs'
import { checkPauseMenu } from './pause-menu.mjs'
import { checkAppearance } from './appearance-browser.mjs'
import { checkTilt } from './tilt.mjs'
import { checkReplay } from './replay.mjs'
import { checkShortBoard } from './short-board.mjs'
import { checkLevels } from './levels.mjs'
import { checkStudy } from './study.mjs'
import { checkHistory } from './history-browser.mjs'
import { checkCommunity } from './community-browser.mjs'
import { checkGroups } from './groups-browser.mjs'
import { checkMicrophones } from './microphones.mjs'
import { locales } from '../src/i18n.js'

const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const screenshots = process.env.SCREENSHOTS === '1'
const cells = 'table tbody td[data-row][data-col]'
const question = '.equation[data-a][data-b]'

async function capture(page, name) {
  if (screenshots) await page.screenshot({ path: `.review/${name}.png`, animations: 'disabled' })
}

async function checkQuiet(page) {
  assert.equal(await page.locator('time:visible, [role="timer"]:visible').count(), 0)
  assert.doesNotMatch(await page.locator('main').innerText(), /\p{Nd}+:\p{Nd}{2}/u)
}

async function checkLayout(page) {
  await checkQuiet(page)
  const mobile = page.viewportSize().width < 600
  assert.equal(await page.locator('[data-key]:visible').count(), mobile ? 12 : 0)
  const problems = await page.evaluate(async () => {
    await document.fonts.ready
    const issues = []
    if (document.documentElement.scrollWidth > innerWidth) issues.push('Horizontal overflow')
    // The camera intentionally crops distant cells. Its window and the controls stay fixed.
    for (const el of document.querySelectorAll('.board-window:not(.following) table, .board-window, .progress, .enso, .equation, [data-key], [data-action]')) {
      if (!el.checkVisibility()) continue
      const r = el.getBoundingClientRect()
      if (r.width < 1 || r.height < 1 || r.left < -1 || r.top < -1 ||
          r.right > innerWidth + 1 || r.bottom > innerHeight + 1) {
        issues.push([el.dataset.key || el.className || el.tagName, r.toJSON()])
      }
    }
    return issues
  })
  assert.deepEqual(problems, [], `Clipping at ${page.viewportSize().width}px: ${JSON.stringify(problems)}`)
}

async function checkAxes(page) {
  const axes = await page.locator('.paper-stack table').evaluate(table => {
    const center = element => {
      const { x, y, width, height } = element.getBoundingClientRect()
      return { x: x + width/2, y: y + height/2 }
    }
    const cell = (r,c) => center(table.querySelector(`td[data-row="${r}"][data-col="${c}"]`))
    const heading = (scope, n) => center([...table.querySelectorAll(`th[scope="${scope}"]`)]
      .find(el => el.textContent.trim() === String(n)))
    return Array.from({length:10}, (_, i) => ({
      row: cell(i+1,1), col: cell(1,i+1), left: heading('row',i+1), bottom: heading('col',i+1)
    }))
  })
  axes.forEach(({row,col,left,bottom}, i) => {
    assert.ok(left.x < row.x && bottom.y > col.y, `Axes outside the lower left at ${i+1}`)
    if (!i) return
    const prev = axes[i-1]
    assert.ok(row.y < prev.row.y && left.y < prev.left.y, 'Rows must increase upwards')
    assert.ok(col.x > prev.col.x && bottom.x > prev.bottom.x, 'Columns must increase to the right')
  })
}

async function checkPaper(page) {
  // Sample the same frame while the camera eases to its resting pose.
  await page.waitForFunction(()=>{
    const table=document.querySelector('table')
    const fibre=document.querySelector('.stock-plane')
    const pose=getComputedStyle(table).transform
    const {m13,m23}=new DOMMatrix(pose)
    return m13 < 0 && m23 > 0 && getComputedStyle(fibre).transform===pose &&
      getComputedStyle(fibre).rotate===getComputedStyle(table).rotate &&
      Number(getComputedStyle(fibre).zIndex)<0 &&
      getComputedStyle(fibre,'::before').maskImage!=='none'
  })
}

async function checkControls(page, mobile, reduced) {
  const tool = name => page.locator(`[data-action="${name}"]`)
  const activate = name => mobile ? tool(name).tap() : tool(name).click()
  const table = page.locator('.paper-stack table')
  const expectFlat = () => page.waitForFunction(() => {
    const flat = document.querySelector('.paper-stack:not(.tilted) table')
    return flat && getComputedStyle(flat).transform === 'none'
  })
  const expectTilt = () => page.locator('.paper-stack.tilted').waitFor()
  if (reduced) await expectFlat()
  else await expectTilt()

  if (!mobile) {
    // A close-up can put the transformed paper edges off screen. Move
    // across the visible board, even if the camera has already settled.
    const { x, y, width, height } = await page.locator('.board-window').boundingBox()
    await page.mouse.move(x + width * .25, y + height * .25)
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.paper-stack table')).transform !== 'none')
    const initial = await table.evaluate(el => getComputedStyle(el).transform)
    await page.mouse.move(x + width * .75, y + height * .75, { steps: 8 })
    await page.waitForFunction(before => getComputedStyle(document.querySelector('.paper-stack table')).transform !== before, initial)
    if (await tool('keyboard').isVisible()) {
      await activate('keyboard')
      await page.locator('[data-key="enter"]').waitFor()
      assert.equal(await page.locator('[data-key]:visible').count(), 12)
      await activate('keyboard')
      await page.locator('[data-key="enter"]').waitFor({state:'hidden'})
    }
  }
  await activate('theme')
  await activate('tilt')
  if (reduced) await expectTilt()
  else await expectFlat()
  await activate('tilt')
  if (reduced) await expectFlat()
  else await expectTilt()
  await activate('theme')

  const clock = tool('clock')
  const checkAudio = page.viewportSize().width === 390
  if(!reduced) {
    assert.equal(await table.evaluate(e=>getComputedStyle(e).animationName),'board-drift')
    const first = await table.evaluate(e=>getComputedStyle(e).rotate)
    await page.waitForFunction(r=>getComputedStyle(document.querySelector('table')).rotate!==r,first)
  }
  await activate('clock')
  const time=page.locator('.clock-panel time')
  assert.equal(await clock.getAttribute('aria-expanded'),'true')
  const previous=await time.getAttribute('datetime')
  await page.waitForFunction(t=>document.querySelector('.clock-panel time').dateTime!==t,previous)
  if (!reduced) assert.equal(await table.evaluate(e=>getComputedStyle(e).animationPlayState),'paused')
  await capture(page,'clock-'+page.viewportSize().width)
  async function selectSound(name) {
    const opt=page.locator(`[data-mode="${name}"]`)
    if(mobile) await opt.tap()
    else await opt.click()
    assert.equal(await opt.getAttribute('aria-pressed'),'true')
    assert.equal(await page.evaluate(()=>localStorage.getItem('multiply.v1.sound')),name)
  }
  await selectSound('off')
  const beforeBell = checkAudio && await page.evaluate(() => window.noteTimes.length)
  await selectSound('bell')
  if (checkAudio) await page.waitForFunction(n => window.noteTimes.length >= n+3, beforeBell)
  await selectSound('off')
  const beforePreview = checkAudio && await page.evaluate(() => window.noteTimes.length)
  await selectSound('tick')
  await activate('clock')
  assert.equal(await clock.getAttribute('aria-expanded'),'false')
  await checkQuiet(page)
  if (checkAudio) {
    // Re-enabling sound schedules a preview, independent of the running clock.
    await page.waitForFunction(n => window.noteTimes.length > n, beforePreview)
    const baseline = await page.evaluate(() => window.noteTimes.length)
    await page.waitForFunction(n => window.noteTimes.length >= n + 2, baseline)
    const [first, second] = await page.evaluate(n => window.noteTimes.slice(n, n + 2), baseline)
    assert.ok(second - first > 670 && second - first < 1400, `Quiet tick cadence: ${second - first}ms`)
  }
}

async function readPair(page) {
  const pair = await page.locator(question).evaluate(el => [+el.dataset.a, +el.dataset.b])
  assert.ok(pair.every(n => Number.isInteger(n) && n >= 1 && n <= 10))
  return pair
}

async function checkBoard(page, count, filled) {
  await page.locator(`.progress[data-count="${count}"]`).waitFor({ state: 'attached' })
  const squares = await page.locator(cells).evaluateAll(items => items.map(el => ({
    key: `${el.dataset.row},${el.dataset.col}`,
    ink: el.dataset.filled === 'true',
    number: el.querySelector('.product')?.textContent
  })))
  assert.equal(squares.length, 100)
  assert.equal(await page.locator('.enso').getAttribute('data-filled'),String(filled.size))
  assert.equal(await page.locator('.enso .brush').getAttribute('stroke-dashoffset'),String(100-filled.size))
  assert.equal(new Set(squares.map(c => c.key)).size, 100)
  assert.deepEqual(new Set(squares.filter(c => c.ink).map(c => c.key)), filled)
  const arabic = await page.locator('html[lang=ar]').count()
  for (const { key, number } of squares) {
    const [a, b] = key.split(',').map(Number)
    const expected = arabic ? String(a * b).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]) : String(a * b)
    assert.equal(number, filled.has(key) ? expected : undefined, `Unexpected product at ${key}`)
  }
}

function hebrew(n) {
  const units = 'אפס אחת שתיים שלוש ארבע חמש שש שבע שמונה תשע עשר'.split(' ')
  const tens = 'אפס עשר עשרים שלושים ארבעים חמישים שישים שבעים שמונים תשעים מאה'.split(' ')
  if (n <= 10) return units[n]
  if (n === 12) return 'שתים עשרה'
  if (n < 20) return units[n - 10] + ' עשרה'
  return tens[Math.floor(n / 10)] + (n % 10 ? ' ו' + units[n % 10] : '')
}

async function checkHebrewInput(page) {
  await page.locator('[data-action="language"]').tap()
  await page.locator('dialog[open] [data-locale="he"]').tap()
  await page.locator('html[lang=he][dir=rtl]').waitFor()
  await page.locator('[data-action="words"]').tap()
  const filled = new Set()
  for (const [index, mode] of ['words', 'speech', 'digits'].entries()) {
    const [a, b] = await readPair(page)
    if (mode === 'speech') {
      await page.evaluate(value => { window.mockTranscript = value }, hebrew(a * b))
      await page.locator('[data-action="mic"]').tap()
      const consent = page.locator('dialog[open] .primary')
      await consent.waitFor()
      await capture(page, 'mic-hebrew')
      assert.equal(await page.evaluate(() => window.recognitionStarts), 0)
      await consent.tap()
    } else {
      const input = page.locator('.equation input')
      await input.fill(mode === 'words' ? hebrew(a * b) : String(a * b))
      await input.press('Enter')
    }
    await page.locator(`${question}:not([data-a="${a}"][data-b="${b}"])`).waitFor()
    filled.add(`${a},${b}`).add(`${b},${a}`)
    await checkBoard(page, index + 1, filled)
  }
  assert.equal(await page.evaluate(() => window.recognitionStarts), 1)
}

async function play(browser, url, width, height, locale, reduced = false) {
  const mobile = width < 600
  const context = await browser.newContext({
    viewport: { width, height }, isMobile: mobile, hasTouch: mobile, locale,
    timezoneId: locale === 'he-IL' ? 'Asia/Jerusalem' : 'America/New_York',
    reducedMotion: reduced ? 'reduce' : 'no-preference', serviceWorkers: 'block'
  })
  const page = await context.newPage()
  if (width === 390) await page.addInitScript(() => {
    // Never ask for a real microphone or contact a speech service.
    window.recognitionStarts = 0
    class MockRecognition {
      start() {
        window.recognitionStarts++
        this.pending = setTimeout(() => {
          this.onresult({ results: [[{ transcript: window.mockTranscript }]] })
          this.onend?.()
        }, 0)
      }
      stop() { clearTimeout(this.pending) }
      abort() { this.stop() }
    }
    window.SpeechRecognition = window.webkitSpeechRecognition = MockRecognition

    // Observe real oscillator scheduling without recording the computer's audio.
    window.noteTimes = []
    const start = OscillatorNode.prototype.start
    OscillatorNode.prototype.start = function(...args) {
      window.noteTimes.push(performance.now())
      return start.apply(this,args)
    }
  })
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/*', route => {
    if (new URL(route.request().url()).origin === new URL(url).origin) return route.continue()
    errors.push('Unexpected request ' + route.request().url())
    return route.abort()
  })
  const tap = key => page.locator(`[data-key="${key}"]`).tap()
  const theme = page.locator('[data-action="theme"]')
  async function flipTheme(expected) {
    if (mobile) await theme.tap()
    else await theme.click()
    await page.locator(`[data-look="${expected}"]`).click()
    await page.locator(`html[data-theme="${expected}"]`).waitFor()
    await page.keyboard.press('Escape')
  }
  async function answer(n) {
    if (mobile) {
      for (const digit of String(n)) await tap(digit)
      await tap('enter')
    } else {
      await page.keyboard.type(String(n))
      await page.keyboard.press('Enter')
    }
  }

  try {
    assert.ok((await page.goto(url)).ok())
    await page.locator(question).waitFor()
    await page.locator(locale === 'he-IL' ? 'html[lang=he][dir=rtl]' : 'html[lang=en][dir=ltr]').waitFor()
    const filled = new Set()
    await checkBoard(page, 0, filled)
    await page.locator('html[data-theme="light"]').waitFor()
    await checkLayout(page)
    await checkAxes(page)
    await capture(page, `start-${width}`)
    await checkControls(page, mobile, reduced)

    if (width === 390) {
      await page.locator('[data-action=study]').tap()
      await page.locator('[data-action=help]').tap()
      await page.locator('dialog[open] .how').waitFor()
      await capture(page, 'help')
      await page.keyboard.press('Escape')
      await page.locator('[data-action=study]').tap()
      await page.locator('[data-key=enter]').waitFor()
      await page.locator('#practice-menu').waitFor({state:'hidden'})
      await checkLayout(page)
      await page.locator('[data-action="language"]').tap()
      await page.locator('dialog input').fill('français')
      await page.locator('[data-locale="fr"]').tap()
      await page.locator('html[lang=fr][dir=ltr]').waitFor()
      await page.locator('[data-action="language"]').tap()
      await page.locator('[data-locale="auto"]').tap()
      await page.locator('html[lang=he][dir=rtl]').waitFor()
    }
    for (let turn = 1; turn <= (mobile ? 2 : 55); turn++) {
      const [a, b] = await readPair(page)
      assert.ok(!filled.has(`${a},${b}`), 'Repeated pair')
      if (turn === 2) {
        await answer(a * b === 5 ? 6 : 5)
        await page.locator('.feedback.wrong').waitFor()
        assert.deepEqual(await readPair(page), [a, b])
        await checkBoard(page, turn - 1, filled)
        await capture(page, `retry-${width}`)
      }
      await answer(a * b)
      filled.add(`${a},${b}`).add(`${b},${a}`)
      if (reduced && turn === 1) {
        const moving = await page.evaluate(() => document.getAnimations().some(
          animation => animation.effect.getComputedTiming().duration > 100
        ))
        assert.equal(moving, false, 'Long animations under reduced motion')
      }
      if (turn===1 && !reduced) {
        await page.waitForFunction(name => {
          const el=document.querySelector('td.fresh .product')
          return el && getComputedStyle(el).animationName===name &&
            new DOMMatrix(getComputedStyle(el).transform).a>1.04
        }, mobile ? 'quick-bloom' : 'answer-bloom')
      }
      if (turn === 55) await page.locator('.summary').waitFor()
      else await page.locator(`${question}:not([data-a="${a}"][data-b="${b}"])`).waitFor()
      await checkBoard(page, turn, filled)
      if (turn === 1) {
        const next = await readPair(page)
        await flipTheme('light')
        await page.reload()
        await page.locator('html[data-theme="light"]').waitFor()
        if (!reduced) await checkPaper(page)
        await checkBoard(page, turn, filled)
        assert.deepEqual(await readPair(page), next)
        await checkLayout(page)
        if (mobile) await capture(page, `light-${width}`)
        await flipTheme('dark')
      }
      if (turn === 24) {
        await checkLayout(page)
        await capture(page, 'mid-game')
        await flipTheme('light')
        await capture(page, 'mid-game-light')
        await flipTheme('dark')
      }
    }

    if (mobile) {
      await page.locator('[data-action="language"]').tap()
      await page.locator('dialog[open] [data-locale="ar"]').tap()
      await page.locator('dialog[open]').waitFor({ state: 'hidden' })
      await page.locator('html[lang=ar][dir=rtl]').waitFor()
      await page.reload()
      await page.locator('html[lang=ar][dir=rtl]').waitFor()
      await checkBoard(page, 2, filled)
      await checkLayout(page)
      await capture(page, `arabic-${width}`)
      await page.locator('[data-action=study]').tap()
      await page.locator('[data-action=restart]').tap()
      await page.locator('.restart-ready button').last().tap()
      await page.locator('[data-action=study]').tap()
      await checkBoard(page, 2, filled)
      await page.locator('[data-action=restart]').tap()
      await page.locator('[data-action=confirm-ready]').tap()
      await page.locator('[data-action=start-ready]').tap()
      await checkBoard(page, 0, new Set())
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('multiply.v1.board')).elapsed<1000),true)
      if (width === 390) await checkHebrewInput(page)
      if (width===320) {
        for (const tag of [...locales,'math']) {
          await page.locator('[data-action=language]').evaluate(button=>button.click())
          await page.locator(`[data-locale="${tag}"]`).evaluate(button=>button.click())
          await page.locator(`html[lang="${tag==='math'?'zxx':tag}"]`).waitFor()
          await checkLayout(page)
        }
      }
    } else {
      assert.equal(filled.size, 100)
      const details = page.locator('.summary .results')
      assert.ok(await details.isVisible())
      const total=await page.evaluate(()=>Math.floor(JSON.parse(localStorage.getItem('multiply.v1.board')).times.reduce((a,b)=>a+b,0)/1000))
      const result=page.locator('.summary h2 time')
      assert.equal(await result.getAttribute('datetime'),'PT'+total+'S')
      assert.match(await result.innerText(),/second/)
      assert.ok(await page.locator('time:visible').count()>1)
      assert.equal(await page.locator('.finished.celebrate .product').count(),100)
      assert.equal(await page.locator('.finished .product').first().evaluate(e=>getComputedStyle(e).animationName),'board-glow')
      await capture(page, 'complete')
      await details.locator('li').first().waitFor()
      assert.equal(await details.locator('li').first().getAttribute('aria-setsize'),'55')
      const list=details.locator('.result-scroll')
      await list.evaluate(el=>el.scrollTop=el.scrollHeight)
      await details.locator('li[aria-posinset="55"]').waitFor()
      await page.reload()
      await page.locator('.summary h2').waitFor()
      assert.equal(await result.getAttribute('datetime'),'PT'+total+'S')
      assert.equal(await page.locator('.celebrate').count(),0)
      await page.locator('.summary button.play-again').click()
      await page.locator('[data-action=start-ready]').click()
      await page.locator(question).waitFor()
      await checkBoard(page, 0, new Set())
    }
    assert.deepEqual(errors, [])
    console.log(`Passed ${width}×${height} ${locale}${reduced ? ' reduced motion' : ''}`)
  } finally {
    await context.close()
  }
}

let server, browser
try {
  if (screenshots) await mkdir('.review', { recursive: true })
  let url = process.env.BASE_URL
  if (!url) {
    assert.ok(existsSync('docs/index.html'), 'Run npm run build before browser tests')
    server = await preview({ build: { outDir: 'docs' }, preview: { host: '127.0.0.1', port: 0, strictPort: true } })
    url = `http://127.0.0.1:${server.httpServer.address().port}/`
  }
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || (existsSync(chrome) ? chrome : undefined) })
  await checkDivisions(browser,url)
  browser=humanBrowser(browser,url)
  await checkFinishFlow(browser,url)
  await checkCornerReturn(browser,url)
  await checkAppearance(browser,url)
  await checkGroups(browser, url)
  await checkCommunity(browser, url)
  await checkHistory(browser, url)
  await checkPauseMenu(browser,url)
  await checkUrdu(browser,url)
  await checkLevels(browser, url)
  await checkShortBoard(browser, url)
  await checkReplay(browser, url)
  await checkStudy(browser, url)
  await checkInputLatency(browser, url)
  await checkSingleVoiceLatency(browser, url)
  await checkMotion(browser, url)
  await checkTilt(browser,url)
  await checkMicrophones(browser, url)
  await play(browser, url, 390, 844, 'he-IL')
  await play(browser, url, 320, 640, 'en-US', true)
  await play(browser, url, 1440, 900, 'en-US')
} finally {
  await browser?.close()
  await server?.close()
}
