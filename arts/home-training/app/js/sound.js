// 소리의 길과 효과음. 음성(voice.js)이 나올 때는 음악을 줄인다.
//  효과음 → fx ┐
//  배경음악 → music → duck → hold ┴→ 부드럽게 누르기 → 스피커
import { store } from './store.js';
import { tone, noise, hz, VOICES, DRUMS } from './synth.js';

const FX = [0, 0.6, 1.1, 1.8], MUSIC = [0, 0.28, 0.5, 0.85];            // 설정의 끄기·작게·보통·크게
let ctx = null, bus = null, forced = false, key = 0;

export function unlockAudio() {
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      // 여러 소리가 겹쳐 커져도 찢어지지 않게 0.7부터 천천히 누른다(4분의 1로 줄여 넣고 곡선에서 되돌린다)
      const g = () => ctx.createGain(), out = g(), soft = ctx.createWaveShaper(); out.gain.value = 0.25; soft.connect(ctx.destination); out.connect(soft);
      soft.curve = Float32Array.from({ length: 4097 }, (_, i) => { const x = (i / 2048 - 1) * 4, a = Math.abs(x); return a > 0.7 ? Math.sign(x) * (0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28)) : x; });
      bus = { fx: g(), music: g(), duck: g(), hold: g() }; bus.fx.connect(out); bus.music.connect(bus.duck).connect(bus.hold).connect(out);
      tune(); document.addEventListener('visibilitychange', () => (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {}));
    }
    if (!document.hidden) ctx.resume().catch(() => {});
  } catch { ctx = null; /* 소리 없이 진행 */ }
}
export const audioContext = () => { unlockAudio(); return ctx; };
/** 브라우저가 소리를 풀어 주었는지 */
export const running = () => ctx?.state === 'running';
export const musicOut = () => bus?.music;

// ───────────── 크기 ─────────────
/** 이야기의 '소리 켜기'처럼 설정과 상관없이 지금만 들려줄 때. 설정은 바꾸지 않는다 */
export function force(on) { forced = on; tune(); }
export const silenced = () => store.settings.muted && !forced;
/** 끄기 단추를 눌렀거나, 소리 설정이 모두 꺼져 있는지 */
export const quietNow = () => { const s = store.settings; return s.muted || (!s.voice && !s.effects && !s.volume); };
const level = key => (silenced() ? 0 : forced ? Math.max(1, store.settings[key]) : store.settings[key]);
export const musicOn = () => level('volume') > 0;
const glide = (param, v, seconds) => { const t = ctx.currentTime; param.cancelScheduledValues(t); param.setTargetAtTime(v, t, seconds / 3); };
export function tune() { if (!ctx) return; glide(bus.fx.gain, FX[level('effects')], 0.05); glide(bus.music.gain, MUSIC[level('volume')], 0.15); }
/** 음성이 나오는 동안 음악을 줄인다. 1이면 되돌린다 */
export function duck(to) { if (ctx) glide(bus.duck.gain, to, to < 1 ? 0.12 : 0.4); }
/** 멈춤 창이 떠 있는 동안 음악을 작게 */
export function holdMusic(on) { if (ctx) glide(bus.hold.gain, on ? 0.25 : 1, 0.3); }

/** 효과음의 조를 지금 나오는 음악에 맞춘다(다장조에서 몇 반음). 가락 있는 효과음이 음악과 부딪히지 않는다 */
export function setKey(semitones) { key = semitones; }

