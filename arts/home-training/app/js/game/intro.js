// 인트로 모션그래픽: 여섯 장면을 시각 t만으로 그린다(같은 t면 늘 같은 그림이라 시험하고 고치기 쉽다).
//  자막 문장은 data.js의 STORY.start, 장면 길이와 자막이 뜨는 때는 아래 LENGTHS·CUES, 그림은 SCENES를 고친다.
import { byId } from '../exercises.js';
import { solve, poseAt, drawFigure, drawProtractor } from '../figure.js';
import { fit } from '../mirror.js';
import { say, hush, audioContext } from '../voice.js';
import { store } from '../store.js';
import { AREAS, MONSTERS, STORY } from './data.js';
import { drawMonster, drawScene, drawHat, drawPieces, drawHit, SUITS, AREA_COLORS } from './art.js';
import { drawGate, drawTower, drawShot } from './castle.js';

const LENGTHS = [4.6, 6.2, 3.8, 5.3, 6.8, 4.6], WIPE = 0.6;
const START = LENGTHS.reduce((a, d) => [...a, a.at(-1) + d], [0]);
/** 자막마다 [장면, 장면 안의 시각]. STORY.start의 차례와 같다 */
const CUES = [[0, 0], [1, 0], [1, 3.9], [2, 0], [3, 0], [4, 0], [5, 0]];
const LINES = CUES.map(([n, t], i) => ({ at: START[n] + t, text: STORY.start[i] }));
/** 움직임을 줄였을 때 넘겨 보는 정지 그림: 시각과 함께 보여 줄 자막 번호 */
const STILLS = [[0, 3.2, [0]], [1, 4.25, [1, 2]], [1, 5.2, [2]], [2, 3, [3]], [3, 3.45, [4]], [4, 0.95, [5]], [5, LENGTHS[5], [6]]].map(([n, t, lines]) => ({ at: START[n] + t, text: lines.map(i => STORY.start[i]).join(' ') }));
export const INTRO_LENGTH = START.at(-1);
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const TAU = Math.PI * 2, INK = '#15272F', GOLD = '#F2B632', PAPER = '#F4F7F5', FONT = '"Black Han Sans", "IBM Plex Sans KR", sans-serif';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), seg = (t, a, b) => clamp((t - a) / (b - a)), mix = (a, b, k) => a + (b - a) * k;
const smooth = k => k * k * (3 - 2 * k), out = k => 1 - (1 - k) ** 3, back = k => (k <= 0 ? 0 : 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2);
let V = 1;                                                  // 글자 단위: 작은 화면에서도 읽히게 그림보다 덜 줄인다
const drop = k => { for (let a = 0, b = 1; ; a += b, b /= 2) if (k >= (7 - 4 * a) / 11) return b * b - ((11 - 6 * a - 11 * k) / 4) ** 2; };     // 통통 튀며 떨어지기
const at = (c, x, y, fn, { r = 0, sx = 1, sy = sx, a = 1 } = {}) => { if (a <= 0 || !sx || !sy) return; c.save(); c.globalAlpha *= a; c.translate(x, y); c.rotate(r); c.scale(sx, sy); fn(); c.restore(); };

function word(c, text, x, y, size, { fill = PAPER, line = INK, w = 0.2, align = 'center' } = {}) { c.font = `400 ${size}px ${FONT}`; c.textAlign = align; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = size * w; c.strokeStyle = line; c.strokeText(text, x, y); c.fillStyle = fill; c.fillText(text, x, y); }
function bubble(c, text, x, y, size, k, W) {
  if (k <= 0) return;
  c.font = `400 ${size}px ${FONT}`; const half = c.measureText(text).width / 2 + size, lean = clamp(x, half, W - half) - x;      // 화면 밖으로 나가지 않게 몸만 옮긴다
  at(c, x, y, () => {
    c.font = `400 ${size}px ${FONT}`; const w = c.measureText(text).width + size * 1.3, h = size * 1.9;
    c.fillStyle = PAPER; c.strokeStyle = INK; c.lineWidth = size * 0.16; c.lineJoin = 'round';
    c.beginPath(); c.roundRect(lean - w / 2, -h - size * 0.6, w, h, h * 0.4); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(-size * 0.5, -size * 0.7); c.lineTo(0, 0); c.lineTo(size * 0.4, -size * 0.7); c.fill(); c.stroke(); c.fillRect(-size * 0.42, -size * 0.95, size * 0.76, size * 0.3);
    c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, lean, -h / 2 - size * 0.55);
  }, { sx: back(k), r: (1 - k) * 0.2 });
}
/** 각도기 조각 하나(36도). 0번이 왼쪽. 전체 각도기의 중심을 원점으로 그린다 */
function piece(c, i, r) {
  const a = Math.PI + (i * Math.PI) / 5, b = a + Math.PI / 5, q = r * 0.42;
  c.fillStyle = GOLD; c.strokeStyle = INK; c.lineWidth = r * 0.03; c.lineJoin = 'round'; c.beginPath(); c.arc(0, 0, r, a, b); c.arc(0, 0, q, b, a, true); c.closePath(); c.fill(); c.stroke();
  c.lineWidth = r * 0.02; c.beginPath(); for (let d = 1; d < 4; d++) { const e = a + (d * Math.PI) / 20, n = d === 2 ? 0.76 : 0.87; c.moveTo(Math.cos(e) * r, Math.sin(e) * r); c.lineTo(Math.cos(e) * r * n, Math.sin(e) * r * n); } c.stroke();
}
const middle = (i, r) => { const a = Math.PI + ((i + 0.5) * Math.PI) / 5; return [Math.cos(a) * r * 0.71, Math.sin(a) * r * 0.71]; };
/** 조각을 제 무게중심으로 옮겨 돌려 그린다 */
const loose = (c, i, r, x, y, turn, k = 1) => at(c, x, y, () => { const [mx, my] = middle(i, r); c.translate(-mx, -my); piece(c, i, r); }, { r: turn, sx: k });

