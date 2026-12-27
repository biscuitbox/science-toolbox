// 악기와 북: 모든 소리를 여기서 직접 만든다(음원 파일 없음). 효과음(sound.js)과 배경음악(songs.js)이 함께 쓴다.
// 실시간 AudioContext와 미리 그려 두는 OfflineAudioContext에서 똑같이 동작한다.

export const hz = midi => 440 * 2 ** ((midi - 69) / 12);
const noises = new WeakMap();
/** 1초짜리 잡음. 시드를 고정해 언제나 같은 소리가 난다 */
function noiseOf(ctx) {
  if (noises.has(ctx)) return noises.get(ctx);
  const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0); let s = 20261226;
  for (let i = 0; i < d.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = s / 2147483648 - 1; }
  noises.set(ctx, b); return b;
}
/** 소리 크기의 모양: attack 동안 커지고, hold만큼 머문 뒤 release 동안 사라진다 */
function shape(ctx, out, t, vol, attack, hold, release) {
  const g = ctx.createGain(), p = g.gain;
  p.setValueAtTime(0, t); p.linearRampToValueAtTime(vol, t + attack); if (hold) p.setValueAtTime(vol, t + attack + hold);
  p.exponentialRampToValueAtTime(vol / 1000, t + attack + hold + release); p.linearRampToValueAtTime(0, t + attack + hold + release + 0.01);
  g.connect(out); return [g, t + attack + hold + release + 0.02];
}
/** 음 하나. to: 미끄러져 갈 높이 */
export function tone(ctx, out, t, f, { type = 'sine', vol = 0.2, attack = 0.005, hold = 0, release = 0.2, to, detune = 0 } = {}) {
  const [g, end] = shape(ctx, out, t, vol, attack, hold, release), o = ctx.createOscillator();
  o.type = type; o.detune.value = detune; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + attack + hold + release);
  o.connect(g); o.start(t); o.stop(end); return o;
}
/** 잡음 한 번. from → to로 필터가 움직인다 */
export function noise(ctx, out, t, { vol = 0.2, attack = 0.002, hold = 0, release = 0.1, filter = 'bandpass', from = 1000, to, q = 0.8 } = {}) {
  const [g, end] = shape(ctx, out, t, vol, attack, hold, release), s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
  s.buffer = noiseOf(ctx); s.loop = true; f.type = filter; f.Q.value = q; f.frequency.setValueAtTime(from, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + attack + hold + release);
  s.connect(f).connect(g); s.start(t); s.stop(end);
}
function soft(ctx, out, t, freq, to, len) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.9; f.frequency.setValueAtTime(freq, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + len); f.connect(out); return f; }

