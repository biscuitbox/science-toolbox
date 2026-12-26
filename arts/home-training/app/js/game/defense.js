// 디펜스 화면: 몸풀기 → [기술 고르기 → 자리 잡기 → 물결 막기 → 쉬기] 되풀이 → 마무리 스트레칭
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
import { SKILLS, MONSTERS, GROUPS } from './data.js';
import { drawMonster, drawScene, drawHat, drawHit, drawPieces, SUITS, HIT_COLORS } from './art.js';
import { drawGate, drawTower, drawShot } from './castle.js';
import { Field, HEARTS } from './field.js';
import { teach } from './tutorial.js';
import { fitAmount, power, setSeconds, offer, waveHp } from './rules.js';

const END = Symbol('끝'), calm = matchMedia('(prefers-reduced-motion: reduce)'), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const LEFT = 10;                        // 이만큼(초) 안 보이면 자리를 떠난 것으로 보고 기다리지 않는다
/** 웹캠 그림 */
function drawCamera(c, x, y, r) { c.save(); c.translate(x, y); c.scale(r / 100, r / 100); c.lineWidth = 9; c.lineJoin = 'round'; c.strokeStyle = '#15272F'; for (const [fill, draw] of [['#8FA3AE', () => c.roundRect(-45, 62, 90, 24, 8)], ['#8FA3AE', () => c.rect(-9, 40, 18, 26)], ['#F4F7F5', () => c.roundRect(-92, -60, 184, 104, 34)], ['#1B2D36', () => c.arc(0, -8, 36, 0, 7)], ['#6FD0F2', () => c.arc(0, -8, 17, 0, 7)]]) { c.fillStyle = fill; c.beginPath(); draw(); c.fill(); c.stroke(); } c.restore(); }
const COLORS = ['#6FD0F2', '#F2B632'], BIG = { whale: 0.72 }, BOSS = 1.6;
const WARM = ['stepjack', 'highknee'], unitsOf = (ex, goal) => (ex.unit === 'hold' && ex.sides === 'each' ? goal * 2 : goal);

export class Defense {
  /**
   * stage: data.js의 단계, mode: 'solo' | 'duo'(함께 막기) | 'duel'(각자 성 지키기)
   * players: [{ id, name, level, sessions, wear }]
   * lesson: true면 물결 대신 튜토리얼(tutorial.js)을 한다
   */
  constructor(root, { stage, mode = 'solo', players, virtual, lesson = false }) {
    Object.assign(this, { root, stage, mode, virtual, lesson, state: 'load', total: 0, active: 0, kcal: 0, used: [], wins: [], shots: [], floats: [], hits: [], sleepers: [] });
    this.players = players.map((p, i) => ({ ...p, i, color: COLORS[i], reader: new BodyReader(), items: [], m: null, seen: 0, miss: 0, score: 0 }));
    this.fields = mode === 'duel' ? players.map(() => new Field()) : [new Field({ share: 1 / players.length })];
    this.many = players.length > 1;
  }
  /** 지금 함께 하고 있는 사람. 둘이 할 때 한 사람이 자리를 떠나면 남은 사람만으로 이어 간다 */
  get here() { const h = this.players.filter(p => p.miss <= LEFT); return h.length ? h : this.players; }
  fieldOf(p) { return this.fields[this.mode === 'duel' ? p.i : 0]; }

