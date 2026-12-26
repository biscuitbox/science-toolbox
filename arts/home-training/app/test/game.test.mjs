// 게임 규칙 시험: node arts/home-training/app/test/game.test.mjs
import assert from 'node:assert/strict';
import { byId } from '../js/exercises.js';
import { SKILLS, MONSTERS, STAGES, GROUPS, QUESTS } from '../js/game/data.js';
import { fitAmount, power, setSeconds, offer, levelOf, xpOf, isOpen, piecesOf, questsOf, dayOf, weekOf, makeCode, readCode, starsOf, waveHp } from '../js/game/rules.js';
import { Field, HEARTS } from '../js/game/field.js';

// 자료가 서로 맞는지
for (const [id, s] of Object.entries(SKILLS)) assert.ok(byId[id] && GROUPS[s.group], id);
for (const s of STAGES) { assert.ok(byId[s.end]); for (const w of s.waves) for (const f of w.boss ? [w.boss] : w) assert.ok(MONSTERS[f], f); }
for (const m of Object.values(MONSTERS)) assert.ok(GROUPS[m.weak]);

// 자동 난이도
const set = (reps, goal, acc = 90) => ({ ts: 1, total: 60, items: [{ ex: 'squat', reps, secs: null, acc, goal, base: 12, faults: {} }] });
assert.deepEqual(fitAmount('squat', []), { amount: 12, from: 12, why: null });
assert.equal(fitAmount('squat', [set(12, 12)]).amount, 12, '한 번으로는 올리지 않는다');
assert.deepEqual(fitAmount('squat', [set(12, 12), set(12, 12)]), { amount: 13, from: 12, why: 'up' });
assert.equal(fitAmount('squat', [set(5, 12)]).why, 'down'); assert.equal(fitAmount('squat', [set(12, 12, 50)]).amount, 10);
{ let g = 12; const log = []; for (let i = 0; i < 80; i++) { log.push(set(g, g)); g = fitAmount('squat', log).amount; } assert.equal(g, 24, '기본의 두 배까지만'); }
{ let g = 12; const log = []; for (let i = 0; i < 40; i++) { log.push(set(Math.round(g * 0.4), g)); g = fitAmount('squat', log).amount; } assert.equal(g, 6, '기본의 절반까지만'); }

// 고르기: 배운 기술만, 바닥 동작은 하나까지, 조용한 동작만
for (let i = 0; i < 3000; i++) {
  const s = STAGES[i % STAGES.length], foes = s.waves.flatMap(w => (w.boss ? [w.boss] : w)), o = { foes, level: 1 + (i % 9), quiet: i % 2 === 0, floor: i % 3 !== 0, bottle: i % 5 === 0, front: i % 7 === 0 }, [a, b] = offer(o);
  assert.notEqual(a, b); for (const id of [a, b]) { assert.ok(SKILLS[id].level <= o.level); if (o.quiet) assert.ok(byId[id].quiet); if (!o.floor) assert.ok(!byId[id].floor); if (!o.bottle) assert.ok(!byId[id].bottle); if (o.front) assert.equal(byId[id].view, 'front'); }
  assert.ok(!(byId[a].floor && byId[b].floor));
}

// 디펜스: 보통 빠르기로 바르게 하면 성문을 지키고, 한 물결에 목표의 0.7~1.2배쯤 하면 끝난다
function play(stage, { pace = 1, score = 90, level = 3, players = 1 }) {
  const f = new Field({ share: 1 / players }); let sets = 0, most = 0, least = 9, n = 0;
  for (const [i, w] of stage.waves.entries()) {
    const foes = w.boss ? [w.boss] : w, need = w.boss ? w.sets : 1;
    for (let k = 0; k < need + 2; k++) {
      const left = f.alive.map(x => x.id), id = offer({ foes: k ? left : foes, level: 6, used: [], random: Math.random })[0], ex = byId[id], goal = ex.amount, secs = setSeconds(id, goal);
      if (k) f.regroup(secs); else f.wave(foes, { hp: waveHp(w, i), seconds: secs, boss: !!w.boss });
      const units = ex.unit === 'hold' ? goal * (ex.sides === 'each' ? 2 : 1) : goal, every = (secs / units) / pace; let did = 0, next = every;
      for (let t = 0; t < 400 && !f.clear; t += 0.05) {
        f.update(0.05); if (!f.hearts) f.recover();
        if (t >= next) { next += every; did++; for (let p = 0; p < players; p++) f.shoot(SKILLS[id].group, power({ goal: units, score, level })); if (w.boss ? did >= units : did >= units * 1.3) break; }
      }
      sets++; if (!w.boss) { most = Math.max(most, did / units); least = Math.min(least, did / units); }
      if (f.clear) break; if (!w.boss) break;
    }
    if (f.clear) n++; f.build('leg');
  }
  return { won: n === stage.waves.length, hearts: f.hearts, falls: f.falls, sets, most, least };
}
for (const s of STAGES) for (let i = 0; i < 20; i++) {
  const good = play(s, {}), slow = play(s, { pace: 0.8, score: 80 }), two = play(s, { players: 2 });
  assert.ok(good.won && !good.falls && good.hearts >= 4, `${s.name} 보통 ${JSON.stringify(good)}`);
  assert.ok(slow.won && !slow.falls, `${s.name} 조금 느리게 ${JSON.stringify(slow)}`);
  assert.ok(two.won && !two.falls, `${s.name} 둘이 ${JSON.stringify(two)}`);
  assert.ok(good.most <= 1.2 && good.least >= 0.55, `${s.name} 운동량 ${JSON.stringify(good)}`);
}
{ const f = new Field(); f.wave(['roll', 'roll'], { seconds: 30 }); let t = 0; while (!f.falls && t < 400) { f.update(0.05); t += 0.05; } assert.ok(f.falls === 1 && t > 40, `가만히 있으면 ${t.toFixed(0)}초 뒤 성문이 열린다`); f.recover(); assert.equal(f.hearts, HEARTS); }