const CALM = { hip: [0, -0.515], arm: [14, 8], leg: [4, 2] }, HERO = SUITS['suit-orange'] ?? Object.values(SUITS)[0], FOLK = [['suit-green', 'hat-cone'], ['suit-blue', 'hat-band']];
/** 사람. y는 발바닥, size는 키. 관절의 화면 위치를 돌려준다 */
function person(c, ex, time, x, y, size, { suit = HERO, hat = 'hat-leaf', pose } = {}) {
  const view = ex?.view ?? 'front', j = solve(pose ?? poseAt(ex.demo, time, view), view), w = size * 1.7;
  const o = drawFigure(c, j, { x: x - w / 2, y: y - size * 1.12, w, h: size * 1.16 }, { ...suit, floor: 'transparent', halo: INK }, { outline: { color: INK, width: size * 0.018 }, bounds: { x0: -0.85, x1: 0.85, y0: -1.12, y1: 0.04 } });
  if (hat) drawHat(c, hat, ...o.X(j.head), 0.065 * o.s, (-j.headLean * Math.PI) / 180);
  return { j, o };
}
function dust(c, x, y, size, k) { if (k <= 0 || k >= 1) return; c.fillStyle = '#D9C9B4'; for (let i = 0; i < 10; i++) { const s = i % 2 ? 1 : -1, d = (0.5 + (i % 5) * 0.32) * out(k); at(c, x + s * d * size, y - Math.sin(k * Math.PI) * size * (0.05 + (i % 3) * 0.09), () => { c.beginPath(); c.arc(0, 0, size * 0.11 * (1 - k) * (1 + (i % 3) * 0.4), 0, TAU); c.fill(); }, { a: 1 - k }); } }

/** 낮의 왕국. gloom: 0 맑음 → 1 어두움 */
function kingdom(c, W, H, u, t, gloom = 0) {
  const g = H * 0.8; c.fillStyle = '#BFE4F0'; c.fillRect(0, 0, W, H);
  at(c, W / 2, g, () => { c.fillStyle = '#D6EFF6'; for (let i = 0; i < 9; i++) { const a = Math.PI + (((i + t * 0.12) % 9) * Math.PI) / 9; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, W, a, a + 0.17); c.fill(); } });
  c.fillStyle = PAPER; for (let i = 0; i < 4; i++) { const x = ((i * 0.31 + 0.06 + t * 0.012) % 1.2) * W - W * 0.1, y = H * (0.13 + (i % 2) * 0.12), r = 24 * u; c.beginPath(); c.arc(x, y, r, 0, TAU); c.arc(x + r * 1.2, y - r * 0.4, r * 1.2, 0, TAU); c.arc(x + r * 2.5, y, r * 0.9, 0, TAU); c.fill(); }
  const hill = (col, base, amp, n, p) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= 40; x++) c.lineTo((x / 40) * W, g - H * (base + amp * Math.sin((x / 40) * n + p))); c.lineTo(W, H); c.fill(); };
  hill('#A9D3A0', 0.13, 0.06, 5, 0.6); hill('#8FC48C', 0.05, 0.04, 7, 2.4);
  c.fillStyle = '#6FAE72'; c.fillRect(0, g, W, H - g); c.fillStyle = '#5C9A63'; for (let i = 0; i < 26; i++) c.fillRect((i / 25) * W - 1.5 * u, g, 3 * u, (i % 5 ? 8 : 16) * u);
  if (gloom) { c.fillStyle = `rgb(42 29 61 / ${0.62 * gloom})`; c.fillRect(0, 0, W, H); }
  return g;
}

