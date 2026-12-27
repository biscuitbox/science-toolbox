// 인트로: 시각 t(초)만으로 그리는 짧은 이야기. 문장은 SCENES의 lines만 고치면 된다. lines: [나오는 시각, 문장]
import { scene, jar, elder, folk, foe, label, half, squash, ease, veil, block, fit, INK, PAPER, GOLD, RED, U } from './paint.js';
import * as snd from './sound.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k, BEAT = 0.6;
export const SCENES = [
  { at: 0, lines: [[0.3, '옥상 장독대에는 백 년 묵은 씨간장이 살았어요.'], [4.6, '할머니가 박자에 맞춰 뚜껑을 닦아 주면, 장독들은 보글보글 노래하며 익어 갔어요.']] },
  { at: 10.2, lines: [[10.6, '눈이 펑펑 오던 밤, 냉동탑의 꽁꽁왕이 찾아왔어요.'], [14.6, '“얼려 두면 영원히 변하지 않아!” 꽁꽁왕은 씨간장을 꽁꽁 얼려 데려갔어요.']] },
  { at: 20, lines: [[20.4, '박자가 사라지자 장독들은 입을 꾹 다물었어요. 할머니의 손도 멈췄고요.']] },
  { at: 26, lines: [[26.3, '그때 막내가 빈 솥을 두드렸어요.'], [30.2, '쿵, 딱, 쿵, 딱. 할머니의 박자였어요!']] },
  { at: 34.4, lines: [[34.5, '가자! 씨간장을 찾으러!']] },
];
export const LENGTH = 40;
/** 장면이 넘어가는 동안에는 자막도 비운다 */
export const lineAt = t => SCENES.slice(1, 4).some(s => t > s.at - 0.3 && t < s.lines[0][0]) ? '' : SCENES.flatMap(s => s.lines).filter(l => l[0] <= t).at(-1)?.[1] ?? '';
const KNOCK = [27.8, 28.4, 29, 29.6, 30.8, 31.4, 32, 32.6];     // 막내가 솥을 두드리는 때

/** 소리. 부른 쪽은 시각 순서대로 한 번씩 낸다: [시각, 소리 낼 함수(소리 시계의 시각)] */
export const CUES = [
  ...Array.from({ length: 14 }, (_, i) => [0.9 + i * BEAT, t => { snd.backing(i, t, BEAT, { zone: 0, mine: true, calling: false }); }]),
  ...[0, 1, 2, 3].map(n => [0.9 + (8 + n) * BEAT, t => snd.chant('charge', n, t, BEAT, { zone: 0, vol: 0.8 })]),
  [11.2, t => snd.fx('drop', t)], [12.6, t => snd.fx('foe', t)], [13.4, t => snd.fx('foe', t)], [15.2, t => snd.fx('charge', t)], [16.6, t => snd.fx('weak', t)], [18.6, t => snd.fx('foe', t)], [20.3, t => snd.fx('fail', t)],
  ...KNOCK.map((k, i) => [k, t => snd.drum(i % 2 ? 'ttak' : 'kung', { t, vol: i < 4 ? 0.6 : 0.9, perfect: i > 5 })]),
  [33.4, t => snd.fx('charge', t)], [34.4, t => snd.fx('fever', t)],
  ...Array.from({ length: 8 }, (_, i) => [34.9 + i * BEAT, t => { snd.backing(i % 4 + 4, t, BEAT, { zone: 0, mine: false, calling: true, heat: 1 }); snd.chant('march', i % 4, t, BEAT, { zone: 0, heat: 1 }); }]),
].sort((a, b) => a[0] - b[0]);

