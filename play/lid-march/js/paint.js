// 그림: art/에서 뽑아 둔 픽셀 그림(img/*.png)을 낮은 해상도 캔버스에 찍는다. 좌표는 싸움과 같은 단위(논리 단위)로 받고, 그림 한 칸은 U만큼이다.
export const INK = '#24101c', PAPER = '#fffaea', GOLD = '#ffcc38', RED = '#f0523d', U = 2.4;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k, px = v => Math.round(v / U);
export const ease = k => { k = clamp(k); return k * k * (3 - 2 * k); };

// ── 그림 파일 ──
const SHEETS = ['jars', 'elder', 'foes', 'bigcan', 'stone', 'queen', 'king', 'folk', 'bundle', 'goal', 'sky0', 'far0', 'mid0', 'near0', 'sky1', 'far1', 'mid1', 'near1', 'sky2', 'far2', 'mid2', 'near2', 'far3', 'mid3', 'near3'], ART = {};
if (globalThis.Image) for (const n of SHEETS) { const i = new Image(); i.onload = () => { ART[n] = i; }; i.onerror = () => console.error('그림을 못 읽었어요: ' + n); i.src = new URL(`../img/${n}.png`, import.meta.url); }
const CELL = { jars: [68, 92, 34, 88], elder: [68, 92, 34, 88], foes: [64, 56, 32, 52], bigcan: [152, 176, 76, 170], stone: [152, 176, 76, 170], queen: [152, 176, 76, 170], king: [152, 176, 76, 170], folk: [96, 96, 48, 90], bundle: [64, 80, 32, 40], goal: [72, 128, 10, 124] };
/** 그림 한 칸을 찍는다. (x, y)는 발바닥이 놓일 캔버스 칸 */
function put(c, name, col, row, x, y, sheet = ART[name]) { if (!sheet) return; const [w, h, ox, oy] = CELL[name]; c.drawImage(sheet, col * w, row * h, w, h, x - ox, y - oy, w, h); }
const tints = {};
/** 한 가지 색으로 채운 그림자 판 */
function tint(name, color) { const k = name + color; if (!tints[k] && ART[name]) { const s = document.createElement('canvas'), i = ART[name]; s.width = i.width; s.height = i.height; const q = s.getContext('2d'); q.drawImage(i, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = color; q.fillRect(0, 0, s.width, s.height); tints[k] = s; } return tints[k]; }

// ── 도형 ── 모두 칸 단위 네모로 채워 가장자리가 번지지 않는다
const bar = (c, x, y, w, h, color) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
function disc(c, x, y, rx, ry, color) { c.fillStyle = color; for (let j = -Math.ceil(ry); j <= ry; j++) { const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (j / (ry + 0.5)) ** 2))); if (w > 0) c.fillRect(x - w, y + j, w * 2, 1); } }
/** 속이 빈 타원. top: 위쪽 반만 */
export function ring(c, X, Y, RX, RY, W, color, top) { const x = px(X), y = px(Y), rx = RX / U, ry = RY / U, w = Math.max(1, W / U); c.fillStyle = color; for (let j = -Math.ceil(ry); j <= (top ? 0 : ry); j++) { const o = Math.round(rx * Math.sqrt(Math.max(0, 1 - (j / ry) ** 2))), q = 1 - (j / Math.max(0.1, ry - w * Math.min(1, ry / rx))) ** 2, i = q > 0 ? Math.round((rx - w) * Math.sqrt(q)) : 0; if (o <= 0) continue; if (i <= 0) c.fillRect(x - o, y + j, o * 2, 1); else { c.fillRect(x - o, y + j, o - i, 1); c.fillRect(x + i, y + j, o - i, 1); } } }
function fill(c, pts, color) { c.fillStyle = color; const ys = pts.map(p => p[1]); for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) { const xs = []; pts.forEach(([ax, ay], i) => { const [bx, by] = pts[(i + 1) % pts.length], q = y + 0.5; if (ay <= q !== by <= q) xs.push(ax + (q - ay) / (by - ay) * (bx - ax)); }); xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) { const a = Math.round(xs[i]), b = Math.round(xs[i + 1]); if (b > a) c.fillRect(a, y, b - a, 1); } } }
/** 네 귀퉁이를 한 칸씩 깎은 판 */
const plate = (c, x, y, w, h, color) => { bar(c, x + 1, y, w - 2, h, color); bar(c, x, y + 1, w, h - 2, color); };
export function star(c, X, Y, R, big) { const x = px(X), y = px(Y), at = r => Array.from({ length: 16 }, (_, i) => { const a = i / 16 * Math.PI * 2, d = i % 2 ? r * 0.42 : r * (i % 4 ? 0.72 : 1); return [x + Math.cos(a) * d, y + Math.sin(a) * d]; }); fill(c, at(R / U + 3), INK); fill(c, at(R / U), big ? GOLD : PAPER); fill(c, at(R / U * 0.5), big ? PAPER : GOLD); }
export function gauge(c, X, Y, W, v) { const x = px(X - W / 2), y = px(Y), w = px(W); plate(c, x - 2, y - 2, w + 4, 7, PAPER); bar(c, x - 1, y - 1, w + 2, 5, INK); bar(c, x, y, w, 3, '#6a2434'); bar(c, x, y, Math.max(1, Math.round(w * v)), 3, RED); bar(c, x, y, Math.max(1, Math.round(w * v)), 1, '#ff9a6c'); }

