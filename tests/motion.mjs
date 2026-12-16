import assert from 'node:assert/strict'
import {newBoard} from '../src/game.js'

// Seek the paper and ink together, independent of rendering speed or frame rate.
function inspectSurface(camera) {
  const layers = ['table','.stock-plane'].map(selector => camera.querySelector(selector))
  const drifts = layers.map(layer => {
    const animations = layer.getAnimations()
    for (const animation of animations) if (animation.transitionProperty === 'transform') animation.finish()
    return animations.find(a => a.animationName === 'board-drift')
  })
  if (drifts.some(animation => !animation)) return ['Missing paper or ink drift']
  const tracking = camera.hasAttribute('data-aim')
  const issues = [], frames = drifts[0].effect.getKeyframes()
  for (const key of ['rotate','translate']) {
    if (new Set(frames.map(frame => frame[key])).size < 2) issues.push(`No drift in ${key}`)
  }
  for (const {computedOffset} of frames) {
    for (const animation of drifts) {
      animation.pause()
      const {delay,duration} = animation.effect.getTiming()
      animation.currentTime = delay + duration * (1 + computedOffset)
    }
    const [ink, paper] = layers.map(layer => getComputedStyle(layer))
    for (const key of ['transform','rotate','translate']) {
      if (ink[key] !== paper[key]) issues.push(`Unsynced ${key} at ${computedOffset}`)
    }
    const subjects=tracking ? [...camera.querySelectorAll('td.target, td.mirror')] : layers.slice(0,1)
    const header=document.querySelector('.masthead').getBoundingClientRect()
    const entry=document.querySelector('.entry').getBoundingClientRect()
    const board=camera.parentElement.getBoundingClientRect()
    for(const el of subjects) {
      const rect=el.getBoundingClientRect()
      if (rect.left < -1 || rect.right > innerWidth + 1 || rect.top < header.bottom - 1 || rect.bottom > innerHeight + 1 ||
          (tracking && (rect.left < board.left-1 || rect.right > board.right+1 || rect.top<board.top-10 || rect.bottom>board.bottom+10)))
        issues.push(`Clipped subject at ${computedOffset}: ${JSON.stringify(rect)}`)
    }
  }
  return issues
}

// Finish just the camera transform, leaving the ink and drift independent.
function settle(camera) {
  const travel=camera.getAnimations().find(a=>a.transitionProperty==='transform')
  travel?.finish()
  const {width}=camera.getBoundingClientRect()
  return {scale:width/camera.clientWidth, aim:camera.dataset.aim, duration:parseFloat(getComputedStyle(camera).transitionDuration)*1000}
}

export async function checkMotion(browser, url) {
  const board = newBoard(() => 0.999)
  // Start at 1×1, then light up the opposite corners at 10×1 and 1×10.
  const [mirror] = board.deck.splice(9, 1)
  board.deck.splice(1, 0, mirror)
  for (const [width,height] of [[390,844],[320,640],[844,390],[1440,900]]) {
    const mobile = width < 600
    const page = await browser.newPage({viewport:{width,height}, isMobile:mobile, hasTouch:mobile,
      locale:'en-US', reducedMotion:'no-preference', serviceWorkers:'block'})
    try {
      page.setDefaultTimeout(5000)
      const start=new Date('2026-12-14T10:00:00Z')
      await page.clock.install({time:start})
      await page.clock.pauseAt(new Date(+start+10000))
      await page.addInitScript(game => {
        localStorage.setItem('multiply.v1.board',JSON.stringify(game))
        localStorage.setItem('multiply.v1.theme','light')
        localStorage.setItem('multiply.v1.sound','off')
        // A fit preference from an older release must not disable the new camera.
        localStorage.setItem('multiply.v1.follow','false')
      }, board)
      assert.ok((await page.goto(url)).ok())
      const camera = page.locator('.paper-stack > .board-camera')
      assert.equal(await page.locator('[data-action=follow]').count(),0)
      const fresh = camera.locator('td.fresh').first()
      async function solve(index) {
        const [a,b] = board.deck[index]
        await page.locator(`.equation[data-a="${a}"][data-b="${b}"]`).waitFor()
        if (mobile) {
          for (const digit of String(a*b)) await page.locator(`[data-key="${digit}"]`).tap()
          await page.locator('[data-key=enter]').tap()
        } else {
          await page.keyboard.type(String(a*b))
          await page.keyboard.press('Enter')
        }
        await fresh.waitFor({state:'attached'})
        // The simulated clock is frozen. While the solved pair still glows,
        // the next question must already accept input at every screen size.
        const [nextA,nextB]=board.deck[index+1]
        assert.equal(await page.locator(`.equation[data-a="${nextA}"][data-b="${nextB}"] input:read-write`).count(),1)
      }
      await camera.waitFor()
      await page.evaluate(() => document.fonts.ready)
      await page.clock.fastForward(180)
      const opening=await camera.evaluate(settle)
      assert.ok(opening.scale>2 && opening.aim==='1-1','Zoom into the first question')
      const typing=()=>page.locator('.entry input').boundingBox()
      const fixed=await typing()
      assert.deepEqual(await camera.evaluate(inspectSurface),[])
      for (let turn = 0; turn < 4; turn++) {
        if (turn === 3) await page.emulateMedia({reducedMotion:'reduce'})
        await solve(turn)
        const frame=await camera.evaluate(settle)
        assert.equal(await camera.locator('td.fresh').count(),turn===0?1:2)
        assert.equal(frame.aim,undefined)
        assert.ok(Math.abs(frame.scale-1)<.01,'Pull back on a correct answer')
        if(turn<2) {
          assert.ok(frame.duration>=600 && frame.duration<=740)
          assert.deepEqual(await camera.evaluate(inspectSurface), [], `Solution at ${width}px`)
        }
        assert.deepEqual(await typing(),fixed)
        const hold=turn===1 ? 70 : 710
        await page.clock.fastForward(hold)
        const rest=await camera.evaluate(settle)
        assert.ok(Math.abs(rest.scale-1)<.01 && !rest.aim,'The camera must linger on the full board')
        await page.clock.fastForward(870-hold)
        // Touch gets a brief flash without keeping the previous question lit.
        assert.equal(await camera.locator('td.fresh').count()>0,!mobile)
        const next=await camera.evaluate(settle)
        if(turn<2) {
          assert.equal(next.aim,board.deck[turn+1].join('-'))
          // Adjacent pairs can zoom in. Opposite corners must stay at full size.
          if(turn===0) assert.ok(Math.abs(next.scale-1)<.01)
          else assert.ok(next.scale>1.35)
          assert.ok(next.duration>=1300 && next.duration<1600)
          assert.deepEqual(await camera.evaluate(inspectSurface), [], `Question at ${width}px`)
        }
        if(turn===3) assert.equal(next.aim,undefined)
        await page.clock.fastForward(280)
        await fresh.waitFor({state:'detached'})
        if(turn===1 || turn===2) {
          await page.locator('[data-action=study]').click()
          assert.ok(Math.abs((await camera.evaluate(settle)).scale-1)<.01)
          assert.deepEqual(await camera.evaluate(inspectSurface),[])
          await page.locator('[data-action=study]').click()
          await page.clock.fastForward(180)
          assert.ok((await camera.evaluate(settle)).scale>1.35)
        }
      }
      console.log(`Passed board drift, focus and zoom cancellation at ${width}×${height}`)
    } finally {
      await page.close()
    }
  }
}