/** 가락 악기: (ctx, out, 시각, 진동수, 길이(초), 크기) */
export const VOICES = {
  marimba: (c, o, t, f, d, v) => { tone(c, o, t, f, { vol: v, release: 0.42 }); tone(c, o, t, f * 4, { vol: v * 0.22, release: 0.09 }); },
  round: (c, o, t, f, d, v) => { const e = { attack: 0.025, hold: Math.max(0, d * 0.55), release: 0.28 }; tone(c, o, t, f, { ...e, vol: v }); tone(c, o, t, f * 2, { ...e, vol: v * 0.18 }); },
  flute: (c, o, t, f, d, v) => { tone(c, o, t, f, { type: 'triangle', vol: v, attack: 0.03, hold: Math.max(0, d * 0.6), release: 0.12 }); noise(c, o, t, { vol: v * 0.16, attack: 0.01, release: 0.09, from: f * 3, q: 1.5 }); },
  bell: (c, o, t, f, d, v) => { tone(c, o, t, f, { vol: v * 0.8, release: 1.3 }); tone(c, o, t, f * 2.76, { vol: v * 0.2, release: 0.5 }); tone(c, o, t, f * 5.4, { vol: v * 0.07, release: 0.15 }); },
  pluck: (c, o, t, f, d, v) => { const lp = soft(c, o, t, f * 7, f * 1.6, 0.22); tone(c, lp, t, f, { type: 'sawtooth', vol: v * 0.7, attack: 0.003, release: 0.34 }); tone(c, lp, t, f * 2, { type: 'triangle', vol: v * 0.25, attack: 0.003, release: 0.16 }); },
  lead: (c, o, t, f, d, v) => { const lp = soft(c, o, t, Math.min(5200, f * 5)); for (const cents of [-6, 6]) tone(c, lp, t, f, { type: 'sawtooth', detune: cents, vol: v * 0.38, attack: 0.008, hold: d * 0.6, release: 0.1 }); },
  brass: (c, o, t, f, d, v) => { const lp = soft(c, o, t, f * 2.2, f * 5, Math.min(0.18, d)); for (const cents of [-5, 5]) tone(c, lp, t, f, { type: 'sawtooth', detune: cents, vol: v * 0.42, attack: 0.045, hold: d * 0.65, release: 0.16 }); },
  // 전자칠판과 노트북 스피커는 낮은 소리가 약해 배음을 섞는다
  bass: (c, o, t, f, d, v) => { const e = { attack: 0.01, hold: d * 0.4, release: 0.16 }; tone(c, o, t, f, { ...e, type: 'triangle', vol: v }); tone(c, o, t, f * 2, { ...e, vol: v * 0.45 }); tone(c, o, t, f * 3, { ...e, vol: v * 0.2 }); },
  drive: (c, o, t, f, d, v) => { const lp = soft(c, o, t, f * 9, f * 3, 0.12); tone(c, lp, t, f, { type: 'sawtooth', vol: v * 0.8, hold: d * 0.4, release: 0.08 }); tone(c, o, t, f, { vol: v * 0.5, hold: d * 0.4, release: 0.08 }); },
  pad: (c, o, t, f, d, v) => { const lp = soft(c, o, t, 1400); for (const cents of [-7, 7]) tone(c, lp, t, f, { type: 'triangle', detune: cents, vol: v * 0.5, attack: 0.35, hold: Math.max(0.05, d - 0.5), release: 0.6 }); },
};
/** 북과 타악기: (ctx, out, 시각, 크기) */
export const DRUMS = {
  kick: (c, o, t, v) => { tone(c, o, t, 150, { to: 48, vol: v, attack: 0.002, release: 0.17 }); tone(c, o, t, 300, { to: 95, vol: v * 0.25, attack: 0.002, release: 0.05 }); },
  puff: (c, o, t, v) => { tone(c, o, t, 120, { to: 62, vol: v * 0.8, attack: 0.008, release: 0.16 }); noise(c, o, t, { vol: v * 0.12, release: 0.05, filter: 'lowpass', from: 700 }); },
  boom: (c, o, t, v) => { tone(c, o, t, 118, { to: 52, vol: v, attack: 0.003, release: 0.42 }); noise(c, o, t, { vol: v * 0.35, release: 0.12, filter: 'lowpass', from: 420 }); },
  snare: (c, o, t, v) => { noise(c, o, t, { vol: v * 0.7, release: 0.12, from: 2300, q: 0.6 }); tone(c, o, t, 210, { to: 150, vol: v * 0.4, release: 0.08 }); },
  hat: (c, o, t, v) => noise(c, o, t, { vol: v, release: 0.035, filter: 'highpass', from: 6500 }),
  shake: (c, o, t, v) => noise(c, o, t, { vol: v, attack: 0.02, release: 0.05, from: 5200, q: 1.2 }),
  wood: (c, o, t, v) => { tone(c, o, t, 880, { to: 760, vol: v, attack: 0.001, release: 0.06 }); tone(c, o, t, 1760, { vol: v * 0.3, attack: 0.001, release: 0.025 }); },
  hand: (c, o, t, v) => { tone(c, o, t, 260, { to: 190, vol: v, attack: 0.002, release: 0.11 }); noise(c, o, t, { vol: v * 0.3, release: 0.03, from: 1500 }); },
};
