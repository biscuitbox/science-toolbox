// 게임 흐름: 화면 고르기, 박자 시계, 몸동작·북 입력, 차례 판정.
import { DRUMS, ORDER, COMMANDS, CYCLE, TURN, windows, place, read, lagOf, median } from './beat.js';
import { Body, MoveReader, Pointer, Hold, crossed } from './moves.js';
import { Battle, FEVER_AT, HOT_AT } from './battle.js';
import { STAGES, ZONES, BODY_TEMPO, SPICES, LESSONS, ITEMS } from './data.js';
import { Camera, CameraError } from './camera.js';
import { View } from './view.js';
import { move, pad, lids } from './figures.js';
import * as intro from './intro.js';
import * as snd from './sound.js';

const $ = s => document.querySelector(s), panel = $('#panel'), cursor = $('#cursor'), page = document.body;
const sysCalm = matchMedia('(prefers-reduced-motion: reduce)');

// ── 저장 ──
const KEY = 'lid-march', save = { cleared: {}, spices: { pepper: 0, salt: 0, rice: 0 }, learned: {}, lag: { body: null, keys: 0 }, set: { volume: 0.85, arm: 'both', help: true, slow: false, calm: null } };
// 읽은 값은 하나씩 살펴보고 받는다. 깨진 값 때문에 첫 화면에서 막히지 않게
const num = (v, a, b, d) => (typeof v === 'number' && v >= a && v <= b ? v : d);
try {
  const o = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}, s = o.set ?? {}, l = o.lag ?? {};
  STAGES.forEach((_, i) => { const m = num(o.cleared?.[i], 1, 3, 0); if (m) save.cleared[i] = m; }); for (const k in save.spices) save.spices[k] = num(o.spices?.[k], 0, STAGES.length, 0); for (const k of ['body', 'keys', 'intro']) if (o.learned?.[k] === true) save.learned[k] = true;
  save.lag = { body: num(l.body, -0.1, 0.5, null), keys: num(l.keys, -0.1, 0.5, 0) }; save.set = { volume: num(s.volume, 0, 1, 0.85), arm: ['left', 'right'].includes(s.arm) ? s.arm : 'both', help: s.help !== false, slow: s.slow === true, calm: typeof s.calm === 'boolean' ? s.calm : null };
} catch { /* 저장을 못 쓰는 브라우저에서는 이번 판만 기억한다 */ }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* 위와 같다 */ } };
const calm = () => save.set.calm ?? sysCalm.matches;

const view = new View($('#scene')); let mode = 'keys', camera = null, demo = false, reader = new MoveReader(save.set.arm), body = new Body(), lastBody = null, missing = 0;
snd.setVolume(save.set.volume);

/** 글자 한 칸의 크기(--t): 화면 점의 정수 배로 맞춰 픽셀 글꼴이 번지지 않게 한다 */
function sizeText() { const d = devicePixelRatio || 1, w = innerWidth, h = innerHeight, want = Math.max(1.3, h > w ? Math.min(w / 250, h / 500) : Math.min(w / 640, h / 370)); document.documentElement.style.setProperty('--t', `${Math.max(1, Math.round(want * d)) / d}px`); }
sizeText(); addEventListener('resize', sizeText);

// ── 박자 시계 ── 모든 것은 소리 시계에 맞춘다
const AHEAD = 0.13; let run = null;              // run: 지금 하고 있는 판
const tempo = zone => 60 / (ZONES[zone].bpm * (mode === 'body' ? BODY_TEMPO : 1) * (save.set.slow ? 0.85 : 1));
const lag = () => (mode === 'body' && !demo ? save.lag.body ?? 0.16 : demo ? 0 : save.lag.keys);

function begin(stage, { index = -1, lesson = null, sync = false, easy = 1 } = {}) {
  const battle = new Battle(stage, index >= 0 ? save.spices : {}, easy), beat = sync ? 0.75 : tempo(stage.zone);
  run = { stage, index, lesson, sync, easy, battle, beat, origin: snd.now() + 0.5, next: 0, queue: [], hits: [], cycle: 0, call: null, offs: [], live: true, heat: 0, tries: 0 };
  view.reset(battle); view.calm = calm(); reader.reset(); if (sync) run.origin += 0.4;
  go('play'); drawBoard(); drawCalls(); hud(); say(sync ? '들리는 박자에 맞춰 손뼉을 계속 쳐요' : lesson !== null ? teach() : stage.name + '! 박자를 듣고 시작해요');
}
const at = b => run.origin + b * run.beat;
/** 내 차례 전 한 바퀴(8박)는 듣기만 한다. 그래서 b는 -8부터가 아니라 0부터 세고 첫 바퀴에서는 구호를 받지 않는다 */
const listening = c => c === 0;

function tick() {
  if (!run?.live) return;
  const now = snd.now();
  while (at(run.next) < now + AHEAD) onBeat(run.next++);
  const ear = snd.heard();
  for (const e of run.queue) if (!e.rang && e.fx && e.t < now + 0.05) { snd.fx(e.fx, e.t); e.rang = true; }
  // 할 일을 먼저 떼어 낸 뒤에 한다. 하는 도중에 새로 넣은 예약이 지워지지 않는다
  const due = run.queue.filter(e => e.t <= ear).sort((a, b) => a.t - b.t), r = run; run.queue = run.queue.filter(e => e.t > ear);
  for (const e of due) { if (run !== r || !r.live) break; e.go?.(); }
}
const later = (t, go, fx) => run.queue.push({ t, go, fx });

