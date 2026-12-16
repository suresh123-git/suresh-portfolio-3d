// Optional train sounds, made in the browser (no audio files): a low rumble while the train moves
// and a two-note chime on arrival, and spoken station announcements. Off unless the visitor turns them on; the choice is remembered.
let ctx
let rumble // { src, gain }
let on = false
try { on = localStorage.getItem('metro-sound') === 'on' } catch { /* private mode */ }

export const soundOn = () => on
export function setSound(v) {
  on = v
  try { localStorage.setItem('metro-sound', v ? 'on' : 'off') } catch { /* private mode */ }
  if (v) { audio(); unlockVoice() } // created inside the click, so the browser lets it play
  else { stopRumble(0.1); window.speechSynthesis?.cancel() }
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

// Station announcements in the browser's own speech voice, like a metro: "Next station: Coforge"
// as the train leaves, "This is Akrivia" after the chime. A woman's English voice is preferred,
// an Indian English one first; what is on offer depends on the visitor's device.
const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined
const FEMALE = /female|woman|zira|heera|veena|neerja|kalpana|swara|samantha|karen|moira|tessa|fiona|victoria|serena|susan|hazel|libby|sonia|aria|jenny|ava|allison|catherine|kate/i
let voice
function pickVoice() {
  const all = synth?.getVoices() || []
  const en = all.filter((v) => /^en[-_]/i.test(v.lang))
  const female = en.filter((v) => FEMALE.test(v.name))
  voice = female.find((v) => /IN$/i.test(v.lang)) || female.find((v) => /GB$/i.test(v.lang)) || female[0] ||
    en.find((v) => /IN$/i.test(v.lang)) || en[0] || null
}
if (synth) {
  pickVoice()
  synth.addEventListener?.('voiceschanged', pickVoice)
}

function say(text, delay = 0) {
  if (!on || !synth) return
  const u = new SpeechSynthesisUtterance(text)
  u.lang = voice?.lang || 'en-IN'
  try { if (voice) u.voice = voice } catch { /* a voice the browser won't take: its default then */ }
  u.rate = 0.95
  u.pitch = 1.1
  u.volume = 0.9
  setTimeout(() => on && synth.speak(u), delay)
}

// a new departure replaces anything not yet spoken (say, after tapping ▶ twice)
export function announceNext(label) {
  if (!on || !synth) return
  if (synth.pending || synth.speaking) synth.cancel()
  say(`Next station: ${label}.`)
}
export function announceHere(label) {
  say(`This is ${label === 'Entrance' ? 'the Entrance' : label}.`, 900) // after the ding-dong
}
// some browsers (iPhone Safari) only speak once speech has started inside a tap
export function unlockVoice() {
  if (!synth) return
  const u = new SpeechSynthesisUtterance(' ')
  u.volume = 0
  synth.speak(u)
}
