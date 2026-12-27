// 손 메뉴: 카드 몇 장을 손 커서로 골라 붙들고 있으면 고른다. 마우스, 화살표와 Enter, 휴대폰 리모컨으로도 된다.
import { Hold, nearest } from '../hand.js';
import { play } from '../sound.js';
import { esc } from '../ui.js';

const DWELL = 1.3, SLOW = 2.2, LOCK = 0.6, calm = matchMedia('(prefers-reduced-motion: reduce)');
/** 각도기 고리. 12시부터 시계 방향으로 찬다 */
const HAND = '<path class="r-hand" d="M39 66c-5-6-9-11-11-15-1-3 3-5 6-2l5 5V34c0-4 6-4 6 0v12-17c0-4 6-4 6 0v17-14c0-4 6-4 6 0v16-9c0-4 6-4 6 0v18c0 6-2 9-4 13z"/>';
export const ring = (name, inside = '') => `<svg class="ring ${name}" viewBox="0 0 100 100" aria-hidden="true"><circle class="r-edge" cx="50" cy="50" r="40"/><circle class="r-base" cx="50" cy="50" r="40"/><circle class="r-fill" cx="50" cy="50" r="40" pathLength="100"/>${Array.from({ length: 12 }, (_, i) => `<path class="r-tick" d="M50 4v8" transform="rotate(${i * 30} 50 50)"/>`).join('')}${inside}</svg>`;
/** 고리와 막대가 찬 정도. 움직임을 줄인 기기에서는 열 칸으로 끊어 채운다 */
export const fill = (el, v) => el.style.setProperty('--v', calm.matches ? Math.floor(v * 10) / 10 : v);

