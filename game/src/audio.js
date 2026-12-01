// audio.js — every sound is synthesized with WebAudio: no audio files, no network.
// A soft plip for planting, filtered noise for the watering can, a little arpeggio
// for harvest, a coin ding, and a day-end jingle.

let ctx = null;
let master = null;
let muted = false;

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.35;
  master.connect(ctx.destination);
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.35;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(freq, start, dur, type = 'sine', vol = 0.5) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(start, dur, filterFreq, vol = 0.4) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + start;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  src.start(t0);
}

export function plantSound() {
  tone(220, 0, 0.12, 'triangle', 0.5);
  tone(330, 0.05, 0.1, 'sine', 0.3);
}

export function waterSound() {
  noise(0, 0.45, 1800, 0.5);
  noise(0.1, 0.35, 2600, 0.3);
  tone(520, 0.05, 0.08, 'sine', 0.12);
  tone(660, 0.18, 0.08, 'sine', 0.1);
}

export function harvestSound() {
  [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.07, 0.16, 'triangle', 0.4));
}

export function coinSound() {
  tone(988, 0, 0.09, 'sine', 0.35);
  tone(1319, 0.07, 0.18, 'sine', 0.3);
}

export function clickSound() {
  tone(700, 0, 0.05, 'square', 0.15);
}

export function errorSound() {
  tone(160, 0, 0.15, 'sawtooth', 0.2);
}

export function daySound() {
  [392, 523, 659, 784].forEach((f, i) => tone(f, i * 0.09, 0.22, 'triangle', 0.35));
}

export function wiltSound() {
  tone(300, 0, 0.2, 'sine', 0.25);
  tone(210, 0.12, 0.3, 'sine', 0.25);
}
