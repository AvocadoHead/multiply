import test from 'node:test'
import assert from 'node:assert/strict'
import {pairFrame,overview} from '../src/camera.js'

for (const size of [10,100]) {
  test(`Every reflected pair fits the ${size}×${size} frame in both orientations`,()=>{
    for(let a=1;a<=size;a++) for(let b=a;b<=size;b++) {
      const view=pairFrame([a,b],size)
      assert.deepEqual(pairFrame([b,a],size),view)
      assert.ok(view.scale>=1 && view.scale<=(size===10 ? 2.08 : 9))
      const half=view.scale/(2*(size+1))
      for(const n of [a,b]) {
        const axis=(n-size/2)*view.scale/(size+1)
        assert.ok(Math.abs(view.x+axis)+half<=.500001)
        assert.ok(Math.abs(view.y-axis)+half<=.500001)
      }
    }
    assert.deepEqual(pairFrame([1,size],size),overview)
    assert.ok(pairFrame([size,size],size).scale>1.5)
  })
}
