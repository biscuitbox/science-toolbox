// 소리: 북, 장독 합창, 반주, 효과음. 음원 파일 없이 모두 여기서 만든다.
// 묵직하게 들리게 하는 방법: 북마다 "딱(닿는 소리) + 퍽(음이 뚝 떨어지는 몸통) + 웅(낮은 울림)"을 겹치고, 내가 북을 치는 순간 반주를 잠깐 눌러 자리를 비운다.
import { COMMANDS } from './beat.js';
import { ZONES } from './data.js';

export const hz = midi => 440 * 2 ** ((midi - 69) / 12);
let ctx = null, out = null, hits = null, band = null, choir = null, room = null, noiseBuf = null, volume = 0.85;

/** 브라우저는 누르기 전에 소리를 못 내게 한다. 첫 누름에서 부른다 */
export function wake() {
  if (!ctx) build(new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }));
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  return ctx;
}
const curveOf = (drive, top) => { const a = new Float32Array(2049); for (let i = 0; i < 2049; i++) a[i] = Math.tanh((i / 1024 - 1) * drive) / Math.tanh(drive) * top; return a; };
/** 실시간이 아닌 OfflineAudioContext에서도 같은 소리가 난다(시험용) */
export function build(c) {
  ctx = c; const gain = v => { const g = c.createGain(); g.gain.value = v; return g; }, soft = (d, top) => { const w = c.createWaveShaper(); w.curve = curveOf(d, top); return w; };
  noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate); const a = noiseBuf.getChannelData(0); let s = 11;
  for (let i = 0; i < a.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; a[i] = s / 2147483648 - 1; }
  // 전체: 살짝 밀어 넣어 크게 들리게 하고, 위는 둥글려 찢어지지 않게 한다. 크기 조절은 그 뒤에서 한다
  const master = gain(1); out = gain(volume); const low = c.createBiquadFilter(), air = c.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 110; low.gain.value = -2.5; air.type = 'highshelf'; air.frequency.value = 2400; air.gain.value = 6;
  master.connect(low).connect(air).connect(soft(1.6, 0.93)).connect(out).connect(c.destination);
  // 북은 따로 한 번 더 눌러 단단하게
  hits = gain(1.15); hits.connect(soft(1.8, 0.95)).connect(master);
  band = gain(1); band.connect(master); choir = gain(1); choir.connect(master);
  // 옥상 마당 같은 짧은 울림
  const ir = c.createBuffer(2, c.sampleRate * 0.7, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = (s / 2147483648 - 1) * (1 - i / d.length) ** 3.2; } }
  const conv = c.createConvolver(), cutLow = c.createBiquadFilter(); conv.buffer = ir; cutLow.type = 'highpass'; cutLow.frequency.value = 220;
  room = gain(0.32); room.connect(cutLow).connect(conv).connect(master);
  const send = gain(0.3); hits.connect(send).connect(room); choir.connect(room);
}
export const now = () => ctx?.currentTime ?? 0;
/** 지금 귀에 들리는 순간. 스피커로 나가는 동안의 늦음을 뺀다 */
export const heard = () => ctx ? ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0) : 0;
export const setVolume = v => { volume = v; if (out) out.gain.setTargetAtTime(v, ctx.currentTime, 0.02); };
export const ready = () => ctx?.state === 'running';
/** 북 치는 순간 반주를 눌렀다 놓는다 */
function duck(t, depth = 0.45, back = 0.2) { const g = band.gain; g.cancelScheduledValues(t); g.setTargetAtTime(depth, t, 0.004); g.setTargetAtTime(1, t + 0.05, back / 3); }

