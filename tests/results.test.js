import test from 'node:test'
import assert from 'node:assert/strict'
import {locales} from '../src/i18n.js'
import finish from '../src/locales/finish.js'
import {compareRound,extremes} from '../src/results.js'

test('finish has six labels in each language and symbol mode',()=>{
  for(const code of [...locales,'math']) {
    assert.equal(finish[code]?.length,6,code)
    assert.ok(finish[code].every(label=>label.trim().length),code)
  }
})

test('highlights retain deck positions and choose the earliest of tied times',()=>{
  assert.deepEqual(extremes([1000,0,5600,0,5600]),[1,2])
  const times=Array(5050).fill(2500)
  assert.deepEqual(extremes(times),[0,0])
  times[5049]=2.5
  times[4301]=3300
  assert.deepEqual(extremes(times),[5049,4301])
})

const players=[10000,25000,25000,44000].map((best,i)=>({number:i+1,best,rank:[1,2,2,4][i]}))
test('estimate the current round against others with competition ties, including the gap to move up',()=>{
  assert.equal(compareRound(null,{players}),null)
  assert.equal(compareRound(33000,{players:[]}),null)
  assert.deepEqual(compareRound(9900,{players}),{rank:1,lowerBound:false,gap:null})
  assert.deepEqual(compareRound(25000,{players}),{rank:2,lowerBound:false,gap:15000})
  assert.deepEqual(compareRound(25001,{players}),{rank:4,lowerBound:false,gap:1})
  assert.deepEqual(compareRound(44000,{players,me:players[3]}),{rank:4,shared:true,gap:19000})
  assert.deepEqual(compareRound(25000,{players,me:players[0]}),{rank:1,lowerBound:false,gap:null})
})

test('outside a full page use a lower bound, or the exact published rank, with no guessed gap',()=>{
  const leaders=Array.from({length:20},(_,i)=>({number:i+1,best:20000+i*1000,rank:i+1}))
  assert.deepEqual(compareRound(39000,{players:leaders}),{rank:20,lowerBound:false,gap:1000})
  assert.deepEqual(compareRound(40000,{players:leaders}),{rank:21,lowerBound:true,gap:null})
  assert.deepEqual(compareRound(40000,{players:leaders,me:leaders[0]}),{rank:20,lowerBound:true,gap:null})
  const me={number:45,best:60000,rank:42}
  assert.deepEqual(compareRound(me.best,{players:leaders,me}),{rank:42,shared:true,gap:null})
})