function onBeat(b) {
  const n = b % CYCLE, c = Math.floor(b / CYCLE), t = at(b), mine = n < TURN, z = run.stage.zone;
  const stale = t < snd.now() - 0.3;                  // 화면이 잠깐 멈췄다 돌아오면 밀린 소리는 건너뛰고 차례만 잇는다
  if (run.sync) { if (!stale) snd.backing(b, t, run.beat, { zone: 0, mine: true, calling: true }); later(t, () => { flash(n); if (b === 15) endSync(); }); return; }
  if (n === CYCLE - 1) later(t + run.beat * 0.5, () => startTurn(c + 1));        // 첫 박을 조금 일찍 쳐도 받게 반 박 먼저 연다
  if (n === TURN && !listening(c)) decide(c);
  if (!stale) snd.backing(b, t, run.beat, { zone: z, mine, calling: !!run.call && !mine, heat: run.heat });
  if (!mine && run.call && run.call.id !== 'drill') { if (!stale) snd.chant(run.call.id, n - TURN, t, run.beat, { zone: z, heat: run.heat }); later(t, () => lit(n - TURN)); }
  later(t, () => { if (mine && !listening(c)) flash(n); });
  if (demo && mine && !listening(c)) { const id = (run.goal ??= demoGoal())[n]; later(t, () => strike(id, 0)); }
}
const demoGoal = () => COMMANDS[hint()].beats;
const hint = () => run.lesson !== null ? LESSONS[run.lesson].order ?? null : run.battle.advice();
const expected = () => { const l = run.lesson !== null ? LESSONS[run.lesson] : null; return l?.drill ? Array(4).fill(l.drill) : COMMANDS[hint()].beats; };