// ───────────── 여섯 장면: (c, 너비, 높이, 단위, 장면 안의 시각) ─────────────
const HIT = 1.2, TAP = 3.1, SPLIT = 3.9, HUSH = 2.7, ALARM = 4.3;                                // 2장: 쿵 내려앉는 때, 지팡이로 톡, 0.35초 정적 뒤 금이 가고 깨지는 때. 4장: 하품, 자명종
const BLOWS = [['squat', 'leg', 'turtle', 0.3, 1.2], ['jack', 'cardio', 'roll', 2.6, 1], ['pushup', 'arm', 'rock', 4.5, 1.2]];      // 5장: 동작, 탑, 몬스터, 시작, 한 번에 걸리는 시간
/** 4장: 하품을 시작한 뒤 몬스터마다 잠드는 때. 구름에서 거북목이, 이불말이로 옮는다 */
const NAP = [1.05, 0.35, 0.7];
const PARADE = ['roll', 'yawn', 'turtle', 'screw', 'remote', 'goblin', 'sofa'];
const SCENES = [
  // 1. 해처럼 떠오르는 각도기 아래에서 다 같이 운동한다
  (c, W, H, u, t, v) => {
    const up = back(seg(t, 0.2, 1.3)), r = 190 * u, g = H * 0.8, jack = byId.jack, pose = poseAt(jack.demo, t, 'front'), arm = Math.round(pose.arm?.[0] ?? pose.armL[0]); kingdom(c, W, H, u, t);
    c.save(); c.beginPath(); c.rect(0, 0, W, g); c.clip(); at(c, W / 2, g + r * (1 - up) * 1.1, () => { drawPieces(c, 0, 0, r, 5); const a = -(arm * Math.PI) / 180; c.strokeStyle = '#C2452F'; c.lineWidth = 7 * u; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92); c.stroke(); c.fillStyle = INK; c.beginPath(); c.arc(0, 0, 11 * u, 0, TAU); c.fill(); }); c.restore();
    c.fillStyle = '#6FAE72'; c.fillRect(W / 2 - r * 1.1, g, r * 2.2, 5 * u);
    at(c, W / 2, g - r - 34 * v, () => word(c, `${arm}°`, 0, 0, 46 * v), { sx: back(seg(t, 1.3, 1.6)) });
    drawGate(c, W * 0.9, g + 26 * u, 140 * u, { t });
    const in1 = k => back(seg(t, k, k + 0.6));
    for (const [i, [suit, hat]] of FOLK.entries()) at(c, W * (i ? 0.76 : 0.1), g + 34 * u, () => person(c, jack, t + 0.2 * i, 0, 0, 122 * u, { suit: SUITS[suit], hat }), { sx: in1(1 + i * 0.25) });
    at(c, W * 0.25, g + 62 * u, () => person(c, jack, t, 0, 0, 168 * u), { sx: in1(0.7) });
  },
  // 2. 미루기왕이 쿵! 하품 한 번에 각도기가 깨진다
  (c, W, H, u, t, v) => {
    const g = kingdom(c, W, H, u, t + LENGTHS[0], smooth(seg(t, 0.3, 1.2))), narrow = W < 900 * u, move = smooth(seg(t, 0, 0.5)), r = mix(190, narrow ? 150 : 190, move) * u, big = (narrow ? 250 : 300) * u, fall = seg(t, HIT - 0.45, HIT), hop = t > HIT ? Math.abs(Math.sin((t - HIT) * 9)) * Math.exp(-(t - HIT) * 3.4) : 0, kx = W * 0.71;
    // 그림자가 먼저 커진다
    if (t < HIT) { c.fillStyle = `rgb(21 39 47 / ${0.4 * seg(t, 0.5, HIT)})`; c.beginPath(); c.ellipse(kx, g + 52 * u, big * 0.5 * seg(t, 0.4, HIT), 13 * u, 0, 0, TAU); c.fill(); }
    const px = mix(W * 0.5, W * 0.33, move), broke = t - SPLIT;
    // 1장에서 이어진다: 각도기는 왼쪽으로 비켜서고 성과 친구들은 화면 밖으로 물러난다
    if (move < 1) { drawGate(c, mix(W * 0.9, W + 90 * u, move), g + 26 * u, 140 * u, { t }); for (const [i, [suit, hat]] of FOLK.entries()) person(c, null, 0, i ? mix(W * 0.76, W + 90 * u, move) : mix(W * 0.1, -90 * u, move), g + 34 * u, 122 * u, { suit: SUITS[suit], hat, pose: CALM }); }
    if (broke < 0) at(c, px, g - hop * 42 * u, () => {
      drawPieces(c, 0, 0, r, 5); const k = seg(t, TAP + 0.35, SPLIT - 0.05);
      if (k > 0) { c.strokeStyle = INK; c.lineWidth = 6 * u; c.lineJoin = 'miter'; for (let i = 1; i < 5; i++) { const a = Math.PI + (i * Math.PI) / 5; c.beginPath(); for (let s = 0; s <= 6; s++) { const q = mix(1, 0.42, (s / 6) * k), z = s % 2 ? 0.045 : -0.045; c.lineTo(Math.cos(a + z) * r * q, Math.sin(a + z) * r * q); } c.stroke(); } }
    }, { r: broke > -0.45 ? Math.sin(t * 70) * 0.012 : 0 });
    else for (let i = 0; i < 5; i++) { const [mx, my] = middle(i, r), k = broke, vx = (i - 2) * 190 * u + mx * 0.8, vy = -(430 + (2 - Math.abs(i - 2)) * 130) * u; loose(c, i, r, px + mx + vx * k, g + my + vy * k + 60 * u * k * k, (i - 2 || 0.6) * k * 1.7, 1); }
    if (broke > 0 && broke < 0.45) at(c, px, g - r * 0.55, () => { c.strokeStyle = PAPER; c.lineWidth = 9 * u * (1 - broke / 0.45); c.lineCap = 'round'; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, q = r * (0.5 + broke * 2); c.beginPath(); c.moveTo(Math.cos(a) * q, Math.sin(a) * q); c.lineTo(Math.cos(a) * q * 1.25, Math.sin(a) * q * 1.25); c.stroke(); } });
    // 놀라서 통 튀었다가 굳은 사람
    const scared = t > HIT ? { hip: [0, -0.515], arm: [150, 95], leg: [11, 0] } : CALM;
    at(c, mix(W * 0.25, W * (narrow ? 0.07 : 0.1), move), g + 58 * u - hop * 60 * u, () => person(c, null, 0, 0, 0, mix(168, 140, move) * u, { pose: scared }), { r: t > HIT ? Math.sin(t * 34) * 0.018 * (1 - seg(t, 2.2, 2.8)) : 0 });
    // 왕: 떨어질 때 길쭉, 닿으면 납작
    const land = t - HIT, squash = land > 0 ? 1 - 0.34 * Math.exp(-land * 5) * Math.cos(land * 15) : 1.12, tap = seg(t, TAP - 0.25, TAP) - seg(t, TAP, TAP + 0.12);
    const lunge = smooth(tap);
    if (fall > 0) at(c, kx - lunge * 60 * u, g + 54 * u - (1 - fall * fall) * H * 1.1, () => drawMonster(c, 'later', { x: 0, y: 0, size: big, t, mood: 'idle' }), { sx: squash - 2, sy: squash, r: -0.3 * lunge });
    dust(c, kx, g + 54 * u, 170 * u, land / 0.8);
    if (land > 0 && land < 0.7) at(c, kx - 215 * u, g - (narrow ? 330 : 235) * u, () => word(c, '쿵!', 0, 0, 84 * v, { fill: GOLD }), { sx: back(seg(land, 0, 0.18)), r: -0.16, a: 1 - seg(land, 0.5, 0.7) });
    const talk = (text, a, b) => bubble(c, text, kx - 40 * u, g - big * 0.98, 30 * v, seg(t, a, a + 0.25) - seg(t, b - 0.12, b), W);
    talk('운동은 내일 하자~', 1.7, 3); talk('…내일 치울게~', 4.7, 5.9);
    if (t > TAP && t < TAP + 0.35) at(c, px + r * 0.8, g - r * 1.05, () => word(c, '톡', 0, 0, 64 * v, { w: 0.14 }), { a: 1 - seg(t, TAP + 0.2, TAP + 0.35) });
    if (broke > 0) at(c, px, g - 74 * u, () => word(c, '와장창!', 0, 0, 74 * v, { fill: '#FFB454' }), { sx: back(seg(broke, 0, 0.2)), r: 0.07, a: 1 - seg(broke, 0.7, 0.85) });
  },
  // 3. 다섯 지역이 한 칸씩 끼어들고 조각이 성 위에 앉는다
  (c, W, H, u, t, v) => {
    c.fillStyle = INK; c.fillRect(0, 0, W, H); const w = W / 5, lean = 26 * u, n = Math.min(w * 0.82, 128 * u), two = 29 * v * 4.4 > w, size = Math.min(29 * v, w * (two ? 0.3 : 0.2)), low = two ? H - size * 1.45 : H * 0.925;
    AREAS.forEach((a, i) => {
      const k = out(seg(t, i * 0.16, i * 0.16 + 0.5)), dy = (1 - k) * H * (i % 2 ? 1 : -1), x = i * w; if (!k) return;
      c.save(); c.translate(0, dy); c.beginPath(); c.moveTo(x + (i ? lean : -lean), 0); c.lineTo(x + w + (i < 4 ? lean : lean * 2), 0); c.lineTo(x + w - (i < 4 ? lean : -lean), H); c.lineTo(x - lean, H); c.closePath(); c.clip();
      c.save(); c.translate(x + w / 2 - W / 2, 0); drawScene(c, a.id, W, H, t); c.restore();
      const fall = seg(t, 0.75 + i * 0.22, 1.55 + i * 0.22), cx = x + w / 2, g = two ? low - size * 1.5 : H * 0.84, hit = seg(t, 1.03 + i * 0.22, 1.3 + i * 0.22); at(c, cx, g, () => drawGate(c, 0, 0, n, { t: t + i }), { sx: 1 + 0.04 * Math.sin(hit * Math.PI), sy: 1 - 0.06 * Math.sin(hit * Math.PI) });
      if (fall > 0) { const r = n * 0.75, y = mix(-r, g - n * 1.72, drop(fall)) + Math.sin(t * 2.4 + i) * 4 * u * fall; loose(c, i, r, cx, y, (1 - fall) * 5 + (2 - i) * (Math.PI / 5) * fall); }
      c.restore();
      c.strokeStyle = INK; c.lineWidth = 7 * u; if (i) { c.beginPath(); c.moveTo(x + lean, dy); c.lineTo(x - lean, H + dy); c.stroke(); }
      at(c, cx - lean * 0.75, low + dy, () => { const fill = AREA_COLORS[a.id].bg; if (two) a.name.split(' ').forEach((s, q) => word(c, s, 0, (q - 0.5) * size * 1.15, size, { fill })); else word(c, a.name, 0, 0, size, { fill }); }, { sx: back(seg(t, 0.35 + i * 0.16, 0.75 + i * 0.16)) });
    });
  },
  // 4. 뻣뻣군단 행진. 그림자로 들어와 하나씩 얼굴을 드러낸다
  (c, W, H, u, t, v) => {
    const m = t < HUSH ? t : t < ALARM ? HUSH : t - ALARM + HUSH, still = t > HUSH && t < ALARM, jolt = seg(t, ALARM, ALARM + 0.4), g = H * 0.88, s = 168 * u, gap = Math.max(205 * u, 92 * v), speed = 215 * u;
    drawScene(c, 'forest', W, H, t, m * 50 * u);
    PARADE.forEach((id, i) => {
      const x = W * (W < 900 * u ? 0.5 : 0.62) + (i - 1) * gap - (m - HUSH) * speed, seen = seg(x, W * 0.9, W * 0.76), beat = m * 2.2 + i * 0.5, hop = still ? 0 : Math.abs(Math.sin(beat * Math.PI)) * (id === 'yawn' ? 6 : 26) * u; if (x < -s || x > W + s) return;
      const nap = still && t > HUSH + (NAP[i] ?? 1.05), up = Math.sin(jolt * Math.PI) * 26 * u;
      at(c, x, g - hop - up, () => drawMonster(c, id, { x: 0, y: 0, size: s, t: (nap ? 0 : t) + i, mood: seen < 0.4 ? 'shadow' : nap ? 'sleep' : jolt > 0 && jolt < 1 ? 'hurt' : 'attack' }), { r: still ? 0 : Math.sin(beat * Math.PI) * 0.07, sx: 1 + 0.16 * Math.sin(seen * Math.PI) });
      at(c, x, g - s * 1.28 - hop * 0.4 - up, () => word(c, MONSTERS[id].name, 0, 0, 27 * v), { sx: back(seen) * (still && id === 'yawn' ? 0 : 1) });
      if (id === 'yawn') bubble(c, '하아암~', x, g - s * 1.05, 30 * v, seg(t, HUSH, HUSH + 0.2) - seg(t, 3.5, 3.6), W);
    });
    at(c, W * 0.5, H * 0.16, () => word(c, '뻣뻣군단 출동!', 0, 0, 56 * v, { fill: '#FFB454' }), { sx: back(seg(t, 0.3, 0.6)) * (1 - seg(t, 1.65, 1.8)), r: Math.sin(t * 5) * 0.015 });
    if (jolt > 0) at(c, W * 0.62, H * 0.18, () => word(c, '따르릉!', 0, 0, 64 * v, { fill: GOLD }), { sx: back(seg(t, ALARM, ALARM + 0.12)), r: Math.sin(t * 60) * 0.05, a: 1 - seg(t, ALARM + 0.65, ALARM + 0.85) });
  },
  // 5. 스쿼트, 팔벌려뛰기, 푸시업: 한 번 할 때마다 탑이 한 방
  (c, W, H, u, t, v) => {
    drawScene(c, 'cave', W, H, t); const g = H * 0.86, i = BLOWS.findLastIndex(b => t >= b[3] - 0.4), n = Math.max(0, i), [id, group, foe, t0, REP] = BLOWS[n], ex = byId[id], k = t - t0, narrow = W < 900 * u, hx = W * 0.22, tx = W * 0.56, fx = W * 0.84, s = 158 * u, blow = k - REP, arrive = blow - 0.32;
    c.fillStyle = 'rgb(16 29 36 / .5)'; c.beginPath(); c.ellipse(hx, g, 150 * u, 20 * u, 0, 0, TAU); c.fill();
    const f = ex.demo.frames, deep = id === 'squat' ? [0.45, 0.75] : [REP * 0.5, REP * 0.55], raw = k < deep[1] ? smooth(seg(k, 0, deep[0])) : 1 - smooth(seg(k, deep[1], REP)), len = f[0][0] + f[0][1], fig = person(c, ex, (f[0][0] ?? 0) + raw * f[0][1], hx, g, (ex.floor ? 205 : 225) * u, { hat: 'hat-leaf' });
    if (id === 'squat') drawProtractor(c, fig.o.X(fig.j.hipR), fig.o.X(fig.j.kneeR), fig.o.X(fig.j.ankleR), { radius: 40 * u, color: '#6FD0F2', track: PAPER, target: ex.target, lineWidth: 8 * u, reached: raw > 0.9 });
    if (blow > 0) at(c, hx - 100 * u, g - 262 * u - (narrow ? 62 * v : 0), () => word(c, `${n + 1}`, 0, 0, 118 * v, { fill: PAPER, w: 0.16 }), { sx: back(seg(blow, 0, 0.22)), a: 1 - seg(blow, 0.75, 0.95) });
    at(c, hx + 34 * u, g - 268 * u, () => word(c, ex.name, 0, 0, 33 * v, { fill: '#6FD0F2' }), { sx: back(seg(k, -0.3, 0)), a: 1 - seg(blow, 0.8, 0.95) });
    // 탑은 막을 때마다 하나씩 솟는다
    drawGate(c, W * 0.42, g, 150 * u, { t });
    BLOWS.slice(0, n + 1).forEach(([, gr], m) => { if (narrow && m < n) return; const rise = back(seg(t, BLOWS[m][3] - 0.35, BLOWS[m][3] + 0.1)); at(c, tx + (narrow ? 0 : m - n * 0.5) * 78 * u, g, () => drawTower(c, gr, 0, 0, 108 * u, { level: 3, kick: m === n ? clamp(1 - blow / 0.3) * (blow > 0) : 0, t }), { sx: 1, sy: rise }); });
    const from = [tx + (narrow ? 0 : n * 0.5) * 78 * u, g - 84 * u], away = seg(arrive, 0.12, 0.75);
    if (blow > 0 && arrive < 0) drawShot(c, group, from, [fx, g - s * 0.5], blow / 0.32, { sharp: true, d: 1.5 * u });
    if (away < 1) { const come = out(seg(k, -0.35, 0.5)); at(c, mix(W + s, fx, come) + away * W * 0.1, g - s * 0.5 - away * H * 0.62, () => drawMonster(c, foe, { x: 0, y: s * 0.5, size: s, t, mood: arrive > 0 ? 'hurt' : k > REP * 0.5 ? 'attack' : 'idle' }), { r: away * 9, sx: 1 - away * 0.86 }); }
    if (foe === 'roll' && arrive > 0.1) bubble(c, '오 분만 더어~', fx + away * W * 0.1 - 20 * u, g - s * 1.05 - away * H * 0.55, 27 * v * (1 - away * 0.7), seg(arrive, 0.1, 0.2) - seg(away, 0.85, 1), W);
    if (arrive > 0 && arrive < 0.42) drawHit(c, group, fx, g - s * 0.5, s * 1.2, arrive / 0.42);
    const tw = seg(arrive, 0.75, 1.05); if (tw > 0 && tw < 1) at(c, W * 0.94, g - s * 0.5 - H * 0.62, () => { c.fillStyle = PAPER; c.beginPath(); for (let q = 0; q < 8; q++) { const a = (q * TAU) / 8, e = (q % 2 ? 5 : 30) * u; c.lineTo(Math.cos(a) * e, Math.sin(a) * e); } c.fill(); }, { sx: Math.sin(tw * Math.PI), r: tw * 1.5 });
  },
  // 6. 조각이 모여 각도기가 되고 제목이 떨어진다. 마지막에는 이 모습으로 머문다
  (c, W, H, u, t, v) => {
    const g = kingdom(c, W, H, u, t + 20), r = 215 * u, x = W / 2, whole = seg(t, 1.05, 1.15);
    if (whole >= 1) at(c, x, g, () => { for (let i = 0; i < 5; i++) piece(c, i, r); }, { sx: 1 + 0.06 * Math.sin(seg(t, 1.1, 1.4) * Math.PI) });
    else for (let i = 0; i < 5; i++) { const k = out(seg(t, i * 0.1, 0.6 + i * 0.11)), [mx, my] = middle(i, r); loose(c, i, r, x + mx * mix(4.2, 1, k), g + my * mix(3.4, 1, k), (1 - k) * (i - 2.5) * 2); }
    c.fillStyle = '#6FAE72'; c.fillRect(x - r * 1.1, g, r * 2.2, 6 * u);
    ['cardio', 'leg', null, 'arm', 'flex'].forEach((gr, i) => { if (gr) at(c, x + (i - 2) * Math.min(150 * u, W * 0.19), g + 14 * u, () => drawTower(c, gr, 0, 0, 118 * u, { level: 3, t }), { sx: 1, sy: back(seg(t, 1.15 + i * 0.1, 1.55 + i * 0.1)) }); });
    // 따라 하려다 들킨 미루기왕: 오른쪽 아래에서 빼꼼, 재빨리 숨는다
    const peek = smooth(seg(t, 3.05, 3.35)) * (1 - seg(t, 4, 4.25)); if (peek > 0) at(c, W + 150 * u - peek * 195 * u, H + 18 * u, () => drawMonster(c, 'later', { x: 0, y: 0, size: 205 * u, t, mood: 'idle' }), { r: -0.16 * peek });
    bubble(c, '…나는 내일부터!', W - 90 * u, H - 215 * u, 25 * v, seg(t, 3.35, 3.5) - seg(t, 3.95, 4.05), W);
    const jump = Math.abs(Math.sin(Math.max(0, t - 2) * 3.6)) * Math.exp(-Math.max(0, t - 2) * 0.7) * 34 * u; at(c, x, g + 74 * u - jump, () => person(c, null, 0, 0, 0, 215 * u, { pose: { hip: [0, -0.515], armL: [-42, 70], armR: [158 + Math.sin(t * 7) * 11, 172], leg: [10, 3] } }), { sx: back(seg(t, 1.3, 1.7)) });
    const text = [...'각도기 수비대'], size = Math.min(96 * v, W / 6.9); let k = -(text.length - 1.5) / 2;
    text.forEach((ch, i) => { const f = seg(t, 1.6 + i * 0.09, 2.2 + i * 0.09); if (f > 0 && ch !== ' ') at(c, x + k * size * 0.94, mix(-size, H * 0.15, drop(f)) + Math.sin(t * 2 + i * 0.7) * 3 * u * seg(t, 3, 4), () => word(c, ch, 0, 0, size, { fill: i < 3 ? GOLD : PAPER, w: 0.2 }), { r: Math.sin(f * Math.PI) * 0.12 * (i % 2 ? 1 : -1) }); k += ch === ' ' ? 0.5 : 1; });
  },
];

