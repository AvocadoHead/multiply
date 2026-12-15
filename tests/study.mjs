import assert from 'node:assert/strict'
import {newBoard} from '../src/game.js'

function seed({board,theme}) {
  const settings={board:JSON.stringify(board),theme,sound:'off',answers:'true'}
  for(const [name,value] of Object.entries(settings))
    if(localStorage.getItem('multiply.v1.'+name)===null) localStorage.setItem('multiply.v1.'+name,value)
  // Observe the real Web Audio schedule with the destination disconnected.
  window.notes=[]
  const start=OscillatorNode.prototype.start
  OscillatorNode.prototype.start=function(at) {
    window.notes.push(at)
    return start.call(this,at)
  }
  const connect=AudioNode.prototype.connect
  AudioNode.prototype.connect=function(dest,...options) {
    if(dest instanceof AudioDestinationNode) return dest
    return connect.call(this,dest,...options)
  }
}

async function capture(page,title) {
  if(process.env.SCREENSHOTS==='1') await page.screenshot({path:'.review/'+title+'.png'})
}

async function gestures(page,width) {
  const stage=page.locator('.paper-stack')
  const waitZoom=condition=>page.waitForFunction(condition)
  const box=await stage.boundingBox()
  const x=Math.round(box.x+box.width/2),y=Math.round(box.y+box.height/2)
  const zoomed=()=>Number(document.querySelector('.paper-stack').dataset.zoom)>1
  const fitted=()=>Number(document.querySelector('.paper-stack').dataset.zoom)===1
  if(width===1440) {
    // Exercise a wheel takeover after the automatic first close-up, even
    // when font and page loads take less time than the first camera cue.
    await stage.locator('.board-camera[data-aim]').waitFor()
    const automatic=Number(await stage.locator('.board-camera').getAttribute('data-scale'))
    assert.ok(automatic>1)
    await page.mouse.move(x,y)
    await page.mouse.wheel(0,-100)
    await waitZoom(zoomed)
    const close=Number(await stage.getAttribute('data-zoom'))
    assert.ok(close>automatic && close<=2.4)
    await page.mouse.wheel(0,220)
    await page.waitForFunction(prev=>Number(document.querySelector('.paper-stack').dataset.zoom)<prev,close)
    await page.mouse.wheel(0,220)
    await waitZoom(fitted)
    // The camera must stay fitted for this question until another gesture.
    await page.mouse.wheel(0,-100)
    await waitZoom(zoomed)
    assert.ok(Number(await stage.getAttribute('data-zoom'))<automatic)
    await page.mouse.wheel(0,220)
    await waitZoom(fitted)
    await page.mouse.click(x,y)
    await page.locator('.study-mode .paper-stack[data-zoom="1"]').waitFor()
    await page.mouse.wheel(0,-100)
    await waitZoom(zoomed)
    await page.keyboard.press('Escape')
    await waitZoom(fitted)
    await page.keyboard.press('Escape')
    await page.locator('.equation').waitFor()
    await page.keyboard.press('Space')
    await page.locator('.study-mode').waitFor()
    await page.keyboard.press('Space')
  } else {
    const cdp=await page.context().newCDPSession(page)
    const pinch=(type,r)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:r?[{x:x-r,y,id:1},{x:x+r,y,id:2}]:[]})
    await pinch('touchStart',38)
    for(let r=42;r<=72;r+=6) await pinch('touchMove',r)
    await waitZoom(zoomed)
    await pinch('touchEnd')
    await cdp.detach()
    assert.equal(await page.locator('.study-mode').count(),0)
    await page.keyboard.press('Escape')
    await waitZoom(fitted)
    await page.touchscreen.tap(x,y)
    await page.locator('.study-mode').waitFor()
    await page.locator('[data-action=study]').tap()
  }
  await page.locator('.equation').waitFor()
  await stage.locator('.board-camera[data-aim]').waitFor()
  const before=Number(await stage.locator('.board-camera').getAttribute('data-scale'))
  await page.keyboard.press('=')
  assert.equal(Number(await stage.getAttribute('data-zoom')),Math.round((before+.25)*100)/100)
  await page.keyboard.press('-')
  assert.equal(Number(await stage.getAttribute('data-zoom')),before)
  if(before>1) await page.keyboard.press('Escape')
  await waitZoom(fitted)
}

