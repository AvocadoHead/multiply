import {test} from 'node:test'
import assert from 'node:assert/strict'
import {getLook,looks,palettes} from '../src/appearance.js'

test('saved fixed palettes persist; the old automatic rotation falls back to paper',()=>{
  for (const saved of [null,'invalid','constructor','__proto__','cycle']) assert.equal(getLook(saved),'light')
  assert.deepEqual(looks,['light','dark','color','forest','gold','silver'])
  assert.deepEqual(looks,Object.keys(palettes))
  for (const look of looks) assert.equal(getLook(look),look)
})
