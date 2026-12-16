import test from 'node:test'
import assert from 'node:assert/strict'
import {boardArea,boardSide,cellKey,expandBoard,filledCells,newBoard,newOrdered,newPractice,restoreBoard,solve} from '../src/game.js'
import {historySize} from '../src/history.js'
import {pairFrame} from '../src/camera.js'

const reload = game => restoreBoard(JSON.stringify(game))
const stationary = () => .99999

test('ordered practice covers every cell once, including both orders and ten squares',()=>{
  let game = newOrdered(stationary)
  assert.equal(game.ordered,true)
  assert.deepEqual(game.range,[1,10])
  assert.equal(boardSide(game),10)
  assert.equal(historySize(game),null)
  assert.equal(boardArea(game),100)
  assert.equal(game.deck.length,100)
  assert.notDeepEqual(game.deck,newOrdered(()=>0).deck)
  assert.equal(game.deck.filter(([a,b])=>a===b).length,10)
  const filled = new Set()
  for (let i=0; i<100; i++) {
    const [row,col]=game.deck[i]
    assert.equal(filledCells(game),i)
    assert.equal(filled.has(cellKey(game,row,col)),false)
    assert.equal(solve(game,'0',12),game)
    game = solve(game,String(row*col),100+i)
    filled.add(cellKey(game,row,col))
    if (row===4 && col===7) {
      assert.equal(filled.has(cellKey(game,7,4)),false)
      game = {...game,elapsed:123}
      assert.deepEqual(reload(game),game)
      game = reload(game)
    }
    if (row===7 && col===4) assert.ok(filled.has(cellKey(game,4,7)))
  }
  assert.equal(filledCells(game),100)
  assert.equal(filled.size,100)
  assert.deepEqual(game.times,Array.from({length:100},(_,i)=>100+i))
  assert.equal(solve(game,'100',7),game)
  assert.deepEqual(reload(game),game)
  assert.throws(()=>expandBoard(game),TypeError)
})

test('ordered saves cannot change deck size, type or range, or repeat a coordinate',()=>{
  const game = newOrdered()
  const {deck} = game
  for(const change of [
    {ordered:undefined},{ordered:'true'},{range:undefined},{range:[6,10]},{range:[1,5]},
    {deck:deck.slice(1)},{deck:[deck[1],...deck.slice(1)]},{deck:[[11,1],...deck.slice(1)]},
    {times:Array(101).fill(1)},{times:[-1]},{elapsed:NaN}
  ]) assert.equal(reload({...game,...change}),null)
  for(const other of [newBoard(),newPractice(1,5),newPractice(7,7),newBoard(Math.random,100)]) {
    assert.equal(reload({...other,ordered:true}),null)
    assert.equal(cellKey(other,4,7),cellKey(other,7,4))
    const full={...other,times:other.deck.map(()=>100)}
    assert.equal(filledCells(full),boardArea(full))
  }
})

test('ordered camera tracks the question column and row independently, including opposite corners',()=>{
  for(let row=1;row<=10;row++) for(let col=1;col<=10;col++) {
    const view=pairFrame([row,col],10,true)
    assert.equal(view.x,pairFrame([col,col],10).x)
    assert.equal(view.y,pairFrame([row,row],10).y)
    assert.ok(view.scale>1)
    const half=view.scale/22
    assert.ok(Math.abs(view.x+(col-5)*view.scale/11)+half<.5)
    assert.ok(Math.abs(view.y-(row-5)*view.scale/11)+half<.5)
  }
  assert.notDeepEqual(pairFrame([7,4],10,true),pairFrame([4,7],10,true))
})