/** t초의 그림. 장면이 바뀔 때는 각도기 바늘이 0도에서 180도로 쓸고 지나가며 다음 장면을 연다 */
export function drawIntro(c, W, H, t, d = 1) {
  const u = Math.min(H / 540, W / 800), n = Math.max(0, START.findLastIndex((s, i) => i < SCENES.length && t >= s - 1e-6)), k = t - START[n]; V = Math.max(u, 0.72 * d);
  const scene = (i, time) => { c.save(); c.beginPath(); c.rect(0, 0, W, H); c.clip(); c.setLineDash([]); SCENES[i](c, W, H, u, time, V); c.restore(); };
  if (n < 2 || k >= WIPE) return scene(n, k);                 // 2장은 1장에서 그대로 이어진다
  scene(n - 1, LENGTHS[n - 1] + k);
  const a = Math.PI + Math.PI * smooth(k / WIPE), R = Math.hypot(W, H);
  c.save(); c.beginPath(); c.moveTo(W / 2, H); c.arc(W / 2, H, R, Math.PI, a); c.closePath(); c.clip(); SCENES[n](c, W, H, u, k, V); c.restore();
  at(c, W / 2, H, () => { c.fillStyle = GOLD; c.strokeStyle = INK; c.lineWidth = 5 * u; c.beginPath(); c.rect(0, -13 * u, R, 26 * u); c.fill(); c.stroke(); c.lineWidth = 3 * u; c.beginPath(); for (let i = 1; i < R / (24 * u); i++) { c.moveTo(i * 24 * u, -13 * u); c.lineTo(i * 24 * u, (i % 5 ? -5 : 2) * u); } c.stroke(); }, { r: a });
}

