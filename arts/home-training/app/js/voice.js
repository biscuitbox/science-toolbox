// 음성 안내(브라우저 음성 합성)와 효과음
import { store } from './store.js';

let voice = null, audio = null, lastTip = 0;
const synth = window.speechSynthesis;
function pick() {
  const ko = synth?.getVoices().filter(v => v.lang.replace('_', '-').startsWith('ko')) ?? [];
  voice = ko.find(v => /natural|online/i.test(v.name)) ?? ko.find(v => /google/i.test(v.name)) ?? ko[0] ?? null;
}
if (synth) { pick(); synth.addEventListener?.('voiceschanged', pick); }

/** level: 'count'(횟수, 밀리면 버림) · 'tip'(교정, 4초에 한 번) · 'main'(꼭 읽음). force: 음성을 꺼 두었어도 읽는다(방금 소리 단추를 누른 때) */
export function say(text, level = 'main', force = false) {
  const s = store.settings;
  if (!synth || (!s.voice && !force) || (level === 'count' && !s.countVoice)) return;
  const now = performance.now();
  if (level === 'tip') { if (now - lastTip < 4000) return; lastTip = now; }
  if (level === 'count' && now - lastTip < 1500) return;      // 교정 문장을 끊지 않는다
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'ko-KR'; if (voice) u.voice = voice;
  u.rate = level === 'count' ? 1.25 : 1.05;
  synth.speak(u);
}
export const hush = () => synth?.cancel();

export function unlockAudio() { try { audio ??= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch { /* 소리 없이 진행 */ } }
export const audioContext = () => { unlockAudio(); return audio; };
export function beep(kind = 'rep') {
  if (!audio || !store.settings.voice) return;
  const notes = { rep: [[880, 0, 0.09]], tick: [[520, 0, 0.08]], go: [[784, 0, 0.12], [1047, 0.12, 0.22]], miss: [[300, 0, 0.12]], shot: [[660, 0, 0.05], [990, 0.05, 0.06]], bump: [[180, 0, 0.2], [140, 0.12, 0.22]], build: [[523, 0, 0.09], [659, 0.09, 0.09], [784, 0.18, 0.18]], win: [[523, 0, 0.12], [659, 0.12, 0.12], [784, 0.24, 0.12], [1047, 0.36, 0.4]], done: [[659, 0, 0.12], [784, 0.12, 0.12], [1047, 0.24, 0.3]] }[kind];
  for (const [f, at, len] of notes) {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
    o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len + 0.02);
  }
}
const ONES = ['', '하나', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉'], TENS = ['', '열', '스물', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔'];
export const countWord = n => (n > 0 && n < 100 ? TENS[Math.floor(n / 10)] + ONES[n % 10] : String(n));