async function explore(page,width) {
  const tool=name=>page.locator('[data-action="'+name+'"]')
  const data=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('multiply.v1.board')))
  const surface=page.locator('.paper-stack.study')
  const camera=surface.locator('.board-camera')
  // Pick the cell's coordinates after the pullback. The small continuous
  // drift is on the paper itself and never needs to stop.
  const settled=()=>camera.evaluate(el=>Promise.all(el.getAnimations()
    .filter(a=>a.transitionProperty==='transform').map(a=>a.finished.then(()=>true))))
  const zoom=async()=>Number(await surface.getAttribute('data-zoom'))
  await page.keyboard.type('1')
  await tool('study').click()
  await surface.waitFor()
  const original=await data()
  assert.equal(await surface.locator('.product,.peek').count(),0)
  assert.equal(await page.locator('.summary,.target,.fresh').count(),0)
  assert.equal(await page.locator('.answers[inert]').count(),1)
  await tool('reveal').click()
  assert.equal(await surface.locator('.peek').count(),100)
  assert.equal(await surface.locator('td[data-filled=true]').count(),0)
  await page.evaluate(()=>document.fonts.ready)
  await settled()
  await capture(page,'study-'+width)
  assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.study-tools,.zoom-tools,.masthead h1,nav button')]
    .filter(element=>{
      const r=element.getBoundingClientRect()
      return r.top < -1 || r.bottom > innerHeight+1 || r.left < -1 || r.right > innerWidth+1
    }).map(e=>e.className)),[])
  const target=surface.locator('td[data-row="6"][data-col="7"]')
  if(width===390) await target.tap({force:true})
  else await target.click({force:true})
  assert.equal(await zoom(),2)
  const factors=page.locator('.studied-pair select')
  assert.deepEqual(await factors.evaluateAll(els=>els.map(el=>el.value)),['6','7'])
  assert.equal(await page.locator('.studied-pair strong').innerText(),'42')
  assert.equal(await surface.locator('td[aria-current=true] .peek').innerText(),'42')
  assert.equal(await surface.getAttribute('data-reveal'),'true')
  await settled()
  await capture(page,'detail-'+width)
  const rect=await surface.boundingBox()
  const before=await target.boundingBox()
  assert.ok(Math.abs(before.x+before.width/2-rect.x-rect.width/2)<rect.width*.1)
  assert.ok(Math.abs(before.y+before.height/2-rect.y-rect.height/2)<rect.height*.1)
  const x=rect.x+rect.width/2,y=rect.y+rect.height/2
  const transform=()=>camera.evaluate(e=>e.style.getPropertyValue('--travel'))
  const first=await transform()
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x+60,y-40,{steps:6})
  await page.mouse.up()
  const after=await transform()
  assert.notEqual(after,first)
  await surface.focus()
  await page.keyboard.press('ArrowRight')
  assert.notEqual(await transform(),after)
  await tool('zoom-in').click()
  assert.equal(await zoom(),2.25)
  await tool('zoom-out').click()
  assert.equal(await zoom(),2)
  await page.locator('.zoom-tools input').press('End')
  assert.equal(await zoom(),3)
  await factors.nth(0).selectOption('1')
  await factors.nth(1).selectOption('10')
  await surface.locator('td.inspected[data-row="1"][data-col="10"]').waitFor()
  await tool('swap').click()
  await surface.locator('td.inspected[data-row="10"][data-col="1"]').waitFor()
  assert.equal(await page.locator('.studied-pair strong').innerText(),'10')
  assert.equal(await surface.locator('.mirror .peek').innerText(),'10')
  await surface.press('ArrowRight')
  await surface.locator('td.inspected[data-row="10"][data-col="2"]').waitFor()
  assert.equal(await page.locator('.studied-pair strong').innerText(),'20')
  await tool('fit').click()
  assert.equal(await zoom(),1)
  assert.equal(await page.locator('.studied-pair,.inspected').count(),0)
  await page.keyboard.type('987')
  await page.clock.fastForward(30000)
  await tool('study').click()
  await page.locator('.equation').waitFor()
  const restored=await data()
  assert.deepEqual(restored.deck,original.deck)
  assert.deepEqual(restored.times,original.times)
  assert.ok(restored.elapsed-original.elapsed < 1000,'Study counted as practice time')
  assert.equal(await page.locator('.equation input').inputValue(),'1')
  assert.equal(await page.locator('.product').count(),0)
  assert.deepEqual(await page.evaluate(()=>window.notes),[])
}

