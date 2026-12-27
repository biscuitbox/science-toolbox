// 손동작 판정 시험: node arts/home-training/app/test/hand.test.mjs
import assert from 'node:assert/strict';
import { EXERCISES } from '../js/exercises.js';
import { solve, poseAt, toLandmarks, demoLength, GESTURES } from '../js/figure.js';
import { BodyReader } from '../js/engine.js';
import { Pointer, crossed, Hold, nearest } from '../js/hand.js';

const A = 16 / 9, still = { hip: [0, -0.515], arm: [6, 5], leg: [2, 2] };
const body = (pose, view = 'front', noise = 0) => new BodyReader().read(toLandmarks(solve({ ...still, ...pose }, view), A, { noise }), A, 0);

// ── X: 엇갈린 팔만 멈춤이 된다 ──
for (const to of [[-0.07, -0.72], [-0.1, -0.76], [-0.05, -0.68], [-0.12, -0.8]]) assert.ok(crossed(body({ arm: { to, bend: 1 } })), `X ${to}`);
assert.ok(crossed(body(GESTURES.X)), '가상 인물의 X');
const NOT = { 차렷: {}, 만세: { arm: [172, 178] }, '한 손 들기': { armL: [165, 175] }, '가슴 앞 모은 손': { arm: { to: [0.01, -0.72], bend: 1 } }, 팔짱: { arm: { to: [-0.07, -0.63], bend: 1 } }, '허리에 손': { arm: [40, -40] }, '팔 뻗기': { arm: [90, 90] }, '물 마시기': { armR: { to: [-0.02, -0.89], bend: 1 } } };
for (const [name, pose] of Object.entries(NOT)) assert.ok(!crossed(body(pose)), name + '은 X가 아니다');
assert.ok(!crossed(null));
// 모든 운동의 시범(바른 동작, 덜 움직인 동작, 실수)에서 1.2초 이어지는 X가 나오지 않는다
for (const ex of EXERCISES) for (const demo of [ex.demo, ex.demo.bad].filter(Boolean)) {
  const reader = new BodyReader(), hold = new Hold(1.2, 0.25); let top = 0;
  for (let t = 0; t < demoLength(demo) * 2; t += 1 / 24) top = Math.max(top, hold.update(crossed(reader.read(toLandmarks(solve(poseAt(demo, t, ex.view), ex.view), A, { noise: 0.004 }), A, t)), 1 / 24));
  assert.ok(top < 0.5, `${ex.name}에서 X가 ${top.toFixed(2)}까지 찼다`);
}

// ── 손 커서 ──
const at = (pose, o) => new Pointer().read(body(pose), o);
assert.equal(at({}), null); assert.equal(at({ arm: [40, -40] }), null, '허리에 손');
assert.ok(at({ armL: [165, 175] }).x < 0.3, '왼손을 들면 화면 왼쪽'); assert.ok(at({ armR: [165, 175] }).x > 0.7, '오른손을 들면 화면 오른쪽');
assert.ok(at({ armL: [120, 170] }).x < 0.1); assert.ok(at({ armR: [165, 175] }).y < 0.1, '높이 들면 위'); assert.ok(at({ armR: { to: [-0.25, -0.88], bend: 1 } }).y > 0.4, '어깨 높이면 아래');
assert.ok(Math.abs(at({ armR: { to: [0, -1.1], bend: 1 } }).x - 0.5) < 0.12, '머리 위로 들면 가운데');
const drink = { armR: { to: [-0.02, -0.89], bend: 1 } }; assert.equal(at(drink), null, '얼굴로 바로 올린 손은 물을 마시는 손');
{ // 옆으로 든 손은 얼굴 앞을 지나도 따라가지만, 쉬거나 멈췄을 때는 놓는다
  const a = new Pointer(), b = new Pointer(), up = body({ armR: [165, 175] }); a.read(up); b.read(up, { sip: true }); assert.ok(a.read(body(drink))); assert.equal(b.read(body(drink), { sip: true }), null);
}
{ // 먼저 든 손만 따라가고, 조금 내려도 이어진다
  const p = new Pointer(); p.read(body({ armL: [165, 175] })); assert.ok(p.read(body({ arm: [165, 175] })).x < 0.3); assert.ok(p.read(body({ armL: [70, 110], armR: [165, 175] })).x < 0.3); assert.ok(p.read(body({ armR: [165, 175] })).x > 0.7); assert.equal(p.read(body({})), null); assert.equal(p.read(null), null);
}

// ── 붙들기와 가까운 칸 ──
{ const h = new Hold(1.2, 0.25); for (let i = 0; i < 10; i++) h.update(true, 0.1); assert.ok(h.update(false, 0.2) > 0.8, '잠깐 끊겨도 이어진다'); assert.ok(h.update(true, 0.25) === 1); h.reset(); assert.equal(h.update(false, 0.1), 0); }
{ const b = [0, 1, 2].map(i => ({ x: i * 100, y: 0, w: 90, h: 100 })); assert.equal(nearest({ x: 20, y: 50 }, b), 0); assert.equal(nearest({ x: 102, y: 50 }, b, 0), 0, '경계에서 떨려도 그대로'); assert.equal(nearest({ x: 125, y: 50 }, b, 0), 1); assert.equal(nearest({ x: 290, y: 50 }, b, 9), 2); }
{ const b = [0, 1, 2].map(i => ({ x: i === 1 ? -4 : 0, y: i * 80, w: i === 1 ? 278 : 270, h: 70 })); assert.equal(nearest({ x: 260, y: 178 }, b, 1), 2, '세로 줄에서는 옆으로 먼 손도 옮겨진다'); }
console.log('손동작 판정 통과');
