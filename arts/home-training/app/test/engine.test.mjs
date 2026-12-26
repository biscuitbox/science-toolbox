// 시범 인형으로 모든 동작의 판정을 시험한다: node arts/home-training/app/test/engine.test.mjs
import { EXERCISES, TESTS } from '../js/exercises.js';
import { solve, poseAt, toLandmarks, demoLength } from '../js/figure.js';
import { BodyReader, Judge, visibility } from '../js/engine.js';

const ASPECT = 16 / 9, FPS = 24;
let bad = 0;
const check = (ok, text) => { if (!ok) { bad++; console.log('  ✗ ' + text); } };

function run(ex, demo, seconds, { flip = false, noise = 0.002, level = 'normal', fps = FPS } = {}) {
  const reader = new BodyReader();
  let judge = null, base = [];
  const faults = {}, hints = {}, vis = {};
  const events = { rep: 0, partial: 0 };
  for (let i = 0; i < seconds * fps; i++) {
    const t = i / fps;
    let lm = toLandmarks(solve(poseAt(demo, t, ex.view), ex.view), ASPECT, { noise });
    if (flip) { lm = lm.map(p => ({ ...p, x: 1 - p.x })); for (const [a, b] of [[7, 8], ...Array.from({ length: 11 }, (_, k) => [11 + 2 * k, 12 + 2 * k])]) [lm[a], lm[b]] = [lm[b], lm[a]]; }
    const m = reader.read(lm, ASPECT, t);
    const v = visibility(ex, m); if (v) vis[v] = (vis[v] ?? 0) + 1;
    if (ex.adaptive && !judge && t < 0.3) { base.push(ex.signal(m)); continue; }
    judge ??= new Judge(ex, { level, baseline: base.length ? base.reduce((a, b) => a + b) / base.length : undefined });
    const r = judge.update(m, t);
    for (const f of r.faults) faults[f.id] = (faults[f.id] ?? 0) + 1;
    if (r.hint) hints[r.hint] = (hints[r.hint] ?? 0) + 1;
    for (const e of r.events) events[e.type] = (events[e.type] ?? 0) + 1;
  }
  return { judge, faults, hints, vis, events };
}

