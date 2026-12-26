// 동작 인식 엔진: 관절점 33개 → 흔들림 줄이기 → 각도 계산 → 횟수·버티기·자세 판정
// 화면(DOM)을 쓰지 않으므로 node에서도 시험할 수 있다.

const DEG = 180 / Math.PI;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** 꼭짓점 b의 각도(0~180도) */
export function angle(a, b, c) {
  const v = Math.abs(Math.atan2(a.y - b.y, a.x - b.x) - Math.atan2(c.y - b.y, c.x - b.x)) * DEG;
  return v > 180 ? 360 - v : v;
}

// ── 흔들림 줄이기 (One Euro Filter): 가만히 있을 땐 많이, 빨리 움직일 땐 조금만 다듬는다 ──
class OneEuro {
  constructor(min = 1.6, beta = 5) { this.min = min; this.beta = beta; this.x = null; this.dx = 0; }
  next(x, dt) {
    if (this.x === null) { this.x = x; return x; }
    const a = fc => 1 / (1 + 1 / (2 * Math.PI * fc * dt));
    this.dx += a(1) * ((x - this.x) / dt - this.dx);
    this.x += a(this.min + this.beta * Math.abs(this.dx)) * (x - this.x);
    return this.x;
  }
}

const NAMES = {
  nose: 0, earL: 7, earR: 8, shoulderL: 11, shoulderR: 12, elbowL: 13, elbowR: 14, wristL: 15, wristR: 16,
  hipL: 23, hipR: 24, kneeL: 25, kneeR: 26, ankleL: 27, ankleR: 28, heelL: 29, heelR: 30, toeL: 31, toeR: 32,
};

/** 관절점을 다듬고 판정에 쓰는 값(각도, 기울기, 비율)을 계산한다. */
export class BodyReader {
  constructor() { this.reset(); }
  reset() { this.filters = {}; this.side = null; this.last = null; }

  /** lm: 정규화 관절점, aspect: 화면 가로/세로, now: 초 */
  read(lm, aspect, now) {
    const dt = this.last === null ? 1 / 30 : clamp(now - this.last, 1 / 120, 0.25);
    this.last = now;
    const P = {};
    for (const [name, i] of Object.entries(NAMES)) {
      const f = (this.filters[name] ??= [new OneEuro(), new OneEuro()]);
      P[name] = { x: f[0].next(lm[i].x * aspect, dt), y: f[1].next(lm[i].y, dt), v: lm[i].visibility ?? 1, rx: lm[i].x, ry: lm[i].y };
    }
    const seen = S => ['shoulder', 'hip', 'knee', 'ankle'].reduce((s, n) => s + P[n + S].v, 0) / 4;
    const l = seen('L'), r = seen('R');
    if (this.side === null) this.side = l > r ? 'L' : 'R';
    else if (this.side === 'L' ? r > l + 0.12 : l > r + 0.12) this.side = this.side === 'L' ? 'R' : 'L';
    return measure(P, this.side);
  }
}

