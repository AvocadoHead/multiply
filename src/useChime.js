import {useCallback, useLayoutEffect, useRef} from 'react'

// One gain per cue lets us silence an entire melody, including future notes.
function playNotes(audio, destination, score, onSilence) {
  const now = audio.currentTime
  const output = audio.createGain()
  output.connect(destination)
  const voices = new Map()
  let canceled = false
  function partial(hz, peak, attack, length, offset = 0, {endHz, hold = 0, then} = {}) {
    const start = now + offset
    const tone = audio.createOscillator()
    const level = audio.createGain()
    tone.frequency.setValueAtTime(hz, start)
    if (endHz) tone.frequency.exponentialRampToValueAtTime(endHz, start + 0.04)
    level.gain.setValueAtTime(0, start)
    level.gain.linearRampToValueAtTime(peak, start + attack)
    if (hold) level.gain.linearRampToValueAtTime(peak * 0.88, start + attack + hold)
    level.gain.exponentialRampToValueAtTime(0.00003, start + length - 0.01)
    level.gain.linearRampToValueAtTime(0, start + length)
    tone.connect(level)
    level.connect(output)
    voices.set(tone, start + length)
    tone.onended = () => {
      tone.disconnect()
      level.disconnect()
      voices.delete(tone)
      if (then && !canceled) then()
      if (!voices.size) {
        output.disconnect()
        onSilence?.()
      }
    }
    tone.start(start)
    tone.stop(start + length)
  }
  score(partial, now)
  return (fade = 0.008) => {
    if (canceled || !voices.size) return
    canceled = true
    const end = audio.currentTime + fade
    output.gain.setValueAtTime(1, audio.currentTime)
    output.gain.linearRampToValueAtTime(0, end)
    for (const [tone, until] of voices) if (until > end) tone.stop(end)
  }
}

export function playBeat(audio, mode, second, destination = audio.destination) {
  if (mode !== 'tick' && mode !== 'bell') return
  const high = second % 2 === 1
  return playNotes(audio, destination, partial => {
    if (mode === 'tick') {
      partial(high ? 920 : 745, 0.016, 0.004, 0.10, 0, {endHz:high ? 775 : 620})
      return
    }
    const pitch = high ? 659.26 : 523.25
    partial(pitch, 0.011, 0.012, 0.78)
    partial(pitch * 2.007, 0.002, 0.009, 0.39)
    partial(pitch * 2.72, 0.001, 0.007, 0.18)
  })
}

export function playFeedback(audio, finished, quiet, destination = audio.destination) {
  return playNotes(audio, destination, partial => {
    function bell(pitch, offset, duration, peak) {
      partial(pitch, peak, 0.020, duration, offset)
      partial(pitch * 2.007, peak * 0.16, 0.012, duration * 0.55, offset)
      if (finished) partial(pitch * 2.72, peak * 0.065, 0.008, duration * 0.25, offset)
    }
    // Keep spoken practice clear with a shorter, quieter response.
    if (!finished) return bell(523.25, 0, quiet ? 0.21 : 0.34, quiet ? 0.008 : 0.016)
    // Four overlapping wind chimes, settling on C over the final wave.
    bell(659.26, 0, 2.24, 0.016)
    bell(880, 0.21, 1.82, 0.011)
    bell(783.99, 0.43, 2.08, 0.013)
    bell(523.25, 0.73, 2.67, 0.018)
  })
}

// Each melody note releases into the next chord while the low notes linger.
// The audio clock drives the phrases, independently of game or speech events.
const score = [
  [261.63, 392, 659.26], [220, 329.63, 523.25], [196, 293.66, 440], [220, 261.63, 587.33],
  [261.63, 329.63, 783.99], [164.81, 329.63, 659.26], [196, 293.66, 587.33], [196, 261.63, 392]
]

function startMusic(audio, master, listening) {
  const bed = audio.createGain()
  bed.connect(master)
  let index = 0
  let quiet = listening
  bed.gain.setValueAtTime(quiet ? 0.4 : 1, audio.currentTime)
  const stop = playNotes(audio, bed, (note, start) => {
    function phrase() {
      const [root, harmony, melody] = score[index++ % score.length]
      const at = audio.currentTime - start
      note(root, 0.012, 1.85, 10.8, at, {hold:4.6})
      note(harmony, 0.007, 2.6, 9.8, at + 0.32, {hold:3.5})
      note(root * 2.003, 0.002, 2.2, 9.2, at + 0.12, {hold:3.3})
      note(melody, 0.006, 0.45, 4.8, at + 1.65, {then:phrase})
    }
    phrase()
  }, () => bed.disconnect())
  return {
    stop:() => stop(0.09),
    duck(next) {
      if (quiet === next) return
      quiet = next
      bed.gain.setTargetAtTime(quiet ? 0.4 : 1, audio.currentTime, quiet ? 0.06 : 0.4)
    }
  }
}