// ── 차례 ──
function startTurn(c) {
  if (!run) return; view.mine = !listening(c); view.sing = null; view.opened = null; run.cycle = c; run.goal = null;
  const L = run.lesson !== null ? LESSONS[run.lesson] : null;
  if (L) { const f = run.battle.foes[0]; if (L.foe) { f.hp = f.max; f.turn = L.order === 'guard' ? 2 : 0; view.foes.get(0).hp = f.max; } run.battle.hp = run.battle.max; }
  drawBoard(); drawCalls(); hud(); half(listening(c) ? null : 'mine');
  if (listening(c)) return; if (L) return say(teach());
  if (run.battle.turns < 2 && run.index < 3) say('내 차례! 북 네 번을 쳐요'); else say(view.bundle ? '만세로 보따리를 받아요!' : '');
}
/** 북을 쳤다. t: 귀에 들리는 시계로 친 순간 */
function strike(drum, late = lag(), when = snd.heard()) {
  if (!run?.live) return; const t = when - late, pos = (t - run.origin) / run.beat, c = Math.floor((pos + 0.5) / CYCLE);
  if (run.sync) { snd.drum(drum); view.hit(snd.heard(), DRUMS[drum].color); let off = (when - run.origin) / run.beat; off = ((off + 0.2) % 1 + 1) % 1 - 0.2; if (drum === 'ttak' && pos > 2) run.offs.push(off * run.beat); return; }
  const { beat, off } = place(t - at(c * CYCLE), run.beat), w = windows(run.beat, mode === 'body'), good = Math.abs(off) <= w.perfect && beat < TURN && !listening(c);
  snd.drum(drum, { perfect: good }); view.hit(snd.heard(), DRUMS[drum].color, good); glow(drum);
  if (beat >= TURN) { if (drum === 'chaeng' && view.bundle && !view.bundle.off && run.battle.bundle) enact(run.battle.take(), snd.heard()); return; }
  if (listening(c) || c < run.cycle || run.done === c) return;
  run.hits.push({ drum, beat, off, c });
  const cell = $(`#board .half:first-child .cell:nth-child(${beat + 1})`); if (cell && c === run.cycle) { cell.innerHTML = move(drum); cell.dataset.ok = Math.abs(off) <= w.perfect ? 2 : Math.abs(off) <= w.good ? 1 : 0; }
}
function decide(c) {
  const L = run.lesson !== null ? LESSONS[run.lesson] : null, body = mode === 'body', hits = run.hits.filter(h => h.c === c), was = run.battle.heat; run.done = c; run.hits = [];
  const allowed = Object.keys(COMMANDS).filter(id => id !== 'burst' || run.battle.fever);
  const r = read(hits, run.beat, { allowed, body, extra: L?.drill ? Array(4).fill(L.drill) : null }), t0 = at(c * CYCLE + TURN);
  run.call = r.id ? r : null; view.mine = false;
  // 늘 한쪽으로 어긋나면 조금씩 맞춰 간다. 구호로 읽히지 않았더라도 네 박의 어긋남이 고르면 더 크게 옮긴다
  if (!demo) { const beats = !r.id ? null : r.id === 'drill' ? Array(4).fill(L.drill) : COMMANDS[r.id].beats, offs = hits.filter(h => !beats || h.drum === beats[h.beat]).map(h => h.off), m = median(offs), k = body ? 'body' : 'keys'; if (offs.length >= 3 && offs.every(o => Math.abs(o - m) < 0.12)) save.lag[k] = Math.min(0.5, Math.max(-0.1, (save.lag[k] ?? 0.16) + m * (r.id ? 0.2 : 0.5))); }
  const why = { none: '북소리를 기다리고 있어요', late: '조금 늦었어요', early: '조금 빨랐어요', few: '네 박을 모두 쳐요', unknown: '없는 구호예요' }[r.why];
  later(t0, () => {
    half('army'); marks(r, hits); if (!r.id) { view.fail = snd.heard(); say(why); } else say(r.id === 'burst' ? '' : r.id === 'drill' ? (r.perfect >= 3 ? '딱 맞아요!' : '좋아요!') : COMMANDS[r.id].name + (r.perfect >= 3 ? '! 딱 맞았어요' : '!'));
    if (r.id && r.id !== 'drill') { const { song } = COMMANDS[r.id]; view.sing = { id: r.id, parts: song.map(s => s.length), text: song.map(s => s.map(x => x[0]).join('')) }; }
  }, r.id ? null : 'fail');
  if (r.id === 'drill') later(t0 + run.beat * 0.02, null, 'pick');
  if (L) { const ok = L.drill ? r.id === 'drill' : r.id === L.order; if (!L.drill && r.id) enact(run.battle.step(r), t0); if (ok) later(t0 + run.beat * 3.4, () => nextLesson()); else run.tries++; return; }
  if (r.why === 'none' && !run.battle.near.length) { run.battle.combo = 0; if (was) enact([{ beat: 0, type: 'calm' }], t0); }
  else enact(run.battle.step(r), t0);
  run.heat = run.battle.heat;
  if (run.battle.over) later(t0 + run.beat * 4.4, () => finish());
}
const SOUND = { hurt: e => (e.weak ? 'weak' : e.n > 20 ? 'crit' : 'hurt'), down: () => 'down', foe: e => (e.act === 'wrap' ? 'weak' : e.guard ? 'block' : 'foe'), shoot: () => 'shoot', charge: () => 'charge', fever: () => 'fever', burst: () => 'burst', bundle: () => 'drop', item: () => 'catch', shield: () => 'block', crack: () => 'crit' };
/** 싸움 결과를 박자에 맞춰 줄 세운다. t0: 첫 박의 시각 */
function enact(list, t0) {
  for (const e of list) later(t0 + e.beat * run.beat, () => {
    if (e.type === 'calm' && run.battle.heat) return;           // 그사이 식혜로 다시 피버가 됐다
    view.show(e, snd.heard(), run.beat); if (e.dhp) run.hp = (run.hp ?? run.battle.max) + e.dhp; if (e.type === 'foe' && !e.guard && e.n) { const p = $('#health'); p.dataset.hit = ''; setTimeout(() => delete p.dataset.hit, 300); }
    if (e.type === 'open') (view.opened ??= new Set()).add(e.foe); if (e.type === 'move') return; if (e.type === 'shoot' && e.unit === 0) view.charged = run.battle.charged; if (e.type === 'item') { say(`${ITEMS[e.kind].name}! ${ITEMS[e.kind].text}`); run.heat = run.battle.heat; if (run.battle.over && !run.ending) { run.ending = true; later(snd.now() + run.beat * 3, () => finish()); } }
    if (e.type === 'bundle') say('만세로 보따리를 받아요!'); hud();
  }, SOUND[e.type]?.(e));
}

