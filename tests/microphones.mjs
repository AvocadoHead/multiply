import assert from 'node:assert/strict'
import {newBoard} from '../src/game.js'

function simulateMicrophones(board) {
  localStorage.setItem('multiply.v1.board', JSON.stringify(board))
  localStorage.setItem('multiply.v1.sound', 'off')
  const mock = window.mockMic = {inputs: [], starts: []}
  const devices = [
    {kind:'audioinput', deviceId:'default', label:'Built-in microphone'},
    {kind:'audioinput', deviceId:'usb', label:'USB microphone'}
  ]
  let source
  Object.defineProperty(navigator, 'mediaDevices', {value: Object.assign(new EventTarget(), {
    async enumerateDevices() {
      return mock.inputs.length ? devices : [{kind:'audioinput', deviceId:'', label:''}]
    },
    async getUserMedia({audio}) {
      // Give the meter a real signal routed exclusively to a synthetic stream.
      if (!source) {
        source = new AudioContext().createOscillator()
        source.start()
      }
      const sink = source.context.createMediaStreamDestination()
      source.connect(sink)
      const [track] = sink.stream.getAudioTracks()
      mock.inputs.push({device:audio.deviceId?.exact ?? 'default', track})
      return sink.stream
    }
  })})

  window.SpeechRecognition = window.webkitSpeechRecognition = class {
    start(track) {
      mock.current = this
      this.results = []
      const device = mock.inputs.find(input => input.track === track)?.device
      mock.starts.push({args:arguments.length, device:device ?? null, live:track?.readyState === 'live',
        continuous:this.continuous, lang:this.lang})
    }
    final(transcript) {
      const resultIndex = this.results.length
      this.results.push(Object.assign([{transcript}], {isFinal:true}))
      this.onresult({resultIndex, results:[...this.results]})
    }
    abort() {
      this.aborted = true
      queueMicrotask(() => this.onend?.())
    }
    stop() { this.abort() }
  }
}