function env(t, vol, attack, hold, release, to) {
  const g = ctx.createGain(), p = g.gain, end = t + attack + hold + release;
  p.setValueAtTime(0, t); p.linearRampToValueAtTime(vol, t + attack); if (hold) p.setValueAtTime(vol, t + attack + hold);
  p.exponentialRampToValueAtTime(Math.max(1e-5, vol / 1000), end); g.connect(to); return [g, end + 0.02];
}
/** 음 하나. fall: 이 시간 안에 slide 높이로 뚝 떨어진다 */
function tone(t, f, { type = 'sine', vol = 0.2, attack = 0.003, hold = 0, release = 0.2, slide, fall, to = band, detune = 0 } = {}) {
  const [g, end] = env(t, vol, attack, hold, release, to), o = ctx.createOscillator();
  o.type = type; o.detune.value = detune; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, fall ? t + fall : end - 0.02); o.connect(g); o.start(t); o.stop(end);
}
function hiss(t, { vol = 0.2, attack = 0.001, hold = 0, release = 0.1, type = 'bandpass', from = 1000, slide, q = 0.8, to = band } = {}) {
  const [g, end] = env(t, vol, attack, hold, release, to), n = ctx.createBufferSource(), f = ctx.createBiquadFilter();
  n.buffer = noiseBuf; n.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); if (slide) f.frequency.exponentialRampToValueAtTime(slide, end - 0.02); n.connect(f).connect(g); n.start(t, (t * 7.13) % 0.9); n.stop(end);
}

// ── 내가 치는 북 네 개 ── to를 바꾸면 반주에도 쓴다
const HITS = {
  // 큰북: 가죽을 때리는 소리, 230→52Hz로 떨어지는 몸통, 오래 남는 울림. 작은 스피커에서도 들리게 배음을 섞는다
  kung: (t, v, to) => { hiss(t, { to, vol: v * 0.7, release: 0.03, from: 1700, q: 0.5 }); tone(t, 230, { to, slide: 54, fall: 0.06, vol: v * 1.05, attack: 0.001, hold: 0.03, release: 0.42 }); tone(t, 170, { to, type: 'triangle', slide: 98, fall: 0.09, vol: v * 0.5, attack: 0.001, release: 0.2 }); hiss(t, { to, vol: v * 0.5, release: 0.13, type: 'lowpass', from: 500 }); },
  // 나무 도마 + 손뼉: 세 번 겹쳐 친 듯 두껍게
  ttak: (t, v, to) => { for (const d of [0, 0.009, 0.019]) hiss(t + d, { to, vol: v * 0.75, release: d ? 0.09 : 0.018, from: 1650, q: 0.9 }); tone(t, 760, { to, slide: 430, fall: 0.03, vol: v * 0.65, attack: 0.001, release: 0.085 }); tone(t, 220, { to, slide: 130, fall: 0.04, vol: v * 0.5, attack: 0.001, release: 0.1 }); },
  // 놋뚜껑: 어긋난 쇳소리 여러 개와 시원한 심벌
  chaeng: (t, v, to) => { for (const [f, k, r] of [[587, 0.3, 0.55], [881, 0.2, 0.45], [1373, 0.22, 0.6], [2217, 0.15, 0.42], [3411, 0.1, 0.3]]) tone(t, f, { to, type: 'triangle', vol: v * k, attack: 0.001, release: r }); hiss(t, { to, vol: v * 0.5, release: 0.42, type: 'highpass', from: 4200 }); tone(t, 190, { to, slide: 80, fall: 0.05, vol: v * 0.6, attack: 0.001, release: 0.14 }); },
  // 김 빠지는 밸브: 뿜는 바람과 위로 휘는 휘파람
  ppi: (t, v, to) => { hiss(t, { to, vol: v * 0.75, attack: 0.004, hold: 0.04, release: 0.2, from: 2600, slide: 7000, q: 1.1 }); tone(t, 880, { to, type: 'square', slide: 1760, fall: 0.07, vol: v * 0.2, attack: 0.004, hold: 0.06, release: 0.12 }); tone(t, 880, { to, slide: 1760, fall: 0.07, vol: v * 0.4, attack: 0.004, hold: 0.06, release: 0.14 }); tone(t, 150, { to, slide: 70, fall: 0.05, vol: v * 0.55, attack: 0.001, release: 0.13 }); },
};
/** 내 북. perfect면 한 겹 더 울린다 */
export function drum(id, { vol = 0.9, t = now(), perfect = false } = {}) {
  if (!ctx) return; duck(t); HITS[id](t, vol, hits);
  if (perfect) { tone(t, 65, { to: hits, vol: 0.5, slide: 44, attack: 0.002, release: 0.4 }); tone(t + 0.01, 2093, { to: hits, vol: 0.1, release: 0.25 }); tone(t + 0.05, 3136, { to: hits, vol: 0.07, release: 0.25 }); }
}