const GRAN = 0, KID = 1, POT = 2;
/** calm이면 흔들림과 눈을 뺀다 */
export function draw(canvas, c, t, calm) {
  const [W, H] = fit(canvas, (w, h) => Math.min(h / 560, w / 860)); if (!W) return; const G = Math.round((H > 900 ? H * 0.66 : H - Math.max(152, H * 0.24)) / U) * U, mid = W / 2, m = calm ? 0.25 : 1;
  const n = SCENES.findLastIndex(s => s.at <= t), s = Math.max(0, n), u = t - SCENES[s].at, p = ((t - 0.9) / BEAT % 1 + 1) % 1, sq = squash(p, m);
  const night = s === 1 ? ease(u / 0.8) : s === 2 ? 0.55 : 0;
  scene(c, 0, 60, W, H, G, calm ? 0 : t, s === 4 ? (calm ? 1 : clamp(u / 0.7)) : 0);
  if (night) veil(c, W, H, '#141a44', night * 0.66);
  if (s === 1) for (let i = 0; i < 70; i++) { const q = i % 4 ? U : U * 2; block(c, (i * 173 + (calm ? 0 : t * 46)) % W, (i * 97 + (calm ? 0 : t * (52 + i % 5 * 13))) % G, q, q, PAPER); }
  const kinds = ['tong', 'kko', 'gil', 'kko', 'tong'], seat = i => mid - 330 + [0, 92, 172, 492, 570][i] + (s === 1 && i > 2 ? 130 : 0), home = mid - 66, gran = mid + 76, F = G + 14;
  // 한 박마다 살짝 뛰는 장독들. knocked: 막내의 북에 뚜껑이 열린 장독 수
  const knocked = KNOCK.filter(q => q <= t).length, beatAt = KNOCK.filter(q => q <= t).at(-1) ?? -9;
  kinds.forEach((kind, i) => {
    let o = { sq }, x = seat(i); const last = clamp(1 - (t - beatAt) / 0.3);
    if (s === 0) { const sing = u > 5.4 ? Math.abs(Math.sin((p + i * 0.06) * Math.PI)) : 0; o = { sq, lid: sing * 17, face: u > 5.4 ? 'sing' : 'calm', hop: sing * 9 * m }; }
    if (s === 1) { if (u > 2.2 && !calm && Math.sin(t * 40 + i) > 0) x += U; o = { face: u > 7 ? 'flat' : 'calm' }; }
    if (s === 2) o = { face: 'flat' };
    if (s === 3) o = i < knocked - 1 ? { lid: 7 + last * 24, face: 'sing', hop: last * 15 * m } : { face: knocked > i - 1 && knocked ? 'calm' : 'flat' };
    if (s === 4) { const j = Math.abs(Math.sin((p + i * 0.07) * Math.PI)); o = { lid: 14 + j * 24, face: 'sing', hop: j * 44 * m }; }
    jar(c, kind, x, F + (i % 2) * 8, o);
  });
  if (s === 0) { elder(c, home, F, { sq, lid: u > 5.4 ? Math.abs(Math.sin(p * Math.PI)) * 15 : 0 }); const wipe = calm ? 1 : Math.round(Math.sin(t * Math.PI / BEAT) + 1); folk(c, GRAN, wipe, gran, F + 6); folk(c, KID, wipe === 1 ? 0 : 1, mid + 332, F + 8); }
  if (s === 1) {
    const come = ease((u - 0.9) / 2), go = ease((u - 7.4) / 2.2), hop = u > 0.9 && u < 3.1 ? Math.abs(Math.sin(u * 5)) * 16 * m : 0, x = mix(W + 220, mid + 150, come) + go * 700, ice = u > 5.4, pull = ease((u - 6.3) / 1);
    const chilly = () => { if (u > 4.4 && u < 6.6) for (let i = 0; i < 14; i++) { const q = ((calm ? 0 : t * 1.7) + i * 0.23) % 1; c.globalAlpha = 0.85 * (1 - Math.abs(q * 2 - 1)); block(c, x - 100 - q * 230, G - 30 - i * 12, 40 + i % 3 * 14, i % 2 ? U * 2 : U, i % 3 ? '#c8ecfa' : PAPER); } c.globalAlpha = 1; };
    if (pull < 1 && pull > 0) { foe(c, 'king', x, F, { t: calm ? 0 : t, act: 'open', hop, empty: true }); elder(c, mix(home, x, pull), F - Math.sin(pull * Math.PI) * 60 - pull * 20, { ice, face: 'flat' }); }
    else { if (!pull) elder(c, home, F, { ice, face: u > 4.4 ? 'flat' : 'calm' }); foe(c, 'king', x, F, { t: calm ? 0 : t, act: u > 4 && u < 7.4 ? 'open' : null, hop, empty: true }); }
    chilly();
  }
  if (s === 2) { for (let i = 0; i < 7; i++) block(c, home - 45 + i * 14, G + 12 + (i % 6 ? (i % 2 ? -4 : 4) : 0), 8, U * 2, PAPER); folk(c, GRAN, 3, gran, F + 6); folk(c, KID, 2, mid + 330, F + 8); }
  if (s >= 3) {
    const hit = t - beatAt < 0.22, glad = knocked > 4 || s === 4, j = s === 4 ? Math.abs(Math.sin(p * Math.PI)) : 0, x = home + 6;
    folk(c, GRAN, s === 4 ? 5 : glad ? 6 : 3, gran + 16, F + 4, j * 18 * m); folk(c, KID, s === 4 ? 6 : hit ? (knocked % 2 ? 5 : 4) : 3, x, F, j * 30 * m);
    if (s === 3) { folk(c, POT, hit ? 1 : 0, x, F + 24); if (hit) for (const q of [-1, 1]) for (const [a, b] of [[60, 34], [68, 26], [60, 18]]) block(c, x + q * a - (q < 0 ? 12 : 0), F - b, 12, U * 2, PAPER);
      if (t - beatAt < 0.5) { const a = (t - beatAt) / 0.5; c.globalAlpha = 1 - a * a; label(c, knocked % 2 ? '쿵' : '딱', x + (knocked % 2 ? -84 : 84), G - 176 - a * 34, 84, knocked % 2 ? RED : GOLD, knocked % 2 ? PAPER : INK); c.globalAlpha = 1; } }
  }
  if (s === 4) { const z = [5, 4, 3].find(q => half('뚜껑 열린다!', q * 12 * U) * 2 < W) ?? 2; label(c, '뚜껑 열린다!', mid, G - 270, (u < 0.08 ? z - 1 : z) * 12 * U, GOLD); }
  // 장면이 바뀔 때 먹빛 네모들이 옆으로 지나간다
  for (const q of SCENES.slice(1, calm ? 5 : 4)) { const v = (t - q.at + 0.35) / 0.7; if (v > 0 && v < 1) { if (calm) veil(c, W, H, INK, 1 - Math.abs(v * 2 - 1)); else for (let i = 0; i * 40 < H; i++) block(c, mix(-W * 1.2, W * 1.2, v) - (i % 3) * 34, i * 40.8, W * 1.15, 40.8, INK); } }
}
