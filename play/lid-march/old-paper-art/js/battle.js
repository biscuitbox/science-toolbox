// 싸움 규칙. 장독 차례마다 step(구호)를 한 번 부르면 결과와 함께 화면이 보여 줄 일들을 돌려준다. 화면 없이 계산만 한다.
import { UNITS, FOES } from './data.js';

export const FEVER_AT = 5, HOT_AT = 10, STEP = 270, GAP = 130, SIGHT = 520;

export class Battle {
  /** stage: data.js의 단계, spices: { pepper, salt, rice } 고른 횟수, easy: 1보다 작으면 덜 아프다 */
  constructor(stage, spices = {}, easy = 1) {
    const { pepper = 0, salt = 0, rice = 0 } = spices;
    this.stage = stage; this.attack = 1 + pepper * 0.08; this.armor = Math.max(0.4, 1 - salt * 0.06) * easy;
    this.max = this.hp = 80 + rice * 10 + stage.army.reduce((a, b) => a + b, 0) * 4;
    this.units = ['tong', 'kko', 'gil'].flatMap(k => Array.from({ length: stage.army[{ tong: 0, gil: 1, kko: 2 }[k]] }, () => ({ kind: k })));
    let id = 0;
    // 뒤 구역일수록 튼튼하고 아프다. 같은 방해꾼끼리만 차례를 엇갈리게 해, 막기만 하다 끝나지 않게 한다
    this.level = 1 + stage.zone * 0.14;
    this.foes = stage.foes.flatMap(([x, names]) => names.split(' ').map((kind, i, all) => { const hp = Math.round(FOES[kind].hp * (FOES[kind].boss ? 1 : this.level)); return { id: id++, kind, x: x + i * 95, hp, max: hp, turn: all.slice(0, i).filter(k => k === kind).length, cracked: false }; }));
    Object.assign(this, { x: 200, combo: 0, best: 0, charged: false, wrapped: false, turns: 0, hits: 0, perfects: 0, caught: 0, over: null, bundle: null, oil: 0, lid: false, downs: 0, since: 0 });
  }
  get fever() { return this.combo >= FEVER_AT; }
  /** 피버 단계: 0 보통, 1 피버, 2 더 뜨거운 피버 */
  get heat() { return this.combo >= HOT_AT ? 2 : this.fever ? 1 : 0; }
  get alive() { return this.foes.filter(f => f.hp > 0); }
  /** 부대가 보이는 거리에 있는 방해꾼. 이들만 움직인다 */
  get near() { return this.alive.filter(f => f.x - this.x < SIGHT); }
  intent(f) { const d = FOES[f.kind]; return d.acts[f.turn % d.acts.length]; }
  /** 지금 하면 좋은 구호 */
  advice() {
    const near = this.near, acts = near.map(f => this.intent(f));
    const pain = near.reduce((s, f) => s + (FOES[f.kind][this.intent(f)] ?? 0), 0);
    if (acts.some(a => a === 'big' || a === 'dash' || a === 'wrap') || pain >= 11) return 'guard';
    const front = this.#targets(480)[0];
    if (!front || front.x - this.x > 300) return 'march';
    const shut = FOES[front.kind].armor && this.intent(front) !== 'open';
    if (this.fever && !shut && front.hp > 40) return 'burst';
    return shut && !this.charged ? 'charge' : 'attack';
  }
  #targets(reach, fly = true) { return this.alive.filter(f => f.x - this.x <= reach && (fly || !FOES[f.kind].air)).sort((a, b) => a.x - b.x); }
  #hurt(f, power, beat, ev, by) {
    const d = FOES[f.kind], open = this.intent(f) === 'open';
    const n = Math.max(1, Math.round(power * (d.armor && !open && !this.mighty ? d.armor : 1) * (f.cracked ? 1.6 : 1)));
    f.hp = Math.max(0, f.hp - n); ev.push({ beat, type: 'hurt', foe: f.id, n, by, weak: !!d.armor && !open && !this.mighty });
    if (!f.hp) { this.downs++; ev.push({ beat: beat + 0.15, type: 'down', foe: f.id }); }
  }
  /** 두 번째마다 물리친 방해꾼이, 우두머리와 싸울 때는 다섯 차례마다 보따리가 떨어진다. 그다음 두 차례 안에 받지 않으면 날아간다 */
  #bundles(ev) {
    if (this.bundle && --this.bundle.left <= 0) { this.bundle = null; ev.push({ beat: 0, type: 'gone' }); }
    this.since++; const boss = this.near.some(f => FOES[f.kind].boss);
    if (this.bundle || this.over || !((this.downs && this.downs % 2 === 0 && this.dropped !== this.downs) || (boss && this.since >= 5))) return;
    this.dropped = this.downs; this.since = 0;
    // 지금 도움이 되는 것부터. 같은 것이 이어서 나오지 않는다
    const order = this.hp < this.max * 0.5 ? ['kimchi', 'lid', 'soda', 'bomb', 'oil'] : this.fever ? ['oil', 'bomb', 'lid'] : ['bomb', 'soda', 'oil', 'lid'];
    this.bundle = { kind: order.filter(k => k !== this.prevItem)[0], left: 3 };      // 떨어진 차례와 그다음 두 차례 동안 받을 수 있다
    this.prevItem = this.bundle.kind;
    ev.push({ beat: 3.4, type: 'bundle', kind: this.bundle.kind });
  }
  /** 보따리를 받는다. beat: 장독 차례의 지금 박 */
  take(beat = 0) {
    if (!this.bundle || this.over) return [];
    const { kind } = this.bundle, ev = [{ beat, type: 'item', kind }]; this.bundle = null; this.caught++;
    if (kind === 'kimchi') { const up = Math.min(this.max - this.hp, Math.round(this.max * 0.3)); this.hp += up; ev[0].dhp = up; }
    if (kind === 'lid') this.lid = true;
    if (kind === 'oil') this.oil = 3;
    if (kind === 'soda' && !this.fever) { this.combo = FEVER_AT; ev.push({ beat, type: 'fever', heat: 1 }); }
    if (kind === 'bomb') { this.mighty = true; for (const f of this.#targets(620)) this.#hurt(f, 26 * this.attack, beat + 0.6, ev, 'bomb'); this.#finish(); }
    return ev;
  }
  #finish() { if (this.hp <= 0) { this.hp = 0; this.over = 'lose'; } else if (!this.alive.length && this.x >= this.stage.end - 260) this.over = 'win'; }

  /**
   * call: { id, perfect, right } (beat.js read의 결과). id가 null이면 구호 실패
   * 돌려주는 값: [{ beat: 장독 차례 첫 박에서 떨어진 박, type, ... }]
   */
  step(call) {
    if (this.over) return [];
    const ev = [], id = call.id, was = this.heat; this.turns++;
    const full = (call.right ?? []).every(Boolean), q = !id ? 0 : call.perfect >= 3 && full ? 1.3 : full ? 1.1 : 0.85;
    if (id) { this.combo++; this.hits++; if (q === 1.3) this.perfects++; } else this.combo = 0;
    this.best = Math.max(this.best, this.combo);
    if (this.heat > was) ev.push({ beat: 0, type: 'fever', heat: this.heat }); if (was && !this.heat) ev.push({ beat: 0, type: 'calm' });
    const boost = this.attack * q * [1, 1.5, 1.9][this.heat] * (this.oil > 0 ? 1.5 : 1) * (this.wrapped && id !== 'march' ? 0.5 : 1);
    this.mighty = id === 'burst' || (id === 'attack' && this.charged);

    if (id === 'march') {
      const wall = this.alive.reduce((m, f) => Math.min(m, f.x - GAP - FOES[f.kind].w / 2), Infinity), to = Math.max(this.x, Math.min(this.x + STEP * (this.fever ? 1.25 : 1), wall)), stuck = to - this.x < 20;
      ev.push({ beat: 0, type: 'move', from: this.x, to }); this.x = to;
      if (stuck) { const t = this.#targets(260, false)[0]; if (t) this.#hurt(t, 4 * boost, 3, ev, 'tong'); }
    }
    if (id === 'attack') {
      const charge = this.charged ? 2.5 : 1; let any = false;
      this.units.forEach((u, i) => {
        const d = UNITS[u.kind], t = this.#targets(d.reach, d.fly)[0], beat = 2 + (i % 4) * 0.25 + (u.kind === 'gil' ? 0.35 : 0.2);
        ev.push({ beat: beat - 0.35, type: 'shoot', unit: i, foe: t?.id ?? null, land: beat, mighty: this.charged });
        if (t) { any = true; this.#hurt(t, d.power * boost * charge, beat, ev, u.kind); }
      });
      if (!any) ev.push({ beat: 3, type: 'short' });
      this.charged = false;
    }
    if (id === 'burst') {
      ev.push({ beat: 3, type: 'burst' });
      for (const f of this.#targets(620)) this.#hurt(f, 46 * boost, 3.2, ev, 'burst');
      this.combo = 0; this.charged = false; ev.push({ beat: 3.9, type: 'calm' });
    }
    if (id === 'charge') { this.charged = true; const up = Math.min(this.max - this.hp, Math.round(this.max * 0.06)); this.hp += up; ev.push({ beat: 3, type: 'charge', up, dhp: up }); }
    if (id && id !== 'march' && this.wrapped) { this.wrapped = false; ev.push({ beat: 3.6, type: 'unwrap' }); }

    if (this.oil > 0) this.oil--;
    for (const f of this.near) this.#act(f, id === 'guard', ev);
    this.#bundles(ev);
    this.#finish();
    return ev.sort((a, b) => a.beat - b.beat);
  }
  #act(f, guard, ev) {
    const d = FOES[f.kind], act = this.intent(f), beat = 3.3, pain = d[act] ?? 0;
    f.turn++; f.cracked = false;
    if (act === 'rest') return;
    if (act === 'open') { ev.push({ beat: 0, type: 'open', foe: f.id }); return; }
    const shield = this.lid && !guard && pain > 0; if (shield) { this.lid = false; guard = true; ev.push({ beat, type: 'shield' }); }
    const n = Math.round(pain * (d.boss ? 1 : this.level) * this.armor * (guard ? act === 'hit' ? 0.25 : 0.15 : 1));
    const before = this.hp; this.hp = Math.max(0, this.hp - n);
    ev.push({ beat, type: 'foe', act, foe: f.id, n, guard, dhp: before - this.hp && this.hp - before });
    if (act === 'wrap' && !guard) { this.wrapped = true; ev.push({ beat, type: 'wrap' }); }
    if (guard && act === 'dash') { this.mighty = true; this.#hurt(f, 22 * this.attack, beat + 0.1, ev, 'guard'); }
    if (guard && act === 'big' && d.crack) { f.cracked = true; ev.push({ beat: beat + 0.2, type: 'crack', foe: f.id }); }
  }
  /** 뚜껑 훈장 0~3개 */
  medals() {
    if (this.over !== 'win') return 0;
    const good = this.hits / Math.max(1, this.turns);
    return 1 + (good >= 0.7 ? 1 : 0) + (good >= 0.85 && this.hp >= this.max * 0.5 ? 1 : 0);
  }
}