// ── 장독 합창 ── 톱니파를 모음 모양으로 걸러 사람 목소리처럼 만든다
const VOWELS = { a: [800, 1250, 2700], eo: [590, 960, 2550], o: [430, 780, 2500], u: [330, 760, 2300], eu: [370, 1450, 2400], i: [300, 2250, 3000], e: [500, 1850, 2600] };
function sing(t, midi, vowel, len, vol, size, bend = 0.94) {
  const f = hz(midi), [g, end] = env(t, vol, 0.014, Math.max(0.02, len - 0.09), 0.09, choir), o = ctx.createOscillator(), o2 = ctx.createOscillator();
  for (const [k, cents] of [[o, -7], [o2, 8]]) { k.type = 'sawtooth'; k.detune.value = cents; k.frequency.setValueAtTime(f * bend, t); k.frequency.exponentialRampToValueAtTime(f, t + 0.045); }
  const mix = ctx.createGain(); mix.gain.value = 0.6; o.connect(mix); o2.connect(mix);
  VOWELS[vowel].forEach((v, i) => { const b = ctx.createBiquadFilter(), k = ctx.createGain(); b.type = 'bandpass'; b.frequency.value = v * size; b.Q.value = [4.5, 7, 8][i]; k.gain.value = [2.6, 1.7, 0.75][i]; mix.connect(b).connect(k).connect(g); });
  const body = ctx.createBiquadFilter(), low = ctx.createGain(); body.type = 'lowpass'; body.frequency.value = 480; low.gain.value = 0.35; mix.connect(body).connect(low).connect(g);
  hiss(t, { to: choir, vol: vol * 0.3, release: 0.03, from: 2500 * size });
  for (const k of [o, o2]) { k.start(t); k.stop(end); }
}
/** 여럿이 지르는 기합 */
function shout(t, vowel, vol = 1) { for (const [m, s, d] of [[50, 0.86, 0], [55, 1, 0.012], [62, 1.1, 0.02], [67, 1.22, 0.008]]) sing(t + d, m, vowel, 0.17, 0.13 * vol, s, 1.18); hiss(t, { to: choir, vol: 0.11 * vol, attack: 0.01, release: 0.14, from: 1500, q: 0.6 }); }
const SCALES = [[0, 2, 4, 7, 9], [0, 2, 5, 7, 9], [0, 2, 4, 7, 9], [0, 3, 5, 7, 10]];
const note = (zone, deg) => ZONES[zone].root + SCALES[zone][((deg % 5) + 5) % 5] + 12 * Math.floor(deg / 5);
const VOL = { tong: 0.24, gil: 0.2, kko: 0.09 }, SIZE = { tong: 0.86, gil: 1, kko: 1.2 }, OCT = { tong: -12, gil: 0, kko: 12 };

/** 장독 차례의 한 박을 부른다. n: 몇째 박(0~3), heat: 피버 단계(0~2) */
export function chant(id, n, t, beat, { zone = 0, heat = 0, vol = 1 } = {}) {
  const { song, tune } = COMMANDS[id], part = song[n], len = beat / part.length;
  part.forEach(([, vowel], i) => {
    const deg = tune[n][Math.min(i, tune[n].length - 1)], at = t + i * len, d = part.length === 1 ? beat * 0.62 : len * 0.82;
    for (const [j, k] of ['tong', 'gil', 'kko'].entries()) sing(at + j * 0.01, note(zone, deg) + OCT[k], vowel, d, VOL[k] * vol, SIZE[k]);
    if (heat) sing(at + 0.015, note(zone, deg + 2), vowel, d, 0.13 * vol, 1.06);
  });
  if (n === 3) shout(t + beat / 2, id === 'guard' ? 'u' : 'e', heat ? 1 : 0.75);
}

