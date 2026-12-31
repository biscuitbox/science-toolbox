// 싸움과 싸움 사이: 결과, 다음 성 고르기, 성 안(지도·퀘스트·꾸미기·오늘 기록·소리). 카메라를 켠 채 게임 화면 안에서 손으로 고른다.
//  화면은 defense.js의 T.ask()가 그리고, 여기에는 무엇을 보여 주고 고르면 어떻게 되는지만 적는다.
import { store, today } from '../store.js';
import { byId } from '../exercises.js';
import { esc, icon, josa, minutesText } from '../ui.js';
import { play, tune } from '../sound.js';
import { sync } from '../music.js';
import { say, hush } from '../voice.js';
import { AREAS, STAGES, MONSTERS, SKILLS, GEAR, STORY, WEEKLY } from './data.js';
import { levelOf, isOpen, piecesOf, questsOf, dayOf, weekOf } from './rules.js';
import { starRow, nowStage, minutesOf, foesOf, nextGoals, codeFor } from './view.js';
import { art, glyph } from './menu.js';

const BACK = { value: 'back', title: '돌아가기', art: icon('close'), tone: 'back' };
const TIRED = 2400;                       // 하루에 이만큼(초) 넘게 움직였으면 저절로 이어 가지 않는다
const tired = (ids = [store.profile.id]) => ids.some(id => dayOf(today(), store.sessionsOf(id)).total > TIRED);
const amount = it => { const each = byId[it.ex].sides === 'each'; return it.reps !== null ? `${it.reps}/${it.goal}회` : `${each ? Math.round(it.secs / 2) : it.secs}/${it.goal}초${each ? '씩' : ''}`; };

