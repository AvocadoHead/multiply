import assert from 'node:assert/strict'
import {newBoard,newPractice,expandBoard} from '../src/game.js'

function completed(game) {
  return {...game,times:game.deck.map(()=>1200)}
}

export async function checkReplay(browser,url) {
  const classic=completed(newBoard(()=>.999))
  const last={...classic,times:classic.times.slice(1)}
  const cases=[
    ['classic',390,844,classic],
    ['short',320,640,completed(newPractice(1,5))],
    ['glow',390,844,last],
    ['mid',1440,900,last],
    ['preview',390,844,last],
    ['large',844,390,completed(expandBoard(classic))],
    ['reduced',320,640,classic]
  ]
  for(const [kind,width,height,game] of cases) {
    const touch=width<900
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,
      reducedMotion:kind==='reduced'?'reduce':'no-preference',serviceWorkers:'block',locale:'he-IL'})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(15000)
    try {
      const key=kind==='large'?'board100':kind==='short'?'board.1-5':'board'
      await page.addInitScript(({game,classic,key,kind})=>{
        const set=(k,val)=>localStorage.setItem('multiply.v1.'+k,val)
        set('sound','off')
        set('theme',kind==='classic'?'dark':'light')
        set('level',kind==='large'?'100':kind==='short'?'1-5':'10')
        if(kind==='large') set('board',JSON.stringify(classic))
        set(key,JSON.stringify(game))
      },{game,classic,key,kind})
      await page.goto(url)
      const paper=page.locator('.paper-stack')
      const again=page.locator('.play-again')
      const shot=async step=>{
        if(process.env.SCREENSHOTS==='1') await page.screenshot({path:'.review/replay-'+kind+'-'+step+'.png'})
      }
      if(game===last) {
        await page.locator('.equation input').fill('100')
        await page.keyboard.press('Enter')
        await page.locator('.celebrate').waitFor()
      }
      if(kind==='mid'||kind==='preview') {
        await page.locator('.unfolding').waitFor()
        if(kind==='preview') await page.locator('.unfolding').waitFor({state:'detached'})
        else await page.locator('.origin').evaluate(el=>{
          // Interrupt the zoom before it reaches the large grid.
          for(const a of el.parentElement.getAnimations({subtree:true})) {
            if(['open-grid','fold-grid','show-axes'].includes(a.animationName)) {a.pause();a.currentTime=1050}
          }
        })
      }
      await again.waitFor()
      await page.evaluate(()=>document.fonts.ready)
      const initial=await paper.boundingBox()
      if(kind==='mid'||kind==='preview') {
        const frame=await page.evaluate(async()=>{
          const grid=document.querySelector('.large-grid')
          const state=()=>grid.getBoundingClientRect().width
          const start=state()
          document.querySelector('.play-again').click()
          await Promise.resolve()
          return [start,state(),document.querySelector('main').dataset.replay]
        })
        assert.equal(frame[2],'return')
        assert.ok(Math.abs(frame[0]-frame[1])<1,'First frame jumped by '+(frame[1]-frame[0]))
      } else if(kind==='large') {
        await page.locator('[data-action=restart]').tap()
        await page.locator('[data-action=same-ready]').tap()
      } else if(touch) await again.tap()
      else await again.click()
      if(kind!=='reduced') {
        await page.locator('main[data-replay=erase]').waitFor()
        const sampled=await page.evaluate(small=>{
          const main=document.querySelector('main')
          const items=main.getAnimations({subtree:true}).filter(a=>a.effect.target.matches('td .product,.large-grid > .large-map') && !a.animationName && !a.transitionProperty)
          for(const a of items) {a.pause();a.currentTime=540}
          const alpha=(r,c)=>Number(getComputedStyle(main.querySelector('td[data-row="'+r+'"][data-col="'+c+'"] .product')).opacity)
          const map=!main.querySelector('.replay-corner') && main.querySelector('.large-grid > .large-map')
          const end=small?5:10, mid=small?3:5
          return map ? {mask:getComputedStyle(map).maskImage} :
            [items.length,alpha(1,1),alpha(end,end),alpha(1,end),alpha(end,1),alpha(mid,mid),alpha(1,mid)]
        },kind==='short')
        if(kind==='large') {
          assert.match(sampled.mask,/radial-gradient/)
          assert.notEqual(sampled.mask,'none')
        } else {
          assert.deepEqual(sampled.slice(0,6),[kind==='short'?25:100,0,0,0,0,1])
          assert.ok(sampled[6]>0 && sampled[6]<1,'The edge halfway along a side must follow the corners')
        }
        assert.deepEqual(await paper.boundingBox(),initial,'The paper moved during replay')
        await shot('middle')
        await page.keyboard.press('8')
        await page.evaluate(()=>{
          for(const a of document.querySelector('main').getAnimations({subtree:true}))
            if(a.playState==='paused' && !a.animationName && !a.transitionProperty) a.play()
        })
      } else assert.equal(await page.locator('[data-replay]').count(),0)
      const start=page.locator('[data-action=start-ready]')
      await start.waitFor()
      assert.equal(await page.locator('.equation').count(),0)
      assert.deepEqual(await paper.boundingBox(),initial,'The paper moved on the new question')
      assert.equal(await page.locator('.enso').getAttribute('data-filled'),'0')
      const fresh=await page.evaluate(k=>JSON.parse(localStorage.getItem('multiply.v1.'+k)),kind==='large'?key:'board')
      assert.deepEqual(fresh.times,[])
      assert.equal(fresh.elapsed,0,'The wipe should not cost playing time')
      await start.click()
      await page.locator('.equation').waitFor()
      assert.equal(await page.locator('.equation input').inputValue(),'')
      assert.deepEqual(errors,[])
      console.log('Passed circular restart',kind,width,height)
    } finally {await page.close()}
  }
}
