// 화면 전환과 각 메뉴: 오늘 · 운동 · 기록 · 측정 · 설정
import { EXERCISES, byId, CATS, ROUTINES, TESTS, FAULTS, ADVICE, estimate } from './exercises.js';
import { solve, poseAt, drawFigure } from './figure.js';
import { store, today, weekly, daysAgo } from './store.js';
import { lineChart, weekBars } from './charts.js';
import { say, hush } from './voice.js';
import { unlockAudio, play, quietNow, running } from './sound.js';
import { listCameras } from './camera.js';
import { Workout } from './workout.js';
import { gameView, stageOf, settle, defenseResult, endingView, habitCard, habitTable, codeFor, useCode, paintGame } from './game/view.js';
import { Defense } from './game/defense.js';
import { Intro } from './game/intro.js';
import { fitAmount, levelOf } from './game/rules.js';
import { GEAR } from './game/data.js';
import { openLink, linked } from './linkbox.js';
import { remote } from './camera.js';
import { TRACKS, loadSong, songName, startMusic, stopMusic, sync } from './music.js';
import { esc, icon, dateText, minutesText, fmt, signed, soundButton, josa } from './ui.js';

const main = document.getElementById('main'), stage = document.getElementById('stage'), nav = document.getElementById('nav'), who = document.getElementById('who');
const TABS = { game: '모험', today: '오늘', workout: '운동', body: '기록', test: '측정', settings: '설정' };
const LIGHT = { near: '#15272F', far: '#7B9099', work: '#17597D', floor: '#C5D1D6', halo: '#FFFFFF' };
const catOf = id => byId[id]?.cat;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let tab = 'game', view = {}, result = null, busy = false, intro = null, shut = 0;      // shut: 이 시각까지 메뉴를 누를 수 없다

// ── 인형 그림: data-fig="동작"이면 정지 자세, data-live면 움직임 ──
const exOf = id => byId[id] ?? TESTS.find(t => t.ex.id === id)?.ex;
function paint(cv, t) {
  const ex = exOf(cv.dataset.fig), r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
  if (!ex || !r.width) return;
  const w = Math.round(r.width * d), h = Math.round(r.height * d);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const c = cv.getContext('2d'); c.clearRect(0, 0, w, h);
  const demo = cv.dataset.bad !== undefined && ex.demo.bad ? ex.demo.bad : ex.demo;
  const pose = t === null ? demo.frames[Math.min(1, demo.frames.length - 1)][2] : poseAt(demo, t, ex.view);
  drawFigure(c, solve(pose, ex.view), { x: 2, y: 2, w: w - 4, h: h - 4 }, LIGHT, { work: ex.work, bounds: ex.demo.bounds, prop: { wall: ex.demo.wall, chair: ex.demo.chair, bottle: ex.bottle } });
}
let live = 0;
function figures() {
  cancelAnimationFrame(live);
  const all = [...document.querySelectorAll('canvas[data-fig]')], moving = all.filter(c => c.dataset.live !== undefined && !calm.matches);
  all.filter(c => !moving.includes(c)).forEach(c => paint(c, null));
  const loop = now => { if (busy) return; moving.forEach(c => paint(c, now / 1000)); const n = paintGame(main, now); live = (moving.length || (n && !calm.matches)) && !document.hidden ? requestAnimationFrame(loop) : 0; };
  live = requestAnimationFrame(loop);
}
addEventListener('resize', () => figures());
document.addEventListener('visibilitychange', () => { if (!document.hidden && !busy) figures(); });
const fig = (id, cls = '', live = false, alt = '') => `<canvas class="fig ${cls}" data-fig="${id}" ${live ? 'data-live' : ''} role="img" aria-label="${esc(alt || exOf(id).name + ' 자세 그림')}"></canvas>`;

const amountText = (ex, n) => `${n}${ex.unit === 'reps' ? '회' : ex.sides === 'each' ? '초씩 좌우' : '초'}`;
const planOf = id => ROUTINES.find(r => r.id === id) ?? store.routines.find(r => r.id === id);
/** 지난 기록에 맞춘 루틴: 항목이 [동작, 맞춘 양, 세트, 원래 양]이 된다 */
const fitPlan = p => (store.settings.auto && !p.single ? { ...p, items: p.items.filter(i => byId[i[0]]).map(([id, n, s = 1]) => [id, fitAmount(id, store.sessions, n).amount, s, n]) } : p);
const planTime = p => minutesText(estimate(p.items.filter(i => byId[i[0]]), p.rest));