// ── 글자 ── 갈무리11을 12px로 그려 한 칸씩 잘라 둔 뒤 정수 배로 키운다
const FONT = '12px "Galmuri11B"', words = new Map(), pen = globalThis.document?.createElement('canvas').getContext('2d', { willReadFrequently: true });
globalThis.document?.fonts?.load(FONT, '뚜껑').catch(() => {});        // 못 받으면 기본 글꼴로 그린다
function glyphs(s, n, color, edge) {
  const key = [s, n, color, edge].join('|'), old = words.get(key); if (old) return old; const ok = document.fonts.check(FONT, s);
  pen.canvas.width = 400; pen.canvas.height = 18; pen.font = FONT; const w = Math.min(396, Math.ceil(pen.measureText(s).width)); pen.fillStyle = '#000'; pen.textBaseline = 'alphabetic'; pen.fillText(s, 1, 13); const d = pen.getImageData(0, 0, w + 2, 18).data;
  const m = document.createElement('canvas'), e = edge ? Math.max(1, Math.min(2, n)) : 0; m.width = (w + 2) * n + e * 2; m.height = 18 * n + e * 2; const q = m.getContext('2d'), on = []; for (let y = 0; y < 18; y++) for (let x = 0; x < w + 2; x++) if (d[(y * (w + 2) + x) * 4 + 3] > 110) on.push([x, y]);
  if (e) { q.fillStyle = edge; for (const [x, y] of on) q.fillRect(x * n, y * n, n + e * 2, n + e * 2); } q.fillStyle = color; for (const [x, y] of on) q.fillRect(x * n + e, y * n + e, n, n);
  if (ok) { if (words.size > 300) words.clear(); words.set(key, m); } return m;
}
/** 가운데가 (x, y)인 글자. size는 논리 단위 */
export function label(c, s, x, y, size, color = PAPER, edge = INK) { const m = glyphs(s, Math.max(1, Math.round(size / U / 12)), color, edge); c.drawImage(m, px(x) - (m.width >> 1), px(y) - Math.round(m.height * 0.5)); }
export const half = (s, size) => { const n = Math.max(1, Math.round(size / U / 12)); return (glyphs(s, n, PAPER, INK).width / 2 + 4) * U; };
/** 노래 말풍선: 먹빛 판에 큰 글자 */
export function speech(c, s, x, y, size, color) { const m = glyphs(s, Math.max(1, Math.round(size / U / 12)), color, null), w = m.width + 10, h = Math.round(m.height * 0.86), X = px(x) - (w >> 1), Y = px(y) - (h >> 1); plate(c, X, Y, w, h, INK); fill(c, [[X + 8, Y + h - 1], [X + 18, Y + h - 1], [X + 6, Y + h + 7]], INK); c.drawImage(m, X + 5, Y + Math.round((h - m.height) / 2)); }

/** 박 순간 눌렸다 튀어 오르는 정도. p: 박 안의 위치(0~1) → [가로, 세로] */
export function squash(p, amount = 1) { const s = p < 0.14 ? mix(0.1, -0.055, ease(p / 0.14)) : p < 0.4 ? mix(-0.055, 0, ease((p - 0.14) / 0.26)) : 0; return [1 + s * amount, 1 - s * amount]; }

// ── 장독 ──
const ROW = { tong: 0, gil: 1, kko: 2 }, WIDE = { tong: 21, gil: 14, kko: 14 }, TALL = { tong: 38, gil: 50, kko: 24 };
const shade = (c, x, y, r) => { c.globalAlpha *= 0.38; disc(c, x + 2, y, r + 2, 2, INK); c.globalAlpha /= 0.38; };
/**
 * 장독 하나. 발바닥 가운데가 (x, y). 자세 값은 미리 그려 둔 열다섯 장 가운데 하나를 고르는 데 쓴다.
 * lid: 뚜껑이 들린 높이, hop: 뛴 높이, face: 'calm' | 'sing' | 'flat', step: 걸음(-1, 1), guard: 뚜껑을 앞으로 든 정도, blink: 눈 깜박임
 */
