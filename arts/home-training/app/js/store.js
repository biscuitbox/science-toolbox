// 기록 저장: 모두 이 브라우저(localStorage)에만 남는다. 서버로 보내지 않는다.
const KEY = 'home-training:v1';
const blank = () => ({ version: 1, current: 'p1', profiles: [{ id: 'p1', name: '나', birthYear: null, sex: null }], body: {}, sessions: {}, tests: {}, routines: [], settings: {} });
const DEFAULTS = { voice: true, countVoice: true, level: 'normal', model: 'auto', camera: '', goalMin: 90, hideWeight: false, quietOnly: false };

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
const CHOICES = { level: ['easy', 'normal', 'hard'], model: ['auto', 'full', 'lite'] };
const list = v => (Array.isArray(v) ? v : []);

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
      ts: +s.ts, name: text(s.name, 40), total: num(s.total, 0, 86400) ?? 0, active: num(s.active, 0, 86400) ?? 0, kcal: num(s.kcal, 0, 9999),
      items: list(s.items).map(i => ({ ex: text(i.ex, 20).replace(/\W/g, ''), reps: num(i.reps, 0, 9999), secs: num(i.secs, 0, 9999), acc: num(i.acc, 0, 100), faults: Object.fromEntries(Object.entries(i.faults ?? {}).filter(([k, v]) => /^\w+$/.test(k) && num(v, 1, 9999)).map(([k, v]) => [k, +v])) })),
    }));
    out.tests[id] = list(d.tests?.[id]).filter(t => day(t?.date) && num(t.value, 0, 9999) !== null).map(t => ({ date: t.date, type: text(t.type, 20).replace(/\W/g, ''), value: +t.value }));
  }
  out.routines = list(d.routines).map(r => ({ id: 'r' + text(r.id, 30).replace(/\W/g, '').replace(/^r/, ''), name: text(r.name, 20) || '내 루틴', rest: num(r.rest, 0, 300) ?? 30, items: list(r.items).filter(i => Array.isArray(i)).map(i => [text(i[0], 20).replace(/\W/g, ''), num(i[1], 1, 600) ?? 10, num(i[2] ?? 1, 1, 10) ?? 1]) })).filter(r => r.items.length);
  for (const [k, v] of Object.entries(d.settings ?? {})) if (Object.hasOwn(DEFAULTS, k) && typeof v === typeof DEFAULTS[k] && (k !== 'goalMin' || num(v, 10, 1000)) && (!CHOICES[k] || CHOICES[k].includes(v))) out.settings[k] = v;
  return out;
}
const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
function cleanBody(b) {
  if (!day(b?.date)) return null;
  const r = { date: b.date, weight: num(b.weight, 10, 300), height: num(b.height, 80, 230), waist: num(b.waist, 30, 200), pulse: num(b.pulse, 30, 220) };
  return r.weight ?? r.height ?? r.waist ?? r.pulse ? r : null;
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
    for (const k of ['body', 'sessions', 'tests']) delete db[k][id];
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
  addSession(s) { this.sessions.push(s); save(); },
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