// ── 화면 위 판 ──
const cells = f => [0, 1, 2, 3].map(f).join('');
function drawBoard() {
  const show = !run.sync && !listening(run.cycle) && (save.set.help || run.lesson !== null) ? expected() : null;
  $('#board').innerHTML = `<div class="half" data-name="${run.sync ? '손뼉' : '내 차례'}">${cells(i => `<div class="cell">${run.sync ? move('ttak') : show ? move(show[i], 'ghost') : ''}</div>`)}</div>` + (run.sync ? '' : `<div class="half" data-name="장독 차례">${cells(() => '<div class="cell"></div>')}</div>`);
  if (run.sync) half('mine');
}
function flash(n) { for (const e of document.querySelectorAll('#board [data-now]')) delete e.dataset.now; const e = $(`#board .half:first-child .cell:nth-child(${n % 4 + 1})`); if (e) e.dataset.now = ''; }
function lit(n) { const all = document.querySelectorAll('#board .half:last-child .cell'); if (!run.call || !COMMANDS[run.call.id]) return; all[n]?.setAttribute('data-sung', ''); }
function marks(r, hits) {
  const mine = document.querySelectorAll('#board .half:first-child .cell'); for (const e of mine) delete e.dataset.now;
  if (r.right) r.right.forEach((ok, i) => { if (!ok && mine[i]) mine[i].dataset.ok = 0; });
  if (r.id && r.id !== 'drill') document.querySelectorAll('#board .half:last-child .cell').forEach((e, i) => { e.innerHTML = `<b>${COMMANDS[r.id].song[i].map(s => s[0]).join('')}</b>`; });
}
function half(on) { const h = document.querySelectorAll('#board .half'); h.forEach((e, i) => e.toggleAttribute('data-on', on === (i ? 'army' : 'mine'))); $('#field').style.setProperty('--edge', on === 'mine' ? '#fffaea' : '#24101c'); run.pulse = on === 'mine'; }
const say = s => { if ($('#say').textContent !== s) $('#say').textContent = s; };
const teach = () => { const L = LESSONS[run.lesson]; return mode === 'body' ? L.text : L.keys ?? L.text; };
function drawCalls() {
  const L = run.lesson !== null ? LESSONS[run.lesson] : null, best = run.sync || listening(run.cycle) ? null : L ? L.order : save.set.help ? hint() : null, spots = { march: [1, 1], attack: [1, 2], guard: [3, 1], charge: [3, 2], burst: [1, 3] };
  $('#calls').innerHTML = run.sync || L?.drill ? '' : Object.entries(COMMANDS).filter(([id]) => (!L || id === L.order)).map(([id, k]) => `<div class="call" ${id === 'burst' && !run.battle.fever && !L ? 'data-off' : ''} data-id="${id}" style="--c:${spots[id][0]};--r:${spots[id][1]}" ${id === best ? 'data-hint' : ''}><b>${k.name}</b><span>${k.beats.map(b => move(b)).join('')}</span></div>`).join('');
}
function hud() {
  const b = run.battle, hp = Math.min(b.max, Math.max(0, run.hp ?? b.max)), v = b.heat === 2 ? 1 : b.fever ? (b.combo - FEVER_AT) / (HOT_AT - FEVER_AT) : b.combo / FEVER_AT, f = $('#fever'); $('#hud').dataset.kind = run.sync ? 'sync' : '';
  $('#health').style.visibility = run.sync || run.lesson !== null ? 'hidden' : ''; f.style.visibility = run.sync || LESSONS[run.lesson]?.drill ? 'hidden' : '';
  $('.pot').style.setProperty('--hp', hp / b.max); $('#hp').textContent = hp; f.style.setProperty('--v', b.fever ? Math.max(0.08, v) : v);
  if (b.fever) f.dataset.hot = b.heat; else delete f.dataset.hot;
  f.lastElementChild.textContent = b.heat === 2 ? `더 뜨거운 피버! ${b.combo}번 연속` : b.fever ? `피버! ${b.combo}번 연속` : b.combo ? `${b.combo}번 연속, 피버까지 ${FEVER_AT - b.combo}번` : '다섯 번 이어 가면 피버';
  $('#buffs').innerHTML = [b.charged && '힘 가득', b.oil > 0 && `참기름 ${b.oil}`, b.lid && '솥뚜껑', b.wrapped && '랩에 감김'].filter(Boolean).map(s => `<em>${s}</em>`).join('');
}
function glow(id) { const e = $(`.drum[data-id="${id}"]`); if (e) { e.dataset.hit = ''; setTimeout(() => delete e.dataset.hit, 90); } zone = { id, t: performance.now() }; }

// ── 배우기와 박자 맞추기 ──
const SCHOOL = { zone: 0, name: '처음 배우기', army: [2, 1, 1], foes: [[760, 'mold']], end: 1e9 };
const LESSON_X = 540;
function nextLesson() {
  run.lesson++; if (run.lesson >= LESSONS.length) { save.learned[mode] = true; keep(); snd.fx('win'); return result({ school: true }); }
  if (LESSONS[run.lesson].foe) { run.battle.x = LESSON_X; run.battle.charged = false; view.x = Math.min(view.x, LESSON_X); view.path = view.x < LESSON_X ? { from: view.x, to: LESSON_X, t: snd.heard(), d: run.beat } : null; run.battle.combo = 0; run.battle.bundle = null; }
}
function endSync() {
  const v = lagOf(run.offs); if (v !== null) { save.lag.body = v; keep(); run.live = false; snd.fx('pick'); return save.learned.body ? map() : begin(SCHOOL, { lesson: 0 }); }
  if (++run.tries >= 2) { run.live = false; return ask('박자가 고르게 들리지 않았어요', '가슴이 다 보이게 서서, 들리는 소리에 손뼉을 맞춰 주세요.', [['다시 맞추기', () => begin(SCHOOL, { sync: true }), 'main'], ['그냥 시작', () => (save.learned.body ? map() : begin(SCHOOL, { lesson: 0 }))]]); }
  say('한 번 더! 소리에 맞춰 손뼉을 쳐요'); run.offs = []; run.origin = snd.now() + 0.6; run.next = 0; run.queue = [];
}
function finish() { const b = run.battle, won = b.over === 'win'; run.live = false; if (demo) { demo = false; return title(); } snd.fx(won ? 'win' : 'lose'); view.joy = won; result({ won }); }

