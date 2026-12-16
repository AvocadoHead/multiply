import {test} from 'node:test'
import assert from 'node:assert/strict'
import {activePalette,getLook,looks,palettes} from '../src/appearance.js'

test('paper defaults for new players; existing saved palettes remain valid',()=>{
  for (const saved of [null,'invalid','constructor','__proto__']) assert.equal(getLook(saved),'light')
  for (const look of looks) assert.equal(getLook(look),look)
  for (const look of Object.keys(palettes)) assert.equal(activePalette(look,55,true),look)
})

test('rotation depends on correct-answer count and the silver reveal is isolated',()=>{
  const actual=Array.from({length:6},(_,count)=>activePalette('cycle',count))
  assert.deepEqual(actual,['light','forest','gold','color','dark','light'])
  assert.equal(activePalette('cycle',55,true),'silver')
  assert.equal(activePalette('cycle',55,false),'light')
})
