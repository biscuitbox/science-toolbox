// 몸동작 → 북소리. 어깨 너비를 자로 삼아, 두 손목이 어느 자리에 "도착"했는지만 본다. 화면 없이 계산만 한다.
// 관절점은 카메라가 찍은 그대로라 사람의 왼쪽이 x가 크다.

const SEEN = 0.3, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/** MediaPipe 관절점 → 어깨 가운데를 0, 어깨 너비를 1로 한 자리(x: 거울에 비친 오른쪽이 +, y: 위가 +) */
export class Body {
  constructor() { this.unit = 0; }
  read(lm, aspect) {
    if (!lm) return null;
    const p = i => ({ x: lm[i].x * aspect, y: lm[i].y, v: lm[i].visibility ?? 1 }), a = p(11), b = p(12), nose = p(0);
    if (Math.min(a.v, b.v) < 0.5) return null;
    // 몸을 틀면 어깨 너비가 줄어 보인다. 코에서 어깨까지 높이로도 재서 큰 쪽을 쓰고, 천천히 따라간다
    const now = Math.max(Math.hypot(a.x - b.x, a.y - b.y), ((a.y + b.y) / 2 - nose.y) * 1.15);
    if (now < 0.03) return null;
    this.unit = this.unit && Math.abs(now / this.unit - 1) < 0.5 ? this.unit + (now - this.unit) * 0.08 : now;
    const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, u = this.unit, at = i => { const q = p(i); return { x: (cx - q.x) / u, y: (cy - q.y) / u, v: q.v }; };
    return { left: at(15), right: at(16), elbowL: at(13), elbowR: at(14), nose: at(0), unit: u, cx: cx / aspect, cy };
  }
}

/** 자리마다 들어가는 선(in)과 나오는 선(out)을 달리해, 선 위에서 떨려도 여러 번 치지 않는다 */
const ZONES = {
  chaeng: (w, o) => w.every(p => p.y > (o ? 0.62 : 0.85)),
  ppi: (w, o) => w.every(p => p.side * p.x > (o ? 1.0 : 1.25) && p.y > -0.75 && p.y < 0.8),
  ttak: (w, o) => (w.length > 1 ? Math.hypot(w[0].x - w[1].x, w[0].y - w[1].y) < (o ? 0.8 : 0.55) : Math.abs(w[0].x) < (o ? 0.5 : 0.32)) && w.every(p => p.y > -1.15 && p.y < 0.6 && Math.abs(p.x) < 0.8),
  kung: (w, o) => w.every(p => p.y < (o ? -1.05 : -1.25) && Math.abs(p.x) < 1.2),
};
/** 자리로 들어가는 방향이 맞아야 북을 친 것이다. 지나가는 길에 스친 자리는 소리 내지 않는다 */
const TOWARD = {
  chaeng: v => v.y > 0 && v.y > Math.abs(v.out) * 0.6,
  ppi: v => v.out > 0 && v.out > Math.abs(v.y) * 0.8,
  ttak: v => v.gap < 0,
  kung: v => v.y < 0 && -v.y > Math.abs(v.out) * 0.6,
};

