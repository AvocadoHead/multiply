import test from 'node:test'
import assert from 'node:assert/strict'
import {newBoard, restoreBoard, solve, total, digits, duration, keyOf} from '../src/game.js'

test('100 independent boards cover all 100 cells exactly once in 55 successes', () => {
  for (let run = 0; run < 100; run++) {
    let game = newBoard()
    const cells = new Set()
    for (const [a,b] of game.deck) {
      assert.equal(solve(game, '0', 420), game)
      assert.ok(!cells.has([a,b].join()))
      cells.add([a,b].join())
      cells.add([b,a].join())
      game = solve(game, String(a*b), 750)
    }
    assert.equal(game.times.length, 55)
    assert.equal(cells.size, 100)
    assert.equal(total(game.times), 41250)
    assert.equal(solve(game,'1',1), game)
    assert.deepEqual(restoreBoard(JSON.stringify(game)),game)
  }
})

test('reflection is not product equality, diagonal is unique', () => {
  assert.equal(keyOf(6,7),keyOf(7,6))
  assert.notEqual(keyOf(2,6),keyOf(3,4))
  assert.notEqual(keyOf(8,8),keyOf(8,7))
})

test('bad local state is discarded', () => {
  const broken = newBoard()
  broken.deck[0] = broken.deck[1]
  for (const raw of ['bad', '[]', JSON.stringify(broken), JSON.stringify({...newBoard(),times:[-1]})])
    assert.equal(restoreBoard(raw),null)
})

test('input accepts decimal systems, mixed scripts and full-width digits', () => {
  for (const input of ['42','٤٢','۴۲','４２','४२','৪২','๔๒','੪੨','౪౨','𝟜𝟐','𝟜٢'])
    assert.equal(digits(input),'42')
  assert.equal(digits('a1b000'), '100')
  assert.equal(duration(62001,String),'01:02')
})
