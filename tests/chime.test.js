import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createPlayer, playBeat, playFeedback} from '../src/useChime.js'

// Trace scheduling and envelopes without opening a real audio device.
function mockAudio() {
  function parameter() {
    return {
      points: [],
      setValueAtTime(value, time) { this.points.push([value, time]) },
      setTargetAtTime(value, time) { this.points.push([value, time]) },
      linearRampToValueAtTime(value, time) { this.points.push([value, time]) },
      exponentialRampToValueAtTime(value, time) { this.points.push([value, time]) },
    }
  }
  const voices = []
  const audio = Object.assign(new EventTarget(), {
    state: 'running',
    currentTime: 3,
    createGain() {
      return {
        gain: parameter(),
        connect(node) { this.output = node },
        disconnect() { this.disconnected = true },
      }
    },
    createOscillator() {
      const voice = {
        ...this.createGain(),
        frequency: parameter(),
        start(time) { this.startTime = time },
        stop(time) { this.endTime = time },
      }
      voices.push(voice)
      return voice
    }
  })
  return {audio, voices}
}

function render(mode, second) {
  const {audio, voices} = mockAudio()
  const stop = playBeat(audio, mode, second)
  return {audio, voices, stop}
}

for (const mode of ['tick','bell']) {
  test(mode + ' alternates pitch and fades to silence within one beat', () => {
    const {voices} = render(mode, 1)
    const pitch = v => v.frequency.points[0][0]
    assert.equal(voices.length, mode === 'tick' ? 1 : 3)
    assert.ok(pitch(voices[0]) > pitch(render(mode, 2).voices[0]))
    assert.equal(pitch(voices[0]), pitch(render(mode, 3).voices[0]))
    let peak = 0
    for (const voice of voices) {
      const {points} = voice.output.gain
      assert.equal(voice.startTime, 3)
      assert.deepEqual(points[0], [0, 3])
      assert.ok(points[1][1] > 3)
      peak += points[1][0]
      assert.deepEqual(points.at(-1), [0, voice.endTime])
      assert.ok(voice.endTime < 4)
    }
    assert.ok(peak > 0 && peak < 0.02)
  })
}

test('muting a bell fades all partials together and releases the nodes', () => {
  const {audio, voices, stop} = render('bell', 1)
  const output = voices[0].output.output
  audio.currentTime += 0.05
  stop()
  assert.deepEqual(output.gain.points, [[1, audio.currentTime], [0, audio.currentTime + 0.008]])
  for (const voice of voices) {
    assert.equal(voice.output.output, output)
    assert.ok(!output.disconnected)
    voice.onended()
    assert.ok(voice.disconnected && voice.output.disconnected)
  }
  assert.ok(output.disconnected)
})

test('spoken practice keeps the same gentle pitch with a shorter, softer tail', () => {
  const normal = mockAudio(), quiet = mockAudio()
  playFeedback(normal.audio, false, false)
  playFeedback(quiet.audio, false, true)
  const peak = voice => voice.output.gain.points[1][0]
  assert.equal(normal.voices.length, 2)
  assert.equal(quiet.voices.length, 2)
  quiet.voices.forEach((voice, i) => {
    const full = normal.voices[i]
    assert.deepEqual(voice.frequency.points, full.frequency.points)
    assert.ok(peak(voice) <= peak(full) / 2 && peak(voice) > 0)
    assert.ok(voice.endTime < full.endTime && full.endTime < normal.audio.currentTime + 0.35)
  })
})

test('the last answer rings four overlapping wind chimes, resolving with the final wave', () => {
  const {audio, voices} = mockAudio()
  playFeedback(audio, true, true)
  const roots = voices.filter((_, i) => i % 3 === 0)
  assert.deepEqual(roots.map(v => v.frequency.points[0][0]), [659.26, 880, 783.99, 523.25])
  assert.deepEqual(roots.map(v => v.startTime), [3, 3.21, 3.43, 3.73])
  assert.ok(roots.every(v => v.endTime > roots.at(-1).startTime))
  assert.ok(Math.abs(roots.at(-1).endTime - audio.currentTime - 3.4) < 0.001)
  for (const v of voices) {
    assert.deepEqual(v.output.gain.points[0], [0, v.startTime])
    assert.deepEqual(v.output.gain.points.at(-1), [0, v.endTime])
    assert.ok(v.endTime <= audio.currentTime + 3.4)
    assert.ok(v.output.gain.points[1][0] < 0.02)
  }
})

