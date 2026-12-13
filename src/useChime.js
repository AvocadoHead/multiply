import {useCallback, useLayoutEffect, useRef} from 'react'

function tick(audio) {
  if (document.hidden || audio?.state !== 'running') return
  const now = audio.currentTime
  const tone = audio.createOscillator()
  const level = audio.createGain()
  tone.frequency.setValueAtTime(985, now)
  tone.frequency.exponentialRampToValueAtTime(860, now + 0.042)
  level.gain.setValueAtTime(0, now)
  level.gain.linearRampToValueAtTime(0.026, now + 0.004)
  level.gain.exponentialRampToValueAtTime(0.0001, now + 0.105)
  tone.connect(level)
  level.connect(audio.destination)
  tone.onended = () => {
    tone.disconnect()
    level.disconnect()
  }
  tone.start(now)
  tone.stop(now + 0.11)
  return () => level.disconnect()
}

export function useChime(enabled, active, elapsedMs) {
  const context = useRef(null)
  const silence = useRef(null)
  const second = Math.floor(elapsedMs / 1000)
  const previous = useRef({second, playing:false})

  // iOS may only allow resume inside the gesture itself, before React commits.
  const unlock = useCallback(event => {
    if (!event?.isTrusted || document.hidden) return
    const Audio = window.AudioContext || window.webkitAudioContext
    if (!Audio) return
    try {
      if (!context.current || context.current.state === 'closed') context.current = new Audio()
      const audio = context.current
      if (audio.state !== 'running') audio.resume().catch(() => {})
    } catch { /* Audio is optional on restricted devices. */ }
  }, [])

  useLayoutEffect(() => {
    if (!enabled) return
    // A context already created by the enable button gets one preview on unlock.
    const sample = context.current
    function preview() {
      if (sample?.state !== 'running') return
      sample.removeEventListener('statechange', preview)
      silence.current = tick(sample)
    }
    function mute() {
      if (!document.hidden) return
      sample?.removeEventListener('statechange', preview)
      silence.current?.()
    }
    sample?.addEventListener('statechange', preview)
    preview()
    const gestures = ['pointerdown', 'touchend', 'keydown', 'click']
    gestures.forEach(type => window.addEventListener(type, unlock, true))
    document.addEventListener('visibilitychange', mute)
    return () => {
      gestures.forEach(type => window.removeEventListener(type, unlock, true))
      document.removeEventListener('visibilitychange', mute)
      sample?.removeEventListener('statechange', preview)
      silence.current?.()
      context.current?.close().catch(() => {})
      context.current = null
    }
  }, [enabled, unlock])

  useLayoutEffect(() => {
    const last = previous.current
    const playing = enabled && active
    previous.current = {second, playing}
    if (playing && last.playing && second > last.second) silence.current = tick(context.current)
    if (!playing && last.playing) silence.current?.()
  }, [enabled, active, second])

  return unlock
}
