// 안내 페이지: 동작 표, 인식 원리 실험, 개발 과정 그림
import { EXERCISES, CATS, byId } from './app/js/exercises.js';
import { solve, blend, drawFigure, drawProtractor } from './app/js/figure.js';
import { angle } from './app/js/engine.js';
import { MONSTERS, GROUPS, SKILLS } from './app/js/game/data.js';
import { drawMonster } from './app/js/game/art.js';
import { drawTower } from './app/js/game/castle.js';

const $ = id => document.getElementById(id);
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const colors = () => ({ near: css('--ink'), far: css('--muted'), work: css('--accent'), floor: css('--line'), halo: css('--surface') });
function fit(cv) {
  const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), w = Math.round(r.width * d), h = Math.round(r.height * d);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const c = cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.setLineDash([]); c.clearRect(0, 0, w, h); return [c, w, h, d];
}

// ── 동작 표 ──
const goal = e => {
  if (e.unit === 'hold') return `${e.amount}초${e.sides === 'each' ? '씩 좌우' : ''} 버티기`;
  if (e.rest > 90) return `${{ knee: '무릎', elbow: '팔꿈치', hip: '엉덩이' }[e.arc?.at] ?? '관절'} 각도 ${e.target}도 이하`;
  return { jack: '팔은 머리 위, 발은 어깨 1.6배 이상', stepjack: '팔은 머리 위, 발은 어깨 1.3배 이상', highknee: '무릎이 골반 가까이', crosscrunch: '무릎과 반대쪽 팔꿈치가 가까이', widesquat: '허벅지가 바닥과 가까이', bridge: '어깨부터 무릎까지 곧게', crunch: `누운 자세에서 상체 ${e.target - e.rest}도 들기`, sideleg: `다리를 ${e.target}도 이상`, press: '두 손을 머리 위로 끝까지' }[e.id] ?? '';
};
$('moveTables').innerHTML = Object.entries(CATS).map(([k, c]) => `<h3>${c.name}</h3><div class="tbl ex"><table><thead><tr><th>자세</th><th>동작</th><th>카메라 방향</th><th>한 번의 기준</th><th>주의</th></tr></thead><tbody>${EXERCISES.filter(e => e.cat === k).map(e => `<tr><td><canvas data-fig="${e.id}" aria-hidden="true"></canvas></td><td><b>${e.name}</b><br>${e.part}</td><td>${e.view === 'side' ? '옆모습' : '정면'}${e.quiet ? '' : '<br>뛰는 동작'}</td><td>${goal(e)}</td><td>${e.care}</td></tr>`).join('')}</tbody></table></div>`).join('');

// ── 디펜스: 탑과 몬스터 ──
$('towerRows').innerHTML = Object.entries(GROUPS).map(([k, t]) => `<tr><td><canvas data-tower="${k}" aria-hidden="true"></canvas></td><td><b>${t.tower}</b><br>${t.name} 기술</td><td>${t.how}</td><td>${[...new Set(Object.entries(SKILLS).filter(([, s]) => s.group === k).map(([id]) => byId[id].name))].join(', ')}</td></tr>`).join('');
$('foeGrid').innerHTML = Object.entries(MONSTERS).map(([id, m]) => `<div><canvas data-foe="${id}" aria-hidden="true"></canvas><b>${m.name}</b><small>${m.about}</small></div>`).join('');

function pictures() {
  for (const cv of document.querySelectorAll('canvas[data-foe]')) { const id = cv.dataset.foe, [c, w, h] = fit(cv); drawMonster(c, id, { x: w / 2, y: h * 0.94, size: Math.min(h * 0.78, w / (id === 'whale' ? 2 : 1.7)), t: 0, mood: 'idle' }); }
  for (const cv of document.querySelectorAll('canvas[data-tower]')) { const [c, w, h] = fit(cv); drawTower(c, cv.dataset.tower, w / 2, h * 0.97, h * 0.8); }
  for (const cv of document.querySelectorAll('canvas[data-fig]')) {
    const e = byId[cv.dataset.fig], [c, w, h] = fit(cv);
    drawFigure(c, solve(e.demo.frames[1][2], e.view), { x: 0, y: 0, w, h }, colors(), { work: e.work, bounds: e.demo.bounds, prop: { wall: e.demo.wall, chair: e.demo.chair, bottle: e.bottle } });
  }
  const b = byId.bridge, [lo, hi] = [b.demo.frames[0][2], b.demo.frames[1][2]];
  for (const cv of document.querySelectorAll('#cmpBridge canvas')) {
    const k = +cv.dataset.k, [c, w, h] = fit(cv), pose = k <= 2 ? lo : k >= 27 ? hi : b.demo.partial;
    const o = drawFigure(c, solve(pose, 'side'), { x: 0, y: 0, w, h }, colors(), { work: b.work, bounds: b.demo.bounds });
    const j = solve(pose, 'side'), p = o.X(j.shoulderR), q = o.X(j.kneeR);
    c.strokeStyle = css('--warn'); c.lineWidth = 3; c.setLineDash([8, 6]); c.beginPath(); c.moveTo(...p); c.lineTo(...q); c.stroke();
  }
}

