import {profile} from './division.js'
import {boardSide, keyOf, largeSide, side, total} from './game.js'

// Existing 10×10 records stay in place. The 100×100 times have their own best.
const keys = new Map([[5,profile+'history.5'],[side,profile+'history'],[largeSide,profile+'history.100']])
const unsaved = new Map()
const limit = 30
const empty = () => ({count:0, total:0, best:null, recent:[]})
const duration = ms => Number.isFinite(ms) && ms >= 0 && ms <= Number.MAX_SAFE_INTEGER

function validDay(day) {
  if (typeof day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(day)) return false
  const date = new Date(day)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === day
}

function validPairs(pairs, size, length) {
  const factor = n => Number.isInteger(n) && n >= 1 && n <= size
  return Array.isArray(pairs) &&
    Array.from(pairs).every(p => Array.isArray(p) && p.length === length && factor(p[0]) && factor(p[1])) &&
    new Set(pairs.map(([a,b]) => keyOf(a,b))).size === pairs.length
}

export function readHistory(size = side) {
  const key = keys.get(size)
  if (!key) return empty()
  try {
    const raw = unsaved.get(key) ?? localStorage.getItem(key)
    if (!raw) return empty()
    const {count,total,best,recent} = JSON.parse(raw)
    if (!Number.isSafeInteger(count) || count < 1 || !duration(total) || !duration(best) ||
        !Array.isArray(recent) || recent.length !== Math.min(limit,count)) return empty()
    for (const {day,ms,hardest} of recent) {
      if (!validDay(day) || !duration(ms) || ms < best || ms > total ||
          hardest?.length !== 3 || !validPairs(hardest,size,3) || hardest.some(([,,time],i) =>
            !duration(time) || time > (i ? hardest[i-1][2] : ms))) return empty()
    }
    // Retain only the fields used for practice, even when importing old data.
    return {count,total,best,recent:recent.map(({day,ms,hardest}) => ({day,ms,hardest}))}
  } catch { return empty() }
}

function save(size,history) {
  const key = keys.get(size)
  if (!key) return empty()
  const raw = JSON.stringify(history)
  try {
    if (history.count) localStorage.setItem(key,raw)
    else localStorage.removeItem(key)
    unsaved.delete(key)
  } catch {
    // Keep a detached session copy if the browser rejects storage writes.
    unsaved.set(key,raw)
  }
  return history
}

export function historySize(game) {
  const size=boardSide(game)
  if(!size || !game.range) return size
  return game.range[0]===1 && game.range[1]===5 ? 5 : null
}

export function recordFinish(game) {
  const size=historySize(game)
  if (!size) return readHistory()
  const previous = readHistory(size)
  const {deck,times} = game
  if (!Array.isArray(times) || times.length !== deck.length ||
      !Array.from(times).every(duration) || !validPairs(deck,size,2)) return previous
  const ms = total(times)
  if (!duration(previous.total + ms) || previous.count === Number.MAX_SAFE_INTEGER) return previous
  const hardest = deck.map(([a,b],i) => [a,b,times[i]]).sort((a,b) => b[2]-a[2]).slice(0,3)
  const now = new Date()
  const day = [now.getFullYear(),now.getMonth()+1,now.getDate()].map(n => String(n).padStart(2,'0')).join('-')
  return save(size,{
    count:previous.count+1,
    total:previous.total+ms,
    best:Math.min(previous.best ?? ms, ms),
    recent:[{day,ms,hardest}, ...previous.recent].slice(0,limit)
  })
}

export function clearHistory(size = side) {
  return save(size,empty())
}
