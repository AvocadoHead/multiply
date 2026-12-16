import assert from 'node:assert/strict'
import {newBoard} from '../src/game.js'
import spellings from '../src/locales/numbers.json' with {type:'json'}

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
    final(transcript, reset = false) {
      if (reset) this.results = []
      this.results.push(Object.assign([{transcript}], {isFinal:true}))
      this.repeatFinal()
    }
    repeatFinal() {
      this.onresult({resultIndex:this.results.length - 1, results:[...this.results]})
    }
    abort() {
      this.aborted = true
      if (!this.stalled) queueMicrotask(() => this.onend?.())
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
    // Android can deliver two finals and the next preview together. Neither
    // a compositor frame nor the previous answer's animation should be needed.
    const burst=await page.evaluate(()=>{
      const mic=window.mockMic.current
      const slot=(transcript,isFinal=true)=>Object.assign([{transcript}],{isFinal})
      mic.results.push(slot('שלוש'),slot('ארבע'))
      const event={resultIndex:2,results:[...mic.results,slot('חמש',false)]}
      mic.onresult(event)
      mic.onresult(event)
      const camera=document.querySelector('.board-camera')
      return {
        count:document.querySelector('.progress').dataset.count,
        next:document.querySelector('.equation').dataset.a,
        zoom:camera.hasAttribute('data-focus'),
        blur:[...camera.querySelectorAll('td,.product')].some(el=>getComputedStyle(el).filter!=='none'),
        animation:getComputedStyle(camera.querySelector('.fresh .product')).animationName
      }
    })
    assert.deepEqual(burst,{count:'4',next:'5',zoom:false,blur:false,animation:'quick-bloom'})
    await page.locator('.equation input[placeholder="5"]').waitFor()
    assert.deepEqual(await starts(), [expected])
    if(!mobile) {
      await press('[data-action=submit]')
      await page.locator('.equation[data-a="6"][data-b="1"]').waitFor()
      await page.evaluate(()=>{
        const mic=window.mockMic.current
        mic.final('5')
        mic.final('שש')
      })
      await page.locator('.equation[data-a="7"][data-b="1"]').waitFor()
      await listening(true)
      assert.deepEqual(await starts(), [expected])
    }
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
    // Entering study releases both recognition and the optional USB track.
    // Returning to the game must require a new explicit microphone action.
    await press(mic)
    await page.waitForFunction(() => window.mockMic.starts.length === 5)
    await press('[data-action=study]')
    assert.equal(await page.evaluate(() => window.mockMic.current.aborted), true)
    assert.ok((await streams()).every(([,state]) => state === 'ended'))
    await press('[data-action=study]')
    await listening(false)
    await page.clock.fastForward(30000)
    await page.clock.runFor(1500)
    assert.equal((await starts()).length, 5)
    assert.ok((await streams()).every(([,state]) => state === 'ended'))
    assert.deepEqual(errors, [])
    console.log('Passed simulated microphone and hands-free recognition on ' + (mobile ? 'Android' : 'desktop'))
  } finally {
    await context.close()
  }
}

