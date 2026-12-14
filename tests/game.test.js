import test from 'node:test'
import assert from 'node:assert/strict'
import {boardSide, largeSide, newBoard, restoreBoard, solve, total, digits, duration, keyOf} from '../src/game.js'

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

test('large boards survive a reload and cover all 10,000 cells in 5,050 answers', () => {
  let game = newBoard(Math.random, largeSide)
  assert.equal(boardSide(game),100)
  assert.equal(game.deck.length,5050)
  const keys = new Set()
  const cells = new Set()
  for (const [a,b] of game.deck) {
    assert.equal(keyOf(a,b),keyOf(b,a))
    keys.add(keyOf(a,b))
    cells.add([a,b].join())
    cells.add([b,a].join())
    assert.equal(solve(game,'0',325),game)
    if (a*b===10000) assert.equal(solve(game,'100',325),game)
    game = solve(game,String(a*b),325.5)
    if (game.times.length===55) {
      const copy = restoreBoard(JSON.stringify(game))
      assert.deepEqual(copy,game)
      game = copy
    }
  }
  assert.equal(keys.size,5050)
  assert.equal(cells.size,10000)
  assert.equal(game.times.length,5050)
  assert.equal(total(game.times),5050 * 325.5)
  assert.equal(solve(game,'1',1),game)
  assert.deepEqual(restoreBoard(JSON.stringify(game)),game)
})

test('legacy boards keep their shape and each level enforces its answer length', () => {
  const {deck} = newBoard(()=>.999)
  const game = restoreBoard(JSON.stringify({deck,times:[],elapsed:100.5}))
  assert.equal(boardSide(game),10)
  assert.deepEqual(Object.keys(game).sort(),['deck','elapsed','times'])
  assert.equal(solve(game,'0001',1),game)
  assert.equal(solve(game,'1',-1),game)
  assert.equal(solve(game,'1',Infinity),game)
  assert.equal(digits('１００００',5),'10000')
  assert.equal(digits('١٢٣٤٥٦',5),'12345')
  assert.equal(digits('１２３４５'),'123')
})

test('rejects malformed or mis-sized large boards, mirrored duplicates and invalid times', () => {
  const game = newBoard(Math.random,largeSide)
  const {deck} = game
  const invalid = changes => assert.equal(restoreBoard(JSON.stringify({...game,...changes})),null)
  for (const pair of [[0,1],[1,101],[100.1,99],[1,2,3],[...deck[1]].reverse()])
    invalid({deck:[pair,...deck.slice(1)]})
  invalid({deck:deck.slice(1)})
  invalid({times:Array(5051).fill(0)})
  invalid({times:[null]})
  invalid({times:[Number.MAX_SAFE_INTEGER],elapsed:1})
  assert.throws(()=>newBoard(Math.random,11),RangeError)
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
