export const side = 10
export const pairCount = side * (side + 1) / 2
export const keyOf = (a, b) => Math.min(a,b) * (side + 1) + Math.max(a,b)

export function newBoard(random = Math.random) {
  const deck = []
  for (let a = 1; a <= side; a++) {
    for (let b = a; b <= side; b++) deck.push(random() < .5 ? [a,b] : [b,a])
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return { deck, times: [], elapsed: 0 }
}

export const total = (times) => times.reduce((sum, ms) => sum + ms, 0)

export function restoreBoard(raw) {
  try {
    const { deck, times, elapsed } = JSON.parse(raw)
    if (!Array.isArray(deck) || deck.length !== pairCount ||
        deck.some(p => !Array.isArray(p) || p.length !== 2 ||
          p.some(n => !Number.isInteger(n) || n < 1 || n > side)) ||
        new Set(deck.map(p => keyOf(...p))).size !== pairCount ||
        !Array.isArray(times) || times.length > pairCount ||
        [...times, elapsed].some(t => !Number.isFinite(t) || t < 0)) return null
    return { deck, times, elapsed }
  } catch { return null }
}

export function solve(board, input, elapsed) {
  const pair = board.deck[board.times.length]
  if (!pair || !/^[0-9]{1,3}$/.test(input) || Number(input) !== pair[0]*pair[1]) return board
  return { deck: board.deck, times: [...board.times, elapsed], elapsed: 0 }
}

// Unicode decimal digits occur in ascending runs of ten, sometimes adjacent.
const decimal = /^\p{Nd}$/u
export function digits(text) {
  let result = ''
  for (const char of text.normalize('NFKC')) {
    if (!decimal.test(char)) continue
    let code = char.codePointAt(0), first = code
    while (first > 0 && decimal.test(String.fromCodePoint(first - 1))) first--
    result += (code - first) % 10
    if (result.length === 3) break
  }
  return result
}

export function duration(ms, format) {
  const seconds = Math.floor(ms / 1000)
  return [Math.floor(seconds / 60), seconds % 60]
    .map(n => String(n).padStart(2, '0').replace(/[0-9]/g, d => format(Number(d)))).join(':')
}
