// Times and deck indices stay aligned, including the inherited 10×10 corner.
// Ties keep the first occurrence so the highlights never move after reopening.
export function extremes(times) {
  let fastest=0,slowest=0
  for(let i=1;i<times.length;i++) {
    if(times[i]<times[fastest]) fastest=i
    if(times[i]>times[slowest]) slowest=i
  }
  return [fastest,slowest]
}

// Preview this round locally without sending a score. The service returns
// the first twenty entries and the browser's own previously shared best.
export function compareRound(score,{players,me}) {
  if(score==null || !players.length) return null
  const faster=players.filter(p=>p.number!==me?.number && p.best<score)
  const lowerBound=players.length===20 && players.at(-1).best<score
  const gap=!lowerBound && faster.length ? score-faster.at(-1).best : null
  if(me?.best===score) return {rank:me.rank,shared:true,gap}
  return {rank:faster.length+1,lowerBound,gap}
}