// ───────────── 효과음 ─────────────
const N = { C4: 60, D4: 62, E4: 64, G4: 67, A4: 69, C5: 72, D5: 74, E5: 76, G5: 79, A5: 81, C6: 84, E6: 88, G6: 91 }, TUNE = [N.C5, N.E5, N.G5, N.A5, N.G5, N.C6];   // TUNE: 각도기가 펴지는 가락
/** k.t(음), k.n(잡음), k.v(악기), k.d(북): 마지막 인수가 늦게 시작할 시간(초) */
const kit = (ctx, out, now) => ({
  t: (f, o, wait = 0) => tone(ctx, out, now + wait, f, o), n: (o, wait = 0) => noise(ctx, out, now + wait, o),
  v: (name, midi, vol, wait = 0, d = 0.2) => VOICES[name](ctx, out, now + wait, hz(midi + key), d, vol), d: (name, vol, wait = 0) => DRUMS[name](ctx, out, now + wait, vol),
});
export const SOUNDS = {
  // 운동
  rep: (k, { n = 1 }) => k.v('marimba', TUNE[(n - 1) % 6], 0.34),                                              // 여섯 번이면 가락이 완성된다
  miss: k => { k.v('round', N.D5, 0.18, 0, 0.08); k.v('round', N.E5, 0.2, 0.13, 0.12); },                       // 혼내지 않고 "조금만 더?" 하고 묻는 느낌
  tick: k => k.d('wood', 0.3), go: k => { k.v('marimba', N.G5, 0.3); k.v('marimba', N.C6, 0.36, 0.12); k.d('hand', 0.3, 0.12); },
  turn: k => { k.v('marimba', N.E5, 0.28); k.v('marimba', N.C5, 0.26, 0.1); k.v('marimba', N.E5, 0.3, 0.2); }, done: k => [N.E5, N.G5, N.C6].forEach((m, i) => k.v('marimba', m, 0.32, i * 0.1)),
  // 탑 다섯 가지
  cardio: k => { k.v('marimba', N.C6, 0.28); k.v('marimba', N.E6, 0.28, 0.05); k.n({ vol: 0.1, release: 0.1, filter: 'highpass', from: 5000 }, 0.05); },
  leg: k => { k.d('boom', 0.5); k.d('hand', 0.2, 0.06); k.t(180, { type: 'triangle', to: 420, vol: 0.2, attack: 0.02, release: 0.16 }, 0.03); k.v('marimba', N.C5, 0.24, 0.05); },
  core: k => { k.n({ vol: 0.62, attack: 0.08, release: 0.24, from: 380, to: 2400, q: 2.2 }); k.t(330, { type: 'triangle', to: 990, vol: 0.24, attack: 0.04, release: 0.24 }); },
  arm: k => { k.v('pluck', N.C5, 0.42); [N.E5, N.G5, N.C6].forEach((m, i) => k.v('pluck', m, 0.28, 0.04 + i * 0.04)); },
  flex: k => { k.v('bell', N.A5, 0.22); k.v('bell', N.E6, 0.16, 0.09); },
  sharp: k => { k.v('bell', N.G6, 0.09, 0.06); k.v('bell', N.E6 + 7, 0.05, 0.12); },                             // 자세가 아주 정확할 때 얹는 반짝임
  // 몬스터와 성
  foe: k => [0, 0.17].forEach((w, i) => k.t(150 + i * 50, { type: 'triangle', to: 330 + i * 90, vol: 0.42, attack: 0.01, release: 0.14 }, w)),
  boss: k => { k.d('boom', 0.7); k.d('boom', 0.6, 0.32); k.v('brass', N.C4 - 12, 0.3, 0.32, 0.7); k.v('brass', N.C4 - 9, 0.22, 0.32, 0.7); },
  sleep: k => [N.G5, N.E5, N.C5].forEach((m, i) => k.v('round', m, 0.16 - i * 0.02, i * 0.13, 0.1)),
  gate: k => { k.t(170, { type: 'triangle', to: 92, vol: 0.5, release: 0.2 }); k.d('wood', 0.16); k.n({ vol: 0.2, release: 0.09, filter: 'lowpass', from: 600 }); },
  mend: k => [N.C5, N.D5, N.G5].forEach((m, i) => k.v('bell', m, 0.17, i * 0.11)),
  // 고르기와 짓기
  hand: (k, { n = 0 }) => k.t(hz(key + N.C5 + [0, 2, 4, 7, 9][Math.min(4, n)]), { vol: 0.2, release: 0.1 }),            // 손을 들고 있는 동안 차오른다
  pick: k => { k.d('wood', 0.26); k.v('marimba', N.C6, 0.3, 0.03); },
  build: k => { [0, 0.1, 0.2].forEach(w => k.d('wood', 0.24, w)); k.v('marimba', N.C6, 0.34, 0.32); k.v('bell', N.G5, 0.14, 0.32); },
  clear: k => { [N.A5, N.G5, N.C6].forEach((m, i) => k.v('marimba', m, 0.34, [0, 0.11, 0.24][i])); [N.C5, N.E5, N.G5].forEach(m => k.v('bell', m, 0.11, 0.24)); },
  win: k => {
    [0, 1, 2, 4, 5, 6].forEach((at, i) => { k.v('brass', TUNE[i], 0.26, at * 0.2, [0.18, 0.18, 0.36, 0.18, 0.18, 1.3][i]); k.v('marimba', TUNE[i] + 12, 0.14, at * 0.2); });
    [N.C4, N.E4, N.G4].forEach(m => k.v('brass', m, 0.13, 1.2, 1.4)); [0, 0.4, 0.8, 1, 1.1, 1.2].forEach(w => k.d('snare', 0.16, w)); [0, 0.8, 1.2].forEach(w => k.d('kick', 0.4, w)); [N.C6, N.E6, N.G6].forEach((m, i) => k.v('bell', m, 0.1, 1.5 + i * 0.12));
  },
  // 지도와 설정
  coin: k => { k.v('bell', N.E6 - 5, 0.16); k.v('bell', N.E6, 0.2, 0.08); }, open: k => { k.d('wood', 0.14); k.v('marimba', N.G5, 0.18, 0.02); },
  // 이야기
  rise: k => k.t(196, { type: 'triangle', to: 784, vol: 0.18, attack: 0.05, hold: 0.5, release: 0.4 }), pop: k => k.t(420, { type: 'triangle', to: 880, vol: 0.32, release: 0.11 }), fall: k => k.t(1200, { to: 160, vol: 0.2, hold: 0.2, release: 0.3 }),
  thud: k => { k.d('boom', 0.9); k.n({ vol: 0.4, release: 0.3, filter: 'lowpass', from: 500, to: 90 }); }, crack: k => [0, 0.14, 0.26, 0.36, 0.44].forEach((w, i) => { k.t(1500 + i * 180, { type: 'square', vol: 0.12, release: 0.035 }, w); k.n({ vol: 0.3, release: 0.03, from: 3400 }, w); }),
  break: k => { k.n({ vol: 0.45, release: 0.55, from: 5200, to: 900 }); [N.A5 + 12, N.C6 + 1, N.E6 + 12, N.G6 - 1].forEach((m, i) => k.v('bell', m, 0.11, i * 0.05)); }, tap: k => k.v('marimba', N.E6, 0.24),
  yawn: k => { k.t(330, { type: 'triangle', to: 150, vol: 0.2, attack: 0.2, hold: 0.2, release: 0.5 }); k.n({ vol: 0.06, attack: 0.25, hold: 0.2, release: 0.4, from: 900, to: 400 }); }, ring: k => [0, 0.09, 0.18, 0.27, 0.36, 0.45].forEach((w, i) => k.v('bell', i % 2 ? N.G6 : N.E6, 0.15, w)),
  whoosh: k => k.n({ vol: 0.45, attack: 0.12, release: 0.22, from: 400, to: 2200, q: 1.4 }), horn: k => { k.v('brass', N.D4 - 12, 0.24, 0, 0.3); k.v('brass', N.G4 - 12, 0.26, 0.35, 0.5); }, march: k => k.d('puff', 0.4),
  hit: k => { k.n({ vol: 0.3, release: 0.18, from: 1800, to: 300 }); k.t(220, { type: 'triangle', to: 90, vol: 0.3, release: 0.22 }); }, twinkle: k => k.v('bell', N.G6, 0.12), fanfare: k => SOUNDS.win(k),
  note: (k, { n = 0 }) => k.v('bell', TUNE[[0, 1, 2, 3, 5][n]], 0.24),
};
/** 효과음을 정한 곳에 정한 때 놓는다 */
export const place = (ctx, out, at, kind, o = {}) => SOUNDS[kind](kit(ctx, out, at), o);
const lastAt = {}, ringing = [], ALWAYS = ['miss', 'gate', 'turn', 'go', 'win'];
/** 효과음 하나. quiet: 탑이 혼자 쏠 때처럼 작게. 같은 소리는 0.08초 안에 겹치지 않는다. 한꺼번에 여섯까지(탑이 혼자 쏘는 소리는 셋까지)만 나지만 ALWAYS는 언제나 난다 */
export function play(kind, { quiet = false, ...o } = {}) {
  if (!ctx || ctx.state !== 'running' || !level('effects')) return;
  const now = ctx.currentTime; if (now - (lastAt[kind] ?? -1) < 0.08) return;
  while (ringing.length && ringing[0] < now) ringing.shift(); if (!ALWAYS.includes(kind) && ringing.length >= (quiet ? 3 : 6)) return;
  lastAt[kind] = now; ringing.push(now + 0.25);
  const out = ctx.createGain(); out.gain.value = quiet ? 0.35 : 1; out.connect(bus.fx);
  place(ctx, out, now + 0.005, kind, o); setTimeout(() => out.disconnect(), 4500);
}
