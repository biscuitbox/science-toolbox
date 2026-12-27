// 구호 판정, 몸동작 판정, 단계 난이도 시험: node play/lid-march/test/game.test.mjs
import assert from 'node:assert/strict';
import { COMMANDS, ORDER, read, place, lagOf } from '../js/beat.js';
import { Body, MoveReader, Pointer, crossed } from '../js/moves.js';
import { Battle } from '../js/battle.js';
import { STAGES, FOES } from '../js/data.js';
import { person, POSES, blend } from './person.mjs';

// ── 구호 ──
const ids = Object.keys(COMMANDS), B = 0.66;
for (const a of ids) for (const b of ids) if (a < b) assert.ok(COMMANDS[a].beats.filter((d, i) => d !== COMMANDS[b].beats[i]).length >= 3, `${a}와 ${b}가 너무 비슷하다`);
const play = (id, off = 0) => COMMANDS[id].beats.map((drum, beat) => ({ drum, beat, off }));
for (const id of ids) {
  for (const body of [true, false]) { const r = read(play(id), B, { body }); assert.equal(r.id, id); assert.equal(r.perfect, 4); }
  for (let i = 0; i < 4; i++) {
    const miss = play(id).filter(h => h.beat !== i);
    assert.equal(read(miss, B, { body: true }).id, id, '몸동작은 한 박을 놓쳐도 된다'); assert.equal(read(miss, B, { body: false }).id, null, '북은 네 박을 다 쳐야 한다');
  }
  const brushed = [...play(id), { drum: 'ppi', beat: 1, off: 0.2 }, { drum: 'kung', beat: 2, off: -0.2 }];
  assert.equal(read(brushed, B, { body: true }).id, id, '지나가다 스친 북은 봐준다');
}
assert.equal(read([], B).why, 'none'); assert.equal(read(play('march', 0.27), B).why, 'late'); assert.equal(read(play('march', -0.27), B).why, 'early');
assert.equal(read([0, 1, 2, 3].flatMap(beat => ORDER.map(drum => ({ drum, beat, off: 0 }))), B, { body: false }).id, null, '한꺼번에 다 치면 안 된다');
assert.equal(read(play('burst'), B, { allowed: ['march', 'attack', 'guard', 'charge'], body: true }).id, null, '피버가 아니면 폭발은 안 된다');
assert.equal(read(['kung', 'kung', 'kung', 'kung'].map((drum, beat) => ({ drum, beat, off: 0 })), B, { extra: Array(4).fill('kung'), body: true }).id, 'drill');
assert.deepEqual(place(1.4, 0.66).beat, 2); assert.ok(Math.abs(lagOf([0.2, 0.22, 0.19, 0.21, 0.5, 0.2]) - 0.2) < 0.02); assert.equal(lagOf([0, 0.3, -0.2, 0.15, 0.4, -0.3]), null);

// ── 몸동작 ── 30fps 카메라, 여러 거리·떨림·속도
const REST = { kung: 'chest', ttak: 'apart', chaeng: 'shoulder', ppi: 'chest' };
function perform(beats, { fps = 30, beat = 0.67, noise = 0.004, size = 0.2, arm = 'both', phase = 0 } = {}) {
  const keys = [[-0.7, 'down']];
  beats.forEach((d, i) => { if (beats[i - 1] === d || (i === 0 && d === 'kung')) keys.push([i * beat - beat * 0.45, REST[d]]); keys.push([i * beat - 0.02, d], [i * beat + beat * 0.12, d]); });
  keys.push([beats.length * beat, 'down']);
  const body = new Body(), reader = new MoveReader(arm), out = [];
  for (let t = -0.7 + phase / fps; t < beats.length * beat - 0.2; t += 1 / fps) {
    let i = keys.findIndex(k => k[0] > t); if (i < 1) i = keys.length - 1;
    const [t0, a] = keys[i - 1], [t1, b] = keys[i], u = Math.min(1, Math.max(0, (t - t0) / (t1 - t0))), k = u * u * (3 - 2 * u);
    const hit = reader.read(body.read(person(blend(POSES[a], POSES[b], k), { size, noise }), 4 / 3), t); if (hit) out.push(hit);
  }
  return out;
}
let all = 0, ok = 0; const offs = [];
for (const id of ids) for (const size of [0.12, 0.2, 0.28]) for (const fps of [15, 24, 30]) for (const phase of [0, 0.5]) for (const arm of ['both', 'left', 'right']) {
  const hits = perform(COMMANDS[id].beats, { size, fps, phase, arm }).map(h => ({ drum: h.drum, ...place(h.t + 0.08, 0.67) })); all++;
  offs.push(...hits.map(h => h.off)); const r = read(hits, 0.67, { body: true }); if (r.id === id) ok++; else console.log('놓침', id, { size, fps, phase, arm }, hits.map(h => h.drum + h.beat + ':' + h.off.toFixed(2)).join(' '));
}
console.log(`몸동작 구호 ${ok}/${all}`); assert.equal(ok, all);
for (const d of ORDER) { const n = perform([d, d, d, d]).filter(h => h.drum === d).length; assert.equal(n, 4, `${d} 네 번이 ${n}번`); }
const still = new MoveReader(), sb = new Body(); let stray = 0;
for (let t = 0; t < 20; t += 1 / 30) if (still.read(sb.read(person(POSES.down, { size: 0.2, noise: 0.006 }), 4 / 3), t)) stray++;
assert.equal(stray, 0, '가만히 서 있으면 북이 울리지 않는다');
const see = p => new Body().read(person(POSES[p], { size: 0.2 }), 4 / 3);
assert.ok(crossed(see('cross'))); for (const p of Object.keys(POSES)) if (p !== 'cross') assert.ok(!crossed(see(p)), p + '은 X가 아니다');
assert.ok(new Pointer().read(see('pointL')).x < 0.35); assert.ok(new Pointer().read(see('pointR')).x > 0.65); assert.equal(new Pointer().read(see('down')), null);