// ── 반주 ── 한 박을 열여섯째 음표 넷으로 나눠 예약한다. 글자: x 세게, o 여리게, . 쉼
const kit = {
  kick: (t, v) => { tone(t, 190, { slide: 50, fall: 0.05, vol: v, attack: 0.001, hold: 0.02, release: 0.2 }); hiss(t, { vol: v * 0.3, release: 0.012, from: 3000 }); },
  snare: (t, v) => { hiss(t, { vol: v * 0.8, release: 0.15, from: 2100, q: 0.5 }); tone(t, 240, { slide: 160, fall: 0.03, type: 'triangle', vol: v * 0.6, attack: 0.001, release: 0.1 }); },
  hat: (t, v) => hiss(t, { vol: v, release: 0.035, type: 'highpass', from: 7200 }),
  open: (t, v) => hiss(t, { vol: v, release: 0.16, type: 'highpass', from: 6400 }),
  // 장구처럼 낮은 쪽(궁)과 높은 쪽(따)
  gung: (t, v) => { tone(t, 150, { slide: 84, fall: 0.07, vol: v, attack: 0.001, release: 0.22 }); hiss(t, { vol: v * 0.2, release: 0.02, from: 900 }); },
  dda: (t, v) => { tone(t, 520, { slide: 390, fall: 0.03, type: 'triangle', vol: v * 0.7, attack: 0.001, release: 0.06 }); hiss(t, { vol: v * 0.7, release: 0.03, from: 3400 }); },
};
const LOUD = { kick: 0.62, snare: 0.36, hat: 0.1, open: 0.12, gung: 0.4, dda: 0.24 };
const GROOVE = {
  idle: { gung: ['x...', '..o.', 'x...', '..o.'], dda: ['..o.', 'x...', '..o.', 'x.o.'] },
  mine: { kick: ['x...', '..o.', 'x...', '..o.'], hat: ['x.xo', 'x.xo', 'x.xo', 'x.xo'], gung: ['..oo', '....', '..oo', '..ox'], dda: ['....', '...o', '....', '.o.o'] },
  sing: { kick: ['x..o', '..x.', 'x..o', '..x.'], snare: ['....', 'x...', '....', 'x..o'], hat: ['x.xo', 'x.xo', 'x.xo', 'x.xo'], gung: ['x.o.', '..x.', 'x.o.', 'x.xx'], dda: ['..xo', '.o.x', '..xo', '.x.x'] },
  mineHot: { kick: ['x...', 'x...', 'x...', 'x...'], open: ['..x.', '..x.', '..x.', '..x.'], hat: ['x.oo', 'x.oo', 'x.oo', 'x.oo'], dda: ['....', 'x...', '....', 'x.xx'] },
  singHot: { kick: ['x...', 'x..x', 'x...', 'x.x.'], snare: ['....', 'x..o', '....', 'x.xx'], open: ['..x.', '..x.', '..x.', '..x.'], hat: ['xoxo', 'xoxo', 'xoxo', 'xoxo'], gung: ['x.ox', '..x.', 'x.ox', 'x.xx'], dda: ['.oxo', 'xo.x', '.oxo', 'xoxx'] },
};
const ROOTS = [0, 0, 3, 2], RIFF = [[7, null, 5, 7], [null, 8, 7, 5], [7, null, 5, 4], [5, null, 7, 9]];
/** b: 처음부터 센 박, mine: 내 차례인지, calling: 장독이 노래하는지, heat: 피버 단계 */
export function backing(b, t, beat, { zone, mine, calling, heat = 0 }) {
  const n = b % 4, turn = Math.floor(b / 8), q = beat / 4, deg = ROOTS[turn % 4], root = note(zone, deg) - 24, on = calling || heat;
  const g = GROOVE[!on ? 'idle' : (mine ? 'mine' : 'sing') + (heat ? 'Hot' : '')];
  for (const k in g) [...g[k][n]].forEach((s, i) => { if (s !== '.') kit[k](t + i * q, LOUD[k] * (s === 'x' ? 1 : 0.5)); });
  // 박자를 알려 주는 놋쇠 소리. 내 차례 바로 앞 두 박은 높아진다
  const cue = !mine && n >= 2; tone(t, cue ? 1568 : n === 0 ? 1175 : 880, { type: 'triangle', vol: mine ? 0.19 : cue ? 0.2 : 0.06, attack: 0.001, release: 0.07 });
  if (n === 0 && mine === false && calling) { hiss(t, { vol: 0.28, release: 0.75, type: 'highpass', from: 4600 }); }
  // 낮은 줄: 톱니파를 걸러 으르렁거리게
  const bass = (at, m, d, v) => { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 3; lp.frequency.setValueAtTime(900, at); lp.frequency.exponentialRampToValueAtTime(240, at + d); lp.connect(band); tone(at, hz(m), { to: lp, type: 'sawtooth', vol: v, hold: d * 0.5, release: 0.08 }); tone(at, hz(m), { vol: v * 0.9, hold: d * 0.5, release: 0.08 }); };
  if (!on) { if (n === 0) bass(t, root, beat, 0.14); return; }
  if (mine && !heat) { bass(t, root, q * 1.4, 0.17); bass(t + q * 2, root + (n === 3 ? 7 : 0), q * 1.2, 0.12); } else for (const [i, up] of (n % 2 ? [[0, 0], [2, 12], [3, 7]] : [[0, 0], [2, 12]])) bass(t + i * q, root + up, q * 1.3, 0.21);
  // 놋쇠 화음: 장독 노래 사이를 찌른다
  if (!mine && (n === 1 || n === 3)) for (const d of [0, 2, 4]) for (const c of [-8, 8]) tone(t + q * 2, hz(note(zone, deg + d)), { type: 'sawtooth', detune: c, vol: 0.032 * (heat ? 1.4 : 1), attack: 0.012, hold: 0.05, release: 0.1 });
  if (heat) RIFF[n].forEach((d, i) => { if (d !== null && (!mine || heat > 1 || i % 2 === 0)) for (const c of [-9, 9]) tone(t + i * q, hz(note(zone, d + deg)), { type: 'square', detune: c, vol: mine ? 0.022 : 0.034, hold: q * 0.4, release: 0.08 }); });
  if (heat && !mine && n === 1) shout(t + beat / 2, 'e', 0.8);
}

