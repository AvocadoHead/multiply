import test from 'node:test'
import assert from 'node:assert/strict'
import {boardArea, boardSide, expandBoard, inRange, keyOf, newBoard, newPractice, restoreBoard, solve} from '../src/game.js'

const ordered = () => .99999
const saveAndLoad = game => restoreBoard(JSON.stringify(game))
const finish = game => ({...game,times:game.deck.map((_,i)=>1000 + i)})
const classic = finish(newBoard(ordered))

test('each range covers exactly its rows and columns, counting the intersection once', () => {
  for (let low=1;low<=10;low++) for (let high=low;high<=10;high++) {
    let game = newPractice(low,high)
    const cells = new Set()
    assert.equal(boardSide(game),10)
    for (const [a,b] of game.deck) {
      assert.ok(inRange([a,b],game.range) && inRange([b,a],game.range))
      assert.ok(!cells.has(a+','+b))
      cells.add(a+','+b)
      cells.add(b+','+a)
      game = solve(game,String(a*b),500)
    }
    for (let r=1;r<=10;r++) for (let c=1;c<=10;c++) {
      assert.equal(cells.has(r+','+c),(low<=r && r<=high) || (low<=c && c<=high))
    }
    assert.equal(game.times.length,game.deck.length)
    assert.equal(boardArea(game),cells.size)
    assert.deepEqual(saveAndLoad(game),game)
  }
  for (const range of [[1,5],[6,10]]) {
    const game = newPractice(...range)
    assert.equal(game.deck.length,40)
    assert.equal(boardArea(game),75)
    assert.deepEqual(game.range,range)
  }
  assert.deepEqual(newPractice(1,10,ordered),newBoard(ordered))
  assert.equal(boardArea(newPractice(7,7)),19)
})

test('invalid or mislabeled ranges, foreign cells and mirrored duplicates cannot be restored', () => {
  const game = finish(newPractice(1,5,ordered))
  for (const range of [[0,5],[5,4],[6,11],[1,4.5],['1',5]]) {
    assert.throws(()=>newPractice(...range),RangeError)
    assert.equal(boardSide({...game,range}),null)
  }
  for (const range of [null,undefined,[1],[1,5,5],[1,4],[1,10],[6,10]]) {
    assert.equal(saveAndLoad({...game,range}),null)
  }
  for (const pair of [[8,9],game.deck[1].slice().reverse()]) {
    assert.equal(saveAndLoad({...game,deck:[pair,...game.deck.slice(1)]}),null)
  }
  assert.equal(saveAndLoad({...classic,range:[1,10]}),null)
})

test('only a complete valid 1–10 board unlocks the larger board', () => {
  for (const invalid of [
    null, newBoard(), finish(newPractice(2,10)), finish(newBoard(ordered,100)),
    {...classic,times:classic.times.slice(1)}, {...classic,times:Array(55)},
    {...classic,deck:[classic.deck[1],...classic.deck.slice(1)]},
    {...classic,deck:[[11,1],...classic.deck.slice(1)]}
  ]) assert.throws(()=>expandBoard(invalid),TypeError)
  const game = expandBoard(classic)
  assert.equal(boardSide(game),100)
  assert.equal(boardArea(game),10000)
  assert.deepEqual(game.deck.slice(0,55),classic.deck)
  assert.deepEqual(game.times,classic.times)
  assert.equal(game.elapsed,0)
  assert.ok(game.deck.slice(55).every(([a,b])=>a>10 || b>10))
  assert.deepEqual(saveAndLoad(game),game)
  assert.equal(expandBoard(classic,game),game)
})

test('expansion preserves nonclassic answers, question and elapsed time from an older save', () => {
  // The ordered deck begins with 1×1 through 100×1, followed by 2×2.
  const old = {...newBoard(ordered,100),times:Array.from({length:13},(_,i)=>i),elapsed:3200}
  const before = structuredClone(old)
  const game = expandBoard(classic,old)
  assert.deepEqual(old,before)
  assert.deepEqual(game.times,[...classic.times,10,11,12])
  assert.deepEqual(game.deck.slice(55,59),old.deck.slice(10,14))
  assert.equal(game.elapsed,old.elapsed)
  assert.equal(new Set(game.deck.map(p=>keyOf(...p))).size,5050)
  assert.deepEqual(saveAndLoad(game),game)
  const moved = expandBoard(classic,{...old,times:[30]})
  assert.deepEqual(moved.deck[moved.times.length],[11,1])
  assert.equal(moved.elapsed,0)
  const done = finish(old)
  assert.equal(expandBoard(classic,done),done)
  const started = {...done,times:done.times.slice(0,-1)}
  assert.equal(expandBoard(classic,started),started)
})
