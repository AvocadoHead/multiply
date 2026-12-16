import test from 'node:test'
import assert from 'node:assert/strict'
import {locales} from '../src/i18n.js'
import divisions from '../src/locales/divisions.js'
import agentLabels from '../src/locales/agent.js'
import {rankingLink,eligible,minimumTime,rankingBest} from '../src/division.js'
import {worldRequest} from '../src/online.js'

test('division switch and minimum labels in all locales',()=>{
  for(const code of [...locales,'math']) {
    assert.equal(agentLabels[code]?.length,4,code)
    assert(agentLabels[code].every(label=>label.trim().length))
    assert.equal(divisions[code]?.length,3,code)
    assert.equal(new Set(divisions[code]).size,3,code)
    assert(divisions[code].every(label=>label.trim().length))
  }
})

test('human floor uses unique questions and never the 100 mirrored cells',()=>{
  for(const [size,min] of [[5,3000],[10,11000],[100,1010000]]) {
    assert.equal(minimumTime(size,'human'),min)
    assert(eligible(min,size,'human'))
    assert(!eligible(min-1,size,'human'))
    assert(eligible(min-1,size,'agent'))
    assert(eligible(min*2,size,'agent'))
    assert(eligible(1,size,'agent'))
    for(const value of [null,0,-5,NaN,Infinity,1000000000,100000.5]) {
      for(const group of ['agent','human']) assert(!eligible(value,size,group))
    }
  }
  assert.throws(()=>minimumTime(20,'human'),RangeError)
  assert.throws(()=>minimumTime(10,'unknown'),RangeError)
})

test('a fast practice record does not hide an eligible round or previous best',()=>{
  const history={best:1250,recent:[{ms:1250},{ms:45234.2},{ms:54000}]}
  assert.equal(rankingBest(history,8500,null,10,'human'),45234)
  assert.equal(rankingBest(history,11000,null,10,'human'),11000)
  assert.equal(rankingBest(history,null,22500,10,'human'),22500)
  assert.equal(rankingBest({best:750,recent:[]},9500,null,10,'human'),null)
  assert.equal(rankingBest(history,8500,null,10,'agent'),1250)
})

test('reject cross-division writes and ineligible submissions before requesting an identity',()=>{
  assert.throws(()=>worldRequest('share',{score:60000},10,'agent'),/Read-only/)
  assert.throws(()=>worldRequest('remove',{},10,'agent'),/Read-only/)
  assert.throws(()=>worldRequest('share',{score:10999},10,'human'),/Ineligible/)
})

test('public standings links choose only a known division and a full board',()=>{
  assert.deepEqual(rankingLink('#ranking=agent-10'),{group:'agent',size:10})
  assert.deepEqual(rankingLink('#ranking=human-100'),{group:'human',size:100})
  assert.equal(rankingLink('#ranking=agent-1'),null)
  assert.equal(rankingLink('#ranking=other-10'),null)
  assert.equal(rankingLink('#challenge=10000'),null)
})
