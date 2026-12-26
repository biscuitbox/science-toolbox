// 게임 규칙: 화면 없이 계산만 한다(node로 시험할 수 있다).
import { SKILLS, MONSTERS, QUESTS, STAGES, AREAS } from './data.js';
import { byId } from '../exercises.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** 목표의 얼마나 했는지 */
const didOf = (it, ex) => (it.reps ?? it.secs ?? 0) / (it.goal || ex.amount) / (ex.sides === 'each' ? 2 : 1), HELPED = 0.55;

// ───────────── 자동 난이도: 지난 기록에 맞춘 목표 ─────────────
/**
 * 최근 세트들을 보고 다음 목표를 정한다.
 *  두 번 이어서 목표를 다 하고 정확도 85% 이상 → 10% 올림
 *  목표의 70%도 못 했거나 정확도가 60%보다 낮음 → 15% 내림
 *  거의 안 하고 넘긴 세트(20% 미만, 끝까지 애쓴 late는 뺌)와, 남의 도움으로 일찍 끝난 세트(55% 미만)는 보지 않는다
 * 기본의 절반~두 배 사이에서만 움직이고, 한 번에 한 걸음씩만 바뀐다.
 * sessions: 오래된 것부터. 돌려주는 값: { amount, from, why: 'up' | 'down' | null }
 */
export function fitAmount(id, sessions, base = byId[id].amount) {
  const ex = byId[id], step = ex.unit === 'hold' ? 5 : 1, lo = Math.max(step, Math.round(base * 0.5)), hi = Math.round(base * 2);
  let amount = base, from = base, why = null, good = 0;
  for (const s of sessions) for (const it of s.items) {
    if (it.ex !== id || !it.goal) continue;
    const scale = base / (it.base || base);                      // 다른 루틴에서 다른 기본 횟수로 한 것도 같은 비율로 본다
    const goal = it.goal * scale, did = didOf(it, ex), part = it.done ? 1 : did, acc = it.acc ?? 100;
    if (!it.late && did < (it.done ? HELPED : 0.2)) continue;
    from = amount = clamp(Math.round(goal), lo, hi); why = null;
    if (part >= 0.98 && acc >= 85) { if (++good >= 2) { good = 0; amount = Math.max(amount + step, Math.round(amount * 1.1)); why = 'up'; } }
    else { good = 0; if (part < 0.7 || acc < 60) { amount = Math.min(amount - step, Math.round(amount * 0.85)); why = 'down'; } }
    if (step > 1) amount = Math.round(amount / step) * step;
    amount = clamp(amount, lo, hi); if (amount === from) why = null;
  }
  return { amount, from, why };
}

// ───────────── 디펜스 ─────────────
/** 물결 전체 체력. 한 사람이 목표를 다 하면 100쯤의 힘이 나온다 */
export const waveHp = (wave, i) => (wave.boss ? 94 * wave.sets : 99) + i * 7;
/** 한 회(또는 1초)의 힘. goal을 다 하면 100이 되게 나눈다. 바르게 할수록 세고, 너무 빠르게 하면 약하다 */
export const power = ({ goal, score = 80, beat = false, level = 1 }) => (100 / goal) * (score >= 95 ? 1.15 : score >= 75 ? 1 : 0.75) * (beat ? 1.1 : 1) * (1 + Math.min(level - 1, 20) * 0.005);
/** 한 세트에 걸리는 시간(초) 어림. 몬스터가 걸어오는 빠르기를 여기에 맞춘다 */
export const setSeconds = (id, goal) => { const ex = byId[id]; return ex.unit === 'hold' ? goal * (ex.sides === 'each' ? 2 : 1) + 6 : goal * (ex.minRep ? 1.5 : 3); };

/** 다음에 고를 기술 둘. 하나는 되도록 약점, 다른 하나는 다른 묶음. 바닥 동작이 둘 다 나오지는 않는다 */
export function offer({ foes, level, used = [], quiet = false, floor = true, bottle = false, front = false, random = Math.random }) {
  const ok = Object.entries(SKILLS).filter(([id, s]) => s.level <= level && !(quiet && !byId[id].quiet) && !(byId[id].floor && !floor) && !(byId[id].bottle && !bottle) && !(front && (byId[id].view !== 'front' || byId[id].floor)))
    .map(([id, s]) => ({ id, ...s, floor: !!byId[id].floor, order: used.lastIndexOf(id) + random() }));      // 오래 안 쓴 것부터
  ok.sort((a, b) => a.order - b.order);
  const count = {}; for (const f of foes) { const g = MONSTERS[f].weak; count[g] = (count[g] ?? 0) + 1; }
  const target = Object.keys(count).sort((a, b) => count[b] - count[a])[0], weak = ok.filter(s => s.group === target), first = weak[0] ?? ok[0];
  const rest = ok.filter(s => s.id !== first.id && !(s.floor && first.floor));
  const second = rest.find(s => s.group !== first.group) ?? rest[0] ?? first;
  return random() < 0.5 ? [first.id, second.id] : [second.id, first.id];
}

/** 별 세 개: 끝까지 지키면 하나, 평균 정확도 80% 이상이면 하나, 성문이 한 번도 열리지 않으면 하나 */
export const starsOf = ({ acc, falls }) => 1 + (acc >= 80 ? 1 : 0) + (falls ? 0 : 1);

