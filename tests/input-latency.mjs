import assert from 'node:assert/strict'
import {newBoard} from '../src/game.js'

export async function checkInputLatency(browser,url) {
  const page=await browser.newPage({
    viewport:{width:390,height:844},hasTouch:true,isMobile:true,locale:'he-IL',
    reducedMotion:'reduce',serviceWorkers:'block'
  })
  try {
    const now=new Date('2026-12-14T10:00:00Z')
    await page.clock.install({time:now})
    await page.clock.pauseAt(new Date(+now+1000))
    await page.addInitScript(board=>{
      localStorage.setItem('multiply.v1.board',JSON.stringify(board))
      localStorage.setItem('multiply.v1.sound','off')
    },newBoard(()=>.999))
    await page.goto(url)
    const question=page.locator('.equation')
    const input=question.locator('input')
    const key=n=>page.locator(`[data-key="${n}"]`)
    const progress=page.locator('.progress')
    await question.waitFor()
    assert.equal(await question.getAttribute('data-a'),'1')
    const mark=await page.evaluate(()=>performance.now())
    await page.keyboard.type('1')
    await page.keyboard.press('Enter')
    // The clock is frozen. This can only pass if the next question can be
    // answered without waiting for any feedback or animation timeout.
    assert.equal(await question.getAttribute('data-a'),'2','next question must appear in the same input turn')
    assert.equal(await input.getAttribute('readonly'),null)
    assert.ok(await key(2).isEnabled())
    assert.equal(await page.locator('.level-button').count(),0)
    assert.equal(await progress.getAttribute('data-count'),'1')
    assert.equal(await page.locator('td.fresh[data-row="1"][data-col="1"]').count(),1)
    await key(2).tap({force:true})
    await key('enter').tap({force:true})
    assert.equal(await question.getAttribute('data-a'),'3')
    assert.equal(await progress.getAttribute('data-count'),'2')
    assert.equal(await page.locator('td.fresh').count(),2,'mirror and solved square still light up')
    assert.equal(await page.evaluate(()=>performance.now()),mark)
    // Wrong answers are not accepted or converted into an advance.
    await key(8).tap({force:true})
    await key('enter').tap({force:true})
    assert.equal(await progress.getAttribute('data-count'),'2')
    assert.equal(await question.getAttribute('data-a'),'3')
    assert.equal(await input.getAttribute('aria-invalid'),'true')
    console.log('Passed immediate physical keyboard and Android-emulated keypad entry during the answer bloom')
  } finally {await page.close()}
}

export async function checkSingleVoiceLatency(browser,url) {
  const page=await browser.newPage({
    viewport:{width:390,height:844},hasTouch:true,isMobile:true,locale:'he-IL',
    userAgent:'Mozilla/5.0 (Linux; Android 14) Chrome/138.0.0.0 Mobile',serviceWorkers:'block'
  })
  try {
    const now=new Date('2026-12-14T10:00:00Z')
    await page.clock.install({time:now})
    await page.clock.pauseAt(new Date(+now+1000))
    const board=newBoard(()=>.999)
    const index=board.deck.findIndex(([a,b])=>a*b===42)
    board.deck.unshift(...board.deck.splice(index,1))
    await page.addInitScript(game=>{
      localStorage.setItem('multiply.v1.board',JSON.stringify(game))
      localStorage.setItem('multiply.v1.sound','off')
      window.SpeechRecognition=window.webkitSpeechRecognition=class {
        start() {window.recognizer=this; this.onstart?.()}
        abort() {this.aborted=true}
      }
      window.deliverSpeech=(transcript,isFinal)=>{
        const result=Object.assign([{transcript}],{isFinal})
        window.recognizer.onresult?.({resultIndex:0,results:[result]})
      }
    },board)
    await page.goto(url)
    const mic=page.locator('[data-action=mic]')
    const progress=page.locator('.progress')
    const input=page.locator('.equation input')
    await mic.tap({force:true})
    await page.locator('dialog[open] .primary').tap({force:true})
    await page.waitForFunction(()=>!!window.recognizer)
    assert.deepEqual(await page.evaluate(()=>({
      continuous:window.recognizer.continuous,
      interim:window.recognizer.interimResults,
      language:window.recognizer.lang
    })),{continuous:false,interim:true,language:'he-IL'})
    // "Four" may still become "forty-two". Show interim feedback without
    // guessing the result, scoring, or restarting the mic.
    await page.evaluate(()=>window.deliverSpeech('ארבע',false))
    await page.locator('.equation input[placeholder="4"]').waitFor()
    assert.equal(await progress.getAttribute('data-count'),'0')
    assert.equal(await mic.getAttribute('aria-pressed'),'true')
    await page.evaluate(()=>{
      window.deliverSpeech('ארבעים ושתיים',true)
      window.deliverSpeech('ארבעים ושתיים',true)
    })
    await page.locator('.progress[data-count="1"]').waitFor({state:'attached'})
    assert.equal(await input.getAttribute('placeholder'),'?','The next question should replace the speech preview')
    assert.equal(await input.inputValue(),'')
    assert.equal(await mic.getAttribute('aria-pressed'),'false')
    assert.ok(await page.locator('[data-key="1"]').isEnabled())

    // Switch from digits to the already configured mic while the previous
    // answer is still blooming and no clock time can elapse.
    const mark=await page.evaluate(()=>performance.now())
    await page.keyboard.type('1')
    await page.keyboard.press('Enter')
    assert.equal(await progress.getAttribute('data-count'),'2')
    assert.ok(await mic.isEnabled())
    await mic.tap({force:true})
    assert.equal(await mic.getAttribute('aria-pressed'),'true')
    await page.evaluate(()=>window.deliverSpeech('שתיים',true))
    assert.equal(await progress.getAttribute('data-count'),'3')
    assert.equal(await page.evaluate(()=>performance.now()),mark)
    // Even if the recognizer gives no boundary event, a player can confirm
    // the current preview with the visible check mark or physical Enter.
    for(const [key,word,n] of [['tap','שלוש',3],['enter','ארבע',4]]) {
      await mic.tap({force:true})
      await page.evaluate(value=>{
        window.deliverSpeech(value,false)
        window.lateResult=window.recognizer.onresult
      },word)
      await page.locator('.equation input[placeholder="'+n+'"]').waitFor()
      const check=page.locator('[data-key=enter]')
      assert.ok(await check.isEnabled())
      if(key==='tap') await check.tap({force:true})
      else await page.keyboard.press('Enter')
      await page.evaluate(transcript=>window.lateResult({results:[Object.assign([{transcript}],{isFinal:true})]}),word)
      assert.equal(await progress.getAttribute('data-count'),String(n+1))
      assert.equal(await mic.getAttribute('aria-pressed'),'false')
      assert.equal(await page.locator('.entry.wrong').count(),0)
    }
    // A cleanly ended single-answer recognizer may omit its final entirely.
    await mic.tap({force:true})
    await page.evaluate(()=>{
      window.deliverSpeech('חמש',false)
      window.recognizer.onend()
    })
    await page.clock.runFor(900)
    assert.equal(await progress.getAttribute('data-count'),'6')
    assert.equal(await mic.getAttribute('aria-pressed'),'false')
    console.log('Passed Hebrew preview, manual confirmation, missing and delayed finals, and keyboard-to-mic handoff')
  } finally {await page.close()}
}
