// 인트로: 시각 t(초)만으로 그리는 짧은 이야기. 문장은 SCENES의 lines만 고치면 된다. lines: [나오는 시각, 문장]
import { scene, jar, foe, label, squash, ease, cut, oval, box, poly, line, INK, PAPER } from './paint.js';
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

// ── 사람 ── 발바닥 가운데가 (x, y). hand: 오른손 자리, left: 왼손 자리
function person(c, x, y, s, { coat, hair, stick, skin = '#F2C39B', hand, left, nod = 0, sad = false, bun = false, bow = 0 }) {
  c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = 'rgba(43,23,18,.2)'; c.fill(oval(0, 3, 40, 7));
  for (const k of [-1, 1]) cut(c, oval(k * 15, -5, 14, 8), '#3A4A5A', { line: 3, edge: 2 });
  c.rotate(bow); const body = poly([[-24, -96], [24, -96], [38, -12], [-38, -12]]); cut(c, body, coat); line(c, [[0, -92], [0, -18]], PAPER, 3);
  if (bun) cut(c, box(-25, -58, 50, 40, 7), PAPER, { line: 3, edge: 0 });
  for (const [k, h] of [[-1, left], [1, hand]]) { const p = h ?? [k * 36, -44]; if (stick) { const d = clamp((p[1] + 104) / 54), e = [p[0] + k * mix(12, -14, d), p[1] + mix(-32, 34, d)];      // 들면 위로, 치면 솥 테두리로
      line(c, [p, e], INK, 13); line(c, [p, e], '#D9A441', 7); cut(c, oval(e[0], e[1], 9), '#D9A441', { line: 3, edge: 0 }); } line(c, [[k * 21, -86], p], INK, 19); line(c, [[k * 21, -86], p], coat, 12); cut(c, oval(p[0], p[1], 8.5), skin, { line: 3, edge: 0 }); }
  c.translate(0, -122 + nod); if (bun) cut(c, oval(-6, -39, 14, 12), hair, { line: 3, edge: 3 });
  cut(c, oval(0, 0, 31, 30), skin); const top = new Path2D(); top.arc(0, -3, 31, Math.PI * 1.02, Math.PI * 1.98); top.quadraticCurveTo(bun ? 6 : 14, bun ? -25 : -8, -30, -6); top.closePath(); cut(c, top, hair, { line: 3, edge: 0 });
  for (const k of [-1, 1]) { if (sad || bun) { c.strokeStyle = INK; c.lineWidth = 3.5; c.beginPath(); c.arc(k * 11 + 4, sad ? 2 : 6, 5, sad ? 0.15 : Math.PI * 1.1, sad ? Math.PI - 0.15 : Math.PI * 1.9); c.stroke(); } else { c.fillStyle = INK; c.fill(oval(k * 11 + 4, 3, 3.6, 5)); } c.fillStyle = '#F59A83'; c.fill(oval(k * 19 + 2, 12, 5, 3.5)); }
  c.strokeStyle = INK; c.lineWidth = 3.5; c.beginPath(); if (sad) c.arc(4, 20, 6, Math.PI * 1.15, Math.PI * 1.85); else c.arc(4, 11, 7, 0.25, Math.PI - 0.25); c.stroke(); c.restore();
}
/** 씨간장 독: 금빛 띠를 두른 큰 간장독 */
function elder(c, x, y, s, o = {}) {
  c.save(); c.translate(x, y); c.scale(s, s); jar(c, 'gil', 0, 0, o); cut(c, poly([[-17, -52], [17, -52], [17, -22], [-17, -22]]), '#FFC72E', { line: 3, edge: 0 }); label(c, '100', 0, -36, 17, INK, null);
  if (o.ice) { c.globalAlpha = 0.72 * o.ice; cut(c, box(-52, -164, 104, 166, 16), '#BFE9FB', { line: 4, edge: 3 }); c.globalAlpha = o.ice; line(c, [[-34, -142], [-34, -96]], '#FFFFFF', 9); line(c, [[32, -34], [20, -18]], '#FFFFFF', 6); c.globalAlpha = 1; } c.restore();
}
function pot(c, x, y, k) { c.save(); c.translate(x, y); c.scale(1 + k * 0.08, 1 - k * 0.12); const p = new Path2D(); p.moveTo(-46, -46); p.quadraticCurveTo(-48, 0, 0, 0); p.quadraticCurveTo(48, 0, 46, -46); p.closePath(); cut(c, p, '#4C5A5E'); cut(c, oval(0, -47, 51, 11), '#6E7F84', { line: 4, edge: 0 }); c.restore(); }

