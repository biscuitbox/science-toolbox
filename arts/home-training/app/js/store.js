// 기록 저장: 모두 이 브라우저(localStorage)에만 남는다. 서버로 보내지 않는다.
const KEY = 'home-training:v1';
const blank = () => ({ version: 1, sounds: 2, current: 'p1', profiles: [{ id: 'p1', name: '나', birthYear: null, sex: null }], body: {}, sessions: {}, tests: {}, routines: [], settings: {}, habits: {}, game: {}, raid: null });
const DEFAULTS = { voice: true, countVoice: true, level: 'normal', model: 'auto', camera: '', goalMin: 90, hideWeight: false, quietOnly: false, auto: true, gameFloor: true, gameBottle: false, gameRest: 15, music: 'auto', bpm: 110, muted: false, effects: 2, volume: 1, fitView: 3, camWide: false, camTurn: 0 };
const newGame = () => ({ xp: 0, coins: 0, stars: {}, book: {}, owned: [], wear: { hat: 'hat-none', suit: 'suit-blue' }, claimed: [], story: false, tutorial: false });

let db = null;              // 아래 도우미들이 준비된 뒤 파일 끝에서 읽는다
let failed = false;

function load() {
  try { return clean(JSON.parse(localStorage.getItem(KEY))) ?? blank(); } catch { return blank(); }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); failed = false; } catch { failed = true; }
}

