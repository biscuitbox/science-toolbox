// 저장한 기록이 새로 고친 뒤에도 남는지, 이상한 파일을 거르는지: node arts/home-training/app/test/store.test.mjs
const box = {}; globalThis.localStorage = { getItem: k => box[k] ?? null, setItem: (k, v) => { box[k] = v; } };
import assert from 'node:assert/strict';
const a = (await import('../js/store.js?1')).store;
a.editProfile({ name: '시험', birthYear: 1984, sex: 'f' });
assert.ok(a.addBody({ date: '2026-12-01', weight: '60.5', height: '165', waist: '', pulse: '' }));
assert.ok(!a.addBody({ date: '2026-12-02', weight: '', height: '', waist: '', pulse: '' }));
assert.ok(a.addBody({ date: '2026-12-01', weight: '', height: '', waist: '70', pulse: '' }));
a.addSession({ ts: Date.now(), name: '처음 근력', total: 600, active: 300, kcal: 20, items: [{ ex: 'squat', reps: 10, secs: null, acc: 90, faults: { lean: 2 } }] });
a.addTest('chair', 12); a.addTest('chair', 15); a.addTest('chair', 9);
a.saveRoutine({ id: 'rabc', name: '내 것', rest: 20, items: [['squat', 10, 2]] });
a.set('level', 'easy');
const b = (await import('../js/store.js?2')).store;
assert.equal(b.profile.name, '시험'); assert.equal(b.grownUp, true); assert.deepEqual(b.body, [{ date: '2026-12-01', weight: 60.5, height: 165, waist: 70, pulse: null }]);
assert.equal(b.sessions[0].items[0].faults.lean, 2); assert.equal(b.tests[0].value, 15); assert.equal(b.routines[0].id, 'rabc'); assert.equal(b.settings.level, 'easy');
const saved = b.export();
assert.throws(() => b.import('{"hello":1}')); assert.throws(() => b.import('글자'));
b.import(JSON.stringify({ version: 1, profiles: [{ id: 'p1', name: '<b>x</b>', birthYear: 'abc' }, { id: '"><img', name: 'y' }], body: { p1: [{ date: 'x', weight: 5 }, { date: '2026-01-01', weight: 9999 }] } }));
assert.equal(b.profiles.length, 1); assert.equal(b.profile.birthYear, null); assert.equal(b.body.length, 0);
b.import(saved); assert.equal(b.profile.name, '시험'); b.removeProfile(); assert.equal(b.profile.name, '나'); assert.equal(b.body.length, 0);
assert.equal(b.addTest('chair', 12), 12); assert.equal(b.addTest('chair', 9), 12);
b.import(JSON.stringify({ version: 1, profiles: [{ id: 'p1', name: 'x' }], settings: { goalMin: 0, constructor: 'x' } })); assert.equal(b.settings.goalMin, 90);
b.import(JSON.stringify({ version: 1, profiles: [{ id: 'p1', name: 'x' }], body: { p1: [{ date: '2026-99-99', weight: 60 }, { date: '2026-02-28', weight: 60 }] }, settings: { level: 'zzz' }, routines: [{ id: 'r1', name: '빈 것', items: [] }] }));
assert.equal(b.body.length, 1); assert.equal(b.settings.level, 'normal'); assert.equal(b.routines.length, 0);
b.play(g => { g.xp += 50; g.stars.blanket1 = 3; g.claimed.push('d:2026-12-26:leg'); }); b.setHabit({ sleep: 7.5 }, '2026-12-26'); b.setHabit({ meals: { b: 2 } }, '2026-12-26'); b.setHabit({ water: 99 }, '2026-12-25'); b.startRaid({ room: 42 }); assert.ok(b.addRaid(30, 'ABCDEFGH')); assert.ok(!b.addRaid(30, 'ABCDEFGH'));
b.addSession({ ts: Date.now(), name: '성', total: 60, active: 40, kcal: null, stage: 'blanket1', wins: ['roll'], items: [{ ex: 'squat', reps: 12, secs: null, acc: 90, goal: 12, base: 12, faults: {} }] });
const c = (await import('../js/store.js?3')).store;
assert.deepEqual([c.game.xp, c.game.stars.blanket1, c.game.claimed.length, c.raid.points, c.raid.room, c.habit('2026-12-26').sleep, c.habit('2026-12-26').meals.b, c.habit('2026-12-25').water], [50, 3, 1, 30, 42, 7.5, 2, null]);
assert.deepEqual([c.sessions[0].wins[0], c.sessions[0].stage, c.sessions[0].items[0].goal], ['roll', 'blanket1', 12]);
b.import(JSON.stringify({ version: 1, profiles: [{ id: 'p1', name: 'x' }], game: { p1: { xp: 'a', stars: { '<b>': 1, blanket1: 9 }, wear: { hat: '"><x' }, claimed: ['<i>'] } }, raid: { room: 'x' } })); assert.deepEqual([b.game.xp, Object.keys(b.game.stars).length, b.game.wear.hat, b.game.claimed[0], b.raid], [0, 0, 'x', 'i', null]);
b.reset(); assert.equal(b.tests.length, 0); assert.equal(b.routines.length, 0);
// 소리: 예전 파일에서 '음성과 효과음'을 꺼 둔 사람은 계속 조용하게, 그 밖에는 처음 크기로
const kept = (settings, more) => { b.import(JSON.stringify({ version: 1, ...more, profiles: [{ id: 'p1', name: 'x' }], settings })); const { voice, effects, volume, music } = b.settings; return [voice, effects, volume, music]; };
assert.deepEqual(kept({ voice: false }), [false, 0, 0, 'auto']); assert.deepEqual(kept({ voice: false, music: 'dance' }), [false, 0, 1, 'dance']); assert.deepEqual(kept({ voice: false }, { sounds: 2 }), [false, 2, 1, 'auto']); assert.deepEqual(kept({ music: 'dance', effects: 1.5, volume: 9 }), [true, 2, 1, 'dance']); assert.deepEqual(kept({ music: 'off' }), [true, 2, 1, 'off']);
b.reset(); b.set('voice', false); const again = (await import('../js/store.js?4')).store; assert.deepEqual([again.settings.voice, again.settings.effects, again.settings.volume], [false, 2, 1]);      // 음성만 끄고 새로 고쳐도 효과음과 음악은 그대로
console.log('저장 시험 통과');
