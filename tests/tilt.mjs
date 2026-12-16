import assert from 'node:assert/strict'
import {newBoard} from '../src/game.js'

// Seek both directions of the real CSS transitions at a fixed point in
// the camera move. A layout change or drift restarting would move a corner
// in the very first frame, before the perspective has begun to ease.
async function testTilt() {
  const button=document.querySelector('[data-action=tilt]')
  const sheet=document.querySelector('.paper-stack')
  const camera=sheet.querySelector('.board-camera')
  const table=sheet.querySelector('table')
  const stock=sheet.querySelector('.stock-plane')
  const point=()=>{
    const corner=sheet.querySelector('td[data-row="1"][data-col="1"]').getBoundingClientRect()
    return {x:corner.x,y:corner.y}
  }
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
  const moves=e=>e.getAnimations().filter(a=>a.transitionProperty==='transform'||a.transitionProperty==='--sway')
  const read=()=>parseFloat(getComputedStyle(sheet).getPropertyValue('--sway'))
  const drift=[table,stock].map(el=>el.getAnimations().find(a=>a.animationName==='board-drift'))
  for(const a of drift) {a.pause();a.currentTime=3000}
  for(const layer of [sheet,table,stock]) for(const t of moves(layer)) t.finish()
  const tracking=moves(camera)[0]
  if(!tracking) throw new Error('Missing zoom animation')
  tracking.pause()
  // Check the painted width, not just the camera destination.
  const sample=ms=>{
    tracking.currentTime=ms
    return camera.getBoundingClientRect().width/sheet.getBoundingClientRect().width
  }
  const approach=[0,180,470,880].map(sample)
  const checks=[]
  for(const on of [false,true]) {
    const original=point()
    button.click()
    await Promise.resolve()
    const start=point()
    const traveling=[sheet,table,stock].flatMap(moves)
    for(const a of traveling) a.pause()
    const frames=[]
    for(const fraction of [0,.02,.25,.5,.75,.98,1]) {
      for(const a of traveling) a.currentTime=a.effect.getTiming().duration*fraction
      const ink=getComputedStyle(table),fibre=getComputedStyle(stock)
      frames.push({sway:read(),at:point(),aligned:ink.transform===fibre.transform && ink.rotate===fibre.rotate && ink.translate===fibre.translate})
    }
    for(const a of traveling) a.finish()
    checks.push({on,initial:distance(start,original),early:distance(frames[1].at,original),
      late:distance(frames.at(-2).at,point()),total:distance(point(),original),
      duration:traveling.map(a=>a.effect.getTiming().duration),frames})
  }
  return {checks,approach}
}

export async function checkTilt(browser,url) {
  for(const [width,height] of [[390,844],[1440,900]]) {
    const page=await browser.newPage({viewport:{width,height},isMobile:width===390,hasTouch:width===390,locale:'he-IL',reducedMotion:'no-preference'})
    try {
      page.setDefaultTimeout(8000)
      const game=newBoard(()=>.99999)
      const ix=game.deck.findIndex(([a,b])=>a===7&&b===6)
      game.deck[ix]=game.deck[0]
      game.deck[0]=[6,7]
      await page.addInitScript(g=>{
        localStorage.setItem('multiply.v1.theme','light')
        localStorage.setItem('multiply.v1.sound','off')
        localStorage.setItem('multiply.v1.board',JSON.stringify(g))
      },game)
      await page.goto(url)
      await page.locator('.board-camera[data-aim="6-7"]').waitFor()
      assert.equal(await page.locator('td.mirror .array-mark circle').count(),42)
      await page.locator('[data-action=theme]').click()
      const {checks,approach}=await page.evaluate(testTilt)
      assert.ok(Math.abs(approach[0]-1)<.01 && approach[1]>1 && approach[1]<1.18)
      assert.ok(approach[2]>1.3 && approach[2]<approach[3] && approach[3]>1.8)
      console.log(width+'px actual zoom at 0/180/470/880 ms: '+approach.map(n=>n.toFixed(2)).join('/'))
      for(const c of checks) {
        assert.equal(c.duration.length,3,JSON.stringify(c))
        assert.ok(c.duration.every(d=>d>1200))
        assert.ok(c.initial<.5 && c.early<1 && c.late<1 && c.total>3,JSON.stringify(c))
        assert.ok(c.frames.every(f=>f.aligned),'The grain must stay aligned with the ink')
        assert.equal(c.frames.at(-1).sway,Number(c.on))
        assert.ok(c.frames[3].sway>0 && c.frames[3].sway<1)
      }
      console.log('Passed tilt both ways during zoom at '+width+'px, initial shifts '+checks.map(c=>c.initial.toFixed(2)).join('/')+'px')
    } finally {await page.close()}
  }
}
