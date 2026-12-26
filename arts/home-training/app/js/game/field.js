// 디펜스 판: 몬스터가 오른쪽(x=1)에서 성문(x=0)으로 걸어오고, 운동 한 번마다 탑이 쏜다. 화면 없이 계산만 한다.
import { MONSTERS } from './data.js';

export const HEARTS = 5, TOWER_MAX = 3;
const TOWER_POWER = 9, EVERY = 2.5, GATE = 0.02;       // 탑은 단계마다 한 물결에 9쯤 돕고, 2.5초마다 쏜다

export class Field {
  /** share: 한 사람이 내는 힘의 몫(둘이 함께 막으면 0.5) */
  constructor({ share = 1 } = {}) { this.share = share; this.hearts = HEARTS; this.towers = []; this.foes = []; this.time = 0; this.down = []; this.falls = 0; this.events = []; this.fireAt = 0; }

  /** 새 물결. foes: 몬스터 이름들, hp: 물결 전체 체력, seconds: 한 세트에 걸리는 시간 */
  wave(foes, { hp = 100, seconds, boss = false }) {
    this.seconds = seconds; this.time = 0; this.fireAt = EVERY;
    const n = foes.length, arrive = i => (seconds * 1.45 * (i + 1)) / n + 7;           // 제때 하면 닿기 전에 물리칠 수 있는 시각
    this.speed = 1 / (boss ? seconds * 1.6 + 7 : arrive(0));
    this.foes = foes.map((id, i) => ({ id, boss, hp: hp / n, max: hp / n, x: 1.02, wait: boss ? 0 : arrive(i) - arrive(0), slow: 0, hurt: -9, bump: -9 }));
  }
  /** 대장이 쉬는 사이 물러난다(남은 체력은 그대로) */
  regroup(seconds) { this.seconds = seconds; this.time = 0; this.fireAt = EVERY; this.speed = 1 / (seconds * 1.6 + 7); for (const f of this.alive) { f.x = Math.max(f.x, 0.9); f.slow = 0; } }
  get alive() { return this.foes.filter(f => f.hp > 0); }
  get onField() { return this.alive.filter(f => f.wait <= 0).sort((a, b) => a.x - b.x); }
  get clear() { return !this.alive.length; }

  build(group) {
    const t = this.towers.find(t => t.group === group);
    if (t) t.level = Math.min(TOWER_MAX, t.level + 1); else this.towers.push({ group, level: 1, shot: -9 });
    return t ?? this.towers.at(-1);
  }

  update(dt) {
    this.time += dt;
    const row = this.onField;
    for (const f of this.alive) {
      if (f.wait > 0) { f.wait -= dt; continue; }
      f.slow = Math.max(0, f.slow - dt);
      const before = row[row.indexOf(f) - 1];
      f.x -= this.speed * dt * (f.slow > 0 ? 0.45 : 1);
      if (before && !f.boss) f.x = Math.max(f.x, before.x + 0.09);                       // 앞 몬스터와 겹치지 않게
      if (f.x <= GATE) {                                                               // 성문에 부딪히면 튕겨 난다
        f.x = 0.4; f.bump = this.time; this.hearts = Math.max(0, this.hearts - 1); this.events.push({ type: 'bump', foe: f });
        if (!this.hearts) { this.falls++; this.events.push({ type: 'fall' }); }
      }
    }
    if (this.time >= this.fireAt) {
      this.fireAt += EVERY;
      for (const t of this.towers) if (this.onField.length) this.shoot(t.group, (TOWER_POWER * t.level * EVERY) / this.seconds, { auto: true });
    }
  }
  /** 성문이 열렸을 때: 몬스터를 물리고 성문을 고친다 */
  recover() { this.hearts = HEARTS; for (const f of this.alive) if (f.wait <= 0) f.x = Math.max(f.x, 0.85); }

  /** 탑이 쏜다. 묶음마다 노리는 몬스터와 효과가 다르다 */
  shoot(group, value, { auto = false, who = 0, sharp = false } = {}) {
    let row = this.onField;
    if (!row.length) { const next = this.alive.sort((a, b) => a.wait - b.wait)[0]; if (!next) return 0; const w = next.wait; for (const f of this.alive) f.wait -= w; row = [next]; }  // 다음 몬스터를 불러온다
    const t = this.towers.find(t => t.group === group); if (t) t.shot = this.time;
    const v = value * (auto ? 1 : this.share);
    const targets = group === 'leg' ? row.map(f => [f, row.length > 1 ? 1.15 / row.length : 1]) : group === 'arm' ? [[row.reduce((a, b) => (b.hp > a.hp ? b : a)), 1.05]] : [[row[0], 1]];
    let done = 0;
    for (const [f, k] of targets) {
      const weak = MONSTERS[f.id].weak === group, hit = v * k * (weak ? 1.25 : 1), real = Math.min(f.hp, hit);
      f.hp -= hit; if (f.hp < 0.5) f.hp = 0; f.hurt = this.time; done += real;
      if (group === 'core') f.x = Math.min(1, f.x + (f.boss ? 0.01 : 0.025) * (auto ? 0.4 : 1));
      if (group === 'flex') f.slow = 1.6;
      this.events.push({ type: 'hit', foe: f, group, value: hit, weak, auto, who, sharp });
      if (!f.hp) { this.down.push(f.id); this.events.push({ type: 'down', foe: f }); }
    }
    return done;
  }
  heal() { if (this.hearts < HEARTS) { this.hearts++; this.events.push({ type: 'heal' }); } }
  /** 쌓인 일을 꺼낸다 */
  take() { const e = this.events; this.events = []; return e; }
}
