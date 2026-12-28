// Optional train sounds, made in the browser (no audio files): a low rumble while the train moves
// and a two-note chime on arrival, and recorded station announcements. Off unless the visitor turns them on; the choice is remembered.
let ctx
let rumble // { src, gain }
let on = false
try { on = localStorage.getItem('metro-sound') === 'on' } catch { /* private mode */ }

export const soundOn = () => on
export function setSound(v) {
  on = v
  try { localStorage.setItem('metro-sound', v ? 'on' : 'off') } catch { /* private mode */ }
  if (v) { audio(); loadVoice() } // created inside the click, so the browser lets it play
  else { stopRumble(0.1); stopVoice() }
  rainSound()
}

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return null
    ctx = new AC()
  }
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}

function noise(c) {
  // brown noise: a deep, even rumble
  const len = c.sampleRate * 2
  const buf = c.createBuffer(1, len, c.sampleRate)
  const d = buf.getChannelData(0)
  let last = 0
  for (let i = 0; i < len; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02
    d[i] = last * 3.5
  }
  return buf
}
let noiseBuf

export function startRumble() {
  if (!on || rumble) return
  const c = audio()
  if (!c) return
  noiseBuf ||= noise(c)
  const src = c.createBufferSource()
  src.buffer = noiseBuf
  src.loop = true
  const low = c.createBiquadFilter()
  low.type = 'lowpass'
  low.frequency.value = 220
  // the clack of the wheels over rail joints: a slow wobble in loudness
  const wob = c.createOscillator()
  wob.frequency.value = 3.2
  const wobGain = c.createGain()
  wobGain.gain.value = 0.05
  const gain = c.createGain()
  gain.gain.setValueAtTime(0, c.currentTime)
  gain.gain.linearRampToValueAtTime(0.16, c.currentTime + 0.8)
  wob.connect(wobGain).connect(gain.gain)
  src.connect(low).connect(gain).connect(c.destination)
  src.start()
  wob.start()
  rumble = { src, wob, gain }
}

export function stopRumble(fade = 0.7) {
  if (!rumble || !ctx) return
  const { src, wob, gain } = rumble
  rumble = null
  const t = ctx.currentTime
  gain.gain.cancelScheduledValues(t)
  gain.gain.setValueAtTime(gain.gain.value, t)
  gain.gain.linearRampToValueAtTime(0, t + fade)
  src.stop(t + fade + 0.05)
  wob.stop(t + fade + 0.05)
}

// Rain: a soft, steady hiss while it falls
let raining = false
let rain // { src, gain }
export function setRain(v) { raining = v; rainSound() }
function rainSound() {
  const want = on && raining
  if (want === !!rain) return
  const c = audio()
  if (!c) return
  const t = c.currentTime
  if (!want) {
    const { src, gain } = rain
    rain = null
    gain.gain.cancelScheduledValues(t)
    gain.gain.setValueAtTime(gain.gain.value, t)
    gain.gain.linearRampToValueAtTime(0, t + 0.8)
    src.stop(t + 0.9)
    return
  }
  const buf = c.createBuffer(1, c.sampleRate * 3, c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  const src = c.createBufferSource()
  src.buffer = buf
  src.loop = true
  const band = c.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = 1500
  band.Q.value = 0.4
  const gain = c.createGain()
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(0.05, t + 1.5)
  src.connect(band).connect(gain).connect(c.destination)
  src.start()
  rain = { src, gain }
}

export function chime() {
  if (!on) return
  const c = audio()
  if (!c) return
  const notes = [659.25, 523.25] // E5 then C5: the station "ding-dong"
  notes.forEach((f, i) => {
    const t = c.currentTime + 0.05 + i * 0.42
    const o = c.createOscillator()
    o.type = 'sine'
    o.frequency.value = f
    const g = c.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.18, t + 0.02)
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.4)
    o.connect(g).connect(c.destination)
    o.start(t)
    o.stop(t + 1.5)
  })
}

// Station announcements: short recordings in a soft voice (made with tools/make_voice.py), "Next
// station: Coforge" as the train leaves and "This is Akrivia" after the chime. They download only
// once sound is on (about 230 KB for all of them).
const clips = new Map() // 'akrivia-here' -> Promise<AudioBuffer>
let ids = []
let speaking // the clip playing now
export function voiceStations(list) {
  ids = list
  if (on) loadVoice()
}
function loadVoice() {
  const c = audio()
  if (!c) return
  for (const id of ids) {
    for (const kind of ['here', 'next']) {
      const key = `${id}-${kind}`
      if (clips.has(key)) continue
      const p = fetch(`./voice/${key}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
        .then((b) => new Promise((res, rej) => c.decodeAudioData(b, res, rej)))
      p.catch(() => clips.delete(key)) // tried again next time
      clips.set(key, p)
    }
  }
}
function stopVoice() {
  try { speaking?.stop() } catch { /* already ended */ }
  speaking = null
}
function playClip(key, delay = 0) {
  if (!on) return
  const c = audio()
  const p = c && clips.get(key)
  if (!p) return
  const asked = c.currentTime
  p.then((buf) => {
    if (!on || c.currentTime - asked > 1.5) return // too late to be useful (still downloading)
    stopVoice()
    const src = c.createBufferSource()
    src.buffer = buf
    const g = c.createGain()
    g.gain.value = 0.9
    src.connect(g).connect(c.destination)
    src.start(c.currentTime + Math.max(0, delay - (c.currentTime - asked)))
    speaking = src
  }, () => {})
}
export const announceNext = (id) => playClip(`${id}-next`, 0.15)
export const announceHere = (id) => playClip(`${id}-here`, 0.95) // after the ding-dong