export function jar(c, kind, x, y, { lid = 0, hop = 0, sq = [1, 1], face = 'calm', step = 0, guard = 0, glow = false, wrapped = false, blink = false } = {}) {
  const r = ROW[kind], X = px(x), Y = px(y), top = Y - px(hop), low = sq[1] < 0.955, away = lid > 42;
  const f = guard > 0.5 ? (low ? 8 : 7) : away ? 12 : face === 'flat' ? (lid > 6 ? 11 : 6) : face === 'sing' ? (step && lid > 5 ? (step < 0 ? 9 : 10) : lid > 25 ? 4 : lid > 13 ? 3 : low ? 1 : 2) : lid > 16 ? 3 : lid > 6 ? 14 : low ? 1 : blink ? 5 : 0;
  shade(c, X, Y, Math.max(4, WIDE[kind] - px(hop) * 0.25));
  if (glow) { const g = tint('jars', GOLD); for (const [a, b] of [[-2, 0], [2, 0], [0, -2], [-1, -1], [1, -1]]) put(c, 'jars', f, r, X + a, top + b, g); }
  put(c, 'jars', f, r, X, top); if (away) put(c, 'jars', 13, r, X + Math.round(Math.sin(lid * 0.09) * 3), top - TALL[kind] + 6 - px(lid));
  if (wrapped) { const w = WIDE[kind]; c.globalAlpha = 0.8; for (let i = 0; i < 3; i++) for (let j = -w - 3; j < w + 3; j += 3) bar(c, X + j, top - TALL[kind] + i * 7 + Math.round((j + w) / 7), 3, 3, i % 2 ? '#b4c4d8' : '#e6f0f8'); c.globalAlpha = 1; }
}
/** 씨간장 독. ice: 얼음에 갇힘 */
export function elder(c, x, y, { lid = 0, hop = 0, face = 'calm', sq = [1, 1], ice = false } = {}) { const X = px(x), Y = px(y); shade(c, X, Y, 14); put(c, 'elder', ice ? 4 : face === 'flat' ? 3 : lid > 6 ? 2 : sq[1] < 0.955 ? 1 : 0, 0, X, Y - px(hop)); }

// ── 방해꾼 ──
const SMALL = { fly: 0, mold: 1, ice: 2, wrap: 3, can: 4 }, BODY = { fly: 14, mold: 15, ice: 17, wrap: 19, can: 13, bigcan: 33, stone: 56, queen: 46, king: 46 };
/** 방해꾼 하나. act: 이번에 할 행동, hurt: 맞은 뒤 남은 흔들림(0~1) */
export function foe(c, kind, x, y, { t = 0, act, hurt = 0, shut, weak, hop = 0, spin = 0, sq = [1, 1], cracked, empty } = {}) {
  const X = px(x) + Math.round(Math.sin(t * 60) * hurt * 3), Y = px(y), small = kind in SMALL, lift = kind === 'stone' && act === 'big' ? 14 + Math.round(Math.sin(t * 22)) : 0, up = px(hop) + lift, low = sq[1] < 0.97; shade(c, X, Y, BODY[kind]);
  if (kind === 'fly') { for (let i = 0; i < 5; i++) { const a = i * 1.26 + t * 1.4; put(c, 'foes', Math.sin(t * 26 + i) > 0 ? 0 : 1, 0, X + Math.round(Math.cos(a) * 12), Y - 38 + Math.round(Math.sin(a * 1.7) * 10) - up); } return; }
  const turn = Math.round(spin / (Math.PI / 2)); if (turn) { const m = 15; c.save(); c.translate(X, Y - up - m); c.rotate(turn * Math.PI / 2); put(c, small ? 'foes' : kind, 0, small ? SMALL[kind] : 0, 0, m); c.restore(); return; }
  if (small) return put(c, 'foes', shut ? (kind === 'ice' && weak ? 3 : 2) : kind === 'mold' && act === 'big' ? 3 : kind === 'wrap' && Math.sin(t * 4) > 0 ? 3 : low ? 1 : 0, SMALL[kind], X, Y - up);
  if (kind === 'king' && act === 'open') return put(c, 'king', empty ? 2 : shut ? 1 : 0, 1, X, Y - up);
  put(c, kind, shut ? 2 : kind === 'queen' && act === 'big' ? 3 : low ? 1 : 0, kind === 'stone' && cracked ? 1 : 0, X, Y - up);
}
export const foeTop = kind => ({ fly: 150, mold: 96, ice: 98, wrap: 90, can: 98, bigcan: 266, stone: 220, queen: 306, king: 370 })[kind];

