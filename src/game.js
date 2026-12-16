export const side = 10
export const largeSide = 100
export const practiceRanges=['1-10','1-5','6-10',...Array.from({length:side},(_,i)=>(i+1)+'-'+(i+1))]
const pairs = n => n * (n + 1) / 2
export const pairCount = pairs(side)
const largePairCount = pairs(largeSide)
const coordinate = (row,col) => row * (largeSide + 1) + col
export const keyOf = (a,b) => coordinate(Math.min(a,b),Math.max(a,b))
export const cellKey = (game,row,col) => game.ordered ? coordinate(row,col) : keyOf(row,col)

const validRange = range => Array.isArray(range) && range.length === 2 &&
  Number.isInteger(range[0]) && Number.isInteger(range[1]) &&
  1 <= range[0] && range[0] <= range[1] && range[1] <= side
const excluded = ([low,high]) => side - (high - low + 1)
const smallSquare = ([low,high]) => low === 1 && high === 5
const selected = (n,[low,high]) => low <= n && n <= high
const touchesRange = ([a,b],range) => selected(a,range) || selected(b,range)
const orient = (pair,range) => selected(pair[0],range) ? pair : [pair[1],pair[0]]

// Beginners practise the lower-left square. The upper tables cover its
// complement, and a single table still includes all ten multipliers.
export function inRange(pair, range) {
  if (!range) return true
  if (smallSquare(range)) return selected(pair[0],range) && selected(pair[1],range)
  return touchesRange(pair,range)
}

// A full classic deck keeps its original representation without a range.
export function boardSide(game) {
  if (!Array.isArray(game?.deck)) return null
  const {deck:{length},range} = game
  if (game.ordered !== undefined) {
    return game.ordered === true && validRange(range) && !excluded(range) && length === side ** 2 ? side : null
  }
  if (range !== undefined) {
    if (!validRange(range) || !excluded(range)) return null
    const expected = smallSquare(range) ? pairs(5) : pairCount - pairs(excluded(range))
    return length === expected ? side : null
  }
  return length === pairCount ? side : length === largePairCount ? largeSide : null
}

export function boardArea(game) {
  const size = boardSide(game)
  if (!size) return 0
  if (!game.range) return size ** 2
  return smallSquare(game.range) ? 5 ** 2 : size ** 2 - excluded(game.range) ** 2
}

export function filledCells({deck,times,ordered}) {
  if (ordered) return times.length
  return deck.slice(0,times.length).reduce((n,[a,b])=>n+(a===b ? 1 : 2),0)
}

function shuffle(deck, random) {
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return { deck, times: [], elapsed: 0 }
}

export function newBoard(random = Math.random, size = side) {
  if (size !== side && size !== largeSide) throw new RangeError('Unknown board size')
  const deck = []
  for (let a = 1; a <= size; a++) {
    for (let b = a; b <= size; b++) deck.push(random() < .5 ? [a,b] : [b,a])
  }
  return shuffle(deck,random)
}

// Keep both orders of each product as independent questions, one per cell.
export function newOrdered(random = Math.random) {
  const deck = []
  for (let row=1; row<=side; row++) {
    for (let col=1; col<=side; col++) deck.push([row,col])
  }
  return {...shuffle(deck,random),ordered:true,range:[1,side]}
}

export function newPractice(low, high, random = Math.random) {
  const range = [low,high]
  if (!validRange(range)) throw new RangeError('Invalid practice range')
  const game = newBoard(random)
  if (!excluded(range)) return game
  const deck = game.deck.filter(pair => inRange(pair,range)).map(pair => orient(pair,range))
  return {...game,range,deck}
}

export const total = (times) => times.reduce((sum, ms) => sum + ms, 0)
const validTime = value => Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER

function validBoard(game, legacy = false) {
  const size = legacy ? side : boardSide(game)
  if (!size) return false
  const {deck,times,elapsed,range} = game
  const factor = n => Number.isInteger(n) && n >= 1 && n <= size
  const accepts = legacy ? touchesRange : inRange
  const seen = new Set()
  for (const pair of deck) {
    if (!Array.isArray(pair) || pair.length !== 2 || !factor(pair[0]) || !factor(pair[1]) ||
        !accepts(pair,range)) return false
    seen.add(cellKey(game,...pair))
  }
  return seen.size === deck.length && Array.isArray(times) && times.length <= deck.length &&
    Array.from(times).every(validTime) && validTime(elapsed) && validTime(total(times) + elapsed)
}

export function restoreBoard(raw) {
  try {
    const game = JSON.parse(raw)
    const {deck,times,elapsed,range} = game
    // Old 1–5 saves included every pair touching a low factor. Validate
    // all forty entries and their times before dropping any mixed pairs.
    const legacy = game.ordered === undefined && validRange(range) && smallSquare(range) && Array.isArray(deck) &&
      deck.length === pairCount - pairs(excluded(range))
    if (!validBoard(game,legacy)) return null
    if (game.ordered) return {deck,times,elapsed,range,ordered:true}
    if (!range) return {deck,times,elapsed}
    if (legacy) {
      const keep = pair => inRange(pair,range)
      const next = deck[times.length]
      return {range, deck:deck.filter(keep), times:times.filter((_,i) => keep(deck[i])),
        elapsed:next && keep(next) ? elapsed : 0}
    }
    return {deck:deck.map(pair => orient(pair,range)),times,elapsed,range}
  } catch { return null }
}

// The completed corner contributes both its cells and their actual solve times.
// Retain the order of every other pair so a previously paused question survives.
export function expandBoard(classic, existing = null, random = Math.random) {
  if (!validBoard(classic) || boardSide(classic) !== side || classic.range ||
      classic.times.length !== pairCount) throw new TypeError('Finish the full classic board first')
  const large = existing ?? newBoard(random,largeSide)
  if (!validBoard(large) || boardSide(large) !== largeSide) throw new TypeError('Invalid large board')
  const corner = ([a,b]) => a <= side && b <= side
  const solved = large.times.length
  if (large.deck.slice(0,solved).filter(corner).length === pairCount) return large
  const deck = classic.deck.concat(large.deck.filter(pair => !corner(pair)))
  const times = classic.times.concat(large.times.filter((_,i) => !corner(large.deck[i])))
  const elapsed = corner(large.deck[solved]) ? 0 : large.elapsed
  if (!validTime(total(times) + elapsed)) throw new RangeError('Combined time exceeds limit')
  return {deck,times,elapsed}
}

export function solve(board, input, elapsed) {
  const pair = board.deck[board.times.length]
  const answer = boardSide(board) === largeSide ? /^[0-9]{1,5}$/ : /^[0-9]{1,3}$/
  if (!pair || !answer.test(input) || Number(input) !== pair[0]*pair[1] ||
      !validTime(elapsed) || !validTime(total(board.times) + elapsed)) return board
  return { ...board, times: [...board.times, elapsed], elapsed: 0 }
}

// Unicode decimal digits occur in ascending runs of ten, sometimes adjacent.
const decimal = /^\p{Nd}$/u
export function digits(text, maxLength = 3) {
  let result = ''
  for (const char of text.normalize('NFKC')) {
    if (!decimal.test(char)) continue
    let code = char.codePointAt(0), first = code
    while (first > 0 && decimal.test(String.fromCodePoint(first - 1))) first--
    result += (code - first) % 10
    if (result.length >= maxLength) break
  }
  return result
}

export function duration(ms, format) {
  const seconds = Math.floor(ms / 1000)
  return [Math.floor(seconds / 60), seconds % 60]
    .map(n => String(n).padStart(2, '0').replace(/[0-9]/g, d => format(Number(d)))).join(':')
}