function measure(P, S) {
  const m = { P, S };
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const sh = mid(P.shoulderL, P.shoulderR), hip = mid(P.hipL, P.hipR);
  m.sh = sh; m.hip = hip;
  m.torso = Math.max(0.03, dist(sh, hip));
  m.shoulderWidth = Math.max(0.01, dist(P.shoulderL, P.shoulderR));
  m.turn = m.shoulderWidth / m.torso;               // 정면이면 크고 옆이면 작다
  for (const s of ['L', 'R']) {
    const g = n => P[n + s];
    m[s] = {
      elbow: angle(g('shoulder'), g('elbow'), g('wrist')),
      shoulder: angle(g('hip'), g('shoulder'), g('elbow')),
      hip: angle(g('shoulder'), g('hip'), g('knee')),
      knee: angle(g('hip'), g('knee'), g('ankle')),
      line: angle(g('shoulder'), g('hip'), g('ankle')),
      kneeDrop: (g('knee').y - g('hip').y) / m.torso,          // 무릎이 엉덩이보다 얼마나 아래인가
      wristUp: (g('shoulder').y - g('wrist').y) / m.torso,     // 손목이 어깨보다 얼마나 위인가
      legOut: Math.atan2((g('ankle').x - g('hip').x) * (P.hipL.x >= P.hipR.x ? 1 : -1) * (s === 'L' ? 1 : -1), Math.max(0.001, g('ankle').y - g('hip').y)) * DEG,
      thighFromDown: Math.abs(Math.atan2(g('knee').x - g('hip').x, g('knee').y - g('hip').y)) * DEG,
    };
  }
  m.near = m[S];
  const N = n => P[n + S];
  // 바라보는 방향: 발끝과 코로 판단 (+1 = 화면 오른쪽)
  const foot = N('toe').x - N('heel').x, nose = P.nose.x - (P.earL.x + P.earR.x) / 2;
  m.facing = (Math.abs(nose) > 0.015 ? nose : foot) >= 0 ? 1 : -1;
  // 몸통이 수직에서 기운 각도. lean: 앞(+), tilt: 사람의 왼쪽(+)
  const fromUp = Math.atan2(sh.x - hip.x, hip.y - sh.y) * DEG;
  m.lean = fromUp * m.facing;
  m.tilt = fromUp * (P.shoulderL.x >= P.shoulderR.x ? 1 : -1);
  m.flat = 90 - Math.min(Math.abs(fromUp), 180 - Math.abs(fromUp));    // 바닥과 이루는 각도(0 = 누움)
  // 고개 기울기: 사람의 왼쪽(+), 어깨선 기준
  const lineTilt = (L, R) => Math.atan2(L.y - R.y, Math.abs(L.x - R.x)) * DEG;
  m.shoulderTilt = lineTilt(P.shoulderL, P.shoulderR);
  m.headTilt = lineTilt(P.earL, P.earR) - m.shoulderTilt;
  m.feet = dist(P.ankleL, P.ankleR) / m.shoulderWidth;
  m.knees = dist(P.kneeL, P.kneeR) / m.shoulderWidth;
  // 엉덩이가 어깨-무릎 선보다 위(+)/아래(-)로 벗어난 정도
  const a = N('shoulder'), c = N('knee'), h = N('hip');
  const k = Math.abs(c.x - a.x) < 1e-3 ? 0.5 : (h.x - a.x) / (c.x - a.x);
  m.hipLift = (a.y + (c.y - a.y) * clamp(k) - h.y) / m.torso;
  return m;
}

const FULL = ['shoulder', 'hip', 'knee', 'ankle'];
/** 판정에 필요한 관절이 화면에 잘 보이는지. 문제가 없으면 null, 있으면 안내 문장 */
export function visibility(ex, m, { strictView = true } = {}) {
  const need = ex.need ?? FULL;
  const sides = ex.view === 'side' ? [m.S] : ['L', 'R'];
  let hidden = null, out = false;
  for (const n of need) for (const s of sides) {
    const p = m.P[n + s];
    if (p.rx < -0.01 || p.rx > 1.01 || p.ry < -0.01 || p.ry > 1.02) out = true;
    if (p.v < 0.45 || out) hidden ??= n;
  }
  if (hidden) {
    if (ex.frame === 'upper') return '상체가 다 보이게 앉아요';
    if (hidden === 'ankle' || hidden === 'knee') return '발끝까지 보이게 뒤로';
    return '온몸이 화면에 들어오게';
  }
  if (strictView && !ex.floor) {
    if (ex.view === 'side' && m.turn > 0.6) return '몸을 옆으로 돌려요';
    if (ex.view === 'front' && m.turn < 0.42) return '카메라를 바라봐요';
  }
  return null;
}

