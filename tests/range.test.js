import test from 'node:test'
import assert from 'node:assert/strict'
import {boardArea, boardSide, expandBoard, inRange, keyOf, newBoard, newPractice, restoreBoard, solve} from '../src/game.js'

const ordered = () => .99999
const saveAndLoad = game => restoreBoard(JSON.stringify(game))
const finish = game => ({...game,times:game.deck.map((_,i)=>1000 + i)})
const classic = finish(newBoard(ordered))

test('every table leads with a selected factor and mirrors each product once', () => {
  for (let low=1;low<=10;low++) for (let high=low;high<=10;high++) {
    let game = newPractice(low,high,ordered)
    const cells = new Set()
    assert.equal(boardSide(game),10)
    for (const [a,b] of game.deck) {
      assert.ok(low <= a && a <= high)
      assert.ok(inRange([a,b],game.range) && inRange([b,a],game.range))
      assert.ok(!cells.has(a+','+b))
      cells.add(a+','+b)
      cells.add(b+','+a)
      game = solve(game,String(a*b),500)
    }
    for (let r=1;r<=10;r++) for (let c=1;c<=10;c++) {
      const expected = low===1 && high===5 ? r<=5 && c<=5 :
        (low<=r && r<=high) || (low<=c && c<=high)
      assert.equal(cells.has(r+','+c),expected)
    }
    assert.equal(game.times.length,game.deck.length)
    assert.equal(boardArea(game),cells.size)
    assert.deepEqual(saveAndLoad(game),game)
  }
  assert.deepEqual(newPractice(1,10,ordered),newBoard(ordered))
  assert.equal(boardArea(newPractice(7,7)),19)
})

test('the lower square and upper L partition all 55 questions without overlap', () => {
  for (const random of [ordered,()=>0]) {
    const low = newPractice(1,5,random)
    const high = newPractice(6,10,random)
    assert.deepEqual(low.range,[1,5])
    assert.deepEqual(high.range,[6,10])
    assert.deepEqual([low.deck.length,boardArea(low)],[15,25])
    assert.deepEqual([high.deck.length,boardArea(high)],[40,75])
    assert.ok(low.deck.every(([a,b])=>a<=5 && b<=5))
    assert.ok(high.deck.every(([a])=>a>=6))
    assert.equal(new Set([...low.deck,...high.deck].map(pair=>keyOf(...pair))).size,55)
    for (let n=1;n<=10;n++) {
      const game = newPractice(n,n,random)
      assert.ok(game.deck.every(([a])=>a===n))
      assert.deepEqual(new Set(game.deck.map(([,b])=>b)),new Set([1,2,3,4,5,6,7,8,9,10]))
    }
  }
})

const legacyDeck = newBoard(ordered).deck.filter(([a,b])=>a<=5 || b<=5)
const legacy = {range:[1,5],deck:legacyDeck,times:legacyDeck.map((_,i)=>i+.25),elapsed:124}

test('legacy 1–5 saves retain the correct solve times and order at every possible pause', () => {
  assert.equal(legacy.deck.length,40)
  const keep = ([a,b]) => a<=5 && b<=5
  for (let count=0;count<=40;count++) {
    const game = saveAndLoad({...legacy,times:legacy.times.slice(0,count)})
    const next = legacy.deck[count]
    assert.deepEqual(game.deck,legacy.deck.filter(keep))
    assert.deepEqual(game.times,legacy.times.filter((_,i)=>i<count && keep(legacy.deck[i])))
    assert.equal(game.elapsed,next && keep(next) ? legacy.elapsed : 0)
    if (next && keep(next)) assert.deepEqual(game.deck[game.times.length],next)
    assert.equal(boardArea(game),25)
    assert.deepEqual(saveAndLoad(game),game)
  }
})

test('invalid legacy saves are rejected even when the corrupt entries would be discarded', () => {
  const replace = pair => legacy.deck.map((p,i)=>i===5 ? pair : p)
  for (const changes of [
    {deck:replace([6,6])}, {deck:replace([1,7])}, {deck:replace([11,1])}, {deck:replace([1,9,10])},
    {deck:legacy.deck.slice(1),times:[]}, {deck:newPractice(6,10,ordered).deck},
    {times:[...legacy.times,1]}, {times:legacy.times.map((ms,i)=>i===5 ? -1 : ms)},
    {elapsed:-1}, {range:[1,5,5]}, {range:['1',5]}
  ]) assert.equal(saveAndLoad({...legacy,...changes}),null)
})

test('previous upper and single-table saves put the selected factor first without losing progress', () => {
  for (const range of [[6,10],[3,3],[10,10]]) {
    const expected = {...newPractice(...range,ordered),times:[10,20],elapsed:80}
    const inverted = expected.deck.map(([a,b])=>b<range[0] || b>range[1] ? [b,a] : [a,b])
    assert.notDeepEqual(inverted,expected.deck)
    assert.deepEqual(saveAndLoad({...expected,deck:inverted}),expected)
  }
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
