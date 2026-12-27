// 시범 인형: 관절 각도(또는 손발 위치)로 자세를 적으면 관절 좌표를 계산하고 그린다.
// 같은 좌표를 MediaPipe 관절점 33개 형식으로 바꿔 '카메라 없이 체험'과 자동 시험에도 쓴다.
//
// 좌표: 키 = 1, 바닥 y = 0, 위쪽이 음수. 카메라가 찍은 그대로(거울로 뒤집기 전) 방향이다.
// 각도: 0 = 아래, 90 = 바깥(정면) 또는 앞(옆면), 180 = 위.

export const LEN = { torso: 0.29, neck: 0.115, upperArm: 0.17, foreArm: 0.15, thigh: 0.24, shank: 0.24, foot: 0.09, head: 0.065 };
const SHOULDER = 0.1, HIP = 0.06;
const RAD = Math.PI / 180;

const point = (p, angle, len, dir) => [p[0] + Math.sin(angle * RAD) * len * dir, p[1] + Math.cos(angle * RAD) * len];

/** 두 마디(팔·다리)를 목표점에 닿게 놓는다. bend: 중간 관절이 튀어나오는 쪽 */
function reach(p, target, l1, l2, bend) {
  let dx = target[0] - p[0], dy = target[1] - p[1];
  const raw = Math.hypot(dx, dy) || 1e-6;
  const d = Math.min(raw, l1 + l2 - 1e-4);
  dx /= raw; dy /= raw;
  const along = (l1 * l1 + d * d - l2 * l2) / (2 * d);
  const off = Math.sqrt(Math.max(0, l1 * l1 - along * along)) * bend;
  return [
    [p[0] + dx * along + dy * off, p[1] + dy * along - dx * off],
    [p[0] + dx * d, p[1] + dy * d],
  ];
}

function limb(spec, root, l1, l2, dir) {
  if (spec.to) return reach(root, spec.to, l1, l2, (spec.bend ?? 1) * dir);
  const [a1, a2, s1 = 1, s2 = 1] = spec;
  const mid = point(root, a1, l1 * s1, dir);
  return [mid, point(mid, a2, l2 * s2, dir)];
}

/** 두 팔·두 다리를 한 번에 적은 값에서 한쪽 것. 정면에서 위치로 적었으면 오른쪽은 좌우를 뒤집는다 */
const both = (spec, side, front) => (front && side === 'R' && spec?.to ? { to: [-spec.to[0], spec.to[1]], bend: spec.bend } : spec);

/** 자세 → 관절 좌표 */
export function solve(pose, view) {
  const front = view === 'front';
  const hip = pose.hip ?? [0, -0.515];
  const lean = pose.t ?? 0;
  const chest = point(hip, 180 - lean, LEN.torso * (pose.ts ?? 1), 1);
  const headLean = pose.n ?? lean * 0.7;
  const head = point(chest, 180 - headLean, LEN.neck, 1);
  const across = (c, w, tilt) => {
    if (!front) return { L: [c[0] + 0.003, c[1] - 0.002], R: [c[0] - 0.001, c[1]] };
    const x = Math.cos(tilt * RAD) * w, y = Math.sin(tilt * RAD) * w;
    return { L: [c[0] + x, c[1] + y], R: [c[0] - x, c[1] - y] };
  };
  const sh = across(chest, SHOULDER, lean), hp = across(hip, HIP, lean * 0.3);
  const out = { head, chest, hip, headLean, view };
  for (const side of ['L', 'R']) {
    const dir = front && side === 'R' ? -1 : 1;
    const arm = pose['arm' + side] ?? both(pose.arm, side, front) ?? [6, 4];
    const leg = pose['leg' + side] ?? both(pose.leg, side, front) ?? [2, 2];
    const [elbow, wrist] = limb(arm, sh[side], LEN.upperArm, LEN.foreArm, dir);
    const [knee, ankle] = limb(leg, hp[side], LEN.thigh, LEN.shank, dir);
    const footAngle = pose['foot' + side] ?? pose.foot ?? (front ? 25 : 78);
    out['shoulder' + side] = sh[side]; out['hip' + side] = hp[side];
    out['elbow' + side] = elbow; out['wrist' + side] = wrist;
    out['knee' + side] = knee; out['ankle' + side] = ankle;
    out['toe' + side] = point(ankle, footAngle, LEN.foot * (front ? 0.55 : 1), dir);
    out['heel' + side] = front ? [ankle[0], ankle[1] + 0.02] : point(ankle, footAngle - 100, 0.035, dir);
  }
  return out;
}

