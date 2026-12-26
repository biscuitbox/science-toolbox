// 운동 화면: 자리 잡기 → 3초 세기 → 동작 → 쉬기 → … → 끝
import { BodyReader, Judge, visibility } from './engine.js';
import { solve, poseAt, drawFigure, drawProtractor } from './figure.js';
import { byId, SIDE, arcs } from './exercises.js';
import { say, beep, hush, countWord } from './voice.js';
import { CameraSource, VirtualSource } from './camera.js';
import { store } from './store.js';
import { icon, esc } from './ui.js';

const C = { bg: '#101D24', near: '#F4F7F5', far: '#6F8B97', work: '#6FD0F2', floor: '#6F8B97', good: '#6FD0F2', fix: '#FFB454', line: '#6F8B97', halo: '#101D24' };
const BONES = [['shoulderL', 'shoulderR'], ['hipL', 'hipR'], ['shoulderL', 'hipL'], ['shoulderR', 'hipR'], ['shoulderL', 'elbowL'], ['elbowL', 'wristL'], ['shoulderR', 'elbowR'], ['elbowR', 'wristR'], ['hipL', 'kneeL'], ['kneeL', 'ankleL'], ['ankleL', 'toeL'], ['hipR', 'kneeR'], ['kneeR', 'ankleR'], ['ankleR', 'toeR']];
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

export class Workout {
  /** plan: {name, rest, items: [[동작, 양, 세트], …]}, test: 체력 측정 정의 */
  constructor(root, { plan, test, virtual }) {
    this.root = root; this.plan = plan; this.test = test; this.virtual = virtual;
    this.queue = test ? [{ ex: test.ex, amount: test.ex.amount, set: 1, sets: 1 }]
      : plan.items.flatMap(([id, amount, sets = 1]) => Array.from({ length: sets }, (_, i) => ({ ex: byId[id], amount, set: i + 1, sets })));
    this.index = 0; this.results = []; this.total = 0; this.active = 0; this.kcal = 0;
    this.level = store.settings.level; this.reader = new BodyReader(); this.state = 'load'; this.samples = [];
  }

  run() {
    this.#layout();
    this.promise = new Promise(done => (this.done = done));
    this.onKey = e => {
      if (e.code === 'Space' && !(this.root.contains(e.target) && e.target.closest('button'))) { e.preventDefault(); if (!e.repeat) this.pause(); }
      if (e.key === 'Escape') this.askEnd();
    };
    this.onHide = () => { if (!document.hidden) this.#awake(); if (document.hidden && !this.paused && ['place', 'count', 'go', 'rest'].includes(this.state)) this.pause(true); };
    document.addEventListener('keydown', this.onKey); document.addEventListener('visibilitychange', this.onHide);
    document.activeElement?.blur();             // 가려진 시작 버튼이 스페이스바로 다시 눌리지 않게
    this.#begin();
    return this.promise;
  }
  /** 화면이 저절로 꺼지지 않게. 탭을 옮겼다 오면 풀리므로 다시 부른다 */
  async #awake() { try { const l = await navigator.wakeLock?.request('screen'); if (this.ended) l?.release(); else this.lock = l; } catch { /* 없어도 된다 */ } }
  get #any() { return this.results.length > 0 || !!this.kept; }

  #layout() {
    this.root.innerHTML = `
      <div class="w" data-state="load">
        <header class="w-top">
          <div class="w-where"><b>${esc(this.plan?.name ?? this.test.name)}</b><span class="w-step"></span></div>
          <span class="w-fps" title="카메라 장면을 1초에 몇 장 읽는지"></span>
          <button type="button" class="w-btn" data-do="pause">${icon('pause')}<span>멈춤</span></button>
          <button type="button" class="w-btn" data-do="skip">${icon('next')}<span>건너뛰기</span></button>
          <button type="button" class="w-btn" data-do="end">${icon('close')}<span>끝내기</span></button>
        </header>
        <div class="w-stage"><canvas class="w-view" role="img" aria-label="거울 화면과 관절 표시"></canvas>
          <div class="w-over" hidden></div>
          ${this.virtual ? `<div class="w-sim"><span>가상 인물</span><div role="group" aria-label="가상 인물의 동작">
            <button type="button" data-sim="good" aria-pressed="true">바른 동작</button><button type="button" data-sim="partial" aria-pressed="false">덜 움직이기</button><button type="button" data-sim="bad" aria-pressed="false">자주 하는 실수</button></div></div>` : ''}
        </div>
        <aside class="w-side">
          <h1 class="w-name"></h1>
          <div class="w-count"><span class="w-num">0</span><span class="w-goal"></span></div>
          <canvas class="w-demo" role="img" aria-label="시범 동작"></canvas>
        </aside>
        <div class="w-bar" aria-hidden="true"><i></i></div>
        <div class="w-say" data-tone="wait"><span class="w-mark" aria-hidden="true"></span><p aria-live="polite"></p></div>
      </div>`;
    const $ = s => this.root.querySelector(s);
    this.ui = { box: $('.w'), step: $('.w-step'), fps: $('.w-fps'), over: $('.w-over'), view: $('.w-view'), demo: $('.w-demo'), name: $('.w-name'), num: $('.w-num'), goal: $('.w-goal'), bar: $('.w-bar i'), say: $('.w-say'), text: $('.w-say p'), mark: $('.w-mark'), pause: $('[data-do=pause]') };
    this.root.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.do) ({ pause: () => this.pause(), skip: () => this.skip(), end: () => this.askEnd(), more: () => { this.until += 10; }, now: () => { this.until = 0; }, retry: () => this.#begin(), virtual: () => { this.virtual = true; this.#layout(); this.#begin(); }, quit: () => this.finish(true), back: () => this.pause() })[b.dataset.do]?.();
      if (b.dataset.sim) { this.source.setMode(b.dataset.sim); this.root.querySelectorAll('[data-sim]').forEach(x => x.setAttribute('aria-pressed', x === b)); }
      b.blur();
    };
  }

