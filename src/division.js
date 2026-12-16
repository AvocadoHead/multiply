// A run belongs to one division from page load. Browsing another ranking
// cannot transfer a round, a saved board, or permission to publish it.
export const automated = globalThis.navigator?.webdriver === true
export const division = automated || new URLSearchParams(globalThis.location?.search).get('agent')==='1'
  ? 'agent' : 'human'
export const profile = division==='agent' ? 'multiply.v1.agent.' : 'multiply.v1.'

// Same inclusive whole-board limits as the human RPCs and table constraints.
// Reflexes on any single question (including a queued voice answer) don't matter.
export function minimumTime(size,group) {
  if(![5,10,100].includes(size)) throw new RangeError('Unsupported leaderboard')
  if(group==='agent') return 1
  if(group!=='human') throw new RangeError('Unsupported division')
  return 200 * size*(size+1)/2
}

export function eligible(ms,size,group) {
  return Number.isInteger(ms) && ms>=minimumTime(size,group) && ms<1e9
}

export function rankingBest(history,current,shared,size,group) {
  const times=[history.best,...history.recent.map(run=>run.ms),current,shared]
    .filter(ms=>ms!=null).map(Math.round).filter(ms=>eligible(ms,size,group))
  return times.length ? Math.min(...times) : null
}

// A public link chooses only the displayed ranking, never the playing identity.
export function rankingLink(hash) {
  const match=/^#ranking=(human|agent)-(5|10|100)$/.exec(hash)
  return match ? {group:match[1],size:Number(match[2])} : null
}