// Confirmation and timer cues replace one another but leave the music intact.
export function createPlayer(audio) {
  const master = audio.createGain()
  master.connect(audio.destination)
  let current = null
  let music = null
  let volume
  function setMusic(enabled, listening = false) {
    if (enabled && volume) {
      if (music) music.duck(listening)
      else music = startMusic(audio, master, listening)
    } else {
      music?.stop()
      music = null
    }
  }
  function stop(kind) {
    if (!current || (kind && kind !== current.kind)) return
    current.cancel()
    current = null
  }
  function setVolume(value) {
    const gain = Math.min(1, Math.max(0, Number(value) || 0))
    if (gain === volume) return
    if (!gain) {
      stop()
      setMusic(false)
    }
    if (volume == null) master.gain.setValueAtTime(gain, audio.currentTime)
    else master.gain.setTargetAtTime(gain, audio.currentTime, 0.005)
    volume = gain
  }
  function play(kind, render) {
    if (!volume) return
    stop()
    function run() {
      if (audio.state !== 'running') return
      stop()
      current = {kind, cancel:render(master)}
    }
    if (audio.state === 'running') return run()
    // A later gesture should never replay an old answer or preview.
    const timeout = setTimeout(stop, 800)
    audio.addEventListener('statechange', run)
    current = {kind, cancel() {
      clearTimeout(timeout)
      audio.removeEventListener('statechange', run)
    }}
  }
  return {audio, stop, setVolume, setMusic, play}
}

export function useChime(mode, active, elapsedMs, volume = 0.45, feedbackEnabled = true,
  {music = false, playing = false, listening = false} = {}) {
  const ticking = mode === 'tick' || mode === 'bell'
  const musical = music && playing
  const audible = volume > 0 && (ticking || feedbackEnabled || musical)
  const player = useRef(null)
  const lastCueAt = useRef(-Infinity)
  const second = Math.floor(elapsedMs / 1000)
  const previous = useRef({second, mode, playing:false})

  const sync = useCallback(() => {
    player.current?.setVolume(volume)
    player.current?.setMusic(musical && !document.hidden, listening)
  }, [volume, musical, listening])

  // iOS may only allow resume inside a trusted gesture, before React commits.
  const unlock = useCallback(event => {
    if (!event?.isTrusted || document.hidden) return
    const Audio = window.AudioContext || window.webkitAudioContext
    if (!Audio) return
    try {
      if (!player.current || player.current.audio.state === 'closed') {
        player.current = createPlayer(new Audio())
        lastCueAt.current = -Infinity
        sync()
      }
      const {audio} = player.current
      if (audio.state !== 'running') audio.resume().catch(() => {})
      return player.current
    } catch { /* Audio is optional on restricted devices. */ }
  }, [sync])

  useLayoutEffect(() => {
    if (!audible) return
    const gestures = ['pointerdown', 'touchend', 'keydown', 'click']
    gestures.forEach(type => window.addEventListener(type, unlock, true))
    return () => gestures.forEach(type => window.removeEventListener(type, unlock, true))
  }, [audible, unlock])

  useLayoutEffect(() => {
    function stop() {
      player.current?.stop()
      player.current?.setMusic(false)
    }
    window.addEventListener('pagehide', stop)
    return () => {
      window.removeEventListener('pagehide', stop)
      stop()
      player.current?.audio.close().catch(() => {})
      player.current = null
    }
  }, [])

  useLayoutEffect(() => {
    function visibility() {
      if (document.hidden) player.current?.stop()
      sync()
    }
    sync()
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pageshow', sync)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pageshow', sync)
    }
  }, [sync])

  useLayoutEffect(() => {
    if (!feedbackEnabled) player.current?.stop('feedback')
    if (!ticking) player.current?.stop('beat')
  }, [feedbackEnabled, ticking])

  const cue = useCallback((kind, level, render) => {
    const output = player.current
    if (!output || document.hidden || !(level > 0)) return
    output.setVolume(level)
    output.play(kind, destination => {
      lastCueAt.current = output.audio.currentTime
      return render(output.audio, destination)
    })
  }, [])

  function preview(event, nextMode) {
    if (nextMode !== 'tick' && nextMode !== 'bell') return player.current?.stop('beat')
    if (volume > 0 && unlock(event))
      cue('beat', volume, (audio, out) => playBeat(audio, nextMode, 1, out))
  }
  function confirm(finished = false) {
    if (feedbackEnabled)
      cue('feedback', volume, (audio, out) => playFeedback(audio, finished, !active, out))
  }
  function previewConfirm(event, level = volume) {
    if (!(level > 0)) return player.current?.stop()
    if (unlock(event)) cue('feedback', level, (audio, out) => playFeedback(audio, false, false, out))
  }

  useLayoutEffect(() => {
    const last = previous.current
    const playing = ticking && active && volume > 0
    previous.current = {second, mode, playing}
    if ((!playing && last.playing) || second < last.second) player.current?.stop('beat')
    if (!playing || !last.playing || last.mode !== mode || second <= last.second) return
    const audio = player.current?.audio
    if (audio?.state !== 'running' || audio.currentTime - lastCueAt.current < 0.35) return
    cue('beat', volume, (audio, out) => playBeat(audio, mode, second, out))
  }, [mode, ticking, active, second, volume, cue])

  return {preview, confirm, previewConfirm, enableMusic:unlock}
}
