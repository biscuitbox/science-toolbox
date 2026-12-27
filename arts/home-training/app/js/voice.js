// 음성 안내(브라우저 음성 합성). 말하는 동안 음악을 줄인다
import { store } from './store.js';
import { duck, silenced } from './sound.js';

let voice = null, lastTip = 0, turn = 0, timer = 0;
const synth = window.speechSynthesis;
function pick() {
  const ko = synth?.getVoices().filter(v => v.lang.replace('_', '-').startsWith('ko')) ?? [];
  voice = ko.find(v => /natural|online/i.test(v.name)) ?? ko.find(v => /google/i.test(v.name)) ?? ko[0] ?? null;
}
if (synth) { pick(); synth.addEventListener?.('voiceschanged', pick); }

/** level: 'count'(횟수, 밀리면 버림) · 'tip'(교정, 4초에 한 번) · 'main'(꼭 읽음). force: 음성을 꺼 두었어도 읽는다(방금 소리 단추를 누른 때) */
export function say(text, level = 'main', force = false) {
  const s = store.settings;
  if (!synth || ((!s.voice || silenced()) && !force) || (level === 'count' && !s.countVoice)) return;
  const now = performance.now();
  if (level === 'tip') { if (now - lastTip < 4000) return; lastTip = now; }
  if (level === 'count' && now - lastTip < 1500) return;      // 교정 문장을 끊지 않는다
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text), mine = ++turn, over = () => { if (mine === turn) { clearTimeout(timer); duck(1); } };
  u.lang = 'ko-KR'; if (voice) u.voice = voice;
  u.rate = level === 'count' ? 1.25 : 1.05;
  // 끝났다는 신호가 안 오는 브라우저가 있어 글자 수로도 어림해 되돌린다
  duck(level === 'count' ? 0.65 : 0.35); u.onend = u.onerror = over; clearTimeout(timer); timer = setTimeout(over, 1200 + text.length * 190);
  synth.speak(u);
}
export const hush = () => { turn++; clearTimeout(timer); duck(1); synth?.cancel(); };

const ONES = ['', '하나', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉'], TENS = ['', '열', '스물', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔'];
export const countWord = n => (n > 0 && n < 100 ? TENS[Math.floor(n / 10)] + ONES[n % 10] : String(n));
