// 거울 화면에 관절과 각도기 그리기. 운동 화면과 디펜스 게임이 함께 쓴다.
import { drawProtractor } from './figure.js';
import { arcs } from './exercises.js';

export const C = { bg: '#101D24', near: '#F4F7F5', far: '#6F8B97', work: '#6FD0F2', floor: '#6F8B97', good: '#6FD0F2', fix: '#FFB454', line: '#6F8B97', halo: '#101D24' };
const BONES = [['shoulderL', 'shoulderR'], ['hipL', 'hipR'], ['shoulderL', 'hipL'], ['shoulderR', 'hipR'], ['shoulderL', 'elbowL'], ['elbowL', 'wristL'], ['shoulderR', 'elbowR'], ['elbowR', 'wristR'], ['hipL', 'kneeL'], ['kneeL', 'ankleL'], ['ankleL', 'toeL'], ['hipR', 'kneeR'], ['kneeR', 'ankleR'], ['ankleR', 'toeR']];

/** 캔버스를 화면 크기와 배율에 맞춘다 → [ctx, 너비, 높이, 배율] */
export function fit(canvas) {
  const r = canvas.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), w = Math.round(r.width * d), h = Math.round(r.height * d);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  return [canvas.getContext('2d'), w, h, d];
}

/**
 * 한 사람의 뼈대. x·y·w·h: 카메라 장면이 놓인 자리, A: 가로세로 비율, bad: 고칠 관절
 * arc: { ex, judge, r }가 있으면 재고 있는 관절에 각도기를 그린다. good: 바른 자세의 색
 */
export function drawBody(c, m, { x: x0, y: y0, w, h, A, d, bad = null, arc = null, good = C.good }) {
  bad ??= new Set();
  const at = n => ({ x: x0 + w - (m.P[n].x / A) * w, y: y0 + m.P[n].y * h, v: m.P[n].v });
  const P = Object.fromEntries(Object.keys(m.P).map(n => [n, at(n)])), unit = m.torso * h, thick = Math.max(4 * d, unit * 0.045);
  c.lineCap = 'round';
  for (const pass of [0, 1]) for (const [a, b] of BONES) {
    const weak = Math.min(P[a].v, P[b].v) < 0.45, fix = bad.has(a) || bad.has(b);
    if (weak && !pass) continue;
    c.setLineDash(pass && fix ? [14 * d, 10 * d] : []);
    c.lineWidth = pass ? thick * (weak ? 0.5 : 1) : thick + 5 * d;
    c.strokeStyle = pass ? (weak ? C.line : fix ? C.fix : good) : C.bg;
    c.beginPath(); c.moveTo(P[a].x, P[a].y); c.lineTo(P[b].x, P[b].y); c.stroke();
  }
  c.setLineDash([]);
  for (const n of new Set(BONES.flat())) {
    c.beginPath(); c.arc(P[n].x, P[n].y, thick * 0.75, 0, 7); c.lineWidth = 2 * d;
    if (P[n].v < 0.45) { c.strokeStyle = C.line; c.stroke(); } else { c.fillStyle = bad.has(n) ? C.fix : C.near; c.fill(); c.strokeStyle = C.bg; c.stroke(); }
  }
  if (arc?.ex.arc) drawArcs(c, P, m, arc, bad, good, unit, d);
  return P;
}

function drawArcs(c, P, m, { ex, judge, r }, bad, good, unit, d) {
  const a = ex.arc, tr = judge?.trackers?.slice().sort((x, y) => (y.p ?? 0) - (x.p ?? 0))[0];
  const sides = a.both ? ['L', 'R'] : a.front ? [ex.sideOf(m)] : [a.bySide ? (tr?.side || r?.side || m.S) : m.S];
  for (const s of sides) {
    const [p, q, t] = arcs[a.at](s).map(n => P[n]), numeric = ex.unit === 'reps' && ex.rest > 2 ? judge?.target : undefined, fix = bad.size > 0;
    drawProtractor(c, [p.x, p.y], [q.x, q.y], [t.x, t.y], { radius: unit * 0.36, color: fix ? C.fix : good, track: C.near, target: a.target ?? numeric, lineWidth: Math.max(6 * d, unit * 0.06), reached: (r?.progress ?? 0) >= 0.96, dashed: fix });
  }
}