  async #begin() {
    this.source?.stop();
    this.#state('load');
    this.#show();
    this.#tell(this.virtual ? '가상 인물을 준비해요' : '카메라와 인식 모델을 준비해요', 'wait');
    this.#over(this.virtual ? null : '<h2>준비하고 있어요</h2><p>처음 한 번은 인식 모델(약 25MB)을 받느라 시간이 걸려요. 카메라 허용을 묻는 창이 뜨면 허용을 눌러 주세요.</p><p>영상은 이 컴퓨터 안에서만 처리하고 저장하지 않아요.</p>');
    const source = this.source = this.virtual ? new VirtualSource() : new CameraSource();
    try { await source.start(); } catch (e) {
      if (source !== this.source || this.ended) return;
      this.#state('error'); this.#tell('카메라를 확인해 주세요', 'fix');
      this.#over(`<h2>${esc(e.message)}</h2><p>${esc(e.help ?? '새로 고친 뒤 다시 해 주세요.')}</p><div class="w-row"><button type="button" class="w-big" data-do="retry">다시 해 보기</button>${this.#any ? '<button type="button" class="w-big ghost" data-do="quit">여기서 끝내기</button>' : '<button type="button" class="w-big ghost" data-do="virtual">카메라 없이 체험</button>'}</div>`);
      return;
    }
    if (this.ended || source !== this.source) { source.stop(); return; }
    source.onended = () => {
      if (this.ended) return;
      if (this.judge && !this.test) { this.judge.lost(); this.kept = this.judge; }      // 하던 세트는 이어서 센다
      this.judge = null; this.paused = false; this.#pauseButton(); hush();
      this.#state('error'); this.#tell('카메라를 확인해 주세요', 'fix');
      this.#over(`<h2>카메라 연결이 끊겼어요</h2><p>카메라를 다시 연결하고 눌러 주세요. ${this.test ? '측정은 처음부터 다시 해요.' : '지금까지 한 운동은 남아 있어요.'}</p><div class="w-row"><button type="button" class="w-big" data-do="retry">${this.test ? '다시 재기' : '이어서 하기'}</button><button type="button" class="w-big ghost" data-do="quit">여기서 끝내기</button></div>`);
    };
    this.#awake();
    this.#over(null); this.#place();
    cancelAnimationFrame(this.raf); this.lastTick = null;
    const loop = now => { if (this.ended) return; this.raf = requestAnimationFrame(loop); this.#tick(now); };
    this.raf = requestAnimationFrame(loop);
  }

