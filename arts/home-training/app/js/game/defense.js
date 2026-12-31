// 디펜스 화면: 몸풀기 → [기술 고르기 → 자리 잡기 → 물결 막기 → 쉬기] 되풀이 → 마무리 스트레칭 → 결과 → 다음 성으로
// 카메라는 한 번 켜면 게임을 끝낼 때까지 그대로다. 단계 사이의 메뉴(lobby.js)도 이 화면 안에서 손으로 고른다.
// 순서는 #script()에 이야기처럼 적혀 있고, 각 단계는 #phase()가 한 장면씩 돌린다.
import { BodyReader, Judge, visibility } from '../engine.js';
import { solve, poseAt, drawFigure } from '../figure.js';
import { byId, SIDE } from '../exercises.js';
import { say, hush, countWord } from '../voice.js';
import { CameraSource, VirtualSource } from '../camera.js';
import { store } from '../store.js';
import { icon, esc, josa, soundButton } from '../ui.js';
import { C, fit, drawBody } from '../mirror.js';
import { startMusic, stopMusic, prepare, pickSong, onBeat, hasBeat } from '../music.js';
import { play, holdMusic, quietNow } from '../sound.js';
import { SKILLS, MONSTERS, GROUPS, AREAS, STAGES } from './data.js';
import { Pointer, crossed, Hold } from '../hand.js';
import { HandMenu, ring, fill } from './menu.js';
import { lobby, after } from './lobby.js';
import { fitView, stepsBack, upright, STEPS } from './fit.js';
import { settle, playerOf, nowStage, paintGame } from './view.js';
import { drawMonster, drawScene, drawHat, drawHit, drawPieces, SUITS, HIT_COLORS } from './art.js';
import { drawGate, drawTower, drawShot } from './castle.js';
import { Field, HEARTS } from './field.js';
import { teach } from './tutorial.js';
import { fitAmount, power, setSeconds, offer, waveHp } from './rules.js';

const END = Symbol('끝'), LEAVE = Symbol('이 단계 그만'), calm = matchMedia('(prefers-reduced-motion: reduce)'), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const LEFT = 10, NARROW = matchMedia('(max-width: 720px)');                        // 이만큼(초) 안 보이면 자리를 떠난 것으로 보고 기다리지 않는다
const GONE = 8, AWAY = 180;             // 물결 중에 모두 이만큼 안 보이면 멈추고, 이만큼 아무도 없으면 카메라를 끄고 끝낸다
const COOL = 6 * 60e3;                  // 움직인 지 이만큼(밀리초) 지났으면 몸을 다시 푼다
const PLAY = ['show', 'rest', 'choose', 'place', 'count', 'set', 'travel'];      // 두 팔 X로 멈출 수 있는 장면
const XARMS = '<svg class="xarms" viewBox="0 0 48 40" aria-hidden="true"><circle cx="24" cy="6" r="5"/><path d="M8 16l28 20M40 16 12 36"/></svg>';
/** 웹캠 그림 */
function drawCamera(c, x, y, r) { c.save(); c.translate(x, y); c.scale(r / 100, r / 100); c.lineWidth = 9; c.lineJoin = 'round'; c.strokeStyle = '#15272F'; for (const [fill, draw] of [['#8FA3AE', () => c.roundRect(-45, 62, 90, 24, 8)], ['#8FA3AE', () => c.rect(-9, 40, 18, 26)], ['#F4F7F5', () => c.roundRect(-92, -60, 184, 104, 34)], ['#1B2D36', () => c.arc(0, -8, 36, 0, 7)], ['#6FD0F2', () => c.arc(0, -8, 17, 0, 7)]]) { c.fillStyle = fill; c.beginPath(); draw(); c.fill(); c.stroke(); } c.restore(); }
const COLORS = ['#6FD0F2', '#F2B632'], BIG = { whale: 0.72 }, BOSS = 1.6;
const WALK = [[0, 0.32, { hip: [0, -0.505], t: 4, armL: [-28, -12], armR: [30, 52], legL: [26, 14], legR: [-20, -34] }], [0, 0.32, { hip: [0, -0.505], t: 4, armL: [30, 52], armR: [-28, -12], legL: [-20, -34], legR: [26, 14] }]];      // 걷는 모습
const WARM = ['stepjack', 'highknee'], unitsOf = (ex, goal) => (ex.unit === 'hold' && ex.sides === 'each' ? goal * 2 : goal);

