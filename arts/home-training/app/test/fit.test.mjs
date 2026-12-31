// 화면 맞추기 판정 시험: node arts/home-training/app/test/fit.test.mjs
import assert from 'node:assert/strict';
globalThis.window = globalThis; globalThis.localStorage = { getItem: () => null, setItem() {} }; globalThis.matchMedia = () => ({ matches: false, addEventListener() {} }); globalThis.addEventListener ??= () => {}; globalThis.document ??= { addEventListener() {}, createElement: () => ({}) };
const { solve, toLandmarks } = await import('../js/figure.js'), { BodyReader } = await import('../js/engine.js'), { advice, stepsBack, heightOf, upright } = await import('../js/game/fit.js');
const A = 16 / 9, stand = solve({ hip: [0, -0.515], arm: [6, 5], leg: [2, 2] }, 'front');
const at = (scale, floor) => new BodyReader().read(toLandmarks(stand, A, { noise: 0, scale, floor }), A, 0);
assert.ok(Math.abs(heightOf(at(0.8, 0.95)) - 0.8) < 0.06, '몸통으로 어림한 키');
assert.equal(advice(null)[1], 'wait');
assert.equal(advice(at(0.8, 0.93))[1], 'good', '온몸이 들어오면 좋아요');
assert.match(advice(at(0.8, 1.12))[0], /아래로/, '발이 잘리면 카메라를 아래로'); assert.match(advice(at(0.8, 0.72))[0], /위로/, '머리가 잘리면 위로');
for (const [s, n] of [[1.1, 1], [1.5, 2], [2.2, 3]]) assert.equal(stepsBack(at(s, 1.3)), n, `${s}배면 ${n}걸음`);
assert.ok(stepsBack(at(1.5, 1.3), true) <= stepsBack(at(1.5, 1.3)), '세워 찍으면 덜 물러나도 된다');
// 옆으로 누운 화면(웹캠만 돌린 때)은 똑바로 선 것으로 보지 않는다
const side = toLandmarks(stand, A, { noise: 0, scale: 0.8, floor: 0.95 }).map(p => ({ ...p, x: 0.2 + (p.y * 0.8) / A, y: 0.5 + (p.x - 0.5) * A }));
assert.equal(upright(new BodyReader().read(side, A, 0)), false); assert.equal(upright(at(0.8, 0.95)), true); assert.equal(upright(null), false);
console.log('화면 맞추기 판정 통과');
