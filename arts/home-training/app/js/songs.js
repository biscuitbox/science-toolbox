// 배경음악 악보: 모두 이 앱을 위해 새로 지은 가락. 곡을 소리로 바꾸어 재생하는 일은 music.js가 한다.
//
// 가락(mel)은 한 마디가 글자 8개(8분음표 8개). 1~7은 음계의 도~시, 8 9 a b c는 높은 도~솔, x y z는 낮은 솔·라·시,
// -는 앞 음을 늘이고 .은 쉰다. 모든 곡이 "135-658-"(각도기가 펴지는 가락)를 나누어 가진다.
// chords는 마디마다 화음의 밑음(음계의 몇 번째 음인지), bass는 화음의 1·3·5·8음, arp의 숫자는 화음의 0·1·2번째 음.
// 북(drums)은 x가 세게, o가 여리게.
import { hz } from './synth.js';
import { STORY } from './game/data.js';

const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10], SAND = [0, 1, 4, 5, 7, 8, 10];
const bars = s => s.trim().split(/\s+/);

export const SONGS = {
  // 지도: 북 없이 산뜻하게
  map: { bpm: 92, root: 72, scale: MAJOR, voice: 'marimba', chords: '1 6 4 5 1 6 4 1 4 5 3 6 4 5 1 5', bass: '1.5.8.5.', bassVoice: 'bass', arp: ['marimba', '.0.1.2.1', 0.06], pad: 0.035, drums: { shake: '..o...o.' },
    mel: bars('135-658- 8-a-9-8- 6-8-654- 5-7-9--- 135-658- a-8-6--- 4-6-8-6- 5-3-1--- 654-6-8- 765-7-9- a-9-7-5- 6---8--- 6-4-6-8- 7-5-7-9- a-8-5-3- 2-5-7---') },
  // 이불 들판: 솜처럼 둥글고 포근하게
  blanket: { bpm: 88, root: 65, scale: MAJOR, voice: 'round', chords: '1 4 1 5 1 4 5 1 6 4 1 5 6 4 5 1', bass: '1...5.1.', arp: ['marimba', '..0.1.2.', 0.055], pad: 0.05, drums: { puff: 'x...x...', shake: '..o...oo' },
    mel: bars('135-658- 6---4--- 5-3-1-3- 2---5--- 135-658- 8-6-4-6- 5-4-2-z- 1------- 8--68-a- 8-6-4--- 5--35-8- 9-7-5--- a-8-6-8- 6-8-6-4- 5-6-7-9- 8---5---') },
  // 구부정 숲: 피리와 나무토막이 통통
  forest: { bpm: 96, root: 67, scale: MAJOR, voice: 'flute', swing: 0.14, chords: '1 1 4 5 1 1 5 1 2 5 1 6 2 5 1 5', bass: '1.5.1.5.', arp: ['pluck', '.012.012', 0.05], drums: { puff: 'x...x...', wood: '..x...xo', shake: 'o.o.o.o.' },
    mel: bars('135-653- 1.3.5.8. 6.6.8.6. 5.4.2.z. 135-658- 8.5.6.5. 4.2.z.2. 1---1.1. 2.4.6-4- 7.6.5-2- 3.5.8-5- 6.8.a-8- 6.4.2-4- 5.6.7-9- 8.5.3.5. 2.5.7-5-') },
  // 삐걱 동굴: 유리종과 메아리
  cave: { bpm: 100, root: 62, scale: MINOR, voice: 'bell', echo: 0.32, chords: '1 7 6 5 1 7 5 1 4 1 4 5 6 7 1 5', bass: '1..1..5.', arp: ['pluck', '0.2.1.2.', 0.045], drums: { kick: 'x..o....', wood: '....x..o', hat: '..o...o.' },
    mel: bars('135-658- 7---4--- 8-6-3-6- 5---2.5. 135-658- 9-7-4-7- 5-2-7-5- 1---..1. 4.6.8-6- 5.3.1-3- 6.8.b-8- 9-7-5--- a.8.6.8. 9.7.4.7. 8.5.3.5. 2---7---') },
  // 소파 사막: 뜯는 줄과 손북, 느긋한 흔들림
  desert: { bpm: 108, root: 62, scale: SAND, voice: 'pluck', echo: 0.16, chords: '1 1 2 1 1 7 2 1 4 1 4 2 4 7 2 1', bass: '1..51.5.', arp: ['pluck', '..2...1.', 0.04], drums: { boom: 'x.....x.', hand: '..xo.x.o', shake: 'o.o.o.o.' },
    mel: bars('135-658- 8-7-6-5- 6-4-2-4- 3---1--- 135-658- 9-7-4-7- 6-5-4-2- 1---5.5. 4.6.8-6- 5.4.3-1- 8.6.4-6- 6.4.2--- 8.9.8.6. 7.9.b-9- 6.4.2.4. 3-1-5---') },
  // 번개 봉우리: 달리는 저음
  peak: { bpm: 120, root: 64, scale: MINOR, voice: 'lead', echo: 0.14, chords: '1 6 3 7 1 6 7 1 4 1 4 5 6 7 1 7', bass: '11181118', bassVoice: 'drive', arp: ['pluck', '0.1.2.1.', 0.04], drums: { kick: 'x...x...', snare: '..x...x.', hat: 'o.oo.ooo' },
    mel: bars('135-658- 8.8.6.3. 5.7.a--- 9.7.4.7. 135-658- a.8.6.8. 9.9.b.9. 8---8.8. 8-6-4-6- 5-3-1-3- b-8-6-8- 9---7--- 8.a.8.6. 9.b.9.7. 8.5.8.a. 9-7-4---') },
  // 대장: 그 지역의 으뜸음에서 8 빠르게(songOf). 가락을 두 배 길이로
  boss: { bpm: 112, root: 60, scale: MINOR, voice: 'brass', chords: '1 1 6 1 4 4 5 5 1 7 6 5 4 5 1 1', bass: '1.11.151', bassVoice: 'drive', arp: ['pluck', '0101.202', 0.045], drums: { boom: 'x..x..x.', snare: '....x..o', hat: '..o...oo' },
    mel: bars('1---3--- 5------. 6---3--- 8------- 8---6--- 4---6-4- 5---7--- 9---5--- 1.1.3.5. 7.7.4.2. 6.6.8.6. 5.2.5.7. 8---4--- 7---2--- 135-658- 8---1---') },
  // 쉬는 시간: 종과 부드러운 화음만. 숨 고르기
  rest: { bpm: 80, root: 72, scale: MAJOR, voice: 'bell', echo: 0.25, chords: '1 6 4 5 1 6 4 1', bass: '1.......', pad: 0.075, drums: {},
    mel: bars('1---5--- 3---8--- 6---4--- 2---5--- 5---8--- a---6--- 8---6--- 135-658-') },

  // 설정에서 고르는 세 곡
  calm: { bpm: 84, root: 67, scale: MAJOR, voice: 'flute', chords: '1 3 4 1 4 1 2 5 6 3 4 1 4 5 1 1', bass: '1...5...', arp: ['marimba', '0.1.2.1.', 0.055], pad: 0.035, drums: { puff: 'x...o...', shake: '..o...o.' },
    mel: bars('5-3-1-3- 5---7--- 6-8-6--- 5-3----- 4-6-8-6- 5---3--- 2-4-6-4- 5------- 8-6-3-6- 7-5-3--- 4-6-4--- 3-5-3--- 6-8-6-4- 5-7-9-7- 135-658- 8-------') },
  march: { bpm: 104, root: 60, scale: MAJOR, voice: 'brass', chords: '1 1 5 5 4 1 5 1 4 4 1 1 2 5 1 5', bass: '1.5.1.5.', arp: ['flute', '..0...2.', 0.05], drums: { kick: 'x...x...', snare: '..x...xo', hat: 'o.o.o.o.' },
    mel: bars('1.1-3.5. 8.8-5.3. 2.2-5.7. 9.7-5... 6.6-8.6. 5.5-3.1. 2.4-7.2. 1---1... 4.6-8.6. 6-4-6--- 3.5-8.5. 5-3-5--- 2.4-6.4. 5.7-9.7. 135-658- 9.7-5...') },
  dance: { bpm: 124, root: 69, scale: MINOR, voice: 'lead', echo: 0.18, chords: '1 6 3 7 1 6 3 7 4 1 6 7 4 1 6 5', bass: '.1.1.1.8', bassVoice: 'drive', arp: ['pluck', '0.1.2.1.', 0.045], drums: { kick: 'x.x.x.x.', snare: '..x...x.', hat: '.x.x.x.x' },
    mel: bars('1.35.3.5 6.38.6.8 7.57.5.3 4.79.7.4 1.35.3.8 a.86.8.6 7.5a.7.5 9.7b.9.7 8-6-4.6. 5-3-1.3. a-8-6.8. 9-7-4.7. b.8.6.8. a.8.5.8. 135-658- 9.7.5---') },
};