const num = (v, lo, hi) => { const n = typeof v === 'string' && v.trim() === '' ? NaN : Number(v); return v !== null && Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
const text = (v, n) => String(v ?? '').slice(0, n);
const day = v => { if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return null; const d = new Date(v + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().startsWith(v) ? v : null; };
const RANGES = { goalMin: [10, 1000], gameRest: [10, 60], bpm: [60, 180] };
const CHOICES = { music: ['auto', 'calm', 'march', 'dance', 'mine', 'off'], level: ['easy', 'normal', 'hard'], model: ['auto', 'full', 'lite'], effects: [0, 1, 2, 3], volume: [0, 1, 2, 3], fitView: [0, 1, 2, 3, 4], camTurn: [0, 90, 270] };
const list = v => (Array.isArray(v) ? v : []);
const word = v => text(v, 30).replace(/[^\w-]/g, '');
const counts = (o, hi) => Object.fromEntries(Object.entries(o ?? {}).filter(([k, v]) => /^\w{1,30}$/.test(k) && k !== '__proto__' && num(v, 1, hi)).map(([k, v]) => [k, Math.round(+v)]));

/** 저장된 값이나 불러온 파일에서 아는 항목만 골라 담는다. 형식이 다르면 null */
function clean(d) {
  if (!d || d.version !== 1 || !Array.isArray(d.profiles) || !d.profiles.length) return null;
  const out = blank();
  out.profiles = d.profiles.map(p => ({ id: text(p.id, 40), name: text(p.name, 20) || '이름 없음', birthYear: num(p.birthYear, 1900, 2100), sex: ['f', 'm'].includes(p.sex) ? p.sex : null })).filter(p => /^p\w+$/.test(p.id));
  if (!out.profiles.length) return null;
  out.current = out.profiles.some(p => p.id === d.current) ? d.current : out.profiles[0].id;
  for (const { id } of out.profiles) {
    out.body[id] = list(d.body?.[id]).map(cleanBody).filter(Boolean).sort(byDate);
    out.sessions[id] = list(d.sessions?.[id]).filter(s => num(s?.ts, 1, 1e14)).map(s => ({
      ts: +s.ts, name: text(s.name, 40), total: num(s.total, 0, 86400) ?? 0, active: num(s.active, 0, 86400) ?? 0, kcal: num(s.kcal, 0, 9999), ...(word(s.stage) && { stage: word(s.stage) }), ...(Array.isArray(s.wins) && { wins: s.wins.slice(0, 200).map(word) }),
      items: list(s.items).map(i => ({ ex: text(i.ex, 20).replace(/\W/g, ''), reps: num(i.reps, 0, 9999), secs: num(i.secs, 0, 9999), acc: num(i.acc, 0, 100), goal: num(i.goal, 1, 999), base: num(i.base, 1, 999), ...(i.done === true && { done: true }), ...(i.late === true && { late: true }), faults: Object.fromEntries(Object.entries(i.faults ?? {}).filter(([k, v]) => /^\w+$/.test(k) && num(v, 1, 9999)).map(([k, v]) => [k, +v])) })),
    }));
    out.tests[id] = list(d.tests?.[id]).filter(t => day(t?.date) && num(t.value, 0, 9999) !== null).map(t => ({ date: t.date, type: text(t.type, 20).replace(/\W/g, ''), value: +t.value }));
  }
  for (const { id } of out.profiles) {
    out.habits[id] = list(d.habits?.[id]).map(cleanHabit).filter(Boolean).sort(byDate);
    const g = d.game?.[id]; if (g) out.game[id] = { xp: num(g.xp, 0, 1e7) ?? 0, coins: num(g.coins, 0, 1e6) ?? 0, stars: counts(g.stars, 3), book: counts(g.book, 1e6), owned: list(g.owned).slice(0, 100).map(word), wear: { hat: word(g.wear?.hat) || 'hat-none', suit: word(g.wear?.suit) || 'suit-blue' }, claimed: list(g.claimed).slice(-200).map(k => text(k, 40).replace(/[^\w:-]/g, '')), story: g.story === true, tutorial: g.tutorial === true };
  }
  const q = d.raid; if (q && num(q.room, 10, 99)) out.raid = { room: +q.room, name: text(q.name, 20) || '우리 반', goal: num(q.goal, 100, 1e6) ?? 3000, points: num(q.points, 0, 1e7) ?? 0, keys: list(q.keys).slice(-5000).map(k => text(k, 8).replace(/\W/g, '')), days: Object.fromEntries(Object.entries(q.days ?? {}).filter(([k, v]) => day(k) && num(v, 0, 1e7)).map(([k, v]) => [k, +v])) };
  out.routines = list(d.routines).map(r => ({ id: 'r' + text(r.id, 30).replace(/\W/g, '').replace(/^r/, ''), name: text(r.name, 20) || '내 루틴', rest: num(r.rest, 0, 300) ?? 30, items: list(r.items).filter(i => Array.isArray(i)).map(i => [text(i[0], 20).replace(/\W/g, ''), num(i[1], 1, 600) ?? 10, num(i[2] ?? 1, 1, 10) ?? 1]) })).filter(r => r.items.length);
  for (const [k, v] of Object.entries(d.settings ?? {})) if (Object.hasOwn(DEFAULTS, k) && typeof v === typeof DEFAULTS[k] && (!RANGES[k] || num(v, ...RANGES[k]) !== null) && (!CHOICES[k] || CHOICES[k].includes(v))) out.settings[k] = v;
  if (d.sounds !== 2 && out.settings.voice === false) Object.assign(out.settings, { effects: 0, ...(!['calm', 'march', 'dance', 'mine'].includes(out.settings.music) && { volume: 0 }) });      // sounds 표시가 없던 때는 '음성과 효과음'이 단추 하나였다: 꺼 둔 사람은 계속 조용하게, 음악을 골라 둔 사람은 음악만
  return out;
}
const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
function cleanBody(b) {
  if (!day(b?.date)) return null;
  const r = { date: b.date, weight: num(b.weight, 10, 300), height: num(b.height, 80, 230), waist: num(b.waist, 30, 200), pulse: num(b.pulse, 30, 220) };
  return r.weight ?? r.height ?? r.waist ?? r.pulse ? r : null;
}

function cleanHabit(h) {
  if (!day(h?.date)) return null;
  const m = v => (v === null || v === undefined ? null : num(v, 0, 2));
  return { date: h.date, sleep: num(h.sleep, 0, 24), water: num(h.water, 0, 30), meals: { b: m(h.meals?.b), l: m(h.meals?.l), d: m(h.meals?.d) } };
}

export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const store = {
  get saveFailed() { return failed; },
  get settings() { return { ...DEFAULTS, ...db.settings }; },
  set(key, value) { db.settings[key] = value; save(); },
  get profiles() { return db.profiles; },
  get profile() { return db.profiles.find(p => p.id === db.current) ?? db.profiles[0]; },
  use(id, keep = true) { if (db.profiles.some(p => p.id === id)) { db.current = id; if (keep) save(); } },
  addProfile(data) { const id = 'p' + Date.now().toString(36); db.profiles.push({ id, name: '이름 없음', birthYear: null, sex: null, ...data }); db.current = id; save(); return id; },
  editProfile(data) { Object.assign(this.profile, data); save(); },
  removeProfile() {
    const id = db.current;
    for (const k of ['body', 'sessions', 'tests', 'habits', 'game']) delete db[k][id];
    db.profiles = db.profiles.filter(p => p.id !== id);
    if (!db.profiles.length) db.profiles = blank().profiles;
    db.current = db.profiles[0].id; save();
  },
  /** 모든 사람의 기록, 루틴, 설정을 지운다 */
  reset() { db = blank(); save(); },
  /** 태어난 해만 알기 때문에 올해 만 19세가 되는 사람까지는 성장기로 본다. 모르면 null */
  get grownUp() { const y = this.profile.birthYear; return y ? new Date().getFullYear() - y > 19 : null; },

  get body() { return (db.body[db.current] ??= []); },
  addBody(entry) {
    const e = cleanBody(entry); if (!e) return false;
    const same = this.body.find(b => b.date === e.date);
    if (same) { for (const k of ['weight', 'height', 'waist', 'pulse']) if (e[k] !== null) same[k] = e[k]; } else this.body.push(e);
    this.body.sort(byDate); save(); return true;
  },
  removeBody(date) { db.body[db.current] = this.body.filter(b => b.date !== date); save(); },
  latest(key) { for (let i = this.body.length - 1; i >= 0; i--) if (this.body[i][key] !== null) return this.body[i][key]; return null; },

  get sessions() { return (db.sessions[db.current] ??= []); },
  addSession(s, id = db.current) { if (!db.profiles.some(p => p.id === id)) return; (db.sessions[id] ??= []).push(s); save(); },
  sessionsOf(id) { return db.sessions[id] ?? []; },

  // ── 게임 ──
  get game() { return this.gameOf(db.current); },
  gameOf(id) { return (db.game[id] ??= newGame()); },
  /** 게임 기록을 고친다. fn이 받은 객체를 바꾸면 저장된다 */
  play(fn, id = db.current) { if (!db.profiles.some(p => p.id === id)) return; const g = this.gameOf(id); fn(g); g.claimed = g.claimed.slice(-200); save(); },

  // ── 잠·물·식사 ──
  get habits() { return (db.habits[db.current] ??= []); },
  habit(date = today()) { return this.habits.find(h => h.date === date) ?? null; },
  setHabit(patch, date = today()) {
    let h = this.habit(date); if (!h) { h = { date, sleep: null, water: null, meals: { b: null, l: null, d: null } }; this.habits.push(h); this.habits.sort(byDate); }
    const c = cleanHabit({ ...h, ...patch, meals: { ...h.meals, ...patch.meals } }); Object.assign(h, c); save();
  },

  // ── 학급 토벌(이 브라우저에서 함께 쓴다. 이름은 남기지 않는다) ──
  get raid() { return db.raid; },
  startRaid(data) { db.raid = { room: 10 + Math.floor(Math.random() * 90), name: '우리 반', goal: 3000, points: 0, keys: [], days: {}, ...data }; save(); },
  addRaid(points, key) { const r = db.raid; if (!r || (key && r.keys.includes(key))) return false; if (key) r.keys.push(key); r.points += points; r.days[today()] = (r.days[today()] ?? 0) + points; save(); return true; },
  endRaid() { db.raid = null; save(); },
  get tests() { return (db.tests[db.current] ??= []); },
  /** 하루에 하나, 가장 좋은 값만 남긴다. 남아 있는 값을 돌려준다 */
  addTest(type, value) {
    const date = today(); let t = this.tests.find(x => x.type === type && x.date === date);
    if (t) t.value = Math.max(t.value, value); else this.tests.push(t = { type, value, date });
    save(); return t.value;
  },

  get routines() { return db.routines; },
  saveRoutine(r) { const i = db.routines.findIndex(x => x.id === r.id); if (i < 0) db.routines.push(r); else db.routines[i] = r; save(); },
  removeRoutine(id) { db.routines = db.routines.filter(r => r.id !== id); save(); },

  export() { return JSON.stringify({ app: 'home-training', exportedAt: new Date().toISOString(), ...db }, null, 1); },
  import(textData) { const d = clean(JSON.parse(textData)); if (!d) throw new Error('형식이 다름'); db = d; save(); },
};

// ── 통계 ──
const DAY = 864e5;
export const weekStart = (d = new Date()) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
export function weekly(sessions, catOf, weeks = 8) {
  const out = [], start = weekStart();
  for (let i = weeks - 1; i >= 0; i--) {
    const from = new Date(start); from.setDate(from.getDate() - i * 7);
    const to = new Date(from); to.setDate(to.getDate() + 7);
    const list = sessions.filter(s => s.ts >= +from && s.ts < +to);
    out.push({ from, minutes: Math.round(list.reduce((a, s) => a + s.total, 0) / 60), times: list.length, strengthDays: new Set(list.filter(s => s.items.some(it => catOf(it.ex) === 'strength')).map(s => today(new Date(s.ts)))).size });
  }
  return out;
}
export const daysAgo = n => Date.now() - n * DAY;

db = load();
// 다른 탭에서 저장하면 여기도 새로 읽는다(나중에 저장한 탭이 앞의 기록을 덮어쓰지 않게). 이 탭에서 고른 사람은 그대로 둔다
globalThis.addEventListener?.('storage', e => { if (e.key === KEY || e.key === null) { const me = db.current; db = load(); store.use(me, false); store.onchange?.(); } });
