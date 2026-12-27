// 악보 검사: node arts/home-training/app/test/sound.test.mjs
//  마디 수와 글자, 센박의 음이 화음에 맞는지(각도기 가락의 '라'는 일부러 스치는 음), 음 높이와 시각이 알맞은지, 장면마다 틀 곡이 있는지
globalThis.localStorage = { getItem: () => null, setItem() {} };
import assert from 'node:assert/strict';
import { SONGS, INTRO, songOf, notesOf, secondsOf } from '../js/songs.js';
import { VOICES, DRUMS } from '../js/synth.js';
import { AREAS, STORY } from '../js/game/data.js';

const STEP = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 7, 9: 8, a: 9, b: 10, c: 11, x: -3, y: -2, z: -1 };
function check(name, song) {
  const chords = song.chords.split(' ').map(n => +n - 1); assert.equal(chords.length, song.mel.length, `${name}: 화음과 가락의 마디 수`);
  for (const line of [...song.mel, song.bass, song.arp?.[1] ?? '........', ...Object.values(song.drums)]) assert.equal(line.length, 8, `${name}: "${line}"은 글자 8개여야 한다`);
  let strong = 0, fit = 0;
  song.mel.forEach((line, bar) => { assert.match(line, /^[1-9abcxyz.-]+$/, name); for (const i of line === '135-658-' ? [0] : [0, 4]) if (line[i] in STEP) { strong++; if ([0, 2, 4].includes((((STEP[line[i]] - chords[bar]) % 7) + 7) % 7)) fit++; } });
  assert.ok(fit / strong >= 0.85, `${name}: 센박의 음이 화음에 덜 맞음 ${fit}/${strong}`);
  const notes = notesOf(song), start = song.at ?? 0, end = start + secondsOf(song); assert.ok(notes.length >= 6);
  for (const n of notes) { assert.ok(n.t >= start - 1e-6 && n.t < end, `${name}: 시각 ${n.t}`); assert.ok(n.drum ? n.drum in DRUMS : n.voice in VOICES, `${name}: 악기 ${n.drum ?? n.voice}`); if (n.f) assert.ok(n.f > 50 && n.f < 2400, `${name}: ${n.voice} ${n.f.toFixed(0)}Hz`); assert.ok(n.v > 0 && n.v < 0.6); }
}
for (const [name, song] of Object.entries(SONGS)) { check(name, song); assert.ok(song.bpm >= 80 && song.bpm <= 130, name); }
for (const a of AREAS) for (const id of [a.id, `boss:${a.id}`, `rest:${a.id}`]) { assert.ok(songOf(id), id); check(id, songOf(id)); }
INTRO.forEach((s, i) => check(`이야기 ${i + 1}`, s));
assert.ok(Math.abs(INTRO.reduce((a, s) => a + secondsOf(s), 0) - STORY.lengths.reduce((a, b) => a + b, 0)) < 1e-6, '이야기 음악과 그림의 길이');
assert.ok(Object.values(SONGS).filter(s => s.mel.includes('135-658-')).length >= 9, '함께 쓰는 가락');
// 코드에서 부르는 효과음이 모두 있는지(이야기의 장면 소리까지)
globalThis.window = globalThis; globalThis.matchMedia = () => ({ matches: false }); globalThis.document = { addEventListener() {} };
const { readdirSync, readFileSync } = await import('node:fs'), { SOUNDS } = await import('../js/sound.js'), { CUE_SOUNDS } = await import('../js/game/intro.js'), used = new Set(CUE_SOUNDS.map(([, k]) => k));
for (const dir of ['../js/', '../js/game/']) for (const f of readdirSync(new URL(dir, import.meta.url)).filter(f => f.endsWith('.js'))) for (const [call] of readFileSync(new URL(dir + f, import.meta.url), 'utf8').matchAll(/\bplay\([^)]*\)/g)) for (const [, k] of call.matchAll(/[?:(]\s*'(\w+)'/g)) used.add(k);
assert.ok(used.size > 25); for (const k of [...used, 'cardio', 'leg', 'core', 'arm', 'flex']) assert.ok(k in SOUNDS, `효과음 ${k}이 없다`);
console.log('악보와 효과음 시험 통과');
