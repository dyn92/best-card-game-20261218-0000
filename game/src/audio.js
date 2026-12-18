// audio.js — every sound is synthesized with WebAudio: no files, no network.
// Card flips are filtered noise, hits are low thumps, spells are little arpeggios.

let ctx = null;
let muted = false;

function ensureCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function tone(freq, dur = 0.15, type = 'sine', gain = 0.12, delay = 0, slideTo = null) {
  if (muted) return;
  const ac = ensureCtx();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur = 0.08, gain = 0.08, freq = 1800, delay = 0) {
  if (muted) return;
  const ac = ensureCtx();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const buffer = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const g = ac.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  select()  { tone(660, 0.07, 'triangle', 0.06); },
  draw()    { noise(0.09, 0.05, 2600); },
  play()    { noise(0.1, 0.1, 1200); tone(196, 0.16, 'triangle', 0.1, 0.02); },
  attune()  { tone(880, 0.14, 'sine', 0.09); tone(1318, 0.2, 'sine', 0.07, 0.07); },
  kindle()  { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, 'triangle', 0.09, i * 0.06)); },
  spell()   { tone(392, 0.3, 'sawtooth', 0.045, 0, 1174); },
  hit()     { tone(110, 0.18, 'sine', 0.2, 0, 55); noise(0.07, 0.12, 500); },
  heroHit() { tone(82, 0.3, 'sine', 0.26, 0, 41); noise(0.14, 0.14, 320); },
  death()   { tone(330, 0.35, 'triangle', 0.1, 0, 82); noise(0.2, 0.06, 700); },
  heal()    { tone(587, 0.2, 'sine', 0.08); tone(880, 0.28, 'sine', 0.07, 0.1); },
  error()   { tone(160, 0.14, 'square', 0.05); },
  turn()    { tone(440, 0.1, 'triangle', 0.07); tone(587, 0.14, 'triangle', 0.07, 0.08); },
  win()     { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.4, 'triangle', 0.12, i * 0.13)); },
  lose()    { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'triangle', 0.11, i * 0.17)); },
};
