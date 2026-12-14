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
    const subject=tracking
      ? camera.querySelector('td[data-row="'+camera.dataset.aim.split('-')[0]+'"][data-col="'+camera.dataset.aim.split('-')[1]+'"]')
      : layers[0]
    const rect = subject.getBoundingClientRect()
    const header = document.querySelector('.masthead').getBoundingClientRect()
    const entry=document.querySelector('.entry').getBoundingClientRect()
    const board=camera.parentElement.getBoundingClientRect()
    if (rect.left < -1 || rect.right > innerWidth + 1 || rect.top < header.bottom - 1 || rect.bottom > innerHeight + 1 ||
        (tracking && (rect.left < board.left || rect.right > board.right || rect.bottom > entry.top && rect.right > entry.left)))
      issues.push(`Clipped subject at ${computedOffset}: ${JSON.stringify(rect)}`)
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
      }, board)
      assert.ok((await page.goto(url)).ok())
      const camera = page.locator('.paper-stack > .board-camera')
      const follow = page.locator('[data-action=follow]')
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
      }
      await camera.waitFor()
      await page.evaluate(() => document.fonts.ready)
      const typing=()=>page.locator('.entry input').boundingBox()
      const fixed=await typing()
      assert.deepEqual(await camera.evaluate(inspectSurface),[])
      for (let turn = 0; turn < 4; turn++) {
        if (turn === 3) await page.emulateMedia({reducedMotion:'reduce'})
        await solve(turn)
        const frame=await camera.evaluate(settle)
        assert.equal(await camera.locator('td.fresh').count(),turn===0?1:2)
        if(turn<2) {
          assert.equal(frame.aim,board.deck[turn].join('-'))
          assert.ok(frame.scale>1.9 && frame.duration>300,JSON.stringify(frame))
          assert.deepEqual(await camera.evaluate(inspectSurface), [], `Solution at ${width}px`)
        } else assert.ok(Math.abs(frame.scale-1)<.01)
        assert.deepEqual(await typing(),fixed)
        await page.clock.fastForward(1200)
        await fresh.waitFor({state:'detached'})
        const next=await camera.evaluate(settle)
        if(turn<2) {
          assert.equal(next.aim,board.deck[turn+1].join('-'))
          assert.ok(next.scale>1.45 && next.scale<frame.scale)
          assert.deepEqual(await camera.evaluate(inspectSurface), [], `Question at ${width}px`)
        }
        if(turn===1 || turn===2) {
          await follow.click()
          const toggled=await camera.evaluate(settle)
          if(turn===1) {
            assert.ok(Math.abs(toggled.scale-1)<.01)
            assert.deepEqual(await camera.evaluate(inspectSurface),[])
          } else assert.ok(toggled.scale>1.45)
        }
      }
      console.log(`Passed board drift, focus and zoom cancellation at ${width}×${height}`)
    } finally {
      await page.close()
    }
  }
}
