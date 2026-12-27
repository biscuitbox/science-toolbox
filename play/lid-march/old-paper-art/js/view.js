// 무대 그리기. 싸움 규칙(battle.js)이 돌려준 일들을 박자에 맞춰 보여 준다.
import { FOES, ITEMS } from './data.js';
import { scene, jar, foe, foeTop, omen, goal, shot, scraps, squash, label, ease, INK, PAPER } from './paint.js';

const lerp = (a, b, k) => a + (b - a) * k, clamp = v => Math.min(1, Math.max(0, v));
export class View {
  constructor(canvas) { this.canvas = canvas; this.c = canvas.getContext('2d'); this.calm = false; this.reset(null); }
  reset(battle) {
    this.battle = battle; this.x = battle?.x ?? 200; this.cam = this.x - 200; this.path = null; this.shots = []; this.bits = []; this.words = []; this.foes = new Map(battle?.foes.map(f => [f.id, { hp: f.hp, hurt: -9, gone: null, act: null, at: -9 }]) ?? []);
    Object.assign(this, { heat: 0, hotAt: -9, burst: -9, sing: null, fail: -9, guard: -9, tap: -9, shake: 0, shakeAt: -9, ouch: -9, big: -9, top: 0, ring: null, bundle: null, charged: false, wrapped: false, cracked: new Set(), joy: false });
  }
  /** 북을 친 순간: 장독들이 움찔하고 땅에서 북 색 고리가 퍼진다 */
  hit(t, color, perfect) { this.tap = t; this.ring = { t, color, perfect }; }
  bump(t, n) { if (!this.calm) { this.shake = n; this.shakeAt = t; } }
  word(t, s, x, y, size, color) { this.words.push({ t, s, x, y, size, color }); }
  /** 싸움에서 일어난 일 하나를 화면에 옮긴다. t: 지금(초), beat: 한 박(초) */
  show(e, t, beat) {
    const f = e.foe !== undefined && e.foe !== null ? this.battle.foes[e.foe] : null, v = f && this.foes.get(f.id), top = f && foeTop(f.kind);
    switch (e.type) {
      case 'move': this.path = { from: this.x, to: e.to, t, d: beat * 3.8 }; break;
      case 'shoot': this.shots.push({ t, d: beat * 0.35, unit: e.unit, foe: f, big: e.mighty }); break;
      case 'hurt': v.hp = Math.max(0, v.hp - e.n); v.hurt = t; v.weak = e.weak; this.word(t, String(e.n), f.x + (Math.random() - 0.5) * 40, top * 0.75, e.weak ? 30 : e.n > 20 ? 74 : 46, e.weak ? '#D3EFFC' : e.n > 20 ? '#FFC72E' : PAPER); if (!e.weak) { this.bits.push({ t, x: f.x, y: top * 0.5, star: true, big: e.n > 20 }); this.bump(t, e.n > 20 ? 13 : 4); } break;
      case 'down': v.gone = t; this.bits.push({ t, x: f.x, y: top * 0.4, color: '#FFC72E' }, { t, x: f.x, y: top * 0.6, color: '#F0523D', seed: 0.5 }); break;
      case 'foe': v.act = e.act; v.at = t; this.guard = e.guard ? t : this.guard; if (e.act !== 'wrap') { this.bump(t, e.guard ? 5 : 14); this.bits.push({ t, x: this.x + 40, y: 60, star: true, big: !e.guard }); } if (!e.guard && e.n) this.ouch = t; this.word(t, e.guard ? '막았다!' : e.n ? `-${e.n}` : '', this.x - 60, 200, e.guard ? 64 : 84, e.guard ? '#7DD66B' : '#FF5A45'); break;
      case 'short': this.word(t, '조금 더 앞으로!', this.x + 160, 230, 40, PAPER); break;
      case 'fever': this.big = t; if (!this.heat) this.hotAt = t; this.heat = e.heat; this.bump(t, 9); this.word(t, e.heat > 1 ? '더 뜨겁게!' : '피버!', this.x + 170, 330, 110, '#FFC72E'); break;
      case 'calm': this.heat = 0; this.hotAt = t; break;
      case 'burst': this.burst = this.big = t; this.bump(t, 20); this.word(t, '뚜껑 폭발!', this.x + 220, 340, 100, '#FFC72E'); break;
      case 'charge': this.charged = true; if (e.up) this.word(t, `+${e.up}`, this.x, 210, 44, '#7DD66B'); break;
      case 'wrap': this.wrapped = true; break; case 'unwrap': this.wrapped = false; break;
      case 'crack': this.cracked.add(e.foe); this.word(t, '쩍!', f.x, 260, 70, '#FFC72E'); break;
      case 'bundle': this.bundle = { t, kind: e.kind }; break;
      case 'gone': if (this.bundle) this.bundle.off = t; break;
      case 'item': this.word(t, ITEMS[e.kind].name + '!', this.x + 60, 290, 70, ITEMS[e.kind].color); this.bits.push({ t, x: this.x + 60, y: 250, color: ITEMS[e.kind].color }); this.bundle = null; break;
      case 'shield': this.word(t, '솥뚜껑!', this.x, 250, 56, '#D5DEE5'); break;
    }
  }
  resize() { const r = this.canvas.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), w = Math.round(r.width * d), h = Math.round(r.height * d); if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; } return [w, h]; }
  /** t: 지금(초), pos: 박 단위 위치, zone: 구역, face: 부대 표정을 정하는 상태 */
  draw(t, pos, zone, beat) {
    const [w, h] = this.resize(); if (!w || !h) return; const { c, battle: b } = this;
    // 좁은 화면에서도 부대와 앞의 방해꾼이 함께 보이게, 보이는 너비를 1000 밑으로 줄이지 않는다
    const k = Math.min(h / (this.zoom ?? 640), w / (this.zoom ? 620 : 1000)), W = w / k, H = h / k, G = H - (this.zoom ? H * 0.3 : 74), p = ((pos % 1) + 1) % 1;
    if (this.path) { const u = clamp((t - this.path.t) / this.path.d), step = Math.floor(u * 4), q = u * 4 - step; this.x = lerp(this.path.from, this.path.to, u >= 1 ? 1 : (step + ease(q * 1.7)) / 4); if (u >= 1) this.path = null; }
    const want = this.x - Math.min(W * 0.36, 460); this.cam = this.calm ? want : lerp(this.cam, want, 0.09); if (Math.abs(this.cam - want) > 900) this.cam = want;
    const heat = this.heat ? ease((t - this.hotAt) / 0.7) : this.hotAt > 0 ? 1 - ease((t - this.hotAt) / 0.7) : 0, sh = this.shake * Math.max(0, 1 - (t - this.shakeAt) / 0.28);
    c.setTransform(k, 0, 0, k, 0, 0); c.globalAlpha = 1;
    c.save(); if (sh > 0) c.translate(Math.sin(t * 90) * sh, Math.cos(t * 77) * sh * 0.7);
    scene(c, zone, this.cam, W, H, G, this.calm ? 0 : t, clamp(heat));
    if (sh > 0) { c.fillStyle = INK; c.fillRect(-30, H - 6, W + 60, 40); }
    c.save(); c.translate(-this.cam, 0);
    if (this.ring && t - this.ring.t < 0.45) { const u = (t - this.ring.t) / 0.45; for (const j of this.ring.perfect ? [0, 1] : [0]) { c.globalAlpha = 1 - u; c.strokeStyle = this.ring.color; c.lineWidth = 16 * (1 - u) + 2; c.beginPath(); c.ellipse(this.x - 90, G + 6, 90 + ease(u) * (320 - j * 110), 18 + ease(u) * (48 - j * 16), 0, 0, 7); c.stroke(); } c.globalAlpha = 1; }
    if (b?.stage.end < 1e6) goal(c, b.stage.end, G, zone);
    if (b) this.#foes(c, t, G, p); this.#army(c, t, pos, p, G, beat);
    for (const s of this.shots) { const u = (t - s.t) / s.d; if (u < 0 || u > 1) continue; const a = this.#seat(s.unit), tx = s.foe ? s.foe.x : this.x + 330, ty = s.foe ? G - foeTop(s.foe.kind) * 0.5 : G; shot(c, [a.x, G - a.top], [tx, ty], u, s.big, a.kind); }
    this.shots = this.shots.filter(s => t - s.t < s.d);
    for (const s of this.bits) { const u = (t - s.t) / (s.star ? 0.2 : 0.5); if (u < 0 || u > 1) continue; if (s.star) this.#star(c, s.x, G - s.y, (s.big ? 105 : 52) * (0.5 + ease(u) * 0.6), 1 - u * u, s.big); else scraps(c, s.x, G - s.y, u, s.color, s.seed); }
    this.bits = this.bits.filter(s => t - s.t < 0.6);
    if (this.bundle) this.#bundle(c, t, G, this.top / k);
    const since = t - this.burst; if (since > 0 && since < 0.7) for (let i = 0; i < (this.calm ? 1 : 3); i++) { const u = clamp(since / 0.7 - i * 0.1); c.globalAlpha = 1 - u; c.strokeStyle = ['#FFC72E', '#F0523D', PAPER][i]; c.lineWidth = (this.calm ? 9 : 34) * (1 - u) + 3; c.beginPath(); c.arc(this.x, G - 100, 60 + u * (this.calm ? 200 : 800), Math.PI, 0); c.stroke(); } c.globalAlpha = 1;
    for (const o of this.words) { const u = (t - o.t) / 1.1; if (u > 1 || !o.s) continue; c.globalAlpha = u > 0.7 ? (1 - u) / 0.3 : 1; const z = o.size * (0.75 + ease(u * 8) * 0.25); c.font = `${z}px "Bagel Fat One"`; const half = c.measureText(o.s).width / 2 + 24; label(c, o.s, Math.min(this.cam + W - half, Math.max(this.cam + half, o.x)), Math.min(G - 40, Math.max(this.top / k + z * 0.6 + 8, G - o.y - ease(u * 2) * 34)), z, o.color); } c.globalAlpha = 1;
    this.words = this.words.filter(o => t - o.t < 1.1);
    c.restore(); c.restore();
  }
  #star(c, x, y, r, a, big) { c.globalAlpha = a; c.beginPath(); for (let i = 0; i < 20; i++) { const q = i / 20 * Math.PI * 2, d = i % 2 ? r * 0.5 : r * (1 + (i % 4) * 0.1); c.lineTo(x + Math.cos(q) * d, y + Math.sin(q) * d); } c.closePath(); c.lineWidth = 8; c.strokeStyle = INK; c.lineJoin = 'round'; c.stroke(); c.fillStyle = big ? '#FFC72E' : PAPER; c.fill(); c.globalAlpha = 1; }
  #bundle(c, t, G, top) {
    const { kind, off } = this.bundle, u = clamp((t - this.bundle.t) / 0.7), up = off ? ease((t - off) / 0.8) * 700 : 0; if (off && t - off > 0.8) { this.bundle = null; return; }
    const x = this.x + 60 + Math.sin(t * 2) * 12, y = Math.max(top + 150, G - 250) - (1 - ease(u)) * 420 - up + Math.sin(t * 3.4) * 8;
    c.save(); c.translate(x, y); c.rotate(Math.sin(t * 2) * 0.09); c.lineJoin = 'round'; const it = ITEMS[kind], draw = (path, fill) => { c.strokeStyle = PAPER; c.lineWidth = 14; c.stroke(path); c.strokeStyle = INK; c.lineWidth = 8; c.stroke(path); c.fillStyle = fill; c.fill(path); };
    c.strokeStyle = INK; c.lineWidth = 4; for (const s of [-1, 0, 1]) { c.beginPath(); c.moveTo(s * 50, -78); c.lineTo(0, -28); c.stroke(); }
    draw(new Path2D('M-62 -74Q-56 -132 0 -134Q56 -132 62 -74Q42 -88 21 -74Q0 -88 -21 -74Q-42 -88 -62 -74Z'), PAPER); draw(new Path2D('M-40 6C-44 -22 -18 -28 -5 -32L-22 -46L0 -38L22 -46L5 -32C18 -28 44 -22 40 6C38 26 -38 26 -40 6Z'), it.color);
    label(c, it.name, 0, 48, 30, PAPER); c.restore();
  }
  #foes(c, t, G, p) {
    const b = this.battle, sq = squash(p, this.calm ? 0.2 : 0.6);
    for (const f of [...b.foes].reverse()) {
      const v = this.foes.get(f.id); if (v.gone && t - v.gone > 0.12) continue; if (f.x < this.cam - 250 || f.x > this.cam + 2600) continue;
      const near = f.x - this.x < 540, d = t - v.at, hitting = d < 0.55, act = this.mine && near ? b.intent(f) : hitting ? v.act : this.opened?.has(f.id) ? 'open' : null; let x = f.x, hop = 0, spin = 0;
      if (hitting && ['dash', 'hit', 'big'].includes(v.act)) { const lunge = Math.sin(clamp(d / 0.5) * Math.PI); x -= lunge * (v.act === 'dash' ? Math.max(60, f.x - this.x - 60) : FOES[f.kind].boss ? 60 : 85); hop = lunge * 26; if (v.act === 'dash') spin = -lunge * 2; }
      foe(c, f.kind, x, G, { t: this.calm ? 0 : t, act: this.mine && ['big', 'open'].includes(act) ? act : act === 'open' ? act : null, hurt: clamp(1 - (t - v.hurt) / 0.25), shut: t - v.hurt < 0.3, weak: v.weak, hop, spin, sq, cracked: f.cracked });
      const top = foeTop(f.kind);
      if (v.hp < f.max || near) { const w = FOES[f.kind].boss ? 210 : 74; c.fillStyle = INK; c.beginPath(); c.roundRect(f.x - w / 2 - 4, G - top - 22, w + 8, 16, 8); c.fill(); c.fillStyle = '#F0523D'; c.beginPath(); c.roundRect(f.x - w / 2, G - top - 18, Math.max(3, w * v.hp / f.max), 8, 4); c.fill(); }
      if (this.mine && near && v.hp > 0 && t - this.big > 0.9) omen(c, act, top > 230 ? f.x - FOES[f.kind].w / 2 - 40 : f.x, G - (top > 230 ? 275 : top + 62), this.calm ? 0 : t);      // 키 큰 우두머리의 예고는 위쪽 판에 가리지 않게 옆에 띄운다
    }
  }
  #units() { return this.battle?.units ?? ['tong', 'kko', 'gil', 'tong', 'kko', 'gil'].map(kind => ({ kind })); }
  #seat(i) { const u = this.#units(), kind = u[i].kind; return { x: this.x - i * (u.length > 7 ? 54 : 62) + 24, kind, top: { tong: 130, gil: 165, kko: 95 }[kind] }; }
  #army(c, t, pos, p, G, beat) {
    const units = this.#units(), sing = this.sing, bursting = t - this.burst < 0.8;
    for (let i = units.length - 1; i >= 0; i--) {
      const s = this.#seat(i), late = (i % 3) * 0.03, tap = clamp(1 - (t - this.tap - late) / 0.16), failed = t - this.fail < beat * 2.5; let lid = this.heat ? 13 + Math.sin(t * 13 + i) * 5 : 0, hop = 0, face = 'calm', tilt = this.heat ? Math.sin(t * 9 + i) * 0.13 : 0, arms = 0.12, step = 0, guard = 0, lean = 0;
      if (sing) {
        // 글자마다 뚜껑이 튀어 오른다: 뚜껑이 곧 입이다
        const n = Math.floor(pos) % 4, part = sing.parts[n] ?? 1, q = (p * part) % 1, open = q < 0.12 ? ease(q / 0.12) : q < 0.75 ? 1 - ease((q - 0.35) / 0.4) : 0;
        lid = Math.max(lid, open * (n === 3 ? 34 : 23)); tilt = open * 0.16 * (i % 2 ? 1 : -1); face = 'sing'; hop = Math.sin(clamp(p * 1.5) * Math.PI) * (sing.id === 'march' ? 22 : 11); arms = 0.35 + open * 0.55;
        if (sing.id === 'march') { step = Math.floor(pos) % 2 ? 1 : -1; lean = step * 0.09; }
        if (sing.id === 'guard') { guard = ease(n + p); hop *= 0.3; face = 'calm'; }
        if (sing.id === 'attack' && n >= 2 && s.kind === 'kko') hop = Math.sin(clamp(p * 1.3) * Math.PI) * 66;
        if (sing.id === 'charge') { lid = Math.max(lid, 5 + n * 5); hop = Math.sin(t * 34 + i) * (n + 1); }
        if (sing.id === 'burst' && n === 3) hop = Math.sin(clamp(p * 1.4) * Math.PI) * 90;
      }
      if (bursting) lid = 40 + 150 * Math.sin(clamp((t - this.burst) / 0.8) * Math.PI);
      if (failed) { lid = 0; face = 'flat'; tilt = 0.17 * (i % 2 ? 1 : -1); arms = 0; }
      if (this.joy) { face = 'sing'; hop = Math.abs(Math.sin(t * 5.5 + i)) * 36; lid = 12 + Math.abs(Math.sin(t * 5.5 + i)) * 20; arms = 0.95; }
      if (t - this.guard < 0.3) lean -= 0.12 * (1 - (t - this.guard) / 0.3);
      // 막지 못하고 맞으면 뒤로 밀리고 뚜껑이 들썩인다
      const pain = clamp(1 - (t - this.ouch - late) / 0.45); if (pain > 0 && t >= this.ouch) { lean -= 0.3 * pain; face = 'flat'; lid = Math.max(lid, 32 * pain); s.x -= 30 * pain * (this.calm ? 0.3 : 1); }
      const m = this.calm ? 0.2 : 1, sq = squash(p, m); if (tap > 0) { sq[0] += tap * 0.09 * m; sq[1] -= tap * 0.12 * m; lid = Math.max(lid, tap * 9); }
      jar(c, s.kind, s.x, G + (i % 2) * 9, { lid: this.calm ? Math.min(lid, 16) : lid, tilt: tilt * m, hop: hop * m, lean: lean * m, sq, face, arms, step: step * m, guard, scale: this.heat ? 1.09 : 1, glow: this.charged, wrapped: this.wrapped && i === 0 });
    }
    if (sing && !this.calm) { const n = Math.floor(pos) % 4, s = this.#seat(0); label(c, sing.text[n], s.x - 60, G - 205 - Math.sin(clamp(p * 2) * Math.PI) * 14, 54, sing.right ? PAPER : '#FFF6E0'); }
  }
}