  run() {
    this.#layout();
    const area = this.stage.area ?? 'blanket'; prepare([...new Set((this.lesson ? [area] : [area, `rest:${area}`, ...(this.stage.boss ? [`boss:${area}`] : [])]).map(pickSong))].filter(id => id && id !== 'mine'));      // 준비하는 동안 음악도 그려 둔다
    this.onKey = e => {
      const button = this.root.contains(e.target) && e.target.closest('button');
      if (e.code === 'Space' && !button) { e.preventDefault(); if (!e.repeat) this.pause(); }
      if (e.key === 'Enter' && !button && !this.paused) this.ui.act?.querySelector('button')?.click();
      if (e.key === 'Escape') this.askEnd();
      if (e.key === 'ArrowLeft') this.picked?.(0); if (e.key === 'ArrowRight') this.picked?.(1);
    };
    this.onHide = () => { if (!document.hidden) this.#awake(); else if (!this.paused && this.phase) this.pause(true); };
    document.addEventListener('keydown', this.onKey); document.addEventListener('visibilitychange', this.onHide);
    document.activeElement?.blur();
    return new Promise(done => {
      this.done = done;
      this.#begin().then(() => this.#script()).then(() => this.finish(false), e => { if (e !== END) { console.error(e); this.finish(true); } });
    });
  }
  async #awake() { try { const l = await navigator.wakeLock?.request('screen'); if (this.ended) l?.release(); else this.lock = l; } catch { /* 없어도 된다 */ } }

  // ───────────── 화면 뼈대 ─────────────
  #layout() {
    const gate = i => `<div class="g-gate" ${this.mode === 'duel' ? `style="--who:${COLORS[i]}"` : ''}><span>${this.mode === 'duel' ? esc(this.players[i].name) + '의 성문' : '성문'}</span><span class="g-hearts" role="img"></span></div>`;
    this.root.innerHTML = `<div class="g" data-state="load" data-many="${this.many}" ${this.lesson ? 'data-lesson' : ''}>
      <header class="w-top"><div class="w-where"><b>${esc(this.stage.name)}</b><span class="w-step">${this.stepHtml ?? ''}</span></div><span class="w-fps"></span>
        ${soundButton(quietNow())}<button type="button" class="w-btn" data-do="pause">${icon('pause')}<span>멈춤</span></button><button type="button" class="w-btn" data-do="skip">${icon('next')}<span>건너뛰기</span></button><button type="button" class="w-btn" data-do="end">${icon('close')}<span>끝내기</span></button></header>
      <div class="g-stage"><canvas class="g-field" role="img" aria-label="성으로 몰려오는 몬스터"></canvas>
        <div class="g-mirror"><canvas role="img" aria-label="거울 화면과 관절 표시"></canvas>${this.players.map(p => `<div class="g-count" data-i="${p.i}" style="--who:${p.color}">${this.many ? `<b>${esc(p.name)}</b>` : ''}<span class="g-num"></span><span class="g-goal"></span></div>`).join('')}
          ${this.lesson ? '<div class="g-act" hidden></div>' : this.virtual ? '<div class="w-sim"><div role="group" aria-label="가상 인물의 동작"><button type="button" data-sim="good" aria-pressed="true">바른 동작</button><button type="button" data-sim="partial" aria-pressed="false">덜 움직이기</button><button type="button" data-sim="bad" aria-pressed="false">자주 하는 실수</button></div></div>' : ''}</div>
        <div class="g-demo" hidden><canvas role="img" aria-label="시범 동작"></canvas><b></b></div>
        <div class="g-gates">${this.fields.map((_, i) => gate(i)).join('')}</div>
        <div class="g-fact" hidden></div><div class="g-cards" hidden></div><div class="g-banner" hidden></div><div class="w-over" hidden></div></div>
      <div class="w-bar" aria-hidden="true"><i></i></div>
      <div class="w-say" data-tone="wait"><span class="w-mark" aria-hidden="true"></span><p aria-live="polite"></p></div></div>`;
    const $ = s => this.root.querySelector(s), $$ = s => [...this.root.querySelectorAll(s)];
    this.ui = { box: $('.g'), step: $('.w-step'), fps: $('.w-fps'), field: $('.g-field'), mirror: $('.g-mirror canvas'), frame: $('.g-mirror'), demo: $('.g-demo'), demoView: $('.g-demo canvas'), demoName: $('.g-demo b'), hearts: $$('.g-hearts'), cards: $('.g-cards'), act: $('.g-act'), fact: $('.g-fact'), banner: $('.g-banner'), over: $('.w-over'), bar: $('.w-bar i'), say: $('.w-say'), text: $('.w-say p'), mark: $('.w-mark'), pause: $('[data-do=pause]'), counts: $$('.g-count').map(e => ({ box: e, num: e.querySelector('.g-num'), goal: e.querySelector('.g-goal') })) };
    this.root.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.do) this.command(b.dataset.do);
      if (b.dataset.act) this.act?.(b.dataset.act);
      if (b.dataset.pick) this.picked?.(+b.dataset.pick);
      if (b.dataset.sim) { this.source.setMode(b.dataset.sim); this.root.querySelectorAll('[data-sim]').forEach(x => x.setAttribute('aria-pressed', x === b)); }
      b.blur();
    };
  }
  /** 단추와 휴대폰 리모컨이 함께 쓰는 명령 */
  command(name) {
    ({ pause: () => this.pause(), back: () => this.pause(), skip: () => this.skip(), now: () => { if (['show', 'rest', 'place', 'count'].includes(this.state)) this.skip(); }, end: () => this.askEnd(), more: () => { if (this.until) this.until += 10; }, retry: () => this.retry?.(), virtual: () => { this.virtual = true; this.swapped = this.lesson && !!this.fixing; this.#layout(); this.retry?.(); }, quit: () => this.finish(true), left: () => this.picked?.(0), right: () => this.picked?.(1) })[name]?.();
  }
  #state(s) { this.state = s; this.ui.box.dataset.state = s; }
  #over(html) { this.ui.over.hidden = !html; this.ui.over.innerHTML = html ?? ''; }
  #banner(html) { this.ui.banner.hidden = !html; this.ui.banner.innerHTML = html ?? ''; }
  #tell(text, tone, voice) {
    if (this.ui.text.textContent !== text) this.ui.text.textContent = text;
    if (this.ui.say.dataset.tone !== tone || !this.ui.mark.innerHTML) { this.ui.say.dataset.tone = tone; this.ui.mark.innerHTML = icon({ good: 'check', fix: 'arrow', wait: 'person' }[tone]); }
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
    holdMusic(false); this.#awake(); this.#over(null); this.cut = false; this.last = null;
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
      const state = this.state, over = this.paused ? this.kept : this.ui.over.innerHTML;     // 멈춤 창이 떠 있었다면 그 밑에 있던 것을 되살린다
      if (this.paused) { this.paused = false; this.#pauseButton(); }
      this.#stuck('카메라 연결이 끊겼어요', '카메라를 다시 연결하고 눌러 주세요. 몬스터도 기다리고 있어요.', this.lesson).then(() => this.#begin()).then(() => { this.fixing = false; this.#state(state); this.#over(over); holdMusic(false); if (this.swapped) { this.swapped = false; this.#settle('virtual'); } }, () => {});
      return;
    }
    if (this.fixing || !this.phase) { this.#draw(now, dt); return; }
    if (this.paused) { this.#draw(now, 0); return; }
    this.time += dt; this.total += dt;
    if (this.virtual) this.source.follow(this.ex ?? byId.stepjack, this.state === 'set');
    const all = this.source.readAll(now);
    if (all) this.#assign(all, now);
    for (const p of this.players) { if (now - p.seen > 700) p.m = null; p.miss = p.m ? 0 : p.miss + dt; }
    const value = this.phase.update(dt, now, !!all);
    if (this.source.fps && now - (this.fpsAt ?? 0) > 1000) { this.fpsAt = now; const f = Math.round(this.source.fps); this.ui.fps.textContent = this.virtual ? '체험 중' : `${f}장/초${f < 9 ? ' · 느려요' : ''}`; }
    this.#draw(now, dt);
    if (value !== undefined) this.#settle(value);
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
    this.#song();
    if (this.lesson) { this.next = await teach(this, this.#lessonTools()); this.won = true; return; }
    const { stage } = this, opt = { quiet: store.settings.quietOnly, floor: store.settings.gameFloor && !this.many, bottle: store.settings.gameBottle && !this.many, front: this.many, level: Math.min(...this.players.map(p => p.level)) };
    this.#draw(performance.now(), 0);
    this.#step('몸풀기');
    await this.#show(`<h2>${esc(stage.name)}</h2><p>몬스터가 오기 전에 몸을 풀며 탑을 하나 깨워요.</p>`, 2.6, `${stage.name}. 먼저 몸을 풀며 탑을 깨워요.`);
    const warm = WARM[this.players[0].items.length + Math.floor(Math.random() * 2) & 1];
    await this.#ready(warm); await this.#set(warm, { part: 0.6 });
    for (const f of this.fields) f.build('cardio');
    play('build'); await this.#show('<h2>별 대포를 세웠어요</h2><p>탑은 물결마다 혼자서도 조금씩 막아 줘요.</p>', 2.4, '별 대포를 세웠어요.');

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
    this.wins = this.fields.map(f => f.down);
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

  /** 쉬면서 다음 물결 보기. 첫 물결 앞은 짧게 */
  async #rest(foes, round, w) {
    this.#song('rest'); const first = !this.used.length, seconds = first ? 6 : Math.max(10, store.settings.gameRest), count = {};
    for (const f of round ? foes : w.boss ? foes : w) count[f] = (count[f] ?? 0) + 1;
    this.until = seconds; this.ex = null; this.cards = Object.keys(count);
    this.#over(`<div class="g-next"><p>${first ? '첫 물결이 다가와요' : '숨을 고르며 물을 마셔요'}</p><div class="w-left">${seconds}</div><div class="g-foes">${Object.entries(count).map(([id, n]) => `<div><canvas data-foe="${id}"></canvas><b>${MONSTERS[id].name}${n > 1 ? ` × ${n}` : ''}</b><small class="g-weak" style="--c:${HIT_COLORS[MONSTERS[id].weak]}">약점: ${GROUPS[MONSTERS[id].weak].name} · ${GROUPS[MONSTERS[id].weak].tower}</small></div>`).join('')}</div><div class="w-row"><button type="button" class="w-big ghost" data-do="more">10초 더 쉬기</button><button type="button" class="w-big" data-do="now">바로 가기</button></div></div>`);
    this.#tell(`“${MONSTERS[this.cards[0]].line}”`, 'wait');
    say(w.boss && !round ? `${MONSTERS[w.boss].name} 등장. ${MONSTERS[w.boss].line}` : first ? '첫 물결이 다가와요.' : `${seconds}초 쉬어요.`);
    await this.#phase('rest', () => {
      const left = Math.max(0, Math.ceil(this.until - this.time)), el = this.ui.over.querySelector('.w-left');
      if (el && el.textContent !== String(left)) { el.textContent = left; if (left <= 3 && left) play('tick'); }
      return this.time >= this.until ? true : undefined;
    }, () => true);
    this.until = 0; this.#over(null);
  }

  /** 손을 들어(또는 누르거나 화살표로) 기술 고르기 */
  async #choose(pair, foes) {
    const weak = foes.map(f => MONSTERS[f].weak);
    const cards = pair.map((id, i) => { const s = SKILLS[id], ex = byId[id], n = this.players.map(p => this.#goal(p, id)); return { color: HIT_COLORS[s.group], canvas: `data-skill="${id}"`, title: `${ex.name}<br>${[...new Set(n)].join('·')}${ex.unit === 'reps' ? '회' : ex.sides === 'each' ? '초씩 좌우' : '초'}`, more: `<small>${s.name}</small><em>${weak.includes(s.group) ? '약점! ' : ''}${GROUPS[s.group].name} · ${GROUPS[s.group].tower}</em>` }; });
    return pair[await this.#pick(cards, { text: '고를 쪽 손을 높이 들어요', voice: `왼손은 ${byId[pair[0]].name}, 오른손은 ${byId[pair[1]].name}. 고를 쪽 손을 들어요.` })];
  }
  /**
   * 양옆 카드 둘 가운데 하나를 손을 들거나 눌러서 고른다 → 0(왼손) | 1(오른손) | late
   * cards: [{ canvas, title, more, color }], limit: 이만큼 지나면 late, sim: 가상 인물이 손을 드는 때, hint(시각): 늦을 때 바꿔 보여 줄 문장
   */
  async #pick(cards, { text, voice = text, limit = 45, sim = 2.2, late = 0, hint }) {
    this.ui.cards.innerHTML = cards.map((k, i) => `<button type="button" data-pick="${i}" style="--c:${k.color ?? HIT_COLORS.cardio}"><span class="g-hand">${i ? '오른손' : '왼손'}</span><canvas ${k.canvas}></canvas><b>${k.title}</b>${k.more ?? ''}<i></i></button>`).join('');
    this.ui.cards.hidden = false; this.ex = null;
    this.#tell(text, 'wait'); say(voice);
    const held = [0, 0], rung = [0, 0], fills = [...this.ui.cards.querySelectorAll('i')]; let choice, both = 0, told = null;
    this.picked = i => { choice = i; };
    const hand = m => { const l = m.L.wristUp > 0.3, r = m.R.wristUp > 0.3; return l && r ? 2 : l ? 0 : r ? 1 : null; };
    const i = await this.#phase('choose', dt => {
      if (this.virtual && this.time > sim) this.source.hand = 'L';
      const hands = this.players.map(p => (p.m ? hand(p.m) : null)).filter(v => v !== null), up = hands.find(v => v < 2) ?? null;
      both = up === null && hands.length ? both + dt : 0;
      const more = both > 0.6 ? '한 손만 들어요' : hint?.(this.time) ?? text; this.#tell(more, 'wait'); if (more !== text && more !== told) { told = more; say(more); }
      for (const k of [0, 1]) { held[k] = up === k ? held[k] + dt : Math.max(0, held[k] - dt * 2); fills[k].style.transform = `scaleX(${Math.min(1, held[k] / 1.2)})`; const n = Math.floor(held[k] * 4); if (n > rung[k]) play('hand', { n: n - 1 }); rung[k] = n; if (held[k] >= 1.2) choice ??= k; }
      return choice ?? (this.time > limit ? late : undefined);
    }, () => late);
    this.picked = null; if (this.virtual) this.source.hand = null;
    play('pick'); this.ui.cards.hidden = true;
    return i;
  }

  /** 자리 잡기와 3초 세기 */
  async #ready(id) {
    const ex = (this.ex = byId[id]); this.note = null;
    this.#demo(true);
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
        if (w) { ok = 0; this.#tell(this.time < 2.5 && w.includes('카메라 앞') ? face : w, 'wait'); if (this.time > 5 && this.time - nag > 7) { nag = this.time; say(w); } } else { ok += dt; this.#tell('좋아요, 그대로 있어요', 'good'); }
        return ok > 0.9 ? false : undefined;
      }, () => true);
      if (skipped) return;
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
    const limit = Math.max(...this.players.map(p => setSeconds(id, p.goal))) * (fight ? 2.5 : 2) + 8; let spent = 0;
    const end = await this.#phase('set', (dt, now, fresh) => {
      let away = 0;
      for (const p of this.players) {
        if (p.free) { if (!p.m) away++; continue; }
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
  pause(auto) {
    if (!this.phase || this.fixing) return;
    this.paused = auto === true ? true : !this.paused; this.#pauseButton(); hush(); holdMusic(this.paused); this.#lose();
    if (this.paused) { this.kept = this.ui.over.innerHTML; this.#over('<h2>잠시 멈췄어요</h2><p>몬스터도 함께 쉬고 있어요.</p><div class="w-row"><button type="button" class="w-big" data-do="back">계속하기</button><button type="button" class="w-big ghost" data-do="quit">여기서 끝내기</button></div>'); } else { this.#over(this.kept); this.note = null; }
  }
  askEnd() { if (this.fixing || !this.phase || (!this.lesson && !this.players.some(p => p.items.length || p.judge))) this.finish(true); else if (!this.paused) this.pause(); }
  skip() { if (!this.paused && !this.fixing && this.phase?.skip) this.#settle(this.phase.skip()); }

  finish(quit) {
    if (this.ended) return;
    if (!this.lesson) for (const p of this.players) if (p.judge && this.ex) this.#record(p, this.ex, this.part);
    this.ended = true; cancelAnimationFrame(this.raf); this.source?.stop(); this.lock?.release?.().catch(() => {}); hush(); holdMusic(false); stopMusic();
    document.removeEventListener('keydown', this.onKey); document.removeEventListener('visibilitychange', this.onHide);
    this.phase?.reject(END); this.phase = null; this.root.onclick = null; this.root.innerHTML = '';
    this.done({ next: this.next ?? null, quit: quit || !this.won, won: !!this.won, passed: !!this.passed, virtual: !!this.virtual, mode: this.mode, falls: this.fields.map(f => f.falls), hearts: this.fields.map(f => f.hearts), wins: this.fields.map(f => f.down), players: this.players.map(p => ({ id: p.id, name: p.name, items: p.items, beats: p.beats ?? 0, left: !!p.left })), total: Math.round(this.total), active: Math.round(this.active), kcal: store.latest('weight') ? Math.round(this.kcal) : null });
  }

  // ───────────── 그리기 ─────────────
  #draw(now, dt) {
    this.#effects(now);
    const t = calm.matches ? 0 : now / 1000; this.scroll = (this.scroll ?? 0) + (this.state === 'set' && !this.fight ? dt * 60 : 0);
    const [c, W, H, d] = fit(this.ui.field), box = this.ui.field.getBoundingClientRect(), mr = this.ui.frame.getBoundingClientRect();
    if (!W || !H) return;
    drawScene(c, this.stage.area ?? 'blanket', W, H, t, 0);
    // 몬스터가 걷는 길: 넓은 화면은 거울 오른쪽, 휴대폰은 거울 위쪽
    const tall = mr.width > box.width * 0.8, left = tall ? 0 : (mr.right - box.left) * d, bottom = tall ? (mr.top - box.top) * d : H, n = this.fields.length;
    if (tall) { c.save(); c.beginPath(); c.rect(0, 0, W, bottom); c.clip(); drawScene(c, this.stage.area ?? 'blanket', W, bottom, t, 0); }
    this.fields.forEach((f, i) => this.#lane(c, f, i, { x: left, w: W - left, y0: (bottom * i) / n, h: bottom / n, d, t, now, first: i === 0, tall }));
    if (tall) c.restore();
    this.#mirror(); this.#figures(t);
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
    const [c, W, H, d] = fit(this.ui.mirror), A = this.source?.aspect ?? 16 / 9, ex = this.ex, whole = this.many || ex?.floor || A < 1;
    c.fillStyle = this.virtual ? '#1B2D36' : C.bg; c.fillRect(0, 0, W, H);
    // 서서 하는 동작은 화면을 꽉 채우고(양옆을 자름), 눕거나 둘이 할 때는 전체를 보여 준다
    const h = whole ? Math.min(H, W / A) : Math.min(Math.max(H, W / A), (W / A) * 2.1), w = h * A, x = (W - w) / 2, y = whole && !(this.many && H > W * 0.8) ? (H - h) / 2 : H - h;
    if (this.virtual) this.source.all?.forEach((j, i) => {
      const s = this.source.spots[i], k = s.scale * h, mid = j.view ? 0 : 0, half = w / 2 / k;
      const suit = SUITS[this.players[i]?.wear?.suit] ?? SUITS['suit-blue'], cx = x + w - s.cx * w, o = drawFigure(c, j, { x: cx - w / 2, y, w, h }, { ...suit, halo: '#1B2D36' }, { bounds: { x0: mid - half, x1: mid + half, y0: -0.95 / s.scale, y1: 0.05 / s.scale }, prop: { bottle: ex?.bottle } });
      this.#hat(c, this.players[i], o.X(j.head), 0.065 * o.s, (-j.headLean * Math.PI) / 180);
    });
    else if (this.source?.video?.readyState >= 2) { c.save(); c.translate(x + w, y); c.scale(-1, 1); c.drawImage(this.source.video, 0, 0, w, h); c.restore(); }
    for (const p of this.players) if (p.m && !this.cut) {
      const P = drawBody(c, p.m, { x, y, w, h, A, d, bad: p.bad, good: this.many ? p.color : C.good, arc: this.state === 'set' && ex ? { ex, judge: p.judge, r: p.r } : null });
      if (!this.virtual) { const a = P.earL, b = P.earR, r = Math.max(Math.hypot(a.x - b.x, a.y - b.y) * 0.62, p.m.torso * h * 0.2), lean = ex?.view === 'side' ? 0 : Math.atan2(a.y - b.y, a.x - b.x); this.#hat(c, p, [(a.x + b.x) / 2, (a.y + b.y) / 2], r, Math.abs(lean) > 1.4 ? 0 : lean); }
    }
    if (this.outline && !this.virtual) this.#outline(c, W / 2, H, this.outline === 'solid', d);
    if (this.many) { c.setLineDash([10 * d, 12 * d]); c.strokeStyle = 'rgb(244 247 245 / .4)'; c.lineWidth = 2 * d; c.beginPath(); c.moveTo(W / 2, 0); c.lineTo(W / 2, H); c.stroke(); c.setLineDash([]); }
  }
  /** 서는 자리: 사람 모양 점선 틀. 온몸이 보이면 이어진 선이 된다 */
  #outline(c, x, H, ok, d) {
    c.save(); c.translate(x, H * 0.94); c.scale(H * 0.84, H * 0.84); c.lineJoin = 'round';
    const half = [[0.05, -0.83], [0.13, -0.81], [0.19, -0.46], [0.14, -0.45], [0.105, -0.66], [0.1, -0.46], [0.11, 0], [0.02, 0], [0, -0.42]], body = new Path2D();
    [...half, ...half.slice(0, -1).reverse().map(([a, b]) => [-a, b])].forEach(([a, b]) => body.lineTo(a, b)); body.closePath();
    const head = new Path2D(); head.ellipse(0, -0.92, 0.058, 0.072, 0, 0, 7);
    if (!ok) c.setLineDash([0.03, 0.022]);
    for (const [color, w] of [[C.bg, 9], [ok ? C.good : C.near, 5]]) { c.strokeStyle = color; c.lineWidth = (w * d) / (H * 0.84); c.stroke(body); c.stroke(head); }
    c.restore();
  }
  #hat(c, p, at, r, lean) { if (p?.wear?.hat) drawHat(c, p.wear.hat, at[0], at[1], r, lean); }
  #figures(t) {
    const show = (cv, ex, side, like) => { const [c, w, h] = fit(cv); if (!w) return; c.clearRect(0, 0, w, h); const demo = like ?? (side ? { frames: ex.demo.frames.filter(f => !f[3] || f[3] === side) } : ex.demo), pose = calm.matches ? demo.frames[Math.min(1, demo.frames.length - 1)][2] : poseAt(demo, t, ex.view); drawFigure(c, solve(pose, ex.view), { x: 0, y: 0, w, h }, C, { work: ex.work, bounds: ex.demo.bounds, prop: { bottle: ex.bottle } }); };
    if (!this.ui.demo.hidden && this.ex) show(this.ui.demoView, this.ex, this.ex.sides === 'each' && this.players[0].judge ? this.players[0].side : null, this.like);
    if (!this.ui.cards.hidden) for (const cv of this.ui.cards.querySelectorAll('canvas')) if (cv.dataset.skill) show(cv, byId[cv.dataset.skill]); else { const [c, w, h] = fit(cv), s = Math.min(w, h); if (!w) continue; c.clearRect(0, 0, w, h); if (cv.dataset.art === 'gate') drawGate(c, w / 2, h * 0.9, s * 0.62, { t }); else if (cv.dataset.art === 'person') drawFigure(c, solve(byId.stepjack.demo.frames[1][2], 'front'), { x: 0, y: 0, w, h }, { ...SUITS['suit-blue'], floor: 'transparent' }, { bounds: byId.stepjack.demo.bounds }); else if (cv.dataset.art === 'camera') drawCamera(c, w / 2, h / 2, s * 0.4); else drawPieces(c, w / 2, h * 0.68, s * 0.42, 5); }
    if (this.state === 'rest') for (const cv of this.ui.over.querySelectorAll('canvas[data-foe]')) { const [c, w, h] = fit(cv), id = cv.dataset.foe; if (!w) continue; c.clearRect(0, 0, w, h); drawMonster(c, id, { x: w / 2, y: h * 0.95, size: Math.min(h * 0.8, w / (id === 'whale' ? 2 : 1.65)), t, mood: 'idle' }); }
  }
}