test('timer and confirmation share volume and can be muted independently', () => {
  const {audio, voices} = mockAudio()
  const player = createPlayer(audio)
  const confirm = () => player.play('feedback', out => playFeedback(audio, true, false, out))
  player.setVolume(0.45)
  player.play('beat', out => playBeat(audio, 'tick', 1, out))
  const beat = voices[0].output.output
  player.stop('feedback')
  assert.deepEqual(beat.gain.points, [])
  player.stop('beat')
  assert.equal(beat.gain.points.at(-1)[0], 0)
  confirm()
  const melody = voices[1].output.output
  player.stop('beat')
  assert.deepEqual(melody.gain.points, [])
  assert.equal(melody.output, beat.output)
  player.setVolume(0.2)
  player.setVolume(0)
  assert.deepEqual(melody.output.gain.points, [[0.45,3], [0.2,3], [0,3]])
  assert.equal(melody.gain.points.at(-1)[0], 0)
  confirm()
  assert.equal(voices.length, 13)
  assert.equal(render('off', 1).voices.length, 0)
})

test('music continues independently beneath speech and cues without doubling on repeated gestures', () => {
  const {audio, voices} = mockAudio()
  const player = createPlayer(audio)
  player.setVolume(0.45)
  player.setMusic(true)
  const phrase = voices.slice()
  assert.equal(phrase.length, 4)
  const mix = phrase[0].output.output
  const bed = mix.output
  player.setMusic(true, true)
  player.setMusic(true, true)
  player.setVolume(0.6)
  player.setMusic(true, false)
  assert.deepEqual(bed.gain.points, [[1,3],[0.4,3],[1,3]])
  assert.equal(voices.length, 4)
  player.play('feedback', out => playFeedback(audio, false, true, out))
  const bell = voices[4].output.output
  assert.equal(bell.output, bed.output)
  player.stop('feedback')
  assert.deepEqual(mix.gain.points, [])
  audio.currentTime = phrase.at(-1).endTime
  phrase.at(-1).onended()
  assert.equal(voices.length, 10)
  assert.equal(voices[6].startTime, audio.currentTime)
  assert.notEqual(voices[6].frequency.points[0][0], phrase[0].frequency.points[0][0])
  player.setVolume(0)
  assert.equal(mix.gain.points.at(-1)[0], 0)
  for (const voice of voices) {
    if (!voice.disconnected) voice.onended()
  }
  assert.ok(bed.disconnected && mix.disconnected)
  player.setMusic(true)
  assert.equal(voices.length, 10, 'No new phrases after mute, even on a late ended event')
})

test('pausing the music leaves the ending intact and cancels unsounded notes', () => {
  const {audio, voices} = mockAudio()
  const player = createPlayer(audio)
  player.setVolume(1)
  player.setMusic(true, true)
  const melody = voices.at(-1)
  assert.equal(melody.output.output.output.gain.points[0][0], 0.4)
  player.play('feedback', out => playFeedback(audio, true, true, out))
  player.setMusic(false)
  assert.ok(melody.endTime < melody.startTime)
  assert.deepEqual(voices.at(-1).output.output.gain.points, [])
  melody.onended()
  assert.equal(voices.length, 16)
})

test('a pending unlock cannot replay a canceled cue or stack previews', () => {
  const {audio, voices} = mockAudio()
  audio.state = 'suspended'
  const player = createPlayer(audio)
  const preview = () => player.play('feedback', out => playFeedback(audio, false, false, out))
  player.setVolume(0.45)
  preview()
  player.stop()
  audio.state = 'running'
  audio.dispatchEvent(new Event('statechange'))
  assert.equal(voices.length, 0)
  audio.state = 'suspended'
  preview()
  preview()
  audio.state = 'running'
  audio.dispatchEvent(new Event('statechange'))
  assert.equal(voices.length, 2)
})
