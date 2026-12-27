// 무대 그리기. 싸움 규칙(battle.js)이 돌려준 일들을 박자에 맞춰 보여 준다.
import { FOES, ITEMS } from './data.js';
import { scene, jar, foe, foeTop, omen, goal, shot, scraps, gift, star, gauge, ring, speech, squash, label, half, ease, fit, block, INK, PAPER, GOLD, RED, U } from './paint.js';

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
      case 'hurt': { const n = this.words.length; v.hp = Math.max(0, v.hp - e.n); v.hurt = t; v.weak = e.weak; this.word(t, String(e.n), f.x + (n % 3 - 1) * 64, top * 0.75 + (n % 4) * 40, e.weak ? 30 : e.n > 20 ? 74 : 46, e.weak ? '#D3EFFC' : e.n > 20 ? GOLD : PAPER); if (!e.weak) { this.bits.push({ t, x: f.x, y: top * 0.5, star: true, big: e.n > 20 }); this.bump(t, e.n > 20 ? 13 : 4); } break; }
      case 'down': v.gone = t; this.bits.push({ t, x: f.x, y: top * 0.4, color: GOLD }, { t, x: f.x, y: top * 0.6, color: RED, seed: 0.5 }); break;
      case 'foe': v.act = e.act; v.at = t; this.guard = e.guard ? t : this.guard; if (e.act !== 'wrap') { this.bump(t, e.guard ? 5 : 14); this.bits.push({ t, x: this.x + 40, y: 60, star: true, big: !e.guard }); } if (!e.guard && e.n) this.ouch = t; this.word(t, e.guard ? '막았다!' : e.n ? `-${e.n}` : '', this.x - 60, 200, e.guard ? 64 : 84, e.guard ? '#7DD66B' : '#ff7a5c'); break;
      case 'short': this.word(t, '조금 더 앞으로!', this.x + 160, 230, 40, PAPER); break;
      case 'fever': this.big = t; if (!this.heat) this.hotAt = t; this.heat = e.heat; this.bump(t, 9); this.word(t, e.heat > 1 ? '더 뜨겁게!' : '피버!', this.x + 170, 400, 110, GOLD); break;
      case 'calm': this.heat = 0; this.hotAt = t; break;
      case 'burst': this.burst = this.big = t; this.bump(t, 20); this.word(t, '뚜껑 폭발!', this.x + 220, 340, 100, GOLD); break;
      case 'charge': this.charged = true; if (e.up) this.word(t, `+${e.up}`, this.x, 210, 44, '#7DD66B'); break;
      case 'wrap': this.wrapped = true; break; case 'unwrap': this.wrapped = false; break;
      case 'crack': this.cracked.add(e.foe); this.word(t, '쩍!', f.x, 260, 70, GOLD); break;
      case 'bundle': this.bundle = { t, kind: e.kind }; break;
      case 'gone': if (this.bundle) this.bundle.off = t; break;
      case 'item': this.word(t, ITEMS[e.kind].name + '!', this.x + 60, 290, 70, ITEMS[e.kind].color); this.bits.push({ t, x: this.x + 60, y: 250, color: ITEMS[e.kind].color }); this.bundle = null; break;
      case 'shield': this.word(t, '솥뚜껑!', this.x, 250, 56, '#D5DEE5'); break;
    }
  }
  /** t: 지금(초), pos: 박 단위 위치, zone: 구역, beat: 한 박(초) */
  draw(t, pos, zone, beat) {
    // 좁은 화면에서도 부대와 앞의 방해꾼이 함께 보이게, 보이는 너비를 1000쯤 밑으로 줄이지 않는다
    const [W, H, k] = fit(this.canvas, (w, h) => Math.min(h / (this.zoom ?? 640), w / (this.zoom ? 620 : 1000))); if (!W) return; const { c, battle: b } = this, top = this.top / k, G = Math.round((H - (this.zoom ? H * 0.3 : 74)) / U) * U, p = ((pos % 1) + 1) % 1;
    if (this.path) { const u = clamp((t - this.path.t) / this.path.d), step = Math.floor(u * 4), q = u * 4 - step; this.x = lerp(this.path.from, this.path.to, u >= 1 ? 1 : (step + ease(q * 1.7)) / 4); if (u >= 1) this.path = null; }
    const want = this.x - Math.min(W * 0.36, 460); this.cam = this.calm ? want : lerp(this.cam, want, 0.09); if (Math.abs(this.cam - want) > 900) this.cam = want;
    const heat = this.heat ? ease((t - this.hotAt) / 0.7) : this.hotAt > 0 ? 1 - ease((t - this.hotAt) / 0.7) : 0, sh = this.shake * Math.max(0, 1 - (t - this.shakeAt) / 0.28);
    c.save(); if (sh > 0) c.translate(Math.round(Math.sin(t * 90) * sh / U), Math.round(Math.cos(t * 77) * sh * 0.7 / U));
    scene(c, zone, this.cam, W, H, G, this.calm ? 0 : t, clamp(heat));
    if (sh > 0) block(c, -30, H - 6, W + 60, 40, INK);
    c.save(); c.translate(-Math.round(this.cam / U), 0);
    if (this.ring && t - this.ring.t < 0.45) { const u = (t - this.ring.t) / 0.45; for (const j of this.ring.perfect ? [0, 1] : [0]) { c.globalAlpha = 1 - u; ring(c, this.x - 90, G + 12, 90 + ease(u) * (320 - j * 110), 18 + ease(u) * (40 - j * 14), 16 * (1 - u) + 4, this.ring.color); } c.globalAlpha = 1; }
    if (b?.stage.end < 1e6) goal(c, b.stage.end, G, zone);
    this.omens = []; if (b) this.#foes(c, t, G, p, top); this.#army(c, t, pos, p, G, beat);
    for (const s of this.shots) { const u = (t - s.t) / s.d; if (u < 0 || u > 1) continue; const a = this.#seat(s.unit), tx = s.foe ? s.foe.x : this.x + 330, ty = s.foe ? G - foeTop(s.foe.kind) * 0.5 : G; shot(c, [a.x, G - a.top], [tx, ty], u, s.big, a.kind); }
    this.shots = this.shots.filter(s => t - s.t < s.d);
    for (const s of this.bits) { const u = (t - s.t) / (s.star ? 0.2 : 0.5); if (u < 0 || u > 1) continue; if (s.star) star(c, s.x, G - s.y, (s.big ? 105 : 52) * (0.5 + ease(u) * 0.6), s.big); else scraps(c, s.x, G - s.y, u, s.color, s.seed); }
    this.bits = this.bits.filter(s => t - s.t < 0.6);
    if (this.bundle) this.#bundle(c, t, G, top);
    for (const [act, x, y] of this.omens) omen(c, act, x, y, this.calm ? 0 : t);      // 막을 때를 알리는 판은 보따리보다 앞에
    const since = t - this.burst; if (since > 0 && since < 0.7) for (let i = 0; i < (this.calm ? 1 : 3); i++) { const u = clamp(since / 0.7 - i * 0.1); c.globalAlpha = 1 - u; const q = 60 + u * (this.calm ? 200 : 800); ring(c, this.x, G - 60, q, q, (this.calm ? 9 : 34) * (1 - u) + 5, [GOLD, RED, PAPER][i], true); } c.globalAlpha = 1;
    for (const o of this.words) { const u = (t - o.t) / 1.1; if (u > 1 || !o.s || (this.mine && u > 0.4 && /^\d+$/.test(o.s))) continue; c.globalAlpha = u > 0.7 ? (1 - u) / 0.3 : 1; const z = o.size * (u < 0.06 ? 0.7 : 1), e = half(o.s, o.size); label(c, o.s, Math.min(this.cam + W - e, Math.max(this.cam + e, o.x)), Math.min(G - 40, Math.max(top + z * 0.6 + 8, G - o.y - ease(u * 2) * 34)), z, o.color); } c.globalAlpha = 1;
    this.words = this.words.filter(o => t - o.t < 1.1);
    c.restore(); c.restore();
  }
  #bundle(c, t, G, top) {
    const { kind, off } = this.bundle, u = clamp((t - this.bundle.t) / 0.7), up = off ? ease((t - off) / 0.8) * 700 : 0; if (off && t - off > 0.8) { this.bundle = null; return; }
    this.bundle.dx = lerp(this.bundle.dx ?? 60, this.mine && this.omens.some(o => o[1] - this.x < 190) ? -90 : 60, 0.12);      // 예고판이 가까우면 뒤로 비켜 준다
    gift(c, kind, this.x + this.bundle.dx + Math.sin(t * 2) * 12, Math.min(G - 130, Math.max(top + 100, G - 270)) - (1 - ease(u)) * 420 - up + Math.sin(t * 3.4) * 8, ITEMS[kind].name);
  }
  #foes(c, t, G, p, roof) {
    const b = this.battle, sq = squash(p, this.calm ? 0.2 : 0.6);
    for (const f of [...b.foes].reverse()) {
      const v = this.foes.get(f.id); if (v.gone && t - v.gone > 0.12) continue; if (f.x < this.cam - 250 || f.x > this.cam + 2600) continue;
      const near = f.x - this.x < 540, d = t - v.at, hitting = d < 0.55, act = this.mine && near ? b.intent(f) : hitting ? v.act : this.opened?.has(f.id) ? 'open' : null; let x = f.x, hop = 0, spin = 0;
      if (hitting && ['dash', 'hit', 'big'].includes(v.act)) { const lunge = Math.sin(clamp(d / 0.5) * Math.PI); x -= lunge * (v.act === 'dash' ? Math.max(60, f.x - this.x - 60) : FOES[f.kind].boss ? 60 : 85); hop = lunge * 26; if (v.act === 'dash') spin = -lunge * 2; }
      foe(c, f.kind, x, G + 16, { t: this.calm ? 0 : t, act: this.mine && ['big', 'open'].includes(act) ? act : act === 'open' ? act : null, hurt: clamp(1 - (t - v.hurt) / 0.25), shut: t - v.hurt < 0.3, weak: v.weak, hop, spin, sq, cracked: f.cracked });
      const top = foeTop(f.kind);
      if (v.hp < f.max || near) { gauge(c, f.x, G - top - 18, FOES[f.kind].boss ? 210 : 74, v.hp / f.max); }
      if (this.mine && near && v.hp > 0 && t - this.big > 0.9) { const side = top > 230 || G - top - 62 < roof + 40; this.omens.push([act, side ? f.x - FOES[f.kind].w / 2 - 50 : f.x, Math.max(roof + 40, G - (top > 230 ? 275 : side ? top : top + 62))]); }      // 위쪽 판에 가리거나 키가 크면 옆에 띄운다
    }
  }
  #units() { return this.battle?.units ?? ['tong', 'kko', 'gil', 'tong', 'kko', 'gil'].map(kind => ({ kind })); }
  #seat(i) { const u = this.#units(), kind = u[i].kind; return { x: this.x - i * (u.length > 7 ? 54 : 62) + 24, kind, top: { tong: 130, gil: 165, kko: 95 }[kind] }; }
  #army(c, t, pos, p, G, beat) {
    const units = this.#units(), sing = this.sing, bursting = t - this.burst < 0.8;
    for (let i = units.length - 1; i >= 0; i--) {
      const s = this.#seat(i), late = (i % 3) * 0.03, tap = clamp(1 - (t - this.tap - late) / 0.16), failed = t - this.fail < beat * 2.5; let lid = this.heat ? 13 + Math.sin(t * 13 + i) * 5 : 0, hop = 0, face = 'calm', step = 0, guard = 0;
      if (sing) {
        // 글자마다 뚜껑이 튀어 오른다: 뚜껑이 곧 입이다
        const n = Math.floor(pos) % 4, part = sing.parts[n] ?? 1, q = (p * part) % 1, open = q < 0.12 ? ease(q / 0.12) : q < 0.75 ? 1 - ease((q - 0.35) / 0.4) : 0;
        lid = Math.max(lid, open * (n === 3 ? 34 : 23)); face = 'sing'; hop = Math.sin(clamp(p * 1.5) * Math.PI) * (sing.id === 'march' ? 22 : 11);
        if (sing.id === 'march') step = Math.floor(pos) % 2 ? 1 : -1;
        if (sing.id === 'guard') { guard = ease(n + p); hop *= 0.3; face = 'calm'; }
        if (sing.id === 'attack' && n >= 2 && s.kind === 'kko') hop = Math.sin(clamp(p * 1.3) * Math.PI) * 66;
        if (sing.id === 'charge') { lid = Math.max(lid, 5 + n * 5); hop = Math.sin(t * 34 + i) * (n + 1); }
        if (sing.id === 'burst' && n === 3) hop = Math.sin(clamp(p * 1.4) * Math.PI) * 90;
      }
      if (bursting) lid = 40 + 150 * Math.sin(clamp((t - this.burst) / 0.8) * Math.PI);
      if (failed) { lid = 0; face = 'flat'; }
      if (this.joy) { face = 'sing'; hop = Math.abs(Math.sin(t * 5.5 + i)) * 36; lid = 12 + Math.abs(Math.sin(t * 5.5 + i)) * 20; }
      // 막지 못하고 맞으면 뒤로 밀리고 뚜껑이 들썩인다
      const pain = clamp(1 - (t - this.ouch - late) / 0.45); if (pain > 0 && t >= this.ouch) { face = 'flat'; lid = Math.max(lid, 32 * pain); s.x -= 30 * pain * (this.calm ? 0.3 : 1); }
      const m = this.calm ? 0.2 : 1, sq = squash(p, m); if (tap > 0) { sq[0] += tap * 0.09 * m; sq[1] -= tap * 0.12 * m; lid = Math.max(lid, tap * 9); }
      jar(c, s.kind, s.x, G + 14 + (i % 2) * 10, { lid: this.calm ? Math.min(lid, 16) : lid, hop: hop * m, sq, face, step: this.calm ? 0 : step, guard, glow: this.charged, wrapped: this.wrapped && i === 0, blink: (Math.floor(t * 6) + i * 11) % 29 === 0 });
    }
    if (sing && !this.calm) { const n = Math.floor(pos) % 4, s = this.#seat(0); speech(c, sing.text[n], s.x + 20 - (this.bundle ? 200 : 0), G - 205 - Math.sin(clamp(p * 2) * Math.PI) * 14, 58, sing.right ? GOLD : PAPER); }
  }
}
