// 박자 음악: 앱이 직접 만드는 세 곡과, 내 컴퓨터의 노래. 운동 간격이 박자의 배수와 맞는지도 알려 준다.
import { store } from './store.js';
import { audioContext } from './voice.js';

export const TRACKS = { off: { name: '음악 없음' }, calm: { name: '느긋한 산책', bpm: 84 }, march: { name: '수비대 행진', bpm: 104 }, dance: { name: '번개 댄스', bpm: 124 }, mine: { name: '내 노래' } };
let playing = null, song = null;             // song: { name, buffer, bpm } — 고른 파일은 이 창이 열려 있는 동안만 기억한다

export const bpmOf = kind => (kind === 'mine' ? store.settings.bpm : TRACKS[kind]?.bpm ?? 0);
export const songName = () => song?.name ?? '';

const SCALE = { calm: [0, 4, 7, 9, 12], march: [0, 4, 7, 12, 7], dance: [0, 3, 7, 10, 12] }, ROOTS = { calm: [196, 220, 174.6, 196], march: [196, 261.6, 220, 293.7], dance: [220, 174.6, 261.6, 196] };
function beat(ctx, out, kind, n, at, len) {
  const tone = (f, t, dur, vol, type) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.03); return o; };
  const root = ROOTS[kind][Math.floor(n / 8) % 4], s = SCALE[kind], note = i => root * 2 ** (s[i % s.length] / 12);
  tone(150, at, 0.16, n % 4 === 0 ? 0.5 : 0.3, 'sine').frequency.exponentialRampToValueAtTime(45, at + 0.13);       // 북
  tone(root / 2, at, len * 0.8, 0.16, 'triangle');
  tone(note(n * 2 + (n % 3)) * 2, at, len * 0.45, 0.07, kind === 'dance' ? 'square' : 'triangle');
  tone(note(n * 2 + 3) * 2, at + len / 2, len * 0.4, 0.05, 'triangle');
  if (kind !== 'calm') tone(6000 + (n % 2) * 1500, at + len / 2, 0.03, 0.03, 'square');
}

export function startMusic(kind = store.settings.music) {
  stopMusic(); const ctx = audioContext(); if (kind === 'mine' && !song) kind = 'march';          // 새로 연 창에는 고른 노래가 없다
  if (!ctx || kind === 'off') return;
  const out = ctx.createGain(); out.gain.value = 0.5; out.connect(ctx.destination);
  const p = (playing = { kind, out, len: 60 / bpmOf(kind), hold: false });
  if (kind === 'mine') { const s = (p.node = ctx.createBufferSource()); s.buffer = song.buffer; s.loop = true; s.connect(out); s.start(); return; }
  let n = 0, next = ctx.currentTime + 0.08;
  p.timer = setInterval(() => { if (next < ctx.currentTime - 1) next = ctx.currentTime + 0.05; while (next < ctx.currentTime + 0.35) { beat(ctx, out, kind, n++, next, p.len); next += p.len; } }, 90);
}
export function stopMusic() { if (!playing) return; clearInterval(playing.timer); try { playing.node?.stop(); } catch { /* 이미 멈춤 */ } playing.out.disconnect(); playing = null; }
export const quiet = on => { if (playing) playing.out.gain.value = on ? 0.12 : 0.5; };

/** 앞 회와의 간격(초)이 박자의 1~8배 가운데 하나와 맞는지. 카메라가 늦게 보여도 간격은 그대로라 판정할 수 있다 */
export function onBeat(gap, len = playing?.len) { if (!len || !gap) return false; const n = Math.round(gap / len); return n >= 1 && n <= 8 && Math.abs(gap - n * len) < Math.min(0.16, len * 0.24); }
export const hasBeat = () => !!playing;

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
