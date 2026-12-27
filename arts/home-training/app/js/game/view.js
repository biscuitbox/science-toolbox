// 모험 메뉴: 지도, 둘이 함께, 우리 반, 도감과 꾸미기. 게임 안의 결과와 메뉴는 lobby.js
import { store, today } from '../store.js';
import { byId } from '../exercises.js';
import { solve, poseAt, drawFigure } from '../figure.js';
import { fit } from '../mirror.js';
import { esc, icon, dateText, soundButton } from '../ui.js';
import { quietNow } from '../sound.js';
import { AREAS, STAGES, MONSTERS, SKILLS, GROUPS, GEAR, WEEKLY } from './data.js';
import { drawMonster, drawScene, drawHat, drawPieces, SUITS, AREA_COLORS } from './art.js';
import { drawTower } from './castle.js';
import { introHtml } from './intro.js';
import { levelOf, isOpen, piecesOf, questsOf, dayOf, weekOf, starsOf, xpOf, raidPoints, makeCode, readCode, setSeconds, fitAmount } from './rules.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const MODES = { map: '모험 지도', duo: '둘이 함께', raid: '우리 반', book: '도감·꾸미기' };
/** 게임에 나가는 사람 */
export const playerOf = p => ({ id: p.id, name: p.name, level: levelOf(store.gameOf(p.id).xp).level, sessions: store.sessionsOf(p.id), wear: store.gameOf(p.id).wear });
export const stageOf = id => STAGES.find(s => s.id === id);
export const starRow = n => `<span class="stars" role="img" aria-label="별 ${n}개">${[1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}">★</i>`).join('')}</span>`;
export const nowStage = g => STAGES.find(s => isOpen(s, g.stars) && !g.stars[s.id]) ?? STAGES.at(-1);
export const minutesOf = s => { let t = 100; for (const w of s.waves) for (let k = 0; k < (w.boss ? w.sets : 1); k++) t += setSeconds('squat', 12) + 30 + store.settings.gameRest; return Math.round(t / 60); };
export const foesOf = s => [...new Set(s.waves.flatMap(w => (w.boss ? [w.boss] : w)))];

export function gameView(view) {
  const g = store.game, lv = levelOf(g.xp), mode = view.mode ?? 'map';
  if (view.intro || (!g.story && !Object.keys(g.stars).length && !store.sessions.length && mode === 'map')) return introHtml();
  return `<div class="ghead"><canvas class="hero" data-hero role="img" aria-label="내 수비대장"></canvas><div class="grow"><h1>각도기 수비대</h1>
      <p class="lv"><b>레벨 ${lv.level}</b> <span class="meter" role="img" aria-label="다음 레벨까지 ${lv.into}/${lv.need}"><i style="width:${(lv.into / lv.need) * 100}%"></i></span> <span class="coin">동전 ${g.coins}</span></p></div>
      ${mode === 'map' ? `<button class="big enter" data-enter>${icon('camera')}성 안으로 들어가기<small>손동작으로 골라요</small></button>` : ''}${soundButton(quietNow(), 'small ghost')}<div class="tabs" role="group" aria-label="모험 메뉴">${Object.entries(MODES).map(([k, n]) => `<button data-mode="${k}" aria-pressed="${k === mode}">${n}</button>`).join('')}</div></div>
    ${{ map: mapView, duo: duoView, raid: raidView, book: bookView }[mode](view, g, lv)}`;
}

// ───────────── 지도 ─────────────
function mapView(view, g) {
  const cur = nowStage(g), sel = stageOf(view.stage) ?? cur, area = AREAS[sel.areaIndex], open = isOpen(sel, g.stars), foes = foesOf(sel), end = byId[sel.end];
  // 반원 길: 한 지역이 36도. 지도가 곧 되찾을 각도기 모양이다
  const spot = s => { const a = Math.PI * (1 - (s.areaIndex + (s.index + 0.5) / 4) / 5), r = 0.86; return [50 + Math.cos(a) * r * 48, 96 - Math.sin(a) * r * 90]; };
  const wedge = i => { const p = (deg, r) => { const a = Math.PI - (deg * Math.PI) / 180; return `${(500 + Math.cos(a) * r).toFixed(1)},${(500 - Math.sin(a) * r).toFixed(1)}`; }; return `M${p(i * 36, 490)}A490,490 0 0 1 ${p(i * 36 + 36, 490)}L${p(i * 36 + 36, 318)}A318,318 0 0 0 ${p(i * 36, 318)}Z`; };
  const label = i => { const a = Math.PI * (1 - (i + 0.5) / 5); return [500 + Math.cos(a) * 246, 508 - Math.sin(a) * 262]; };
  const node = s => { const n = g.stars[s.id] ?? 0, ok = isOpen(s, g.stars); return `<button class="node ${s.boss ? 'boss' : ''} ${n ? 'won' : ''} ${s === cur && ok ? 'cur' : ''}" style="--x:${spot(s)[0].toFixed(1)}%;--y:${spot(s)[1].toFixed(1)}%;--a:${AREA_COLORS[s.area].ground}" data-stage="${s.id}" aria-pressed="${s === sel}" aria-label="${AREAS[s.areaIndex].name} ${s.index + 1}단계 ${s.name}${n ? `, 별 ${n}개` : ok ? '' : ', 아직 잠김'}">${n ? icon('check') : s.boss ? '성' : s.index + 1}</button>`; };
  return `<div class="two wide-left"><div class="stack">
      <section class="sheet mapbox"><div class="map"><svg viewBox="0 0 1000 510" aria-hidden="true">${AREAS.map((a, i) => { const [x, y] = label(i); return `<path d="${wedge(i)}" fill="${AREA_COLORS[a.id].ground}" stroke="var(--surface)" stroke-width="6"/><text x="${x.toFixed(0)}" y="${y.toFixed(0)}" text-anchor="middle" fill="${AREA_COLORS[a.id].ground}">${a.name}</text>`; }).join('')}</svg>
        <canvas class="pieces" data-pieces="${piecesOf(g.stars)}" role="img" aria-label="되찾은 각도기 조각 ${piecesOf(g.stars)}개"></canvas>
        ${AREAS.map(a => `<div class="lane" style="--bg:${AREA_COLORS[a.id].bg};--ink:${AREA_COLORS[a.id].ink}"><b>${a.name}</b>${STAGES.filter(s => s.area === a.id).map(node).join('')}</div>`).join('')}</div><div class="row"><a class="small" href="#tutorial">튜토리얼</a><a class="small" href="#story">이야기 다시 보기</a></div></section>
      ${questBox(g)}</div>
    <div class="stack"><section class="sheet stagecard" style="--a:${AREA_COLORS[sel.area].accent}">
      <canvas data-scene="${sel.area}" data-foe="${foes.at(-1)}" data-foe-mood="${g.book[foes.at(-1)] ? 'idle' : 'shadow'}" role="img" aria-label="${g.book[foes.at(-1)] ? MONSTERS[foes.at(-1)].name : '아직 만나지 못한 몬스터'}"></canvas>
      <p class="over">${area.name} ${sel.index + 1}단계</p><h2>${sel.name} ${g.stars[sel.id] ? starRow(g.stars[sel.id]) : ''}</h2><p class="muted">${sel.index === 0 ? area.intro : sel.boss ? '성을 노리는 대장이 나와요. 지키면 각도기 조각을 되찾아요.' : `몬스터 물결 ${sel.waves.length}번을 막아요.`}</p>
      <dl class="info"><div><dt>물결</dt><dd>${sel.waves.length}번</dd></div><div><dt>시간</dt><dd>약 ${minutesOf(sel)}분</dd></div><div><dt>마무리</dt><dd>${end.name}</dd></div></dl>
      ${g.tutorial || Object.keys(g.stars).length ? '' : '<p class="note">처음이라면 튜토리얼로 2분만 연습해 봐요. 지도 아래에 있어요.</p>'}${tired()}<div class="row"><button class="big" data-play="${sel.id}" ${open ? '' : 'disabled'}>${icon('camera')}${open ? '카메라로 출발' : '앞 단계를 먼저 지켜요'}</button><button class="big ghost" data-playtry="${sel.id}">카메라 없이 체험</button></div></section>
      ${habitCard()}</div></div>`;
}
/** 하루 40분 넘게 움직였으면 쉬라고 권한다 */
const tired = () => (dayOf(today(), store.sessions).total > 2400 ? '<p class="note">오늘은 40분 넘게 움직였어요. 성은 내일도 그대로 있으니 푹 쉬어도 좋아요.</p>' : '');

function questBox(g) {
  const date = today(), day = dayOf(date, store.sessions, store.habit()), week = weekOf(new Date(), store.sessions);
  const row = (key, q, v, prize) => { const got = g.claimed.includes(key), ok = v >= q.goal; return `<li class="${got ? 'got' : ''}"><div class="grow"><b>${q.text}</b><span class="meter" role="img" aria-label="${Math.min(v, q.goal)}/${q.goal}"><i style="width:${Math.min(100, (v / q.goal) * 100)}%"></i></span></div><small>${Math.min(v, q.goal)}/${q.goal}</small>${got ? `<span class="done">${icon('check')}받음</span>` : `<button class="small" data-claim="${key}" data-prize="${prize}" ${ok ? '' : 'disabled'}>동전 ${prize}</button>`}</li>`; };
  return `<section class="sheet"><h2>오늘의 퀘스트</h2><ul class="quests">${questsOf(date).map(q => row(`d:${date}:${q.id}`, q, q.need(day), 15)).join('')}</ul><h3>이번 주</h3><ul class="quests">${WEEKLY.map(q => row(`w:${week.key}:${q.id}`, q, q.need(week), q.coins)).join('')}</ul></section>`;
}

/** 잠·물·식사: 얼마나 했는지가 아니라 적었는지만 퀘스트로 센다 */
export function habitCard() {
  const h = store.habit() ?? { sleep: null, water: null, meals: {} }, meal = { b: '아침', l: '점심', d: '저녁' }, kinds = ['거름', '간단히', '골고루'];
  return `<section class="sheet habits"><h2>오늘의 잠, 물, 식사</h2>
    <label class="field inline">어젯밤 잔 시간 <input type="number" data-habit="sleep" min="0" max="24" step="0.5" inputmode="decimal" value="${h.sleep ?? ''}"> 시간</label>
    <div class="field inline"><span>마신 물</span><button class="small" data-water="-1" aria-label="한 잔 빼기">−</button><b class="cups">${h.water ?? 0}잔</b><button class="small" data-water="1" aria-label="한 잔 더하기">+</button></div>
    ${Object.entries(meal).map(([k, n]) => `<div class="field inline meal"><span>${n}</span><div class="tabs" role="group" aria-label="${n} 식사">${kinds.map((t, i) => `<button data-meal="${k}" data-v="${i}" aria-pressed="${h.meals[k] === i}">${t}</button>`).join('')}</div></div>`).join('')}</section>`;
}
/** 기록 메뉴: 지난 7일의 잠·물·식사 */
export function habitTable() {
  if (!store.habits.length) return '';
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return today(d); }), kinds = ['거름', '간단히', '골고루'];
  return `<section class="sheet"><h2>지난 7일의 잠, 물, 식사</h2><div class="tbl"><table><thead><tr><th scope="col">날짜</th><th scope="col">잠</th><th scope="col">물</th><th scope="col">아침</th><th scope="col">점심</th><th scope="col">저녁</th></tr></thead><tbody>${days.map(d => { const h = store.habit(d); return `<tr><td>${dateText(d)}</td><td>${h?.sleep != null ? h.sleep + '시간' : '—'}</td><td>${h?.water != null ? h.water + '잔' : '—'}</td>${['b', 'l', 'd'].map(k => `<td>${kinds[h?.meals[k]] ?? '—'}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div><p class="muted small-text">세계보건기구와 여러 나라 지침은 청소년 8~10시간, 성인 7시간 이상 자기를 권해요. 물은 목마르기 전에 조금씩 마시면 돼요.</p></section>`;
}

// ───────────── 둘이 함께 ─────────────
function duoView(view, g) {
  const others = store.profiles.filter(p => p.id !== store.profile.id), kind = view.duo ?? 'duo', list = STAGES.filter(s => isOpen(s, g.stars)), sel = stageOf(view.duoStage) ?? list[0];
  return `<div class="two"><section class="sheet"><h2>나란히 서서 함께 지켜요</h2>
    <div class="tabs" role="group" aria-label="놀이 방법"><button data-duo="duo" aria-pressed="${kind === 'duo'}">힘을 합쳐 막기</button><button data-duo="duel" aria-pressed="${kind === 'duel'}">각자 성 지키기</button></div>
    <p class="muted">${kind === 'duo' ? '두 사람의 공격이 한 성을 지켜요. 한 사람이 느려도 다른 사람이 도울 수 있어요.' : '같은 물결을 각자의 성에서 막아요. 목표 횟수가 사람마다 맞춰져서 체력이 달라도 비슷하게 겨뤄요.'}</p>
    <label class="field">화면 오른쪽에 설 사람 <select data-mate><option value="">손님 (기록하지 않음)</option>${others.map(p => `<option value="${esc(p.id)}" ${view.mate === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
    <label class="field">단계 <select data-duostage>${list.map(s => `<option value="${s.id}" ${s === sel ? 'selected' : ''}>${AREAS[s.areaIndex].name} ${s.index + 1}. ${s.name}</option>`).join('')}</select></label>
    <div class="row"><button class="big" data-duogo="${sel.id}">${icon('camera')}둘이 시작</button><button class="big ghost" data-duotry="${sel.id}">카메라 없이 체험</button></div></section>
    <section class="sheet hint"><h2>둘이 설 자리</h2><ul class="how"><li>카메라에서 3m쯤 떨어져 두 사람의 온몸이 다 보이게 서요.</li><li>팔을 벌려도 닿지 않게 두 걸음 이상 떨어져요.</li><li>서서 하는 정면 동작만 나와요. 자리를 서로 바꾸면 기록도 바뀌니 끝까지 자기 자리를 지켜요.</li><li>휴대폰은 가로로 돌리면 더 잘 보여요.</li></ul></section></div>`;
}

// ───────────── 우리 반 ─────────────
function raidView(view) {
  const r = store.raid;
  if (!r) return `<div class="two"><section class="sheet"><h2>우리 반 토벌 만들기</h2><p>반 전체가 운동한 힘을 모아 미루기왕을 함께 물리쳐요. 이름은 적지 않고 모은 힘만 더해요.</p>
    <form data-form="raid" class="form"><label class="field">모임 이름 <input name="name" maxlength="20" value="우리 반" required></label><label class="field">목표 힘 <input name="goal" type="number" min="100" max="1000000" step="100" value="3000" required></label><p class="muted small-text">한 단계를 마치면 한 사람이 30~70쯤 보태요. 30명이 두 번씩 하면 3000쯤이에요.</p><button class="big">시작하기</button></form></section>
    <section class="sheet hint"><h2>학생이 보태는 방법</h2><ol class="how"><li>선생님 화면에 나온 방 번호를 봐요.</li><li>각자 컴퓨터에서 디펜스를 마치면 결과 화면에 방 번호를 넣어요.</li><li>나온 여덟 글자 코드를 선생님 화면에 넣으면 힘이 더해져요.</li></ol><p class="muted">노트북 한 대로 돌아가며 하면 코드 없이 바로 더할 수 있어요.</p></section></div>`;
  const left = Math.max(0, r.goal - r.points), won = !left, days = Object.entries(r.days).slice(-7), top = Math.max(1, ...days.map(d => d[1]));
  return `<section class="sheet raid" id="raid"><canvas data-scene="peak" data-foe="later" data-foe-mood="${won ? 'sleep' : 'idle'}" role="img" aria-label="미루기왕"></canvas>
      <div class="raidhead"><h2>${esc(r.name)} 토벌</h2><p class="room">방 번호 <b>${r.room}</b></p><button class="btn ghost" data-raidsmall>작게 보기</button></div>
      <p class="stat">${won ? '미루기왕 물리침' : `미루기왕 체력 <b>${left}</b> <span>/ ${r.goal}</span>`}</p><div class="meter boss" role="img" aria-label="남은 체력 ${left}"><i style="width:${(left / r.goal) * 100}%"></i></div><p>${won ? '미루기왕을 물리쳤어요! 모두가 조금씩 움직인 힘이에요. ' : ''}우리 반이 모은 힘 <b>${r.points}</b></p>
      <form data-form="code" class="row"><label class="field inline">결과 코드 <input name="code" maxlength="12" autocomplete="off" placeholder="예: AB3D-7K9M" required></label><button class="btn">힘 보태기</button><span class="formnote" role="status">${view.raidNote ?? ''}</span></form></section>
    <div class="two"><section class="sheet"><h2>날마다 모은 힘</h2>${days.length ? `<ul class="days">${days.map(([d, n]) => `<li><span>${dateText(d)}</span><span class="meter"><i style="width:${(n / top) * 100}%"></i></span><b>${n}</b></li>`).join('')}</ul>` : '<p class="muted">아직 모은 힘이 없어요.</p>'}</section>
    <section class="sheet"><h2>화면</h2><div class="row"><button class="btn" data-raidfull>크게 보기</button><button class="btn danger" data-raidend>토벌 끝내기</button></div><p class="muted small-text">이 브라우저에만 저장돼요. 코드는 한 번씩만 쓸 수 있어요.</p></section></div>`;
}

// ───────────── 도감과 꾸미기 ─────────────
function bookView(view, g, lv) {
  const sel = MONSTERS[view.foe] && g.book[view.foe] ? view.foe : Object.keys(MONSTERS).find(id => g.book[id]);
  const gear = kind => GEAR.filter(x => x.kind === kind).map(x => { const own = !x.price && !x.need || g.owned.includes(x.id) || (x.need && g.stars[x.need]), on = g.wear[kind] === x.id; return `<li><button class="wear" data-${own ? 'wear' : 'buy'}="${x.id}" aria-pressed="${on}" ${!own && (x.need || g.coins < x.price) ? 'disabled' : ''}><canvas data-hero="${x.id}"></canvas><b>${x.name}</b><small>${on ? '입는 중' : own ? '입기' : x.need ? x.needText : `동전 ${x.price}`}</small></button></li>`; }).join('');
  return `<div class="two wide-left"><div class="stack"><section class="sheet"><h2>몬스터 도감 <small>${Object.keys(MONSTERS).filter(id => g.book[id]).length}/${Object.keys(MONSTERS).length}</small></h2><ul class="book">${Object.entries(MONSTERS).map(([id, m]) => `<li><button data-foepick="${id}" aria-pressed="${id === sel}" ${g.book[id] ? '' : 'disabled'}><canvas data-foe="${id}" data-foe-mood="${g.book[id] ? 'idle' : 'shadow'}"></canvas><b>${g.book[id] ? m.name : '?'}</b></button></li>`).join('')}</ul></section>
      <section class="sheet"><h2>꾸미기 <small>동전 ${g.coins}</small></h2><p class="muted">꾸미기는 모습만 바꿔요. 힘은 운동으로만 세져요.</p><h3>모자</h3><ul class="gear">${gear('hat')}</ul><h3>옷</h3><ul class="gear">${gear('suit')}</ul></section></div>
    <div class="stack">${sel ? `<section class="sheet stagecard"><canvas data-foe="${sel}" data-foe-mood="idle"></canvas><h2>${MONSTERS[sel].name}</h2><p>${MONSTERS[sel].about}</p><p class="muted">${GROUPS[MONSTERS[sel].weak].name} 기술에 약해요. 지금까지 ${g.book[sel]}번 물리쳤어요.</p></section>` : ''}
      <section class="sheet"><h2>기술과 탑</h2><ul class="towers">${Object.entries(GROUPS).map(([k, t]) => `<li><canvas data-tower="${k}"></canvas><div><b>${t.tower}</b><small>${t.how}</small><small>${Object.entries(SKILLS).filter(([, s]) => s.group === k).map(([id, s]) => (s.level <= lv.level ? byId[id].name : `레벨 ${s.level}에 배움`)).filter((v, i, a) => a.indexOf(v) === i).join(', ')}</small></div></li>`).join('')}</ul></section></div></div>`;
}

// ───────────── 끝난 뒤 저장과 결과 ─────────────
/** 결과를 저장하고 화면에 보여 줄 보상을 돌려준다 */
export function settle(res, stage) {
  const prize = res.players.map((p, i) => {
    const accs = p.items.map(x => x.acc).filter(v => v !== null), acc = accs.length ? Math.round(accs.reduce((a, b) => a + b, 0) / accs.length) : 0, wins = res.wins[res.mode === 'duel' ? i : 0];
    return { ...p, acc, xp: xpOf(p.items), points: raidPoints(p.items), wins, stars: res.won && !res.passed && res.mode !== 'duel' ? starsOf({ acc, falls: res.falls[0] }) : 0, hearts: res.hearts[res.mode === 'duel' ? i : 0], falls: res.falls[res.mode === 'duel' ? i : 0] };
  });
  if (res.virtual) return prize;
  for (const [i, p] of prize.entries()) {
    if (!p.items.length || !store.profiles.some(x => x.id === p.id)) continue;
    const before = store.gameOf(p.id), old = levelOf(before.xp).level, had = before.stars[stage.id] ?? 0, open = isOpen(stage, before.stars), pieces = piecesOf(before.stars);
    p.coins = p.items.length * 5 + (open ? Math.max(0, p.stars - had) * 10 : 0);
    store.addSession({ ts: Date.now() + i, name: `디펜스: ${stage.name}`, stage: stage.id, wins: p.wins, total: res.total, active: res.active, kcal: p.id === store.profile.id ? res.kcal : null, items: p.items }, p.id);
    store.play(g => { g.xp += p.xp; g.coins += p.coins; for (const f of p.wins) g.book[f] = (g.book[f] ?? 0) + 1; if (p.stars && open) g.stars[stage.id] = Math.max(had, p.stars); p.level = levelOf(g.xp).level; p.up = p.level > old; p.learned = Object.entries(SKILLS).filter(([, s]) => s.level > old && s.level <= p.level).map(([id, s]) => `${s.name}(${byId[id].name})`); p.piece = piecesOf(g.stars) > pieces; p.all = p.piece && piecesOf(g.stars) === 5; }, p.id);
  }
  return prize;
}
/** 자동 난이도가 다음 목표를 바꿨으면 알려 준다 */
export function nextGoals(p) {
  if (!store.settings.auto) return '';
  const list = [...new Set(p.items.map(i => i.ex))].map(id => ({ id, ...fitAmount(id, store.sessionsOf(p.id)) })).filter(x => x.why);
  return list.length ? `다음 목표: ${list.map(x => `${byId[x.id].name} ${x.from}→${x.amount}${byId[x.id].unit === 'reps' ? '회' : '초'}`).join(', ')}. 기록에 맞춰 바꿨어요.` : '';
}
/** pick: 결과마다 하나. 같은 결과로 만든 코드는 늘 같아서 두 번 더할 수 없다 */
export function codeFor(room, prize, pick) { return makeCode(room, prize.reduce((a, p) => a + p.points, 0), pick); }
export function useCode(text) { const r = store.raid, c = r && readCode(r.room, text); return !c ? '코드를 다시 확인해 주세요. 방 번호가 다르거나 글자가 틀렸어요.' : store.addRaid(c.points, c.key) ? (store.saveFailed ? '더했지만 저장하지 못했어요.' : `힘을 ${c.points}만큼 보탰어요!`) : '이미 넣은 코드예요.'; }

// ───────────── 움직이는 그림 ─────────────
export function paintGame(root, now) {
  const t = calm.matches ? 0 : now / 1000, wear = store.game.wear, list = root.querySelectorAll('canvas[data-hero],canvas[data-foe],canvas[data-scene],canvas[data-pieces],canvas[data-tower]');
  for (const cv of list) {
    const r = cv.getBoundingClientRect(); if (!r.width || r.bottom < 0 || r.top > innerHeight) continue;
    const [c, w, h, d] = fit(cv), s = cv.dataset; c.clearRect(0, 0, w, h);
    if (s.scene) drawScene(c, s.scene, w, h, t, 0);
    if (s.foe) drawMonster(c, s.foe, { x: w / 2, y: h * (s.scene ? 0.9 : 0.94), size: Math.min(h * (s.scene ? 0.72 : 0.78), w / (s.foe === 'whale' ? 2 : 1.7)), t, mood: s.foeMood });
    if (s.pieces) drawPieces(c, w / 2, h - 6 * d, Math.min(w / 2 - 8 * d, h - 14 * d), +s.pieces, {});
    if (s.tower) drawTower(c, s.tower, w / 2, h * 0.97, h * 0.8, { level: 1, t });
    if ('hero' in s) {
      const item = s.hero, hat = item.startsWith('hat') ? item : wear.hat, suit = SUITS[item.startsWith('suit') ? item : wear.suit] ?? SUITS['suit-blue'], j = solve(item ? { hip: [0, -0.515], arm: [18, 8], leg: [4, 2] } : poseAt({ frames: [[1.2, 0.6, { hip: [0, -0.515], arm: [14, 8], leg: [3, 2] }], [0.4, 0.6, { hip: [0, -0.515], armL: [14, 8], armR: [120, 170], leg: [3, 2] }]] }, t, 'front'), 'front');
      const o = drawFigure(c, j, { x: 0, y: 0, w, h }, suit, { bounds: hat === item ? { x0: -0.2, x1: 0.2, y0: -1.2, y1: -0.74 } : { x0: -0.36, x1: 0.36, y0: -1.16, y1: 0.04 } }); drawHat(c, hat, ...o.X(j.head), 0.065 * o.s, 0);
    }
  }
  return list.length;
}