// ── 효과음 ── 때리는 소리는 북 길로 보내 단단하게 한다
const h = o => ({ to: hits, ...o }), FX = {
  hurt: t => { duck(t, 0.6, 0.15); hiss(t, h({ vol: 0.75, release: 0.05, from: 1500, q: 0.5 })); hiss(t, h({ vol: 0.6, release: 0.15, type: 'lowpass', from: 1500, slide: 220 })); tone(t, 260, h({ slide: 66, fall: 0.06, vol: 0.7, attack: 0.001, release: 0.18 })); },
  crit: t => { FX.hurt(t); tone(t, 120, h({ slide: 38, fall: 0.12, vol: 0.9, attack: 0.001, hold: 0.04, release: 0.4 })); hiss(t, h({ vol: 0.45, release: 0.35, type: 'highpass', from: 3200 })); },
  weak: t => { tone(t, 1900, h({ vol: 0.16, release: 0.06 })); tone(t, 2670, h({ vol: 0.12, release: 0.05 })); hiss(t, h({ vol: 0.14, release: 0.03, from: 4000 })); },
  down: t => { FX.hurt(t); for (let i = 0; i < 4; i++) tone(t + 0.03 + i * 0.045, 440 * 1.26 ** i, h({ type: 'square', vol: 0.09, release: 0.09 })); hiss(t, h({ vol: 0.4, release: 0.28, from: 2600, slide: 500 })); },
  foe: t => { duck(t, 0.35, 0.3); tone(t, 170, h({ slide: 40, fall: 0.1, vol: 1, attack: 0.001, hold: 0.04, release: 0.4 })); hiss(t, h({ vol: 0.7, release: 0.22, type: 'lowpass', from: 1600, slide: 200 })); },
  block: t => { duck(t, 0.5, 0.2); for (const [f, k] of [[310, 0.4], [742, 0.25], [1190, 0.16]]) tone(t, f, h({ type: 'triangle', vol: k, attack: 0.001, release: 0.28 })); tone(t, 150, h({ slide: 70, fall: 0.05, vol: 0.6, release: 0.14 })); hiss(t, h({ vol: 0.35, release: 0.05, from: 3000 })); },
  shoot: t => { hiss(t, h({ vol: 0.3, attack: 0.012, release: 0.16, from: 600, slide: 3200, q: 1.3 })); tone(t, 180, h({ slide: 520, fall: 0.09, vol: 0.2, release: 0.08 })); },
  charge: t => { for (let i = 0; i < 7; i++) tone(t + i * 0.05, 220 + i * 80, h({ slide: 340 + i * 130, vol: 0.17, release: 0.07 })); tone(t, 60, h({ slide: 190, vol: 0.5, attack: 0.25, release: 0.2 })); hiss(t + 0.35, h({ vol: 0.35, release: 0.25, type: 'highpass', from: 3000 })); },
  fail: t => { tone(t, 180, h({ type: 'triangle', slide: 92, vol: 0.5, release: 0.24 })); hiss(t + 0.03, h({ vol: 0.35, release: 0.07, from: 1200 })); hiss(t + 0.13, h({ vol: 0.22, release: 0.06, from: 900 })); },
  fever: t => { duck(t, 0.4, 0.4); hiss(t, h({ vol: 0.5, attack: 0.3, release: 0.4, from: 500, slide: 6500, q: 1 })); [0, 4, 7, 12, 16, 19].forEach((s, i) => tone(t + i * 0.055, hz(60 + s), h({ type: 'sawtooth', vol: 0.09, hold: 0.03, release: 0.3 }))); FX.crit(t + 0.34); shout(t + 0.34, 'a', 1.4); },
  burst: t => { duck(t, 0.15, 0.9); tone(t, 210, h({ slide: 32, fall: 0.22, vol: 1.2, attack: 0.001, hold: 0.12, release: 0.8 })); hiss(t, h({ vol: 1, hold: 0.05, release: 0.75, type: 'lowpass', from: 5200, slide: 180 })); hiss(t, h({ vol: 0.5, release: 0.9, type: 'highpass', from: 3600 })); shout(t + 0.02, 'a', 1.5); },
  catch: t => { [0, 5, 9, 12].forEach((s, i) => tone(t + i * 0.05, hz(76 + s), h({ type: 'triangle', vol: 0.24, release: 0.22 }))); hiss(t, h({ vol: 0.25, release: 0.08, from: 3000 })); tone(t, 200, h({ slide: 90, fall: 0.05, vol: 0.5, release: 0.14 })); },
  drop: t => tone(t, 1320, h({ slide: 560, vol: 0.13, release: 0.35 })),
  win: t => { [0, 4, 7, 12, 7, 12, 16].forEach((s, i) => { const at = t + [0, 0.13, 0.26, 0.39, 0.6, 0.73, 0.86][i]; for (const d of [0, 7]) tone(at, hz(60 + s - d), h({ type: 'sawtooth', vol: 0.09, attack: 0.008, hold: i === 6 ? 0.5 : 0.05, release: 0.22 })); if (i % 3 === 0) HITS.kung(at, 0.7, hits); }); HITS.chaeng(t + 0.86, 0.8, hits); shout(t + 0.86, 'a', 1.4); },
  lose: t => [7, 5, 3, 0].forEach((s, i) => { tone(t + i * 0.22, hz(48 + s), h({ type: 'triangle', vol: 0.36, hold: 0.08, release: 0.25 })); if (i === 3) HITS.kung(t + 0.66, 0.7, hits); }),
  tick: t => tone(t, 880, h({ vol: 0.12, release: 0.04 })),
  pick: t => { HITS.ttak(t, 0.5, hits); tone(t + 0.02, 660, h({ type: 'triangle', vol: 0.2, release: 0.1 })); tone(t + 0.09, 990, h({ type: 'triangle', vol: 0.22, release: 0.18 })); },
};
export function fx(name, t) { if (ctx) FX[name](Math.max(now(), t ?? 0)); }