// 레벨, 별, 길 열기
assert.equal(levelOf(0).level, 1); assert.equal(levelOf(60).level, 2); assert.equal(levelOf(1e9).level, 30);
assert.ok(xpOf([{ ex: 'squat', reps: 12, goal: 12, acc: 100 }]) === 10 && xpOf([{ ex: 'nosuch', reps: 1 }]) === 0);
assert.ok(isOpen(STAGES[0], {}) && !isOpen(STAGES[1], {}) && isOpen(STAGES[1], { blanket1: 1 })); assert.equal(piecesOf({ blanket4: 1, cave4: 2 }), 2);
assert.equal(starsOf({ acc: 90, falls: 0 }), 3); assert.equal(starsOf({ acc: 50, falls: 2 }), 1);

// 퀘스트
{ const seen = new Set(); for (let d = 1; d <= 28; d++) { const q = questsOf(`2026-12-${String(d).padStart(2, '0')}`); assert.equal(new Set(q.map(x => x.id)).size, 3); q.forEach(x => seen.add(x.id)); } assert.equal(seen.size, QUESTS.length); }
{ const now = new Date(2026, 11, 26, 18), s = [{ ...set(12, 12), ts: +now - 1000, wins: ['roll', 'roll'] }], d = dayOf('2026-12-26', s, { sleep: 7, water: 0, meals: { b: 'some', l: null, d: null } });
  assert.deepEqual([d.reps.leg, d.wins, d.good, d.kinds, d.habits], [12, 2, 1, 1, 3]); const w = weekOf(now, s); assert.deepEqual([w.key, w.days, w.strengthDays, w.restDays], ['2026-12-21', 1, 1, 0]); assert.equal(weekOf(now, [{ ...s[0], ts: +now - 30 * 864e5 }, ...s]).restDays, 5); }
{ const ten = [1, 2].map(() => ({ items: [{ ex: 'squat', reps: 1, goal: 12, acc: 100, done: true }] })); assert.equal(fitAmount('squat', ten).amount, 12, '친구가 다 막아 준 세트로는 오르지 않는다'); assert.equal(xpOf(ten[0].items), 1); assert.equal(fitAmount('squat', [{ items: [{ ex: 'squat', reps: 1, goal: 12, acc: 50, late: true }] }]).amount, 10, '끝까지 애썼으면 내린다'); assert.equal(fitAmount('squat', [set(1, 12)]).amount, 12, '한 번 해 보고 그만둔 것으로는 내리지 않는다'); }

// 학급 코드: 되돌려 읽히고, 한 글자만 틀려도 거의 다 걸린다
let slip = 0, tried = 0;
for (let i = 0; i < 2000; i++) {
  const room = 10 + (i % 90), p = Math.floor(Math.random() * 10000), code = makeCode(room, p); assert.match(code, /^[2-9A-Z]{4}-[2-9A-Z]{4}$/); assert.equal(readCode(room, code.toLowerCase().replace('-', ' ')).points, p);
  const k = [0, 1, 2, 3, 5, 6, 7, 8][i % 8], other = code[k] === '7' ? '8' : '7'; tried++; if (readCode(room, code.slice(0, k) + other + code.slice(k + 1))) slip++; tried++; if (readCode(room === 99 ? 10 : room + 1, code)) slip++;
}
assert.ok(slip / tried < 0.01, `틀린 코드 통과 ${slip}/${tried}`); assert.equal(readCode(10, 'hello'), null);
console.log('게임 규칙 통과');