// ── 뼈대 ──
function render() {
  who.innerHTML = `<label class="sr" for="whoSel">사용할 사람</label><select id="whoSel">${store.profiles.map(p => `<option value="${esc(p.id)}" ${p.id === store.profile.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}<option value="+">+ 사람 추가</option></select>`;
  nav.innerHTML = Object.entries(TABS).map(([k, n]) => `<a href="#${k}" ${k === tab ? 'aria-current="page"' : ''}>${icon(k === 'settings' ? 'gear' : k)}<span>${n}</span></a>`).join('');
  main.innerHTML = (store.saveFailed ? '<p class="alert">이 브라우저에 기록을 저장하지 못했어요. 시크릿 창이거나 저장 공간이 꽉 찼을 수 있어요.</p>' : '') + (view.ending ? endingView() : result ? (result.stage ? defenseResult(result) : resultView()) : { game: () => gameView(view), today: todayView, workout: workoutView, body: bodyView, test: testView, settings: settingsView }[tab]());
  main.querySelectorAll('[data-chart]').forEach(drawChart);
  intro?.stop(); intro = main.querySelector('.intro') ? new Intro(main, { atEnd: view.intro === 'end' }) : null; for (const el of document.querySelectorAll('.top, .skip')) el.inert = !!intro || Date.now() < shut;      // 이야기는 화면을 꽉 채운다
  figures(); music();
}
// ── 소리 ──
let awake = false;                                   // 브라우저는 화면을 한 번 누르기 전에는 소리를 막는다
/** 지금 화면에 맞는 배경음악: 모험 화면은 지도 음악, 설정에서는 들어 보기, 나머지는 조용히. 운동·이야기 화면은 스스로 튼다 */
function music() { if (!awake || perform.now || intro) return; if (tab === 'game') startMusic('map'); else if (tab === 'settings' && view.trial) startMusic(view.trial); else stopMusic(); }
for (const type of ['pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(type, () => {
  if ((awake && running()) || navigator.userActivation?.isActive === false) return;      // 손가락은 뗄 때부터 누른 것으로 친다. 풀릴 때까지 누를 때마다 다시 해 본다
  unlockAudio(); if (!awake) { awake = true; music(); }
}, { capture: true });
function toggleSound() {
  const on = quietNow(), s = store.settings; store.set('muted', !on); if (!on) hush();
  if (on && !s.voice && !s.effects && !s.volume) for (const [k, v] of [['voice', true], ['effects', 2], ['volume', 1]]) store.set(k, v);      // 모두 꺼 둔 채로 켜기를 누르면 처음 크기로
  if (!on) view.trial = null; unlockAudio(); sync(); if (on) play('done');
  if (tab === 'settings' && !perform.now) { const y = scrollY; render(); scrollTo(0, y); fillCameras(); }
  soundButtons();
}
/** 화면에 있는 소리 단추를 지금 상태에 맞게 바꾼다 */
function soundButtons() {
  for (const b of document.querySelectorAll('.sound[data-sound]')) { const focus = b === document.activeElement, box = document.createElement('div'); box.innerHTML = soundButton(quietNow(), b.className.replace(' sound', '')); const next = box.firstChild; b.replaceWith(next); if (focus) next.focus(); }
}
addEventListener('click', e => { if (e.target.closest?.('[data-sound]')) toggleSound(); });
addEventListener('keydown', e => { if (e.code === 'KeyM' && !e.repeat && !intro && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest?.('input:not([type=checkbox]), select, textarea, dialog')) toggleSound(); });
const TRIALS = { blanket: '이불 들판', forest: '구부정 숲', cave: '삐걱 동굴', desert: '소파 사막', peak: '번개 봉우리' };
/** 들어 보기. '지역마다 다르게'는 누를 때마다 다음 지역의 곡 */
function tryMusic(next) {
  const names = Object.keys(TRIALS); view.trial = names[next ? (names.indexOf(view.trial) + 1) % names.length : Math.max(0, names.indexOf(view.trial))];
}
const SILENT = '소리가 꺼져 있어요. 위에서 소리를 먼저 켜 주세요.';
/** 단추 아래에 까닭을 알려 준다. name: 'say' | 'song' */
function warn(name, text) { const el = main.querySelector(`[data-${name}note]`); el.textContent = text; el.classList.add('warned'); el.scrollIntoView({ block: 'nearest' }); }
const redraw = () => { const y = scrollY; render(); scrollTo(0, y); fillCameras(); };
/** 메뉴는 아니지만 주소가 있는 화면. 뒤로 가기로 지도에 돌아올 수 있다 */
const INTROS = { '#story': 'story', '#tutorial': 'end' }, startView = () => (INTROS[location.hash] ? { intro: INTROS[location.hash] } : {});
const go = t => { if (location.hash === '#' + t) { tab = t; render(); } else location.hash = t; };
addEventListener('hashchange', () => { if (busy) return; const t = location.hash.slice(1); tab = t in TABS ? t : 'game'; result = null; view = startView(); render(); scrollTo(0, 0); main.focus({ preventScroll: true }); });

// ── 오늘 ──
function suggest() {
  const recent = store.sessions.filter(s => s.ts > daysAgo(3)), did = c => recent.some(s => s.items.some(i => catOf(i.ex) === c));
  const many = store.sessions.filter(s => s.items.some(i => catOf(i.ex) === 'strength')).length;
  if (!store.sessions.length) return ['morning', '처음이라면 가벼운 스트레칭으로 화면과 친해져 보세요.'];
  if (!did('strength')) return [many >= 6 ? 'full' : 'first', '최근 3일 동안 근력 운동이 없었어요.'];
  if (!did('cardio')) return ['quiet', '최근 3일 동안 유산소 운동이 없었어요.'];
  return ['morning', '근력과 유산소를 고르게 했어요. 오늘은 풀어 주는 날로 해도 좋아요.'];
}
function todayView() {
  const [auto, why] = suggest(), id = view.plan ?? auto, p = fitPlan(planOf(id)), fitted = p.items.some(i => i[3] && i[3] !== i[1]), week = weekly(store.sessions, catOf, 1)[0], goal = store.settings.goalMin;
  const need = !store.profile.birthYear || store.latest('weight') === null;
  return `<div class="two">
    <section class="sheet lead-sheet">
      <p class="over">오늘의 루틴</p><h1>${esc(p.name)}</h1>
      <p class="muted">${view.plan ? esc(p.note ?? '내가 만든 루틴이에요.') : esc(why)} 약 ${planTime(p)} 걸려요.${fitted ? ' 횟수는 지난 기록에 맞춰 바꿨어요.' : ''}</p>
      ${routineSteps(p)}
      <div class="row start-row"><button class="big" data-start="${p.id}">${icon('camera')}카메라로 시작</button><button class="big ghost" data-try="${p.id}">카메라 없이 체험</button></div>
      <label class="field inline">다른 루틴 <select data-plan>${[...ROUTINES, ...store.routines].map(r => `<option value="${r.id}" ${r.id === id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>
    </section>
    <div class="stack">
      ${habitCard()}<section class="sheet"><h2>이번 주</h2>
        <p class="stat"><b>${week.minutes}</b>분 <span>/ 목표 ${goal}분</span></p>
        <div class="meter" role="img" aria-label="목표의 ${Math.min(100, Math.round(week.minutes / goal * 100))}%"><i style="width:${Math.min(100, week.minutes / goal * 100)}%"></i></div>
        <p class="muted">운동 ${week.times}번, 근력 운동을 한 날 ${week.strengthDays}일</p></section>
      <section class="sheet">${calendar()}</section>
      ${need ? `<section class="sheet hint"><h2>몸 기록을 시작해요</h2><p>태어난 해, 키, 몸무게를 적어 두면 변화를 볼 수 있어요.</p><a class="btn" href="#body">기록하러 가기</a></section>` : ''}
    </div></div>`;
}
function routineSteps(p) {
  return `<ol class="steps">${p.items.filter(i => byId[i[0]]).map(([id, n, s = 1, base = n]) => `<li>${fig(id)}<span><b>${byId[id].name}</b><small>${amountText(byId[id], n)}${n !== base ? ` (${n > base ? '+' : '−'}${Math.abs(n - base)})` : ''}${s > 1 ? ` × ${s}세트` : ''}</small></span></li>`).join('')}</ol>`;
}
function calendar() {
  const now = new Date(), y = now.getFullYear(), mo = now.getMonth() + (view.month ?? 0), first = new Date(y, mo, 1), days = new Date(y, mo + 1, 0).getDate();
  const did = new Map(); for (const s of store.sessions) { const k = today(new Date(s.ts)); did.set(k, (did.get(k) ?? 0) + s.total); }
  const cells = Array.from({ length: (first.getDay() + 6) % 7 }, () => '<td></td>');
  for (let d = 1; d <= days; d++) {
    const k = today(new Date(y, mo, d)), t = did.get(k);
    cells.push(`<td class="${t ? 'did' : ''} ${k === today() ? 'now' : ''}" ${t ? `title="${minutesText(t)} 운동"` : ''}><span>${d}</span>${t ? icon('check') + '<span class="sr">운동함</span>' : ''}</td>`);
  }
  while (cells.length % 7) cells.push('<td></td>');
  const rows = []; for (let i = 0; i < cells.length; i += 7) rows.push(`<tr>${cells.slice(i, i + 7).join('')}</tr>`);
  return `<div class="calhead"><h2>${first.getFullYear()}년 ${first.getMonth() + 1}월</h2><button class="small" data-month="-1" aria-label="지난달">‹</button><button class="small" data-month="1" aria-label="다음 달" ${(view.month ?? 0) >= 0 ? 'disabled' : ''}>›</button></div>
    <table class="cal"><thead><tr>${[...'월화수목금토일'].map(d => `<th scope="col">${d}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

// ── 운동 ──
function workoutView() {
  if (view.edit) return editorView();
  const cat = view.cat ?? 'stretch', quiet = store.settings.quietOnly, list = EXERCISES.filter(e => e.cat === cat && (!quiet || e.quiet));
  const sel = byId[view.ex] && list.includes(byId[view.ex]) ? byId[view.ex] : list[0];
  const plans = ROUTINES.filter(r => r.cat === cat && (!quiet || r.items.every(i => byId[i[0]].quiet)));
  return `<h1>운동 고르기</h1>
    <div class="row bar"><div class="tabs" role="group" aria-label="운동 종류">${Object.entries(CATS).map(([k, c]) => `<button data-cat="${k}" aria-pressed="${k === cat}">${c.name}</button>`).join('')}</div>
    <label class="switch"><input type="checkbox" data-quiet ${quiet ? 'checked' : ''}><span>뛰지 않는 동작만</span></label></div>
    <p class="muted">${CATS[cat].note}</p>
    <div class="two wide-left">
      <div class="stack">
      <section class="sheet"><h2>동작</h2><ul class="rows">${list.map(e => `<li><button data-ex="${e.id}" aria-pressed="${e === sel}">${fig(e.id)}<span class="grow"><b>${e.name}</b><small>${e.part} · ${amountText(e, e.amount)}</small></span><small class="tag">${e.quiet ? '뛰지 않음' : '뛰는 동작'}</small></button></li>`).join('')}</ul></section>
      <section class="sheet"><h2>루틴</h2>${plans.map(planRow).join('') || '<p class="muted">조건에 맞는 루틴이 없어요.</p>'}
        <h3>내 루틴</h3>${store.routines.map(r => planRow(r, true)).join('') || '<p class="muted">동작과 횟수를 골라 나만의 순서를 만들 수 있어요.</p>'}
        <button class="btn ghost" data-new>${icon('plus')}루틴 만들기</button></section></div>
      <section class="sheet detail" id="detail">${detail(sel)}</section>
    </div>`;
}
const planRow = (r, mine) => `<div class="plan"><div class="grow"><b>${esc(r.name)}</b><small>${esc(r.note ?? r.items.map(i => byId[i[0]]?.name).filter(Boolean).slice(0, 3).join(', '))} · 약 ${planTime(r)}</small></div>${mine === true ? `<button class="small" data-editplan="${r.id}">고치기</button>` : ''}<button class="small" data-open="${r.id}">열기</button></div>`;
function detail(e) {
  const n = view.amount ?? (store.settings.auto ? fitAmount(e.id, store.sessions).amount : e.amount);
  return `${fig(e.id, 'large', true, e.name + ' 시범')}<h2>${e.name}</h2><p class="muted">${e.part}${e.prop ? ` · 준비물 ${e.prop}` : ''} · ${e.view === 'side' ? '옆모습이 보이게' : '카메라를 보고'}${e.frame === 'upper' ? ' · 상체만 보여도 돼요' : ''}</p>
    <ol class="how">${e.how.map(t => `<li>${t}</li>`).join('')}</ol><p class="care">${e.care}</p>
    <div class="row"><label class="field inline">${e.unit === 'reps' ? '횟수' : '시간(초)'} <input type="number" data-amount min="${e.unit === 'reps' ? 1 : 5}" max="${e.unit === 'reps' ? 200 : 300}" value="${n}" inputmode="numeric"></label></div>
    <div class="row"><button class="big" data-one="${e.id}">${icon('camera')}카메라로 시작</button><button class="big ghost" data-onetry="${e.id}">카메라 없이 체험</button></div>`;
}
function editorView() {
  const r = view.edit;
  return `<h1>${view.isNew ? '루틴 만들기' : '루틴 고치기'}</h1><section class="sheet narrow">
    <label class="field">이름 <input type="text" data-r="name" maxlength="20" value="${esc(r.name)}"></label>
    <label class="field">동작 사이 쉬는 시간(초) <input type="number" data-r="rest" min="0" max="300" value="${r.rest}"></label>
    <h2>동작 순서</h2><ul class="edit">${r.items.map(([id, n, s], i) => `<li>${fig(id)}<b class="grow">${byId[id].name}</b><label>${byId[id].unit === 'reps' ? '회' : '초'} <input type="number" data-i="${i}" data-f="1" min="1" max="600" value="${n}"></label><label>세트 <input type="number" data-i="${i}" data-f="2" min="1" max="10" value="${s ?? 1}"></label><button class="small" data-moveup="${i}" aria-label="위로" ${i ? '' : 'disabled'}>${icon('up')}</button><button class="small" data-del="${i}" aria-label="${byId[id].name} 빼기">${icon('trash')}</button></li>`).join('') || '<li class="muted">아래에서 동작을 골라 넣어요.</li>'}</ul>
    <label class="field">동작 넣기 <select data-add><option value="">고르기</option>${Object.entries(CATS).map(([k, c]) => `<optgroup label="${c.name}">${EXERCISES.filter(e => e.cat === k).map(e => `<option value="${e.id}">${e.name}</option>`).join('')}</optgroup>`).join('')}</select></label>
    <p class="muted">약 ${planTime(r)} 걸려요.</p>
    <div class="row"><button class="big" data-saveplan ${r.items.length ? '' : 'disabled'}>저장</button><button class="big ghost" data-cancel>취소</button>${view.isNew ? '' : '<button class="btn danger" data-removeplan>루틴 지우기</button>'}</div></section>`;
}

// ── 결과 ──
function resultView() {
  const { res, plan } = result, first = res.results[0], ex0 = byId[first?.ex];
  if (!first) return `<section class="sheet narrow"><h1>오늘은 여기까지</h1><p>기록할 동작이 없었어요. 언제든 다시 시작해요.</p><div class="row"><button class="big" data-close>처음으로</button></div></section>`;
  const sum = new Map(), faults = {};
  for (const r of res.results) {
    const s = sum.get(r.ex) ?? { reps: 0, secs: 0, acc: [], sets: 0 }; s.reps += r.reps ?? 0; s.secs += r.secs ?? 0; if (r.acc !== null) s.acc.push(r.acc); s.sets++; sum.set(r.ex, s);
    for (const [k, n] of Object.entries(r.faults)) { const key = r.ex + ':' + k; faults[key] = (faults[key] ?? 0) + n; }
  }
  const top = Object.entries(faults).sort((a, b) => b[1] - a[1]).slice(0, 2);
  const s0 = sum.get(first.ex), kcal = store.grownUp && !store.settings.hideWeight ? res.kcal : null;
  const head = sum.size === 1 ? `${ex0.name} ${ex0.unit === 'reps' ? s0.reps + '회' : s0.secs + '초'}를 했어요` : `${sum.size}가지 동작을 했어요`;
  return `<section class="sheet"><p class="over">${esc(plan.name)}${res.virtual ? ' · 체험(기록하지 않음)' : ''}</p><h1>${head}</h1>
    <p class="muted">모두 ${minutesText(res.total)}, 그중 움직인 시간 ${minutesText(res.active)}${kcal ? `. 쓴 열량은 어림잡아 ${kcal}kcal예요` : ''}</p>
    <div class="tbl"><table><thead><tr><th scope="col">동작</th><th scope="col">한 만큼</th><th scope="col">정확도</th></tr></thead><tbody>${[...sum].map(([id, s]) => `<tr><th scope="row">${byId[id].name}</th><td>${byId[id].unit === 'reps' ? s.reps + '회' : s.secs + '초'}${s.sets > 1 ? ` (${s.sets}세트)` : ''}</td><td>${s.acc.length ? Math.round(s.acc.reduce((a, b) => a + b, 0) / s.acc.length) + '%' : '—'}</td></tr>`).join('')}</tbody></table></div>
    <p class="muted small-text">정확도는 카메라로 잰 각도와 속도로 계산한 참고값이에요.</p></section>
    ${top.length ? `<section class="sheet"><h2>다음엔 이렇게</h2><div class="tips">${top.map(([key, n]) => { const [id, k] = key.split(':'); return `<div>${fig(id, 'mid', true)}<div><b>${byId[id].name}: ${FAULTS[k] ?? k} ${byId[id].unit === 'reps' ? n + '번' : ''}</b><p>${ADVICE[k] ?? ''}</p></div></div>`; }).join('')}</div></section>` : `<section class="sheet"><h2>자세가 안정적이었어요</h2><p>다음에는 횟수를 조금 늘리거나 설정에서 어려움 단계를 골라 보세요.</p></section>`}
    <div class="row"><button class="big" data-close>처음으로</button><button class="big ghost" data-again>한 번 더</button></div>`;
}

// ── 기록 ──
const RANGES = [[30, '1개월'], [90, '3개월'], [365, '1년'], [0, '전체']];
function series(key) {
  const from = view.range ? today(new Date(daysAgo(view.range))) : '';
  return store.body.filter(b => b[key] !== null && b.date >= from).map(b => ({ date: b.date, value: b[key] }));
}
function bmiAt(b) { const h = b.height ?? [...store.body].reverse().find(x => x.height !== null && x.date <= b.date)?.height ?? store.body.find(x => x.height !== null)?.height; return h && b.weight ? b.weight / (h / 100) ** 2 : null; }
const bmiName = v => ((v = Math.round(v * 10) / 10) < 18.5 ? '저체중' : v < 23 ? '정상' : v < 25 ? '비만 전 단계' : v < 30 ? '1단계 비만' : v < 35 ? '2단계 비만' : '3단계 비만');
function bodyView() {
  view.range ??= 90;
  const p = store.profile, adult = store.grownUp, hide = store.settings.hideWeight, first = k => store.body.find(b => b[k] !== null), last = k => store.latest(k);
  const w = last('weight'), h = last('height'), lastW = [...store.body].reverse().find(b => b.weight !== null), bmi = lastW ? bmiAt(lastW) : null;
  const stat = (name, k, unit) => { const v = last(k), f = first(k); return v === null ? '' : `<div class="fact"><span>${name}</span><b>${fmt(v)}<small>${unit}</small></b><em>${f && f[k] !== v ? `처음보다 ${signed(v - f[k])}${unit}` : '첫 기록'}</em></div>`; };
  const facts = (hide ? '' : stat('몸무게', 'weight', 'kg')) + stat('허리둘레', 'waist', 'cm') + stat('쉴 때 심박수', 'pulse', '회/분') + (adult ? '' : stat('키', 'height', 'cm'));
  return `<h1>몸 기록</h1><div class="two narrow-left">
    <div class="stack"><section class="sheet"><h2>${esc(p.name)}</h2>
      <form data-form="profile" class="form"><label class="field">이름(별명) <input name="name" maxlength="20" value="${esc(p.name)}" required></label>
      <label class="field">태어난 해 <input name="birthYear" type="number" min="1900" max="${new Date().getFullYear()}" value="${p.birthYear ?? ''}" placeholder="예: 1985"></label>
      <label class="field">성별(선택) <select name="sex"><option value="">고르지 않음</option><option value="f" ${p.sex === 'f' ? 'selected' : ''}>여자</option><option value="m" ${p.sex === 'm' ? 'selected' : ''}>남자</option></select></label>
      <button class="btn">저장</button></form></section>
    <section class="sheet"><h2>오늘의 몸</h2><form data-form="body" class="form">
      <label class="field">날짜 <input name="date" type="date" max="${today()}" value="${today()}" required></label>
      <label class="field">몸무게(kg) <input name="weight" type="number" step="0.1" min="10" max="300" inputmode="decimal"></label>
      <label class="field">키(cm) <input name="height" type="number" step="0.1" min="80" max="230" inputmode="decimal" placeholder="${h ? `최근 ${fmt(h)}` : ''}"></label>
      <label class="field">허리둘레(cm) <input name="waist" type="number" step="0.1" min="30" max="200" inputmode="decimal"></label>
      <label class="field">쉴 때 심박수(회/분) <input name="pulse" type="number" min="30" max="220" inputmode="numeric"></label>
      <p class="muted small-text">적고 싶은 것만 적어요. 몸무게는 같은 시간, 같은 옷차림으로 재면 비교하기 쉬워요.</p><button class="btn">기록하기</button><p class="formnote" role="status"></p></form></section></div>
    <div class="stack">
      <section class="sheet"><div class="calhead"><h2>처음과 지금</h2><label class="switch"><input type="checkbox" data-hide ${hide ? 'checked' : ''}><span>몸무게 숨기기</span></label></div>
        ${facts ? `<div class="facts">${facts}</div>` : '<p class="muted">왼쪽에 몸 기록을 적으면 여기에 변화가 나타나요.</p>'}${hide ? '' : bmiText(bmi, adult, w, h)}</section>
      ${store.body.length ? `<div class="tabs" role="group" aria-label="그래프 기간">${RANGES.map(([d, n]) => `<button data-range="${d}" aria-pressed="${d === view.range}">${n}</button>`).join('')}</div>` : ''}
      ${hide ? '' : chartBox('weight', '몸무게', 'kg')}${chartBox('waist', '허리둘레', 'cm')}
      <section class="sheet"><h2>주별 운동 시간</h2><div data-chart="weeks"></div><p class="muted small-text">${adult === false ? '어린이·청소년은 매일 60분 이상 몸을 움직이는 것이 권장돼요(세계보건기구).' : '성인은 일주일에 중간 세기 유산소 150분 이상, 근력 운동 2일 이상이 권장돼요(세계보건기구).'}</p></section>
      ${sessionTable()}${habitTable()}${bodyTable(hide)}
      <p class="muted small-text">이 화면의 값은 건강을 살피는 참고 자료이고 의학적 진단이 아니에요. 걱정되는 점이 있으면 병원이나 보건 선생님과 상담해요.</p>
    </div></div>`;
}
function chartBox(k, name, unit) {
  const s = series(k); if (!store.body.some(b => b[k] !== null)) return '';
  return `<section class="sheet"><h2>${name} <small>(${unit})</small></h2>${s.length ? `<div data-chart="${k}"></div>` : '<p class="muted">이 기간에는 기록이 없어요.</p>'}</section>`;
}
function bmiText(bmi, adult, w, h) {
  if (!w && !h) return '';
  if (bmi === null) return '<p class="note">키와 몸무게를 함께 적으면 체질량지수(BMI)를 계산해요.</p>';
  if (adult === null) return '<p class="note">태어난 해를 적으면 나이에 맞는 설명을 보여 줘요.</p>';
  if (!adult) return `<p class="note"><b>체질량지수(BMI) ${bmi.toFixed(1)}</b><br>자라는 시기에는 나이와 성별에 따라 기준이 달라서 어른의 기준으로 나누지 않아요. 궁금하면 <a href="https://www.data.go.kr/data/15076588/fileData.do" target="_blank" rel="noopener">질병관리청 소아청소년 성장도표</a>를 보호자나 보건 선생님과 함께 확인해요.</p>`;
  const waist = store.latest('waist'), cut = { m: 90, f: 85 }[store.profile.sex];
  return `<p class="note"><b>체질량지수(BMI) ${bmi.toFixed(1)}</b><br>근육량은 반영하지 못하는 참고값이에요.</p><details class="std"><summary>성인 기준과 견주어 보기</summary><p>대한비만학회 성인 기준으로 ${bmiName(bmi)} 구간이에요.${waist && cut ? `<br>허리둘레 ${fmt(waist)}cm는 복부비만 기준(${store.profile.sex === 'm' ? '남자' : '여자'} ${cut}cm)${waist >= cut ? ' 이상이에요.' : '보다 작아요.'}` : ''}</p></details>`;
}
function sessionTable() {
  const s = store.sessions.slice(-8).reverse(); if (!s.length) return '';
  return `<section class="sheet"><h2>최근 운동</h2><div class="tbl"><table><thead><tr><th scope="col">날짜</th><th scope="col">루틴</th><th scope="col">시간</th><th scope="col">동작</th></tr></thead><tbody>${s.map(x => `<tr><td>${dateText(today(new Date(x.ts)))}</td><td>${esc(x.name)}</td><td>${minutesText(x.total)}</td><td>${[...new Set(x.items.map(i => byId[i.ex]?.name).filter(Boolean))].join(', ')}</td></tr>`).join('')}</tbody></table></div></section>`;
}
function bodyTable(hide) {
  if (!store.body.length) return '';
  const cell = v => (v === null ? '—' : fmt(v));
  return `<section class="sheet"><details><summary>적은 기록 모두 보기 (${store.body.length}개)</summary><div class="tbl"><table><thead><tr><th scope="col">날짜</th>${hide ? '' : '<th scope="col">몸무게</th>'}<th scope="col">키</th><th scope="col">허리둘레</th><th scope="col">심박수</th><th scope="col"><span class="sr">지우기</span></th></tr></thead><tbody>${[...store.body].reverse().map(b => `<tr><td>${b.date}</td>${hide ? '' : `<td>${cell(b.weight)}</td>`}<td>${cell(b.height)}</td><td>${cell(b.waist)}</td><td>${cell(b.pulse)}</td><td><button class="small" data-delbody="${b.date}" aria-label="${b.date} 기록 지우기">${icon('trash')}</button></td></tr>`).join('')}</tbody></table></div></details></section>`;
}
function drawChart(box) {
  const k = box.dataset.chart;
  if (k === 'weeks') return weekBars(box, weekly(store.sessions, catOf, 8), store.settings.goalMin);
  const h = store.latest('height'), opt = { points: series(k), unit: k === 'weight' ? 'kg' : 'cm', label: k === 'weight' ? '몸무게' : '허리둘레' };
  if (k === 'weight' && store.grownUp && h) opt.band = { lo: 18.5 * (h / 100) ** 2, hi: 22.94 * (h / 100) ** 2, label: 'BMI 정상 구간' };
  lineChart(box, opt);
}

// ── 측정 ──
function justText({ value, kept, virtual }, unit) {
  if (virtual) return `체험 결과는 ${value}${unit}예요. 기록하지 않았어요.`;
  if (store.saveFailed) return `이번 결과는 ${value}${unit}예요. 브라우저에 저장하지는 못했어요.`;
  return kept > value ? `이번 결과는 ${value}${unit}예요. 오늘 기록은 더 좋았던 ${kept}${unit}로 남겨 두었어요.` : `방금 ${value}${unit}를 기록했어요.`;
}
function testView() {
  return `<h1>체력 측정</h1><p class="muted">한 달에 한 번쯤, 같은 시간과 장소에서 재면 변화를 비교하기 좋아요. 남과 비교하지 않고 처음의 나와 비교해요.</p>
    <div class="tests">${TESTS.map(t => {
      const list = store.tests.filter(x => x.type === t.id), a = list[0], b = list.at(-1), best = Math.max(...list.map(x => x.value), 1);
      const pos = v => (v / best) * 100;
      return `<section class="sheet test">${fig(t.ex.id, 'mid', true, t.name + ' 시범')}<div class="grow"><h2>${t.name}</h2><p class="muted">${t.area}</p><ol class="how">${t.how.map(x => `<li>${x}</li>`).join('')}</ol><p class="care">${t.care}</p>
        ${b ? `<div class="then" role="img" aria-label="처음 ${a.value}${t.unitName}, 지금 ${b.value}${t.unitName}"><span class="track"></span>${list.length > 1 ? `<i class="link" style="left:${Math.min(pos(a.value), pos(b.value))}%;width:${Math.abs(pos(b.value) - pos(a.value))}%"></i><i class="was" style="left:${pos(a.value)}%"></i>` : ''}<i class="is" style="left:${pos(b.value)}%"></i></div>
          <p>${list.length > 1 ? `처음 ${a.value}${t.unitName} (${dateText(a.date)}) → 지금 <b>${b.value}${t.unitName}</b> (${dateText(b.date)}), ${signed(b.value - a.value)}${t.unitName}` : `첫 기록 <b>${b.value}${t.unitName}</b> (${dateText(b.date)})`}</p>` : '<p class="muted">아직 기록이 없어요.</p>'}
        ${view.just?.id === t.id ? `<p class="note" role="status">${view.just.value === null ? '이번에는 재지 못했어요. 자리를 잡고 다시 해 보세요.' : justText(view.just, t.unitName)}</p>` : ''}
        <div class="row"><button class="btn" data-test="${t.id}">${icon('camera')}측정하기</button><button class="btn ghost" data-testtry="${t.id}">체험</button></div></div></section>`;
    }).join('')}</div>`;
}

// ── 설정 ──
const LEVELS = { 0: '끄기', 1: '작게', 2: '보통', 3: '크게' };
function settingsView() {
  const s = store.settings, radio = (key, opts, name = '') => `<div class="tabs ${name}" role="group">${Object.entries(opts).map(([v, n]) => `<button data-set="${key}" data-v="${v}" aria-pressed="${String(s[key]) === v}">${n}</button>`).join('')}</div>`;
  const check = (key, text, off = false) => `<label class="switch"><input type="checkbox" data-check="${key}" ${s[key] ? 'checked' : ''} ${off ? 'disabled' : ''}><span>${text}</span></label>`;
  return `<h1>설정</h1><div class="narrow stack">
    <section class="sheet"><h2>카메라와 인식</h2><label class="field">카메라 <select data-camera><option value="">기본 카메라</option></select></label><p class="muted small-text">카메라 이름은 한 번 허용한 뒤에 보여요.</p>
      <h3>인식 모델</h3>${radio('model', { auto: '자동', full: '정확하게', lite: '빠르게' })}<p class="muted small-text">자동은 정확한 모델로 시작하고, 컴퓨터가 느리면 빠른 모델로 바꿔요. 빠른 모델은 옆모습에서 겹친 다리를 헷갈릴 수 있어요.</p>
      <h3>동작 기준</h3>${radio('level', { easy: '쉬움', normal: '보통', hard: '어려움' })}<p class="muted small-text">한 번으로 세는 데 필요한 깊이와 각도가 달라져요.</p></section>
    <section class="sheet"><h2>자동 난이도와 디펜스</h2>${check('auto', '지난 기록에 맞춰 목표 횟수 바꾸기')}<p class="muted small-text">두 번 이어서 목표를 다 하고 정확도가 85% 이상이면 조금 올리고, 힘들었으면 조금 내려요. 기본의 절반에서 두 배 사이에서만 바뀌어요.</p>
      ${check('gameFloor', '디펜스에 바닥 동작도 쓰기 (매트가 있을 때)')}${check('gameBottle', '디펜스에 물병 동작도 쓰기')}${check('quietOnly', '뛰지 않는 동작만')}<h3>물결 사이 쉬는 시간</h3>${radio('gameRest', { 10: '10초', 15: '15초', 30: '30초', 45: '45초' })}</section>
    <section class="sheet"><h2>소리</h2>${quietNow() ? `<div class="hushed"><div class="grow"><b>지금 모든 소리가 꺼져 있어요</b><br>켜면 ${s.muted && (s.voice || s.effects || s.volume) ? '아래에서 고른 크기로' : '처음 크기로'} 나와요.</div><button class="btn" data-sound>소리 켜기</button></div>` : ''}
      ${check('voice', '음성 안내')}${check('countVoice', '횟수를 소리 내어 세기', !s.voice)}<button class="btn ghost" data-saytest>음성 들어 보기</button><p class="formnote" role="status" data-saynote></p>
      <h3>효과음 크기</h3>${radio('effects', LEVELS)}<h3>배경음악 크기</h3>${radio('volume', LEVELS)}<p class="muted small-text">음성 안내가 나오는 동안에는 음악이 저절로 작아져요.</p>
      <h3>운동할 때 나오는 음악</h3>${radio('music', TRACKS, 'songs')}<p class="muted small-text">디펜스에서 박자에 맞춰 움직이면 공격이 조금 세져요.${s.music === 'auto' ? ' 쉬는 시간과 대장전에도 곡이 바뀌어요.' : ''}</p>
      ${s.music === 'mine' ? `<div class="row"><label class="btn ghost filebtn">노래 파일 고르기<input type="file" accept="audio/*" data-song></label><span>${esc(songName() || '아직 고르지 않았어요. 고르기 전에는 수비대 행진이 나와요')}</span></div><label class="field inline">빠르기(1분에 몇 박) <input type="number" data-bpm min="60" max="180" value="${s.bpm}"></label><p class="muted small-text">노래는 이 창을 닫을 때까지만 기억하고 어디에도 보내지 않아요.</p>` : ''}${s.music === 'off' ? '' : `<div class="row"><button class="btn ghost" data-musictest>${view.trial ? '음악 멈추기' : '음악 들어 보기'}</button>${view.trial && s.music === 'auto' ? '<button class="btn ghost" data-musicnext>다음 곡</button>' : ''}</div>`}<p class="formnote" role="status" data-songnote>${view.trial ? (s.music === 'auto' ? `${TRIALS[view.trial]}의 음악이에요` : `${josa(s.music === 'mine' && !songName() ? TRACKS.march : TRACKS[s.music], '이', '가')} 나오고 있어요`) : ''}</p></section>
    <section class="sheet"><h2>휴대폰을 카메라나 리모컨으로</h2><p>${linked() ? `휴대폰이 이어져 있어요. ${remote.stream ? '휴대폰 카메라로 동작을 봐요.' : '리모컨으로 쓰고 있어요.'}` : '웹캠이 없거나 멀리서 조작하고 싶을 때, QR 두 번으로 휴대폰을 이어요. 앱을 깔지 않아도 돼요.'}</p><button class="btn ${linked() ? 'danger' : ''}" data-link>${linked() ? '연결 끊기' : '휴대폰 연결하기'}</button></section>
    <section class="sheet"><h2>일주일 목표</h2><label class="field inline">운동 시간(분) <input type="number" data-goal min="10" max="1000" step="10" value="${s.goalMin}"></label></section>
    <section class="sheet"><h2>개인정보</h2><p>카메라 영상은 이 컴퓨터 안에서 관절 위치를 찾는 데만 쓰고, 저장하거나 인터넷으로 보내지 않아요. 몸 기록과 운동 기록은 이 브라우저에만 저장돼요. 여럿이 쓰는 컴퓨터라면 다 쓴 뒤 '모든 기록 지우기'를 눌러요.</p>
      <div class="row"><button class="btn" data-export>기록 내보내기</button><label class="btn ghost filebtn">기록 불러오기<input type="file" accept="application/json,.json" data-import></label><button class="btn danger" data-wipe>${esc(store.profile.name)} 기록 지우기</button><button class="btn danger" data-wipeall>이 브라우저의 모든 기록 지우기</button></div><p class="formnote" role="status"></p></section>
    <p class="muted small-text">동작 인식: Google MediaPipe Pose Landmarker (Apache License 2.0)</p></div>`;
}
async function fillCameras() {
  const sel = main.querySelector('[data-camera]'); if (!sel) return;
  for (const [i, c] of (await listCameras()).entries()) { const o = new Option(c.label || `카메라 ${i + 1}`, c.deviceId); o.selected = c.deviceId === store.settings.camera; sel.add(o); }
}

// ── 실행 ──
async function perform(options, Screen = Workout) {
  unlockAudio(); stopMusic(); busy = true; cancelAnimationFrame(live);
  document.body.classList.add('working'); stage.hidden = false; behind(true);
  history.pushState({ w: 1 }, '');
  const w = (perform.now = new Screen(stage, options)); addEventListener('popstate', () => w.finish(true), { once: true, signal: (perform.stop = new AbortController()).signal });
  const res = await w.run();
  close();
  return res;
}
async function start(plan, virtual) {
  if (busy) return;
  plan = fitPlan({ ...plan, items: plan.items.filter(i => byId[i[0]]) });        // 불러온 루틴에 모르는 동작이 있으면 뺀다
  if (!plan.items.length) { alert('이 루틴에는 할 수 있는 동작이 없어요.'); return; }
  const res = await perform({ plan, virtual });
  if (!res.virtual && res.results.length) store.addSession({ ts: Date.now(), name: plan.name, total: res.total, active: res.active, kcal: res.kcal, items: res.results });
  result = res.quit && !res.results.length ? null : { res, plan }; render(); scrollTo(0, 0); main.focus({ preventScroll: true });
}
/** 휴대폰 리모컨: 운동 중이면 운동 화면에, 아니면 지금 화면의 가장 큰 시작 단추에 */
function remoteCommand(name) { if (perform.now) perform.now.command(name); else if (intro) { if (name === 'pause') intro.press(); else if (!intro.done && ['now', 'skip'].includes(name)) intro.skip(); else if (name === 'now') startTutorial(false); } else if (name === 'now' && !document.querySelector('dialog[open]')) main.querySelector('[data-play]:not(:disabled), [data-duogo], [data-start], [data-one], [data-close]')?.click(); }
const remoteStatus = () => (perform.now ? { title: [...stage.querySelectorAll('.w-where > *')].map(e => e.textContent).join(' '), say: stage.querySelector('.w-say p')?.textContent ?? '' } : intro ? { title: '각도기 수비대 이야기', say: intro.done ? '시작을 누르면 카메라로 배워요.' : '시작이나 건너뛰기를 누르면 넘어가요.' } : { title: '각도기 홈트', say: '컴퓨터에서 단계를 고르고 시작을 눌러요.' });
const playerOf = p => ({ id: p.id, name: p.name, level: levelOf(store.gameOf(p.id).xp).level, sessions: store.sessionsOf(p.id), wear: store.gameOf(p.id).wear });
async function startDefense(id, virtual, mode = 'solo') {
  if (busy) return;
  const st = stageOf(id);
  const mate = store.profiles.find(p => p.id === view.mate), players = [playerOf(store.profile)];
  if (mode !== 'solo') players.push(mate ? playerOf(mate) : { id: 'guest', name: '손님', level: 3, sessions: [], wear: { hat: 'hat-cap', suit: 'suit-green' } });
  const res = await perform({ stage: st, mode, players, virtual }, Defense);
  result = res.players.some(p => p.items.length) ? { res, stage: st, prize: settle(res, st) } : null;
  render(); scrollTo(0, 0); main.focus({ preventScroll: true });
}
/** 튜토리얼은 기록을 남기지 않는다. 끝에 첫 성을 고르면 바로 이어 간다 */
async function startTutorial(virtual) {
  if (busy) return;
  intro?.stop(); if (INTROS[location.hash]) history.replaceState(null, '', '#game');
  const res = await perform({ lesson: true, stage: { name: '튜토리얼', area: 'blanket', waves: [] }, players: [playerOf(store.profile)], virtual }, Defense);
  store.play(g => { g.story = true; if (res.won) g.tutorial = true; });
  view = {}; result = null; render(); scrollTo(0, 0); main.focus({ preventScroll: true });
  if (!res.next) return;
  await new Promise(go => { addEventListener('popstate', go, { once: true }); setTimeout(go, 500); });        // 앞 화면의 뒤로 가기가 끝난 뒤에 새 화면을 연다
  await new Promise(go => setTimeout(go, 120));
  startDefense('blanket1', res.next === 'virtual');
}
async function startTest(t, virtual) {
  if (busy) return;
  const res = await perform({ test: t, virtual });
  if (!res.quit) { view.just = { id: t.id, value: res.value, virtual: res.virtual }; if (!res.virtual && res.value !== null) view.just.kept = store.addTest(t.id, res.value); }
  render(); main.querySelector('.note[role=status]')?.scrollIntoView({ block: 'center' });
}
/** 운동 화면이 떠 있는 동안 뒤에 가려진 화면은 누를 수 없게 한다 */
const behind = on => { for (const el of [main, document.querySelector('.top'), document.querySelector('.skip')]) el.inert = on; };
function close() {
  perform.stop.abort(); perform.now = null; behind(false); if (history.state?.w) history.back();
  stage.hidden = true; document.body.classList.remove('working'); setTimeout(() => { busy = false; }, 100);
}
const single = id => { const e = byId[id], n = +main.querySelector('[data-amount]')?.value || e.amount; return { id: 'one', name: e.name, rest: 20, items: [[id, Math.max(1, Math.min(300, n)), 1, e.amount]], single: true }; };

main.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset, has = k => k in d;
  if (has('start')) start(planOf(d.start)); else if (has('try')) start(planOf(d.try), true);
  else if (has('one')) start(single(d.one)); else if (has('onetry')) start(single(d.onetry), true);
  else if (has('test')) startTest(TESTS.find(t => t.id === d.test)); else if (has('testtry')) startTest(TESTS.find(t => t.id === d.testtry), true);
  else if (has('close')) { const t = result?.stage ? 'game' : 'today'; result = null; go(t); }
  else if (has('tutorial')) startTutorial(d.tutorial === 'virtual');
  else if (has('storyok')) { view.ending = view.intro = false; store.play(g => { g.story = true; }); result = null; shut = Date.now() + 400; go('game'); setTimeout(() => { for (const el of document.querySelectorAll('.top, .skip')) el.inert = !!intro || busy; }, 420); }      // 두 번 눌러도 그 자리에 나타난 메뉴가 눌리지 않게
  else if (has('ending')) { view.ending = true; render(); scrollTo(0, 0); }
  else if (has('mode')) { view = { mode: d.mode }; play('open'); render(); }
  else if (has('stage')) { view.stage = d.stage; play('open'); const y = scrollY; render(); scrollTo(0, y); if (innerWidth <= 900) main.querySelector('.stagecard').scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' }); }
  else if (has('nextstage')) { result = null; view = { stage: d.nextstage }; tab = 'game'; history.replaceState(null, '', '#game'); render(); scrollTo(0, 0); }
  else if (has('play')) startDefense(d.play); else if (has('playtry')) startDefense(d.playtry, true);
  else if (has('duogo')) startDefense(d.duogo, false, view.duo ?? 'duo'); else if (has('duotry')) startDefense(d.duotry, true, view.duo ?? 'duo');
  else if (has('duo')) { view.duo = d.duo; render(); }
  else if (has('claim')) { store.play(g => { if (!g.claimed.includes(d.claim)) { g.claimed.push(d.claim); g.coins += +d.prize; g.xp += 10; } }); play('coin'); const y = scrollY; render(); scrollTo(0, y); }
  else if (has('water')) { store.setHabit({ water: Math.max(0, Math.min(30, (store.habit()?.water ?? 0) + +d.water)) }); const y = scrollY; render(); scrollTo(0, y); }
  else if (has('meal')) { store.setHabit({ meals: { [d.meal]: store.habit()?.meals[d.meal] === +d.v ? null : +d.v } }); const y = scrollY; render(); scrollTo(0, y); }
  else if (has('wear')) { store.play(g => { g.wear[d.wear.split('-')[0]] = d.wear; }); const y = scrollY; render(); scrollTo(0, y); }
  else if (has('buy')) { const x = GEAR.find(g => g.id === d.buy); store.play(g => { if (g.coins >= x.price && !g.owned.includes(x.id)) { g.coins -= x.price; g.owned.push(x.id); g.wear[x.kind] = x.id; } }); play('coin'); const y = scrollY; render(); scrollTo(0, y); }
  else if (has('foepick')) { view.foe = d.foepick; const y = scrollY; render(); scrollTo(0, y); if (innerWidth <= 900) main.querySelector('.stagecard')?.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' }); }
  else if (has('raidadd')) { if (!result.added) { result.added = store.addRaid(result.prize.reduce((a, p) => a + p.points, 0)); play('coin'); render(); } }
  else if (has('raidsmall')) document.exitFullscreen?.();
  else if (has('raidfull')) document.getElementById('raid').requestFullscreen?.().catch(() => {});
  else if (has('raidend')) { if (confirm('우리 반 토벌을 끝내고 모은 힘을 지울까요? 되돌릴 수 없어요.')) { store.endRaid(); view = { mode: 'raid' }; render(); } }
  else if (has('link')) openLink({ command: remoteCommand, status: remoteStatus, changed: () => { if (!busy && !intro) { const y = scrollY; render(); fillCameras(); scrollTo(0, y); } } });
  else if (has('musictest') || has('musicnext')) {
    if (has('musictest') && view.trial) view.trial = null;
    else if (store.settings.muted || !store.settings.volume) { warn('song', store.settings.muted ? SILENT : '배경음악 크기를 먼저 켜 주세요.'); return; }
    else tryMusic(has('musicnext'));
    redraw(); main.querySelector(`[data-${view.trial && has('musicnext') ? 'musicnext' : 'musictest'}]`)?.focus({ preventScroll: true });
  }
  else if (has('again')) start(result.plan, result.res.virtual);
  else if (has('month')) { view.month = Math.min(0, (view.month ?? 0) + +d.month); render(); }
  else if (has('cat')) { view = { cat: d.cat }; render(); }
  else if (has('ex')) { view.ex = d.ex; view.amount = undefined; const y = scrollY; render(); scrollTo(0, y); if (innerWidth < 900) document.getElementById('detail').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' }); }
  else if (has('open')) { view = { plan: d.open }; tab = 'today'; history.replaceState(null, '', '#today'); render(); scrollTo(0, 0); }
  else if (has('new')) { view = { ...view, isNew: true, edit: { id: 'r' + Date.now().toString(36), name: '내 루틴', rest: 30, items: [] } }; render(); }
  else if (has('editplan')) { view = { ...view, isNew: false, edit: structuredClone(planOf(d.editplan)) }; view.edit.items = view.edit.items.filter(i => byId[i[0]]); render(); }
  else if (has('del')) { view.edit.items.splice(+d.del, 1); render(); }
  else if (has('moveup')) { const i = +d.moveup, a = view.edit.items; [a[i - 1], a[i]] = [a[i], a[i - 1]]; render(); }
  else if (has('saveplan')) { view.edit.name = view.edit.name.trim() || '내 루틴'; store.saveRoutine(view.edit); view = { cat: view.cat }; render(); }
  else if (has('cancel')) { view = { cat: view.cat }; render(); }
  else if (has('removeplan')) { if (confirm('이 루틴을 지울까요?')) { store.removeRoutine(view.edit.id); view = { cat: view.cat }; render(); } }
  else if (has('range')) { view.range = +d.range; const y = scrollY; render(); scrollTo(0, y); }
  else if (has('delbody')) { if (confirm(`${d.delbody} 기록을 지울까요?`)) { store.removeBody(d.delbody); render(); } }
  else if (has('set')) { store.set(d.set, typeof store.settings[d.set] === 'number' ? +d.v : d.v); if ((d.set === 'music' && d.v === 'off') || (d.set === 'volume' && d.v === '0')) view.trial = null; redraw(); sync(); if (d.set === 'effects') play('rep', { n: 6 }); main.querySelector(`[data-set="${d.set}"][data-v="${d.v}"]`)?.focus({ preventScroll: true }); }
  else if (has('saytest')) { unlockAudio(); if (quietNow() || !store.settings.voice) warn('say', quietNow() ? SILENT : '음성 안내를 먼저 켜 주세요.'); else say('좋아요. 가슴을 세우고 천천히 앉아요.'); }
  else if (has('export')) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([store.export()], { type: 'application/json' })); a.download = `홈트기록-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
  else if (has('wipe')) { if (confirm(`${store.profile.name}의 이름과 몸 기록, 운동 기록, 측정 기록을 모두 지울까요? 내 루틴과 설정은 남아요. 되돌릴 수 없어요.`)) { store.removeProfile(); render(); fillCameras(); } }
  else if (has('wipeall')) { if (confirm('모든 사람의 기록과 내 루틴, 설정을 지울까요? 되돌릴 수 없어요.')) { store.reset(); view = {}; render(); fillCameras(); } }
});
main.addEventListener('change', async e => {
  const t = e.target, d = t.dataset;
  if ('plan' in d) { view.plan = t.value; render(); }
  else if ('quiet' in d) { store.set('quietOnly', t.checked); render(); }
  else if ('hide' in d) { store.set('hideWeight', t.checked); render(); }
  else if ('check' in d) { store.set(d.check, t.checked); if (d.check === 'voice') { if (!t.checked) hush(); redraw(); main.querySelector('[data-check=voice]').focus({ preventScroll: true }); } }
  else if ('camera' in d) store.set('camera', t.value);
  else if ('habit' in d) { store.setHabit({ [d.habit]: t.value }); render(); }
  else if ('mate' in d) view.mate = t.value;
  else if ('duostage' in d) { view.duoStage = t.value; render(); }
  else if ('bpm' in d) { store.set('bpm', Math.max(60, Math.min(180, Math.round(+t.value) || 110))); t.value = store.settings.bpm; }
  else if ('song' in d && t.files[0]) { const note = main.querySelector('[data-songnote]'); view.trial = null; stopMusic(); note.textContent = '노래의 빠르기를 찾고 있어요.'; try { const n = await loadSong(t.files[0]); render(); fillCameras(); main.querySelector('[data-songnote]').textContent = `1분에 ${n}박으로 어림했어요. 다르면 숫자를 고쳐 주세요.`; } catch { note.textContent = '이 파일은 재생할 수 없어요. mp3나 m4a 파일을 골라 주세요.'; } }
  else if ('goal' in d) { const n = Math.max(10, Math.min(1000, +t.value || 90)); t.value = n; store.set('goalMin', n); }
  else if ('amount' in d) view.amount = Math.max(1, Math.min(300, +t.value || 1));
  else if ('add' in d && t.value) { const x = byId[t.value]; view.edit.items.push([x.id, x.amount, 1]); render(); }
  else if ('r' in d) view.edit[d.r] = d.r === 'rest' ? Math.max(0, Math.min(300, +t.value || 0)) : t.value;
  else if ('f' in d) { view.edit.items[+d.i][+d.f] = Math.max(1, Math.min(+t.max, Math.round(+t.value) || 1)); render(); }
  else if ('import' in d && t.files[0]) {
    const note = t.closest('.sheet').querySelector('.formnote');
    try { const text = await t.files[0].text(); if (!confirm('지금 이 브라우저의 기록이 파일 내용으로 바뀌어요. 계속할까요?')) { t.value = ''; return; } store.import(text); render(); fillCameras(); main.querySelector('[data-import]').closest('.sheet').querySelector('.formnote').textContent = store.saveFailed ? '저장하지 못했어요. 창을 닫으면 사라져요.' : '기록을 불러왔어요.'; } catch { note.textContent = '이 앱에서 내보낸 기록 파일이 아니에요.'; t.value = ''; }
  }
});
main.addEventListener('input', e => { if (e.target.dataset.r === 'name') view.edit.name = e.target.value; });
main.addEventListener('submit', e => {
  e.preventDefault(); const f = new FormData(e.target), v = k => String(f.get(k) ?? '').trim();
  if (e.target.dataset.form === 'profile') { store.editProfile({ name: v('name').slice(0, 20) || '나', birthYear: v('birthYear') ? +v('birthYear') : null, sex: v('sex') || null }); render(); }
  else if (e.target.dataset.form === 'raid') { store.startRaid({ name: v('name') || '우리 반', goal: Math.max(100, Math.min(1e6, Math.round(+v('goal')) || 3000)) }); render(); }
  else if (e.target.dataset.form === 'code') { view.raidNote = useCode(v('code')); render(); main.querySelector('[name=code]')?.focus(); }
  else if (e.target.dataset.form === 'mycode') { result.pick ??= Math.floor(Math.random() * 80000); result.code = codeFor(+v('room'), result.prize, result.pick); render(); main.querySelector('.code')?.scrollIntoView({ block: 'center' }); }
  else { const ok = store.addBody({ date: v('date'), weight: v('weight'), height: v('height'), waist: v('waist'), pulse: v('pulse') }); if (ok) { render(); main.querySelector('[data-form=body] .formnote').textContent = store.saveFailed ? '저장하지 못했어요.' : '기록했어요.'; } else e.target.querySelector('.formnote').textContent = '하나 이상 적어 주세요.'; }
});
who.addEventListener('change', e => {
  if (e.target.value === '+') { store.addProfile({ name: '새 사람' }); view = {}; result = null; if (tab === 'body') render(); else go('body'); const n = main.querySelector('[name=name]'); setTimeout(() => (main.querySelector('[name=name]') ?? n)?.select(), 60); } else { store.use(e.target.value); view = {}; result = null; render(); }
});
new MutationObserver(() => { if (tab === 'settings' && !result && main.querySelector('[data-camera]')?.options.length === 1 && !main.dataset.cam) { main.dataset.cam = 1; fillCameras().finally(() => delete main.dataset.cam); } }).observe(main, { childList: true });

// 다른 탭에서 저장했을 때. 적던 내용이 있으면 지워지지 않게 다시 그리지 않는다
store.onchange = () => {
  if (quietNow() || !store.settings.volume) view.trial = null; sync(); soundButtons(); if (quietNow()) hush();        // 다른 탭에서 소리를 껐으면 운동 중이어도 바로 따른다
  if (!busy && !intro && !view.edit && ![...main.querySelectorAll('input:not([type=checkbox]):not([type=file])')].some(i => i.value !== i.defaultValue)) render();
};
tab = location.hash.slice(1) in TABS ? location.hash.slice(1) : 'game'; view = startView();
render();
document.fonts?.ready.then(() => figures());
