// audio.js — every sound is synthesized live with WebAudio: no audio files,
// no network requests. A soft plip when planting, filtered noise for the
// watering can, a little rising arpeggio for harvest, a coin ding, and a
// short jingle when the day ends.

let actx = null;
let bus = null;
let silent = false;

export function ensureAudio() {
  if (actx) {
    if (actx.state === 'suspended') actx.resume();
    return;
  }
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return;
  actx = new Ctor();
  bus = actx.createGain();
  bus.gain.value = 0.35;
  bus.connect(actx.destination);
}

export function toggleMute() {
  silent = !silent;
  if (bus) bus.gain.value = silent ? 0 : 0.35;
  return silent;
}

export function isMuted() {
  return silent;
}

function beep(hz, delay, len, wave = 'sine', loud = 0.5) {
  if (!actx || silent) return;
  const start = actx.currentTime + delay;
  const osc = actx.createOscillator();
  const amp = actx.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(hz, start);
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(loud, start + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + len);
  osc.connect(amp);
  amp.connect(bus);
  osc.start(start);
  osc.stop(start + len + 0.05);
}

function hiss(delay, len, cutoff, loud = 0.4) {
  if (!actx || silent) return;
  const start = actx.currentTime + delay;
  const count = Math.max(1, Math.floor(actx.sampleRate * len));
  const buf = actx.createBuffer(1, count, actx.sampleRate);
  const chan = buf.getChannelData(0);
  for (let i = 0; i < count; i++) chan[i] = (Math.random() * 2 - 1) * (1 - i / count);
  const src = actx.createBufferSource();
  src.buffer = buf;
  const filt = actx.createBiquadFilter();
  filt.type = 'lowpass';
  filt.frequency.value = cutoff;
  const amp = actx.createGain();
  amp.gain.setValueAtTime(loud, start);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + len);
  src.connect(filt);
  filt.connect(amp);
  amp.connect(bus);
  src.start(start);
}

export function plantSound() {
  beep(240, 0, 0.12, 'triangle', 0.5);
  beep(360, 0.05, 0.1, 'sine', 0.3);
}

export function waterSound() {
  hiss(0, 0.45, 1800, 0.5);
  hiss(0.1, 0.35, 2600, 0.3);
  beep(540, 0.05, 0.08, 'sine', 0.12);
  beep(680, 0.18, 0.08, 'sine', 0.1);
}

export function harvestSound() {
  [523, 659, 784, 1047].forEach((f, i) => beep(f, i * 0.07, 0.16, 'triangle', 0.4));
}

export function coinSound() {
  beep(988, 0, 0.09, 'sine', 0.35);
  beep(1319, 0.07, 0.18, 'sine', 0.3);
}

export function clickSound() {
  beep(700, 0, 0.05, 'square', 0.15);
}

export function errorSound() {
  beep(160, 0, 0.15, 'sawtooth', 0.2);
}

export function daySound() {
  [392, 523, 659, 784].forEach((f, i) => beep(f, i * 0.09, 0.22, 'triangle', 0.35));
}

export function wiltSound() {
  beep(300, 0, 0.2, 'sine', 0.25);
  beep(210, 0.12, 0.3, 'sine', 0.25);
}