// ───────────── 소리 ─────────────
// [시각, 종류]. 장면의 시각을 바꾸면 소리도 따라간다
const S = (n, list) => list.map(([t, k]) => [START[n] + t, k]);
const SOUNDS = [
  ...S(0, [[0.3, 'rise'], [0.8, 'pop'], [1.1, 'pop'], [1.35, 'pop']]),
  ...S(1, [[HIT - 0.45, 'fall'], [HIT, 'thud'], [1.7, 'pop'], [TAP, 'tap'], [TAP + 0.35, 'crack'], [SPLIT, 'break'], [4.7, 'pop']]),
  ...S(2, [0, 1, 2, 3, 4].flatMap(i => [[i * 0.16, 'whoosh'], [1.05 + i * 0.22, `note${i}`]])),
  ...S(3, [[0.3, 'horn'], ...[0.6, 1.05, 1.5, 1.95, 2.4].map(t => [t, 'march']), [HUSH, 'yawn'], [ALARM, 'ring'], [ALARM + 0.5, 'march']]),
  ...S(4, BLOWS.flatMap(([, , , t0, rep]) => [[Math.max(0, t0 - 0.35), 'pop'], [t0 + rep, 'shoot'], [t0 + rep + 0.32, 'hit'], [t0 + rep + 1.05, 'twinkle']])),
  ...S(5, [[1.05, 'note4'], [1.3, 'pop'], [1.7, 'fanfare'], [3.35, 'pop']]), ...START.slice(2, -1).map(t => [t, 'whoosh']),
].sort((a, b) => a[0] - b[0]);
function sound(kind) {
  const ctx = audioContext(); if (!ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  const env = (vol, len, t = now) => { const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len); g.connect(ctx.destination); return g; };
  const tone = (f, len, { to = f, type = 'triangle', vol = 0.12, wait = 0 } = {}) => { const o = ctx.createOscillator(), t = now + wait; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len); o.connect(env(vol, len, t)); o.start(t); o.stop(t + len + 0.02); };
  const noise = (len, from, to, vol) => { const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(); s.buffer = b; f.type = 'bandpass'; f.frequency.setValueAtTime(from, now); f.frequency.exponentialRampToValueAtTime(to, now + len); s.connect(f).connect(env(vol, len)); s.start(); };
  if (kind.startsWith('note')) return tone([523, 587, 659, 784, 1047][+kind[4]], 0.4);
  ({ rise: () => tone(196, 1, { to: 784 }), pop: () => tone(420, 0.12, { to: 880 }), fall: () => tone(1200, 0.5, { to: 160, type: 'sine' }), thud: () => { tone(120, 0.5, { to: 36, type: 'sine', vol: 0.5 }); noise(0.3, 300, 80, 0.3); }, crack: () => [0, 0.14, 0.26, 0.36, 0.44].forEach((w, i) => tone(1500 + i * 180, 0.04, { type: 'square', vol: 0.05, wait: w })), break: () => { noise(0.6, 5200, 900, 0.28); [1760, 2217, 2637, 1480].forEach((f, i) => tone(f, 0.3, { wait: i * 0.05, vol: 0.05 })); }, tap: () => tone(1320, 0.07, { type: 'sine', vol: 0.12 }), yawn: () => tone(330, 0.8, { to: 150, type: 'sine', vol: 0.12 }), ring: () => [0, 0.09, 0.18, 0.27, 0.36, 0.45].forEach((w, i) => tone(i % 2 ? 1568 : 1319, 0.08, { type: 'square', vol: 0.04, wait: w })), whoosh: () => noise(0.35, 400, 2200, 0.09), horn: () => { tone(147, 0.4, { type: 'sawtooth', vol: 0.06 }); tone(196, 0.6, { type: 'sawtooth', vol: 0.06, wait: 0.35 }); }, march: () => { tone(95, 0.16, { to: 50, type: 'sine', vol: 0.32 }); }, shoot: () => tone(500, 0.28, { to: 1500, type: 'square', vol: 0.05 }), hit: () => { noise(0.2, 1800, 300, 0.25); tone(220, 0.25, { to: 90, vol: 0.2 }); }, twinkle: () => { tone(2093, 0.12, { vol: 0.06 }); tone(2794, 0.25, { vol: 0.06, wait: 0.08 }); }, fanfare: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i === 5 ? 0.7 : 0.16, { wait: i * 0.13 })) })[kind]?.();
}