async function sounds(page,width) {
  const clock=page.locator('[data-action=clock]')
  const mute=page.locator('[data-action=mute]')
  const level=page.locator('.level input')
  const answers=page.locator('.answer-sounds input')
  const notes=()=>page.evaluate(()=>window.notes)
  async function answer(n) {
    await page.locator('.equation input').fill(String(n))
    await page.keyboard.press('Enter')
  }
  await clock.click()
  await capture(page,'volume-'+width)
  assert.equal(await level.inputValue(),'45')
  assert.ok(await answers.isChecked())
  await level.press('End')
  await level.press('ArrowLeft')
  await mute.click()
  assert.equal(await level.inputValue(),'0')
  await clock.click()
  await answer(1)
  await page.locator('.entry.right').waitFor()
  await page.clock.fastForward(1100)
  assert.deepEqual(await notes(),[])
  await page.reload()
  await clock.click()
  assert.equal(await mute.getAttribute('aria-pressed'),'true')
  await mute.click()
  assert.equal(await level.inputValue(),'99')
  await answers.uncheck()
  await page.reload()
  await clock.click()
  assert.equal(await level.inputValue(),'99')
  assert.equal(await answers.isChecked(),false)
  await clock.click()
  await answer(2)
  await page.locator('.entry.right').waitFor()
  await page.clock.fastForward(1100)
  assert.deepEqual(await notes(),[])
  await clock.click()
  await answers.check()
  await clock.click()
  await page.reload()
  await answer(7)
  await page.locator('.entry.wrong').waitFor()
  assert.deepEqual(await notes(),[])
  await answer(3)
  await page.locator('.entry.right').waitFor()
  await page.waitForFunction(()=>window.notes.length>0)
  assert.equal((await notes()).length,2,'One note with a soft harmonic')
  const board=newBoard(()=>.999)
  board.times=Array(54).fill(1000)
  await page.evaluate(game=>localStorage.setItem('multiply.v1.board',JSON.stringify(game)),board)
  await page.reload()
  await answer(100)
  await page.waitForFunction(()=>window.notes.length>0)
  const starts=[...new Set(await notes())]
  assert.equal(starts.length,4)
  assert.deepEqual(starts.map(t=>Math.round((t-starts[0])*1000)),[0,210,430,730])
  await page.clock.fastForward(1200)
  await page.locator('.summary').waitFor()
  await page.reload()
  await page.locator('.summary').waitFor()
  await page.locator('[data-action=study]').click()
  await page.locator('[data-action=study]').click()
  await page.locator('.summary').waitFor()
  assert.deepEqual(await notes(),[],'No finish melody on restore')
  await page.locator('.play-again').click()
  await clock.click()
  const music=page.locator('[data-action=music]')
  assert.equal(await music.isChecked(),false)
  await music.check()
  await page.waitForFunction(()=>window.notes.length>=4)
  await clock.click()
  await page.locator('[data-action=study]').click()
  const quiet=(await notes()).length
  await page.locator('[data-action=study]').click()
  await page.waitForFunction(n=>window.notes.length>=n+4,quiet)
  await page.reload()
  await clock.click()
  assert.ok(await music.isChecked())
  await music.uncheck()
  await page.reload()
  await clock.click()
  assert.equal(await music.isChecked(),false)
}

export async function checkStudy(browser,url) {
  for(const [width,height] of [[390,844],[320,640],[844,390],[1440,900]]) {
    const mobile=width<900
    const page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,
      locale:width===390?'he-IL':'en-US',timezoneId:width===390?'Asia/Jerusalem':'America/New_York',
      reducedMotion:width===320?'reduce':'no-preference',serviceWorkers:'block'})
    try {
      const errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      page.setDefaultTimeout(5500)
      await page.clock.install()
      await page.addInitScript(seed,{board:newBoard(()=>.999),theme:width===390?'dark':'light'})
      assert.ok((await page.goto(url)).ok())
      await page.locator('.equation').waitFor()
      if(width===1440 || width===390) await gestures(page,width)
      await explore(page,width)
      if(width===390 || width===1440) await sounds(page,width)
      assert.deepEqual(errors,[])
      console.log('Passed study, zoom and practice restoration at '+width+'×'+height+
        (width===390 || width===1440?' including volume, mute and finish melody':''))
    } finally {await page.close()}
  }
}
