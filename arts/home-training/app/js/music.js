// 배경음악 재생: 악보(songs.js)를 한 번 소리로 그려 두고 이음매 없이 되풀이한다. 동작 인식과 겹쳐도 느려지지 않는다.
// 운동 간격이 박자의 배수와 맞는지도 알려 준다.
import { store } from './store.js';
import { audioContext, musicOut, musicOn, tune, setKey } from './sound.js';
import { VOICES, DRUMS } from './synth.js';
import { songOf, keyOf, notesOf, secondsOf, INTRO } from './songs.js';

/** 설정에서 고르는 운동 음악 */
export const TRACKS = { auto: '지역마다 다르게', calm: '느긋한 산책', march: '수비대 행진', dance: '번개 댄스', mine: '내 노래', off: '음악 없이' };
let playing = null, want = null, song = null;       // want: { id, at } 듣고 싶은 곡, playing: 지금 나는 곡, song: { name, buffer } 고른 파일(이 창이 열려 있는 동안만)
export const songName = () => song?.name ?? '';

// ───────────── 악보를 소리로 ─────────────
const RATE = 32000, KEEP = 6, made = new Map();
/**
 * 곡 하나를 스테레오 두 줄로 그린다. 두 마디씩 따로 그려 겹쳐 놓는다(한꺼번에 그리면 음표 수백 개를 내내 들고 있어 몇 배 느리다).
 * 끝에 남은 울림은 처음에 겹쳐 되풀이해도 끊기지 않는다
 */
export async function draw(id) {
  const parts = id === 'intro' ? INTRO : [songOf(id)], loop = id !== 'intro', size = Math.round(parts.reduce((a, p) => a + secondsOf(p), 0) * RATE), tail = 2.5 * RATE;
  const out = new AudioBuffer({ numberOfChannels: 2, length: loop ? size : size + tail, sampleRate: RATE }), data = [0, 1].map(c => out.getChannelData(c));
  for (const part of parts) {
    const notes = notesOf(part), span = 480 / part.bpm, first = part.at ?? 0;
    for (let from = first, i = 0; i < notes.length; from += span) {
      const off = new OfflineAudioContext(2, Math.ceil((span + 2.5) * RATE), RATE), dry = off.createGain(), lanes = new Map(); dry.connect(off.destination);
      if (part.echo) { const d = off.createDelay(1), back = off.createGain(), wet = off.createGain(); d.delayTime.value = 45 / part.bpm; back.gain.value = 0.35; wet.gain.value = part.echo; dry.connect(wet).connect(d).connect(off.destination); d.connect(back).connect(d); }
      const lane = (pan, to) => { const k = pan + (to === dry ? 'e' : ''); if (!lanes.has(k)) { const p = off.createStereoPanner(); p.pan.value = pan; p.connect(to); lanes.set(k, p); } return lanes.get(k); };
      for (; i < notes.length && notes[i].t < from + span - 1e-6; i++) { const n = notes[i], t = Math.max(0, n.t - from); if (n.drum) DRUMS[n.drum](off, lane(n.pan, off.destination), t, n.v); else VOICES[n.voice](off, lane(n.pan, dry), t, n.f, n.d, n.v); }      // 북은 메아리 없이
      const got = await off.startRendering(), at = Math.round(from * RATE);
      for (const c of [0, 1]) { const g = got.getChannelData(c), d = data[c]; for (let k = 0; k < g.length; k++) { const j = loop ? (at + k) % size : at + k; if (j < d.length) d[j] += g[k]; } }
    }
  }
  let sum = 0;
  for (const d of data) for (let i = 0; i < d.length; i++) sum += d[i] * d[i];
  const gain = 0.14 / Math.sqrt(sum / (2 * out.length));                            // 곡마다 크기를 고르게 하고, 튀는 곳은 부드럽게 눌러 찢어지지 않게
  for (const d of data) for (let i = 0; i < d.length; i++) { const v = d[i] * gain, a = Math.abs(v); d[i] = a > 0.7 ? Math.sign(v) * (0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28)) : v; }
  return out;
}
function drawn(id) {
  let p = made.get(id); made.delete(id);
  p ??= draw(id).catch(e => { made.delete(id); throw e; }); made.set(id, p);
  if (made.size > KEEP) made.delete(made.keys().next().value);
  return p;
}
/** 곧 나올 곡을 하나씩 미리 그려 둔다 */
export async function prepare(ids) { if (musicOn()) for (const id of ids) await drawn(id).catch(() => {}); }

