// 그림: 장독 부대, 방해꾼, 배경. 종이를 오려 붙인 모양이고 모두 캔버스 도형이다. 세로 720을 기준으로 그린다.
import { FOES, ZONES } from './data.js';

export const INK = '#2B1712', PAPER = '#FFF6E0', MOUTH = '#C8281E', TONGUE = '#FF8E72', TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k;
export const ease = k => { k = clamp(k); return k * k * (3 - 2 * k); };

/** 오려 붙인 조각: 밝은 테 → 먹선 → 색 */
function cut(c, path, fill, { line = 4, edge = 4 } = {}) {
  c.lineJoin = 'round'; c.lineCap = 'round';
  if (edge) { c.strokeStyle = PAPER; c.lineWidth = line + edge * 2; c.stroke(path); }
  if (line) { c.strokeStyle = INK; c.lineWidth = line * 2; c.stroke(path); }
  c.fillStyle = fill; c.fill(path);
}
const oval = (x, y, rx, ry = rx, a = 0) => { const p = new Path2D(); p.ellipse(x, y, rx, ry, a, 0, TAU); return p; };
const box = (x, y, w, h, r = 8) => { const p = new Path2D(); p.roundRect(x, y, w, h, r); return p; };
const poly = pts => { const p = new Path2D(); pts.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y)); p.closePath(); return p; };
const line = (c, pts, color, w) => { c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); };
const text = (c, s, x, y, size, color = PAPER, edge = INK) => { c.font = `${size}px "Bagel Fat One", "Black Han Sans", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; if (edge) { c.strokeStyle = edge; c.lineWidth = size * 0.28; c.strokeText(s, x, y); } c.fillStyle = color; c.fillText(s, x, y); };
export { text as label, cut, oval, box, poly, line };

/** 박 순간 눌렸다 튀어 오르는 정도. p: 박 안의 위치(0~1) → [가로, 세로] */
export function squash(p, amount = 1) {
  const s = p < 0.14 ? mix(0.1, -0.055, ease(p / 0.14)) : p < 0.4 ? mix(-0.055, 0, ease((p - 0.14) / 0.26)) : 0;
  return [1 + s * amount, 1 - s * amount];
}

const JARS = {
  tong: { w: 96, h: 92, color: '#A44A26', shine: '#E79A5B' },
  gil: { w: 62, h: 122, color: '#6B3A2C', shine: '#C98A62' },
  kko: { w: 56, h: 52, color: '#C22A20', shine: '#F58A6A' },
};
function jarPath(w, h) {
  const p = new Path2D(), m = w * 0.31, b = w * 0.25, r = w / 2;
  p.moveTo(-m, -h); p.bezierCurveTo(-r * 1.08, -h * 0.82, -r * 1.12, -h * 0.4, -b, 0); p.lineTo(b, 0); p.bezierCurveTo(r * 1.12, -h * 0.4, r * 1.08, -h * 0.82, m, -h); p.closePath(); return p;
}
/**
 * 장독 하나. 발바닥 가운데가 (x, y)
 * lid: 뚜껑이 들린 높이(px), tilt: 뚜껑 기울기, hop: 뛴 높이, face: 'calm' | 'sing' | 'flat', arms: 팔을 든 정도(0 아래 ~ 1 위), guard: 뚜껑을 앞으로 든 정도
 */
export function jar(c, kind, x, y, { lid = 0, tilt = 0, hop = 0, lean = 0, sq = [1, 1], face = 'calm', arms = 0, step = 0, guard = 0, scale = 1, glow = false, wrapped = false } = {}) {
  const { w, h, color, shine } = JARS[kind];
  c.save(); c.translate(x, y); c.scale(scale, scale);
  c.fillStyle = 'rgba(43,23,18,.2)'; c.fill(oval(0, 3, w * 0.46 * (1 - hop / 90), 7));
  for (const s of [-1, 1]) cut(c, oval(s * w * 0.17 + step * s * 5, -3 - Math.max(0, step * s) * 7 - hop * 0.6, 12, 7), '#D9A441', { line: 2.5, edge: 2 });
  c.translate(0, -7 - hop); c.rotate(lean); c.scale(...sq);
  const mouth = w * 0.31, up = lid * (1 - guard);
  // 뚜껑이 곧 입: 뚜껑과 몸통 사이로 빨간 입속이 보인다
  if (up > 2) {
    const gap = poly([[-mouth + 2, -h + 3], [mouth - 2, -h + 3], [mouth + 1, -h - up * 0.92], [-mouth - 1, -h - up * 0.92]]);
    cut(c, gap, MOUTH, { line: 3, edge: 3 }); c.save(); c.clip(gap); c.fillStyle = TONGUE; c.fill(oval(3, -h + 4, mouth * 0.7, Math.min(13, up * 0.45))); c.restore();
  }
  const body = jarPath(w, h); if (glow) { c.strokeStyle = '#FFC72E'; c.lineWidth = 20; c.lineJoin = 'round'; c.stroke(body); }
  cut(c, body, color, { line: 4, edge: 4 });
  c.save(); c.clip(body); line(c, [[-w * 0.37, -h * 0.7], [-w * 0.41, -h * 0.5], [-w * 0.36, -h * 0.28]], shine, w * 0.085);
  c.strokeStyle = shine; c.globalAlpha = 0.65; c.lineWidth = 3; c.beginPath(); for (let i = -w / 2; i <= w / 2; i += 4) c.lineTo(i, -h * 0.82 + Math.sin(i * 0.32) * 3); c.stroke(); c.globalAlpha = 1;
  if (kind === 'tong') { c.fillStyle = '#7DB343'; c.fillRect(-w, -h * 0.34, w * 2, 15); for (let i = -4; i < 5; i++) c.fill(oval(i * 13, -h * 0.34 + 15, 8, 6)); line(c, [[-w, -h * 0.3], [w, -h * 0.3]], '#E9F2C4', 3); }
  c.restore();
  if (kind === 'gil') { line(c, [[-mouth - 3, -h + 11], [0, -h + 17], [mouth + 3, -h + 11]], '#E8C770', 6); for (const s of [-9, 8]) cut(c, oval(s, -h + 26, 4, 9, s * 0.02), '#E0372B', { line: 1.5, edge: 0 }); }
  // 눈: 노래할 때는 웃고, 실패하면 납작해진다
  const ey = -h * (kind === 'gil' ? 0.6 : 0.62), ex = w * 0.15;
  for (const s of [-1, 1]) {
    if (face === 'sing') { c.strokeStyle = PAPER; c.lineWidth = 4.5; c.lineCap = 'round'; c.beginPath(); c.arc(s * ex + 5, ey + 2, 6, Math.PI * 1.08, Math.PI * 1.92); c.stroke(); }
    else if (face === 'flat') line(c, [[s * ex - 1, ey], [s * ex + 11, ey]], PAPER, 4.5);
    else { c.fillStyle = PAPER; c.fill(oval(s * ex + 5, ey, 4.4, 7.4)); }
  }
  // 새끼줄 팔
  for (const s of [-1, 1]) { const sx = s * w * 0.46, sy = -h * 0.5, len = w * 0.24 + 10, a = mix(1.25, -1.2, arms), hx = sx + s * Math.cos(a) * len + (s > 0 ? guard * 10 : 0), hy = sy + Math.sin(a) * len; line(c, [[sx, sy], [hx, hy]], INK, 11); line(c, [[sx, sy], [hx, hy]], '#E8C770', 6); cut(c, oval(hx, hy, 6.5), '#E8C770', { line: 2, edge: 0 }); }
  // 뚜껑
  c.save();
  c.translate(mix(0, w * 0.72, guard), mix(-h - up, -h * 0.42, guard)); c.rotate(tilt + guard * 1.45);
  const lw = mouth + 9, cap = new Path2D(); cap.moveTo(-lw, 2); cap.quadraticCurveTo(-lw, -17, 0, -18); cap.quadraticCurveTo(lw, -17, lw, 2); cap.closePath(); c.scale(1 + guard * 0.5, 1 + guard * 0.4);
  cut(c, oval(0, -20, 7, 6), color, { line: 3, edge: 3 }); cut(c, cap, kind === 'kko' ? '#F7E3B5' : color, { line: 3.5, edge: 3.5 });
  if (kind === 'kko') { line(c, [[-lw + 3, 0], [lw - 3, 0]], '#C22A20', 4); } else line(c, [[-lw * 0.6, -9], [-lw * 0.15, -12]], shine, 4);
  c.restore();
  if (wrapped) { c.globalAlpha = 0.75; for (let i = 0; i < 3; i++) line(c, [[-mouth - 13, -h - 14 + i * 13], [mouth + 13, -h - 4 + i * 11]], '#DCE8F2', 7); c.globalAlpha = 1; }
  c.restore();
}

/** 화난 눈. 방해꾼은 모두 이 눈을 가진다 */
function glare(c, x, y, s = 1, shut = false) {
  for (const k of [-1, 1]) { if (shut) { line(c, [[x + k * 11 * s - 5 * s, y], [x + k * 11 * s + 5 * s, y]], INK, 3.5 * s); continue; } c.fillStyle = PAPER; c.strokeStyle = INK; c.lineWidth = 2.5 * s; const e = oval(x + k * 11 * s, y, 7 * s, 7.5 * s); c.fill(e); c.stroke(e); c.fillStyle = INK; c.fill(oval(x + k * 11 * s - 2.5 * s, y + 1.5 * s, 3 * s)); line(c, [[x + k * 19 * s, y - 13 * s], [x + k * 4 * s, y - 7 * s]], INK, 4 * s); }
}
function fluff(r, n, wob) { const p = new Path2D(); for (let i = 0; i < n; i++) { const a = i / n * TAU; p.moveTo(0, 0); p.arc(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, r * (0.46 + 0.04 * Math.sin(i * 2.4 + wob)), 0, TAU); } p.moveTo(r * 0.7, 0); p.arc(0, 0, r * 0.7, 0, TAU); return p; }
function tin(c, w, h, face) { const b = box(-w / 2, -h, w, h, 9); cut(c, b, '#A3B0BB'); c.save(); c.clip(b); c.fillStyle = '#F0523D'; c.fillRect(-w / 2, -h * 0.76, w, h * 0.52); c.fillStyle = PAPER; c.fillRect(-w / 2, -h * 0.8, w, 4); c.fillRect(-w / 2, -h * 0.25, w, 4); line(c, [[-w * 0.38, -h * 0.95], [-w * 0.38, -h * 0.05]], 'rgba(255,255,255,.4)', w * 0.08); c.restore(); cut(c, oval(0, -h, w / 2 - 1, w * 0.13), '#D5DEE5', { line: 3, edge: 0 }); face(); }

const ART = {
  fly(c, o) { for (let i = 0; i < 5; i++) { const a = i * 1.26 + o.t * 1.4, x = Math.cos(a) * 25, y = -105 + Math.sin(a * 1.7) * 21, flap = Math.sin(o.t * 26 + i) * 4; c.globalAlpha = 0.85; for (const s of [-1, 1]) cut(c, oval(x + s * 7, y - 9, 8, 5 + flap * 0.5, s * 0.6), '#E8F6FF', { line: 1.5, edge: 0 }); c.globalAlpha = 1; cut(c, oval(x, y, 10, 9), '#6A4A7A', { line: 2.5, edge: 2.5 }); c.fillStyle = '#FF6B4A'; c.fill(oval(x - 5, y - 2, 3.4)); } },
  mold(c, o) { const k = 1 + (o.act === 'big' ? 0.22 : 0); c.translate(0, -38 * k); c.scale(k, k); cut(c, fluff(38, 7, o.t * 2), '#4E8A70'); c.fillStyle = '#A8D8B9'; for (const [x, y, r] of [[-17, -17, 5], [15, -21, 4], [22, 9, 5], [-22, 13, 4]]) c.fill(oval(x, y, r)); glare(c, -4, 0, 1, o.shut); },
  ice(c, o) { cut(c, poly([[-46, -12], [-34, -84], [-22, -12]]), '#9ED8F5', { line: 3 }); const b = box(-31, -64, 62, 62, 13); cut(c, b, o.weak ? '#FFFFFF' : '#D3EFFC'); line(c, [[-19, -50], [-19, -30]], '#FFFFFF', 7); line(c, [[17, -17], [8, -9]], '#8CCBEA', 4); glare(c, 2, -34, 1, o.shut); },
  wrap(c, o) { const b = box(-44, -46, 88, 42, 20); cut(c, b, '#B9C7D6'); cut(c, oval(-34, -25, 13, 20), '#F2F7FB', { line: 3, edge: 0 }); cut(c, oval(-34, -25, 5, 8), '#8A6A48', { line: 2, edge: 0 }); c.globalAlpha = 0.8; line(c, [[-10, -45], [-30, -72 - Math.sin(o.t * 4) * 6], [-52, -62]], '#E8F1F8', 9); c.globalAlpha = 1; glare(c, 10, -27, 0.9, o.shut); },
  can(c, o) { tin(c, 60, 76, () => glare(c, -3, -38, 1, o.shut)); },
  bigcan(c, o) { tin(c, 142, 176, () => { glare(c, -8, -92, 2.1, o.shut); line(c, [[-34, -57], [-6, -66], [24, -56]], INK, 6); }); cut(c, poly([[-36, -184], [-40, -222], [-18, -202], [0, -230], [18, -202], [40, -222], [36, -184]]), '#FFC72E'); },
  stone(c, o) { const lift = o.act === 'big' ? 34 + Math.sin(o.t * 22) * 3 : 0; c.translate(0, -lift); cut(c, poly([[-128, -14], [-136, -92], [-92, -168], [-14, -192], [72, -178], [126, -112], [130, -26], [92, -4], [-98, -2]]), '#8C8478', { line: 5 }); line(c, [[-96, -120], [-62, -154], [-20, -168]], '#C2B9A8', 10); cut(c, fluff(26, 6, 0), '#6E9A54', { line: 0, edge: 0 }); c.save(); c.translate(70, -160); cut(c, fluff(24, 6, 1), '#6E9A54', { line: 3, edge: 0 }); c.restore(); glare(c, -34, -98, 2.2, o.shut); line(c, [[-78, -52], [-44, -62], [2, -52]], INK, 7); for (const s of [-1, 1]) line(c, [[-34 + s * 14, -58], [-34 + s * 44, -40]], PAPER, 8); if (o.cracked) line(c, [[40, -182], [22, -140], [52, -112], [28, -70], [48, -30]], INK, 7); },
  queen(c, o) { const k = o.act === 'big' ? 1.1 : 1; c.translate(0, -136 * k); c.scale(k, k); for (let i = 0; i < 7; i++) { const a = -Math.PI * (0.18 + i * 0.107), x = Math.cos(a) * 146, y = Math.sin(a) * 146; line(c, [[x * 0.75, y * 0.75], [x, y]], INK, 9); cut(c, oval(x, y, 15 + (i % 2) * 4), i % 2 ? '#FFC72E' : '#E86A9A', { line: 3, edge: 3 }); } cut(c, fluff(132, 11, o.t * 1.6), '#3F7D66', { line: 5 }); c.fillStyle = '#8CC7A6'; for (const [x, y, r] of [[-66, -54, 16], [58, -62, 12], [78, 32, 17], [-72, 48, 13], [8, 82, 12]]) c.fill(oval(x, y, r)); glare(c, -16, -10, 2.4, o.shut); cut(c, oval(-16, 44, 20, 11), MOUTH, { line: 4, edge: 0 }); },
  king(c, o) {
    c.scale(0.74, 0.74); const open = o.act === 'open' ? 1 : 0; cut(c, box(-148, -410, 296, 404, 22), '#DDE9EF', { line: 6, edge: 5 });
    c.fillStyle = '#0D2D35'; c.fill(box(-134, -262, 268, 240, 10));
    if (open) { c.fillStyle = '#FFC72E'; c.globalAlpha = 0.35; c.fill(oval(0, -130, 112, 104)); c.globalAlpha = 1; if (!o.empty) jar(c, 'gil', 0, -30, { face: 'calm', scale: 1.35, lid: 5 + Math.sin(o.t * 8) * 3 }); }
    for (const s of [-1, 1]) { const w = open ? 46 : 131, x = s < 0 ? -134 : 134 - w; cut(c, open ? poly(s < 0 ? [[-134, -262], [-182, -284], [-182, -2], [-134, -22]] : [[134, -262], [182, -284], [182, -2], [134, -22]]) : box(x, -262, w, 240, 8), '#B9D3DF', { line: 4, edge: 0 }); if (!open) line(c, [[s * 16, -170], [s * 16, -112]], INK, 9); }
    glare(c, -18, -334, 2.5, o.shut); line(c, [[-62, -288], [-18, -298], [28, -286]], INK, 7); cut(c, poly([[-70, -412], [-78, -466], [-40, -438], [0, -478], [40, -438], [78, -466], [70, -412]]), '#8FD6F5', { line: 5 });
    for (const x of [-120, -92, 96, 122]) cut(c, poly([[x - 9, -410], [x + 9, -410], [x, -376]]), '#F2FBFF', { line: 2, edge: 0 });
  },
};
/** 방해꾼 하나. act: 이번에 할 행동, hurt: 맞은 뒤 남은 흔들림(0~1) */
export function foe(c, kind, x, y, o) {
  c.save(); c.translate(x + Math.sin(o.t * 60) * (o.hurt ?? 0) * 7, y); c.fillStyle = 'rgba(43,23,18,.2)'; c.fill(oval(0, 3, FOES[kind].w * 0.52, 9)); c.translate(0, -(o.hop ?? 0)); c.rotate(o.spin ?? 0); if (o.sq) c.scale(...o.sq); ART[kind](c, o); c.restore();
}
export const foeTop = kind => ({ fly: 150, mold: 96, ice: 92, wrap: 88, can: 98, bigcan: 246, stone: 214, queen: 300, king: 366 })[kind];

/** 머리 위 예고판 */
export function omen(c, act, x, y, t) {
  const s = { hit: ['툭', '#FFF6E0'], big: ['막아!', '#FFC72E'], dash: ['막아!', '#FFC72E'], wrap: ['감기!', '#FFC72E'], open: ['지금!', '#7DD66B'] }[act]; if (!s) return;
  const w = s[0].length * 27 + 26, by = y + Math.sin(t * 5) * 4; cut(c, poly([[x - w / 2, by - 25], [x + w / 2, by - 25], [x + w / 2, by + 20], [x + 11, by + 20], [x, by + 35], [x - 11, by + 20], [x - w / 2, by + 20]]), s[1], { line: 4, edge: 3 }); text(c, s[0], x, by - 1, 28, INK, null);
}

// ── 배경 ── cam: 카메라가 간 거리, W: 보이는 너비, G: 땅 높이
const each = (cam, speed, gap, W, f) => { const o = cam * speed, a = Math.floor((o - gap) / gap); for (let i = a; i * gap - o < W + gap; i++) f(i * gap - o, ((i % 97) + 97) % 97); };
const flat = (c, p, color) => { c.fillStyle = color; c.fill(p); };
const SCENES = [
  { far(c, cam, W, G) { each(cam, 0.2, 250, W, (x, i) => { const h = 130 + (i * 67) % 120; flat(c, box(x, G - h, 190, h + 9, 4), i % 2 ? '#8FC4B4' : '#9BCFC0'); for (let k = 0; k < 6; k++) flat(c, box(x + 22 + (k % 3) * 54, G - h + 24 + (k > 2 ? 48 : 0), 28, 26, 2), '#D9F2E8'); }); },
    mid(c, cam, W, G) { each(cam, 0.5, 620, W, (x, i) => { if (i % 2) { cut(c, box(x + 40, G - 206, 120, 96, 26), '#3E8EB0', { line: 3, edge: 0 }); line(c, [[x + 60, G - 110], [x + 60, G - 40]], INK, 7); line(c, [[x + 140, G - 110], [x + 140, G - 40]], INK, 7); line(c, [[x + 40, G - 168], [x + 160, G - 168]], '#2C6F8C', 5); } else { line(c, [[x + 90, G - 40], [x + 90, G - 260]], INK, 7); for (const k of [0, 1, 2]) line(c, [[x + 52 + k * 9, G - 248 + k * 26], [x + 128 - k * 9, G - 248 + k * 26]], INK, 5); }
      line(c, [[x + 210, G - 212], [x + 400, G - 196], [x + 590, G - 212]], INK, 3); [['#F0523D', 232, 62], ['#FFF6E0', 308, 82], ['#FFC72E', 404, 58], ['#3E8EF0', 476, 74]].forEach(([k, dx, h]) => cut(c, box(x + dx, G - 204, 58, h, 5), k, { line: 3, edge: 0 })); });
      each(cam, 0.5, 74, W, (x, i) => { flat(c, box(x, G - 52, 70, 25, 3), i % 2 ? '#D98A5E' : '#CF7B50'); flat(c, box(x - 35, G - 24, 70, 25, 3), i % 3 ? '#D98A5E' : '#C06B43'); }); } },
  { far(c, cam, W, G) { each(cam, 0.2, 420, W, (x, i) => { const p = new Path2D(); p.moveTo(x - 120, G); p.quadraticCurveTo(x + 210, G - 250 - (i % 3) * 40, x + 540, G); flat(c, p, i % 2 ? '#E3A62F' : '#EBB437'); }); },
    mid(c, cam, W, G) { each(cam, 0.5, 700, W, x => { flat(c, box(x + 40, G - 120, 270, 121, 2), '#F2E2BD'); for (const k of [70, 170, 250]) cut(c, box(x + k, G - 92, 46, 70, 2), '#8C5A33', { line: 3, edge: 0 }); const r = new Path2D(); r.moveTo(x, G - 116); r.quadraticCurveTo(x + 40, G - 150, x + 60, G - 200); r.lineTo(x + 290, G - 200); r.quadraticCurveTo(x + 310, G - 150, x + 350, G - 116); r.closePath(); cut(c, r, '#4C5A5E', { line: 4, edge: 0 }); for (let k = 0; k < 8; k++) line(c, [[x + 72 + k * 30, G - 194], [x + 48 + k * 37, G - 124]], '#6E7F84', 5);
      line(c, [[x + 500, G], [x + 508, G - 130], [x + 470, G - 210]], '#6B3E25', 17); line(c, [[x + 508, G - 130], [x + 560, G - 220]], '#6B3E25', 12); for (const [a, b] of [[440, 230], [482, 268], [534, 262], [582, 236], [512, 208], [560, 190]]) { cut(c, oval(x + a, G - b, 17, 15), '#F0702A', { line: 3, edge: 0 }); flat(c, oval(x + a, G - b - 13, 8, 4), '#5D8A3A'); } });
      each(cam, 0.8, 480, W, x => { cut(c, poly([[x, G + 2], [x + 34, G - 24], [x + 250, G - 24], [x + 226, G + 2]]), '#E0C27C', { line: 3, edge: 0 }); for (let k = 0; k < 16; k++) line(c, [[x + 38 + k * 12, G - 9 - (k % 3) * 4], [x + 48 + k * 12, G - 12 - (k % 2) * 5]], '#D32E22', 6); }); } },
  { far(c, cam, W, G) { each(cam, 0.2, 330, W, (x, i) => { const h = 150 + (i % 3) * 34; flat(c, poly([[x, G], [x, G - h], [x + 110, G - h - 66], [x + 220, G - h], [x + 220, G]]), '#88B9DC'); flat(c, poly([[x - 14, G - h + 9], [x + 110, G - h - 74], [x + 234, G - h + 9], [x + 206, G - h + 9], [x + 110, G - h - 46], [x + 14, G - h + 9]]), '#F4F9FC'); flat(c, box(x + 84, G - h + 26, 50, 40, 2), '#FFE08A'); }); },
    mid(c, cam, W, G, t) { each(cam, 0.5, 560, W, x => { line(c, [[x + 60, G], [x + 60, G - 320]], '#6B5348', 14); line(c, [[x + 10, G - 286], [x + 110, G - 286]], '#6B5348', 9); line(c, [[x + 14, G - 292], [x + 290, G - 250], [x + 570, G - 292]], '#4A5A68', 3); cut(c, box(x + 140, G - 84, 380, 86, 3), '#C96F4A', { line: 3, edge: 0 }); const s = new Path2D(); s.moveTo(x + 130, G - 78); for (let k = 0; k < 8; k++) s.arc(x + 160 + k * 49, G - 86, 27, Math.PI, 0); s.lineTo(x + 530, G - 78); s.closePath(); flat(c, s, '#F4F9FC'); });
      each(cam, 0.8, 640, W, x => { for (const [a, b] of [[0, 0], [54, 0], [108, 0], [27, 38], [81, 38], [54, 76]]) { cut(c, oval(x + a, G - 20 - b, 29, 22), '#E9F2C4', { line: 3, edge: 0 }); flat(c, oval(x + a - 12, G - 20 - b, 14, 17), '#7DB343'); } });
      for (let i = 0; i < 46; i++) flat(c, oval((((i * 173 + Math.sin(t + i) * 14 - cam * (0.4 + (i % 3) * 0.2)) % (W + 40)) + W + 40) % (W + 40) - 20, (i * 97 + t * (34 + (i % 4) * 11)) % G, 3 + (i % 3)), '#FFFFFF'); } },
  { far(c, cam, W, G) { each(cam, 0.2, 300, W, (x, i) => { flat(c, box(x, 0, 24, G, 0), '#1F5D68'); for (let k = 0; k < 4; k++) { flat(c, box(x + 24, 90 + k * 118, 276, 11, 0), '#2B7380'); for (let j = 0; j < 4; j++) flat(c, box(x + 42 + j * 62, 90 + k * 118 - 46 - ((i + j + k) % 3) * 10, 42, 46 + ((i + j + k) % 3) * 10, 7), ['#1D5762', '#25666F', '#2E7681'][(i + j + k) % 3]); } }); },
    mid(c, cam, W, G, t) { each(cam, 0.5, 520, W, (x, i) => { line(c, [[x, 66], [x + 330, 66], [x + 330, 150], [x + 520, 150], [x + 520, 66]], '#0B252C', 27); line(c, [[x, 66], [x + 330, 66], [x + 330, 150], [x + 520, 150], [x + 520, 66]], '#C98A4A', 17); for (const k of [70, 160, 250]) flat(c, poly([[x + k - 13, 78], [x + k + 13, 78], [x + k, 122 + (k % 4) * 9]]), '#CFF2FF'); const s = (t * 0.45 + i * 0.3) % 1; c.globalAlpha = (1 - s) * 0.3; flat(c, oval(x + 425 + s * 22, 180 + s * 90, 18 + s * 34), '#E4F6FF'); c.globalAlpha = 1; cut(c, box(x + 90, G - 64, 210, 66, 6), '#8A9C7A', { line: 3, edge: 0 }); for (let k = 0; k < 5; k++) cut(c, oval(x + 116 + k * 40, G - 68, 17, 21), i % 2 ? '#F7E3B5' : '#E8A87C', { line: 3, edge: 0 }); });
      each(cam, 0.8, 210, W, x => flat(c, poly([[x, G + 2], [x + 34, G - 27], [x + 60, G - 7], [x + 92, G - 36], [x + 132, G + 2]]), '#7FC3D8')); } },
];
/** heat: 피버로 물든 정도(0~1) */
export function scene(c, zone, cam, W, H, G, t, heat = 0) {
  const z = ZONES[zone]; c.fillStyle = z.sky; c.fillRect(0, 0, W, H);
  if (heat < 1) SCENES[zone].far(c, cam, W, G);
  if (heat > 0) {
    // 피버: 왼쪽에서 오른쪽으로 국물 물결이 번진다
    const edge = -80 + (W + 160) * heat; c.save(); const p = new Path2D(); p.moveTo(-20, 0); for (let y = 0; y <= G + 20; y += 20) p.lineTo(edge + Math.sin(y * 0.03) * 26, y); p.lineTo(-20, G + 20); p.closePath(); c.clip(p); c.fillStyle = '#FFA62B'; c.fillRect(0, 0, W, G);
    [['#F98A1E', 235, 24, 0.5], ['#EC6A1C', 165, 20, -0.7], ['#D54B1E', 95, 16, 0.9]].forEach(([k, h, a, s]) => { const w = new Path2D(); w.moveTo(0, G); for (let x = 0; x <= W + 24; x += 24) w.lineTo(x, G - h + Math.sin((x + cam * 0.2) * 0.012 + t * s) * a); w.lineTo(W + 24, G); w.closePath(); flat(c, w, k); }); c.restore();
  }
  SCENES[zone].mid(c, cam, W, G, t);
  c.fillStyle = z.ground; c.fillRect(0, G, W, H - G); c.fillStyle = INK; c.fillRect(0, G, W, 5);
  each(cam, 1, 130, W, (x, i) => flat(c, box(x, G + 24 + (i % 3) * 19, 46 + (i % 4) * 12, 7, 4), 'rgba(43,23,18,.16)'));
}
export function goal(c, x, G, zone) { line(c, [[x, G], [x, G - 250]], INK, 15); line(c, [[x, G], [x, G - 250]], '#E8C770', 8); cut(c, poly([[x + 4, G - 246], [x + 124, G - 214], [x + 4, G - 176]]), zone === 3 ? '#8FD6F5' : '#F0523D'); text(c, '도착', x + 42, G - 212, 27); }
/** 간장 줄기: 포물선 (k: 0~1) */
export function shot(c, a, b, k, big, kind) { const x = mix(a[0], b[0], k), y = mix(a[1], b[1], k) - Math.sin(k * Math.PI) * (kind === 'gil' ? 170 : 70); for (let i = 3; i >= 0; i--) { const q = Math.max(0, k - i * 0.035), px = mix(a[0], b[0], q), py = mix(a[1], b[1], q) - Math.sin(q * Math.PI) * (kind === 'gil' ? 170 : 70); cut(c, oval(px, py, (big ? 15 : 10) - i * 2), big ? '#FFC72E' : '#7A2E16', { line: 2, edge: 2 }); } return [x, y]; }
export function scraps(c, x, y, k, color, seed = 0) { for (let i = 0; i < 7; i++) { const a = i * 0.9 + seed, d = k * (70 + (i % 3) * 26); c.save(); c.translate(x + Math.cos(a) * d, y - Math.sin(k * 2.6) * 60 + Math.sin(a) * d * 0.6 + k * k * 90); c.rotate(a + k * 6); c.globalAlpha = 1 - k * k; cut(c, box(-9, -7, 18, 14, 2), color, { line: 2, edge: 2 }); c.restore(); } }