/** 이 곡과 같은 음을 쓰는 장조가 다장조에서 몇 반음 떨어졌는지(-6~5). 효과음의 조를 맞출 때 쓴다 */
export const keyOf = song => (song.root + { [MAJOR]: 0, [MINOR]: 3, [SAND]: 8 }[song.scale] + 6) % 12 - 6;

/** 지역 이름으로 곡을 고친다: 'boss:cave'는 동굴의 으뜸음에서 조금 빠르게, 'rest:cave'는 같은 음에서 느리게 */
export function songOf(id) {
  const [kind, area] = id.split(':'), song = SONGS[kind], home = SONGS[area];
  if (!song || !home) return song;
  const key = ((home.root - song.root + 6) % 12 + 12) % 12 - 6;              // 가장 가까운 쪽으로 옮긴다
  return { ...song, root: song.root + key, ...(kind === 'boss' && { bpm: home.bpm + 8 }) };
}

// ───────────── 이야기: 여섯 장면의 길이에 마디를 맞춘다(data.js의 STORY.lengths) ─────────────
const KING = { root: 60, scale: MINOR, voice: 'brass', bass: '1...1...', drums: { boom: 'x...o...' } };
export const INTRO = [
  { ...SONGS.map, mel: bars('135-658- 8-a-8-5-'), chords: '1 1', pad: 0.05 },
  { ...KING, mel: bars('1------- 2---z---'), chords: '1 5', pad: 0.07 },
  { root: 72, scale: MINOR, voice: 'bell', echo: 0.3, mel: bars('8.5.3.1.'), chords: '6', bass: '1-------', pad: 0.035, drums: {} },
  { ...KING, voice: 'pluck', mel: bars('1.1.3.1. 5.4.2.z.'), chords: '1 5', bass: '1.1.5.5.', drums: { boom: 'x.x.x.x.', wood: '.o.o.o.o' } },
  { ...SONGS.peak, root: 60, scale: MAJOR, echo: 0, mel: bars('135-658- 6-8-6-4- 5-7-9-7- 8---5---'), chords: '1 4 5 1' },
  { ...SONGS.march, mel: bars('135-658- 8-------'), chords: '1 1', arp: ['marimba', '0.1.2.1.', 0.06], pad: 0.06, drums: { kick: 'x...x...', snare: '..x...x.', hat: 'o.o.o.o.' }, last: true },
].map((s, i) => ({ ...s, bpm: (s.mel.length * 240) / STORY.lengths[i], at: STORY.lengths.slice(0, i).reduce((a, b) => a + b, 0) }));