// ───────────── 결과 ─────────────
/** 한 단계가 끝난 뒤. 돌려주는 값: { stage } | 'lobby' | null(게임 끝내기) */
export async function after(T, { res, stage, prize }) {
  const me = prize[0], many = prize.length > 1, next = STAGES[STAGES.indexOf(stage) + 1], ready = res.won && next && (res.virtual || isOpen(next, store.game.stars)), rest = tired(prize.map(p => p.id)), points = prize.reduce((a, p) => a + p.points, 0);
  let given = false, first = true, note = '';
  if (me.all) await ending(T);
  for (;;) {
    const auto = first && ready && !rest && !res.virtual, title = heading(res, prize);
    const cards = [
      ...(ready ? [{ value: 'next', title: '다음 성으로', sub: `<span class="hm-left"></span>${next.name}`, art: art(`data-scene="${next.area}" data-foe="${foesOf(next).at(-1)}" data-foe-mood="shadow"`), tone: 'main' }] : []),
      { value: 'again', title: res.won ? '한 번 더' : '다시 도전', sub: stage.name, art: icon('play'), tone: ready ? '' : 'main' },
      ...(!res.virtual && points && !given ? [{ value: 'give', title: '힘 보태기', sub: `우리 반에 ${points}`, art: icon('person') }] : []),
      { value: 'lobby', title: '성 안으로', sub: '지도, 꾸미기', art: icon('game') },
      { value: 'quit', title: '오늘은 끝', sub: '카메라 끄기', art: icon('close'), slow: true, tone: 'back' },
    ];
    if (rest) cards.unshift(cards.pop());
    const stars = me.stars ? ` 별 ${me.stars}개.` : '', learned = me.learned?.length ? ` 새 기술, ${me.learned.join(', ')}.` : '';
    const v = await T.ask({
      kind: 'result', title: `${title}${res.won && res.mode !== 'duel' ? `<span class="bigstars">${starRow(me.stars)}</span>` : ''}`, body: summary(res, prize, note, first), cards,
      text: rest ? '오늘은 40분 넘게 움직였어요. 푹 쉬어도 좋아요' : auto ? '곧 다음 성으로 가요. 쉬려면 손을 들어요' : '한 손을 들어 골라요', opening: first ? [2.4, res.won ? '정말 잘했어요' : '한 만큼 적어 뒀어요'] : null,
      voice: first ? `${title.replace(/<[^>]+>/g, '')}.${stars}${learned} ${rest ? '오늘은 40분 넘게 움직였어요. 푹 쉬어도 좋아요.' : auto ? `다음은 ${josa(next.name, '이에요', '예요')}. 쉬려면 손을 들어요.` : '한 손을 들어 골라요.'}` : null,
      timer: auto ? { seconds: 12, value: 'next', wait: 3 } : null, sound: first && me.coins ? 'coin' : null, many,
    });
    first = false;
    if (v === 'next') return { stage: next };
    if (v === 'again') return { stage };
    if (v === 'give') {
      if (store.raid) { store.addRaid(points); play('coin'); given = true; note = `${esc(store.raid.name)}에 힘을 ${points}만큼 보탰어요.`; }
      else if (await classCode(T, prize)) given = true;
    } else return v === 'quit' ? null : v;
  }
}
function heading(res, prize) {
  if (!res.won) return '여기까지 잘했어요';
  if (res.mode !== 'duel') return '성을 지켰어요!';
  if (res.players.some(p => p.left || !p.items.length)) return '끝까지 성을 지켰어요';
  const [a, b] = prize.map(p => p.hearts - p.falls * 5 + p.acc / 1000);
  return Math.abs(a - b) < 0.02 ? '둘 다 멋지게 지켰어요' : `${esc(prize[a > b ? 0 : 1].name)}의 성문이 더 튼튼했어요`;
}
function summary(res, prize, note, fresh) {
  const me = prize[0], many = prize.length > 1, who = p => (many ? `${esc(p.name)} ` : '');
  const facts = res.virtual ? '<p class="hm-note">체험이라 기록하지 않았어요.</p>' : `<div class="hm-facts">${prize.filter(p => p.coins !== undefined).map(p => `<div><span>${who(p)}경험치</span><b>+${p.xp}</b><small>레벨 ${p.level}${p.up ? ' 달성!' : ''}</small></div><div><span>${who(p)}동전</span><b>+${p.coins}</b><small>모두 ${store.gameOf(p.id).coins}</small></div>`).join('')}
    ${me.learned?.length ? `<div class="wide"><span>새 기술</span><b class="text">${me.learned.join(', ')}</b></div>` : ''}${me.piece ? `<div class="wide">${art(`data-pieces="${piecesOf(store.game.stars)}"`)}<b class="text">각도기 조각을<br>되찾았어요!</b></div>` : ''}<div><span>움직인 시간</span><b>${minutesText(res.active)}</b><small>모두 ${minutesText(res.total)}</small></div></div>`;
  const rows = prize.flatMap(p => p.items.map((it, i) => `<li><b>${many ? who(p) : `<small>${p.marks?.[i] ?? ''}</small> `}${byId[it.ex].name}</b><span>${amount(it)}</span><em>${it.acc === null ? '' : `<small>정확도</small> ${it.acc}%`}</em></li>`));
  const why = res.won && res.passed ? '건너뛴 물결은 지원군이 막아서 별은 받지 못했어요.' : res.won && !many && !res.virtual && me.stars < 3 ? `별 하나 더: ${me.acc < 80 ? '정확도 80%를 넘겨요' : '성문이 열리지 않게 지켜요'}` : '';
  return `<div class="hm-result ${fresh ? 'fresh' : ''}">${facts}<ul class="hm-rows">${rows.slice(-8).join('')}</ul>${[note, why, res.virtual ? '' : nextGoals(me)].filter(Boolean).slice(0, 2).map(t => `<p class="hm-note">${t}</p>`).join('')}</div>`;
}
/** 다른 컴퓨터에 있는 우리 반에 보탤 코드. 방 번호를 손으로 맞춘다 */
async function classCode(T, prize) {
  let room = 50;
  const spec = () => ({ title: `방 번호 <span class="hm-big">${room}</span>`, body: '<p class="hm-note">선생님 화면에 나온 방 번호로 맞춰요.</p>' });
  const v = await T.ask({ kind: 'grid', ...spec(), cards: [[-10, '10 빼기'], [10, '10 더하기'], [-1, '1 빼기'], [1, '1 더하기']].map(([n, title]) => ({ value: n, title, art: glyph(n > 0 ? '+' : '−'), again: true })).concat({ value: 'ok', title: '코드 만들기', art: icon('check'), tone: 'main' }, BACK), text: '방 번호를 맞춰요', onpick: (n, k, menu) => { if (k.again) { room = 10 + ((room - 10 + n + 90) % 90); menu.update(spec()); } } });
  if (v !== 'ok') return false;
  const code = codeFor(room, prize, Math.floor(Math.random() * 80000));
  await T.ask({ kind: 'code', title: '우리 반 코드', body: `<p class="hm-code">${code}</p><p class="hm-note">이 여덟 글자를 선생님 화면에 넣어요. 이름은 들어 있지 않아요.</p>`, cards: [{ ...BACK, title: '다 적었어요', art: icon('check'), tone: 'main' }], text: '코드를 선생님 화면에 넣어요' });
  return true;
}
async function ending(T) {
  await T.ask({ kind: 'story', title: '각도기가 다시 180도', body: `${art('data-scene="peak" data-foe="later" data-foe-mood="sleep"')}${STORY.end.map(t => `<p class="hm-note">${t}</p>`).join('')}`, cards: [{ value: 'ok', title: '좋아요', art: icon('check'), tone: 'main' }], text: '한 손을 들어 골라요', voice: STORY.end.join(' ') });
}

