import test from 'node:test'
import assert from 'node:assert/strict'
import {largeSide, newBoard, newPractice, pairCount, total} from '../src/game.js'
import {readHistory, recordFinish, clearHistory} from '../src/history.js'

const key = 'multiply.v1.history'
const empty = {count:0, total:0, best:null, recent:[]}
const finished = (ms,size) => {
  const game = newBoard(() => .99999,size)
  return {...game, times:Array(game.deck.length).fill(ms)}
}

function device(t) {
  const original = Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const data = new Map()
  const storage = {
    getItem:k => data.get(k) ?? null,
    setItem:(k,v) => data.set(k,v),
    removeItem:k => data.delete(k)
  }
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:storage})
  t.after(() => {
    storage.removeItem = k => data.delete(k)
    clearHistory()
    clearHistory(largeSide)
    clearHistory(5)
    if (original) Object.defineProperty(globalThis,'localStorage',original)
    else delete globalThis.localStorage
  })
  return data
}

test('a finish stores the local day, active time and only three slowest pairs in play order for ties', t => {
  const data = device(t)
  t.mock.timers.enable({apis:['Date'], now:new Date(2026,11,13,0,5)})
  assert.deepEqual(readHistory(),empty)
  const game = finished(100)
  game.times[1] = game.times[2] = 5900
  game.times[8] = 9000.25
  game.elapsed = 99999
  const before = structuredClone(game)
  const ms = total(game.times)
  const expected = {count:1, total:ms, best:ms, recent:[
    {day:'2026-12-13',ms,hardest:[[9,1,9000.25],[2,1,5900],[3,1,5900]]}
  ]}
  assert.deepEqual(recordFinish(game),expected)
  assert.deepEqual(game,before)
  assert.deepEqual(JSON.parse(data.get(key)),expected)
  assert.deepEqual(readHistory(),expected)
})

test('the latest thirty finishes are newest first while totals and the best survive eviction', t => {
  device(t)
  for (let ms=1; ms<=32; ms++) recordFinish(finished(ms))
  const history = readHistory()
  assert.equal(history.count,32)
  assert.equal(history.total,pairCount * 528)
  assert.equal(history.best,pairCount)
  assert.deepEqual(history.recent.map(row => row.ms),Array.from({length:30},(_,i) => (32-i)*pairCount))
  assert.equal(recordFinish(finished(0)).best,0)
  assert.equal(recordFinish(finished(1)).best,0)
})

test('incomplete and corrupt boards do not overwrite previous results', t => {
  device(t)
  const previous = recordFinish(finished(42))
  const repeated = finished(0)
  repeated.deck[1] = repeated.deck[0]
  const invalid = finished(0)
  invalid.times[0] = Infinity
  for (const game of [null,newBoard(),repeated,invalid,finished(-1)]) {
    assert.deepEqual(recordFinish(game),previous)
    assert.deepEqual(readHistory(),previous)
  }
})

test('malformed records fail safely and the next finish starts a clean list', t => {
  const data = device(t)
  const valid = recordFinish(finished(40))
  const row = valid.recent[0]
  const malformed = [
    {...valid,best:-1}, {...valid,count:500}, {...valid,recent:[null]},
    {...valid,recent:[{...row,day:'2026-02-30'}]},
    {...valid,recent:[{...row,hardest:[[2,1,10],[1,2,10],[3,4,5]]}]},
    {...valid,recent:[{...row,hardest:[[2,1,10],[2,3,10],[3,4,-1]]}]}
  ]
  for (const raw of ['bad','null','[]',...malformed.map(value => JSON.stringify(value))]) {
    data.set(key,raw)
    assert.deepEqual(readHistory(),empty)
  }
  assert.equal(recordFinish(finished(10)).count,1)
})