// ───────────── 악보 → 음표 목록 ─────────────
const STEP = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 7, 9: 8, a: 9, b: 10, c: 11, x: -3, y: -2, z: -1 };
const pitch = (song, step) => song.root + song.scale[((step % 7) + 7) % 7] + 12 * Math.floor(step / 7);
export const secondsOf = song => (song.mel.length * 240) / song.bpm;
/** [{ t, voice 또는 drum, f, d, v, pan }] : 시각과 길이는 초 */
export function notesOf(song) {
  const out = [], half = 30 / song.bpm, chords = song.chords.split(' ').map(n => +n - 1), start = song.at ?? 0, last = song.mel.length - 1;
  const when = (bar, i) => start + (bar * 8 + i + (i % 2 ? song.swing ?? 0 : 0)) * half;
  /** 한 마디 글자에서 [자리, 글자, 길이]를 꺼낸다 */
  const read = (line, fn) => { for (let i = 0; i < 8; i++) if (line[i] !== '.' && line[i] !== '-') { let n = 1; while (line[i + n] === '-') n++; fn(i, line[i], n * half); } };
  song.mel.forEach((line, bar) => {
    const root = chords[bar], full = bar >= 8;                              // 뒤쪽 여덟 마디는 화음과 북이 더 두껍다
    read(line, (i, k, d) => out.push({ t: when(bar, i), voice: song.voice, f: hz(pitch(song, STEP[k])), d, v: i % 4 === 0 ? 0.2 : 0.165, pan: 0 }));
    if (!(song.last && bar === last)) read(song.bass, (i, k, d) => { const m = pitch(song, root + STEP[k]) - 24; out.push({ t: when(bar, i), voice: song.bassVoice ?? 'bass', f: hz(m > 52 ? m - 12 : m < 33 ? m + 12 : m), d, v: 0.2, pan: 0 }); });
    if (song.arp) { const [voice, line2, v] = song.arp; read(line2, (i, k, d) => out.push({ t: when(bar, i), voice, f: hz(pitch(song, root + 2 * k) - (root > 3 ? 12 : 0)), d, v: full ? v * 1.35 : v, pan: i % 4 < 2 ? -0.35 : 0.35 })); }
    if (song.pad) [0, 2, 4].forEach((n, i) => out.push({ t: when(bar, 0), voice: 'pad', f: hz(pitch(song, root + n) - (song.root + song.scale[root % 7] > 70 ? 12 : 0)), d: half * 8, v: song.pad, pan: (i - 1) * 0.3 }));
    for (const [drum, pat] of Object.entries(song.drums)) [...pat].forEach((x, i) => { if (x !== '.') out.push({ t: when(bar, i), drum, v: (x === 'x' ? 1 : 0.5) * (LOUD[drum] ?? 0.1), pan: PAN[drum] ?? 0 }); });
    if (bar % 8 === 7 && Object.keys(song.drums).length > 1) [5, 6, 7].forEach((i, n) => out.push({ t: when(bar, i), drum: FILL[Object.keys(song.drums)[0]] ?? 'hand', v: 0.1 + n * 0.04, pan: (n - 1) * 0.3 }));   // 여덟째 마디의 채움
  });
  return out.sort((a, b) => a.t - b.t);
}
const LOUD = { kick: 0.42, puff: 0.4, boom: 0.42, snare: 0.2, hat: 0.05, shake: 0.06, wood: 0.11, hand: 0.2 }, PAN = { hat: 0.25, shake: -0.25, wood: 0.3, hand: -0.2 }, FILL = { kick: 'snare', puff: 'wood', boom: 'hand' };