// ── 판 밖의 화면 ── buttons: [글자, 할 일, 모양, 작은 글자]
let armed = false, picks = [];
const go = s => { page.dataset.screen = s; page.dataset.mode = mode; cursor.hidden = true; dwell.reset(); armed = false; if (s !== 'play') { panel.scrollTop = 0; } };
function show(screen, html, buttons = []) {
  picks = buttons; go(screen); panel.innerHTML = html + (html.includes('data-row') ? '' : `<div class="row">${rowOf(buttons)}</div>`); if (html.includes('data-row')) panel.querySelector('[data-row]').innerHTML = rowOf(buttons);
  if (!camera) panel.querySelector('.pick.main:not(:disabled)')?.focus({ preventScroll: true });
}
const rowOf = list => list.map(([name, , kind = '', sub], i) => `<button type="button" class="pick ${kind}" data-pick="${i}">${name}${sub ? `<small>${sub}</small>` : ''}</button>`).join('');
const ask = (h, p, b) => show('ask', `<h2>${h}</h2><p>${p}</p>`, b);
panel.addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (b && !b.disabled) { snd.wake(); snd.fx('pick'); picks[+b.dataset.pick]?.[1](); } });

function title() {
  run = null; demo = false; view.reset(null); mode = camera ? 'body' : 'keys';
  show('title', '<h1>뚜껑 열린다!</h1><p>박자에 맞춰 몸으로 북을 치면 장독 부대가 노래하며 따라와요</p>', [
    ['몸으로 하기', () => tell(() => (camera ? map() : askCamera())), 'main', '웹캠이 필요해요'], ['손으로 하기', () => { dropCamera(); tell(() => (save.learned.keys ? map() : story())); }, '', '키보드나 화면 북'], ['이야기', () => tell(title, true)], ['시범 보기', startDemo], ['설정', () => settings(title)]]);
}
/** 인트로. 처음 한 번은 저절로, 그 뒤에는 첫 화면의 「이야기」로 본다. 끝나거나 건너뛰면 then */
let tale = null;
function tell(then, again = false) {
  if (save.learned.intro && !again) return then();
  const end = () => { if (!tale) return; tale = null; save.learned.intro = true; keep(); then(); };
  snd.wake(); tale = { from: performance.now() / 1000, cue: 0, end }; show('intro', '<p id="tale" role="status"></p>', [['건너뛰기', end]]);
}
function telling(now) {
  if (page.dataset.screen !== 'intro') { tale = null; return; }
  const t = now / 1000 - tale.from; intro.draw(view.canvas, view.c, t, calm());
  while (intro.CUES[tale.cue]?.[0] < t + 0.05) { const [at, go] = intro.CUES[tale.cue++]; if (snd.ready() && at > t - 0.3) go(snd.now() + Math.max(0, at - t)); }
  const s = intro.lineAt(t), p = $('#tale'); if (p.textContent !== s) p.textContent = s; if (t > intro.LENGTH) tale.end();
}
function startDemo() { demo = true; mode = 'keys'; begin(STAGES[0], { index: -1 }); }
const story = () => show('story', `<h2>막내의 북 네 개</h2><p>박자에 맞춰 북 네 번을 치면 장독 부대가 노래로 답하며 움직여요.</p><div class="moves">${ORDER.map(d => `<div>${move(d)}<b>${DRUMS[d].name}</b><small>${mode === 'body' ? DRUMS[d].move : DRUMS[d].key + ' 키'}</small></div>`).join('')}</div>`, [['처음 배우기', () => (mode === 'body' ? begin(SCHOOL, { sync: true }) : begin(SCHOOL, { lesson: 0 })), 'main'], ['건너뛰기', map]]);
function askCamera() {
  ask('카메라를 켤게요', '화면에서 한두 걸음 떨어져 허벅지까지 보이게 서 주세요. 양팔을 벌려도 부딪히지 않게 둘레를 비워요. 영상은 이 기기 안에서만 쓰고 저장하거나 보내지 않아요.', [['카메라 켜기', startCamera, 'main'], ['돌아가기', title]]);
}
async function startCamera() {
  ask('준비하고 있어요', '처음에는 동작 인식 파일(약 20MB)을 받느라 조금 걸려요.', [['그만두기', () => { quit = true; cam.stop(); title(); }]]); let quit = false; const cam = new Camera();
  try { await cam.start(); if (quit) return cam.stop(); camera = cam; mode = 'body'; page.dataset.mode = 'body'; cam.onlost = () => { dropCamera(); ask('카메라가 끊겼어요', '연결을 확인하고 다시 켜 주세요.', [['다시 켜기', startCamera, 'main'], ['첫 화면', title]]); }; ready(); }
  catch (e) { if (quit) return cam.stop(); if (!(e instanceof CameraError)) console.error(e); cam.stop(); ask(e.message ?? '카메라를 열지 못했어요', e.help ?? '새로 고친 뒤 다시 해 보세요.', [['다시 하기', startCamera, 'main'], ['손으로 하기', () => { mode = 'keys'; save.learned.keys ? map() : story(); }], ['첫 화면', title]]); }
}
function dropCamera() { camera?.stop(); camera = null; demo = false; lastBody = null; if (run) run.live = false; mode = 'keys'; }
const ready = () => ask('한 손을 들어 골라요', '손을 어깨 위로 들고 단추 쪽으로 옮긴 뒤 잠깐 멈추면 골라져요. 놀이 중에는 두 팔을 X로 엇갈리거나 화면 밖으로 나가면 멈춰요.', [['시작하기', () => (save.lag.body === null ? story() : map()), 'main'], ['첫 화면', title]]);