// ── 횟수 세기: 시작 자세 → 목표 → 시작 자세로 돌아오면 1회 ──
class RepTracker {
  constructor(ex, side, target, rest) { Object.assign(this, { ex, side, target, rest }); this.phase = 'wait'; this.peak = 0; this.parts = {}; }
  progress(v) { return clamp((v - this.rest) / (this.target - this.rest), -0.5, 1.3); }
  update(sig, now) {
    const { v, parts } = typeof sig === 'number' ? { v: sig } : sig;
    const p = (this.p = this.progress(v));
    if (this.phase === 'wait') { if (p < 0.35) this.phase = 'ready'; return null; }
    if (this.phase === 'ready' && p > 0.3) { this.phase = 'go'; this.start = now; this.peak = 0; this.parts = {}; }
    if (this.phase === 'go' || this.phase === 'deep') {
      this.peak = Math.max(this.peak, p);
      for (const k in parts) this.parts[k] = Math.max(this.parts[k] ?? 0, parts[k]);
      if (this.phase === 'go' && p >= 0.96) { this.phase = 'deep'; return { type: 'deep', side: this.side }; }
      if (p < 0.25) {
        const done = this.phase === 'deep', time = now - this.start;
        this.phase = 'ready';
        if (done && time >= (this.ex.minRep ?? 0.5)) return { type: 'rep', side: this.side, time };
        if (!done && this.peak > 0.5) return { type: 'partial', side: this.side, parts: this.parts };
      }
    }
    return null;
  }
}

/**
 * 한 동작(한 세트)의 판정기.
 * update()는 {progress, hint, faults, events, …}를 돌려준다. events: rep, partial, holdTick, sideDone
 */
export class Judge {
  constructor(ex, { level = 'normal', baseline, grace = 0.35 } = {}) {
    this.ex = ex; this.grace = grace;           // grace: 이 시간(초)까지 무너진 것은 이어서 버틴 것으로 본다
    const k = level === 'easy' ? 0.82 : level === 'hard' ? ex.hard ?? 1.08 : 1;
    this.reps = 0; this.partials = 0; this.scores = []; this.faultCount = {};
    this.sideReps = { L: 0, R: 0 }; this.hold = { L: 0, R: 0, all: 0 }; this.best = 0; this.broken = 0;
    this.faultSince = {}; this.repFaults = new Set(); this.last = null; this.streak = 0;
    if (ex.unit === 'reps') {
      let { rest, target } = ex;
      // 시작 자세가 사람마다 다른 동작: 'shift'는 시작값만큼 목표도 옮기고, 'rest'는 목표를 그대로 둔다
      if (ex.adaptive === 'shift' && baseline !== undefined) { target = baseline + (target - rest); rest = baseline; }
      if (ex.adaptive === 'rest' && baseline !== undefined) rest = clamp(baseline, ...ex.restRange);
      this.target = rest + (target - rest) * k; this.rest = rest;
      this.trackers = (ex.sides === 'both' ? ['L', 'R'] : ['']).map(s => new RepTracker(ex, s, this.target, rest));
    }
    this.k = k;
  }

  update(m, now) {
    const dt = this.last === null ? 0 : clamp(now - this.last, 0, 0.25);
    this.last = now;
    const out = { events: [], faults: [], hint: null, progress: 0 };
    return this.ex.unit === 'reps' ? this.#reps(m, now, out) : this.#holding(m, now, dt, out);
  }

  /** 화면에서 사라졌을 때: 하던 반복은 버린다 */
  lost() { this.last = null; this.streak = 0; for (const t of this.trackers ?? []) t.phase = 'wait'; this.repFaults.clear(); this.faultSince = {}; }