/** W×H는 캔버스, d는 화면 배율. calm이면 흔들림과 눈을 뺀다 */
export function draw(c, w, h, t, calm) {
  const k = Math.min(h / 560, w / 860), W = w / k, H = h / k, G = H > 900 ? H * 0.66 : H - Math.max(152, H * 0.24), mid = W / 2, m = calm ? 0.25 : 1;
  const n = SCENES.findLastIndex(s => s.at <= t), s = Math.max(0, n), u = t - SCENES[s].at, p = ((t - 0.9) / BEAT % 1 + 1) % 1, sq = squash(p, m);
  c.setTransform(k, 0, 0, k, 0, 0); c.globalAlpha = 1; const night = s === 1 ? ease(u / 0.8) : s === 2 ? 0.45 : 0;
  scene(c, 0, 60, W, H, G, calm ? 0 : t, s === 4 ? (calm ? 1 : clamp(u / 0.7)) : 0);
  if (night) { c.fillStyle = `rgba(18,30,66,${night * 0.72})`; c.fillRect(0, 0, W, H); if (s === 2) { c.fillStyle = 'rgba(150,160,176,.35)'; c.fillRect(0, 0, W, H); } }
  if (s === 1) for (let i = 0; i < 60; i++) { c.fillStyle = '#FFFFFF'; c.fill(oval((i * 173 + (calm ? 0 : t * 46)) % W, (i * 97 + (calm ? 0 : t * (52 + i % 5 * 13))) % G, 2.5 + i % 3)); }
  const kinds = ['tong', 'kko', 'gil', 'kko', 'tong'], seat = i => mid - 330 + [0, 92, 172, 492, 570][i] + (s === 1 && i > 2 ? 130 : 0), home = mid - 66, gran = mid + 14;
  // 한 박마다 살짝 뛰는 장독들. knocked: 막내의 북에 뚜껑이 열린 장독 수
  const knocked = KNOCK.filter(q => q <= t).length, beatAt = KNOCK.filter(q => q <= t).at(-1) ?? -9;
  kinds.forEach((kind, i) => {
    let o = { sq }; const x = seat(i), last = clamp(1 - (t - beatAt) / 0.3);
    if (s === 0) { const sing = u > 5.4 ? Math.abs(Math.sin((p + i * 0.06) * Math.PI)) : 0; o = { sq, lid: sing * 17, face: sing || u > 5.4 ? 'sing' : 'calm', hop: sing * 9 * m, arms: 0.2 + sing * 0.4 }; }
    if (s === 1) { const shiver = u > 2.2 && !calm ? Math.sin(t * 40 + i) * 0.025 : 0; o = { lean: shiver, face: u > 7 ? 'flat' : 'calm', tilt: 0 }; }
    if (s === 2) o = { face: 'flat', arms: 0 };
    if (s === 3) { const up = i < knocked - 1; o = up ? { lid: 7 + last * 24, tilt: last * 0.14 * m, face: 'sing', hop: last * 15 * m, arms: 0.3 + last * 0.6 } : { face: knocked > i - 1 && knocked ? 'calm' : 'flat', arms: 0 }; }
    if (s === 4) { const j = Math.abs(Math.sin((p + i * 0.07) * Math.PI)); o = { lid: 14 + j * 24, face: 'sing', hop: j * 44 * m, arms: 0.95, tilt: (i % 2 ? 1 : -1) * j * 0.15 * m, scale: 1.09 }; }
    jar(c, kind, x, G + (i % 2) * 8, o);
  });
  if (s === 0) { elder(c, home, G, 1.25, { sq, lid: u > 5.4 ? Math.abs(Math.sin(p * Math.PI)) * 15 : 0, face: 'sing', arms: 0.15 }); const wipe = Math.sin(t * Math.PI / BEAT) * 15 * m; person(c, gran + 62, G + 6, 1.18, { coat: '#8A5AA8', hair: '#D9D4CE', bun: true, left: [-78 + wipe, -140], nod: Math.abs(wipe) * 0.14 }); person(c, mid + 332, G + 8, 0.86, { coat: '#F0523D', hair: '#3A2620', hand: [40, -92 - Math.abs(wipe)], left: [-40, -92 - Math.abs(wipe)] }); }
  if (s === 1) {
    const come = ease((u - 0.9) / 2), go = ease((u - 7.4) / 2.2), hop = u > 0.9 && u < 3.1 ? Math.abs(Math.sin(u * 5)) * 16 * m : 0, x = mix(W + 220, mid + 150, come) + go * 700, ice = clamp((u - 4.8) / 1.4), pull = ease((u - 6.3) / 1);
    if (u > 4.4 && u < 6.6) for (let i = 0; i < 9; i++) { const q = ((calm ? 0 : t * 1.7) + i * 0.23) % 1; c.globalAlpha = 0.75 * (1 - Math.abs(q * 2 - 1)); line(c, [[x - 90 - q * 230, G - 60 - i * 15], [x - 150 - q * 230, G - 57 - i * 15]], '#CFF2FF', 7); } c.globalAlpha = 1;
    foe(c, 'king', x, G, { t: calm ? 0 : t, act: u > 4 && u < 7.4 ? 'open' : null, hop, empty: true });
    if (pull < 1) elder(c, mix(home, x, pull), G - Math.sin(pull * Math.PI) * 60 - pull * 20, mix(1.25, 0.72, pull), { face: ice > 0.2 ? 'flat' : 'calm', ice });
  }
  if (s === 2) { c.setLineDash([12, 12]); c.strokeStyle = PAPER; c.lineWidth = 5; c.stroke(oval(home, G - 2, 48, 11)); c.setLineDash([]); person(c, gran + 62, G + 6, 1.18, { coat: '#8A5AA8', hair: '#D9D4CE', bun: true, sad: true, left: [-26, -46], hand: [24, -46], nod: 9, bow: -0.09 }); person(c, mid + 330, G + 8, 0.86, { coat: '#F0523D', hair: '#3A2620', sad: true, nod: 6 }); }
  if (s >= 3) {
    const r = 1 - ease((t - beatAt - 0.1) / 0.2), glad = knocked > 4 || s === 4, j = s === 4 ? Math.abs(Math.sin(p * Math.PI)) : 0;
    person(c, gran + 78, G + 4 - j * 18 * m, 1.18, { coat: '#8A5AA8', hair: '#D9D4CE', bun: true, sad: !glad, nod: glad ? 0 : 9, left: s === 4 ? [-44, -150] : [-26, -46], hand: s === 4 ? [44, -150] : [24, -46] });
    const x = home + 6, odd = knocked % 2; person(c, x, G + 4 - j * 30 * m, 0.98, { stick: s === 3, coat: '#F0523D', hair: '#3A2620', left: s === 4 ? [-42, -146] : odd ? [-mix(58, 36, r), mix(-104, -50, r)] : [-58, -104], hand: s === 4 ? [42, -146] : odd ? [58, -104] : [mix(58, 36, r), mix(-104, -50, r)] }); if (s === 3) { c.save(); c.translate(x, G + 30); c.scale(0.86, 0.86); pot(c, 0, 0, r); if (r > 0.3) for (const q of [-1, 1]) for (const [a, b] of [[-62, 22], [-50, 27], [-38, 22]]) line(c, [[q * 60, a], [q * (60 + b), a + (a + 50) * 0.6 - 4]], PAPER, 6); c.restore(); }
    if (s === 3 && t - beatAt < 0.5) { const a = (t - beatAt) / 0.5; c.globalAlpha = 1 - a * a; label(c, knocked % 2 ? '쿵' : '딱', x + (knocked % 2 ? -74 : 74), G - 170 - a * 34, 66, knocked % 2 ? '#F0523D' : '#FFC72E', knocked % 2 ? PAPER : INK); c.globalAlpha = 1; }
  }
  if (s === 4) { const a = clamp(u / 0.3); label(c, '뚜껑 열린다!', mid, G - 275, Math.min(104, W / 8) * (0.7 + ease(a) * 0.3), '#FFC72E'); }
  // 장면이 바뀔 때 먹빛 종이가 옆으로 지나간다
  for (const q of SCENES.slice(1, calm ? 5 : 4)) { const v = (t - q.at + 0.35) / 0.7; if (v > 0 && v < 1) { c.fillStyle = INK; if (calm) { c.globalAlpha = 1 - Math.abs(v * 2 - 1); c.fillRect(0, 0, W, H); c.globalAlpha = 1; } else { const x = mix(-W * 1.15, W * 1.15, v); c.fillRect(x, 0, W * 1.1, H); } } }
}