async function checkVoice(browser, url, mobile) {
  const platform = mobile ? 'Linux; Android 14; Pixel 8' : 'Macintosh; Intel Mac OS X 10_15_7'
  const context = await browser.newContext({
    viewport: mobile ? {width:390,height:844} : {width:1440,height:900},
    isMobile:mobile, hasTouch:mobile, locale:'he-IL', timezoneId:'Asia/Jerusalem', serviceWorkers:'block',
    userAgent:`Mozilla/5.0 (${platform}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 ${mobile?'Mobile ':''}Safari/537.36`
  })
  try {
    const page = await context.newPage()
    page.setDefaultTimeout(6000)
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.route('**/*', route => new URL(route.request().url()).origin === new URL(url).origin
      ? route.continue() : route.abort())
    await page.clock.install()
    // Deterministic pairs 1×1, 2×1 and 3×1 expose accidental replay of past results.
    await page.addInitScript(simulateMicrophones, newBoard(() => 0.999))
    assert.ok((await page.goto(url)).ok())
    await page.locator('html[lang=he][dir=rtl]').waitFor()
    const press = selector => mobile ? page.locator(selector).tap() : page.locator(selector).click()
    const mic = '[data-action=mic]'
    const listening = state => page.locator(`${mic}[aria-pressed="${state}"]`).waitFor()
    const starts = () => page.evaluate(() => window.mockMic.starts)
    const streams = () => page.evaluate(() => window.mockMic.inputs.map(i => [i.device, i.track.readyState]))
    const waitForMeter = () => page.waitForFunction(() => document.querySelector('dialog meter')?.value > 0)
    await press(mic)
    const handsFree = page.locator('dialog[open] #hands-free')
    assert.equal(await handsFree.isChecked(), false)
    assert.deepEqual(await streams(), [])
    assert.deepEqual(await starts(), [])

    const selector = page.locator('select#mic-input')
    if (mobile) {
      assert.equal(await selector.count(), 0)
    } else {
      await press('[data-test-mic]')
      await waitForMeter()
      assert.deepEqual(await streams(), [['default','live']])
      await selector.selectOption({label:'USB microphone'})
      await page.waitForFunction(() => window.mockMic.inputs.length === 2)
      await waitForMeter()
      assert.deepEqual(await streams(), [['default','ended'], ['usb','live']])
      assert.deepEqual(await starts(), [])
    }
    await handsFree.check()
    await press('dialog .primary')
    await listening(true)
    await page.waitForFunction(() => window.mockMic.starts.length > 0)
    const expected = {args:mobile?0:1, device:mobile?null:'usb', live:!mobile, continuous:true, lang:'he-IL'}
    assert.deepEqual(await starts(), [expected])
    assert.deepEqual(await streams(), mobile ? [] : [['default','ended'], ['usb','ended'], ['usb','live']])

    for (const [i, word] of ['אחת', 'שתיים.'].entries()) {
      await page.evaluate(answer => window.mockMic.current.final(answer), word)
      await page.locator(`.progress[data-count="${i + 1}"]`).waitFor({state:'attached'})
      await page.locator(`.equation[data-a="${i + 2}"][data-b="1"]`).waitFor()
      await listening(true)
    }
    assert.deepEqual(await starts(), [expected])
    await page.evaluate(() => window.mockMic.current.onend())
    await page.waitForFunction(() => window.mockMic.starts.length > 1)
    assert.deepEqual(await starts(), [expected, expected])

    await press(mic)
    await listening(false)
    assert.equal(await page.evaluate(() => window.mockMic.current.aborted), true)
    await page.clock.fastForward(2000)
    assert.equal((await starts()).length, 2)
    assert.ok((await streams()).every(([,state]) => state === 'ended'))

    await press('[data-action=input]')
    await handsFree.waitFor()
    if (!mobile) {
      await press('[data-test-mic]')
      await waitForMeter()
      await press('dialog header button')
      await page.locator('dialog[open]').waitFor({state:'hidden'})
      assert.ok((await streams()).every(([,state]) => state === 'ended'))
      await press('[data-action=input]')
    }
    await handsFree.check()
    await press('dialog .primary')
    await page.waitForFunction(() => window.mockMic.starts.length > 2)
    await page.evaluate(() => {
      const mic = window.mockMic.current
      const end = mic.onend
      mic.onerror({error:'not-allowed'})
      end() // A browser may already have queued the matching end event.
    })
    await listening(false)
    await page.locator('dialog[open] [role=alert]').waitFor()
    await page.clock.fastForward(2000)
    assert.equal((await starts()).length, 3)
    assert.ok((await streams()).every(([,state]) => state === 'ended'))
    await press('dialog header button')
    await press(mic)
    await page.waitForFunction(() => window.mockMic.starts.length === 4)
    await page.evaluate(()=>{
      window.mockMic.current.onend()
      window.dispatchEvent(new Event('pagehide'))
    })
    await page.clock.fastForward(1500)
    await listening(false)
    assert.equal((await starts()).length,4)
    assert.ok((await streams()).every(([,state])=>state==='ended'))
    assert.deepEqual(errors, [])
    console.log('Passed simulated microphone and hands-free recognition on ' + (mobile ? 'Android' : 'desktop'))
  } finally {
    await context.close()
  }
}

async function finishByVoice(browser,url) {
  const page=await browser.newPage({viewport:{width:390,height:844},locale:'he-IL',timezoneId:'Asia/Jerusalem',
    hasTouch:true,isMobile:true,userAgent:'Mozilla/5.0 (Linux; Android 14) Chrome/138.0.0.0 Mobile'})
  try {
    page.setDefaultTimeout(6000)
    const board=newBoard(()=>.999)
    board.times=new Array(54).fill(2000)
    await page.addInitScript(simulateMicrophones,board)
    await page.goto(url)
    await page.locator('[data-action=theme]').tap()
    await page.locator('[data-action=mic]').tap()
    await page.locator('#hands-free').check()
    if(process.env.SCREENSHOTS==='1') await page.screenshot({path:'.review/continuous-mobile.png'})
    await page.locator('dialog .primary').tap()
    await page.waitForFunction(()=>window.mockMic.starts.length===1)
    await page.evaluate(()=>window.mockMic.current.final('מאה'))
    await page.locator('.finished.celebrate').waitFor()
    assert.equal(await page.evaluate(()=>window.mockMic.current.aborted),true)
    assert.equal(await page.locator('html[data-theme=light] .product').count(),100)
    assert.match(await page.locator('.summary h2').innerText(),/השלמת את הלוח[\s\S]*שניות/)
    if(process.env.SCREENSHOTS==='1') {
      await page.waitForTimeout(940)
      await page.screenshot({path:'.review/finished-hebrew.png'})
    }
    await page.locator('.celebrate').waitFor({state:'detached'})
    assert.equal(await page.evaluate(()=>window.mockMic.starts.length),1)
    console.log('Passed last spoken answer, shutdown and light finish')
  } finally {
    await page.close()
  }
}

export async function checkMicrophones(browser, url) {
  await checkVoice(browser, url, false)
  await checkVoice(browser, url, true)
  await finishByVoice(browser,url)
}