  get item() { return this.queue[this.index]; }
  #state(s) { this.state = s; this.since = 0; this.ui.box.dataset.state = s; }
  #over(html) { this.ui.over.hidden = !html; this.ui.over.innerHTML = html ?? ''; }
  #tell(text, tone, voice) {
    if (this.ui.text.textContent !== text) this.ui.text.textContent = text;
    if (this.ui.say.dataset.tone !== tone) { this.ui.say.dataset.tone = tone; this.ui.mark.innerHTML = icon({ good: 'check', fix: 'arrow', wait: 'person' }[tone]); }
    if (voice) say(text, voice);
  }

  /** 새 동작이나 세트의 화면 글자 */
  #show() {
    const { ex, amount, set, sets } = this.item;
    this.ui.name.textContent = ex.name;
    this.ui.step.textContent = this.test ? '체력 측정' : `${this.index + 1}/${this.queue.length}${sets > 1 ? ` · ${set}세트째 (모두 ${sets})` : ''}`;
    this.ui.goal.textContent = this.goalText = this.test ? { timed: `/ ${this.test.seconds}초 동안`, max: '초', angle: '도' }[this.test.mode] : ex.unit === 'reps' ? `/ ${amount}회` : `/ ${amount}초`;
    this.ui.num.textContent = '0'; this.ui.bar.style.transform = 'scaleX(0)';
  }

  #place() {
    const { ex } = this.item;
    this.#state('place'); this.#show(); this.judge = null; this.okFor = 0; this.baseline = []; this.samples = []; this.sideNow = 'L';
    if (this.kept?.reps) this.#num(this.kept.reps);
    this.reader.reset(); this.m = null;
    const face = ex.floor ? '옆모습이 보이게 자리를 잡아요' : ex.view === 'side' ? '옆모습이 보이게 서요' : '카메라를 보고 서요';
    this.placeText = this.test?.id === 'chair' ? '옆모습이 보이게 앉아요' : face;
    this.#tell(this.placeText, 'wait'); say(`${ex.name}. ${this.placeText}.`);
  }

  pause(auto) {
    if (!['place', 'count', 'go', 'rest'].includes(this.state)) return;
    this.paused = auto === true ? true : !this.paused;
    this.#pauseButton(); hush(); this.judge?.lost();
    this.note = null; this.#tell(this.paused ? '쉬었다가 이어서 해요' : this.state === 'rest' ? '숨을 고르며 쉬어요' : '이어서 해요', 'wait');
    if (this.paused) this.#over('<h2>잠시 멈췄어요</h2><p>물을 한 모금 마셔도 좋아요.</p><div class="w-row"><button type="button" class="w-big" data-do="back">계속하기</button><button type="button" class="w-big ghost" data-do="quit">여기서 끝내기</button></div>');
    else if (this.state === 'rest') this.#restPanel(); else this.#over(null);
  }
  #pauseButton() { this.ui.pause.innerHTML = this.paused ? `${icon('play')}<span>계속</span>` : `${icon('pause')}<span>멈춤</span>`; }
  askEnd() { if (['load', 'error'].includes(this.state) || (!this.#any && !this.judge)) this.finish(true); else if (!this.paused) this.pause(); }
  skip() {
    if (this.paused || !['place', 'count', 'go', 'rest'].includes(this.state)) return;
    if (this.test) return this.finish(true);
    if (this.state === 'rest') { this.until = 0; return; }
    this.#record();
    this.#next(true);
  }

  #tick(now) {
    const dt = this.lastTick == null ? 0 : Math.min(0.25, (now - this.lastTick) / 1000); this.lastTick = now;
    const { ex } = this.item;
    if (this.virtual) this.source.follow(ex, this.state === 'go');
    if (this.paused || this.state === 'error') { this.#draw(); return; }
    if (this.state !== 'load') this.total += dt;
    this.since += dt;
    let lm;
    if (this.state !== 'rest') lm = this.source.read(now);
    if (lm !== undefined) { this.m = lm ? this.reader.read(lm, this.source.aspect, now / 1000) : null; if (lm) this.seen = now; }
    const m = now - (this.seen ?? 0) < 700 ? this.m : null;
    this.arcSide = null;

    if (this.state === 'place') {
      const why = !m ? '카메라 앞에 서 주세요' : visibility(ex, m) ?? (this.item.ex.unit === 'reps' ? ex.ready?.(m) : null);
      if (why) { this.okFor = 0; this.#tell(this.since < 2.5 && !m ? this.placeText : why, 'wait'); if (this.since > 5 && now - (this.nag ?? 0) > 7000) { this.nag = now; say(why); } }
      else { this.okFor += dt; this.#tell('좋아요, 그대로 있어요', 'good'); if (this.okFor > 1) { this.#state('count'); this.left = 4; } }
    } else if (this.state === 'count') {
      if (!m || visibility(ex, m)) { if ((this.bad = (this.bad ?? 0) + dt) > 0.8) { this.bad = 0; this.#over(null); this.#place(); return; } } else this.bad = 0;
      const n = 3 - Math.floor(this.since);
      if (n !== this.left && n > 0) { this.left = n; beep('tick'); this.#over(`<div class="w-three">${n}</div>`); this.#tell(ex.how[ex.how.length > 1 ? 1 : 0], 'wait'); }
      if (m && lm && ex.adaptive) this.baseline.push(ex.signal(m));
      if (n <= 0) {
        const b = this.baseline.sort((a, c) => a - c);
        this.judge = this.kept ?? new Judge(ex, { level: this.test ? 'normal' : this.level, baseline: b.length ? b[b.length >> 1] : undefined, grace: this.test?.grace });
        this.kept = null;
        this.#over(null); this.#state('go'); beep('go'); say('시작', 'main'); this.note = null; this.goodSaid = false;
      }
    } else if (this.state === 'go') this.#go(m, lm, now, dt);
    else if (this.state === 'rest') this.#rest(dt);
    if (this.source.fps && now - (this.fpsAt ?? 0) > 1000) { this.fpsAt = now; const f = Math.round(this.source.fps); this.ui.fps.textContent = this.virtual ? '체험 중' : `${f}장/초${f < 9 ? ' · 느려요' : ''}`; }
    this.#draw();
  }

  #go(m, lm, now, dt) {
    const { ex, amount } = this.item, j = this.judge;
    this.active += dt; this.setTime = (this.setTime ?? 0) + dt;
    const kg = store.latest('weight');
    if (kg) this.kcal += (ex.met * 3.5 * kg / 200) * (dt / 60);
    const hidden = !m ? '카메라 앞에 서 주세요' : visibility(ex, m, { strictView: false });
    if (hidden) {
      this.gone = (this.gone ?? 0) + dt;
      if (this.gone > 0.8) { if (this.test?.mode !== 'max' || this.gone > 1.5) j.lost(); this.r = null; this.#note(hidden, 'wait', now, 'tip'); }
    } else this.gone = 0;
    if (m && lm && !hidden) {
      const r = this.r = j.update(m, now / 1000);
      for (const e of r.events) {
        if (e.type === 'rep') { beep('rep'); this.#pop(j.reps); say(countWord(j.reps), 'count'); if (e.fast) this.#note('조금 천천히 해요', 'fix', now, 'tip'); else if (e.clean) this.#note('좋아요, 그대로', 'good', now); }
        if (e.type === 'partial') { beep('miss'); this.#note(e.message, 'fix', now, 'tip'); }
      }
      if (r.faults[0]) this.#note(r.faults[0].msg, 'fix', now, 'tip');
      else if (r.hint) this.#note(r.hint, 'wait', now, this.setTime > 3 ? 'tip' : null);
      else if (ex.unit === 'hold' && r.ok) this.#note('좋아요, 그대로', 'good', now);
      this.faultJoints = new Set(r.faults[0]?.joints ?? []);
      this.ui.bar.style.transform = `scaleX(${Math.max(0, Math.min(1, ex.unit === 'hold' ? this.#holdPart() : r.progress))})`;
      if (this.test?.mode === 'angle') { const v = this.test.measure(m); if (v !== null && v > 0) this.samples.push(v); }
    }
    if (!this.note) this.#note(ex.how.at(-1), 'wait', now);

    if (this.test) return this.#testStep(j);
    if (ex.unit === 'reps') { if (j.reps >= amount) this.#setDone(); }
    else {
      const each = ex.sides === 'each', now2 = this.#holdNow();
      this.#num(Math.floor(now2.secs));
      const goal = `/ ${amount}초${each ? ` <b>${SIDE[now2.side]}</b>` : ''}`;
      if (this.goalText !== goal) this.ui.goal.innerHTML = this.goalText = goal;
      if (each) {
        for (const s of ['L', 'R']) if (j.hold[s] >= amount && !j['done' + s]) { j['done' + s] = true; if (j.hold[s === 'L' ? 'R' : 'L'] < amount) { beep('done'); this.note = null; this.#note('이제 반대쪽', 'good', now, 'main'); } }
        if (j.hold.L >= amount && j.hold.R >= amount) this.#setDone();
      } else if (j.hold.all >= amount) this.#setDone();
    }
  }
  #holdNow() {
    const j = this.judge, { ex, amount } = this.item;
    if (ex.sides !== 'each') return { secs: Math.min(amount, j.hold.all), side: '' };
    // 바른 자세가 잡힌 쪽을 따라가고, 한쪽을 다 하면 반대쪽으로 넘어간다
    if (this.r?.ok && j.hold[this.r.side] < amount) this.sideNow = this.r.side;
    if (j.hold[this.sideNow] >= amount) this.sideNow = this.sideNow === 'L' ? 'R' : 'L';
    return { secs: Math.min(amount, j.hold[this.sideNow]), side: this.sideNow };
  }
  #holdPart() { return this.test ? (this.test.mode === 'max' ? Math.min(1, this.judge.streak / this.test.max) : 1) : this.#holdNow().secs / this.item.amount; }

  #testStep(j) {
    const t = this.test;
    if (t.mode === 'timed') {
      const left = Math.max(0, t.seconds - this.since);
      this.#num(j.reps); this.ui.goal.textContent = `회 · ${Math.ceil(left)}초 남음`;
      if (left <= 0) this.#testDone(j.reps + (j.trackers.some(t => t.phase === 'deep') ? 1 : 0));   // 끝날 때 서 있으면 1회로 센다
    } else if (t.mode === 'max') {
      const max = this.virtual ? Math.min(20, t.max) : t.max;           // 가상 인물은 지치지 않으므로 체험은 20초까지만
      this.#num(Math.floor(j.streak || j.best));
      const over = j.best >= 2 && j.badSince !== null && j.last - j.badSince > (t.grace ?? 0.4);
      if (over || j.streak >= max || (j.best >= 2 && this.gone > 1.5)) this.#testDone(Math.min(max, Math.floor(j.best)));
      else if (this.since > 40 && j.best < 2) this.#testDone(null);
    } else {
      const s = [...this.samples].sort((a, b) => b - a), v = s[Math.floor(s.length * 0.1)] ?? 0;
      this.#num(v); this.ui.goal.textContent = `도 · ${Math.max(0, Math.ceil(t.seconds - this.since))}초 남음`;
      if (this.since >= t.seconds) this.#testDone(v || null);
    }
  }
  #testDone(value) { beep('done'); this.value = value; this.finish(false); }

  /** 안내 문장은 한 번 뜨면 1.6초는 둔다. 교정은 다른 말보다 먼저 */
  #note(text, tone, now, voice) {
    const n = this.note;
    if (n && n.text !== text && now - n.at < (n.tone === 'fix' ? 1600 : 500)) return;
    if (!n || n.text !== text) { this.note = { text, tone, at: now }; if (voice) say(text, voice); } else if (tone === 'fix') { n.at = Math.max(n.at, now - 600); if (voice) say(text, voice); }
    this.#tell(text, tone);
  }
  #num(v) { const t = String(v); if (this.ui.num.textContent !== t) this.ui.num.textContent = t; }
  #pop(v) { this.#num(v); if (!calm.matches) this.ui.num.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }], 180); }

  #record() {
    const { ex } = this.item, j = this.judge ?? this.kept;
    this.kept = null;
    if (!j) return;
    const secs = j.hold.all + j.hold.L + j.hold.R;
    if (j.reps || j.partials || secs >= 1) this.results.push({ ex: ex.id, reps: ex.unit === 'reps' ? j.reps : null, secs: ex.unit === 'hold' ? Math.round(secs) : null, acc: j.accuracy(), faults: { ...j.faultCount } });
    this.judge = null; this.setTime = 0; this.r = null; this.faultJoints = null;
  }
  #setDone() { this.#record(); beep('done'); this.#next(false); }
  #next(skipped) {
    this.#over(null);
    if (this.index + 1 >= this.queue.length) return this.finish(false);
    this.index++;
    if (skipped) return this.#place();
    this.#state('rest'); this.until = this.plan.rest; this.#show(); this.#restPanel();
    this.#tell('숨을 고르며 쉬어요', 'good');
    say(`잘했어요. ${this.until}초 쉬고, 다음은 ${this.item.ex.name}.`);
  }
  #restPanel() {
    const { ex, amount, set, sets } = this.item;
    this.#over(`<div class="w-rest"><p>쉬는 시간</p><div class="w-left">${Math.ceil(this.until - this.since)}</div><p class="w-nexttext">다음: <b>${esc(ex.name)}</b> ${amount}${ex.unit === 'reps' ? '회' : '초'}${sets > 1 ? ` (${set}/${sets}세트)` : ''}</p><p class="w-care">${esc(ex.care)}</p><div class="w-row"><button type="button" class="w-big ghost" data-do="more">10초 더 쉬기</button><button type="button" class="w-big" data-do="now">바로 시작</button></div></div>`);
  }
  #rest() {
    const left = Math.ceil(this.until - this.since), el = this.ui.over.querySelector('.w-left');
    if (el && el.textContent !== String(Math.max(0, left))) { el.textContent = Math.max(0, left); if (left <= 3 && left > 0) beep('tick'); }
    if (left <= 0) { this.#over(null); this.#place(); }
  }

  finish(quit) {
    if (this.ended) return;
    if (!this.test) this.#record();
    this.ended = true;
    cancelAnimationFrame(this.raf); this.source?.stop(); this.lock?.release?.().catch(() => {}); hush();
    document.removeEventListener('keydown', this.onKey); document.removeEventListener('visibilitychange', this.onHide);
    this.root.onclick = null; this.root.innerHTML = '';
    const kg = store.latest('weight');
    this.done({ quit, virtual: this.virtual, value: this.value ?? null, results: this.results, total: Math.round(this.total), active: Math.round(this.active), kcal: kg ? Math.round(this.kcal) : null });
  }

  // ── 그리기 ──
  #fit(canvas) {
    const r = canvas.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), w = Math.round(r.width * d), h = Math.round(r.height * d);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    return [canvas.getContext('2d'), w, h, d];
  }
  #draw() {
    const { ex } = this.item;
    const [c, W, H, d] = this.#fit(this.ui.view);
    c.fillStyle = C.bg; c.fillRect(0, 0, W, H);
    const A = this.source?.aspect ?? 16 / 9, h = Math.min(H, W / A), w = h * A, x0 = (W - w) / 2, y0 = (H - h) / 2;
    if (this.virtual) {
      c.fillStyle = '#1B2D36'; c.fillRect(x0, y0, w, h);
      if (this.source.joints) {
        const s = h * 0.78, dm = this.source.demo(), b = dm.bounds ?? ex.demo.bounds ?? { x0: -0.45, x1: 0.45 }, mid = (b.x0 + b.x1) / 2, half = w / 2 / s;
        drawFigure(c, this.source.joints, { x: x0, y: y0, w, h }, { near: '#38505C', far: '#2A3F4A', work: '#38505C', floor: '#4A626E', halo: '#1B2D36' }, { bounds: { x0: mid - half, x1: mid + half, y0: -0.95 / 0.78, y1: 0.05 / 0.78 }, prop: { wall: ex.demo.wall, chair: ex.demo.chair, bottle: ex.bottle } });
      }
    } else if (this.source?.video?.readyState >= 2) {
      c.save(); c.translate(x0 + w, y0); c.scale(-1, 1); c.drawImage(this.source.video, 0, 0, w, h); c.restore();
    }
    const m = this.state === 'rest' ? null : this.m;
    if (m) {
      const at = n => ({ x: x0 + w - (m.P[n].x / A) * w, y: y0 + m.P[n].y * h, v: m.P[n].v });
      const P = Object.fromEntries(Object.keys(m.P).map(n => [n, at(n)])), bad = this.faultJoints ?? new Set();
      const unit = m.torso * h, thick = Math.max(4 * d, unit * 0.045);
      c.lineCap = 'round';
      for (const pass of [0, 1]) for (const [a, b] of BONES) {
        const weak = Math.min(P[a].v, P[b].v) < 0.45, fix = bad.has(a) || bad.has(b);
        if (weak && !pass) continue;
        c.setLineDash(pass && fix ? [14 * d, 10 * d] : []);
        c.lineWidth = pass ? thick * (weak ? 0.5 : 1) : thick + 5 * d;
        c.strokeStyle = pass ? (weak ? C.line : fix ? C.fix : C.good) : C.bg;
        c.beginPath(); c.moveTo(P[a].x, P[a].y); c.lineTo(P[b].x, P[b].y); c.stroke();
      }
      c.setLineDash([]);
      for (const n of new Set(BONES.flat())) {
        c.beginPath(); c.arc(P[n].x, P[n].y, thick * 0.75, 0, 7); c.lineWidth = 2 * d;
        if (P[n].v < 0.45) { c.strokeStyle = C.line; c.stroke(); } else { c.fillStyle = bad.has(n) ? C.fix : C.near; c.fill(); c.strokeStyle = C.bg; c.stroke(); }
      }
      if (ex.arc && this.state === 'go') this.#arcs(c, P, m, ex, unit, d);
    }
    const [c2, w2, h2] = this.#fit(this.ui.demo);
    c2.clearRect(0, 0, w2, h2);
    if (h2 > 40) {
      const t = calm.matches ? 0 : performance.now() / 1000, prop = { wall: ex.demo.wall, chair: ex.demo.chair, bottle: ex.bottle };
      // 좌우를 따로 하는 동작은 지금 할 쪽만 보여 준다
      const side = this.judge && ex.sides === 'each' ? this.#holdNow().side : null, demo = side ? { frames: ex.demo.frames.filter(f => !f[3] || f[3] === side) } : ex.demo;
      const opt = { work: ex.work, bounds: ex.demo.bounds, prop };
      if (calm.matches) { drawFigure(c2, solve(demo.frames[0][2], ex.view), { x: 0, y: 0, w: w2 / 2, h: h2 }, C, opt); drawFigure(c2, solve(demo.frames.at(side ? -1 : 1)[2], ex.view), { x: w2 / 2, y: 0, w: w2 / 2, h: h2 }, C, opt); }
      else drawFigure(c2, solve(poseAt(demo, t, ex.view), ex.view), { x: 0, y: 0, w: w2, h: h2 }, C, opt);
    }
  }
  #arcs(c, P, m, ex, unit, d) {
    const a = ex.arc;
    const tr = this.judge?.trackers?.slice().sort((x, y) => (y.p ?? 0) - (x.p ?? 0))[0];
    const sides = a.both ? ['L', 'R'] : a.front ? [ex.sideOf(m)] : [a.bySide ? (tr?.side || this.r?.side || m.S) : m.S];
    for (const s of sides) {
      const [p, q, r] = arcs[a.at](s).map(n => P[n]);
      const numeric = ex.unit === 'reps' && ex.rest > 2 ? this.judge?.target : undefined;
      const fix = this.faultJoints?.size > 0;
      drawProtractor(c, [p.x, p.y], [q.x, q.y], [r.x, r.y], { radius: unit * 0.36, color: fix ? C.fix : C.good, track: C.near, target: a.target ?? numeric, lineWidth: Math.max(6 * d, unit * 0.06), reached: (this.r?.progress ?? 0) >= 0.96, dashed: fix });
    }
  }
}
export { mmss };