// ───────────── 레벨 ─────────────
export const LEVEL_MAX = 30;
const need = lv => 40 + lv * 20;                    // 다음 레벨까지 드는 경험치
export function levelOf(xp) {
  let level = 1, left = Math.max(0, Math.floor(xp));
  while (level < LEVEL_MAX && left >= need(level)) left -= need(level++);
  return { level, into: left, need: need(level) };
}
/** 세트 하나의 경험치: 한 만큼(목표의 최대 1.2배까지) × 정확도. done은 목표 전에 물결을 다 막아 일찍 끝난 세트 */
export const xpOfItem = it => { const ex = byId[it.ex]; if (!ex) return 0; const did = didOf(it, ex), part = it.done && did >= HELPED ? Math.max(1, Math.min(did, 1.2)) : clamp(did, 0, 1.2); return Math.round(10 * part * (0.5 + (it.acc ?? 80) / 200)); };
export const xpOf = items => items.reduce((a, it) => a + xpOfItem(it), 0);

export const isOpen = (stage, stars) => { const i = STAGES.findIndex(s => s.id === stage.id); return i === 0 || !!stars[STAGES[i - 1].id]; };
export const piecesOf = stars => AREAS.filter(a => stars[`${a.id}4`]).length;

// ───────────── 퀘스트 ─────────────
const dateKey = ts => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** 하루 동안 한 것을 모은다 */
export function dayOf(date, sessions, habit) {
  const d = { reps: { cardio: 0, leg: 0, core: 0, arm: 0, flex: 0 }, stretch: 0, wins: 0, good: 0, total: 0, kinds: 0, habits: 0 }, kinds = new Set();
  for (const s of sessions) if (dateKey(s.ts) === date) {
    d.total += s.total; d.wins += s.wins?.length ?? 0;
    for (const it of s.items) {
      const ex = byId[it.ex]; if (!ex) continue;
      kinds.add(it.ex); if ((it.acc ?? 0) >= 85) d.good++;
      const g = SKILLS[it.ex]?.group ?? { stretch: 'flex', cardio: 'cardio', strength: ex.work.includes('arm') || ex.work.includes('upperArm') ? 'arm' : 'leg' }[ex.cat];
      if (it.reps) d.reps[g] += it.reps;
      if (ex.cat === 'stretch' && it.secs) d.stretch += it.secs;
    }
  }
  d.kinds = kinds.size;
  if (habit) d.habits = (habit.sleep !== null ? 1 : 0) + (habit.water !== null ? 1 : 0) + (Object.values(habit.meals).some(v => v !== null) ? 1 : 0);
  return d;
}
/** 날짜로 정해지는 오늘의 퀘스트 셋. 하나는 늘 '적기' */
export function questsOf(date) {
  let h = 2166136261; for (const c of date) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const pool = QUESTS.filter(q => q.id !== 'habit'), out = [];
  while (out.length < 2) { h = (Math.imul(h, 1103515245) + 12345) >>> 0; out.push(...pool.splice((h >>> 8) % pool.length, 1)); }
  return [...out, QUESTS.find(q => q.id === 'habit')];
}
/** 이번 주(월요일부터) 요약. restDays는 처음 운동한 날 뒤로 지나간 날 중 쉰 날 */
export function weekOf(now, sessions) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)), days = new Set(), strong = new Set(), today = dateKey(+now), first = sessions.length ? dateKey(Math.min(...sessions.map(s => s.ts))) : today;
  for (const s of sessions) if (s.ts >= +start && s.ts <= +now) { days.add(dateKey(s.ts)); if (s.items.some(i => byId[i.ex]?.cat === 'strength')) strong.add(dateKey(s.ts)); }
  let rest = 0; for (let i = 0; i < 7; i++) { const k = dateKey(+new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)); if (k >= today) break; if (k > first && !days.has(k)) rest++; }
  return { key: dateKey(+start), days: days.size, strengthDays: strong.size, restDays: days.size ? rest : 0 };
}

// ───────────── 학급 토벌: 결과 코드 ─────────────
// 이름도 서버도 없이, 한 사람이 보탠 힘만 여덟 글자로 바꿔 선생님 화면에 넣는다.
const ABC = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';          // 헷갈리는 0·O, 1·I·L을 뺀 31자
const RAID_MAX = 9999, SALT = 7919;
const sum = (n, room) => { let h = room * 131 + SALT; for (let v = n; v > 0; v = Math.floor(v / 31)) h = (h * 33 + (v % 31)) % 961; return h; };
/** 방 번호(두 자리 숫자)와 힘(0~9999) → 코드. pick은 같은 결과를 두 번 넣지 않게 구별하는 수 */
export function makeCode(room, points, pick = Math.floor(Math.random() * 80000)) {
  const body = clamp(Math.round(points), 0, RAID_MAX) * 80000 + (pick % 80000);          // < 31^6
  let n = body, s = '';
  const check = sum(body, room);
  for (const [v, len] of [[n, 6], [check, 2]]) { let part = '', x = v; for (let i = 0; i < len; i++) { part = ABC[x % 31] + part; x = Math.floor(x / 31); } s += part; }
  return s.slice(0, 4) + '-' + s.slice(4);
}
/** 코드 → 힘. 잘못 적었거나 다른 반 코드면 null */
export function readCode(room, text) {
  const s = String(text).toUpperCase().replace(/[^0-9A-Z]/g, ''); if (s.length !== 8 || [...s].some(c => !ABC.includes(c))) return null;
  const num = t => [...t].reduce((a, c) => a * 31 + ABC.indexOf(c), 0), body = num(s.slice(0, 6));
  if (num(s.slice(6)) !== sum(body, room) || body >= (RAID_MAX + 1) * 80000) return null;
  return { points: Math.floor(body / 80000), key: s };
}
/** 학급 토벌에 보태는 힘: 경험치와 같은 셈이라 체력이 달라도 자기 목표를 다 하면 같은 힘이 된다 */
export const raidPoints = items => xpOf(items);