export class MoveReader {
  /** arm: 'both' | 'left' | 'right' (한 팔로 할 때는 거울에 보이는 쪽) */
  constructor(arm = 'both') { this.arm = arm; this.reset(); }
  reset() { this.zone = null; this.past = []; this.last = {}; }
  /**
   * body: Body.read의 결과, t: 장면을 찍은 시각(초)
   * 북을 쳤으면 { drum, t }. t는 앞 장면과 이번 장면 사이에서 선을 넘은 순간이다
   */
  read(body, t) {
    if (!body) { this.reset(); return null; }
    const w = [];
    if (this.arm !== 'right') w.push({ ...body.left, side: -1 });
    if (this.arm !== 'left') w.push({ ...body.right, side: 1 });
    // 사람의 왼손은 거울에서 왼쪽에 보인다. 손을 내려 화면 밖으로 나간 손목은 흐려도 믿는다
    if (w.some(p => p.v < SEEN && p.y > -1)) return null;
    const m = { x: w.reduce((s, p) => s + p.side * p.x, 0) / w.length, y: w.reduce((s, p) => s + p.y, 0) / w.length, t, w };
    m.gap = w.length > 1 ? Math.hypot(w[0].x - w[1].x, w[0].y - w[1].y) : Math.abs(w[0].x);
    this.past = [...this.past.filter(q => t - q.t < 0.16), m];
    if (this.zone && !ZONES[this.zone](w, true)) this.zone = null;
    const into = Object.keys(ZONES).find(z => z !== this.zone && ZONES[z](w, false));
    if (!into) return null;
    const first = this.zone === null && this.past.length < 2; this.zone = into;
    if (first) return null;                                          // 처음 보인 자세는 친 것이 아니다
    const from = this.past[0], v = { y: m.y - from.y, out: m.x - from.x, gap: m.gap - from.gap };
    if (!TOWARD[into](v) || t - (this.last[into] ?? -9) < 0.2) return null;
    const prev = this.past[this.past.length - 2];
    this.last[into] = t;
    return { drum: into, t: prev ? prev.t + (t - prev.t) * this.#cross(into, prev, m) : t };
  }
  /** 앞 장면(0)과 이번 장면(1) 사이 어디쯤에서 선을 넘었나 */
  #cross(zone, a, b) {
    let lo = 0, hi = 1;
    for (let i = 0; i < 5; i++) { const k = (lo + hi) / 2, w = b.w.map((p, j) => { const q = a.w[j] ?? p; return { ...p, x: q.x + (p.x - q.x) * k, y: q.y + (p.y - q.y) * k }; }); if (ZONES[zone](w, false)) hi = k; else lo = k; }
    return hi;
  }
}

/** 손 커서: 한 손만 어깨 위로 들면 그 손을 따라간다. 돌려주는 값은 메뉴 안의 자리(왼쪽 위가 0) */
export class Pointer {
  constructor() { this.side = null; }
  read(b) {
    if (!b) return this.side = null;
    const up = s => b[s].v < SEEN ? -9 : b[s].y;
    if (this.side && up(this.side) < -0.45) this.side = null;
    this.side ??= ['left', 'right'].filter(s => up(s) > 0.1).sort((p, q) => up(q) - up(p))[0] ?? null;
    if (!this.side) return null;
    const p = b[this.side];
    return { x: clamp(0.5 + p.x / 2.9), y: clamp(0.92 - p.y / 1.5) };
  }
}

/** 두 팔을 가슴 앞에서 X로 엇갈렸는지. 겹친 팔은 한쪽 손목이 낮게 읽히기도 해서 두 팔의 평균으로 본다 */
export function crossed(b) {
  if (!b) return false;
  const { left: l, right: r, elbowL, elbowR } = b;
  if (Math.min(l.v, r.v) < SEEN) return false;
  if (l.x - r.x < 0.2 || l.x < -0.06 || r.x > 0.06) return false;       // 두 손목이 서로 자리를 바꿨다
  const a = l.y - elbowL.y, c = r.y - elbowR.y;
  return a + c > 0.25 && Math.min(a, c) > -0.08 && [l, r].every(w => w.y < 0.75 && w.y > -1.1);
}

/** 붙들고 있기: on이 이어지면 0에서 1로 찬다. 잠깐(grace초) 끊긴 것은 봐준다 */
export class Hold {
  constructor(seconds, grace = 0.12) { this.seconds = seconds; this.grace = grace; this.reset(); }
  update(on, dt) { if (on) { this.gap = 0; this.time += dt; } else if ((this.gap += dt) > this.grace) this.time = Math.max(0, this.time - dt * 2); return clamp(this.time / this.seconds); }
  reset() { this.time = 0; this.gap = 0; }
}
