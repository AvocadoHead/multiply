import {useCallback, useLayoutEffect, useRef} from 'react'

// One gain per cue lets us silence an entire melody, including future notes.
function playNotes(audio, destination, score) {
  const now = audio.currentTime
  const output = audio.createGain()
  output.connect(destination)
  let voices = 0
  function partial(hz, peak, attack, length, offset = 0, endHz) {
    const start = now + offset
    const tone = audio.createOscillator()
    const level = audio.createGain()
    tone.frequency.setValueAtTime(hz, start)
    if (endHz) tone.frequency.exponentialRampToValueAtTime(endHz, start + 0.04)
    level.gain.setValueAtTime(0, start)
    level.gain.linearRampToValueAtTime(peak, start + attack)
    level.gain.exponentialRampToValueAtTime(0.00003, start + length - 0.01)
    level.gain.linearRampToValueAtTime(0, start + length)
    tone.connect(level)
    level.connect(output)
    voices++
    tone.onended = () => {
      tone.disconnect()
      level.disconnect()
      if (--voices === 0) output.disconnect()
    }
    tone.start(start)
    tone.stop(start + length)
  }
  score(partial)
  return () => {
    if (!voices) return
    output.gain.setValueAtTime(1, audio.currentTime)
    output.gain.linearRampToValueAtTime(0, audio.currentTime + 0.008)
  }
}

export function playBeat(audio, mode, second, destination = audio.destination) {
  if (mode !== 'tick' && mode !== 'bell') return
  const high = second % 2 === 1
  return playNotes(audio, destination, partial => {
    if (mode === 'tick') {
      partial(high ? 920 : 745, 0.016, 0.004, 0.10, 0, high ? 775 : 620)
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
    function note(pitch, offset, duration, peak) {
      partial(pitch, peak, 0.018, duration, offset)
      partial(pitch * 2, peak * 0.12, 0.012, duration * 0.55, offset)
    }
    // Keep spoken practice clear with a shorter, quieter response.
    if (!finished) return note(523.25, 0, quiet ? 0.21 : 0.32, quiet ? 0.010 : 0.020)
    // G4 → C5 → E5 → C5. Let the last note ring out.
    note(392, 0, 0.47, 0.018)
    note(523.25, 0.21, 0.49, 0.020)
    note(659.26, 0.43, 0.53, 0.016)
    note(523.25, 0.73, 0.83, 0.020)
  })
}

// A single context and master gain survive preference changes. Each new cue
// replaces the previous one, even if the browser is still unlocking audio.
export function createPlayer(audio) {
  const master = audio.createGain()
  master.connect(audio.destination)
  let current = null
  let volume
  function stop(kind) {
    if (!current || (kind && kind !== current.kind)) return
    current.cancel()
    current = null
  }
  function setVolume(value) {
    const gain = Math.min(1, Math.max(0, Number(value) || 0))
    if (gain === volume) return
    if (!gain) stop()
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
  return {audio, stop, setVolume, play}
}

export function useChime(mode, active, elapsedMs, volume = 0.45, feedbackEnabled = true) {
  const ticking = mode === 'tick' || mode === 'bell'
  const audible = volume > 0 && (ticking || feedbackEnabled)
  const player = useRef(null)
  const lastCueAt = useRef(-Infinity)
  const second = Math.floor(elapsedMs / 1000)
  const previous = useRef({second, mode, playing:false})

  // iOS may only allow resume inside a trusted gesture, before React commits.
  const unlock = useCallback(event => {
    if (!event?.isTrusted || document.hidden) return
    const Audio = window.AudioContext || window.webkitAudioContext
    if (!Audio) return
    try {
      if (!player.current || player.current.audio.state === 'closed') {
        player.current = createPlayer(new Audio())
        lastCueAt.current = -Infinity
      }
      const {audio} = player.current
      if (audio.state !== 'running') audio.resume().catch(() => {})
      return player.current
    } catch { /* Audio is optional on restricted devices. */ }
  }, [])

  useLayoutEffect(() => {
    if (!audible) return
    const gestures = ['pointerdown', 'touchend', 'keydown', 'click']
    gestures.forEach(type => window.addEventListener(type, unlock, true))
    return () => gestures.forEach(type => window.removeEventListener(type, unlock, true))
  }, [audible, unlock])

  useLayoutEffect(() => {
    function stop() { player.current?.stop() }
    function mute() { if (document.hidden) stop() }
    document.addEventListener('visibilitychange', mute)
    window.addEventListener('pagehide', stop)
    return () => {
      document.removeEventListener('visibilitychange', mute)
      window.removeEventListener('pagehide', stop)
      stop()
      player.current?.audio.close().catch(() => {})
      player.current = null
    }
  }, [])

  useLayoutEffect(() => {
    player.current?.setVolume(volume)
    if (!feedbackEnabled) player.current?.stop('feedback')
    if (!ticking) player.current?.stop('beat')
  }, [volume, feedbackEnabled, ticking])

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

  return {preview, confirm, previewConfirm}
}