const mix = (a, b, k) => {
  if (a === undefined && b === undefined) return undefined;
  if (typeof a === 'number' || typeof b === 'number') return (a ?? 0) + ((b ?? 0) - (a ?? 0)) * k;
  if (Array.isArray(a)) {
    const n = Math.max(a.length, b.length);
    return Array.from({ length: n }, (_, i) => (a[i] ?? 1) + ((b[i] ?? 1) - (a[i] ?? 1)) * k);
  }
  return { to: mix(a.to, b.to, k), bend: a.bend };
};

function toAngles(pose, key, view, like) {
  const j = solve(pose, view), S = key.slice(-1), dir = view === 'front' && S === 'R' ? -1 : 1;
  const [a, b, c] = key.startsWith('arm') ? ['shoulder', 'elbow', 'wrist'] : ['hip', 'knee', 'ankle'];
  const ang = (p, q, near) => { const v = Math.atan2((q[0] - p[0]) * dir, q[1] - p[1]) / RAD; return v + Math.round((near - v) / 360) * 360; };
  return [ang(j[a + S], j[b + S], like[0]), ang(j[b + S], j[c + S], like[1])];
}

/** 두 자세 사이. 좌우를 따로 적은 자세와 함께(arm, leg) 적은 자세도 섞을 수 있다. */
export function blend(a, b, k, view) {
  const front = view === 'front', flat = front ? 25 : 78;
  const full = p => ({
    hip: p.hip ?? [0, -0.515], t: p.t ?? 0, ts: p.ts ?? 1, n: p.n ?? (p.t ?? 0) * 0.7,
    armL: p.armL ?? both(p.arm, 'L', front) ?? [6, 4], armR: p.armR ?? both(p.arm, 'R', front) ?? [6, 4],
    legL: p.legL ?? both(p.leg, 'L', front) ?? [2, 2], legR: p.legR ?? both(p.leg, 'R', front) ?? [2, 2],
    footL: p.footL ?? p.foot ?? flat, footR: p.footR ?? p.foot ?? flat,
  });
  const x = full(a), y = full(b), out = {};
  // 한쪽은 각도, 한쪽은 손발 위치로 적었으면 둘 다 각도로 바꿔서 섞는다
  for (const key of ['armL', 'armR', 'legL', 'legR']) {
    if (!x[key].to === !y[key].to) continue;
    if (x[key].to) x[key] = toAngles(x, key, view, y[key]); else y[key] = toAngles(y, key, view, x[key]);
  }
  for (const key of Object.keys(x)) out[key] = mix(x[key], y[key], k);
  return out;
}

/** 게임을 조종하는 몸짓: 두 팔 X(멈춤), 한 손 들기(고르기) */
export const GESTURES = { X: { arm: { to: [-0.1, -0.78], bend: 1 } }, L: { arm: [6, 5], armL: [165, 175] }, R: { arm: [6, 5], armR: [165, 175] } };

const ease = k => (1 - Math.cos(Math.PI * k)) / 2;

/** 시범의 t초 때 자세. demo.frames = [[머무는 초, 옮겨가는 초, 자세], …] */
export function poseAt(demo, time, view) {
  const total = demo.frames.reduce((s, f) => s + f[0] + f[1], 0);
  let t = ((time % total) + total) % total;
  for (let i = 0; i < demo.frames.length; i++) {
    const [stay, move, pose] = demo.frames[i];
    if (t < stay) return pose;
    t -= stay;
    if (t < move) return blend(pose, demo.frames[(i + 1) % demo.frames.length][2], ease(t / move), view);
    t -= move;
  }
  return demo.frames[0][2];
}
export const demoLength = demo => demo.frames.reduce((s, f) => s + f[0] + f[1], 0);

