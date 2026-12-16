import {side} from './game.js'

// A fresh 100×100 game can have a partially solved 10×10 corner.
export function cornerGrid(game) {
  const deck=game.deck.slice(0,game.times.length).filter(([r,c])=>r<=side && c<=side)
  return {deck,times:game.times.slice(0,deck.length)}
}

// Rewind both layers in place if replay interrupted the reveal.
export function reverseExpansion(sheet) {
  const layers=sheet.getAnimations({subtree:true}).filter(animation=>
    ['open-grid','fold-grid','show-axes'].includes(animation.animationName))
  // play() at time zero with a negative rate would seek to the far end.
  if(layers.every(layer=>!layer.currentTime)) return []
  for(const layer of layers) {
    layer.playbackRate=-2.4
    layer.play()
  }
  return layers
}

// A single radial front crosses all the values in paper coordinates. Keep
// the grid, factors, paper drift and any remaining finish glow independent.
export function clearInk(sheet,game) {
  const options={duration:420,easing:'ease-in-out',fill:'forwards'}
  const map=sheet.querySelector('.large-grid > .large-map')
  if(map) {
    return [map.animate([{'--ink-radius':'100%'},{'--ink-radius':'-15%'}],{...options,duration:1060})]
  }
  const extent=game.range?.[0]===1 && game.range[1]===5 ? 5 : side
  const center=(extent+1)/2
  const outer=Math.SQRT2*(extent-1)/2
  const inner=extent%2 ? 0 : Math.SQRT1_2
  return Array.from(sheet.querySelectorAll('td[data-filled=true] .product'),value=>{
    const {row,col}=value.parentElement.dataset
    const distance=Math.hypot(row-center,col-center)
    const delay=640*(outer-distance)/(outer-inner)
    return value.animate([{opacity:1,scale:1},{opacity:0,scale:.82}],{...options,delay})
  })
}