// ───────────── 재생 ─────────────
/** 그림에 쓰는 글자. 글꼴이 글자 묶음으로 나뉘어 있어 쓸 것을 미리 다 불러온다 */
const GLYPHS = [...new Set(AREAS.map(a => a.name).join('') + Object.values(MONSTERS).map(m => m.name).join('') + BLOWS.map(b => byId[b[0]].name).join('') + '운동은 내일 하자~…치울게톡쿵!와장창뻣군단출동하아암따르릉오 분만 더어나는부터각도기 수비대0123456789°')].join('');

export const introHtml = () => `<section class="intro" aria-label="각도기 수비대 이야기"><canvas data-intro role="img" aria-label="각도기 수비대 이야기를 보여 주는 움직이는 그림"></canvas>
    <button type="button" class="w-btn intro-skip" data-introskip>건너뛰기</button>
    <div class="intro-bar"><div class="intro-go" tabindex="-1" hidden><p>몸으로 배워 볼까요? 1분 30초면 돼요.</p><div class="w-row"><button type="button" class="w-big" data-tutorial="camera">카메라로 배우기</button><button type="button" class="w-big ghost" data-tutorial="virtual">카메라 없이 배우기</button></div></div>
      <button type="button" class="w-btn" data-introplay></button><p class="intro-line" aria-live="polite"></p><button type="button" class="w-btn" data-introsound></button><button type="button" class="w-btn" data-storyok>지도로 가기</button></div></section>`;