/** 관절 좌표 → MediaPipe 관절점 33개 (가로세로 비율 aspect 화면, 정규화 좌표) */
export function toLandmarks(j, aspect, { scale = 0.82, noise = 0, floor = 0.94, cx = 0.5 } = {}) {
  const jitter = () => (noise ? (Math.random() - 0.5) * 2 * noise : 0);
  const put = (p, v) => ({ x: cx + (p[0] * scale) / aspect + jitter(), y: floor + p[1] * scale + jitter(), z: 0, visibility: v });
  const front = j.view === 'front';
  const near = 0.98, far = front ? 0.98 : 0.6;
  const lm = new Array(33);
  const h = j.head, a = j.headLean * RAD, r = LEN.head;
  const face = (fx, fy) => [h[0] + fx * Math.cos(a) - fy * Math.sin(a), h[1] + fx * Math.sin(a) + fy * Math.cos(a)];
  if (front) {
    lm[0] = put(face(0, 0.01), near);
    [1, 2, 3].forEach(i => (lm[i] = put(face(0.02, -0.01), near)));
    [4, 5, 6].forEach(i => (lm[i] = put(face(-0.02, -0.01), near)));
    lm[7] = put(face(r * 0.8, 0), near); lm[8] = put(face(-r * 0.8, 0), near);
    lm[9] = put(face(0.015, 0.03), near); lm[10] = put(face(-0.015, 0.03), near);
  } else {
    lm[0] = put(face(r, 0.01), near);
    [1, 2, 3, 4, 5, 6].forEach(i => (lm[i] = put(face(r * 0.8, -0.01), near)));
    lm[7] = put(face(0.004, 0), far); lm[8] = put(face(0, 0), near);
    lm[9] = lm[10] = put(face(r * 0.85, 0.03), near);
  }
  const rows = [['shoulder', 11], ['elbow', 13], ['wrist', 15], ['pinky', 17], ['index', 19], ['thumb', 21], ['hip', 23], ['knee', 25], ['ankle', 27], ['heel', 29], ['toe', 31]];
  for (const [name, i] of rows) {
    const src = ['pinky', 'index', 'thumb'].includes(name) ? 'wrist' : name;
    lm[i] = put(j[src + 'L'], far); lm[i + 1] = put(j[src + 'R'], near);
  }
  return lm;
}

const PARTS = {
  neck: ['neck'], arm: ['upperArmL', 'upperArmR', 'foreArmL', 'foreArmR'], upperArm: ['upperArmL', 'upperArmR'],
  core: ['torso'], thigh: ['thighL', 'thighR'], leg: ['thighL', 'thighR', 'shankL', 'shankR'], side: ['torso'], hip: ['thighL', 'thighR'],
};

/**
 * 인형 그리기. box = {x, y, w, h} 안에 view 범위를 맞춘다.
 * colors: {near, far, work, floor}
 */
