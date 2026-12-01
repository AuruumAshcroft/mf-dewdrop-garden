// audio.js — every sound is synthesized live with WebAudio: no audio files,
// no network requests. All sounds live in one data table (SOUNDS); one
// generic player walks the steps of a named sound. A soft plip when
// planting, filtered noise for the watering can, a little rising arpeggio
// for harvest, a coin ding, and a short jingle when the day ends.

let actx = null;
let bus = null;
let silent = false;

// Step encoding — each step is an array whose first item is the kind:
//   ['t', hz, delay, len, wave, loud]  — one oscillator tone
//   ['n', delay, len, cutoff, loud]    — one burst of filtered noise
const SOUNDS = {
  plant: [
    ['t', 240, 0, 0.12, 'triangle', 0.5],
    ['t', 360, 0.05, 0.1, 'sine', 0.3],
  ],
  water: [
    ['n', 0, 0.45, 1800, 0.5],
    ['n', 0.1, 0.35, 2600, 0.3],
    ['t', 540, 0.05, 0.08, 'sine', 0.12],
    ['t', 680, 0.18, 0.08, 'sine', 0.1],
  ],
  harvest: [
    ['t', 523, 0, 0.16, 'triangle', 0.4],
    ['t', 659, 0.07, 0.16, 'triangle', 0.4],
    ['t', 784, 0.14, 0.16, 'triangle', 0.4],
    ['t', 1047, 0.21, 0.16, 'triangle', 0.4],
  ],
  coin: [
    ['t', 988, 0, 0.09, 'sine', 0.35],
    ['t', 1319, 0.07, 0.18, 'sine', 0.3],
  ],
  click: [['t', 700, 0, 0.05, 'square', 0.15]],
  error: [['t', 160, 0, 0.15, 'sawtooth', 0.2]],
  day: [
    ['t', 392, 0, 0.22, 'triangle', 0.35],
    ['t', 523, 0.09, 0.22, 'triangle', 0.35],
    ['t', 659, 0.18, 0.22, 'triangle', 0.35],
    ['t', 784, 0.27, 0.22, 'triangle', 0.35],
  ],
  wilt: [
    ['t', 300, 0, 0.2, 'sine', 0.25],
    ['t', 210, 0.12, 0.3, 'sine', 0.25],
  ],
};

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

function playTone(hz, delay, len, wave, loud) {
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

function playNoise(delay, len, cutoff, loud) {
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

function play(name) {
  if (!actx || silent) return;
  for (const step of SOUNDS[name] || []) {
    if (step[0] === 't') playTone(step[1], step[2], step[3], step[4], step[5]);
    else playNoise(step[1], step[2], step[3], step[4]);
  }
}

export function plantSound() {
  play('plant');
}

export function waterSound() {
  play('water');
}

export function harvestSound() {
  play('harvest');
}

export function coinSound() {
  play('coin');
}

export function clickSound() {
  play('click');
}

export function errorSound() {
  play('error');
}

export function daySound() {
  play('day');
}

export function wiltSound() {
  play('wilt');
}
