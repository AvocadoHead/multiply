import {test} from 'node:test'
import assert from 'node:assert/strict'
import {playBeat} from '../src/useChime.js'

// Trace scheduling and envelopes without opening a real audio device.
function render(mode, second) {
  function parameter() {
    return {
      points: [],
      setValueAtTime(value, time) { this.points.push([value, time]) },
      linearRampToValueAtTime(value, time) { this.points.push([value, time]) },
      exponentialRampToValueAtTime(value, time) { this.points.push([value, time]) },
    }
  }
  const voices = []
  const audio = {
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
  }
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