/** 머리 위 예고판 */
export function omen(c, act, x, y, t) {
  const s = { hit: ['툭', PAPER], big: ['막아!', GOLD], dash: ['막아!', GOLD], wrap: ['감기!', GOLD], open: ['지금!', '#8fdc6c'] }[act]; if (!s) return;
  const m = glyphs(s[0], 1, INK, null), w = m.width + 8, X = px(x) - (w >> 1), Y = px(y) - 10 + (Math.sin(t * 5) > 0 ? 1 : 0); plate(c, X - 1, Y - 1, w + 2, 21, INK); fill(c, [[X + w / 2 - 6, Y + 19], [X + w / 2 + 6, Y + 19], [X + w / 2, Y + 27]], INK); plate(c, X, Y, w, 19, s[1]); fill(c, [[X + w / 2 - 4, Y + 18], [X + w / 2 + 4, Y + 18], [X + w / 2, Y + 24]], s[1]); c.drawImage(m, X + 4, Y);
}
export function goal(c, x, G, zone) { put(c, 'goal', zone === 3 ? 1 : 0, 0, px(x), px(G)); label(c, '도착', x + 48, G - 228, 28, zone === 3 ? INK : PAPER, null); }
/** 간장 줄기: 꼬리로 갈수록 가늘어지는 포물선 (k: 0~1) */
export function shot(c, a, b, k, big, kind) {
  const arc = (kind === 'gil' ? 170 : 70) / U, at = q => [Math.round(mix(a[0], b[0], q) / U), Math.round((mix(a[1], b[1], q)) / U - Math.sin(q * Math.PI) * arc)], n = 26, w = big ? 5 : 3;
  for (const [grow, color] of [[2, INK], [0, big ? '#e89c20' : '#a8432a']]) for (let i = n; i >= 0; i--) { const q = k - i * 0.011; if (q < 0) continue; const [x, y] = at(q), s = Math.max(1, Math.round(w * (1 - i / n * 0.8))) + grow; bar(c, x - (s >> 1), y - (s >> 1), s, s, color); }
  const [x, y] = at(k); bar(c, x - 1, y - 1, 2, 2, big ? '#fff4b0' : '#ffb478');
}
export function scraps(c, x, y, k, color, seed = 0) { for (let i = 0; i < 9; i++) { const a = i * 0.9 + seed, d = k * (70 + (i % 3) * 26), X = px(x + Math.cos(a) * d), Y = px(y - Math.sin(k * 2.6) * 60 + Math.sin(a) * d * 0.6 + k * k * 90), s = Math.max(1, Math.round((3 + i % 3) * (1 - k * 0.7))); bar(c, X - 1, Y - 1, s + 2, s + 2, INK); bar(c, X, Y, s, s, i % 3 ? color : PAPER); } }
const GIFTS = ['kimchi', 'bomb', 'lid', 'oil', 'soda'];
export function gift(c, kind, x, y, name) { put(c, 'bundle', GIFTS.indexOf(kind), 0, px(x), px(y)); tag(c, name, x, y + 98); }
/** 작은 이름표 */
function tag(c, s, x, y) { const m = glyphs(s, 1, PAPER, null), w = m.width + 6, X = px(x) - (w >> 1), Y = px(y) - 8; plate(c, X, Y, w, 17, INK); c.drawImage(m, X + 3, Y - 1); }

// ── 사람 ── who: 0 할머니, 1 막내, 2 솥. pose는 art/folk.mjs의 차례
export function folk(c, who, pose, x, y, hop = 0) { shade(c, px(x), px(y), who === 2 ? 20 : 14); put(c, 'folk', pose, who, px(x), px(y - hop)); }