for (const ex of [...EXERCISES, ...TESTS.filter(t => !t.exId).map(t => t.ex)]) {
  const loop = demoLength(ex.demo);
  for (const flip of [false, true]) for (const noise of [0, 0.004]) {
    const n = Math.max(3, Math.ceil(12 / loop)), r = run(ex, ex.demo, loop * n + 0.4, { flip, noise });
    const tag = `${ex.name}${flip ? ' 반대 방향' : ''}${noise ? ' 떨림' : ''}`;
    check(!Object.keys(r.vis).length, `${tag}: 화면 안내가 뜸 ${JSON.stringify(r.vis)}`);
    if (ex.unit === 'reps') {
      const per = ex.id === 'climber' ? 2 : ['highknee', 'crosscrunch', 'sideleg', 'lunge', 'stepjack'].includes(ex.id) ? 2 : 1;
      check(Math.abs(r.judge.reps - per * n) <= 1, `${tag}: ${per * n}회 예상, ${r.judge.reps}회 셈`);
      check(r.judge.partials === 0, `${tag}: 바른 동작을 덜 한 것으로 ${r.judge.partials}번 봄`);
      const f = Object.fromEntries(Object.entries(r.judge.faultCount));
      check(!Object.keys(f).length, `${tag}: 바른 동작에서 실수로 봄 ${JSON.stringify(f)}`);
    } else {
      const held = r.judge.hold.all + r.judge.hold.L + r.judge.hold.R;
      check(held > loop * n * 0.3, `${tag}: 버틴 시간 ${held.toFixed(1)}초`);
      if (ex.sides === 'each') check(r.judge.hold.L > 1 && r.judge.hold.R > 1, `${tag}: 좌우 시간 ${JSON.stringify(r.judge.hold)}`);
      check(!Object.keys(r.judge.faultCount).filter(k => !['armLow', 'wrist', 'elbow', 'kneeOut'].includes(k)).length, `${tag}: 바른 동작에서 실수로 봄 ${JSON.stringify(r.judge.faultCount)}`);
    }
  }
  if (ex.demo.partial) {
    const from = ex.demo.partialFrom ?? ex.demo.frames[0][2];
    const r = run(ex, { frames: [[0.4, 0.8, from], [0.3, 0.8, ex.demo.partial]] }, 12);
    check(r.judge.reps === 0 && r.judge.partials >= 3, `${ex.name} 덜 한 동작: ${r.judge.reps}회로 세고 ${r.judge.partials}번 알려 줌 ${JSON.stringify(r.hints)}`);
  }
  if (ex.demo.bad) {
    const r = run(ex, ex.demo.bad, 14);
    const found = Object.keys({ ...r.faults });
    check(found.length > 0, `${ex.name} 실수(${ex.demo.bad.name})를 못 찾음 ${JSON.stringify(r.hints)} 횟수 ${r.judge.reps ?? ''}`);
    if (process.argv.includes('-v')) console.log(`${ex.name}: ${ex.demo.bad.name} → ${found.join(', ')}`);
  }
}
// 좌우를 따로 하는 동작: 시범에 적은 좌우와 판정한 쪽이 같은지
for (const ex of EXERCISES.filter(e => e.sides === 'each')) for (const s of ['L', 'R']) {
  const pose = ex.demo.frames.findLast(f => f[3] === s)?.[2], r = pose && run(ex, { frames: [[2, 0, pose]] }, 2);
  check(r && r.judge.hold[s] > 1 && r.judge.hold[s === 'L' ? 'R' : 'L'] === 0, `${ex.name} 시범의 ${s}쪽: ${JSON.stringify(r?.judge.hold)}`);
}
// 브릿지: 무릎을 세운 정도가 달라도 끝까지 들면 세고, 반만 들면 세지 않는지
{
  const ex = EXERCISES.find(e => e.id === 'bridge'), RAD = Math.PI / 180, [torso, thigh, shin] = [0.5, 0.42, 0.41], floor = 0.9;
  const lying = (knee, q) => {        // q: 바닥에서 몸통을 든 각도
    const gap = Math.sqrt(thigh ** 2 + shin ** 2 - 2 * thigh * shin * Math.cos(knee * RAD)), ankleX = 0.4 + torso + gap;
    const S = [0.4, floor - 0.1], H = [S[0] + torso * Math.cos(q * RAD), S[1] - torso * Math.sin(q * RAD)], A = [ankleX, floor - 0.08];
    const d = Math.hypot(A[0] - H[0], A[1] - H[1]), a = Math.acos((thigh ** 2 + d ** 2 - shin ** 2) / (2 * thigh * d)), b = Math.atan2(A[1] - H[1], A[0] - H[0]);
    const K = [H[0] + thigh * Math.cos(b - a), H[1] + thigh * Math.sin(b - a)], at = { shoulder: S, elbow: [0.6, S[1]], wrist: [0.8, S[1]], hip: H, knee: K, ankle: A, heel: [A[0] - 0.05, floor], toe: [A[0] + 0.15, floor] };
    const lm = Array.from({ length: 33 }, () => ({ x: 0.2 / ASPECT, y: S[1], visibility: 0.9 }));
    Object.entries({ shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27, heel: 29, toe: 31 }).forEach(([n, i]) => { lm[i] = lm[i + 1] = { x: at[n][0] / ASPECT, y: at[n][1], visibility: 0.9 }; });
    return lm;
  };
  for (const level of ['easy', 'normal', 'hard']) for (const knee of [75, 90, 100, 110]) for (const [part, want] of [[1, 5], [0.45, 0]]) {
    const top = [...Array(60).keys()].find(q => new BodyReader().read(lying(knee, q), ASPECT, 0).hipLift > -0.02), reader = new BodyReader();
    let judge, base;
    for (let i = 0; i < 5 * 3 * FPS + 24; i++) {
      const t = i / FPS, m = reader.read(lying(knee, i < 12 ? 0 : top * part * (1 - Math.cos((t - 0.5) / 3 * 2 * Math.PI)) / 2), ASPECT, t);
      if (i < 12) { base = ex.signal(m); continue; }
      (judge ??= new Judge(ex, { level, baseline: base })).update(m, t);
    }
    check(judge.reps === want, `브릿지 ${level} 무릎 ${knee}도 ${part === 1 ? '끝까지' : '반만'}: ${want}회 예상, ${judge.reps}회`);
  }
}
// 플랭크 오래 버티기: 2초 안의 흔들림은 이어서 재는지
{
  const ex = EXERCISES.find(e => e.id === 'plank'), good = { ok: true }, slip = { ok: false, hint: '' };
  const hold = (gap, grace) => { let now = 0; const j = new Judge({ ...ex, pose: () => (now > 20 && now < 20 + gap ? slip : good) }, { grace }); for (; now < 40 + gap; now += 0.05) j.update({}, now); return j.best; };
  check(hold(0.6, 2) > 38, `플랭크 측정 0.6초 흔들림: ${hold(0.6, 2)}초`); check(hold(2.5, 2) < 21, `플랭크 측정 2.5초 무너짐: ${hold(2.5, 2)}초`);
}
// 느린 컴퓨터(초당 10장)에서도 세는지
for (const id of ['jack', 'squat', 'highknee', 'pushup']) {
  const ex = EXERCISES.find(e => e.id === id), n = 8, r = run(ex, ex.demo, demoLength(ex.demo) * n + 0.4, { fps: 10 });
  const want = n * (id === 'highknee' ? 2 : 1);
  check(Math.abs(r.judge.reps - want) <= 1, `${ex.name} 초당 10장: ${want}회 중 ${r.judge.reps}회`);
}
console.log(bad ? `${bad}개 실패` : '모든 동작 통과');
process.exit(bad ? 1 : 0);
