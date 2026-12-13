import {useCallback, useLayoutEffect, useRef} from 'react'

// Each beat is a separate, short sound. The game clock supplies the rhythm.
export function playBeat(audio, mode, second) {
  const now = audio.currentTime
  const output = audio.createGain()
  output.connect(audio.destination)
  let voices = 0

  function partial(hz, peak, attack, length, endHz) {
    const tone = audio.createOscillator()
    const level = audio.createGain()
    tone.frequency.setValueAtTime(hz, now)
    if (endHz) tone.frequency.exponentialRampToValueAtTime(endHz, now + 0.04)
    level.gain.setValueAtTime(0, now)
    level.gain.linearRampToValueAtTime(peak, now + attack)
    level.gain.exponentialRampToValueAtTime(0.00003, now + length - 0.01)
    level.gain.linearRampToValueAtTime(0, now + length)
    tone.connect(level)
    level.connect(output)
    voices++
    tone.onended = () => {
      tone.disconnect()
      level.disconnect()
      if (--voices === 0) output.disconnect()
    }
    tone.start(now)
    tone.stop(now + length)
  }

  const high = second % 2 === 1
  if (mode === 'bell') {
    // E5 and C5 with two faint, faster-decaying bell partials.
    const pitch = high ? 659.26 : 523.25
    partial(pitch, 0.011, 0.012, 0.78)
    partial(pitch * 2.007, 0.002, 0.009, 0.39)
    partial(pitch * 2.72, 0.001, 0.007, 0.18)
  } else {
    partial(high ? 920 : 745, 0.016, 0.004, 0.10, high ? 775 : 620)
  }

  return () => {
    if (!voices) return
    // Fade the combined sound to avoid a click when opening a dialog or mic.
    output.gain.setValueAtTime(1, audio.currentTime)
    output.gain.linearRampToValueAtTime(0, audio.currentTime + 0.008)
  }
}

export function useChime(mode, active, elapsedMs) {
  const enabled = mode === 'tick' || mode === 'bell'
  const context = useRef(null)
  const silence = useRef(null)
  const lastBeatAt = useRef(-Infinity)
  const second = Math.floor(elapsedMs / 1000)
  const previous = useRef({second, mode, playing:false})

  const stop = useCallback(() => {
    silence.current?.()
    silence.current = null
  }, [])

  // iOS may only allow resume inside the gesture itself, before React commits.
  const unlock = useCallback(event => {
    if (!event?.isTrusted || document.hidden) return
    const Audio = window.AudioContext || window.webkitAudioContext
    if (!Audio) return
    try {
      if (!context.current || context.current.state === 'closed') context.current = new Audio()
      const audio = context.current
      if (audio.state !== 'running') audio.resume().catch(() => {})
      return audio
    } catch { /* Audio is optional on restricted devices. */ }
  }, [])

  const preview = useCallback((event, nextMode) => {
    stop()
    if (nextMode !== 'tick' && nextMode !== 'bell') return
    const audio = unlock(event)
    if (!audio) return
    function play() {
      if (audio.state !== 'running') return
      stop()
      if (document.hidden) return
      lastBeatAt.current = audio.currentTime
      silence.current = playBeat(audio, nextMode, 1)
    }
    if (audio.state === 'running') return play()
    // Never replay an old selection if a much later gesture unlocks audio.
    const timeout = setTimeout(stop, 800)
    audio.addEventListener('statechange', play)
    silence.current = () => {
      clearTimeout(timeout)
      audio.removeEventListener('statechange', play)
    }
  }, [unlock, stop])

  useLayoutEffect(() => {
    if (!enabled) return
    function mute() {
      if (document.hidden) stop()
    }
    const gestures = ['pointerdown', 'touchend', 'keydown', 'click']
    gestures.forEach(type => window.addEventListener(type, unlock, true))
    document.addEventListener('visibilitychange', mute)
    return () => {
      gestures.forEach(type => window.removeEventListener(type, unlock, true))
      document.removeEventListener('visibilitychange', mute)
      stop()
      context.current?.close().catch(() => {})
      context.current = null
      lastBeatAt.current = -Infinity
    }
  }, [enabled, unlock, stop])

  useLayoutEffect(() => {
    const last = previous.current
    const playing = enabled && active
    previous.current = {second, mode, playing}
    if ((!playing && last.playing) || second < last.second) stop()
    if (!playing || !last.playing || last.mode !== mode || second <= last.second) return
    const audio = context.current
    // A delayed render or a preview near the boundary should not cause a double tap.
    if (document.hidden || audio?.state !== 'running' || audio.currentTime - lastBeatAt.current < 0.35) return
    stop()
    lastBeatAt.current = audio.currentTime
    silence.current = playBeat(audio, mode, second)
  }, [mode, enabled, active, second, stop])

  return preview
}
