import React, {memo} from 'react'
import {boardArea} from './game.js'

// A broad ink stroke passes over its faint, dry outline as squares fill in.
// A square on the diagonal has no distinct reflection.
const ZenProgress = memo(function ZenProgress({game}) {
  const filled=game.deck.slice(0,game.times.length).reduce((n,[a,b])=>n+(a===b ? 1 : 2),0)
  const area=boardArea(game)
  // Keep the SVG dash units constant when changing ranges. Interpolating
  // 100 previous units against a new length of 25 can flash a full ring.
  const remaining=100-100*filled/area
  const path='M35 8 C47 14 48 30 39 39 C29 49 10 44 5 31 C0 17 11 4 23 4 Q30 4 35 8'
  return <svg className="enso" viewBox="0 0 50 50" aria-hidden="true" data-filled={filled} data-complete={filled===area} fill="none">
    <defs>
      <mask id="ink-arc" maskUnits="userSpaceOnUse" x="0" y="0" width="50" height="50">
        <path d={path} stroke="white" pathLength={100} strokeDasharray={100}
          strokeDashoffset={remaining} className="brush"/>
      </mask>
      <g id="enso-outline" fill="currentColor">
        <path fillRule="evenodd" d="M35 6 C48 12 51 30 40 40 C28 51 9 45 4 32 C-2 17 10 3 23 3.5 Q30 3.3 35 6 Z M34 10 C24 2 8 9 6 23 C4 38 25 51 37 37 C45 28 42 15 34 10 Z"/>
        <path d="M42 10 Q54 26 41 40 Q52 25 42 10 M5 16 C10 4 24 0 33 4 C22 1.5 12 5 5 16" opacity=".6"/>
      </g>
    </defs>
    <use href="#enso-outline" opacity=".28"/>
    <use href="#enso-outline" mask="url(#ink-arc)" className="ink"/>
    <circle cx="35" cy="8" r="1.9" fill="currentColor" className="ink"/>
  </svg>
})
export default ZenProgress