function map() {
  run = null; view.reset(null); const top = Object.keys(save.cleared).length, open = i => i <= top; const list = STAGES.map((s, i) => [`${i + 1}. ${s.name}`, () => play(i)]);
  const next = Math.min(top, STAGES.length - 1);
  show('map', `<h2>어디로 갈까요?</h2><div class="zones">${ZONES.map((z, k) => `<div class="zone" style="--z:${z.sky};--sky:url(img/${k < 3 ? 'sky' + k : 'far3'}.png);--far:url(img/far${k}.png);--pic:url(img/mid${k}.png)"><h3>${z.name}</h3>${STAGES.map((s, i) => [s, i]).filter(([s]) => s.zone === k).map(([s, i]) => `<button type="button" class="pick ${i === next ? 'main' : ''}" data-pick="${i}" ${open(i) ? '' : 'disabled'}>${s.name}<small>${open(i) ? (save.cleared[i] ? lids(save.cleared[i]) : '새 단계') : '잠김'}</small></button>`).join('')}</div>`).join('')}</div>`, list);
  const extra = [['처음 배우기', () => begin(SCHOOL, { lesson: 0 })], ...(mode === 'body' ? [['박자 맞추기', () => begin(SCHOOL, { sync: true })]] : []), ['설정', () => settings(map)], ['첫 화면', title]], row = panel.querySelector('.row'); picks = [...list, ...extra]; row.innerHTML = extra.map(([n], i) => `<button type="button" class="pick" data-pick="${list.length + i}">${n}</button>`).join('');
}
const play = (i, easy = 1) => begin(STAGES[i], { index: i, easy });
function result({ won, school }) {
  if (school) { run.live = false; view.joy = true; return ask('구호를 다 배웠어요!', '이제 장독 부대를 이끌고 씨간장을 찾으러 가요.', [['첫 단계로', () => play(0), 'main'], ['지도 보기', map]]); }
  const { battle: b, index: i } = run, m = b.medals();
  if (!won) return show('result', '<h2>김이 빠졌어요</h2><p>센 공격이 보이면 방어(쿵 쿵 삐 삐)를 해 보세요. 다시 하면 공격이 조금 약해져요.</p>', [['다시 하기', () => play(i, Math.max(0.55, run.easy * 0.8)), 'main'], ['지도 보기', map]]);
  const first = !(i in save.cleared), last = i === STAGES.length - 1; const done = () => { save.cleared[i] = Math.max(save.cleared[i] ?? 0, m); keep(); }; if (!first) done();      // 처음 깬 단계는 양념을 고른 뒤에 적는다
  const html = `<h2>${last ? '씨간장을 되찾았어요!' : '이겼어요!'}</h2>${lids(m, 'big')}<div class="stats"><div><b>${Math.round(b.hits / b.turns * 100)}%</b>구호 성공</div><div><b>${b.perfects}</b>딱 맞은 구호</div><div><b>${b.best}</b>가장 길게 이어 간 수</div><div><b>${b.caught}</b>받은 보따리</div></div>`;
  const on = () => (last ? show('result', '<h2>장독대에 다시 김이 올라요</h2><p>“나는 맛이 변할까 봐 무서웠어.” 꽁꽁왕이 문을 열었어요. 할머니가 웃었죠. “변하면서 깊어지는 거란다.” 꽁꽁왕은 옥상에서 김치를 지키는 냉장고가 되었고, 막내의 북소리에 온 장독대가 다시 노래해요.</p><p>장이 익을 때 미생물이 이산화탄소를 만들어 뚜껑을 밀어 올리고, 추우면 느려져요.</p>', [['지도 보기', map, 'main'], ['첫 화면', title]]) : null);
  const more = () => (last ? on() : play(i + 1));
  if (first) return show('result', html + '<p>양념을 하나 골라요. 다음 단계부터 힘이 돼요.</p>', Object.entries(SPICES).map(([k, s]) => [s.name, () => { save.spices[k]++; done(); more(); }, '', s.text]));
  show('result', html, [[last ? '마무리 보기' : '다음 단계', more, 'main'], ['다시 하기', () => play(i)], ['지도 보기', map]]);
}
function pause() {
  if (!run?.live) return; if (demo) { demo = false; run.live = false; return title(); } run.live = false; const r = run; snd.fx('pick');
  ask('잠깐 멈췄어요', '물도 한 모금 마셔요.', [['이어 하기', () => resume(r), 'main'], ...(r.index >= 0 ? [['처음부터', () => play(r.index, r.easy)]] : []), ['지도 보기', map]]);
}
/** 새 바퀴부터 이어 간다. 한 바퀴는 듣기만 한다 */
function resume(r) {
  run = r; const was = panel.innerHTML, left = r.queue.sort((a, b) => a.t - b.t); r.queue = []; for (const e of left) { e.go?.(); if (run !== r || panel.innerHTML !== was) return; }      // 남은 일을 마저 하다 다른 화면으로 넘어가면 거기서 그친다
  if (run.battle.over) { return finish(); }
  Object.assign(run, { origin: snd.now() + 0.5, next: 0, queue: [], hits: [], cycle: 0, call: null, done: null, live: true }); view.sing = null; view.path = null; view.x = run.battle.x; reader.reset(); go('play'); drawBoard(); drawCalls(); hud(); say(run.sync ? '들리는 박자에 맞춰 손뼉을 계속 쳐요' : '박자를 듣고 다시 시작해요');
}
function settings(back) {
  const s = save.set, sw = (k, list) => `<span class="row">${list.map(([v, n]) => `<button type="button" class="pick" data-set="${k}" data-v='${JSON.stringify(v)}' aria-pressed="${(k === 'calm' ? calm() : s[k]) === v}">${n}</button>`).join('')}</span>`;
  show('settings', `<h2>설정</h2><div class="set"><div><label for="vol">소리 크기</label><input id="vol" type="range" min="0" max="1" step="0.05" value="${s.volume}"></div><div>박자 ${sw('slow', [[false, '보통'], [true, '느리게']])}</div><div>추천 구호 보여 주기 ${sw('help', [[true, '켜기'], [false, '끄기']])}</div><div>몸으로 할 때 쓰는 팔 ${sw('arm', [['both', '두 팔'], ['left', '왼팔만'], ['right', '오른팔만']])}</div><div>화면 흔들림 줄이기 ${sw('calm', [[true, '켜기'], [false, '끄기']])}</div></div>`, [['다 됐어요', back, 'main'], ['기록 지우기', () => ask('기록을 지울까요?', '깬 단계와 양념이 모두 사라져요.', [['그대로 두기', () => settings(back), 'main'], ['지우기', () => { save.cleared = {}; save.spices = { pepper: 0, salt: 0, rice: 0 }; save.learned = {}; save.lag = { body: null, keys: 0 }; keep(); settings(back); }]])]]);
  $('#vol').oninput = e => { s.volume = +e.target.value; snd.setVolume(s.volume); keep(); }; $('#vol').onchange = () => { snd.wake(); snd.drum('kung'); };
  panel.querySelectorAll('[data-set]').forEach(b => { b.onclick = () => { s[b.dataset.set] = JSON.parse(b.dataset.v); keep(); reader = new MoveReader(s.arm); view.calm = calm(); settings(back); if (!camera) panel.querySelector(`[data-set='${b.dataset.set}'][data-v='${b.dataset.v}']`)?.focus(); }; });
}

