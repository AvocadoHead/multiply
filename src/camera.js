export const overview = {scale:1,x:0,y:0}

// In ordered practice the only target is row a, column b. Otherwise
// measure the two mirrored cells as one subject, keeping both in frame.
export function pairFrame([a,b], size, ordered=false) {
  const middle=(a+b)/2
  const span=(ordered ? 1 : Math.abs(a-b)+1)/(size+1)
  const large=size>10
  const padding=large ? .035 : .075
  const cap=large ? 9 : 2.08
  const room=(1-2*padding)/span
  if(room<=1.12) return overview
  const scale=Math.min(cap,room)
  // The small board tilts toward its lower-left corner. Leave extra room
  // for the perspective and the hand-controlled wobble at both ends.
  const half=(.5-padding)-span*scale/2
  const shift=n=>{
    const offset=(n-size/2)/(size+1)
    const residual=Math.min(Math.max(0,half),Math.abs(offset)*(large ? .68 : .4))
    return Math.sign(offset)*residual-offset*scale
  }
  return {scale,x:shift(ordered ? b : middle),y:-shift(ordered ? a : middle)}
}

export function frameTransform({scale,x,y}) {
  return `translate3d(${x*100}%,${y*100}%,0) scale(${scale})`
}

// Keep the axis and the first ten cells in view. The old grid occupies
// 11×11 of the expanded board's 101×101 units, flush to bottom left.
export function classicCorner(size=100, classic=10) {
  const scale=(size+1)/(classic+1)
  return {scale,x:(scale-1)/2,y:-(scale-1)/2}
}