// ── 실험: 기준선 하나와 둘 ──
const UP = byId.squat.demo.frames[0][2], DOWN = { ...byId.squat.demo.frames[1][2], hip: [-0.13, -0.3], t: 40 };
const kneeOf = k => { const j = solve(blend(UP, DOWN, k, 'side'), 'side'), o = p => ({ x: p[0], y: p[1] }); return angle(o(j.hipR), o(j.kneeR), o(j.ankleR)); };
const table = Array.from({ length: 101 }, (_, i) => [i / 100, kneeOf(i / 100)]);
const poseFor = deg => { let best = table[0]; for (const t of table) if (Math.abs(t[1] - deg) < Math.abs(best[1] - deg)) best = t; return blend(UP, DOWN, best[0], 'side'); };
const ui = { knee: $('knee'), low: $('low'), high: $('high'), shake: $('shake') };
let hist = [], one = 0, two = 0, below = false, deep = false, auto = false, phase = 0, last = 0, visible = false;
const zero = () => { one = two = 0; hist = []; below = deep = false; };
function sync() {
  if (+ui.high.value < +ui.low.value + 10) ui.high.value = +ui.low.value + 10;
  for (const k of ['knee', 'low', 'high']) $(k + 'Out').textContent = `${ui[k].value}도`;
  $('shakeOut').textContent = `±${ui.shake.value}도`;
}
function step(now) {
  requestAnimationFrame(step);
  if (!visible || now - last < 50) return; last = now;
  if (auto) { phase += 0.1; ui.knee.value = 126 + 46 * Math.cos(phase); }
  sync();
  const low = +ui.low.value, high = +ui.high.value, deg = +ui.knee.value + (Math.random() - 0.5) * 2 * ui.shake.value;
  if (deg < low && !below) { one++; below = true; } else if (deg >= low) below = false;
  if (deg < low) deep = true; else if (deg > high && deep) { two++; deep = false; }
  hist.push(deg); if (hist.length > 160) hist.shift();
  $('cntOne').textContent = one; $('cntTwo').textContent = two;
  drawLab(low, high);
}
function drawLab(low, high) {
  let [c, w, h, d] = fit($('labFig'));
  const j = solve(poseFor(+ui.knee.value), 'side'), o = drawFigure(c, j, { x: 0, y: 8 * d, w, h: h - 16 * d }, colors(), { work: ['thigh'], mirror: false });
  drawProtractor(c, o.X(j.hipR), o.X(j.kneeR), o.X(j.ankleR), { radius: 0.12 * o.s, color: css('--accent'), track: css('--ink'), target: low, lineWidth: 7 * d, reached: +ui.knee.value <= low });
  [c, w, h, d] = fit($('labGraph'));
  const L = 40 * d, Y = v => 10 * d + ((190 - v) / 130) * (h - 20 * d), X = i => L + (i / 159) * (w - L - 8 * d);
  c.font = `${13 * d}px ${css('--font-body')}`; c.textAlign = 'right'; c.fillStyle = css('--muted');
  for (const v of [60, 90, 120, 150, 180]) { c.fillText(v, L - 6 * d, Y(v) + 4 * d); c.strokeStyle = css('--line'); c.lineWidth = 1; c.beginPath(); c.moveTo(L, Y(v)); c.lineTo(w, Y(v)); c.stroke(); }
  c.textAlign = 'left';
  for (const [v, name, dash] of [[low, '목표', []], [high, '돌아옴', [8 * d, 6 * d]]]) { c.strokeStyle = css('--warn'); c.lineWidth = 2 * d; c.setLineDash(dash); c.beginPath(); c.moveTo(L, Y(v)); c.lineTo(w, Y(v)); c.stroke(); c.setLineDash([]); c.fillStyle = css('--warn'); c.fillText(name, L + 6 * d, Y(v) - 6 * d); }
  c.strokeStyle = css('--accent'); c.lineWidth = 2.5 * d; c.lineJoin = 'round'; c.beginPath(); hist.forEach((v, i) => (i ? c.lineTo(X(i), Y(v)) : c.moveTo(X(i), Y(v)))); c.stroke();
}
$('auto').onclick = () => { auto = !auto; $('auto').setAttribute('aria-pressed', auto); };
$('zero').onclick = zero;
for (const k of ['low', 'high', 'shake']) ui[k].oninput = () => { zero(); sync(); };
ui.knee.oninput = () => { if (auto) $('auto').click(); sync(); };
new IntersectionObserver(e => { visible = e.at(-1).isIntersecting; }).observe($('lab'));
sync(); pictures(); requestAnimationFrame(step);
addEventListener('resize', pictures); addEventListener('themechange', pictures);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', pictures);