/** introHtml()이 놓인 root에서 튼다. 움직임을 줄인 기기에서는 정지 그림을 한 장씩 넘긴다. atEnd: 끝 화면부터 */
export class Intro {
  constructor(root, { atEnd = false } = {}) {
    this.forced = false;                                            // 음성을 꺼 둔 사람이 소리 단추를 눌렀는지(설정은 바꾸지 않는다)
    const $ = s => root.querySelector(s); this.box = $('.intro'); this.canvas = $('[data-intro]'); this.line = $('.intro-line'); this.play = $('[data-introplay]'); this.mute = $('[data-introsound]'); this.go = $('.intro-go'); this.leave = $('[data-storyok]'); this.jump = $('[data-introskip]');
    this.still = calm.matches; this.page = atEnd ? STILLS.length : 0; this.time = atEnd ? INTRO_LENGTH : this.still ? STILLS[0].at : 0; this.playing = !this.still;
    this.sound = store.settings.voice && !this.still && !!navigator.userActivation?.hasBeenActive;        // 누른 적이 없으면 브라우저가 소리를 막는다
    this.play.onclick = () => this.press(); this.mute.onclick = () => this.toggleSound(); this.jump.onclick = () => this.skip();
    this.onKey = e => { if (e.target.closest?.('button, a, input, select') && e.key !== 'Escape' || e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'Space') { e.preventDefault(); if (!e.repeat && !this.done) this.press(); } else if (e.key === 'Escape') this.skip(); else if (e.key.toLowerCase() === 'm') this.toggleSound(); };
    this.onSize = () => this.#paint(); this.onHide = () => { if (document.hidden ? this.playing && !this.done : this.slept) { this.slept = document.hidden; this.#run(!document.hidden); } };
    document.addEventListener('keydown', this.onKey); document.addEventListener('visibilitychange', this.onHide); addEventListener('resize', this.onSize);
    document.fonts?.load(`40px ${FONT}`, GLYPHS).then(() => this.#paint(), () => {});
    this.#show(); this.#run(this.playing);
  }
  get done() { return this.still ? this.page >= STILLS.length : this.time >= INTRO_LENGTH; }
  /** 왼쪽 단추: 멈춤·계속, 끝났으면 다시 보기, 정지 그림이면 다음 장 */
  press() {
    if (this.done) { this.page = 0; this.time = this.still ? STILLS[0].at : 0; this.#show(); this.#run(!this.still); }
    else if (this.still) { this.page++; this.time = STILLS[this.page]?.at ?? INTRO_LENGTH; this.#show(); this.#paint(); } else this.#run(!this.playing);
  }
  skip() { if (this.done) return; hush(); this.page = STILLS.length; this.time = INTRO_LENGTH; this.#show(); this.#run(!this.still); this.go.focus({ preventScroll: true }); }
  /** 켜면 지금 장면의 처음으로 돌아가 읽는 소리와 그림을 맞춘다 */
  toggleSound() {
    if (this.still || this.done) return;
    this.sound = !this.sound; if (!this.sound) hush(); else { audioContext(); this.forced = true; this.time = START[START.findLastIndex(s => this.time >= s)]; this.now = null; }
    if (this.sound) this.#run(true); else this.#show();
  }
  stop() { cancelAnimationFrame(this.raf); this.gone = true; document.removeEventListener('keydown', this.onKey); document.removeEventListener('visibilitychange', this.onHide); removeEventListener('resize', this.onSize); hush(); }
  #run(on) { this.playing = on; this.last = null; if (!on) hush(); else if (this.sound && !this.done && this.now !== null) this.#read(); this.#show(); cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(n => this.#loop(n)); }
  #loop(now) {
    if (this.gone) return;
    const dt = this.last === null ? 0 : Math.min(0.1, (now - this.last) / 1000), was = this.time; this.last = now;
    if (this.playing) {
      this.time += dt; if (this.sound) for (const [t, k] of SOUNDS) if (t >= was && t < this.time) sound(k);
      if (this.done !== was >= INTRO_LENGTH || LINES[this.now + 1]?.at <= this.time) this.#show();
    }
    this.#paint(); if (this.playing) this.raf = requestAnimationFrame(n => this.#loop(n));
  }
  #read() { say(LINES[this.now].text, 'main', this.forced); }
  #paint() { if (this.gone) return; const [c, w, h, d] = fit(this.canvas); if (w && h) drawIntro(c, w, h, this.time, d); }
  #show() {
    const { done, still } = this, n = Math.max(0, LINES.findLastIndex(l => this.time >= l.at - 1e-6));
    if (n !== this.now) { const first = this.now === undefined; this.now = n; this.line.textContent = LINES[n].text; if (this.sound && this.playing && !done && !first) this.#read(); }
    if (still) this.line.textContent = STILLS[this.page]?.text ?? '';
    this.box.dataset.done = done; this.box.dataset.still = still; this.go.hidden = this.leave.hidden = !done; this.line.hidden = this.jump.hidden = done; this.mute.hidden = done || still;
    this.play.textContent = done ? '다시 보기' : still ? `다음 ${this.page + 1}/${STILLS.length}` : this.playing ? '멈춤' : '계속'; this.mute.textContent = this.sound ? '소리 끄기' : '소리 켜기'; this.mute.setAttribute('aria-pressed', this.sound);
  }
}