  #reps(m, now, out) {
    const { ex } = this;
    const pre = ex.ready?.(m);
    if (pre) {
      // 반복 도중 한순간 어긋난 것(좌우 다리를 잠깐 바꿔 본 것 등)은 0.5초까지 기다린다
      this.preSince ??= now;
      if (now - this.preSince > 0.5 || !this.trackers.some(t => t.phase === 'go' || t.phase === 'deep')) { out.hint = pre; for (const t of this.trackers) t.phase = 'wait'; this.repFaults.clear(); }
      return out;
    }
    this.preSince = null;
    const active = this.trackers.some(t => t.phase === 'go' || t.phase === 'deep');
    const deep = this.trackers.some(t => (t.p ?? 0) > 0.75);
    for (const c of ex.checks ?? []) {
      const on = (c.when === 'deep' ? deep : c.when === 'always' ? true : active) && c.test(m);
      if (!on) { delete this.faultSince[c.id]; continue; }
      this.faultSince[c.id] ??= now;
      if (now - this.faultSince[c.id] >= (c.after ?? (c.when === 'deep' ? 0.12 : 0.25))) { out.faults.push(c); this.repFaults.add(c.id); }
    }
    for (const t of this.trackers) {
      const e = t.update(ex.signal(m, t.side, this), now);
      out.progress = Math.max(out.progress, t.p ?? 0);
      if (!e) continue;
      if (e.type === 'deep') { e.side ||= ex.sideOf?.(m) ?? ''; t.lastSide = e.side; }
      if (e.type === 'rep') {
        e.side ||= t.lastSide ?? '';
        this.reps++; if (e.side) this.sideReps[e.side]++;
        let score = 100;
        for (const id of this.repFaults) { score -= ex.checks.find(c => c.id === id).cost ?? 20; this.faultCount[id] = (this.faultCount[id] ?? 0) + 1; }
        if (ex.slow && e.time < ex.slow) { score -= 10; e.fast = true; this.faultCount.fast = (this.faultCount.fast ?? 0) + 1; }
        e.score = Math.max(30, score); e.count = this.reps; e.clean = !this.repFaults.size;
        this.scores.push(e.score);
        this.repFaults.clear();
      } else if (e.type === 'partial') {
        this.partials++; this.faultCount.partial = (this.faultCount.partial ?? 0) + 1;
        e.message = typeof ex.partial === 'function' ? ex.partial(e.parts) : ex.partial;
        this.repFaults.clear();
      }
      out.events.push(e);
    }
    return out;
  }

  #holding(m, now, dt, out) {
    const { ex } = this;
    const r = ex.pose(m, this);          // {ok, side, hint, id, joints, progress}
    out.progress = r.progress ?? (r.ok ? 1 : 0.5);
    out.side = r.side ?? '';
    const key = ex.sides === 'each' ? r.side : 'all';
    if (r.ok) {
      this.badSince = null; this.streak += dt; this.best = Math.max(this.best, this.streak);
      if (key) this.hold[key] += dt;
      this.started = true;
    } else {
      this.badSince ??= now;
      const bad = now - this.badSince;
      if (bad < 0.35 && this.started && key) this.hold[key] += dt;       // 잠깐 흔들린 건 봐준다
      else {
        if (bad >= this.grace) this.streak = 0;
        out.hint = r.hint;
        if (this.started) {
          this.broken += dt;
          if (r.id && !this.counted) { this.faultCount[r.id] = (this.faultCount[r.id] ?? 0) + 1; this.counted = true; }
        }
      }
      if (r.id) out.faults.push({ id: r.id, msg: r.hint, joints: r.joints ?? [] });
    }
    if (r.ok) this.counted = false;
    out.ok = r.ok;
    return out;
  }

  /** 정확도 0~100 (아직 없으면 null) */
  accuracy() {
    if (this.ex.unit === 'reps') {
      const n = this.reps + this.partials;
      return n ? Math.round((this.scores.reduce((a, b) => a + b, 0) + this.partials * 40) / n) : null;
    }
    const held = this.hold.all + this.hold.L + this.hold.R;
    return held > 0.5 ? Math.round((held / (held + this.broken * 0.5)) * 100) : null;
  }
}