export class Defense {
  /**
   * stage: data.js의 단계(없으면 성 안 메뉴부터), mode: 'solo' | 'duo'(함께 막기) | 'duel'(각자 성 지키기)
   * players: [{ id, name, level, sessions, wear }]
   * lesson: true면 물결 대신 튜토리얼(tutorial.js)을 한다. fit: true면 화면 맞추기(fit.js)만 하고 끝낸다
   */
  constructor(root, { stage, mode = 'solo', players, virtual, lesson = false, fit = false }) {
    Object.assign(this, { root, mode, virtual, lesson, onlyFit: fit, state: 'load', alone: 0 });
    this.players = players.map((p, i) => ({ ...p, i, color: COLORS[i], reader: new BodyReader(), pointer: new Pointer(), cross: new Hold(1.2, 0.25), m: null, seen: 0, miss: 0 }));
    this.many = players.length > 1;
    this.#fresh(stage ?? { name: '성 안', area: nowStage(store.game).area, waves: [] }); this.inside = !stage;
  }
  /** 새 단계를 시작할 준비. 카메라와 사람은 그대로 둔다 */
  #fresh(stage) {
    Object.assign(this, { stage, total: 0, active: 0, kcal: 0, used: [], shots: [], floats: [], hits: [], sleepers: [], won: false, passed: false, helped: false, open: true, sizes: {} });
    this.fields = this.mode === 'duel' ? this.players.map(() => new Field()) : [new Field({ share: 1 / this.players.length })];
    for (const p of this.players) Object.assign(p, { items: [], marks: [], beats: 0, left: false });
  }
  /** 지금 함께 하고 있는 사람. 둘이 할 때 한 사람이 자리를 떠나면 남은 사람만으로 이어 간다 */
  get here() { const h = this.players.filter(p => p.miss <= LEFT); return h.length ? h : this.players; }
  fieldOf(p) { return this.fields[this.mode === 'duel' ? p.i : 0]; }

  run() {
    this.#layout();
    this.#songs();
    this.onKey = e => {
      const button = this.root.contains(e.target) && e.target.closest('button');
      if (e.code === 'Space' && !button) { e.preventDefault(); if (!e.repeat) this.pause(); }
      if (e.key === 'Enter' && !button) { if (this.state === 'error') this.command('retry'); else if (this.top) this.top.press(); else this.ui.act?.querySelector('button')?.click(); }
      if (e.key === 'Escape') this.escape();
      const way = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
      if (this.state === 'error') return;
      if (way && this.top) { e.preventDefault(); this.top.step(way); } else if (e.key === 'ArrowLeft') this.picked?.(0); else if (e.key === 'ArrowRight') this.picked?.(1);
    };
    this.onHide = () => {
      clearTimeout(this.hidden);
      if (!document.hidden) { this.#awake(); return; }
      this.hidden = setTimeout(() => this.finish(), AWAY * 1000);      // 창을 가린 채 오래 두면 카메라를 끈다
      if (!this.paused && this.phase) this.pause(true);
    };
    document.addEventListener('keydown', this.onKey); document.addEventListener('visibilitychange', this.onHide);
    document.activeElement?.blur();
    return new Promise(done => {
      this.done = done;
      this.#begin().then(() => this.#script()).then(() => this.finish(), e => { if (e !== END) { console.error(e); this.finish(); } });
    });
  }
  /** 지금 손으로 고르는 메뉴: 멈춤 메뉴가 떠 있으면 그것부터 */
  get top() { return this.paused ? this.stop : this.menu; }
  /** 이 단계에 쓸 음악을 미리 그려 둔다 */
  #songs() { const area = this.stage.area ?? 'blanket'; prepare([...new Set((this.lesson ? [area] : [area, `rest:${area}`, ...(this.stage.boss ? [`boss:${area}`] : [])]).map(pickSong))].filter(id => id && id !== 'mine')); }
  async #awake() { try { const l = await navigator.wakeLock?.request('screen'); if (this.ended) l?.release(); else this.lock = l; } catch { /* 없어도 된다 */ } }

  // ───────────── 화면 뼈대 ─────────────
  #layout() {
    const gate = i => `<div class="g-gate" ${this.mode === 'duel' ? `style="--who:${COLORS[i]}"` : ''}><span>${this.mode === 'duel' ? esc(this.players[i].name) + '의 성문' : '성문'}</span><span class="g-hearts" role="img"></span></div>`;
    this.root.innerHTML = `<div class="g" data-state="load" data-many="${this.many}" ${this.lesson ? 'data-lesson' : ''}>
      <header class="w-top"><div class="w-where"><b>${esc(this.stage.name)}</b><span class="w-step">${this.stepHtml ?? ''}</span></div><span class="w-fps"></span>
        ${soundButton(quietNow())}<button type="button" class="w-btn" data-do="fit" ${this.virtual || this.onlyFit ? 'hidden' : ''}>${icon('camera')}<span>화면 맞추기</span></button><button type="button" class="w-btn" data-do="pause">${icon('pause')}<span>멈춤</span></button><button type="button" class="w-btn" data-do="skip">${icon('next')}<span>건너뛰기</span></button><button type="button" class="w-btn" data-do="end">${icon('close')}<span>끝내기</span></button></header>
      <div class="g-stage"><canvas class="g-field" role="img" aria-label="성으로 몰려오는 몬스터"></canvas>
        <div class="g-mirror"><canvas role="img" aria-label="거울 화면과 관절 표시"></canvas>${this.players.map(p => `<div class="g-count" data-i="${p.i}" style="--who:${p.color}">${this.many ? `<b>${esc(p.name)}</b>` : ''}<span class="g-num"></span><span class="g-goal"></span></div>`).join('')}
          ${this.lesson ? '<div class="g-act" hidden></div>' : this.virtual ? '<div class="w-sim"><div role="group" aria-label="가상 인물의 동작"><button type="button" data-sim="good" aria-pressed="true">바른 동작</button><button type="button" data-sim="partial" aria-pressed="false">덜 움직이기</button><button type="button" data-sim="bad" aria-pressed="false">자주 하는 실수</button></div></div>' : ''}
          <div class="g-x" hidden>${ring('')}${XARMS}</div><p class="g-xhint" ${this.virtual ? 'hidden' : ''}>${XARMS}<span>멈춤</span></p></div>
        <div class="g-demo" hidden><canvas role="img" aria-label="시범 동작"></canvas><b></b></div>
        <div class="g-gates">${this.fields.map((_, i) => gate(i)).join('')}</div>
        <div class="g-fact" hidden></div><div class="g-cards" hidden></div><div class="g-menu" hidden></div><div class="g-banner" hidden></div><div class="g-menu g-stop" hidden></div><div class="w-over" hidden></div></div>
      <div class="w-bar" aria-hidden="true"><i></i></div>
      <div class="w-say" data-tone="wait"><span class="w-mark" aria-hidden="true"></span><p aria-live="polite"></p></div></div>`;
    const $ = s => this.root.querySelector(s), $$ = s => [...this.root.querySelectorAll(s)];
    this.ui = { box: $('.g'), step: $('.w-step'), fps: $('.w-fps'), field: $('.g-field'), mirror: $('.g-mirror canvas'), frame: $('.g-mirror'), demo: $('.g-demo'), demoView: $('.g-demo canvas'), demoName: $('.g-demo b'), hearts: $$('.g-hearts'), cards: $('.g-cards'), act: $('.g-act'), fact: $('.g-fact'), banner: $('.g-banner'), menu: $('.g-menu'), stop: $('.g-stop'), name: $('.w-where b'), cross: $('.g-x'), xhint: $('.g-xhint span'), over: $('.w-over'), bar: $('.w-bar i'), say: $('.w-say'), text: $('.w-say p'), mark: $('.w-mark'), pause: $('[data-do=pause]'), counts: $$('.g-count').map(e => ({ box: e, num: e.querySelector('.g-num'), goal: e.querySelector('.g-goal') })) };
    this.root.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.do) this.command(b.dataset.do);
      if (b.dataset.act) this.act?.(b.dataset.act);
      if (b.dataset.pick && !this.paused) this.picked?.(+b.dataset.pick);
      if (b.dataset.card && this.top?.box.contains(b)) this.top.pick(+b.dataset.card);
      if (b.dataset.sim) { this.source.setMode(b.dataset.sim); this.root.querySelectorAll('[data-sim]').forEach(x => x.setAttribute('aria-pressed', x === b)); }
      b.blur();
    };
  }
  /** 단추와 휴대폰 리모컨이 함께 쓰는 명령 */
  command(name) {
    const menu = this.top;
    if (this.state === 'error' && name === 'now') name = 'retry';
    if (menu && ['left', 'right', 'now'].includes(name)) { if (name === 'now') menu.press(); else menu.step(name === 'left' ? -1 : 1); return; }
    ({ fit: () => this.fit(), pause: () => this.pause(), back: () => this.pause(), skip: () => this.skip(), now: () => { if (['show', 'travel', 'place', 'count'].includes(this.state)) this.skip(); }, end: () => this.askEnd(), retry: () => this.retry?.(), virtual: () => { this.virtual = true; this.swapped = this.lesson && !!this.fixing; this.#layout(); this.retry?.(); }, quit: () => this.finish(), left: () => this.picked?.(0), right: () => this.picked?.(1) })[name]?.();
  }
  #state(s) { this.state = s; this.ui.box.dataset.state = s; this.ui.box.toggleAttribute('data-play', PLAY.includes(s)); }
  #over(html) { this.ui.over.hidden = !html; this.ui.over.innerHTML = html ?? ''; }
  #banner(html) { this.ui.banner.hidden = !html; this.ui.banner.innerHTML = html ?? ''; }
  #tell(text, tone, voice, mark = { good: 'check', fix: 'arrow', wait: 'person' }[tone]) {
    if (this.ui.text.textContent !== text) this.ui.text.textContent = text;
    if (this.ui.say.dataset.tone !== tone || this.ui.mark.dataset.icon !== mark) { this.ui.say.dataset.tone = tone; this.ui.mark.dataset.icon = mark; this.ui.mark.innerHTML = icon(mark); }
    if (voice) say(text, voice);
  }
  /** 안내 문장은 한 번 뜨면 잠깐은 둔다. 교정은 다른 말보다 먼저 */
  #note(text, tone, voice) {
    const n = this.note, now = performance.now();
    if (n && n.text !== text && now - n.at < (n.tone === 'fix' ? 1600 : 600)) return;
    if (!n || n.text !== text) { this.note = { text, tone, at: now }; if (voice) say(text, voice); } else if (tone === 'fix') { n.at = Math.max(n.at, now - 600); if (voice) say(text, voice); }
    this.#tell(text, tone);
  }

  // ───────────── 카메라 ─────────────
  async #begin() {
    for (;;) {
      this.source?.stop(); this.#state('load'); this.retry = null;
      this.#tell(this.virtual ? '가상 인물을 준비해요' : '카메라와 인식 모델을 준비해요', 'wait');
      this.#over(this.virtual ? null : '<h2>준비하고 있어요</h2><p>처음 한 번은 인식 모델(약 25MB)을 받느라 시간이 걸려요. 카메라 허용을 묻는 창이 뜨면 허용을 눌러 주세요.</p><p>영상은 이 컴퓨터 안에서만 처리하고 저장하지 않아요.</p>');
      const source = (this.source = this.virtual ? new VirtualSource(this.players.length) : new CameraSource(this.players.length));
      try { await source.start(); if (this.ended) { source.stop(); throw END; } } catch (e) {
        if (e === END || this.ended) throw END;
        await this.#stuck(e.message, e.help ?? '새로 고친 뒤 다시 해 주세요.', !this.players.some(p => p.items.length)); continue;
      }
      source.onended = () => { if (this.ended) return; this.#lose(); this.cut = true; };
      break;
    }
    holdMusic(false); this.#awake(); this.#over(null); this.cut = false; this.last = null; this.alone = 0;
    if (this.menu) this.menu.mount(this.ui.menu);            // 고치는 사이 화면을 새로 그렸으면 메뉴도 다시 붙인다
    cancelAnimationFrame(this.raf);
    const loop = now => { if (this.ended) return; this.raf = requestAnimationFrame(loop); this.#tick(now); };
    this.raf = requestAnimationFrame(loop);
  }
  #stuck(title, help, canTry) {
    this.#state('error'); this.#tell('카메라를 확인해 주세요', 'fix'); hush(); holdMusic(true);
    this.#over(`<h2>${esc(title)}</h2><p>${esc(help)}</p><div class="w-row"><button type="button" class="w-big" data-do="retry">다시 해 보기</button>${canTry ? '<button type="button" class="w-big ghost" data-do="virtual">카메라 없이 체험</button>' : '<button type="button" class="w-big ghost" data-do="quit">여기서 끝내기</button>'}</div>`);
    return new Promise(go => { this.retry = go; });
  }
  #lose() { for (const p of this.players) { p.judge?.lost(); p.m = null; } }

  // ───────────── 한 장면씩 ─────────────
  /** update(dt, now, fresh)가 값을 돌려주면 그 값으로 끝난다 */
  #phase(name, update, skip) {
    if (this.ended) return Promise.reject(END);
    this.#state(name); this.time = 0;
    return new Promise((resolve, reject) => { this.phase = { update, skip, resolve, reject }; });
  }
  #settle(value) { const p = this.phase; this.phase = null; p?.resolve(value); }

  #tick(now) {
    const dt = this.last == null ? 0 : Math.min(0.25, (now - this.last) / 1000); this.last = now;
    if (this.cut && !this.fixing) {                     // 카메라가 빠졌다: 고친 뒤 하던 장면을 그대로 잇는다
      this.fixing = true;
      const state = this.state, over = this.ui.over.innerHTML;
      if (this.paused) this.#unpause();
      if (this.back) { this.back = null; this.#banner(null); }
      this.ui.menu.inert = true;
      this.#stuck('카메라 연결이 끊겼어요', '카메라를 다시 연결하고 눌러 주세요. 몬스터도 기다리고 있어요.', this.lesson).then(() => this.#begin()).then(() => { this.fixing = false; this.ui.menu.inert = false; this.#state(state); this.#over(over); holdMusic(false); if (this.swapped) { this.swapped = false; this.#settle('virtual'); } else if (state === 'set') this.#steady(); }, () => {});
      return;
    }
    if (this.fixing || !this.phase) { this.#draw(now, dt); return; }
    const still = this.paused || this.back;
    if (this.virtual) this.source.follow(this.ex ?? byId.stepjack, this.state === 'set' && !still);
    const all = this.source.readAll(now);
    if (all) this.#assign(all, now);
    for (const p of this.players) { if (now - p.seen > 700) p.m = null; if (!still) p.miss = p.m ? 0 : p.miss + dt; }
    this.alone = this.virtual || this.players.some(p => p.m) ? 0 : this.alone + dt;
    if (this.alone > AWAY) { this.finish(); return; }
    this.#hands(dt);
    if (this.source.fps && now - (this.fpsAt ?? 0) > 1000) { this.fpsAt = now; const f = Math.round(this.source.fps); this.ui.fps.textContent = this.virtual ? '체험 중' : `${f}장/초${f < 9 ? ' · 느려요' : ''}`; }
    if (this.paused || this.back) { if (this.paused) this.#waiting(dt); else this.#returning(dt); this.#draw(now, 0); return; }
    this.time += dt; this.total += dt;
    const value = this.phase?.update(dt, now, !!all);
    this.#draw(now, dt);
    if (value !== undefined) this.#settle(value);
  }
  /** 손 커서와 두 팔 X. 둘이 할 때는 누가 해도 된다 */
  #hands(dt) {
    const menu = this.top;
    if (menu) { let at = null; for (const p of this.players) { const q = p.pointer.read(p.m, { sip: this.state === 'rest' || this.paused }); at ??= q; } this.lower = !this.virtual && menu.move(at, dt) === 'lower'; } else for (const p of this.players) p.pointer.read(null);
    const play = (PLAY.includes(this.state) && !this.paused && !this.back) || this.state === 'cross'; let most = 0;
    for (const p of this.players) { p.x = play ? p.cross.update(crossed(p.m), dt) : (p.cross.reset(), 0); most = Math.max(most, p.x); }
    this.x = most; this.ui.cross.hidden = most < 0.2; fill(this.ui.cross, most);
    if (most >= 1 && this.state !== 'cross') this.pause('x');
  }
  /** 찾은 사람을 자리로 나눈다: 거울 화면의 왼쪽이 첫 번째 사람 */
  #assign(all, now) {
    const read = (p, lm) => { p.m = p.reader.read(lm, this.source.aspect, now / 1000); p.seen = now; p.fresh = true; if (this.many) p.at = mid(lm); }, mid = lm => (lm[23].x + lm[24].x) / 2;
    for (const p of this.players) p.fresh = false;
    if (!this.many) { if (all[0]) read(this.players[0], all[0]); return; }
    const two = all.slice(0, 2).sort((a, b) => mid(b) - mid(a));
    if (two.length === 2) two.forEach((lm, i) => read(this.players[i], lm)); else if (two[0]) { const [a, b] = this.players, x = mid(two[0]); read(Math.abs(x - (a.at ?? 0.75)) <= Math.abs(x - (b.at ?? 0.25)) ? a : b, two[0]); }     // 한 사람만 보이면 가까이 있던 사람의 자리로
  }

  // ───────────── 이야기 순서 ─────────────
  async #script() {
    let first = null;
    if (this.onlyFit) { await this.#fitting(); return; }
    if (this.lesson) {
      this.#song(); const next = await teach(this, this.#lessonTools()).catch(e => { if (e !== LEAVE) throw e; this.outline = null; return null; });
      store.play(g => { g.story = true; if (this.won) g.tutorial = true; });
      if (next === 'camera' && this.virtual) { this.virtual = false; this.source.stop(); }
      this.lesson = false; this.stepHtml = ''; this.#layout(); if (!this.virtual && this.source.virtual) await this.#begin(); else if (this.virtual) this.source.limit = null;
      if (next) first = STAGES[0]; else this.inside = true;
    }
    /** 걸어가다 그만두면 성 안으로 */
    const go = stage => this.#travel(stage).catch(e => { if (e !== LEAVE) throw e; this.#clean(); this.trip = null; this.open = false; this.inside = true; });
    for (;;) {                                         // 성 안 → 단계 → 결과 → 다음 단계 …
      if (first) { const s = first; first = null; await go(s); }
      if (this.inside) {
        this.inside = false; startMusic('map'); this.#name('성 안');
        const stage = await lobby(this.#lobbyTools(), { solo: !this.many, virtual: this.virtual });
        if (!stage) return;
        await go(stage); if (this.inside) continue;
      }
      await this.#battle().catch(e => { if (e !== LEAVE) throw e; this.#clean(); });
      const done = this.#close(); if (!done) { this.inside = true; continue; }
      const next = await after(this.#lobbyTools(), done);
      if (!next) return;
      if (next === 'lobby') this.inside = true; else await go(next.stage);
    }
  }
  /** 끝난 단계를 저장하고 결과를 돌려준다. 한 운동이 없으면 null */
  #close() {
    if (!this.open) return null;
    for (const p of this.players) if (p.judge && this.ex) this.#record(p, this.ex, this.part);
    this.open = false; if (this.lesson || !this.players.some(p => p.items.length)) return null;
    const { stage } = this, res = { won: this.won, passed: this.passed, virtual: !!this.virtual, mode: this.mode, falls: this.fields.map(f => f.falls), hearts: this.fields.map(f => f.hearts), wins: this.fields.map(f => f.down), players: this.players.map(p => ({ id: p.id, name: p.name, items: p.items, marks: p.marks, beats: p.beats, left: p.left })), total: Math.round(this.total), active: Math.round(this.active), kcal: store.latest('weight') ? Math.round(this.kcal) : null };
    const prize = settle(res, stage); if (this.warm) this.warm = performance.now(); this.#dress();
    return { res, stage, prize };
  }
  /** 저장된 레벨, 기록, 옷을 다시 읽는다 */
  #dress() { for (const p of this.players) { const who = store.profiles.find(x => x.id === p.id); if (who) Object.assign(p, playerOf(who)); } }
  /** 하다 만 장면의 흔적을 지운다 */
  #clean() { this.#banner(null); this.#over(null); this.#shut(); this.#demo(false); this.ui.cards.hidden = true; this.picked = null; this.until = 0; this.coming = null; this.fight = false; this.ui.bar.style.transform = 'scaleX(0)'; for (const p of this.players) this.#num(p, '', ''); if (this.virtual) this.source.hand = null; }
  #shut() { this.menu?.close(); this.menu = null; }
  #name(text) { this.ui.name.textContent = text; this.#step(''); }
  #enter(stage) { this.#fresh(stage); this.#name(stage.name); this.#songs(); }

  /** 다음 성으로 걸어가기 */
  async #travel(stage) {
    const from = this.stage.area ?? 'blanket', far = from !== stage.area; this.#enter(stage); this.#song('rest');
    this.trip = { from, to: stage.area, seconds: calm.matches ? 2.5 : far ? 6.5 : 4.5 };
    const area = AREAS[stage.areaIndex]; this.#tell(far ? `${josa(area.name, '으로', '로')} 가요` : '다음 성으로 걸어가요', 'wait'); say(`${far ? area.name + ', ' : ''}${josa(stage.name, '으로', '로')} 가요.`);
    let shown = false;
    await this.#phase('travel', () => { if (!shown && this.time > this.trip.seconds - 2.2) { shown = true; this.#banner(`<h2>${esc(stage.name)}</h2><p>${far ? esc(area.intro) : `물결 ${stage.waves.length}번`}</p>`); } return this.time > this.trip.seconds ? true : undefined; }, () => true);
    this.#banner(null); this.trip = null;
  }

  /**
   * 손으로 고르는 메뉴 한 장 → 고른 카드의 value. spec은 menu.js의 HandMenu와 같고 더하여
   * text·voice: 안내 문장, opening·later: [초, 문장] 그때까지·그때부터 바꿔 보여 줄 문장, scene: 뒤에 보일 지역, timer: { seconds, value, wait }(손을 안 들면 저절로 고른다), sound: 뜰 때 나는 소리
   */
  async #ask({ text = '한 손을 들어 골라요', voice, scene, timer, sound, state = 'menu', opening, later, live, ...spec }) {
    this.scene = scene; this.ex = null; const menu = (this.menu = new HandMenu(this.ui.menu, spec, (...a) => { spec.onpick?.(...a); }));
    if (this.virtual) text = text.replace('한 손을 들어', '카드를 눌러');
    this.#tell(opening?.[1] ?? text, opening ? 'good' : 'wait'); if (voice !== null) say(voice ?? text); if (sound) play(sound);
    if (timer) this.until = timer.seconds + (timer.wait ?? 0);
    const v = await this.#phase(state, dt => {
      if (live) { const now = live(dt), [t, tone, mark] = this.lower ? ['손을 한 번 내렸다가 들어요', 'wait'] : now; this.#tell(t, tone, null, mark); return menu.result === undefined ? undefined : (this.picking = (this.picking ?? 0) + dt) > 0.25 ? menu.result : undefined; }
      const early = opening && !menu.busy && this.time < opening[0];
      this.#tell(this.lower ? '손을 한 번 내렸다가 들어요' : early ? opening[1] : menu.busy && timer ? '고를 카드에 그대로 있어요' : later && this.time > later[0] ? later[1] : text, early ? 'good' : 'wait');
      if (menu.busy) menu.box.dataset.busy = '';                                        // 손을 들면 연출을 기다리지 않고 모두 보여 준다
      if (timer) {
        if (menu.busy || (timer.stay && this.alone)) this.until += dt;                  // 고르는 동안, 아무도 없는 동안은 시간이 가지 않는다
        const left = Math.max(0, Math.ceil(this.until - this.time)), el = menu.box.querySelector('.hm-left'), t = left > timer.seconds ? '' : timer.show?.(left) ?? `${left}초 뒤 `;
        if (el && el.textContent !== t) { el.textContent = t; if (left <= 3 && left) play('tick'); }
        this.ui.bar.style.transform = `scaleX(${clamp((this.until - this.time) / timer.seconds, 0, 1)})`;
        if (this.time >= this.until && menu.result === undefined) return timer.value;
      }
      if (menu.result === undefined) return undefined;
      return (this.picking = (this.picking ?? 0) + dt) > 0.25 ? menu.result : undefined;      // 고른 카드를 잠깐 보여 준다
    }, timer && (() => timer.value)).finally(() => { this.picking = 0; this.until = 0; this.scene = null; this.ui.bar.style.transform = 'scaleX(0)'; if (this.menu === menu) this.#shut(); });
    return v;
  }
  #lobbyTools() { return { ids: this.players.map(p => p.id), fit: this.virtual ? null : () => this.#fitting(), ask: spec => this.#ask({ ...spec, timer: spec.timer && { ...spec.timer, stay: true } }), dress: () => this.#dress(), sound: () => { const b = this.root.querySelector('[data-sound]'); if (b) b.outerHTML = soundButton(quietNow()); } }; }

  // ───────────── 한 단계 ─────────────
  async #battle() {
    this.#song();
    const { stage } = this, opt = { quiet: store.settings.quietOnly, floor: store.settings.gameFloor && !this.many, bottle: store.settings.gameBottle && !this.many, front: this.many, level: Math.min(...this.players.map(p => p.level)) };
    this.#draw(performance.now(), 0);
    if (this.warm && performance.now() - this.warm < COOL) {      // 앞 단계에서 이미 몸을 풀었으면 바로 물결로
      for (const f of this.fields) f.build('cardio');
      play('build');
    } else {
      this.#step('몸풀기');
      await this.#show(`<h2>${esc(stage.name)}</h2><p>몬스터가 오기 전에 몸을 풀며 탑을 하나 깨워요.</p>`, 2.6, `${stage.name}. 먼저 몸을 풀며 탑을 깨워요.`);
      const warm = WARM[Math.floor(Math.random() * 2)];
      await this.#ready(warm); await this.#set(warm, { part: 0.6 }); this.warm = performance.now();
      for (const f of this.fields) f.build('cardio');
      play('build'); await this.#show('<h2>별 대포를 세웠어요</h2><p>탑은 물결마다 혼자서도 조금씩 막아 줘요.</p>', 2.4, '별 대포를 세웠어요.');
    }

    for (const [i, w] of stage.waves.entries()) {
      const foes = w.boss ? [w.boss] : w;
      this.#step(`물결 ${i + 1}/${stage.waves.length}`);
      for (let round = 0; ; round++) {
        const left = round ? [...new Set(this.fields.flatMap(f => f.alive.map(x => x.id)))] : foes;
        await this.#rest(left, round, w);
        this.#song(w.boss ? 'boss' : ''); const id = await this.#choose(offer({ ...opt, foes: left, used: this.used }), left);
        this.used.push(id); this.group = SKILLS[id].group;
        await this.#ready(id);
        const goals = this.players.map(p => unitsOf(byId[id], this.#goal(p, id))), seconds = setSeconds(id, Math.max(...this.players.map(p => this.#goal(p, id))));
        for (const f of this.fields) if (round) { if (!f.clear) f.regroup(seconds); } else f.wave(foes, { hp: waveHp(w, i), seconds, boss: !!w.boss });
        if (!round) play(w.boss ? 'boss' : 'foe');
        await this.#set(id, { boss: !!w.boss, goals });
        const last = !w.boss || round >= w.sets + 1;
        for (const f of this.fields) { f.build(this.group); if (this.group === 'flex') f.heal(); if (last && !f.clear) { this.helped = true; for (const x of f.alive) x.hp = 0; } }
        if (this.mode === 'duel') for (const p of this.players) if (!this.here.includes(p)) for (const x of this.fieldOf(p).alive) x.hp = 0;
        const clear = this.fields.every(f => f.clear);
        play(clear ? 'clear' : 'build');
        const tower = `${this.fields[0].towers.find(t => t.group === this.group).level > 1 ? josa(GROUPS[this.group].tower, '이', '가') + ' 더 강해졌어요' : josa(GROUPS[this.group].tower, '을', '를') + ' 세웠어요'}`;
        await this.#show(clear ? `<h2>${w.boss ? `${esc(MONSTERS[w.boss].name)}, 물러가다` : '물결을 막았어요'}</h2><p>${this.helped ? '남은 몬스터는 지원군이 돌려보냈어요. ' : ''}${tower}.</p>` : `<h2>${josa(MONSTERS[w.boss].name, '이', '가')} 물러나 숨을 골라요</h2><p>${tower}. 한 번 더 막으면 돼요.</p>`, 2.6, clear ? `막았어요! ${tower}.` : `잘하고 있어요. ${tower}.`);
        this.helped = false;
        if (clear) break;
      }
    }
    this.won = true;
    this.#step('마무리'); stopMusic(0.3); play('win');
    await this.#show('<h2>성을 지켰어요!</h2><p>천천히 늘려 주면 보물 상자가 열려요.</p>', 2.8, '성을 지켰어요! 마무리로 몸을 천천히 늘려요.');
    const end = this.many && byId[stage.end].view !== 'front' ? 'reach' : stage.end; this.group = 'flex'; this.#song('rest');
    await this.#ready(end); await this.#set(end, { part: 1 });
  }
  #goal(p, id, part = 1) { const ex = byId[id], base = Math.max(1, Math.round(ex.amount * part)), step = ex.unit === 'hold' ? 5 : 1, n = store.settings.auto ? fitAmount(id, p.sessions).amount : ex.amount; return part === 1 ? n : Math.max(step, Math.round((n * part) / step) * step) || base; }
  /** tutorial.js가 쓰는 화면 도구 */
  #lessonTools() {
    const ui = () => this.ui, once = () => { if (this.virtual) this.source.limit = 0; };
    once();
    return {
      phase: (...a) => this.#phase(...a), show: (...a) => this.#show(...a), tell: (...a) => this.#tell(...a), num: (...a) => this.#num(...a), pop: p => this.#pop(p), demo: (...a) => this.#demo(...a), pick: (...a) => this.#pick(...a),
      step: (n, all) => { ui().step.innerHTML = this.stepHtml = `${n}/${all}<span class="g-dots" aria-hidden="true">${Array.from({ length: all }, (_, i) => `<i class="${i < n - 1 ? 'did' : i === n - 1 ? 'on' : ''}"></i>`).join('')}</span>`; },
      bar: v => { ui().bar.style.transform = `scaleX(${clamp(v, 0, 1)})`; },
      big: on => ui().demo.classList.toggle('big', on),
      blink: () => ui().hearts[0].parentElement.classList.add('blink'),
      fact: (text, tone) => { const el = ui().fact; el.hidden = !text; el.textContent = text ?? ''; el.dataset.tone = tone ?? ''; },
      /** 거울 아래 단추 하나. 누르면 this.act(value)를 부른다 */
      act: (label = '', value = '') => { const el = ui().act; if (el.textContent === label) return; el.hidden = !label; el.innerHTML = label ? `<button type="button" class="w-big" data-act="${value}">${label}</button>` : ''; },
      puff: () => this.floats.push({ i: 0, at: performance.now(), tower: 'cardio', text: '푸슉' }),
      virtual: async () => { this.virtual = true; this.source.stop(); this.#layout(); await this.#begin(); once(); },
    };
  }
  /** 이 지역의 음악. kind: ''(물결) | 'boss' | 'rest' */
  #song(kind = '') { const area = this.stage.area ?? 'blanket'; startMusic(kind ? `${kind}:${area}` : area); }
  #step(text) { this.stepHtml = esc(text); this.ui.step.textContent = text; }

  /** 잠깐 보여 주는 알림 */
  async #show(html, seconds, voice) {
    this.#banner(html); this.#tell('좋아요', 'good'); if (voice) say(voice);
    await this.#phase('show', () => (this.time > seconds ? true : undefined), () => true);
    this.#banner(null);
  }

  /** 쉬면서 다음 물결 보기. 들판은 그대로 보이고 몬스터가 저 끝에서 기다린다. 첫 물결 앞은 짧게 */
  async #rest(foes, round, w) {
    this.#song('rest'); const first = !this.used.length, seconds = first ? 6 : Math.max(10, store.settings.gameRest), count = {};
    const list = round ? foes : w.boss ? foes : w; for (const f of list) count[f] = (count[f] ?? 0) + 1;
    const names = Object.keys(count); this.coming = round ? null : list.map(id => ({ id, boss: !!w.boss }));
    const line = `“${MONSTERS[names[0]].line}”`;
    await this.#ask({
      kind: 'rest', state: 'rest', text: line, later: this.virtual ? null : [3.5, '손을 들면 고를 수 있어요'], voice: w.boss && !round ? `${MONSTERS[w.boss].name} 등장. ${MONSTERS[w.boss].line}` : first ? '첫 물결이 다가와요.' : `${seconds}초 쉬어요. 물을 마셔도 좋아요.`,
      title: first ? '첫 물결이 와요' : '숨을 고르며 물을 마셔요', timer: { seconds, value: 'now', show: n => String(n) },
      body: `<p class="hm-wait"><b class="hm-left w-left">${seconds}</b> 초 뒤 시작</p><div class="g-foes">${names.map(id => `<div><canvas data-foe="${id}" data-foe-mood="idle"></canvas><b>${MONSTERS[id].name}${count[id] > 1 ? ` × ${count[id]}` : ''}</b><small class="g-weak" style="--c:${HIT_COLORS[MONSTERS[id].weak]}">약점: ${GROUPS[MONSTERS[id].weak].name} · ${GROUPS[MONSTERS[id].weak].tower}</small></div>`).join('')}</div>`,
      cards: [{ value: 'more', title: '10초 더', again: true }, { value: 'now', title: '바로 가기', tone: 'main' }], onpick: v => { if (v === 'more') this.until += 10; },
    });
    this.coming = null;
  }

  /** 손을 들어(또는 누르거나 화살표로) 기술 고르기 */
  async #choose(pair, foes) {
    const weak = foes.map(f => MONSTERS[f].weak);
    const cards = pair.map((id, i) => { const s = SKILLS[id], ex = byId[id], n = this.players.map(p => this.#goal(p, id)); return { color: HIT_COLORS[s.group], canvas: `data-skill="${id}"`, title: `${ex.name}<br>${[...new Set(n)].join('·')}${ex.unit === 'reps' ? '회' : ex.sides === 'each' ? '초씩 좌우' : '초'}`, more: `<small>${s.name}</small><em>${weak.includes(s.group) ? '약점! ' : ''}${GROUPS[s.group].name} · ${GROUPS[s.group].tower}</em>` }; });
    const best = Math.max(0, pair.findIndex(id => weak.includes(SKILLS[id].group))), limit = 15, soon = byId[pair[best]].name;      // 안 고르면 약점 카드로 이어 간다
    return pair[await this.#pick(cards, { text: '고를 쪽 손을 높이 들어요', limit, late: best, mute: true, hint: t => (t > limit - 5 ? `${Math.ceil(limit - t)}초 뒤 ${josa(soon, '으로', '로')} 가요` : null), voice: `왼손은 ${byId[pair[0]].name}, 오른손은 ${byId[pair[1]].name}. 고를 쪽 손을 들어요.` })];
  }
  /**
   * 양옆 카드 둘 가운데 하나를 손을 들거나 눌러서 고른다 → 0(왼손) | 1(오른손) | late
   * cards: [{ canvas, title, more, color }], limit: 이만큼 지나면 late, sim: 가상 인물이 손을 드는 때, hint(시각): 늦을 때 바꿔 보여 줄 문장, mute: hint를 소리 내어 읽지 않는다
   */
  async #pick(cards, { text, voice = text, limit = 45, sim = 2.2, late = 0, hint, mute }) {
    this.ui.cards.innerHTML = cards.map((k, i) => `<button type="button" data-pick="${i}" style="--c:${k.color ?? HIT_COLORS.cardio}"><span class="g-hand">${i ? '오른손' : '왼손'}</span><canvas ${k.canvas}></canvas><b>${k.title}</b>${k.more ?? ''}<i></i></button>`).join('');
    this.ui.cards.hidden = false; this.ex = null;
    this.#tell(text, 'wait'); say(voice);
    const held = [0, 0], rung = [0, 0], fills = [...this.ui.cards.querySelectorAll('i')]; let choice, both = 0, told = null; this.low = this.virtual;
    this.picked = i => { choice = i; };
    const hand = m => { const l = m.L.wristUp > 0.3, r = m.R.wristUp > 0.3; return l && r ? 2 : l ? 0 : r ? 1 : null; };
    const i = await this.#phase('choose', dt => {
      if (this.virtual && this.time > sim) this.source.hand = 'L';
      const hands = this.players.map(p => (p.m ? hand(p.m) : null)).filter(v => v !== null), one = hands.find(v => v < 2) ?? null; if (!hands.length && this.players.some(p => p.m)) this.low = true;
      const up = this.low ? one : null;            // 앞 장면에서 들고 있던 손으로 바로 고르지 않게
      both = one === null && hands.length ? both + dt : 0;
      const more = !this.low && one !== null && this.time > 0.6 ? '손을 한 번 내렸다가 들어요' : both > 0.6 ? '한 손만 들어요' : hint?.(this.time) ?? text; this.#tell(more, 'wait'); if (more !== text && more !== told) { told = more; if (!mute || both > 0.6) say(more); }
      for (const k of [0, 1]) { held[k] = up === k ? held[k] + dt : Math.max(0, held[k] - dt * 2); fills[k].style.transform = `scaleX(${Math.min(1, held[k] / 1.2)})`; const n = Math.floor(held[k] * 4); if (n > rung[k]) play('hand', { n: n - 1 }); rung[k] = n; if (held[k] >= 1.2) choice ??= k; }
      return choice ?? (this.time > limit ? late : undefined);
    }, () => late);
    this.picked = null; if (this.virtual) this.source.hand = null;
    play('pick'); this.ui.cards.hidden = true;
    return i;
  }

  /** 온몸이 잘 안 보이면 화면 맞추기 단추를 눈에 띄게 한다 */
  #nudge(on) { this.root.querySelector('[data-do=fit]')?.toggleAttribute('data-hi', !!on); }

  /** 자리 잡기와 3초 세기 */
  async #ready(id) {
    const ex = (this.ex = byId[id]); this.note = null;
    this.#demo(true); this.ui.xhint.textContent = ex.floor ? '일어나서 멈춤' : ex.view === 'side' ? '앞을 보고 멈춤' : '멈춤';
    const face = ex.floor ? '옆모습이 보이게 자리를 잡아요' : ex.view === 'side' ? '옆모습이 보이게 서요' : this.many ? '나란히 서서 카메라를 봐요' : '카메라를 보고 서요';
    for (const p of this.players) { p.reader.reset(); p.m = null; p.judge = null; p.r = null; p.base = []; p.bad = null; p.miss = 0; this.#num(p, '', ''); }
    const why = p => (!p.m ? '카메라 앞에 서 주세요' : visibility(ex, p.m) ?? (ex.unit === 'reps' ? ex.ready?.(p.m) : null));
    const trouble = () => { for (const p of this.here) { const w = why(p); if (w) return this.many ? `${p.name}: ${w}` : w; } return null; };
    say(`${ex.name}. ${face}.`);
    for (;;) {
      let ok = 0, nag = 0;
      this.#tell(face, 'wait');
      const skipped = await this.#phase('place', dt => {
        const w = trouble();
        const far = this.time > 4 && w?.includes('보이게') ? Math.max(0, ...this.here.map(p => (upright(p.m) ? stepsBack(p.m, !!this.source.turn) : 0))) : 0; this.#nudge(w?.includes('보이게') && this.time > 4);
        if (w) { ok = 0; this.#tell(this.time < 2.5 && w.includes('카메라 앞') ? face : far ? `${w}, 약 ${far}걸음` : w, 'wait'); if (this.time > 5 && this.time - nag > 7) { nag = this.time; say(w); } } else { ok += dt; this.#tell('좋아요, 그대로 있어요', 'good'); }
        return ok > 0.9 ? false : undefined;
      }, () => true);
      this.#nudge(false); if (skipped) return;
      let shown = 4, lost = 0;
      const again = await this.#phase('count', (dt, now, fresh) => {
        if (trouble() && this.here.some(p => !p.m || visibility(ex, p.m))) { if ((lost += dt) > 0.8) return true; } else lost = 0;
        const n = 3 - Math.floor(this.time);
        if (n !== shown && n > 0) { shown = n; play('tick'); this.#banner(`<div class="w-three">${n}</div>`); this.#tell(ex.how[1] ?? ex.how[0], 'wait'); }
        if (fresh && ex.adaptive) for (const p of this.players) if (p.m) p.base.push(ex.signal(p.m));
        return n <= 0 ? false : undefined;
      }, () => false);
      this.#banner(null);
      if (!again) return;
    }
  }

  /** 한 세트. goals가 있으면 물결을 막고, 없으면(몸풀기·마무리) 횟수만 채운다 */
  async #set(id, { goals, part = 1, boss = false }) {
    const ex = byId[id], group = SKILLS[id]?.group ?? 'flex', hold = ex.unit === 'hold', each = ex.sides === 'each', fight = !!goals;
    play('go'); say('시작'); this.note = null; this.fight = fight; this.part = part;
    for (const p of this.players) {
      p.goal = this.#goal(p, id, part); p.units = unitsOf(ex, p.goal); p.did = 0; p.gone = 0; p.lastRep = null; p.side = 'L'; p.free = false;
      const b = p.base.sort((a, c) => a - c); p.judge = new Judge(ex, { level: store.settings.level, baseline: b.length ? b[b.length >> 1] : undefined });
    }
    const credit = p => (each ? Math.min(p.goal, p.judge.hold.L) + Math.min(p.goal, p.judge.hold.R) : hold ? p.judge.hold.all : p.judge.reps);
    const cap = p => p.units * (fight && !boss && !each ? 1.3 : 1);
    const kg = store.latest('weight');
    // 동작이 잘 안 되어도 언젠가는 넘어간다: 어림한 시간의 2배(물결은 2.5배)가 지나면 끝낸다
    const limit = Math.max(...this.players.map(p => setSeconds(id, p.goal))) * (fight ? 2.5 : 2) + 8; let spent = 0, gone = 0;
    const end = await this.#phase('set', (dt, now, fresh) => {
      let away = 0;
      for (const p of this.players) {
        if (p.free) { if (!p.m) away++; continue; }
        if (p.x > 0.2) { p.judge.lost(); p.r = null; p.bad = null; this.#note('그대로 있으면 멈춰요', 'wait'); continue; }      // 멈추려고 팔을 엇갈리는 동안은 세지 않는다
        const hidden = !p.m ? '카메라 앞에 서 주세요' : visibility(ex, p.m, { strictView: false });
        if (hidden) { p.gone += dt; if (p.gone > 0.8) { away++; p.judge.lost(); p.r = null; p.bad = null; this.#note(this.many ? `${p.name}: ${hidden}` : hidden, 'wait', 'tip'); } continue; }
        p.gone = 0; if (!fresh || !p.fresh) continue;
        const r = (p.r = p.judge.update(p.m, now / 1000)), who = this.many ? `${p.name}: ` : '';
        for (const e of r.events) {
          if (e.type === 'rep') {
            const near = hasBeat() && p.lastRep !== null && onBeat(now / 1000 - p.lastRep), beat = near && p.near; p.near = near; p.lastRep = now / 1000;       // 두 번 이어서 맞아야 박자로 친다
            this.#pop(p); if (!this.many) say(countWord(p.judge.reps), 'count');
            if (fight) this.#fire(p, group, power({ goal: p.units, score: e.score, beat, level: p.level }), e.score >= 95); else play('rep', { n: p.judge.reps });
            if (beat) p.beats = (p.beats ?? 0) + 1;
            if (e.fast) this.#note(who + '천천히 하면 더 세요', 'fix', 'tip'); else if (e.clean) this.#note(beat ? who + '박자가 딱 맞아요' : who + '좋아요, 그대로', 'good');
          }
          if (e.type === 'partial') { play('miss'); this.#note(who + e.message, 'fix', 'tip'); }
        }
        if (r.faults[0]) this.#note(who + r.faults[0].msg, 'fix', 'tip'); else if (r.hint) this.#note(who + r.hint, 'wait', this.time > 3 ? 'tip' : null); else if (hold && r.ok) this.#note(who + '좋아요, 그대로', 'good');
        p.bad = new Set(r.faults[0]?.joints ?? []);
        if (hold) { const n = Math.floor(credit(p)); while (p.did < n) { p.did++; if (fight) this.#fire(p, group, power({ goal: p.units, score: 90, level: p.level }), false); } } else p.did = p.judge.reps;
        if (each) { if (r.ok && p.judge.hold[r.side] < p.goal) p.side = r.side; if (p.judge.hold[p.side] >= p.goal) { const o = p.side === 'L' ? 'R' : 'L'; if (p.judge.hold[o] < p.goal) { p.side = o; play('turn'); this.note = null; this.#note(who + '이제 반대쪽', 'good', 'main'); } } }
      }
      if (!this.note) this.#note(ex.how.at(-1), 'wait');
      gone = this.players.every(p => !p.m) ? gone + dt : 0; if (gone > GONE) { gone = 0; this.pause('gone'); return undefined; }
      if (away < this.players.length) { this.active += dt; if (this.players.some(p => !p.free && p.gone <= 0.8)) spent += dt; if (kg) this.kcal += ((ex.met * 3.5 * kg) / 200) * (dt / 60); }
      for (const p of this.players) {
        const v = each ? Math.min(p.goal, p.judge.hold[p.side]) : credit(p);
        this.#num(p, Math.floor(v), `/ ${p.goal}${hold ? '초' : ''}${each ? ` ${SIDE[p.side]}` : ''}`);
      }
      this.ui.bar.style.transform = `scaleX(${clamp(hold ? credit(this.players[0]) / this.players[0].units : this.players[0].r?.progress ?? 0, 0, 1)})`;
      // 아무도 안 보이면 몬스터도 멈춰 기다린다
      if (fight && away < this.players.length) for (const [i, f] of this.fields.entries()) { if (this.mode === 'duel' && this.players[i].gone > 0.8) continue; f.update(dt); if (!f.hearts) f.recover(); }
      const here = this.here, full = p => credit(p) >= cap(p), sides = p => !each || credit(p) >= p.units;
      for (const p of this.players) if (!here.includes(p)) p.left = true;
      if (this.mode === 'duel' && fight) for (const p of here) if (!p.free && this.fieldOf(p).clear && sides(p)) { p.free = true; p.r = null; p.bad = null; this.note = null; if (here.length > 1) this.#note(`${p.name}: ${credit(p) ? '다 막았어요, 쉬어도 돼요' : '다음 물결부터 함께 해요'}`, 'good', 'main'); }
      if (here.every(p => full(p) || (fight && this.fieldOf(p).clear && sides(p)))) return true;
      if (spent > limit) return 'late';
      return undefined;
    }, () => 'skip');
    const done = p => fight && this.fieldOf(p).clear;
    if (fight && end === 'skip' && !this.fields.every(f => f.clear) && this.players.every(p => credit(p) < p.units / 2)) this.passed = true;    // 거의 안 하고 건너뛴 물결
    for (const p of this.players) { this.#record(p, ex, part, done(p), end === 'late'); this.#num(p, '', ''); }
    this.#demo(false); this.ex = null; this.ui.bar.style.transform = 'scaleX(0)'; this.fight = false;
  }
  #record(p, ex, part = 1, done = false, late = false) {
    const j = p.judge; p.judge = null; p.r = null; p.bad = null; if (!j) return;
    const secs = Math.round(j.hold.all + j.hold.L + j.hold.R);
    if (!j.reps && !j.partials && secs < 1 && !(late && !p.left)) return;
    p.marks.push(this.ui.step.textContent.split('/')[0]);
    p.items.push({ ex: ex.id, reps: ex.unit === 'reps' ? j.reps : null, secs: ex.unit === 'hold' ? secs : null, acc: j.accuracy(), goal: p.goal, base: Math.max(1, Math.round(ex.amount * part)), ...(done && { done: true }), ...(late && !done && { late: true }), faults: { ...j.faultCount } });
  }

  // ───────────── 공격과 효과 ─────────────
  #fire(p, group, value, sharp) { play(group); if (sharp) play('sharp'); this.fieldOf(p).shoot(group, value, { who: p.i, sharp }); }
  #effects(now) {
    for (const [i, f] of this.fields.entries()) for (const e of f.take()) {
      const at = now + (e.auto ? 260 : 300);
      if (e.type === 'hit') { if (e.auto) play(e.group, { quiet: true }); this.shots.push({ i, foe: e.foe, group: e.group, from: now, to: at, auto: e.auto, sharp: e.sharp, who: e.who }); this.hits.push({ i, foe: e.foe, group: e.group, at, auto: e.auto }); if (!e.auto) this.floats.push({ i, foe: e.foe, at, text: Math.max(1, Math.round(e.value)), weak: e.weak }); }
      if (e.type === 'down') { this.sleepers.push({ i, foe: e.foe, x: e.foe.x, at }); if (this.time > 0) setTimeout(() => !this.ended && play('sleep'), 280); }
      if (e.type === 'bump') { play('gate'); this.#note('성문에 부딪혔어요, 다시 밀어내요', 'wait'); }
      if (e.type === 'fall') { this.fell = true; this.note = null; play('mend'); this.#note('성문을 고쳤어요, 다시 해 봐요', 'wait', 'main'); }
    }
    const old = (list, ms) => { while (list.length && now - list[0].at > ms) list.shift(); };
    this.shots = this.shots.filter(s => now < s.to); old(this.hits, 450); old(this.floats, 750); old(this.sleepers, 1700);
    this.fields.forEach((f, i) => { const el = this.ui.hearts[i]; if (el && el.dataset.n !== String(f.hearts)) { el.dataset.n = f.hearts; el.setAttribute('aria-label', `버팀 ${f.hearts}/${HEARTS}`); el.innerHTML = Array.from({ length: HEARTS }, (_, k) => `<i class="${k < f.hearts ? 'on' : ''}"></i>`).join(''); } });
  }
  #num(p, v, goal) { const u = this.ui.counts[p.i], t = String(v); if (u.num.textContent !== t) u.num.textContent = t; if (u.goal.textContent !== goal) u.goal.textContent = goal; }
  #pop(p) { if (!calm.matches) this.ui.counts[p.i].num.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], 180); }
  /** 시범 인형. like: 이 동작의 다른 모습 { name, frames }(튜토리얼의 '조금만') */
  #demo(on, like = null) { this.ui.demo.hidden = !on; this.like = like; if (on) this.ui.demoName.textContent = like?.name ?? this.ex.name; }

  // ───────────── 멈춤과 끝 ─────────────
  #pauseButton() { this.ui.pause.innerHTML = this.paused ? `${icon('play')}<span>계속</span>` : `${icon('pause')}<span>멈춤</span>`; }
  /** 멈춤과 계속. why: 'x'(두 팔 X) | 'gone'(자리를 비움) | true(창을 가림) */
  pause(why) {
    if (!this.phase || this.fixing || this.state === 'menu') return;
    if (this.paused) { if (!why) this.#resume(); return; }
    this.paused = true; this.why = why; this.kept = this.back ? '' : this.ui.banner.innerHTML; this.back = null; this.ui.menu.inert = this.ui.cards.inert = true; this.seenFor = 0; this.#pauseButton(); hush(); holdMusic(true); this.#lose(); this.#banner(null);
    const gone = why === 'gone', set = this.state === 'set';
    this.stop = new HandMenu(this.ui.stop, { kind: 'stop', title: gone ? '안 보여서 멈췄어요' : '잠시 멈췄어요', body: `<p class="hm-note">${gone ? '돌아오면 저절로 이어져요.' : '몬스터도 함께 쉬고 있어요.'}</p>`, cards: [
      { value: 'back', title: '이어 하기', art: icon('play'), tone: 'main' }, ...(this.virtual ? [] : [{ value: 'fit', title: '화면 맞추기', art: icon('camera') }]), ...(set && this.fight ? [{ value: 'skip', title: '이 물결 건너뛰기', art: icon('next'), slow: true }] : []),
      { value: 'leave', title: this.lesson ? '튜토리얼 그만하기' : '여기서 끝내기', art: icon('close'), slow: true, tone: 'back' }] },
      v => ({ back: () => this.#resume(), fit: () => this.fit(), skip: () => { this.#unpause(); this.skip(); }, leave: () => this.leave() })[v]());
    this.said = this.ui.text.textContent; this.#tell(this.virtual ? '카드를 눌러 골라요' : '한 손을 들어 골라요', 'wait'); play('open'); say(gone ? '안 보여서 잠시 멈췄어요. 돌아오면 이어 해요.' : why === true ? '잠시 멈췄어요.' : '잠시 멈췄어요. 이어 하려면 한 손을 들어요.');
  }
  #unpause() { this.paused = false; this.ui.menu.inert = this.ui.cards.inert = false; this.menu?.rearm(); this.low = this.virtual; this.stop?.close(); this.stop = null; this.#pauseButton(); holdMusic(false); this.#lose(); this.note = null; if (this.kept) this.#banner(this.kept); this.kept = ''; if (this.said) this.#tell(this.said, 'wait'); }
  /** 멈춘 동안: 자리를 비워서 멈췄으면 돌아와 1.5초 서 있을 때 저절로 이어 간다 */
  #waiting(dt) {
    if (!this.lower !== !this.wasLower) { this.wasLower = this.lower; this.#tell(this.lower ? '손을 한 번 내렸다가 들어요' : '한 손을 들어 골라요', 'wait'); }
    if (this.why === 'gone' && !this.stop.busy) { this.seenFor = this.players.some(p => p.m) ? this.seenFor + dt : 0; if (this.seenFor > 1.5) this.#resume(); }
  }
  /** 이어 하기. 운동하던 중이면 자리를 잡고 셋을 센 뒤에 잇는다 */
  #resume() { this.#unpause(); if (this.state === 'set') this.#steady(); }
  #steady() { if (!this.virtual) { this.back = { ok: 0, wait: 0, n: 4, count: 3 }; say('자리를 잡아요. 셋을 세고 시작해요.'); this.#tell('자리를 잡아요', 'wait'); } }
  #returning(dt) {
    const b = this.back, ok = this.players.some(p => p.m && (!this.ex || !visibility(this.ex, p.m))); b.wait += dt; b.ok = ok ? b.ok + dt : 0;
    if (b.n === 4 && b.ok < 0.6 && b.wait < 10) return;
    b.count -= b.n === 4 ? 0 : dt; const n = b.n === 4 ? 3 : Math.ceil(b.count);
    if (n !== b.n && n > 0) { b.n = n; play('tick'); this.#banner(`<div class="w-three">${n}</div>`); }
    if (n <= 0) { this.back = null; this.#banner(null); this.#lose(); this.last = null; play('go'); }
  }
  /** 하던 장면을 잠깐 치워 두고 화면을 맞춘 뒤, 그 자리에서 잇는다 */
  async fit() {
    if (this.virtual || this.fixing || this.fitted || !this.phase || this.menu?.spec.kind === 'fit') return;
    if (this.paused) this.#unpause();
    hush(); this.#lose();
    const { phase, state, time, total, menu, scene, until, ex, outline, picking } = this, ui = this.ui, look = [ui.banner, ui.cards, ui.act, ui.fact].filter(Boolean).map(el => [el, el.hidden]), text = ui.text.textContent, bar = ui.bar.style.transform;
    const kept = (this.fitted = { phase, time, total, menu, scene, until, ex, outline, picking });      // finish()도 이것을 되살려 하던 만큼 저장한다
    for (const [el] of look) el.hidden = true;
    this.phase = null; this.menu = null; this.outline = null; this.back = null; this.until = 0;
    let result; try { result = await this.#fitting(); } catch (e) { this.fitted = null; phase.reject(e); return; }
    if (this.ended) return;
    this.fitted = null; Object.assign(this, kept);
    this.#state(state); for (const [el, hidden] of look) el.hidden = hidden;
    ui.bar.style.transform = bar; this.note = null; this.#tell(text, 'wait'); this.low = false; this.#lose();
    if (menu) { menu.mount(ui.menu); menu.rearm(); }
    if (result === 'virtual') this.#settle('virtual'); else if (state === 'set') this.#steady();      // 튜토리얼에서 카메라가 빠져 체험으로 바꿨다
  }
  #fitting() {
    const fresh = () => { for (const p of this.players) { p.reader.reset(); p.m = null; } };
    return fitView({
      ask: spec => this.#ask(spec), me: () => this.players.map(p => p.m).filter(Boolean).sort((a, b) => b.torso - a.torso)[0] ?? null, camera: () => this.source, whole: () => this.many || this.source?.aspect < 1,
      turn: n => { if (!this.source.virtual && !this.source.shared) this.source.turn = n; fresh(); },
      retake: async wide => { const { source } = this; this.retaking = performance.now(); fresh(); try { await source.retake(wide); } catch (e) { console.error(e); if (!this.ended && source === this.source) this.cut = true; } this.retaking = undefined; fresh(); },
    });
  }

  /** 이 단계를 그만하고 결과로 간다 */
  leave() { this.kept = ''; if (this.paused) this.#unpause(); this.back = null; const p = this.phase; this.phase = null; hush(); p?.reject(LEAVE); }
  /** 끝내기 단추: 한 번은 멈춤 메뉴를 보이고, 멈춘 채 또 누르면 그만한다 */
  askEnd() { if (!this.phase && !this.fixing && performance.now() - (this.retaking ?? -9999) < 3000) return; if (this.fixing || !this.phase || this.state === 'menu') this.finish(); else if (this.paused) this.leave(); else this.pause(); }
  /** Esc: 멈추기와 이어 하기, 메뉴 안에서는 한 칸 뒤로 */
  escape() {
    if (this.paused) { this.pause(); return; }
    const back = this.state === 'menu' && !this.fixing ? this.menu?.spec.cards.findIndex((k, _, all) => k.value === 'back' || all.length === 1) ?? -1 : -1;
    if (back >= 0) this.menu.pick(back); else this.askEnd();
  }
  skip() { if (!this.paused && !this.back && !this.fixing && this.phase?.skip) this.#settle(this.phase.skip()); }

  finish() {
    if (this.ended) return;
    const asked = this.fitted && this.phase; if (this.fitted) Object.assign(this, this.fitted);      // 화면을 맞추다가 끝내면 하던 장면으로 돌려놓고 저장한다
    this.#close();                                      // 하던 단계가 있으면 한 만큼 저장한다
    this.ended = true; clearTimeout(this.hidden); cancelAnimationFrame(this.raf); this.source?.stop(); this.lock?.release?.().catch(() => {}); hush(); holdMusic(false); stopMusic();
    document.removeEventListener('keydown', this.onKey); document.removeEventListener('visibilitychange', this.onHide);
    asked?.reject(END); this.phase?.reject(END); this.phase = null; this.root.onclick = null; this.root.innerHTML = '';
    this.done({ stage: this.stage.id ?? null });
  }

  // ───────────── 그리기 ─────────────
  #draw(now, dt) {
    this.#effects(now);
    const t = calm.matches ? 0 : now / 1000; this.scroll = (this.scroll ?? 0) + (this.state === 'set' && !this.fight ? dt * 60 : 0);
    const [c, W, H, d] = fit(this.ui.field), box = this.ui.field.getBoundingClientRect(), mr = (this.state === 'rest' && !NARROW.matches ? this.ui.menu : this.ui.frame).getBoundingClientRect();      // 쉴 때는 패널 오른쪽부터가 들판이다
    if (!W || !H) return;
    if (this.trip) this.#walk(c, W, H, d, t); else drawScene(c, this.scene ?? this.stage.area ?? 'blanket', W, H, t, 0);
    if (this.state === 'menu') { c.fillStyle = 'rgb(16 29 36 / .5)'; c.fillRect(0, 0, W, H); }
    // 몬스터가 걷는 길: 넓은 화면은 거울 오른쪽, 휴대폰은 거울 위쪽
    const tall = NARROW.matches, left = tall ? 0 : (mr.right - box.left) * d, bottom = tall ? (mr.top - box.top) * d : H, n = this.fields.length;
    if (this.trip || this.state === 'menu') { this.#mirror(); this.#figures(t, now); return; }
    if (tall) { c.save(); c.beginPath(); c.rect(0, 0, W, bottom); c.clip(); drawScene(c, this.stage.area ?? 'blanket', W, bottom, t, 0); }
    this.fields.forEach((f, i) => this.#lane(c, f, i, { x: left, w: W - left, y0: (bottom * i) / n, h: bottom / n, d, t, now, first: i === 0, tall }));
    if (tall) c.restore();
    this.#mirror(); this.#figures(t, now);
  }
  /** 수비대장이 다음 성으로 걷는다. 옛 성은 왼쪽으로 나가고 새 성이 오른쪽에서 들어온다 */
  #walk(c, W, H, d, t) {
    const { from, to, seconds } = this.trip, k = calm.matches ? 1 : clamp(this.time / seconds, 0, 1), go = k * seconds * 260 * d, mr = this.ui.frame.getBoundingClientRect(), box = this.ui.field.getBoundingClientRect(), tall = NARROW.matches, bottom = tall ? (mr.top - box.top) * d : H, x0 = tall ? 0 : (mr.right - box.left) * d, w = W - x0;
    drawScene(c, from, W, bottom, t, go); const mix = from === to ? 0 : clamp((k - 0.3) / 0.25, 0, 1); if (mix) { c.save(); c.globalAlpha = mix; drawScene(c, to, W, bottom, t, go); c.restore(); }
    c.save(); c.beginPath(); c.rect(0, 0, W, bottom); c.clip();
    const gate = Math.min(bottom * 0.4, w * 0.27), gx = x0 + gate * 0.42, floor = bottom * 0.88, left = (1 - k) * seconds * 260 * d;
    if (gx - go > x0 - gate) drawGate(c, gx - go, floor, gate, { hearts: HEARTS, t }); drawGate(c, gx + left, floor, gate, { hearts: HEARTS, t });
    const stay = clamp(1 - left / (w * 0.5), 0, 1), size = gate * 0.9, x = x0 + w * 0.5 * (1 - stay) + (gx + gate * 0.62) * stay, me = this.players[0], j = solve(poseAt({ frames: WALK }, stay >= 1 ? 0 : t, 'side'), 'side');
    const o = drawFigure(c, j, { x: x - size / 2, y: floor - size * 1.08, w: size, h: size * 1.1 }, { ...(SUITS[me.wear?.suit] ?? SUITS['suit-blue']), floor: 'transparent' }, { bounds: { x0: -0.45, x1: 0.45, y0: -1.05, y1: 0.02 }, mirror: false }); this.#hat(c, me, o.X(j.head), 0.065 * o.s, 0);
    c.restore();
  }
  /** 탑은 단계마다 조금 커지고, 막 자랐을 때 통 튄다 */
  #grown(key, level, now) { const g = (this.sizes ??= {}); if (g[key]?.level !== level) g[key] = { level, at: now }; const k = calm.matches ? 1 : Math.min(1, (now - g[key].at) / 450); return (1 + 0.09 * (level - 1)) * (1 + 0.28 * Math.sin(k * Math.PI)); }
  #lane(c, f, i, { x, w, y0, h, d, t, now, tall }) {
    const duel = this.fields.length > 1, floor = y0 + h * (duel ? 0.93 : 0.88), back = y0 + h * (duel ? 0.86 : 0.81), size = Math.min(h * (duel ? 0.4 : 0.25), w * 0.2), gate = Math.min(h * (duel ? 0.55 : 0.4), w * 0.27), gx = x + gate * 0.42;
    if (duel) { c.fillStyle = 'rgb(16 29 36 / .35)'; c.fillRect(x, back - 2 * d, w, h - (back - y0) + 2 * d); if (i) { c.fillStyle = this.players[i].color; c.fillRect(x, y0, w, 3 * d); } }
    const high = m => size * (m.boss ? BOSS : 1) * (BIG[m.id] ?? 1), X = (v, m) => gx + gate * 0.35 + v * (w - gate * 0.77 - high(m) * (BIG[m.id] ? 1 : 0.68)), kick = s => clamp(1 - (f.time - s) / 0.25, 0, 1);
    const bump = Math.max(0, ...f.foes.map(m => 1 - (f.time - m.bump) / 0.5).filter(v => v <= 1));
    const spot = {}, th = size * 0.86; f.towers.forEach((tw, k) => { spot[tw.group] = [gx + gate * 0.52 + th * 0.58 * (k + 0.35), back]; drawTower(c, tw.group, ...spot[tw.group], th * this.#grown(`${i}${tw.group}`, tw.level, now), { level: tw.level, kick: calm.matches ? 0 : kick(tw.shot), t }); });
    drawGate(c, gx, floor, gate, { hearts: f.hearts, hit: calm.matches ? 0 : bump, t });
    for (const s of this.sleepers) if (s.i === i) { const k = (now - s.at) / 1700, m = s.foe; if (k < 0) continue; c.save(); c.globalAlpha = clamp((1 - k) * 2.5, 0, 1); drawMonster(c, m.id, { x: X(s.x, m), y: floor, size: high(m), t, mood: 'sleep' }); c.restore(); }
    if (this.state === 'rest') this.coming?.slice(0, 4).forEach((m, k, all) => { c.globalAlpha = 0.85; drawMonster(c, m.id, { x: X(1 - (m.boss ? 0.12 : 0) - k * (0.5 / Math.max(3, all.length)), m), y: floor, size: high(m), t: t + k, mood: 'idle' }); c.globalAlpha = 1; });      // 다음 물결이 들판 끝에서 기다린다
    for (const m of [...f.onField].reverse()) {
      const s = high(m), mx = X(m.x, m), hurt = f.time - m.hurt < 0.3, near = m.x < 0.22;
      drawMonster(c, m.id, { x: mx, y: floor, size: s, t: t + m.max, mood: hurt ? 'hurt' : near ? 'attack' : 'idle' });
      const bw = Math.max(54 * d, s * 0.7), by = Math.min(floor + 8 * d, y0 + h - 15 * d); c.fillStyle = '#101D24'; c.beginPath(); c.roundRect(mx - bw / 2 - 3 * d, by - 3 * d, bw + 6 * d, 16 * d, 6 * d); c.fill();
      c.fillStyle = '#2C424D'; c.fillRect(mx - bw / 2, by, bw, 10 * d); c.fillStyle = '#EE6B55'; c.fillRect(mx - bw / 2, by, (bw * m.hp) / m.max, 10 * d);
      if (m.slow > 0) { c.strokeStyle = HIT_COLORS.flex; c.lineWidth = 4 * d; c.beginPath(); c.arc(mx, floor - 4 * d, s * 0.42, Math.PI, 0); c.stroke(); }
    }
    const where = foe => [X(foe.x, foe), floor - high(foe) * 0.5];
    if (!calm.matches) for (const s of this.shots) if (s.i === i) drawShot(c, s.group, s.auto || spot[s.group] ? [spot[s.group]?.[0] ?? gx, back - th * 0.7] : [gx, floor - gate * 0.75], where(s.foe), clamp((now - s.from) / (s.to - s.from), 0, 1), { auto: s.auto, sharp: s.sharp, d });
    for (const s of this.hits) if (s.i === i && now >= s.at) drawHit(c, s.group, ...where(s.foe), high(s.foe) * (s.auto ? 0.5 : 1), calm.matches ? 0.45 : (now - s.at) / 420);
    c.textAlign = 'center'; c.lineJoin = 'round';
    for (const s of this.floats) if (s.i === i && now >= s.at) { const k = (now - s.at) / 700; let [px, py] = s.tower ? [spot[s.tower]?.[0] ?? gx, back - th * 0.8] : where(s.foe); if (tall) px = Math.min(px, x + w - 150 * d); c.font = `400 ${(s.weak ? 46 : 36) * d * (tall ? 0.7 : 1)}px "Black Han Sans", sans-serif`; c.globalAlpha = clamp((1 - k) * 3, 0, 1); c.lineWidth = 8 * d; c.strokeStyle = '#101D24'; const y = py - (s.tower ? th * 0.35 : high(s.foe) * 0.45) - (calm.matches ? 0 : k * 46 * d), label = s.weak ? `약점 ${s.text}` : String(s.text); c.strokeText(label, px, y); c.fillStyle = s.weak ? '#F2B632' : '#F4F7F5'; c.fillText(label, px, y); c.globalAlpha = 1; }
  }
  #mirror() {
    const [c, W, H, d] = fit(this.ui.mirror), A = this.source?.aspect ?? 16 / 9, ex = this.ex, whole = this.many || A < 1 || (ex?.floor && this.menu?.spec.kind !== 'fit');
    c.fillStyle = this.virtual ? '#1B2D36' : C.bg; c.fillRect(0, 0, W, H);
    // 서서 하는 동작은 화면을 꽉 채우고(양옆을 자름), 눕거나 둘이 할 때는 전체를 보여 준다
    const all = Math.min(H, W / A), full = whole ? all : Math.min(Math.max(H, W / A), (W / A) * 2.1), h = this.virtual ? full : all + ((full - all) * store.settings.fitView) / STEPS, w = h * A, x = (W - w) / 2, y = whole && !(this.many && H > W * 0.8) ? (H - h) / 2 : h < H && !this.virtual ? (H - h) / 2 : H - h;
    if (this.virtual) this.source.all?.forEach((j, i) => {
      const s = this.source.spots[i], k = s.scale * h, mid = j.view ? 0 : 0, half = w / 2 / k;
      const suit = SUITS[this.players[i]?.wear?.suit] ?? SUITS['suit-blue'], cx = x + w - s.cx * w, o = drawFigure(c, j, { x: cx - w / 2, y, w, h }, { ...suit, halo: '#1B2D36' }, { bounds: { x0: mid - half, x1: mid + half, y0: -0.95 / s.scale, y1: 0.05 / s.scale }, prop: { bottle: ex?.bottle } });
      this.#hat(c, this.players[i], o.X(j.head), 0.065 * o.s, (-j.headLean * Math.PI) / 180);
    });
    else if (this.source?.ready) { c.save(); c.translate(x + w, y); c.scale(-1, 1); c.drawImage(this.source.image, 0, 0, w, h); c.restore(); }
    for (const p of this.players) if (p.m && !this.cut) {
      const P = drawBody(c, p.m, { x, y, w, h, A, d, bad: p.bad, good: this.many ? p.color : C.good, arc: this.state === 'set' && ex ? { ex, judge: p.judge, r: p.r } : null });
      if (!this.virtual) { const a = P.earL, b = P.earR, r = Math.max(Math.hypot(a.x - b.x, a.y - b.y) * 0.62, p.m.torso * h * 0.2), lean = ex?.view === 'side' ? 0 : Math.atan2(a.y - b.y, a.x - b.x); this.#hat(c, p, [(a.x + b.x) / 2, (a.y + b.y) / 2], r, Math.abs(lean) > 1.4 ? 0 : lean); }
    }
    if (this.outline && !this.virtual) this.#outline(c, W / 2, y, h, this.outline === 'solid', d);
    if (this.many) { c.setLineDash([10 * d, 12 * d]); c.strokeStyle = 'rgb(244 247 245 / .4)'; c.lineWidth = 2 * d; c.beginPath(); c.moveTo(W / 2, 0); c.lineTo(W / 2, H); c.stroke(); c.setLineDash([]); }
  }
  /** 서는 자리: 사람 모양 점선 틀. 온몸이 보이면 이어진 선이 된다 */
  #outline(c, x, y, H, ok, d) {
    c.save(); c.translate(x, y + H * 0.94); c.scale(H * 0.84, H * 0.84); c.lineJoin = 'round';
    const half = [[0.05, -0.83], [0.13, -0.81], [0.19, -0.46], [0.14, -0.45], [0.105, -0.66], [0.1, -0.46], [0.11, 0], [0.02, 0], [0, -0.42]], body = new Path2D();
    [...half, ...half.slice(0, -1).reverse().map(([a, b]) => [-a, b])].forEach(([a, b]) => body.lineTo(a, b)); body.closePath();
    const head = new Path2D(); head.ellipse(0, -0.92, 0.058, 0.072, 0, 0, 7);
    if (!ok) c.setLineDash([0.03, 0.022]);
    for (const [color, w] of [[C.bg, 9], [ok ? C.good : C.near, 5]]) { c.strokeStyle = color; c.lineWidth = (w * d) / (H * 0.84); c.stroke(body); c.stroke(head); }
    c.restore();
  }
  #hat(c, p, at, r, lean) { if (p?.wear?.hat) drawHat(c, p.wear.hat, at[0], at[1], r, lean); }
  #figures(t, now) {
    if (this.menu) paintGame(this.ui.menu, now);
    const show = (cv, ex, side, like) => { const [c, w, h] = fit(cv); if (!w) return; c.clearRect(0, 0, w, h); const demo = like ?? (side ? { frames: ex.demo.frames.filter(f => !f[3] || f[3] === side) } : ex.demo), pose = calm.matches ? demo.frames[Math.min(1, demo.frames.length - 1)][2] : poseAt(demo, t, ex.view); drawFigure(c, solve(pose, ex.view), { x: 0, y: 0, w, h }, C, { work: ex.work, bounds: ex.demo.bounds, prop: { bottle: ex.bottle } }); };
    if (!this.ui.demo.hidden && this.ex) show(this.ui.demoView, this.ex, this.ex.sides === 'each' && this.players[0].judge ? this.players[0].side : null, this.like);
    if (!this.ui.cards.hidden) for (const cv of this.ui.cards.querySelectorAll('canvas')) if (cv.dataset.skill) show(cv, byId[cv.dataset.skill]); else { const [c, w, h] = fit(cv), s = Math.min(w, h); if (!w) continue; c.clearRect(0, 0, w, h); if (cv.dataset.art === 'gate') drawGate(c, w / 2, h * 0.9, s * 0.62, { t }); else if (cv.dataset.art === 'person') drawFigure(c, solve(byId.stepjack.demo.frames[1][2], 'front'), { x: 0, y: 0, w, h }, { ...SUITS['suit-blue'], floor: 'transparent' }, { bounds: byId.stepjack.demo.bounds }); else if (cv.dataset.art === 'camera') drawCamera(c, w / 2, h / 2, s * 0.4); else drawPieces(c, w / 2, h * 0.68, s * 0.42, 5); }
  }
}