// ───────────── 성 안 ─────────────
/** 돌려주는 값: 고른 단계 | null(게임 끝내기). solo: 혼자일 때만 꾸미기와 기록을 보여 준다 */
export async function lobby(T, { solo, virtual }) {
  for (let hello = true; ; hello = false) {
    const g = store.game, lv = levelOf(g.xp), cur = nowStage(g), ready = claims(g).length;
    const cards = [
      { value: 'go', title: '바로 출발', sub: cur.name, art: art(`data-scene="${cur.area}" data-foe="${foesOf(cur).at(-1)}" data-foe-mood="${g.book[foesOf(cur).at(-1)] ? 'idle' : 'shadow'}"`), tone: 'main' },
      { value: 'map', title: '모험 지도', sub: '단계 고르기', art: art(`data-pieces="${piecesOf(g.stars)}"`) },
      ...(solo ? [{ value: 'wear', title: '꾸미기', sub: `동전 ${g.coins}`, art: art('data-hero') }, { value: 'day', title: '퀘스트·기록', sub: ready ? `보상 ${ready}개` : '잠, 물, 식사', art: icon('check') }] : []),
      { value: 'set', title: '소리·난이도', sub: '맞추기', art: icon('gear') },
      { value: 'quit', title: '오늘은 끝', sub: '카메라 끄기', art: icon('close'), slow: true, tone: 'back' },
    ];
    const v = await T.ask({ kind: 'grid', title: `성 안 <small>레벨 ${lv.level} · 동전 ${g.coins}</small>`, cards, text: tired(T.ids) ? '오늘은 40분 넘게 움직였어요. 푹 쉬어도 좋아요' : '한 손을 들어 골라요', voice: hello ? '성 안이에요. 한 손을 들어 카드를 골라요.' : null });
    if (v === 'quit') return null;
    if (v === 'go') return cur;
    if (v === 'map') { const s = await map(T, virtual); if (s) return s; }
    if (v === 'wear') await wear(T);
    if (v === 'day') await day(T);
    if (v === 'set') while ((await settings(T)) === 'fit') await T.fit();
  }
}
async function map(T, virtual) {
  const g = store.game; let area = nowStage(g).areaIndex;
  for (;;) {
    const list = STAGES.filter(s => s.areaIndex === area), can = s => virtual || isOpen(s, g.stars);
    const v = await T.ask({
      kind: 'grid', title: `${AREAS[area].name} <small>${AREAS[area].intro}</small>`, scene: AREAS[area].id, text: '지킬 성을 골라요',
      cards: [...list.map(s => ({ value: s.id, title: s.name, sub: can(s) ? `${g.stars[s.id] ? starRow(g.stars[s.id]) + ' ' : ''}약 ${minutesOf(s)}분` : '앞 단계를 먼저', off: !can(s), art: art(`data-scene="${s.area}" data-foe="${foesOf(s).at(-1)}" data-foe-mood="${g.book[foesOf(s).at(-1)] ? 'idle' : 'shadow'}"`) })), { value: 'area', title: '다른 지역', art: icon('next') }, BACK],
    });
    if (v === 'back') return null;
    if (v !== 'area') return STAGES.find(s => s.id === v);
    const i = await T.ask({ kind: 'grid', title: '어느 지역으로 갈까요?', text: '지역을 골라요', cards: [...AREAS.map((a, k) => ({ value: k, title: a.name, sub: `성 ${STAGES.filter(s => s.areaIndex === k && g.stars[s.id]).length}/4`, off: !can(STAGES[k * 4]), art: art(`data-scene="${a.id}"`) })), BACK] });
    if (i !== 'back') area = i;
  }
}