export function drawFigure(ctx, j, box, colors, { work = [], bounds, mirror = true, prop, dim, outline, fat = 0 } = {}) {
  // outline: 몸 전체에 두를 테두리 { color, width }. 굵게 한 번 그린 뒤 그 위에 그린다
  if (outline) drawFigure(ctx, j, box, { near: outline.color, far: outline.color, work: outline.color, floor: 'transparent' }, { work, bounds, mirror, dim, fat: outline.width * 2 });
  const b = bounds ?? { x0: -0.45, x1: 0.45, y0: -1.05, y1: 0.05 };
  const s = Math.min(box.w / (b.x1 - b.x0), box.h / (b.y1 - b.y0));
  const ox = box.x + box.w / 2, oy = box.y + (box.h + s * (b.y1 - b.y0)) / 2 - b.y1 * s;
  const mid = (b.x0 + b.x1) / 2, m = mirror ? -1 : 1;
  const X = p => [ox + (p[0] - mid) * s * m, oy + p[1] * s];
  const hot = new Set(work.flatMap(w => PARTS[w] ?? []));
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (dim) ctx.globalAlpha = dim;
  if (b.y1 < 0) { ctx.beginPath(); ctx.rect(box.x, box.y, box.w, box.h); ctx.clip(); }   // 상체만 보일 때
  const line = (a, c, w, color) => { ctx.strokeStyle = color; ctx.lineWidth = w * s + fat; ctx.beginPath(); ctx.moveTo(...X(a)); ctx.lineTo(...X(c)); ctx.stroke(); };
  // 바닥과 소품
  ctx.strokeStyle = colors.floor; ctx.lineWidth = Math.max(2, 0.012 * s);
  ctx.beginPath(); ctx.moveTo(ox - (b.x1 - b.x0) / 2 * s * 0.96, oy + 0.012 * s); ctx.lineTo(ox + (b.x1 - b.x0) / 2 * s * 0.96, oy + 0.012 * s); ctx.stroke();
  if (prop?.wall !== undefined) line([prop.wall, 0], [prop.wall, -0.95], 0.02, colors.floor);
  if (prop?.chair) { const c = prop.chair; line([c[0] - 0.09, c[1]], [c[0] + 0.1, c[1]], 0.03, colors.floor); line([c[0] - 0.09, 0], [c[0] - 0.09, c[1] - 0.24], 0.02, colors.floor); line([c[0] + 0.08, 0], [c[0] + 0.08, c[1]], 0.02, colors.floor); }
  const seg = (name, a, c, w, base) => { const on = hot.has(name); line(a, c, on ? w * 1.25 : w, on && base === colors.near ? colors.work : base); };
  const leg = (S, col) => {
    seg('thigh' + S, j['hip' + S], j['knee' + S], 0.062, col);
    seg('shank' + S, j['knee' + S], j['ankle' + S], 0.048, col);
    line(j['ankle' + S], j['toe' + S], 0.034, col);
  };
  const arm = (S, col) => {
    seg('upperArm' + S, j['shoulder' + S], j['elbow' + S], 0.044, col);
    seg('foreArm' + S, j['elbow' + S], j['wrist' + S], 0.036, col);
    if (prop?.bottle) { const w = j['wrist' + S]; line([w[0] - 0.035, w[1]], [w[0] + 0.035, w[1]], 0.05, colors.floor); }
  };
  const front = j.view === 'front';
  if (!front) { arm('L', colors.far); leg('L', colors.far); }
  // 목과 머리
  line(j.chest, j.head, 0.042, hot.has('neck') ? colors.work : colors.near);
  // 몸통
  const torsoColor = hot.has('torso') ? colors.work : colors.near;
  if (front) {
    ctx.fillStyle = ctx.strokeStyle = torsoColor; ctx.lineWidth = 0.05 * s + fat;
    ctx.beginPath();
    [j.shoulderL, j.shoulderR, j.hipR, j.hipL].forEach((p, i) => { const q = X([p[0] * 1, p[1]]); i ? ctx.lineTo(...q) : ctx.moveTo(...q); });
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else line(j.chest, j.hip, 0.1, torsoColor);
  if (front) leg('L', colors.near);
  leg('R', colors.near);
  ctx.fillStyle = colors.near; ctx.beginPath(); ctx.arc(...X(j.head), LEN.head * s + fat / 2, 0, 7); ctx.fill();
  if (!front) { // 바라보는 쪽을 알려 주는 코
    const a = j.headLean * RAD;
    line([j.head[0] + Math.cos(a) * LEN.head * 0.9, j.head[1] + Math.sin(a) * LEN.head * 0.9], [j.head[0] + Math.cos(a) * LEN.head * 1.25, j.head[1] + Math.sin(a) * LEN.head * 1.25], 0.02, colors.near);
  }
  if (front) arm('L', colors.near);
  // 팔이 몸통과 겹쳐도 보이게 얇은 바탕색 테두리를 먼저 깐다
  if (!front && colors.halo) { line(j.shoulderR, j.elbowR, 0.066, colors.halo); line(j.elbowR, j.wristR, 0.056, colors.halo); }
  arm('R', colors.near);
  ctx.restore();
  return { X, s };
}

/** 각도기 호: 꼭짓점 b, 두 변 끝점 a·c (모두 화면 좌표). now·target은 도 단위 */
export function drawProtractor(ctx, a, b, c, { radius, color, track, target, lineWidth = 8, reached, dashed }) {
  const A = Math.atan2(a[1] - b[1], a[0] - b[0]);
  let sweep = Math.atan2(c[1] - b[1], c[0] - b[0]) - A;
  while (sweep > Math.PI) sweep -= 2 * Math.PI;
  while (sweep < -Math.PI) sweep += 2 * Math.PI;
  const dir = Math.sign(sweep) || 1;
  ctx.save(); ctx.lineCap = 'butt';
  ctx.strokeStyle = track; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(b[0], b[1], radius, A, A + Math.PI * dir, dir < 0); ctx.stroke();
  for (let d = 0; d <= 180; d += 10) {
    const q = A + d * RAD * dir, long = d % 30 === 0 ? 0.24 : 0.13;
    ctx.beginPath(); ctx.moveTo(b[0] + Math.cos(q) * radius, b[1] + Math.sin(q) * radius);
    ctx.lineTo(b[0] + Math.cos(q) * radius * (1 + long), b[1] + Math.sin(q) * radius * (1 + long)); ctx.stroke();
  }
  ctx.strokeStyle = color; ctx.lineWidth = lineWidth; if (dashed) ctx.setLineDash([12, 8]);
  ctx.beginPath(); ctx.arc(b[0], b[1], radius, A, A + sweep, dir < 0); ctx.stroke(); ctx.setLineDash([]);
  if (target !== undefined) {
    const q = A + target * RAD * dir;
    ctx.strokeStyle = color; ctx.lineWidth = reached ? 7 : 4;
    ctx.beginPath(); ctx.moveTo(b[0] + Math.cos(q) * radius * 0.7, b[1] + Math.sin(q) * radius * 0.7);
    ctx.lineTo(b[0] + Math.cos(q) * radius * 1.45, b[1] + Math.sin(q) * radius * 1.45); ctx.stroke();
  }
  ctx.restore();
}