// ── 입력 ──
$('#drums').innerHTML = ORDER.map(d => `<button type="button" class="drum" data-id="${d}" aria-label="${DRUMS[d].name}">${pad(d)}<kbd>${DRUMS[d].key}</kbd></button>`).join('');
$('#drums').addEventListener('pointerdown', e => { const b = e.target.closest('.drum'); if (b) { e.preventDefault(); snd.wake(); if (!demo) strike(b.dataset.id); } });
$('#pause').onclick = pause;
const KEYS = { KeyD: 'kung', KeyF: 'ttak', KeyJ: 'chaeng', KeyK: 'ppi', ArrowLeft: 'kung', ArrowDown: 'ttak', ArrowUp: 'chaeng', ArrowRight: 'ppi' };
addEventListener('keydown', e => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (page.dataset.screen === 'play') { if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); return pause(); } const d = KEYS[e.code]; if (d && mode === 'keys' && !demo) { e.preventDefault(); strike(d); } else if (e.target.classList?.contains('drum') && ['Enter', 'Space'].includes(e.code)) { e.preventDefault(); if (!demo) strike(e.target.dataset.id); } return; }
  const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.code]; if (!step || e.target.type === 'range') return;
  const all = [...panel.querySelectorAll('.pick:not(:disabled)')], i = all.indexOf(document.activeElement); e.preventDefault(); all[(i + step + all.length) % all.length]?.focus();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (tale?.hid) { tale.from += (performance.now() - tale.hid) / 1000; tale.hid = 0; } return; } if (tale) tale.hid = performance.now(); pause(); });