/** 오늘과 이번 주 퀘스트. view.js의 퀘스트 칸과 같은 이름표(key)를 쓴다 */
const quests = g => {
  const date = today(), d = dayOf(date, store.sessions, store.habit()), w = weekOf(new Date(), store.sessions);
  return [...questsOf(date).map(q => ({ key: `d:${date}:${q.id}`, q, v: q.need(d), coins: 15, when: '오늘' })), ...WEEKLY.map(q => ({ key: `w:${w.key}:${q.id}`, q, v: q.need(w), coins: q.coins, when: '이번 주' }))].map(x => ({ ...x, got: g.claimed.includes(x.key), did: x.v >= x.q.goal }));
};
const claims = g => quests(g).filter(x => x.did && !x.got);
const questRows = g => quests(g).map(x => `<li><b>${x.q.text}</b><span>${x.when}</span><em>${x.got ? '받음' : x.did ? '다 했어요' : `${x.v}/${x.q.goal}`}</em></li>`).join('');
async function day(T) {
  const view = () => {
    const g = store.game, h = store.habit(), n = claims(g).length;
    return { title: '퀘스트와 오늘 기록', body: `<ul class="hm-rows">${questRows(g)}</ul>`, cards: [
      { value: 'claim', title: n ? `보상 ${n}개 받기` : '받을 보상 없음', art: icon('check'), off: !n, again: true, tone: n ? 'main' : '' },
      { value: 'water', title: '마신 물', sub: '적기', art: glyph(`${h?.water ?? 0}잔`) }, { value: 'sleep', title: '잔 시간', sub: '적기', art: glyph(h?.sleep == null ? '—' : `${h.sleep}시간`) }, { value: 'meal', title: '식사', sub: '아침, 점심, 저녁', art: glyph(`${Object.values(h?.meals ?? {}).filter(m => m !== null).length}/3`) }, BACK] };
  };
  for (;;) {
    const v = await T.ask({ kind: 'grid', ...view(), text: '한 손을 들어 골라요', onpick: (x, k, menu) => {
      if (x !== 'claim') return;
      const list = claims(store.game); store.play(g => { for (const c of list) { g.claimed.push(c.key); g.coins += c.coins; g.xp += 10; } }); play('coin'); say(`동전 ${list.reduce((a, c) => a + c.coins, 0)}개를 받았어요.`); menu.update(view());
    } });
    if (v === 'back') return;
    if (v === 'meal') await meals(T); else await count(T, v);
  }
}
/** −, +로 숫자 적기. 붙들고 있으면 계속 바뀐다 */
async function count(T, kind) {
  const [name, unit, step, most, start] = { water: ['오늘 마신 물', '잔', 1, 30, 0], sleep: ['어젯밤 잔 시간', '시간', 0.5, 24, 8] }[kind], now = () => store.habit()?.[kind];
  const view = () => ({ title: `${name} <span class="hm-big">${now() ?? '—'}</span> ${unit}` });
  await T.ask({ kind: 'grid', ...view(), cards: [{ value: -step, title: '빼기', art: glyph('−'), again: true }, { value: step, title: '더하기', art: glyph('+'), again: true }, { ...BACK, title: '다 했어요', art: icon('check'), tone: 'main' }], text: '들고 있으면 계속 바뀌어요', onpick: (d, k, menu) => { if (!k.again) return; store.setHabit({ [kind]: now() == null ? (kind === 'sleep' ? start : Math.max(0, d)) : Math.min(most, Math.max(0, now() + d)) }); menu.update(view()); } });
}
async function meals(T) {
  const kinds = ['거름', '간단히', '골고루'], view = () => ({ cards: [...Object.entries({ b: '아침', l: '점심', d: '저녁' }).map(([k, n]) => ({ value: k, title: n, art: glyph(kinds[store.habit()?.meals[k]] ?? '—'), again: true })), { ...BACK, title: '다 했어요', art: icon('check'), tone: 'main' }] });
  await T.ask({ kind: 'grid', title: '오늘 식사 <small>고를 때마다 바뀌어요</small>', ...view(), text: '고를 때마다 바뀌어요', onpick: (m, k, menu) => { if (!k.again) return; const v = store.habit()?.meals[m]; store.setHabit({ meals: { [m]: v === 2 ? null : (v ?? -1) + 1 } }); menu.update(view()); } });
}
async function wear(T) {
  let kind = 'hat', page = 0;
  for (;;) {
    const g = store.game, all = GEAR.filter(x => x.kind === kind), pages = Math.ceil(all.length / 4), own = x => (!x.price && !x.need) || g.owned.includes(x.id) || (x.need && g.stars[x.need]);
    const v = await T.ask({ kind: 'grid', title: `꾸미기 <small>${kind === 'hat' ? '모자' : '옷'} · 동전 ${g.coins}</small>`, text: '한 손을 들어 골라요', cards: [
      ...all.slice(page * 4, page * 4 + 4).map(x => ({ value: x, title: x.name, sub: g.wear[kind] === x.id ? '입는 중' : own(x) ? '입기' : x.need ? x.needText : `동전 ${x.price}`, off: !own(x) && (x.need || g.coins < x.price), slow: !own(x), tone: g.wear[kind] === x.id ? 'now' : '', art: art(`data-hero="${x.id}"`) })),
      { value: 'more', title: page + 1 < pages ? '더 보기' : kind === 'hat' ? '옷 보기' : '모자 보기', art: icon('next') }, BACK] });
    if (v === 'back') return;
    if (v === 'more') { if (++page >= pages) { page = 0; kind = kind === 'hat' ? 'suit' : 'hat'; } continue; }
    if (own(v)) store.play(s => { s.wear[kind] = v.id; }); else { store.play(s => { if (s.coins >= v.price) { s.coins -= v.price; s.owned.push(v.id); s.wear[kind] = v.id; } }); play('coin'); }
    T.dress();
  }
}
async function settings(T) {
  const LOUD = ['끔', '작게', '보통', '크게'], LEVELS = { easy: '쉬움', normal: '보통', hard: '어려움' }, turn = (list, v) => list[(list.indexOf(v) + 1) % list.length];
  const view = () => { const s = store.settings, off = s.muted; return { cards: [
    { value: 'volume', title: '배경음악', sub: off ? '소리 꺼짐' : LOUD[s.volume], art: icon('sound'), again: true }, { value: 'effects', title: '효과음', sub: off ? '소리 꺼짐' : LOUD[s.effects], art: icon('sound'), again: true },
    { value: 'voice', title: '음성 안내', sub: off ? '소리 꺼짐' : s.voice ? '켬' : '끔', art: icon('person'), again: true }, { value: 'level', title: '동작 기준', sub: LEVELS[s.level], art: icon('test'), again: true },
    { value: 'gameRest', title: '쉬는 시간', sub: `${s.gameRest}초`, art: icon('pause'), again: true }, ...(T.fit ? [{ value: 'fit', title: '화면 맞추기', sub: '온몸이 보이게', art: icon('camera') }] : []), BACK] }; };
  return T.ask({ kind: 'grid', title: '소리와 난이도 <small>고를 때마다 바뀌어요</small>', ...view(), text: '고를 때마다 바뀌어요', onpick: (k, card, menu) => {
    if (!card.again) return; const s = store.settings;
    if (s.muted && ['volume', 'effects', 'voice'].includes(k)) store.set('muted', false);          // 꺼 둔 소리는 먼저 켠다
    else store.set(k, k === 'voice' ? !s.voice : k === 'level' ? turn(Object.keys(LEVELS), s.level) : k === 'gameRest' ? turn([10, 15, 20, 30, 45, 60], s.gameRest) : (s[k] + 1) % 4);
    if (k === 'voice' && s.voice) hush(); tune(); sync(); T.sound(); play('rep', { n: 6 }); menu.update(view());
  } });
}