async function checkLongAndroidSession(browser, url) {
  const page = await browser.newPage({
    viewport:{width:390,height:844}, locale:'en-US', timezoneId:'America/New_York',
    hasTouch:true, isMobile:true, reducedMotion:'reduce', serviceWorkers:'block',
    userAgent:'Mozilla/5.0 (Linux; Android 14) Chrome/138.0.0.0 Mobile'
  })
  try {
    page.setDefaultTimeout(5000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.route('**/*', route => new URL(route.request().url()).origin === new URL(url).origin
      ? route.continue() : route.abort())
    await page.clock.install()
    const board = newBoard(() => 0.999)
    await page.addInitScript(simulateMicrophones, board)
    assert.ok((await page.goto(url)).ok())
    await page.locator('html[lang=en]').waitFor()
    const mic = page.locator('[data-action=mic]')
    await mic.tap()
    await page.locator('#hands-free').check()
    await page.locator('dialog .primary').tap()
    await page.waitForFunction(() => window.mockMic.starts.length > 0)
    const starts = () => page.evaluate(() => window.mockMic.starts.length)
    let sessions = 1
    const words = 'zero one two three four five six seven eight nine ten'.split(' ')
    for (let turn = 1; turn <= 14; turn++) {
      const [a,b] = board.deck[turn - 1]
      // Some Android providers reset to a single result at index zero mid-session.
      await page.evaluate(({word,reset}) => window.mockMic.current.final(word, reset),
        {word:words[a*b], reset:turn === 4 || turn === 5})
      await page.locator(`.progress[data-count="${turn}"]`).waitFor({state:'attached'})
      await page.clock.fastForward(750)
      const [nextA,nextB] = board.deck[turn]
      await page.locator(`.equation[data-a="${nextA}"][data-b="${nextB}"]`).waitFor()
      if (turn === 3 || turn === 5) {
        // Replaying a final after the next question appears must not submit it again.
        await page.evaluate(() => window.mockMic.current.repeatFinal())
        await page.clock.runFor(100)
        assert.equal(await page.locator('.equation input').inputValue(), '')
        assert.equal(await page.locator('.entry.wrong, .entry.speech').count(), 0)
      }
      if ([6, 9, 11].includes(turn)) {
        await page.evaluate(n => {
          const current = window.mockMic.current
          const end = current.onend.bind(current)
          if (n === 6) return end()
          current.stalled = n === 11
          current.onerror({error:'no-speech'})
          // A delayed end may race with recovery, or a stalled service may never send one.
          if (!current.stalled) setTimeout(end, 150)
        }, turn)
        await page.clock.runFor(3000)
        sessions++
      }
      assert.equal(await starts(), sessions, `Unexpected restart count after answer ${turn}`)
      assert.equal(await mic.getAttribute('aria-pressed'), 'true')
    }
    // Stop in the same turn as a recoverable error, then deliver a queued end.
    await mic.evaluate(button => {
      const current = window.mockMic.current
      const end = current.onend.bind(current)
      current.onerror({error:'no-speech'})
      button.click()
      setTimeout(end, 100)
    })
    await page.clock.runFor(5000)
    assert.equal(await mic.getAttribute('aria-pressed'), 'false')
    assert.equal(await starts(), sessions)
    assert.ok(await page.evaluate(() => window.mockMic.starts.every(s => s.lang === 'en-US' && s.continuous)))
    assert.deepEqual(errors, [])
    console.log('Passed 14 hands-free Android answers, duplicate finals, result resets and silence recovery')
  } finally {
    await page.close()
  }
}

async function checkRapidSpeech(browser,url) {
  const page=await browser.newPage({viewport:{width:390,height:844},locale:'es-MX',timezoneId:'America/Mexico_City',
    hasTouch:true,isMobile:true,userAgent:'Mozilla/5.0 (Linux; Android 14) Chrome/138.0.0.0 Mobile'})
  try {
    page.setDefaultTimeout(5000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.clock.install()
    await page.addInitScript(simulateMicrophones,newBoard(()=>.999))
    await page.goto(url)
    const mic=page.locator('[data-action=mic]')
    await mic.tap()
    await page.locator('#hands-free').check()
    await page.locator('dialog .primary').tap()
    const currentLanguage=()=>page.evaluate(()=>window.mockMic.current.lang)
    const starts=()=>page.evaluate(()=>window.mockMic.starts.length)
    await page.waitForFunction(()=>window.mockMic.starts.length===1)
    assert.equal(await currentLanguage(),'es-MX')
    await page.evaluate(()=>window.mockMic.current.onerror({error:'language-not-supported'}))
    await page.clock.runFor(700)
    assert.equal(await currentLanguage(),'es-ES')
    await page.evaluate(()=>window.mockMic.current.onstart())
    await page.clock.fastForward(30000)
    await page.clock.runFor(500)
    assert.equal(await starts(),2,'Silence alone must not reopen a healthy microphone')
    // A background sound may appear as an unrecognized interim or an
    // immediately withdrawn result. Neither should restart the microphone.
    for(const text of ['sonido', '', null]) {
      await page.evaluate(text=>{
        const mic=window.mockMic.current
        mic.onspeechstart()
        if(text===null) return mic.onnomatch()
        const results=text ? [Object.assign([{transcript:text}],{isFinal:false})] : []
        mic.onresult({resultIndex:0,results})
      },text)
      await page.clock.runFor(7500)
      assert.equal(await starts(),2,'A responsive recognizer should stay open after background noise')
    }
    await page.evaluate(()=>{
      const mic=window.mockMic.current
      mic.onresult({resultIndex:0,results:[Object.assign([{transcript:'uno'}],{isFinal:false})]})
    })
    await page.locator('input[placeholder="1"]').waitFor()
    await page.clock.runFor(2500)
    assert.equal(await page.locator('.progress').getAttribute('data-count'),'0')
    assert.equal(await starts(),2,'Give a slow final time to arrive without reopening the microphone')
    // Two final callbacks in the same task exercise the zero lockout path.
    await page.evaluate(()=>{
      const mic=window.mockMic.current
      mic.final('uno')
      mic.final('dos')
    })
    await page.locator('.equation[data-a="3"][data-b="1"]').waitFor()
    assert.equal(await page.locator('.progress').getAttribute('data-count'),'2')
    assert.equal(await starts(),2)
    await page.evaluate(()=>{
      const mic=window.mockMic.current
      mic.onspeechstart()
      mic.repeatFinal()
    })
    await page.clock.fastForward(30000)
    await page.clock.runFor(500)
    assert.equal(await starts(),2,'A completed final must disarm the interim watchdog')

    // Capture can end before the last result, with no matching session end.
    await page.evaluate(()=>{
      const mic=window.mockMic.current
      mic.onaudioend()
      mic.final('tres')
    })
    await page.locator('.progress[data-count="3"]').waitFor({state:'attached'})
    await page.clock.runFor(2500)
    assert.equal(await starts(),3)

    // Speech started but no transcript or end arrived, even after stop().
    await page.evaluate(()=>{
      const mic=window.mockMic.current
      mic.stalled=true
      mic.onspeechstart()
    })
    await page.clock.fastForward(7000)
    await page.clock.runFor(3000)
    assert.equal(await starts(),4)

    // A provisional number must never score if the recognizer hangs.
    await page.evaluate(()=>{
      const mic=window.mockMic.current
      mic.onresult({resultIndex:0,results:[Object.assign([{transcript:'cuatro'}],{isFinal:false})]})
    })
    await page.locator('input[placeholder="4"]').waitFor()
    await page.clock.runFor(4200)
    assert.equal(await starts(),5)
    assert.equal(await page.locator('.progress').getAttribute('data-count'),'3')
    await page.evaluate(()=>window.mockMic.current.onerror({error:'no-speech'}))
    await page.clock.runFor(1800)
    assert.equal(await starts(),6)
    await page.evaluate(()=>window.mockMic.current.final('cuatro'))
    await page.locator('.progress[data-count="4"]').waitFor({state:'attached'})
    await page.evaluate(()=>window.mockMic.current.onerror({error:'network'}))
    await page.clock.runFor(1000)
    assert.equal(await starts(),7)

    // A replacement that never announces startup is distinct from healthy silence.
    await page.clock.fastForward(15000)
    await page.clock.runFor(1000)
    assert.equal(await starts(),8)
    await page.evaluate(()=>window.mockMic.current.onerror({error:'service-not-allowed'}))
    await page.locator('dialog[open] [role=alert]').waitFor()
    assert.equal(await mic.getAttribute('aria-pressed'),'false')
    await page.clock.fastForward(20000)
    assert.equal(await starts(),8)
    await page.locator('dialog header button').tap()
    await mic.tap()
    await page.waitForFunction(()=>window.mockMic.starts.length===9)
    for(const delay of [400,750,1450,3000]) {
      await page.evaluate(()=>window.mockMic.current.onend())
      await page.clock.runFor(delay)
    }
    assert.equal(await starts(),12,'Four rapid empty endings must stop the retry loop')
    assert.equal(await mic.getAttribute('aria-pressed'),'false')
    // Android may close long idle sessions with no-speech, or simply end.
    // Reopening these forever would play repeated system tones in silence.
    await mic.tap()
    await page.waitForFunction(()=>window.mockMic.starts.length===13)
    for(let i=0;i<4;i++) {
      await page.evaluate(()=>window.mockMic.current.onstart())
      await page.clock.fastForward(10000)
      await page.evaluate(i=>{
        const mic=window.mockMic.current
        if(i===1) mic.final('sonido')
        if(i%2===0) mic.onerror({error:'no-speech'})
        mic.onend()
      },i)
      await page.clock.runFor(2000)
    }
    assert.equal(await starts(),16,'Long sessions without numbers must exhaust the same retry budget')
    assert.equal(await page.evaluate(()=>!!window.mockMic.current.aborted),false,'An ended service must not receive an extra abort')
    assert.equal(await mic.getAttribute('aria-pressed'),'false')
    await mic.tap()
    await page.waitForFunction(()=>window.mockMic.starts.length===17)
    await page.evaluate(()=>{
      const mic=window.mockMic.current
      const end=mic.onend
      mic.onerror({error:'aborted'})
      end()
    })
    await page.clock.runFor(3000)
    assert.equal(await starts(),17,'An external cancellation must not reopen the microphone')
    assert.equal(await page.evaluate(()=>!!window.mockMic.current.aborted),false,'An external abort should not be repeated')
    assert.equal(await mic.getAttribute('aria-pressed'),'false')
    assert.deepEqual(errors,[])
    console.log('Passed Spanish fallback, silent listening, rapid finals, stall recovery and bounded retries')
  } finally {await page.close()}
}

async function finishByVoice(browser,url) {
  const page=await browser.newPage({viewport:{width:390,height:844},locale:'he-IL',timezoneId:'Asia/Jerusalem',
    hasTouch:true,isMobile:true,userAgent:'Mozilla/5.0 (Linux; Android 14) Chrome/138.0.0.0 Mobile'})
  try {
    page.setDefaultTimeout(6000)
    const board=newBoard(()=>.999)
    board.elapsed=3000
    await page.addInitScript(simulateMicrophones,board)
    await page.addInitScript(()=>{
      localStorage.setItem('multiply.v1.music','true')
      localStorage.setItem('multiply.v1.answers','true')
      const start=OscillatorNode.prototype.start
      window.scheduled=[]
      OscillatorNode.prototype.start=function(at) {
        window.scheduled.push(at)
        return start.call(this,at)
      }
      const connect=AudioNode.prototype.connect
      AudioNode.prototype.connect=function(dest,...args){
        if(dest instanceof AudioDestinationNode) return dest
        return connect.call(this,dest,...args)
      }
    })
    await page.goto(url)
    await page.locator('[data-action=theme]').tap()
    await page.locator('[data-look=light]').tap()
    await page.locator('[data-action=theme]').tap()
    await page.locator('[data-action=mic]').tap()
    await page.locator('#hands-free').check()
    if(process.env.SCREENSHOTS==='1') await page.screenshot({path:'.review/continuous-mobile.png'})
    await page.locator('dialog .primary').tap()
    await page.waitForFunction(()=>window.mockMic.starts.length===1)
    // The four notes playing on the board resume quietly once the mic
    // dialog closes. There must still be only one recognition session.
    await page.waitForFunction(()=>window.scheduled.length>=8)
    for(const [i,[a,b]] of board.deck.entries()) {
      const count=await page.evaluate(answer=>{
        window.mockMic.current.final(answer)
        return Number(document.querySelector('.progress').dataset.count)
      },spellings.he[a*b])
      assert.equal(count,i+1,'Missed a Hebrew final at '+a+' × '+b)
    }
    await page.locator('.finished.celebrate').waitFor()
    assert.equal(await page.evaluate(()=>window.mockMic.current.aborted),true)
    assert.equal(await page.locator('html[data-theme=light] .product').count(),100)
    assert.equal(await page.locator('.enso').getAttribute('data-filled'),'100')
    const ending=await page.evaluate(()=>window.scheduled.slice(-12))
    assert.equal(new Set(ending).size,4)
    const waves=await page.locator('.finished.celebrate').evaluate(board=>{
      const cell=n=>board.querySelector('td[data-row="'+n+'"][data-col="'+n+'"]')
      const wave=n=>cell(n).querySelector('.product').getAnimations().find(a=>a.animationName==='board-glow')
      const timing=wave(10).effect.getTiming()
      return {
        start:wave(1).effect.getTiming().delay,
        end:timing.delay+timing.duration,
        peaks:wave(1).effect.getKeyframes().filter(f=>f.transform?.startsWith('scale(1.')).length,
        sparkle:getComputedStyle(cell(1),'::after').animationName
      }
    })
    assert.equal(waves.start,0)
    assert.ok(waves.end>2900 && waves.end<3400)
    assert.equal(waves.peaks,2)
    assert.equal(waves.sparkle,'board-glint')
    assert.match(await page.locator('.summary h2').innerText(),/השלמת את הלוח[\s\S]*שניות/)
    if(process.env.SCREENSHOTS==='1') {
      await page.waitForTimeout(1350)
      await page.screenshot({path:'.review/finished-hebrew.png'})
    }
    await page.locator('.celebrate').waitFor({state:'detached'})
    assert.equal(await page.evaluate(()=>window.mockMic.starts.length),1)
    console.log('Passed all 55 Hebrew answers in one speech session, shutdown and light finish')
  } finally {
    await page.close()
  }
}

async function checkLongSpeech(browser,url,locale) {
  const page=await browser.newPage({viewport:{width:360,height:760},locale,
    hasTouch:true,isMobile:true,userAgent:'Mozilla/5.0 (Linux; Android 14) Chrome/138.0.0.0 Mobile'})
  const code=locale.split('-')[0]
  const game=newBoard(()=>.999)
  try {
    page.setDefaultTimeout(6000)
    await page.clock.install()
    await page.addInitScript(simulateMicrophones,game)
    await page.addInitScript(code=>localStorage.setItem('multiply.v1.language',code),code)
    await page.goto(url)
    await page.locator('[data-action=mic]').tap()
    await page.locator('#hands-free').check()
    await page.locator('dialog .primary').tap()
    const starts=()=>page.evaluate(()=>window.mockMic.starts.length)
    await page.waitForFunction(()=>window.mockMic.starts.length===1)
    await page.evaluate(()=>window.mockMic.current.onstart())
    for(const [i,[a,b]] of game.deck.entries()) {
      if(i===15) {
        await page.clock.fastForward(16000)
        assert.equal(await starts(),1,'No automatic restart during thought')
        await page.locator('[data-action=retry-voice]').tap()
        assert.equal(await starts(),2)
      }
      if(i===33) {
        await page.evaluate(()=>{
          const mic=window.mockMic.current
          mic.onspeechstart()
          mic.onspeechend()
        })
        await page.clock.runFor(3400)
        assert.equal(await starts(),3,'Unanswered speech should recover')
      }
      await page.clock.fastForward(3300)
      const count=await page.evaluate(answer=>{
        const mic=window.mockMic.current
        mic.onspeechstart()
        mic.final(answer)
        if (mic.onspeechend) mic.onspeechend()
        return Number(document.querySelector('.progress').dataset.count)
      },spellings[code][a*b])
      assert.equal(count,i+1,locale+' '+a+' × '+b)
    }
    assert.equal(await starts(),3)
    assert.ok(await page.evaluate(locale=>window.mockMic.starts.every(s=>s.lang===locale),locale))
    assert.equal(await page.evaluate(()=>window.mockMic.current.aborted),true)
    console.log('Passed 55 simulated answers with quiet and stalled sessions',locale)
  } finally {await page.close()}
}

// Exercise a provider that shows a number but never sends the final result.
// Put two different pairs with the same product next to each other so a
// duplicate would cause a visible second advance, not just a wrong answer.
async function checkDroppedSpeech(browser,url,locale) {
  const page=await browser.newPage({viewport:{width:390,height:844},locale,
    timezoneId:locale==='en-US' ? 'America/New_York' : 'Asia/Jerusalem',
    hasTouch:true,isMobile:true,reducedMotion:'reduce',serviceWorkers:'block',
    userAgent:'Mozilla/5.0 (Linux; Android 14) Chrome/138.0.0.0 Mobile'})
  const game=newBoard(()=>.999)
  const deck=game.deck
  for(const [i,[a,b]] of [[10,4],[8,5],[7,6],[9,2],[6,3],[2,2],[6,4],[8,3],[7,4]].entries()) {
    const at=deck.findIndex(([x,y])=>x===a && y===b)
    assert.ok(at>=0)
    deck.splice(i,0,...deck.splice(at,1))
  }
  const words=spellings[locale.split('-')[0]]
  try {
    page.setDefaultTimeout(6500)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.clock.install()
    await page.addInitScript(simulateMicrophones,game)
    await page.goto(url)
    const button=page.locator('[data-action=mic]')
    await button.tap()
    await page.locator('#hands-free').check()
    await page.locator('dialog .primary').tap()
    await page.waitForFunction(()=>window.mockMic.starts.length===1)
    assert.equal(await page.evaluate(()=>window.mockMic.current.lang),locale)
    const count=async n=>assert.equal(await page.locator('.progress').getAttribute('data-count'),String(n))
    const state=async()=>page.evaluate(()=>[window.mockMic.starts.length,!!window.mockMic.current.aborted])
    const preview=async(n,ending='speech')=>{
      await page.evaluate(({word,ending})=>{
        const mic=window.mockMic.current
        mic.onspeechstart()
        mic.onresult({resultIndex:0,results:[Object.assign([{transcript:word}],{isFinal:false})]})
        if(ending==='speech') mic.onspeechend()
        if(ending==='empty') mic.onresult({resultIndex:0,results:[]})
        if(ending==='nomatch') mic.onnomatch()
        if(ending==='close') mic.onend()
      },{word:words[n],ending})
      await page.locator('.equation input[placeholder="'+n+'"]').waitFor()
    }
    // A revised or contradicted number during the grace window cancels it.
    await preview(40)
    await page.clock.runFor(300)
    await count(0)
    await page.evaluate(word=>window.mockMic.current.final(word,true),words[42])
    await page.clock.runFor(950)
    await count(0)
    await preview(40)
    await page.clock.runFor(900)
    await count(1)
    await page.evaluate(()=>window.mockMic.current.final('40',true))
    await count(1)
    await preview(40,'open')
    await page.evaluate(()=>window.mockMic.current.final('40',true))
    await count(2)
    await preview(42,'empty')
    await page.clock.runFor(900)
    await count(3)
    await page.evaluate(()=>{
      const mic=window.mockMic.current
      mic.final('42',true)
      mic.final('18')
    })
    await count(4)
    assert.deepEqual(await state(),[1,false],'No microphone cycling for recovered answers')
    await preview(18,'close')
    await page.clock.runFor(1100)
    await count(5)
    assert.deepEqual(await state(),[2,false])
    await preview(4)
    await button.tap({force:true})
    await page.clock.runFor(1100)
    await count(5)
    assert.equal(await button.getAttribute('aria-pressed'),'false')
    await button.tap()
    await preview(4)
    await page.evaluate(()=>window.mockMic.current.onerror({error:'aborted'}))
    await page.clock.runFor(1100)
    await count(5)
    assert.deepEqual(await state(),[3,false])
    await button.tap()
    await preview(4,'nomatch')
    await page.clock.runFor(900)
    await count(6)

    // Manual confirmation keeps the same microphone open, even if the
    // recognizer stays silent longer than the normal interim watchdog.
    await preview(24,'open')
    if(locale==='en-US') await page.keyboard.press('Enter')
    else await page.locator('[data-key=enter]').tap()
    await count(7)
    await page.clock.runFor(4000)
    assert.deepEqual(await state(),[4,false])
    assert.equal(await button.getAttribute('aria-pressed'),'true')
    await page.evaluate(()=>{
      const mic=window.mockMic.current
      mic.final('24',true)
      mic.repeatFinal()
    })
    await count(7)
    // A fresh utterance of the same number solves the next pair.
    await preview(24,'open')
    await page.evaluate(()=>window.mockMic.current.final('24',true))
    await count(8)
    // Explicit confirmation also submits an incorrect preview for feedback.
    await preview(20,'open')
    await page.locator('[data-key=enter]').tap()
    await page.locator('.entry.wrong').waitFor()
    await count(8)
    await preview(28)
    await page.locator('[data-key=enter]').tap()
    await page.clock.runFor(1000)
    await count(9)
    assert.deepEqual(await state(),[4,false])
    assert.equal(await page.locator('.entry.wrong').count(),0)
    assert.deepEqual(errors,[])
    console.log('Passed dropped finals, manual confirmation, repeat products and stop guards',locale)
  } finally {await page.close()}
}

async function checkMixedTouchInput(browser,url) {
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,
    locale:'he-IL',timezoneId:'Asia/Jerusalem',userAgent:'Mozilla/5.0 (Linux; Android 14) Chrome/138.0.0.0 Mobile'})
  try {
    page.setDefaultTimeout(5000)
    await page.route('**/*',route=>new URL(route.request().url()).origin===new URL(url).origin ? route.continue() : route.abort())
    const board=newBoard(()=>.999)
    const first=[70,80,90,100,1]
    const rank=pair=>{const index=first.indexOf(pair[0]*pair[1]);return index<0 ? first.length : index}
    board.deck.sort((a,b)=>rank(a)-rank(b))
    await page.addInitScript(simulateMicrophones,board)
    await page.addInitScript(()=>localStorage.setItem('multiply.v1.theme','cycle'))
    await page.goto(url)
    const mic=page.locator('[data-action=mic]')
    const count=async n=>page.locator('.progress[data-count="'+n+'"]').waitFor()
    const key=k=>page.locator('[data-key="'+k+'"]').tap()
    const field=page.locator('.equation input')
    await page.locator('html[data-theme=light]').waitFor()
    await mic.tap()
    await page.locator('#hands-free').check()
    await page.locator('dialog .primary').tap()
    await page.waitForFunction(()=>window.mockMic.starts.length===1)

    // Test the actual miss: no usable number, then tap and enter 70 manually.
    await page.evaluate(()=>window.mockMic.current.final('מילה לא ברורה'))
    await field.tap()
    await key(7)
    await page.evaluate(()=>{
      const mic=window.mockMic.current
      mic.onspeechstart()
      mic.onresult({resultIndex:mic.results.length,results:[...mic.results,
        Object.assign([{transcript:'שבעים'}],{isFinal:false})]})
    })
    assert.equal(await field.inputValue(),'7')
    await key(0)
    await key('enter')
    await count(1)
    await page.evaluate(()=>window.mockMic.current.final('שבעים'))
    await count(1)
    assert.equal(await field.getAttribute('aria-invalid'),'false','Late 70 must not be applied to the new question')
    await page.evaluate(()=>{
      const mic=window.mockMic.current
      mic.onspeechstart()
      mic.final('התשובה היא שמונים.')
    })
    await count(2)

    // A native input edit and a real Enter press work with the same mic session.
    await field.fill('90')
    await field.press('Enter')
    await count(3)
    assert.equal(await mic.getAttribute('aria-pressed'),'true')
    assert.deepEqual(await page.evaluate(()=>[window.mockMic.starts.length,!!window.mockMic.current.aborted]),[1,false])

    // Enqueue multiple keypad events without letting the browser paint a frame.
    // If a solve effect blocks the next question, this can't advance twice.
    const burst=await page.evaluate(async()=>{
      const tap=async k=>{document.querySelector('[data-key="'+k+'"]').click();await Promise.resolve()}
      await tap(1); await tap(0); await tap(0); await tap('enter')
      const anim=document.querySelector('td.fresh .product')
      const duration=anim && getComputedStyle(anim).animationDuration
      await tap(1); await tap('enter')
      return {duration,count:document.querySelector('.progress').dataset.count}
    })
    assert.deepEqual(burst,{duration:'0.25s',count:'5'})
    await mic.tap()
    await page.locator('[data-action=mic][aria-pressed=false]').waitFor()
    console.log('Passed Android-sized mixed input: missed 70, manual fallback, stale final, continued speech, native input and no animation wait')
  } finally {await page.close()}
}

export async function checkMicrophones(browser, url) {
  for(const locale of ['en-US','he-IL']) await checkDroppedSpeech(browser,url,locale)
  await checkVoice(browser, url, false)
  await checkVoice(browser, url, true)
  await checkMixedTouchInput(browser,url)
  await checkLongAndroidSession(browser, url)
  await checkRapidSpeech(browser,url)
  await finishByVoice(browser,url)
  for(const locale of ["he-IL","ko-KR","ar-EG"]) await checkLongSpeech(browser,url,locale)
}