// ── 배경 ──
const TOP = ['#2b2f66', '#4a2a5e', '#1e2454', '#0c1e34'], FLOOR = ['#326a58', '#84473a', '#98a2cc', '#205064'], HOT = ['#5e1436', '#9c1c3c', '#d2382c', '#f0702a', '#ffb43c'];
/** 옆으로 이어 붙이기. flip: 하나 걸러 뒤집어 이음매를 없앤다 */
function tile(c, name, off, y, W, flip) { const i = ART[name]; if (!i) return; const w = i.width; off = Math.round(off); for (let n = Math.floor(off / w); n * w - off < W; n++) { const x = n * w - off; if (flip && n & 1) { c.save(); c.translate(x + w, y); c.scale(-1, 1); c.drawImage(i, 0, 0); c.restore(); } else c.drawImage(i, x, y); } }
/** heat: 피버로 물든 정도(0~1) */
export function scene(c, zone, cam, W, H, G, t, heat = 0) {
  const w = Math.ceil(W / U) + 1, h = Math.ceil(H / U) + 1, g = px(G), o = cam / U; bar(c, 0, 0, w, h, TOP[zone]);
  if (heat < 1) {
    if (zone < 3) { for (let i = 0; i < 40 && g > 230; i++) bar(c, (i * 137 + 40) % w, (i * 89) % Math.max(1, g - 200), i % 7 ? 1 : 2, i % 7 ? 1 : 2, '#a894c8'); tile(c, 'sky' + zone, o * 0.04 + 480, g - 200, w, true); tile(c, 'far' + zone, o * 0.2, g - 120 - (zone ? 0 : 22), w); }
    else for (let y = g - 230; y > -230; y -= 230) tile(c, 'far3', o * 0.2, y, w);
  }
  if (heat > 0) {
    // 피버: 왼쪽에서 오른쪽으로 국물 물결이 번진다
    const edge = (w + 60) * heat; for (let x = 0; x < Math.min(w, edge); x += 4) { bar(c, x, 0, 4, g, HOT[0]); for (let i = 1; i < 5; i++) { const y = Math.round(g - [0, 170, 126, 84, 46][i] + Math.sin((x + o * 0.2) * 0.028 + t * [0, 0.5, -0.7, 0.9, -0.6][i] + i * 2) * (9 - i)); if (x + 4 < edge - Math.sin(y * 0.09) * 9 - (5 - i) * 6) bar(c, x, y, 4, g - y, HOT[i]); } }
  }
  const m = ART['mid' + zone]; if (zone === 3 && m && g > m.height) for (const k of [180, 300, 470]) for (let x = ((k - Math.round(o * 0.5)) % 480 + 480) % 480; x < w; x += 480) bar(c, x - 1, 0, 2, g - m.height, INK);
  if (m) tile(c, 'mid' + zone, o * 0.5, g - m.height - (zone ? 0 : 18), w);
  bar(c, 0, g, w, h - g, FLOOR[zone]); tile(c, 'near' + zone, o, g - 26, w);
  if (zone === 2) for (let i = 0; i < 56; i++) bar(c, Math.round((((i * 73 + Math.sin(t + i) * 6 - o * (0.4 + (i % 3) * 0.2)) % w) + w) % w), Math.round((i * 41 + t * (14 + (i % 4) * 5)) % g), i % 4 ? 1 : 2, i % 4 ? 1 : 2, PAPER);
  if (zone === 3) for (let i = 0; i < 24; i++) bar(c, Math.round((((i * 97 - o * 0.7) % w) + w) % w), Math.round((i * 53 + t * (4 + i % 3 * 2)) % g), 1, 1, '#a8dce0');
}
/** 화면 전체를 한 색으로 덮는다 */
export const veil = (c, W, H, color, a) => { c.globalAlpha = a; bar(c, 0, 0, Math.ceil(W / U) + 1, Math.ceil(H / U) + 1, color); c.globalAlpha = 1; };
export const block = (c, x, y, w, h, color) => bar(c, px(x), px(y), px(w), px(h), color);
/** 캔버스를 화면에 꼭 맞는 정수 배로 맞춘다. want: 논리 단위 하나가 차지했으면 하는 화면 점 수 → [너비, 높이, 배율] */
export function fit(canvas, want) {
  const r = canvas.parentElement.getBoundingClientRect(), d = devicePixelRatio || 1, w = r.width * d, h = r.height * d; if (!w || !h) return [0, 0, 1];
  const s = Math.max(1, Math.round(want(w, h) * U)), a = Math.ceil(w / s), b = Math.ceil(h / s); if (canvas.width !== a || canvas.height !== b) { canvas.width = a; canvas.height = b; } const cw = `${a * s / d}px`, ch = `${b * s / d}px`; if (canvas.style.width !== cw) canvas.style.width = cw; if (canvas.style.height !== ch) canvas.style.height = ch;
  const c = canvas.getContext('2d'); c.imageSmoothingEnabled = false; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; return [a * U, b * U, s / d / U];
}