export class HandMenu {
  /**
   * spec.cards: [{ value, title, sub, art, slow, again, off, tone }]
   *   art: 카드 그림(HTML), slow: 오래 붙들어야 고른다(그만하기), again: 고른 뒤에도 메뉴가 남고 계속 붙들면 되풀이한다(−, +)
   * spec.title, spec.body(HTML), spec.kind(모양 이름), spec.ready: 손을 안 내려도 바로 고를 수 있다
   * onpick(value, card, menu)이 불리고, again이 아니면 result에도 남는다
   */
  constructor(box, spec, onpick) { Object.assign(this, { spec, onpick, on: -1, lock: 0, up: 0, armed: !!spec.ready, held: new Hold(DWELL, 0.1), result: undefined, rung: 0 }); this.mount(box); }
  mount(box) {
    this.box = box; const { title, body = '', kind = '', cards } = this.spec;
    box.hidden = false; box.dataset.kind = kind; box.dataset.n = cards.length; box.onscroll = null;
    box.innerHTML = `${title ? `<h2>${title}</h2>` : ''}<div class="hm-body">${body}</div><div class="hm-cards">${this.#cards(cards)}</div>${ring('hm-cursor', HAND)}`;
    this.area = box.querySelector('.hm-cards'); this.cursor = box.querySelector('.hm-cursor'); this.cursor.style.display = 'none'; this.on = -1; this.spot = null;
  }
  #cards(cards) { return cards.map((k, i) => `<button type="button" class="hm-card" data-card="${i}" data-tone="${k.tone ?? ''}" ${k.off ? 'disabled' : ''}>${k.art ?? ''}<b>${k.title}</b>${k.sub ? `<small>${k.sub}</small>` : ''}<i></i></button>`).join(''); }
  /** 내용만 바꾼다. 손은 하던 대로 이어진다 */
  update(spec) {
    Object.assign(this.spec, spec); const { title, body = '', cards } = this.spec, h = this.box.querySelector('h2'), focus = this.area.contains(document.activeElement) ? document.activeElement.dataset.card : null;
    if (h) h.innerHTML = title; this.box.querySelector('.hm-body').innerHTML = body; this.area.innerHTML = this.#cards(cards); this.box.dataset.n = cards.length; this.on = Math.min(this.on, cards.length - 1);
    if (this.on >= 0) this.#mark(this.on, true); if (focus !== null) this.area.querySelector(`[data-card="${focus}"]:not(:disabled)`)?.focus();
  }
  /** 들고 있던 손으로 이어서 고르지 않게, 손을 한 번 내릴 때까지 기다린다 */
  rearm() { this.armed = false; this.lock = 0; this.up = 0; this.held.reset(); this.rung = 0; if (this.on >= 0) this.#mark(-1); }
  close() { this.box.hidden = true; this.box.innerHTML = ''; }
  /** 손을 들어 가리키는 중인지(이 동안 저절로 넘어가는 시간은 멈춘다) */
  get busy() { return this.up > 0; }

  /** point: 손 커서의 자리(0~1) | null. 돌려주는 값: 알려 줄 문장이 있으면 'lower' */
  move(point, dt) {
    if (this.result !== undefined) return null;
    this.lock += dt;
    if (!point) {
      this.up = 0; if (this.lock > 0.15) this.armed = true;
      this.#charge(false, dt); if (this.on >= 0 && !this.held.time) this.#mark(-1);
      return null;
    }
    this.up += dt;
    if (!this.armed) return this.up > 0.5 && this.lock > LOCK ? 'lower' : null;      // 앞 메뉴에서 들고 있던 손으로 바로 고르지 않게
    const cards = [...this.area.querySelectorAll('.hm-card:not(:disabled)')]; if (!cards.length) return null;
    const a = this.area.getBoundingClientRect(), boxes = cards.map(c => { const r = c.getBoundingClientRect(); return { x: r.left - a.left, y: r.top - a.top, w: r.width, h: r.height }; });
    const at = nearest({ x: point.x * a.width, y: point.y * a.height }, boxes, cards.findIndex(c => +c.dataset.card === this.on)), next = +cards[at].dataset.card;
    if (next !== this.on) { this.held.reset(); this.rung = 0; this.#mark(next); }
    this.#charge(this.lock > LOCK, dt);
    return null;
  }
  #charge(on, dt) {
    const k = this.spec.cards[this.on]; if (!k) return;
    this.held.seconds = k.slow ? SLOW : DWELL;
    const v = this.held.update(on, dt), n = Math.floor(v * 5);
    if (on && n > this.rung && n < 5) play('hand', { n: n - 1 }); this.rung = n;
    fill(this.box, v); if (v >= 1) this.pick(this.on);
  }
  #mark(i, quiet) {
    this.area.querySelector('[data-on]')?.removeAttribute('data-on'); this.on = i; const el = this.area.querySelector(`[data-card="${i}"]`);
    if (!el) { this.cursor.style.display = 'none'; fill(this.box, 0); return; }
    el.dataset.on = ''; const b = this.box.getBoundingClientRect(), r = el.getBoundingClientRect(); if (!quiet) play('open');
    this.cursor.style.display = ''; this.cursor.style.transform = `translate(${r.right - b.left}px, ${r.top - b.top}px)`; fill(this.box, this.held.time / this.held.seconds);
  }
  pick(i) {
    const k = this.spec.cards[i]; if (!k || k.off || this.result !== undefined) return;
    play('pick');
    if (k.again) { this.held.time = DWELL - 0.8; this.onpick?.(k.value, k, this); return; }      // 붙들고 있으면 0.8초마다 되풀이
    this.area.querySelector(`[data-card="${i}"]`).dataset.done = ''; this.result = k.value; this.onpick?.(k.value, k, this);
  }
  /** 화살표나 리모컨으로 옮긴다 */
  step(d) {
    const cards = [...this.area.querySelectorAll('.hm-card:not(:disabled)')], i = cards.indexOf(document.activeElement);
    cards[(i < 0 ? (d > 0 ? 0 : cards.length - 1) : i + d + cards.length) % cards.length]?.focus();
  }
  press() { const el = this.area.contains(document.activeElement) ? document.activeElement : this.area.querySelector('.hm-card[data-tone=main]:not(:disabled)') ?? this.area.querySelector('.hm-card:not(:disabled)'); if (el) this.pick(+el.dataset.card); }
}
/** 카드 그림: view.js의 paintGame이 그리는 캔버스 */
export const art = attrs => `<canvas ${attrs}></canvas>`;
export const glyph = text => `<span class="hm-glyph" aria-hidden="true">${esc(text)}</span>`;
