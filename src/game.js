export const side = 10
export const largeSide = 100
export const pairCount = side * (side + 1) / 2
const largePairCount = largeSide * (largeSide + 1) / 2
export const keyOf = (a, b) => Math.min(a,b) * (largeSide + 1) + Math.max(a,b)

// A saved deck always contains every unordered pair, including solved ones.
// Its length identifies the level even for saves from the original release.
export function boardSide(game) {
  const length = game?.deck?.length
  return length === pairCount ? side : length === largePairCount ? largeSide : null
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

export const total = (times) => times.reduce((sum, ms) => sum + ms, 0)
const validTime = value => Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER

export function restoreBoard(raw) {
  try {
    const { deck, times, elapsed } = JSON.parse(raw)
    const size = boardSide({deck})
    if (!size || !Array.isArray(deck) ||
        deck.some(p => !Array.isArray(p) || p.length !== 2 ||
          p.some(n => !Number.isInteger(n) || n < 1 || n > size)) ||
        new Set(deck.map(p => keyOf(...p))).size !== deck.length ||
        !Array.isArray(times) || times.length > deck.length ||
        !times.every(validTime) || !validTime(elapsed) || !validTime(total(times) + elapsed)) return null
    return { deck, times, elapsed }
  } catch { return null }
}

export function solve(board, input, elapsed) {
  const pair = board.deck[board.times.length]
  const answer = boardSide(board) === largeSide ? /^[0-9]{1,5}$/ : /^[0-9]{1,3}$/
  if (!pair || !answer.test(input) || Number(input) !== pair[0]*pair[1] ||
      !validTime(elapsed) || !validTime(total(board.times) + elapsed)) return board
  return { deck: board.deck, times: [...board.times, elapsed], elapsed: 0 }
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
