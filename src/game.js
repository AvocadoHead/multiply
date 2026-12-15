export const side = 10
export const largeSide = 100
export const practiceRanges=['1-10','1-5','6-10',...Array.from({length:side},(_,i)=>(i+1)+'-'+(i+1))]
const pairs = n => n * (n + 1) / 2
export const pairCount = pairs(side)
const largePairCount = pairs(largeSide)
export const keyOf = (a, b) => Math.min(a,b) * (largeSide + 1) + Math.max(a,b)

const validRange = range => Array.isArray(range) && range.length === 2 &&
  Number.isInteger(range[0]) && Number.isInteger(range[1]) &&
  1 <= range[0] && range[0] <= range[1] && range[1] <= side
const excluded = ([low,high]) => side - (high - low + 1)

// Pick a set of times tables. Each selected factor lights a row and a column.
export function inRange([a,b], range) {
  if (!range) return true
  const [low,high] = range
  return (low <= a && a <= high) || (low <= b && b <= high)
}

// Only the square formed by two unselected factors lies outside the exercise.
// A full classic deck keeps its original representation without a range.
export function boardSide(game) {
  if (!Array.isArray(game?.deck)) return null
  const {deck:{length},range} = game
  if (range !== undefined) {
    if (!validRange(range) || !excluded(range)) return null
    return length === pairCount - pairs(excluded(range)) ? side : null
  }
  return length === pairCount ? side : length === largePairCount ? largeSide : null
}

export function boardArea(game) {
  const size = boardSide(game)
  if (!size) return 0
  return size ** 2 - (game.range ? excluded(game.range) ** 2 : 0)
}

export function newBoard(random = Math.random, size = side) {
  if (size !== side && size !== largeSide) throw new RangeError('Unknown board size')
  const deck = []
  for (let a = 1; a <= size; a++) {
    for (let b = a; b <= size; b++) deck.push(random() < .5 ? [a,b] : [b,a])
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return { deck, times: [], elapsed: 0 }
}

export function newPractice(low, high, random = Math.random) {
  const range = [low,high]
  if (!validRange(range)) throw new RangeError('Invalid practice range')
  const game = newBoard(random)
  if (!excluded(range)) return game
  return {...game, range, deck:game.deck.filter(pair => inRange(pair,range))}
}

export const total = (times) => times.reduce((sum, ms) => sum + ms, 0)
const validTime = value => Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER

function validBoard(game) {
  const size = boardSide(game)
  if (!size) return false
  const {deck,times,elapsed,range} = game
  const factor = n => Number.isInteger(n) && n >= 1 && n <= size
  const seen = new Set()
  for (const pair of deck) {
    if (!Array.isArray(pair) || pair.length !== 2 || !factor(pair[0]) || !factor(pair[1]) ||
        !inRange(pair,range)) return false
    seen.add(keyOf(...pair))
  }
  return seen.size === deck.length && Array.isArray(times) && times.length <= deck.length &&
    Array.from(times).every(validTime) && validTime(elapsed) && validTime(total(times) + elapsed)
}

export function restoreBoard(raw) {
  try {
    const game = JSON.parse(raw)
    if (!validBoard(game)) return null
    const {deck,times,elapsed,range} = game
    return range ? {deck,times,elapsed,range} : {deck,times,elapsed}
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