// ───────────── 재생 ─────────────
const FREE = ['map', 'intro'];                       // 운동 음악 고르기와 상관없이 언제나 제 곡이 나오는 곳
/** 장면 이름('map', 'intro', 'forest', 'boss:forest', 'rest:forest')을 설정에 맞는 곡 이름으로 */
export function pickSong(scene) {
  const { music } = store.settings;
  if (FREE.includes(scene) || music === 'auto') return scene;
  return music === 'off' ? null : music === 'mine' && !song ? 'march' : music;           // 새로 연 창에는 고른 노래가 없다
}
/** 장면에 맞는 곡을 튼다. 이미 나오고 있으면 그대로 둔다. at: 몇 초부터(이야기) */
export function startMusic(scene, { at = null } = {}) {
  const id = pickSong(scene); if (!id) return stopMusic();
  if (at === null && want?.id === id) return sync();
  want = { id, at, from: performance.now() }; fade(at === null ? 0.7 : 0.05); sync();
}
/** 소리를 켜고 끌 때마다 부른다: 들을 수 없으면 그리지도 틀지도 않는다 */
export async function sync() {
  tune(); if (!want || !musicOn()) { fade(0.15); return; }
  if (playing?.want === want) return;
  const mine = want, ctx = audioContext(); if (!ctx) return;
  let buffer; try { buffer = mine.id === 'mine' ? song.buffer : await drawn(mine.id); } catch { return; /* 음악 없이 진행 */ }
  if (want !== mine || playing?.want === mine || !musicOn()) return;
  const node = ctx.createBufferSource(), out = ctx.createGain(), t = ctx.currentTime; node.buffer = buffer; node.loop = mine.at === null; node.connect(out).connect(musicOut());
  const score = songOf(mine.id); setKey(score ? keyOf(score) : 0);
  const late = mine.at === null ? 0 : mine.at + (performance.now() - mine.from) / 1000; if (late >= buffer.duration) return;
  out.gain.setValueAtTime(0.0001, t); out.gain.linearRampToValueAtTime(1, t + (mine.at === null ? 0.5 : 0.08)); node.start(t, late);
  playing = { want: mine, node, out, len: 60 / (mine.id === 'mine' ? store.settings.bpm : score?.bpm ?? 100) };
}
function fade(seconds) {
  if (!playing) return; const { node, out } = playing, t = out.context.currentTime; playing = null;
  const v = out.gain.value; out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(v, t); out.gain.setTargetAtTime(0, t, seconds / 4); try { node.stop(t + seconds); } catch { /* 이미 멈춤 */ } node.onended = () => out.disconnect();
}
export function stopMusic(seconds = 0.4) { want = null; setKey(0); fade(seconds); }
/** 지금 틀려는 곡 이름 */
export const nowPlaying = () => want?.id ?? null;

/** 앞 회와의 간격(초)이 박자의 1~8배 가운데 하나와 맞는지. 카메라가 늦게 보여도 간격은 그대로라 판정할 수 있다 */
export function onBeat(gap, len = playing?.len) { if (!len || !gap) return false; const n = Math.round(gap / len); return n >= 1 && n <= 8 && Math.abs(gap - n * len) < Math.min(0.12, len * 0.18); }
/** 박자가 있는 음악이 실제로 들리고 있는지 */
export const hasBeat = () => !!playing && musicOn();

/** 노래 파일에서 빠르기(BPM)를 어림한다: 소리가 갑자기 커지는 때가 몇 초마다 되풀이되는지 본다 */
export function guessBpm(data, rate) {
  const hop = Math.round(rate / 100), n = Math.min(Math.floor(data.length / hop), 6000), rise = new Float32Array(n);
  let last = 0; for (let i = 0; i < n; i++) { let e = 0; for (let k = i * hop; k < (i + 1) * hop; k += 4) e += data[k] * data[k]; e = Math.log1p(e * 50); rise[i] = Math.max(0, e - last); last = e; }
  const mean = rise.reduce((a, b) => a + b, 0) / n; for (let i = 0; i < n; i++) rise[i] -= mean;
  const at = lag => { let s = 0; const lo = Math.floor(lag), k = lag - lo; for (let i = 0; i + lo + 1 < n; i++) s += rise[i] * (rise[i + lo] * (1 - k) + rise[i + lo + 1] * k); return s; };
  let best = 110, top = -Infinity;
  for (let bpm = 70; bpm <= 170; bpm++) { const lag = 6000 / bpm, s = (at(lag) + 0.5 * at(lag * 2) + 0.33 * at(lag * 3)) * Math.exp(-((Math.log2(bpm / 112) / 0.9) ** 2)); if (s > top) { top = s; best = bpm; } }
  return best;
}
export async function loadSong(file) {
  const ctx = audioContext(); if (!ctx) throw new Error('소리를 쓸 수 없음');
  const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
  song = { name: file.name.slice(0, 60), buffer }; const bpm = guessBpm(buffer.getChannelData(0), buffer.sampleRate);
  store.set('bpm', bpm); store.set('music', 'mine'); return bpm;
}