// ── 난이도 ── 박자를 rate만큼 맞히는 사람이 추천 구호대로 했을 때
function run(stage, rate, seed, spices, follow = 1, items = 0.8) {
  let s = seed; const rnd = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296, b = new Battle(stage, spices);
  while (!b.over && b.turns < 90) b.step(rnd() < rate ? { id: rnd() < follow ? b.advice() : ['march', 'attack', 'guard', 'charge'][Math.floor(rnd() * 4)], perfect: rnd() < 0.4 ? 4 : 2, right: [1, 1, 1, 1] } : { id: null, why: 'late' }), b.bundle && rnd() < rate * items && b.take();
  return b;
}
STAGES.forEach((st, i) => {
  const sp = { pepper: Math.ceil(i / 3), salt: Math.floor(i / 3), rice: Math.floor(i / 3) }, rows = [1, 0.8, 0.6, 0.4].map(r => { const a = Array.from({ length: 200 }, (_, k) => run(st, r, k + 1, sp)); return { win: a.filter(b => b.over === 'win').length / 200, turns: a.reduce((s, b) => s + b.turns, 0) / 200 }; });
  const lazy = Array.from({ length: 200 }, (_, k) => run(st, 0.9, k + 1, sp, 0)).filter(b => b.over === 'win').length / 200;
  console.log(String(i + 1).padStart(2), st.name.padEnd(8), rows.map(r => `${Math.round(r.win * 100)}%/${r.turns.toFixed(0)}`).join('  '), ' 아무 구호:', Math.round(lazy * 100) + '%');
  assert.ok(rows[0].win === 1, `${st.name}: 다 맞히면 이긴다`); assert.ok(rows[1].win > 0.85, `${st.name}: 80%면 대체로 이긴다`); assert.ok(rows[0].turns < 40, `${st.name}: 너무 길지 않다`);
  for (const [, names] of st.foes) for (const n of names.split(' ')) assert.ok(FOES[n], n);
});
{ const b = new Battle(STAGES[0]); while (!b.over && b.turns < 200) b.step({ id: null }); assert.equal(b.over, null, '방해꾼을 만나기 전에는 서 있어도 지지 않는다'); }
// ── 아이템 ──
{ const b = new Battle(STAGES[0]); b.hp = 20; b.bundle = { kind: 'kimchi', left: 2 }; b.take(); assert.ok(b.hp > 40); assert.equal(b.take().length, 0, '한 번만 받는다'); b.bundle = { kind: 'soda', left: 2 }; b.take(); assert.equal(b.heat, 1); b.step({ id: null }); assert.equal(b.heat, 0, '실패하면 피버가 끝난다'); }
{ const b = new Battle(STAGES[2]); b.x = 1900; b.foes.forEach(f => { if (f.kind !== 'bigcan') f.hp = 0; }); b.bundle = { kind: 'lid', left: 9 }; b.take(); const hp = b.hp; b.step({ id: null }); b.step({ id: null }); assert.ok(hp - b.hp <= 2, '솥뚜껑이 한 번 막는다'); b.hp = 999; b.bundle = null; for (let i = 0; i < 12 && !b.bundle; i++) b.step({ id: null }); assert.ok(b.bundle, '우두머리와 싸우면 보따리가 떨어진다'); }
console.log('모두 통과');