// ── 카메라: 거울, 몸동작, 손 커서 ──
let zone = { id: null, t: 0 }; const pointer = new Pointer(), dwell = new Hold(1.2), stop = new Hold(0.9, 0.2); let on = null, rung = 0;
function look(dt) {
  if (!camera) return; const f = camera.read(); if (f) { lastBody = body.read(f.lm, camera.aspect); if (page.dataset.screen === 'play' && run?.live && mode === 'body') { const hit = reader.read(lastBody, f.t); if (hit) strike(hit.drum, lag(), snd.heard() - (performance.now() / 1000 - hit.t)); } }
  mirror(f); missing = lastBody ? 0 : missing + dt;
  $('#seen').textContent = missing > 0.6 ? '몸이 보이게 서 주세요' : lastBody?.unit > 0.42 ? '조금 뒤로 가 주세요' : lastBody && lastBody.unit < 0.07 ? '조금 앞으로 와 주세요' : '';
  if (page.dataset.screen === 'play') { if (run?.live && mode === 'body' && (stop.update(crossed(lastBody), dt) >= 1 || missing > 4)) { stop.reset(); missing = 0; pause(); } return; }
  point(pointer.read(lastBody), dt);
}
function point(p, dt) {
  const all = [...panel.querySelectorAll('.pick:not(:disabled)')]; if (!p) { armed = true; cursor.hidden = true; on?.removeAttribute('data-on'); on = null; dwell.reset(); return; } if (!armed || !all.length) return;
  const rects = all.map(b => b.getBoundingClientRect()), l = Math.min(...rects.map(r => r.left)), r = Math.max(...rects.map(r => r.right)), t = Math.min(...rects.map(r => r.top)), b = Math.max(...rects.map(r => r.bottom)), x = l + p.x * (r - l); let y = t + p.y * (b - t);
  const edge = panel.getBoundingClientRect(); y = Math.min(edge.bottom - 44, Math.max(edge.top + 44, y));
  const far = q => Math.hypot(Math.max(q.left - x, 0, x - q.right), Math.max(q.top - y, 0, y - q.bottom)), d = rects.map(far), best = d.indexOf(Math.min(...d)), cur = all.indexOf(on), next = cur >= 0 && d[cur] < d[best] + 14 ? cur : best;
  if (all[next] !== on) { on?.removeAttribute('data-on'); on = all[next]; on.dataset.on = ''; dwell.reset(); rung = 0; snd.fx('tick'); on.scrollIntoView({ block: 'nearest' }); }
  const v = dwell.update(true, dt); cursor.hidden = false; cursor.style.transform = `translate(${x}px, ${y}px)`; cursor.style.setProperty('--v', v); if (Math.floor(v * 4) > rung && v < 1) { rung = Math.floor(v * 4); snd.fx('tick'); } if (v >= 1) { const b = on; on = null; dwell.reset(); armed = false; cursor.hidden = true; b.click(); }
}
function mirror(f) {
  const cv = $('#cam'), r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), w = Math.round(r.width * d), h = Math.round(r.height * d); if (!w) return; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } else if (!f && performance.now() - zone.t > 260) return;
  const c = cv.getContext('2d'), v = camera.video, A = camera.aspect, k = Math.max(w / A, h), vw = k * A, x0 = (w - vw) / 2, y0 = (h - k) / 2; c.save(); c.translate(w, 0); c.scale(-1, 1); c.drawImage(v, x0, y0, vw, k); c.restore(); c.fillStyle = 'rgba(36,16,28,.3)'; c.fillRect(0, 0, w, h);
  const b = lastBody; if (!b) return; const u = b.unit * k, ox = x0 + vw - b.cx * vw, oy = y0 + b.cy * k, P = q => [ox + q.x * u, oy - q.y * u], lit = performance.now() - zone.t < 220 ? zone.id : null;
  const spots = { chaeng: [[-0.55, 1.35], [0.55, 1.35]], ppi: [[-1.75, 0], [1.75, 0]], ttak: [[0, -0.5]], kung: [[-0.42, -1.5], [0.42, -1.5]] };
  if (page.dataset.screen === 'play') for (const id of ORDER) for (const [x, y] of spots[id]) { const [px, py] = P({ x, y }); c.beginPath(); c.arc(px, py, u * (lit === id ? 0.42 : 0.26), 0, 7); c.globalAlpha = lit === id ? 0.95 : 0.4; c.fillStyle = DRUMS[id].color; c.fill(); c.globalAlpha = 1; c.lineWidth = 2 * d; c.strokeStyle = '#24101c'; c.stroke(); }
  c.lineCap = c.lineJoin = 'round'; for (const [col, t] of [['#24101c', 11], ['#fffaea', 6]]) { c.strokeStyle = col; c.lineWidth = t * d * 0.8; c.beginPath(); c.moveTo(...P(b.left)); c.lineTo(...P(b.elbowL)); c.lineTo(...P({ x: -0.5, y: 0 })); c.lineTo(...P({ x: 0.5, y: 0 })); c.lineTo(...P(b.elbowR)); c.lineTo(...P(b.right)); c.stroke(); }
}

// ── 돌리기 ──
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(0.1, (now - last) / 1000); last = now; look(dt); tick(); if (tale) { telling(now); return; }
  const t = run ? snd.heard() : now / 1000, beat = run?.beat ?? 0.56, pos = run ? (t - run.origin) / beat : t / beat;
  if (run?.live) { const p = ((pos % 1) + 1) % 1; $('#field').style.setProperty('--beat', run.pulse && !calm() ? Math.max(0, 1 - p * 3).toFixed(2) : 0); }
  if (run) view.top = $('#score').getBoundingClientRect().bottom; view.zoom = page.dataset.screen === 'title' ? 430 : null; view.calm = calm(); view.draw(t, Math.max(0, pos), run?.stage.zone ?? 0, beat);
}
setInterval(tick, 40);                                // 화면이 느려도 소리는 제때 예약한다
title(); requestAnimationFrame(frame);
if (location.hash === '#test') window.__lid = { tellAt: s => { tale.from = performance.now() / 1000 - s; tale.cue = 1e3; }, get run() { return run; }, view, save, strike, snd, begin, play, map, result, finish, COMMANDS, hint: () => expected(), setMode: m => { mode = m; page.dataset.mode = m; } };
