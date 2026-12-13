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
    const rect = layers[0].getBoundingClientRect()
    const header = document.querySelector('.masthead').getBoundingClientRect()
    if (rect.left < -1 || rect.right > innerWidth + 1 || rect.top < header.bottom - 1 || rect.bottom > innerHeight + 1)
      issues.push(`Clipped table at ${computedOffset}: ${JSON.stringify(rect)}`)
  }
  return issues
}

function sampleZoom(camera) {
  const zooms = camera.getAnimations().filter(a => a.animationName === 'pair-zoom')
  if (!zooms.length) return {count:0}
  const zoom = zooms[0]
  const {duration, iterations} = zoom.effect.getTiming()
  zoom.pause()
  zoom.currentTime = duration * 0.4
  const [x,y] = getComputedStyle(camera).transformOrigin.split(' ').map(parseFloat)
  const cells = [...camera.querySelectorAll('td.fresh')]
  // The grid has a left header column and a bottom header row.
  const mean = key => cells.reduce((sum,cell) => sum + Number(cell.dataset[key]), 0) / cells.length
  const dx = x - (mean('col') + 0.5) * camera.clientWidth / 11
  const dy = y - (10.5 - mean('row')) * camera.clientHeight / 11
  const visible = cells.every(cell => {
    const r = cell.querySelector('.product').getBoundingClientRect()
    return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight
  })
  return {count:zooms.length, iterations, visible, error:Math.hypot(dx,dy),
    scale:camera.getBoundingClientRect().width / camera.clientWidth}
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
      await page.clock.install()
      await page.addInitScript(game => {
        localStorage.setItem('multiply.v1.board',JSON.stringify(game))
        localStorage.setItem('multiply.v1.theme','light')
        localStorage.setItem('multiply.v1.sound','off')
      }, board)
      assert.ok((await page.goto(url)).ok())
      const camera = page.locator('.paper-stack > .board-camera')
      const tilt = page.locator('[data-action=tilt]')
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
      for (let turn = 0; turn < 4; turn++) {
        if (turn === 3) {
          await page.emulateMedia({reducedMotion:'reduce'})
          await tilt.click()
          await page.locator('.paper-stack.tilted').waitFor()
        }
        if (turn < 2) assert.deepEqual(await camera.evaluate(inspectSurface), [], `Surface at ${width}px`)
        await solve(turn)
        if (turn < 2) {
          const frame = await camera.evaluate(sampleZoom)
          assert.equal(await camera.locator('td.fresh').count(), turn + 1)
          assert.equal(frame.count, 1)
          assert.equal(frame.iterations, 1)
          assert.ok(frame.scale > 1.005 && frame.error < 2 && frame.visible, `Zoom at ${width}px: ${JSON.stringify(frame)}`)
          assert.deepEqual(await camera.evaluate(inspectSurface), [], `Zoom surface at ${width}px`)
          if (turn === 1) {
            await tilt.click() // Cancel at peak, keeping the current answer.
            await page.locator('.paper-stack:not(.tilted) td.fresh').first().waitFor()
          }
        }
        if (turn > 0) assert.equal((await camera.evaluate(sampleZoom)).count, 0)
        await page.clock.fastForward(1200)
        await fresh.waitFor({state:'detached'})
        assert.equal((await camera.evaluate(sampleZoom)).count, 0)
      }
      console.log(`Passed board drift, focus and zoom cancellation at ${width}×${height}`)
    } finally {
      await page.close()
    }
  }
}