test('unavailable storage keeps a detached session copy, including when clearing', t => {
  device(t)
  localStorage.getItem = localStorage.setItem = localStorage.removeItem = () => {throw Error('blocked')}
  assert.deepEqual(readHistory(),empty)
  const first = recordFinish(finished(20))
  first.recent[0].hardest[0][0] = 999
  assert.equal(readHistory().recent[0].hardest[0][0],1)
  assert.equal(recordFinish(finished(20)).count,2)
  assert.deepEqual(clearHistory(),empty)
  assert.deepEqual(readHistory(),empty)
})

test('clearing history leaves the current game and preferences untouched', t => {
  const data = device(t)
  data.set('multiply.v1.board','active')
  data.set('multiply.v1.language','he')
  const before = new Map(data)
  recordFinish(finished(2000))
  assert.deepEqual(clearHistory(),empty)
  assert.deepEqual(data,before)
  assert.deepEqual(readHistory(),empty)
})

test('the two tables have independent bests, times, review pairs and clear actions', t => {
  const data = device(t)
  const classic = recordFinish(finished(40))
  const original = data.get(key)
  assert.deepEqual(readHistory(largeSide),empty)
  const game = finished(20,largeSide)
  game.times[5049] = 70
  const large = recordFinish(game)
  assert.equal(data.get(key),original)
  assert.equal(large.best,5050 * 20 + 50)
  assert.deepEqual(large.recent[0].hardest[0],[100,100,70])
  assert.deepEqual(readHistory(largeSide),large)
  assert.deepEqual(readHistory(10),classic)
  const next = recordFinish(finished(21,largeSide))
  assert.equal(next.count,2)
  assert.equal(next.best,large.best)
  assert.equal(next.total,5050 * 21 + large.total)
  assert.deepEqual(clearHistory(largeSide),empty)
  assert.deepEqual(readHistory(largeSide),empty)
  assert.equal(data.get(key),original)
  recordFinish(game)
  clearHistory()
  assert.deepEqual(readHistory(largeSide),large)
})

test('incomplete, invalid and wrongly sized results cannot cross levels', t => {
  const data = device(t)
  const classic = recordFinish(finished(40))
  const game = finished(45,largeSide)
  game.times[5049] = 400
  const previous = recordFinish(game)
  assert.deepEqual(recordFinish({...game,times:game.times.slice(0,pairCount)}),previous)
  game.deck[0] = [101,1]
  assert.deepEqual(recordFinish(game),previous)
  assert.deepEqual(readHistory(largeSide),previous)
  clearHistory(11)
  assert.deepEqual(readHistory(),classic)
  data.set(key,JSON.stringify(previous))
  assert.deepEqual(readHistory(),empty)
  assert.deepEqual(readHistory(largeSide),previous)
})

test('the in-memory storage fallback also stays separate by table size', t => {
  device(t)
  localStorage.getItem = localStorage.setItem = localStorage.removeItem = () => {throw Error('blocked')}
  const classic = recordFinish(finished(40))
  const large = recordFinish(finished(50,largeSide))
  assert.deepEqual(readHistory(largeSide),large)
  assert.deepEqual(readHistory(),classic)
  clearHistory()
  assert.deepEqual(readHistory(largeSide),large)
  clearHistory(largeSide)
  assert.deepEqual(readHistory(largeSide),empty)
})


test('1–5 writes a separate 15-pair history and never mixes in other practice ranges', t=>{
  device(t)
  const game=newPractice(1,5,()=>.999999)
  assert.equal(game.deck.length,15)
  const small=recordFinish({...game,times:Array(15).fill(800)})
  assert.equal(small.best,12000)
  const classic=recordFinish(finished(800))
  const upper=newPractice(6,10,()=>.999999)
  recordFinish({...upper,times:Array(upper.deck.length).fill(800)})
  assert.deepEqual(readHistory(5),small)
  assert.deepEqual(readHistory(10),classic)
  assert.deepEqual(readHistory(100),empty)
  clearHistory(5)
  assert.deepEqual(readHistory(5),empty)
  assert.deepEqual(readHistory(10),classic)
})
