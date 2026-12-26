/*
 * 초보자 레슨 화면: 레벨 지도 → 단계(설명·건반 찾기·곡) → 시험 → 통과/복습 판단.
 *  - 교육 과정은 js/lessons-data.js, 곡 재생과 판정은 js/app.js(window.pianoApp.lesson)를 쓴다.
 *  - 진도는 학생별로 기록 저장소(js/records.js)의 lessons 에 저장한다.
 *  - 피아노 건반만으로도 진행할 수 있다: 오른쪽 끝 건반 = 누르기, 왼쪽 끝 건반 = 다른 버튼 고르기 ('건반으로 조작하기').
 *  - 시험에서 틀린 음·마디를 모아 두었다가, 떨어지면 그 부분만 모은 맞춤 복습을 만든다.
 */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const { STAGES, LEVELS, buildSong } = window.PianoLessons;
  const app = window.pianoApp;
  const api = app.lesson;
  const S = app.state;
  const store = window.PracticeRecords.store;

  const PART_MIN = 60; // 시험의 각 부분이 넘어야 하는 최소 점수
  const NEAR = 15; // 통과 점수에서 이만큼 안쪽이면 '조금만 더'
  const COLOR = { R: '#4f9dff', L: '#ffa23a' };
  const HAND = { R: '오른손', L: '왼손', right: '오른손', left: '왼손', both: '양손' };
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const name = (p) => api.noteName(p, false, app.settings.labels === 'letter' ? 'letter' : 'solfege');
  const isBlack = (p) => [1, 3, 6, 8, 10].includes(p % 12);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const starText = (n) => [1, 2, 3].map((i) => (i <= n ? '★' : '☆')).join('');
  const isWord = (w) => { const c = w.replace(/["]/g, '').slice(-1).charCodeAt(0); return w + (c >= 0xac00 && (c - 0xac00) % 28 ? '이에요' : '예요'); };

  // ---------------------------------------------------------------- 화면 틀
  const map = document.createElement('div');
  map.id = 'lessonMap';
  map.hidden = true;
  map.setAttribute('role', 'dialog');
  map.setAttribute('aria-label', '피아노 레슨');
  document.body.appendChild(map);

  const bar = document.createElement('div');
  bar.id = 'lessonBar';
  bar.hidden = true;
  document.body.insertBefore(bar, $('stage'));

  const strip = document.createElement('div');
  strip.id = 'lessonStrip';
  strip.hidden = true;
  document.body.insertBefore(strip, $('stage'));

  const keysBar = document.createElement('div');
  keysBar.id = 'lessonKeys';
  keysBar.hidden = true;
  document.body.insertBefore(keysBar, $('statusbar'));

  const card = document.createElement('section');
  card.id = 'lessonCard';
  card.hidden = true;
  card.setAttribute('aria-live', 'polite');
  $('stage').appendChild(card);

  // ---------------------------------------------------------------- 그림
  // 위에서 본 손. hot = 짚어 줄 손가락 번호 (없으면 모두 같은 색)
  function handShapes(hand, hot, ox) {
    const F = { 1: [[70, 172], [24, 128]], 2: [[72, 126], [60, 48]], 3: [[95, 122], [93, 28]], 4: [[118, 124], [126, 40]], 5: [[139, 134], [157, 74]] };
    const flip = hand === 'L';
    const X = (x) => ox + (flip ? 180 - x : x);
    const line = (n, w, c) => `<line x1="${X(F[n][0][0])}" y1="${F[n][0][1]}" x2="${X(F[n][1][0])}" y2="${F[n][1][1]}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
    const palmX = flip ? 180 - 152 : 58;
    const palm = (g, c) => `<rect x="${ox + palmX - g}" y="${112 - g}" width="${94 + g * 2}" height="${92 + g * 2}" rx="${32 + g}" fill="${c}"/>`;
    const ids = [1, 2, 3, 4, 5];
    const dark = '#8a5a3c';
    const skin = '#f2cba6';
    let s = ids.map((n) => line(n, 31, dark)).join('') + palm(3, dark) + ids.map((n) => line(n, 25, skin)).join('') + palm(0, skin);
    if (hot) s += line(hot, 25, COLOR[hand]).replace(/x1="[^"]*" y1="[^"]*"/, () => {
      const [a, b] = F[hot];
      return `x1="${X(a[0] * 0.45 + b[0] * 0.55)}" y1="${a[1] * 0.45 + b[1] * 0.55}"`;
    });
    ids.forEach((n) => {
      const [x, y] = F[n][1];
      if (hot) { if (n === hot) s += `<text x="${X(x)}" y="${y + 7}" class="fig-num">?</text>`; return; }
      s += `<circle cx="${X(x)}" cy="${y}" r="13" fill="${COLOR[hand]}"/><text x="${X(x)}" y="${y + 6.5}" class="fig-num">${n}</text>`;
    });
    return s;
  }

  function handsSvg(which, hot) {
    const both = which === 'RL';
    const w = both ? 390 : 190;
    let s = '';
    if (which !== 'R') s += handShapes('L', hot, 5) + `<text x="95" y="232" class="fig-cap">왼손</text>`;
    if (which !== 'L') s += handShapes('R', hot, both ? 205 : 5) + `<text x="${both ? 295 : 95}" y="232" class="fig-cap">오른손</text>`;
    const label = hot ? HAND[which] + '에서 색칠한 손가락 하나' : '손가락 번호: 엄지 1번부터 새끼손가락 5번까지';
    return `<svg viewBox="0 0 ${w} 242" role="img" aria-label="${label}">${s}</svg>`;
  }

  // 오선 그림. notes = [{ p, label, hot }]
  function staffSvg(clef, notes, aria) {
    const sp = 18;
    const base = clef === 'R' ? 30 : 18;
    const w = Math.max(210, 120 + notes.length * 62);
    const y0 = 142;
    const yOf = (d) => y0 - ((d - base) * sp) / 2;
    let s = `<rect width="${w}" height="212" rx="14" fill="#fffdf6"/>`;
    for (let i = 0; i < 5; i++) s += `<line x1="14" x2="${w - 14}" y1="${y0 - i * sp}" y2="${y0 - i * sp}" stroke="#5a5a66" stroke-width="1.6"/>`;
    s += `<path d="${window.ScoreView.GLYPHS[clef === 'R' ? 'treble' : 'bass']}" transform="translate(20 ${y0}) scale(${sp / 250} ${-sp / 250})" fill="#1b1b22"/>`;
    notes.forEach((n, i) => {
      const d = window.ScoreView.spell(n.p, 0).d;
      const x = notes.length === 1 ? w * 0.63 : 112 + i * 62;
      const y = yOf(d);
      const c = n.hot ? '#d6152f' : '#1b1b22';
      if (d <= base - 2) s += `<line x1="${x - 19}" x2="${x + 19}" y1="${yOf(base - 2)}" y2="${yOf(base - 2)}" stroke="#5a5a66" stroke-width="1.8"/>`;
      const up = d < base + 4;
      s += `<line x1="${x + (up ? 10 : -10)}" x2="${x + (up ? 10 : -10)}" y1="${y}" y2="${y + (up ? -56 : 56)}" stroke="${c}" stroke-width="2.4"/>`;
      s += `<ellipse cx="${x}" cy="${y}" rx="11.5" ry="8.4" transform="rotate(-20 ${x} ${y})" fill="${c}"/>`;
      if (n.label) s += `<text x="${x}" y="200" class="fig-dark">${n.label}</text>`;
    });
    return `<svg viewBox="0 0 ${w} 212" role="img" aria-label="${aria}">${s}</svg>`;
  }

  const noteShape = (x, y, hollow, stem, flag) =>
    `<ellipse cx="${x}" cy="${y}" rx="11" ry="8" transform="rotate(-20 ${x} ${y})" fill="${hollow ? 'none' : '#1b1b22'}" stroke="#1b1b22" stroke-width="3"/>` +
    (stem ? `<line x1="${x + 10}" x2="${x + 10}" y1="${y - 3}" y2="${y - 52}" stroke="#1b1b22" stroke-width="3"/>` : '') +
    (flag ? `<path d="M${x + 10} ${y - 52}q4 14 14 20q8 8 2 24q0 -14 -16 -20z" fill="#1b1b22"/>` : '');

  function beatBlocks(x, y, n, cell) {
    let s = '';
    for (let i = 0; i < 4; i++) {
      const on = Math.max(0, Math.min(1, n - i));
      s += `<rect x="${x + i * cell}" y="${y}" width="${cell - 5}" height="26" rx="6" fill="#ece7d8"/>`;
      if (on > 0) s += `<rect x="${x + i * cell}" y="${y}" width="${(cell - 5) * on}" height="26" rx="6" fill="#2f6fc4"/>`;
    }
    return s;
  }

  function rows(list, aria) {
    const h = list.length * 74 + 16;
    let s = `<rect width="420" height="${h}" rx="14" fill="#fffdf6"/>`;
    list.forEach((r, i) => {
      const y = 8 + i * 74;
      s += r.sym(48, y + 58) + `<text x="92" y="${y + 47}" class="fig-dark left">${r.text}</text>` + beatBlocks(226, y + 27, r.beats, 46);
    });
    return `<svg viewBox="0 0 420 ${h}" role="img" aria-label="${aria}">${s}</svg>`;
  }

  const restGlyph = (g) => (x, y) => `<path d="${window.ScoreView.GLYPHS[g]}" transform="translate(${x - 11} ${y + 6}) scale(.07 -.07)" fill="#1b1b22"/>`;

  const FIGS = {
    hands: () => handsSvg('RL'),
    handR: () => handsSvg('R'),
    handL: () => handsSvg('L'),
    staffR: () => staffSvg('R', [60, 62, 64, 65, 67].map((p) => ({ p, label: name(p) })), '높은음자리표 오선 위의 도, 레, 미, 파, 솔'),
    staffL: () => staffSvg('L', [48, 50, 52, 53, 55].map((p) => ({ p, label: name(p) })), '낮은음자리표 오선 위의 도, 레, 미, 파, 솔'),
    values: () => rows([
      { sym: (x, y) => noteShape(x, y, false, true), text: '4분음표 · 1박', beats: 1 },
      { sym: (x, y) => noteShape(x, y, true, true), text: '2분음표 · 2박', beats: 2 },
      { sym: (x, y) => noteShape(x, y - 14, true, false), text: '온음표 · 4박', beats: 4 },
    ], '4분음표는 1박, 2분음표는 2박, 온음표는 4박'),
    rests: () => rows([
      { sym: restGlyph('rest4'), text: '4분쉼표 · 1박', beats: 1 },
      { sym: (x, y) => `<line x1="${x - 20}" x2="${x + 20}" y1="${y - 14}" y2="${y - 14}" stroke="#1b1b22" stroke-width="2"/><rect x="${x - 11}" y="${y - 23}" width="22" height="9" fill="#1b1b22"/>`, text: '2분쉼표 · 2박', beats: 2 },
      { sym: (x, y) => `<line x1="${x - 20}" x2="${x + 20}" y1="${y - 23}" y2="${y - 23}" stroke="#1b1b22" stroke-width="2"/><rect x="${x - 11}" y="${y - 23}" width="22" height="9" fill="#1b1b22"/>`, text: '온쉼표 · 4박', beats: 4 },
    ], '4분쉼표는 1박, 2분쉼표는 2박, 온쉼표는 4박을 쉰다'),
    eighths: () => rows([
      { sym: (x, y) => noteShape(x, y, false, true, true), text: '8분음표 · 반 박', beats: 0.5 },
      { sym: (x, y) => noteShape(x - 14, y, false, true) + noteShape(x + 14, y, false, true) + `<rect x="${x - 5.5}" y="${y - 55}" width="31" height="8" fill="#1b1b22"/>`, text: '두 개 · 1박', beats: 1 },
      { sym: (x, y) => noteShape(x, y, false, true) + `<circle cx="${x + 20}" cy="${y - 3}" r="3.6" fill="#1b1b22"/>`, text: '점4분 · 1박 반', beats: 1.5 },
    ], '8분음표는 반 박, 두 개가 모이면 1박, 점4분음표는 1박 반'),
    posture: () => {
      const limb = (d, w, c) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
      return `<svg viewBox="0 0 420 300" role="img" aria-label="옆에서 본 바른 자세: 허리를 펴고 팔꿈치와 손목이 건반 높이와 비슷하다">
        <line x1="10" x2="410" y1="284" y2="284" stroke="#46506a" stroke-width="4" stroke-linecap="round"/>
        <rect x="300" y="60" width="96" height="222" rx="8" fill="#56607d"/><rect x="252" y="158" width="60" height="26" rx="4" fill="#56607d"/>
        <rect x="246" y="148" width="58" height="11" rx="3" fill="#fbfbf7"/><rect x="270" y="142" width="30" height="7" rx="2" fill="#0b0d13"/>
        <rect x="262" y="184" width="10" height="98" fill="#454e68"/>
        <rect x="70" y="204" width="86" height="14" rx="6" fill="#6b4a34"/><rect x="80" y="216" width="9" height="66" fill="#4e3626"/><rect x="137" y="216" width="9" height="66" fill="#4e3626"/>
        ${limb('M140 190L212 194L206 272L228 274', 25, '#3c4a72')}
        ${limb('M138 188L140 104', 40, '#5b8def')}
        <circle cx="146" cy="56" r="26" fill="#f2cba6"/><path d="M120 56a27 27 0 0 1 48 -17q-16 6 -24 6q-4 18 -12 24q-10 -2 -12 -13z" fill="#3a2c28"/>
        ${limb('M142 106L152 150', 18, '#4474cf')}${limb('M152 150L236 143', 15, '#4474cf')}${limb('M238 142q10 -4 20 5', 12, '#f2cba6')}
        <line x1="112" x2="112" y1="30" y2="198" stroke="#3ddc97" stroke-width="3" stroke-dasharray="7 7"/>
        <line x1="172" x2="298" y1="132" y2="132" stroke="#3ddc97" stroke-width="3" stroke-dasharray="7 7"/>
        <text x="104" y="24" class="fig-tip">허리 곧게</text><text x="236" y="121" class="fig-tip">팔 = 건반 높이</text>
        <text x="113" y="250" class="fig-tip" style="paint-order:stroke;stroke:#101218;stroke-width:7px">의자 앞쪽에</text></svg>`;
    },
    handshape: () => {
      const L = (d, w, c) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
      const keys = (y, x = 150) => `<rect x="${x}" y="${y}" width="${400 - x}" height="20" rx="4" fill="#fbfbf7"/><rect x="${x}" y="${y + 20}" width="${400 - x}" height="8" fill="#262b3a"/>`;
      return `<svg viewBox="0 0 420 300" role="img" aria-label="위: 손가락을 둥글게 세운 좋은 손 모양. 아래: 손목이 꺼지고 손가락이 납작한 손 모양">
        ${keys(112)}
        <ellipse cx="258" cy="92" rx="24" ry="18" fill="#fff4d6" stroke="#d9c58d" stroke-width="2" stroke-dasharray="4 4"/>
        ${L('M20 78L150 76', 30, '#5b8def')}${L('M160 74Q206 54 246 58', 26, '#f2cba6')}${L('M246 58Q296 58 304 104', 17, '#f2cba6')}${L('M196 74Q222 84 236 105', 14, '#e3b48c')}
        <circle cx="386" cy="42" r="20" fill="#3ddc97"/><path d="M377 42l7 8l12 -15" fill="none" stroke="#0c2a1d" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
        <text x="180" y="28" class="fig-tip">둥글게, 손끝으로</text>
        <line x1="10" x2="410" y1="156" y2="156" stroke="#2f3446" stroke-width="2"/>
        ${keys(248, 190)}
        ${L('M20 236L140 262', 30, '#5b8def')}${L('M146 262Q190 234 232 226', 26, '#f2cba6')}${L('M232 226L322 240', 17, '#f2cba6')}
        <circle cx="386" cy="188" r="20" fill="#ff5d5d"/><path d="M378 180l16 16m0 -16l-16 16" stroke="#3a0d0d" stroke-width="5" stroke-linecap="round"/>
        <text x="180" y="186" class="fig-tip" style="fill:#ffb3b3">손목이 꺼지고 납작해요</text></svg>`;
    },
  };

  // ---------------------------------------------------------------- 진도
  const progress = () => { const s = store.current(); return store.lessonsOf(s ? s.id : null); };
  const levelInfo = (p, lv) => p.levels[lv.id] || (p.levels[lv.id] = { step: 0, best: 0, stars: 0, passedAt: null, tries: 0, fails: 0 });
  const unlocked = (p, i) => !!(p.unlockAll || i === 0 || (p.levels[LEVELS[i].id] || {}).passedAt || (p.levels[LEVELS[i - 1].id] || {}).passedAt);
  const nextIndex = (p) => LEVELS.findIndex((lv) => !(p.levels[lv.id] || {}).passedAt);

  function summary(studentId) {
    const p = store.lessonsOf(studentId);
    const passed = LEVELS.filter((lv) => (p.levels[lv.id] || {}).passedAt);
    const stars = passed.reduce((s, lv) => s + (p.levels[lv.id].stars || 0), 0);
    const i = nextIndex(p);
    const tried = LEVELS.some((lv) => { const x = p.levels[lv.id]; return x && (x.passedAt || x.tries || x.step); });
    return { tried, text: `🎓 레슨 ${passed.length}/${LEVELS.length} 통과 · ⭐ ${stars}개 · ` + (i < 0 ? '모든 레벨을 마쳤어요' : `지금은 레벨 ${i + 1} ${LEVELS[i].title}`) };
  }

  // ---------------------------------------------------------------- 레벨 지도
  function renderMap() {
    const p = progress();
    const cur = store.current();
    const ni = nextIndex(p);
    const lv = ni >= 0 ? LEVELS[ni] : null;
    const li = lv ? p.levels[lv.id] || {} : {};
    const passed = LEVELS.filter((l) => (p.levels[l.id] || {}).passedAt).length;
    const options = ['<option value="">손님</option>']
      .concat(store.students().map((s) => `<option value="${esc(s.id)}"${cur && cur.id === s.id ? ' selected' : ''}>${esc(s.name)}</option>`))
      .concat('<option value="__add">➕ 학생 추가…</option>').join('');
    let html = `
      <div class="lm-in">
        <header class="lm-head">
          <div><h1>피아노 레슨</h1><p>앉는 자세부터 양손 연주까지, 한 레벨씩 올라가요.</p></div>
          <label class="lm-who">배우는 사람 <select data-lm="who">${options}</select></label>
          <button data-lm="close">자유 연습으로 ✕</button>
        </header>
        <section class="lm-next">
          <div class="lm-meter" role="img" aria-label="${LEVELS.length}개 레벨 중 ${passed}개 통과">${LEVELS.map((l) => `<i class="${(p.levels[l.id] || {}).passedAt ? 'done' : l === lv ? 'now' : ''}"></i>`).join('')}</div>`;
    if (lv) {
      const reached = Math.min(li.step || 0, lv.steps.length);
      html += `<div class="lm-next-row"><div><p class="lm-kicker">${reached ? '이어서 할 레슨' : passed ? '다음 레슨' : '첫 레슨'} · 레벨 ${ni + 1}</p><h2>${lv.title}</h2><p>${lv.goal}</p></div>
        <button class="primary big" data-go="${ni}">${reached >= lv.steps.length ? '시험 보기' : reached ? '이어서 하기' : '시작하기'}</button></div>`;
    } else {
      html += `<div class="lm-next-row"><div><p class="lm-kicker">졸업</p><h2>모든 레벨을 통과했어요!</h2><p>이제 자유 연습에서 좋아하는 곡에 도전해 보세요.</p></div><button class="primary big" data-lm="cert">수료증 보기</button></div>`;
    }
    html += '</section>';
    STAGES.forEach((stage, si) => {
      html += `<section class="lm-stage"><h3>${stage}</h3><ol>`;
      LEVELS.forEach((l, i) => {
        if (l.stage !== si) return;
        const x = p.levels[l.id] || {};
        const open = unlocked(p, i);
        const st = x.passedAt ? 'passed' : !open ? 'locked' : i === ni ? 'now' : 'open';
        const status = x.passedAt ? `<span class="lm-stars" aria-label="별 ${x.stars}개">${starText(x.stars)}</span> 최고 ${x.best}점`
          : !open ? '🔒 앞 레벨을 통과하면 열려요'
            : x.tries ? `시험 ${x.tries}번 봄 · 최고 ${x.best}점` : `약 ${l.minutes}분`;
        html += `<li class="lm-card ${st}"><span class="lm-no">${i + 1}</span><div class="lm-body"><h4>${l.title}</h4><p>${l.goal}</p><p class="lm-status">${status}</p>`;
        if (open) html += `<div class="lm-acts"><button data-go="${i}" data-from="0">${x.passedAt ? '다시 배우기' : '레슨'}</button><button data-test="${i}">${x.passedAt ? '시험 다시 보기' : '시험만 보기'}</button></div>`;
        html += '</div></li>';
      });
      html += '</ol></section>';
    });
    html += `<footer class="lm-foot">
        <p>프로그램은 <b>어떤 건반을 언제 눌렀는지</b>만 알 수 있어요. 손가락 번호와 자세가 맞는지는 거울을 보거나 선생님과 함께 확인해 주세요.</p>
        <label class="check"><input type="checkbox" data-lm="unlock"${p.unlockAll ? ' checked' : ''}> 잠긴 레벨 모두 열기 (선생님용)</label>
        <button data-lm="reset">이 사람의 레슨 진도 지우기</button>
      </footer></div><div class="lk-map" hidden></div>`;
    map.innerHTML = html;
    refreshKeys();
  }

  function openMap() {
    if (S.rec) { $('recBtn').click(); return; } // 녹음 중이면 녹음부터 마친다
    if (cur) leaveLevel();
    if (S.playing) app.stop();
    renderMap();
    map.hidden = false;
    map.scrollTop = 0;
    armKeys(400);
    refreshKeys();
    const b = map.querySelector('.lm-next .primary');
    if (b) b.focus({ preventScroll: true });
  }

  function closeMap() {
    map.hidden = true;
    refreshKeys();
    $('lessonBtn').focus();
  }

  map.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.go !== undefined) {
      const i = Number(b.dataset.go);
      const x = progress().levels[LEVELS[i].id] || {};
      startLevel(i, b.dataset.from !== undefined ? 0 : Math.min(x.step || 0, LEVELS[i].steps.length));
    } else if (b.dataset.test !== undefined) startLevel(Number(b.dataset.test), LEVELS[Number(b.dataset.test)].steps.length);
    else if (b.dataset.lm === 'close') closeMap();
    else if (b.dataset.lm === 'cert') openCertificate();
    else if (b.dataset.lm === 'reset') {
      const s = store.current();
      if (!window.confirm(`${s ? s.name : '손님'}의 레슨 진도와 별을 모두 지울까요? 되돌릴 수 없어요.`)) return;
      store.resetLessons(s ? s.id : null);
      renderMap();
    }
  });
  map.addEventListener('change', (e) => {
    if (e.target.dataset.lm === 'unlock') {
      progress().unlockAll = e.target.checked;
      store.saveLessons();
      const y = map.scrollTop;
      renderMap();
      map.scrollTop = y;
    } else if (e.target.dataset.lm === 'who') {
      if (e.target.value === '__add') { renderMap(); window.PracticeRecords.openPanel(true); return; }
      window.PracticeRecords.selectStudent(e.target.value || null);
      renderMap();
    }
  });
  window.addEventListener('piano:student', () => { if (!map.hidden) renderMap(); });

  // ---------------------------------------------------------------- 레벨 진행
  let cur = null; // { level, index, kind: 'steps'|'test'|'review', steps, at, results, tempo }
  let step = null; // 지금 단계 { def, type, onNote, song, phase, ... }
  let bigKeys = null; // 건반 크게 보기. null = 화면에 맞춰 자동

  const midiOn = () => S.midiInputCount > 0;
  const isBig = () => (bigKeys === null ? !(midiOn() && window.innerWidth >= 1200) : bigKeys);

  // 화면에 보일 건반 범위와 크기
  function viewSettings() {
    const kh = Math.max(24, app.settings.keyHeight);
    if (!isBig()) return [{ keyHeight: kh }, { range: null }];
    let lo = cur && cur.level.low ? cur.level.low : 48;
    let hi = 72;
    if (window.innerWidth >= 1200) { lo = Math.min(lo, 36); hi = 84; }
    return [{ keyHeight: kh, fitMode: 'fill', widthPct: 100, offsetPct: 0 }, { range: [lo, hi] }];
  }

  function startLevel(index, at) {
    const level = LEVELS[index];
    if (!unlocked(progress(), index)) return;
    map.hidden = true;
    api.enter();
    document.body.classList.add('lesson-on');
    bar.hidden = false;
    S.octave = 4;
    cur = { level, index, kind: 'steps', steps: level.steps, at: 0, results: [], tempo: 1 };
    if (at >= level.steps.length) testIntro(); else go(at);
  }

  function leaveLevel() {
    endStep();
    cur = null;
    api.exit();
    document.body.classList.remove('lesson-on');
    bar.hidden = strip.hidden = card.hidden = true;
    refreshKeys();
  }

  function endStep() {
    if (step && step.timer) clearTimeout(step.timer);
    step = null;
    app.stop();
  }

  function renderBar() {
    const n = cur.steps.length;
    const label = cur.kind === 'test' ? '시험' : cur.kind === 'review' ? '맞춤 복습' : '레슨';
    const dots = cur.steps.map((s, i) => (cur.kind === 'steps'
      ? `<button class="dot${i === cur.at ? ' now' : i < cur.at ? ' done' : ''}" data-dot="${i}" aria-label="${i + 1}단계 ${esc(s.title)}"${i === cur.at ? ' aria-current="step"' : ''}></button>`
      : `<i class="dot${i === cur.at ? ' now' : i < cur.at ? ' done' : ''}"></i>`)).join('');
    const free = cur.kind !== 'test';
    const over = cur.at >= n; // 시험이 끝나 결과를 보는 중
    bar.innerHTML = `
      <button data-lb="map">${cur.kind === 'test' && !over ? '✕ 시험 그만두기' : '← 레슨 목록'}</button>
      <div class="lb-title"><b>레벨 ${cur.index + 1} · ${cur.level.title}</b><span>${over ? '시험 결과' : `${label} ${cur.at + 1}/${n}`}</span></div>
      <div class="lb-dots">${dots}</div>
      <button data-lb="keys" aria-pressed="${isBig()}">${isBig() ? '전체 건반 보기' : '건반 크게 보기'}</button>
      ${free ? `<button data-lb="prev"${cur.at === 0 ? ' disabled' : ''}>이전</button><button data-lb="next">${cur.at >= n - 1 ? '시험 보기' : '다음'}</button>` : ''}`;
  }

  bar.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || !cur) return;
    if (b.dataset.dot !== undefined) go(Number(b.dataset.dot));
    else if (b.dataset.lb === 'map') openMap();
    else if (b.dataset.lb === 'prev') go(cur.at - 1);
    else if (b.dataset.lb === 'next') next();
    else if (b.dataset.lb === 'keys') {
      bigKeys = !isBig();
      const [use, opts] = viewSettings();
      if (bigKeys) Object.assign(app.settings, use); else api.restoreFit();
      S.lesson.range = opts.range;
      S.layout = null;
      renderBar();
    }
  });

  function go(at) {
    cur.at = Math.max(0, at);
    if (cur.kind === 'steps') {
      const x = levelInfo(progress(), cur.level);
      if (cur.at > (x.step || 0)) { x.step = cur.at; store.saveLessons(); }
    }
    runStep(cur.steps[cur.at]);
  }

  // 다음 단계. 마지막이면 시험 안내로
  function next() {
    if (cur.at < cur.steps.length - 1) { go(cur.at + 1); return; }
    if (cur.kind === 'steps') {
      const x = levelInfo(progress(), cur.level);
      x.step = cur.level.steps.length;
      store.saveLessons();
    }
    testIntro();
  }

  function runStep(def) {
    endStep();
    renderBar();
    step = { def, type: def.t };
    armKeys(400);
    card.className = '';
    strip.hidden = true;
    if (def.t === 'play') runPlay(def);
    else {
      const [use, opts] = viewSettings();
      api.keysOnly(Object.assign({ labels: 'none' }, use), opts);
      cardSize(def.t === 'drill' || def.t === 'quiz' || !!def.keys);
      card.hidden = false;
      if (def.t === 'info') runInfo(def);
      else if (def.t === 'check') runCheck(def);
      else if (def.t === 'quiz') runQuiz(def);
      else runDrill(def);
      refreshKeys();
    }
  }

  // 카드가 화면 건반을 가리지 않게 (keys = 건반을 보여 줄 때)
  function cardSize(keys) {
    card.style.bottom = keys ? `max(36px, ${app.settings.keyHeight}%)` : '0';
    card.scrollTop = 0;
  }

  function focusMain() {
    const b = card.querySelector('.primary');
    if (b) b.focus({ preventScroll: true });
  }

  function runInfo(def) {
    if (def.keys) {
      step.base = def.keys.map(([p, text, hand]) => [p, { text: /^\d$/.test(text) ? text : name(p), hand }]);
      showMarks();
      if (def.keys.some((k) => /^\d$/.test(k[1]))) app.settings.labels = api.userLabels();
    }
    card.innerHTML = `<div class="lc-in${def.fig ? '' : ' solo'}${def.keys ? ' withkeys' : ''}">${def.fig ? `<div class="lc-fig">${FIGS[def.fig]()}</div>` : ''}
      <div class="lc-text"><h2>${def.title}</h2>${def.html}<div class="lc-acts"><button class="primary" data-lc="next">${cur.at >= cur.steps.length - 1 ? '시험 보기' : '알겠어요, 다음'}</button></div></div></div>`;
    focusMain();
  }

  function runCheck(def) {
    card.innerHTML = `<div class="lc-in solo"><div class="lc-text"><h2>${def.title}</h2><p>하나씩 해 보고, 됐으면 눌러서 표시해요.</p>
      <div class="lc-checks">${def.items.map((t) => `<label><input type="checkbox"> <span>${t}</span></label>`).join('')}</div>
      <div class="lc-acts"><button class="primary" data-lc="next" disabled>모두 확인했어요</button></div></div></div>`;
  }
  card.addEventListener('change', () => {
    const boxes = Array.from(card.querySelectorAll('.lc-checks input'));
    const b = card.querySelector('[data-lc="next"]');
    if (boxes.length && b) b.disabled = !boxes.every((x) => x.checked);
  });

  const dotsHtml = (total, marks) => `<div class="lc-count" role="img" aria-label="${total}문제 중 ${marks.length}문제 풀었어요">${Array.from({ length: total }, (_, i) => `<i class="${marks[i] === undefined ? (i === marks.length ? 'now' : '') : marks[i] ? 'ok' : 'no'}"></i>`).join('')}</div>`;

  // 손가락 번호 맞히기
  function runQuiz(def) {
    const list = [];
    while (list.length < def.count) {
      const hand = def.hands === 'RL' ? (list.length % 2 ? 'L' : 'R') : def.hands;
      const f = def.focus && Math.random() < 0.6 ? pick(def.focus) : 1 + Math.floor(Math.random() * 5);
      const last = list[list.length - 1];
      if (last && last.f === f) continue;
      list.push({ hand, f });
    }
    Object.assign(step, { list, marks: [], wrong: new Set(), tries: 0, started: performance.now(), onNote: quizNote });
    showQuiz();
  }

  // 손가락을 도 자리에 놓았을 때 그 손가락 아래의 음 (도레미파솔)
  const FIVE = [0, 2, 4, 5, 7];
  const fingerAt = (hand, pc) => { const i = FIVE.indexOf(pc); return i < 0 ? 0 : hand === 'R' ? i + 1 : 5 - i; };

  function showQuiz() {
    const q = step.list[step.marks.length];
    const base = q.hand === 'R' ? 60 : 48;
    S.octave = base / 12 - 1;
    api.setMarks(new Map(FIVE.map((pc) => [base + pc, { text: fingerAt(q.hand, pc), hand: q.hand }])));
    step.tries = 0;
    step.locked = false;
    card.innerHTML = `<div class="lc-in withkeys"><div class="lc-fig">${handsSvg(q.hand, q.f)}</div><div class="lc-text">
      ${dotsHtml(step.def.count, step.marks)}<h2>색칠한 ${HAND[q.hand]} 손가락은 몇 번일까요?</h2>
      <div class="lc-nums">${[1, 2, 3, 4, 5].map((n) => `<button data-num="${n}">${n}</button>`).join('')}</div>
      <p class="lc-msg" role="status">번호 버튼이나, 같은 번호가 적힌 건반을 눌러요.</p></div></div>`;
  }

  function quizNote(pitch) {
    if (step.locked) return;
    const n = fingerAt(step.list[step.marks.length].hand, pitch % 12);
    if (n) answerQuiz(n);
    else say(card.querySelector('.lc-msg'), '번호가 적힌 건반 중에서 골라 눌러요.');
  }

  function answerQuiz(n) {
    if (!step || step.type !== 'quiz' || step.locked) return;
    const q = step.list[step.marks.length];
    const msg = card.querySelector('.lc-msg');
    const btn = card.querySelector(`[data-num="${n}"]`);
    if (btn.disabled) return; // 이미 틀렸던 번호
    if (n === q.f) {
      step.marks.push(step.tries === 0);
      step.locked = true;
      btn.classList.add('ok');
      say(msg, '맞았어요!', 'ok');
      later(step.marks.length >= step.def.count ? finishPrompts : showQuiz, 650);
    } else {
      step.tries++;
      step.wrong.add(q.f);
      btn.classList.add('no');
      btn.disabled = true;
      say(msg, '다시 세어 볼까요? 엄지가 1번이에요.', 'no');
    }
  }

  function say(el, text, cls) {
    el.textContent = text;
    el.className = 'lc-msg ' + (cls || '');
  }

  function later(fn, ms) {
    const mine = step;
    step.timer = setTimeout(() => { if (step === mine) fn(); }, ms);
  }

  // 건반 찾기
  const BLACK = [{ id: 'b2', pcs: [1, 3], text: '검은건반 2개 묶음' }, { id: 'b3', pcs: [6, 8, 10], text: '검은건반 3개 묶음' }];

  function drillList(def) {
    if (def.kind === 'black') {
      let list;
      do list = Array.from({ length: def.count }, () => pick(BLACK)); while (new Set(list).size < 2);
      return list;
    }
    if (def.pool.length === 1) return Array(def.count).fill(def.pool[0]);
    const list = [];
    let bag = [];
    while (list.length < def.count) {
      if (!bag.length) bag = def.pool.concat(def.focus || []);
      const ok = bag.filter((p) => p !== list[list.length - 1]);
      if (!ok.length) { bag = []; continue; }
      const p = pick(ok);
      bag.splice(bag.indexOf(p), 1);
      list.push(p);
    }
    return list;
  }

  function runDrill(def) {
    Object.assign(step, { list: drillList(def), marks: [], wrong: new Map(), tries: 0, used: new Set(), started: performance.now(), onNote: drillNote });
    S.octave = def.pool && def.pool[0] < 60 ? 3 : 4;
    showDrill();
  }

  const handOf = (def) => (def.clef || (def.pool && def.pool[0] < 60 ? 'L' : 'R'));

  function showDrill() {
    const { def } = step;
    const q = step.list[step.marks.length];
    step.tries = 0;
    step.locked = false;
    let big;
    let ask;
    if (def.kind === 'black') { big = `<div class="lc-prompt small">${q.text}</div>`; ask = '묶음 안의 건반을 아무거나 하나 눌러요.'; }
    else if (def.kind === 'staff') { big = `<div class="lc-fig staff">${staffSvg(def.clef, [{ p: q, hot: true }], '악보의 음표 하나')}</div>`; ask = `이 음을 ${HAND[def.clef]}으로 눌러요.`; }
    else if (def.kind === 'finger') {
      const h = handOf(def);
      const f = h === 'R' ? { 60: 1, 62: 2, 64: 3, 65: 4, 67: 5 }[q] : { 48: 5, 50: 4, 52: 3, 53: 2, 55: 1 }[q];
      big = `<div class="lc-prompt" style="color:${COLOR[h]}">${f}번</div>`;
      ask = `${HAND[h]}을 도 자리에 놓고 ${f}번 손가락으로 눌러요.`;
    } else { big = `<div class="lc-prompt">${name(q)}</div>`; ask = def.spread ? `아직 누르지 않은 "${name(q)}"를 찾아 눌러요.` : `"${name(q)}" 건반을 찾아 눌러요.`; }
    card.innerHTML = `<div class="lc-in drill">${dotsHtml(def.count, step.marks)}${def.title ? `<h2 class="lc-small">${def.title}</h2>` : ''}${big}<p class="lc-ask">${ask}</p><p class="lc-msg" role="status">&nbsp;</p></div>`;
    api.setMarks(null);
    if (def.show && (def.spread || step.marks.length < def.count / 2)) hint();
  }

  // 정답 건반 짚어 주기
  function hint() {
    const { def } = step;
    const q = step.list[step.marks.length];
    const marks = new Map();
    const [lo, hi] = S.layout ? [S.layout.lo, S.layout.hi] : [21, 108];
    if (def.kind === 'black') for (let p = lo; p <= hi; p++) { if (q.pcs.includes(p % 12)) marks.set(p, { text: '', hand: 'R' }); }
    else if (def.any) for (let p = lo; p <= hi; p++) { if (p % 12 === q % 12 && !(def.spread && step.used.has(p))) marks.set(p, { text: name(p), hand: 'R' }); }
    else marks.set(q, { text: name(q), hand: handOf(def) });
    api.setMarks(marks);
  }

  function drillNote(pitch) {
    if (step.locked) return;
    const { def } = step;
    const q = step.list[step.marks.length];
    const msg = card.querySelector('.lc-msg');
    const pc = pitch % 12;
    const right = def.kind === 'black' ? q.pcs.includes(pc) : def.any ? pc === q % 12 : pitch === q;
    if (right && def.spread && step.used.has(pitch)) { say(msg, '방금 누른 곳이에요. 다른 곳도 찾아봐요.'); return; }
    if (!right && !def.any && def.kind !== 'black' && pc === q % 12) { // 이름은 맞고 옥타브만 다르면 틀린 것으로 세지 않는다
      api.markPressed(pitch, null);
      say(msg, pitch < q ? '이름은 맞아요! 한 옥타브 위(오른쪽)를 눌러 봐요.' : '이름은 맞아요! 한 옥타브 아래(왼쪽)를 눌러 봐요.');
      hint();
      return;
    }
    api.markPressed(pitch, right);
    if (right) {
      step.used.add(pitch);
      step.marks.push(step.tries === 0);
      step.locked = true;
      say(msg, '맞았어요!', 'ok');
      card.firstElementChild.classList.add('good');
      later(step.marks.length >= def.count ? finishPrompts : showDrill, 550);
      return;
    }
    step.tries++;
    if (step.tries === 1) {
      const k = def.kind === 'black' ? q.id : q;
      step.wrong.set(k, (step.wrong.get(k) || 0) + 1);
    }
    const what = isBlack(pitch) ? '검은건반' : `"${name(pitch)}"`;
    say(msg, step.tries >= 2 ? `누른 건 ${isWord(what)}. 색칠한 건반을 눌러 봐요.` : `누른 건 ${isWord(what)}. 다시 찾아볼까요?`, 'no');
    if (step.tries >= 2) hint();
  }

  // 손가락·건반 문제 끝
  function finishPrompts() {
    const { def, marks } = step;
    const ok = marks.filter(Boolean).length;
    const score = Math.round((ok / marks.length) * 100);
    const weak = def.t === 'quiz' ? { t: 'quiz', def, fingers: Array.from(step.wrong) } : { t: 'drill', def, items: Array.from(step.wrong.keys()) };
    window.PracticeRecords.add({
      songKey: 'lesson:' + cur.level.id, songTitle: `레슨 ${cur.index + 1} · ${cur.level.title}`, mode: 'lesson',
      hand: def.hands === 'L' || handOf(def) === 'L' ? 'left' : 'right', speed: 1, section: null,
      accuracy: score, hit: ok, miss: 0, wrong: marks.length - ok, seconds: Math.round(Math.min(600, (performance.now() - step.started) / 1000)),
    });
    finishStep({ score, weak, detail: `${marks.length}문제 중 ${ok}문제를 한 번에 맞혔어요.` });
  }

  // ---------------------------------------------------------------- 곡 치기
  const speedText = (v) => Math.round(v * 100) + '%';

  function runPlay(def) {
    card.hidden = true;
    step.song = def.slice ? sliceSong(buildSong(def.song), def.slice[0], def.slice[1]) : buildSong(def.song);
    step.speed = Math.round((def.speed || 1) * (cur.kind === 'test' && def.mode !== 'wait' ? cur.tempo : 1) * 100) / 100;
    step.phase = 'ready';
    loadPlay(def.mode);
    renderStrip();
    const b = strip.querySelector('.primary');
    if (b) b.focus({ preventScroll: true });
  }

  function loadPlay(mode) {
    const { def, song } = step;
    const [use, opts] = viewSettings();
    const reading = def.staff === 'full';
    const beats = mode === 'wait' ? 1 : song.num;
    S.octave = def.hand === 'left' ? 3 : 4;
    api.load({ title: song.title, notes: song.notes, spb: song.spb, num: song.num, key: 'lesson:' + song.id }, Object.assign({
      mode, hand: def.hand, speed: step.speed, staffMode: mode === 'rhythm' && def.staff ? 'split' : def.staff || 'off', lookahead: 4,
      labels: reading && cur.kind === 'test' ? 'none' : api.userLabels(),
    }, use), Object.assign({
      leadIn: beats * song.spb, metronome: mode !== 'wait', fingers: mode !== 'rhythm' && !(reading && cur.kind === 'test'), hideHints: reading,
    }, opts));
    step.wrongRun = 0;
    step.reading = reading;
    step.base = [];
    showMarks();
  }

  const MODE_NOTE = { wait: '맞는 건반을 칠 때까지 기다려요', play: '음악이 멈추지 않고 흘러가요', rhythm: '아무 건반이나 박자에 맞춰 눌러요' };

  function renderStrip() {
    const { def, phase } = step;
    const test = cur.kind === 'test';
    const running = phase === 'run' || phase === 'listen';
    const slow = def.mode !== 'wait' && !test;
    strip.hidden = false;
    strip.innerHTML = `
      <div class="ls-text"><b>${test ? '시험 · ' + esc(step.song.title) : def.title}</b><span>${test ? `${HAND[def.hand]} · ${MODE_NOTE[def.mode]}` : def.text}</span></div>
      <div class="ls-acts">
        ${test ? '' : `<button data-ls="listen">${phase === 'listen' ? '⏹ 그만 듣기' : '👂 <i>먼저</i> 듣기'}</button>`}
        ${slow ? `<span class="ls-speed"><button data-ls="slower" aria-label="느리게"${running ? ' disabled' : ''}>−</button><b><i>빠르기</i> ${speedText(step.speed)}</b><button data-ls="faster" aria-label="빠르게"${running ? ' disabled' : ''}>+</button></span>`
    : def.mode !== 'wait' ? `<b class="ls-fixed">빠르기 ${speedText(step.speed)}</b>` : ''}
        ${test && phase === 'run' ? '' : `<button class="primary" data-ls="start"${phase === 'listen' ? ' disabled' : ''}>${phase === 'run' ? '⏮ 처음부터' : '▶ 시작'}</button>`}
      </div>`;
    refreshKeys();
  }

  strip.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || !step) return;
    const a = b.dataset.ls;
    if (a === 'start') startPlay();
    else if (a === 'listen') {
      if (step.phase === 'listen') { readyPlay(); return; }
      step.phase = 'listen';
      loadPlay('listen');
      renderStrip();
      const mine = step;
      api.start(() => { if (step === mine) readyPlay(); });
    } else if (a === 'slower' || a === 'faster') {
      step.speed = Math.round(Math.max(0.5, Math.min(1.2, step.speed + (a === 'slower' ? -0.1 : 0.1))) * 100) / 100;
      app.settings.speed = step.speed;
      renderStrip();
      const again = strip.querySelector(`[data-ls="${a}"]`);
      again.focus({ preventScroll: true });
      if (midiOn()) setPick(again); // 이어서 여러 번 누를 수 있게
    }
  });

  function readyPlay() {
    step.phase = 'ready';
    loadPlay(step.def.mode);
    renderStrip();
  }

  function startPlay() {
    if (step.phase === 'listen') return;
    step.phase = 'run';
    loadPlay(step.def.mode);
    renderStrip();
    const mine = step;
    api.start((r) => { if (step === mine) playDone(r); });
  }

  // 악보 읽기 단계: 같은 음에서 두 번 틀리면 그때만 건반을 짚어 준다
  function playNote() {
    if (!S.lesson || !step.reading || step.phase !== 'run') return;
    const last = S.lesson.trace[S.lesson.trace.length - 1];
    if (!last) return;
    if (last.hit) step.wrongRun = 0; else if (last.wrong !== undefined) step.wrongRun++;
    S.lesson.hideHints = step.wrongRun < 2;
  }

  function sliceSong(song, from, to) {
    const len = song.num * song.spb;
    const a = from * len;
    const b = (to + 1) * len;
    const notes = song.notes.filter((n) => n.start >= a - 1e-6 && n.start < b - 1e-6).map((n) => Object.assign({}, n, { start: n.start - a, end: n.end - a }));
    return Object.assign({}, song, { notes, title: `${song.title} ${barsText(from, to)}`, bars: to - from + 1 });
  }

  const barsText = (a, b) => (a === b ? `${a + 1}마디` : `${a + 1}~${b + 1}마디`);

  // 끝난 연주에서 약한 마디·음, 빠르고 늦는 버릇을 찾는다
  function analyze(r) {
    const { song, def } = step;
    const len = song.num * song.spb;
    const bars = Array(Math.max(1, song.bars)).fill(0);
    const pitches = new Map();
    const barOf = (t) => Math.max(0, Math.min(bars.length - 1, Math.floor(t / len + 1e-6)));
    const bad = (n) => pitches.set(n.pitch, (pitches.get(n.pitch) || 0) + 1);
    S.song.notes.forEach((n) => { if (n.missed) { bars[barOf(n.start)]++; bad(n); } });
    r.trace.forEach((x) => {
      if (x.hit) return;
      bars[barOf(x.note ? x.note.start : x.t)]++;
      if (x.note) bad(x.note);
    });
    const max = Math.max(...bars);
    let range = null;
    if (max > 0) {
      const at = bars.indexOf(max);
      const right = bars[at + 1] === undefined ? -1 : bars[at + 1];
      const left = at > 0 ? bars[at - 1] : -1;
      range = right >= left ? [at, Math.min(bars.length - 1, at + 1)] : [at - 1, at];
    }
    const dts = r.trace.filter((x) => x.hit && x.dt !== undefined).map((x) => x.dt);
    const mean = dts.length >= 6 ? dts.reduce((s, v) => s + v, 0) / dts.length : 0;
    const timing = def.mode === 'wait' ? '' : mean > 0.07 ? '조금씩 늦게 눌렀어요. 음표가 건반에 닿기 직전에 손을 준비해요.' : mean < -0.07 ? '조금씩 서둘렀어요. 똑딱 소리를 끝까지 듣고 눌러요.' : '';
    const names = def.mode === 'rhythm' ? [] : Array.from(pitches.entries()).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([p]) => name(p));
    if (range && def.slice) range = range.map((v) => v + def.slice[0]);
    return { t: 'play', def, range, names: Array.from(new Set(names)), timing };
  }

  function playDone(r) {
    const weak = analyze(r);
    const s = r.stats;
    const detail = step.def.mode === 'wait' ? `맞힌 음 ${s.hit}개, 잘못 누른 횟수 ${s.wrong}번` : `맞힌 음 ${s.hit}개, 놓친 음 ${s.miss}개, 잘못 누른 횟수 ${s.wrong}번`;
    finishStep({ score: r.accuracy, weak, detail });
  }

  // ---------------------------------------------------------------- 단계 결과
  function resultCard(html, cls) {
    strip.hidden = true;
    card.className = 'result ' + (cls || '');
    card.hidden = false;
    card.innerHTML = `<div class="lc-in solo">${html}</div>`;
    cardSize(false);
    focusMain();
    armKeys(900); // 곡 끝에서 치던 손이 버튼을 누르지 않게 잠깐 쉰다
    refreshKeys();
  }

  function weakText(w) {
    if (w.t === 'quiz') return w.fingers.length ? `${w.fingers.sort().join('번, ')}번 손가락이 헷갈렸어요.` : '';
    if (w.t === 'drill') {
      if (!w.items.length) return '';
      const list = w.items.map((k) => (k === 'b2' ? '검은건반 2개 묶음' : k === 'b3' ? '검은건반 3개 묶음' : name(k)));
      return `${Array.from(new Set(list)).join(', ')} 찾기가 조금 어려웠어요.`;
    }
    const parts = [];
    if (w.range) parts.push(`${barsText(w.range[0], w.range[1])}에서 많이 틀렸어요${w.names.length ? ` (${w.names.join(', ')})` : ''}.`);
    if (w.timing) parts.push(w.timing);
    return parts.join(' ');
  }

  function finishStep(res) {
    if (cur.kind === 'test') { partDone(res); return; }
    const good = res.score >= 80;
    const okay = res.score >= 60;
    const head = good ? '아주 좋아요!' : okay ? '잘하고 있어요' : '한 번 더 해 볼까요?';
    const tip = weakText(res.weak);
    const last = cur.at >= cur.steps.length - 1;
    app.stop();
    resultCard(`<h2>${head}</h2><p class="lc-score">${res.score}<small>점</small></p><p>${res.detail}</p>${tip ? `<p class="lc-tip">${tip}</p>` : ''}
      <div class="lc-acts"><button data-lc="again"${okay ? '' : ' class="primary"'}>한 번 더</button><button data-lc="next"${okay ? ' class="primary"' : ''}>${last ? '시험 보기' : '다음 단계'}</button></div>`);
  }

  // ---------------------------------------------------------------- 시험
  const partName = (d) => (d.t === 'quiz' ? '손가락 번호 맞히기' : d.t === 'drill'
    ? { black: '검은건반 묶음 찾기', name: '건반 이름 찾기', staff: '악보 읽고 건반 누르기', finger: '손가락 번호로 누르기' }[d.kind]
    : `${buildSong(d.song).title} ${d.mode === 'wait' ? '정확히 치기' : d.mode === 'rhythm' ? '박자 맞추기' : '박자에 맞춰 치기'}`);

  function testIntro() {
    endStep();
    const { level } = cur;
    const x = levelInfo(progress(), level);
    cur.kind = 'test';
    cur.steps = level.test.parts;
    cur.at = 0;
    cur.results = [];
    const timed = level.test.parts.some((d) => d.t === 'play' && d.mode !== 'wait');
    cur.tempo = timed ? Math.max(0.7, 1 - 0.1 * (x.fails || 0)) : 1;
    renderBar();
    const [use, opts] = viewSettings();
    api.keysOnly(use, opts);
    resultCard(`<h2>레벨 ${cur.index + 1} 시험</h2><ol class="lc-parts">${level.test.parts.map((d) => `<li>${partName(d)}</li>`).join('')}</ol>
      <p><b>${level.test.pass}점</b> 이상이면 통과예요.${level.test.parts.length > 1 ? ` 두 부분의 평균으로 계산하고, 각 부분도 ${PART_MIN}점을 넘어야 해요.` : ''}</p>
      ${cur.tempo < 1 ? `<p class="lc-tip">이번에는 원래 빠르기의 ${speedText(cur.tempo)}로 천천히 봐요. 별은 2개까지 받고, 통과한 뒤 원래 빠르기로 다시 도전할 수 있어요.</p>` : ''}
      <div class="lc-acts"><button data-lc="lesson">레슨으로 돌아가기</button><button class="primary" data-lc="begin">시험 시작</button></div>`);
  }

  function partDone(res) {
    cur.results.push(res);
    app.stop();
    if (cur.at < cur.steps.length - 1) {
      resultCard(`<h2>첫 부분을 마쳤어요</h2><p class="lc-score">${res.score}<small>점</small></p><p>다음은 <b>${partName(cur.steps[cur.at + 1])}</b>예요.</p>
        <div class="lc-acts"><button class="primary" data-lc="part">다음 부분</button></div>`);
      return;
    }
    judge();
  }

  function judge() {
    const { level, results } = cur;
    const p = progress();
    const x = levelInfo(p, level);
    const score = Math.round(results.reduce((s, r) => s + r.score, 0) / results.length);
    const lowPart = results.some((r) => r.score < PART_MIN);
    const pass = score >= level.test.pass && !lowPart;
    const first = !x.passedAt;
    x.tries++;
    x.best = Math.max(x.best, score);
    let stars = 0;
    if (pass) {
      stars = score >= 95 ? 3 : score >= 88 ? 2 : 1;
      if (cur.tempo < 1) stars = Math.min(2, stars);
      x.stars = Math.max(x.stars, stars);
      x.passedAt = x.passedAt || Date.now();
      x.fails = 0;
      x.step = 0;
    } else x.fails = (x.fails || 0) + 1;
    const saved = store.saveLessons() !== false;
    cur.review = reviewSteps(results);
    const songs = results.filter((r) => r.weak.t === 'play').length;
    const tips = results.map((r) => { const t = weakText(r.weak); return t && r.weak.t === 'play' && songs > 1 ? `${buildSong(r.weak.def.song).title}: ${t}` : t; }).filter(Boolean);
    const tipHtml = tips.length ? `<ul class="lc-tips">${tips.map((t) => `<li>${t}</li>`).join('')}</ul>` : '';
    const parts = results.length > 1 ? `<p>${results.map((r, i) => `<span class="lc-part">${partName(cur.steps[i])} ${r.score}점</span>`).join(' ')}</p>` : '';
    const warn = saved ? '' : '<p class="lc-tip">이 브라우저에 진도를 저장하지 못했어요.</p>';
    cur.at = cur.steps.length;
    renderBar();
    if (pass) {
      const lastLevel = cur.index === LEVELS.length - 1;
      const all = nextIndex(p) < 0;
      const thin = score < 88 && cur.review.length;
      resultCard(`<p class="lc-stars${reduceMotion ? '' : ' pop'}" aria-label="별 ${stars}개">${[1, 2, 3].map((n) => `<span class="${n <= stars ? 'on' : ''}">★</span>`).join('')}</p>
        <h2>레벨 ${cur.index + 1} 통과!</h2><p class="lc-score">${score}<small>점</small></p>${parts}
        <p>${lastLevel ? (all ? '모든 레벨을 마쳤어요. 정말 멋져요!' : '마지막 레벨을 통과했어요!') : first ? `새로 열린 레슨: <b>레벨 ${cur.index + 2} ${LEVELS[cur.index + 1].title}</b>` : '이번에도 통과했어요.'}</p>
        ${thin ? `<p class="lc-verdict">다음으로 넘어가도 좋아요. 시간이 있으면 약한 부분을 한 번 더 연습해요.</p>${tipHtml}` : ''}${warn}
        <div class="lc-acts">${thin ? '<button data-lc="review">약한 부분 연습</button>' : '<button data-lc="map">레슨 목록</button>'}
        ${lastLevel ? (all ? '<button class="primary" data-lc="cert">수료증 받기</button>' : '<button class="primary" data-lc="map">남은 레벨 보기</button>') : '<button class="primary" data-lc="level">다음 레벨로</button>'}</div>`, 'pass');
      return;
    }
    const near = score >= level.test.pass - NEAR;
    const reason = lowPart && score >= level.test.pass ? `한 부분이 ${PART_MIN}점보다 낮았어요.` : `통과까지 ${Math.max(1, level.test.pass - score)}점 남았어요.`;
    const useReview = near && cur.review.length;
    resultCard(`<h2>${near ? '거의 다 왔어요' : '조금만 더 연습해 볼까요?'}</h2><p class="lc-score">${score}<small>점</small></p>${parts}
      <p class="lc-verdict">${reason} ${useReview ? '약한 부분만 연습하고 다시 시험을 봐요.' : '레슨을 처음부터 한 번 더 하면 훨씬 쉬워질 거예요.'}</p>${tipHtml}
      ${x.fails >= 3 ? '<p class="lc-tip">여러 번 도전했네요. 잠깐 쉬었다 하거나 선생님께 손 모양을 봐 달라고 해 보세요.</p>' : ''}${warn}
      <div class="lc-acts">${cur.review.length ? `<button data-lc="review"${useReview ? ' class="primary"' : ''}>약한 부분만 연습</button>` : ''}
      <button data-lc="relearn"${useReview ? '' : ' class="primary"'}>레슨 다시 하기</button><button data-lc="retest">바로 다시 시험</button></div>`, 'fail');
  }

  // 시험에서 틀린 것만 모은 복습
  function reviewSteps(results) {
    const out = [];
    results.forEach(({ weak: w }) => {
      if (w.t === 'quiz' && w.fingers.length) out.push(Object.assign({}, w.def, { title: '헷갈린 손가락 다시 보기', focus: w.fingers, count: 6 }));
      else if (w.t === 'drill' && w.items.length) {
        const extra = w.def.kind === 'black' ? {} : { focus: w.items.concat(w.items) };
        out.push(Object.assign({}, w.def, { title: '헷갈린 건반 다시 찾기', count: Math.max(6, Math.min(10, w.items.length * 3)), show: true }, extra));
      } else if (w.t === 'play' && w.range) {
        const base = { t: 'play', song: w.def.song, hand: w.def.hand, staff: w.def.staff === 'full' ? 'split' : w.def.staff, slice: w.range };
        const bars = barsText(w.range[0], w.range[1]);
        if (w.def.mode !== 'rhythm') out.push(Object.assign({ mode: 'wait', title: `${bars}만 천천히`, text: '틀렸던 곳만 모았어요. 손가락 번호를 보며 쳐요.' }, base));
        if (w.def.mode !== 'wait') out.push(Object.assign({ mode: w.def.mode, speed: 0.75, title: `${bars} 박자 맞추기`, text: '느린 빠르기로 박자에 맞춰요.' }, base));
      }
    });
    return out;
  }

  card.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || !cur) return;
    if (b.dataset.num) { answerQuiz(Number(b.dataset.num)); return; }
    const a = b.dataset.lc;
    if (a === 'next') next();
    else if (a === 'again') go(cur.at);
    else if (a === 'begin') go(0);
    else if (a === 'part') go(cur.at + 1);
    else if (a === 'retest') testIntro();
    else if (a === 'review') { cur.kind = 'review'; cur.steps = cur.review; go(0); }
    else if (a === 'relearn') { cur.kind = 'steps'; cur.steps = cur.level.steps; go(0); }
    else if (a === 'lesson') { cur.kind = 'steps'; cur.steps = cur.level.steps; go(Math.min(levelInfo(progress(), cur.level).step || 0, cur.steps.length - 1)); }
    else if (a === 'level') { const i = cur.index + 1; const x = progress().levels[LEVELS[i].id] || {}; leaveLevel(); startLevel(i, Math.min(x.step || 0, LEVELS[i].steps.length - 1)); }
    else if (a === 'map') openMap();
    else if (a === 'cert') { openMap(); openCertificate(); }
  });

  // ---------------------------------------------------------------- 건반으로 조작하기
  // 피아노 앞에 앉은 채로 레슨을 이어 갈 수 있게, 곡과 문제에 쓰지 않는 양 끝 건반을 버튼처럼 쓴다.
  // 건반 수는 MIDI로 알 수 없으므로, 지금까지 눌린 음이 모두 들어가는 가장 작은 건반(49·61·73·76·88)의 양 끝으로 본다.
  const BOARDS = [[36, 84], [36, 96], [28, 100], [28, 103], [21, 108]];
  let seen = [60, 60]; // 연결된 건반에서 지금까지 눌린 가장 낮은 음과 높은 음
  let sure = false; // 맨 끝 건반을 버튼으로 쓴 적이 있어 건반 크기를 믿을 수 있는가
  let asked = { pitch: 0, until: 0 }; // 맨 끝인지 확실하지 않아 한 번 더 눌러 달라고 한 건반
  let device = ''; // 마지막으로 연결된 건반 이름
  const NAV_COLOR = '#c4b5fd';
  let pickEl = null; // 지금 골라 둔 버튼
  let keysAt = 0; // 이 시각 전에 누른 것은 무시한다 (화면이 바뀐 직후의 두 번 눌림 방지)

  function armKeys(ms) { keysAt = performance.now() + ms; setPick(null); }

  // 화면 건반에 양 끝 표시를 더한 음 목록
  function showMarks() {
    if (!S.lesson || !step || !step.base) return;
    const marks = new Map(step.base);
    const mode = keysMode();
    const ends = screenEnds();
    if (midiOn() && ends) {
      if (mode === 'nav') marks.set(ends[0], { text: '◀', color: NAV_COLOR });
      if (mode === 'nav' || mode === 'run') marks.set(ends[1], { text: '▶', color: NAV_COLOR });
    }
    api.setMarks(marks);
  }

  const board = () => BOARDS.find(([lo, hi]) => lo <= seen[0] && seen[1] <= hi) || null;

  // 화면 건반에서 버튼으로 쓰는 양 끝. 연결된 건반의 크기를 알면 그 끝, 모르면 화면에 보이는 끝
  function screenEnds() {
    const [lo, hi] = cur ? api.range() : [0, 0];
    if (hi - lo < 48) return null;
    const b = sure && board();
    return b ? [Math.max(lo, b[0]), Math.min(hi, b[1])] : [lo, hi];
  }

  // 건반을 마음껏 눌러 보는 설명 단계인가
  const exploring = () => !!(map.hidden && cert.hidden && step && step.type === 'info' && step.def.keys && !card.classList.contains('result'));

  // 누른 건반이 맨 끝이면 'low' 또는 'high'. 맨 끝일 수도 있지만 확실하지 않으면 'ask'
  function endOf(pitch, source) {
    const side = (b) => (!b ? '' : pitch === b[0] ? 'low' : pitch === b[1] ? 'high' : '');
    if (source !== 'midi') return side(screenEnds());
    seen = [Math.min(seen[0], pitch), Math.max(seen[1], pitch)];
    const end = side(board());
    if (sure ? end || exploring() : end && !exploring()) return end;
    // 옥타브 버튼 때문에 크기를 잘못 짐작했거나, 설명을 보며 눌러 보는 중일 수 있다 → 같은 건반을 한 번 더 누르면 맨 끝으로 믿는다
    const guess = BOARDS.find((b) => side(b));
    if (!guess) return '';
    if (asked.pitch === pitch && performance.now() < asked.until) {
      if (!end) seen = guess.slice();
      return side(guess);
    }
    asked = { pitch, until: performance.now() + 2500 };
    return 'ask';
  }

  const shown = (el) => el.offsetParent !== null && !el.disabled;

  // 건반으로 누를 수 있는 것들. 맨 앞이 처음에 골라져 있는 버튼
  function targets() {
    if (!cert.hidden) return Array.from(cert.querySelectorAll('button')).filter(shown).sort((a, b) => b.classList.contains('primary') - a.classList.contains('primary'));
    if (!map.hidden) return Array.from(map.querySelectorAll('.lm-next .primary, .lm-acts button, [data-lm="close"]')).filter(shown).sort((a, b) => b.classList.contains('primary') - a.classList.contains('primary'));
    if (!cur) return [];
    const boxes = Array.from(card.querySelectorAll('.lc-checks input')).filter((x) => shown(x) && !x.checked);
    const main = Array.from((card.hidden ? strip : card).querySelectorAll('button')).filter(shown).sort((a, b) => b.classList.contains('primary') - a.classList.contains('primary'));
    const side = Array.from(bar.querySelectorAll('[data-lb="next"], [data-lb="prev"], [data-lb="map"]')).filter((b) => shown(b) && !(b.dataset.lb === 'next' && card.querySelector('[data-lc="next"]') && !card.hidden));
    // 건반을 마음껏 눌러 보는 설명 단계에서는 실수로 레슨 밖으로 나가지 않게 '레슨 목록'을 뺀다
    return boxes.concat(main, exploring() ? side.filter((b) => b.dataset.lb !== 'map') : side);
  }

  // 지금 양 끝 건반을 버튼으로 쓰는가. 아니면 그 까닭을 안내 문구로 돌려준다
  function keysMode() {
    if (!cert.hidden || !map.hidden) return 'nav';
    if (!cur) return '';
    if (!card.hidden && card.classList.contains('result')) return 'nav';
    if (step && step.type === 'quiz') return 'quiz';
    if (step && step.type === 'drill') return 'drill';
    if (step && step.type === 'play' && step.phase === 'run') return cur.kind === 'test' ? 'test' : step.def.mode === 'rhythm' ? 'rhythm' : 'run';
    return 'nav';
  }

  const KEYS_TEXT = {
    nav: '<b>건반으로 조작</b><span><i>◀</i> 왼쪽 끝<em> 건반</em>: 다른 버튼<em> 고르기</em></span><span><i>▶</i> 오른쪽 끝<em> 건반</em>: <u>보라 테두리</u><em> 버튼</em> 누르기</span>',
    quiz: '<b>건반으로 답하기</b><span>번호가 적힌 건반을 눌러요</span>',
    drill: '<b>건반으로 답하기</b><span>맞는 건반을 눌러요</span>',
    run: '<b>연주 중</b><span><i>▶</i> 오른쪽 끝 건반: 처음부터 다시</span>',
    rhythm: '<b>연주 중</b><span>아무 건반이나 박자에 맞춰 눌러요</span>',
    test: '<b>시험 중</b><span>틀려도 끝까지 쳐 보세요</span>',
  };

  function setPick(el) {
    if (pickEl) pickEl.classList.remove('kb-pick');
    pickEl = el;
    if (el) el.classList.add('kb-pick');
  }

  // 건반이 연결되어 있을 때만 안내 막대와 고른 버튼 표시를 보여 준다
  function refreshKeys() {
    const mode = keysMode();
    const on = midiOn() && !!mode;
    [map, cert].forEach((box) => {
      const line = box.querySelector('.lk-map');
      if (line) { line.hidden = !on || box.hidden; line.innerHTML = KEYS_TEXT.nav; }
    });
    keysBar.hidden = !on || !cur;
    if (on && cur) keysBar.innerHTML = KEYS_TEXT[mode];
    if (!on || mode !== 'nav') { setPick(null); return; }
    const list = targets();
    if (!pickEl || !list.includes(pickEl)) setPick(list[0] || null);
  }

  const covered = () => window.PracticeRecords.isOpen() || !$('recDialog').hidden || !$('settingsPanel').hidden || (window.PianoGuide && window.PianoGuide.isOpen());

  // 양 끝 건반이면 처리하고 true
  function navNote(pitch, source) {
    const end = endOf(pitch, source);
    if (!end || !midiOn() || covered()) return false;
    const mode = keysMode();
    if (mode !== 'nav' && !(mode === 'run' && end === 'high')) return false;
    if (end === 'ask') {
      [keysBar].concat(Array.from(document.querySelectorAll('.lk-map'))).forEach((line) => { line.innerHTML = '<span>맨 끝 건반인가요? <u>한 번 더</u> 누르면 버튼으로 쓸게요</span>'; });
      clearTimeout(asked.timer);
      asked.timer = setTimeout(refreshKeys, 2500);
      return false;
    }
    if (performance.now() < keysAt) return true;
    if (source === 'midi' && !sure) { sure = true; showMarks(); }
    if (mode === 'run') { keysAt = performance.now() + 400; startPlay(); ignoreNotes(pitch); return true; }
    const list = targets();
    if (!list.length) return true;
    const at = Math.max(0, list.indexOf(pickEl));
    if (end === 'low') {
      const el = list[(at + 1) % list.length];
      setPick(el);
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: 'nearest' });
      return true;
    }
    keysAt = performance.now() + (/^(slower|faster)$/.test(list[at].dataset.ls) ? 100 : 250);
    list[at].click();
    ignoreNotes(pitch);
    refreshKeys();
    if (pickEl) pickEl.focus({ preventScroll: true });
    return true;
  }

  // 버튼으로 쓴 건반이 두 번 튀거나 옆 건반이 같이 눌려도 답이나 연주로 세지 않게 잠깐 쉰다
  function ignoreNotes(used) {
    const until = performance.now() + 400;
    if (S.lesson) S.lesson.ignores = (p) => performance.now() < until && Math.abs(p - used) <= 3;
  }

  window.addEventListener('piano:midi', () => {
    const now = midiOn() ? $('midiStatus').textContent : device;
    if (now !== device) { device = now; seen = [60, 60]; sure = false; } // 다른 건반으로 바꿔 꽂음
    if (cur || !map.hidden) { refreshKeys(); showMarks(); }
  });
  card.addEventListener('change', refreshKeys);

  window.addEventListener('piano:note', (e) => {
    if (navNote(e.detail.pitch, e.detail.source)) return;
    if (!step || (S.lesson && S.lesson.ignores(e.detail.pitch))) return;
    if (step.onNote) step.onNote(e.detail.pitch);
    else if (step.type === 'play') playNote();
  });

  // ---------------------------------------------------------------- 수료증 (이 PC 안에서만 만든다)
  const cert = document.createElement('div');
  cert.id = 'lessonCert';
  cert.className = 'modal';
  cert.hidden = true;
  cert.innerHTML = `<div class="modal-box cert-box" role="dialog" aria-modal="true" aria-label="수료증">
      <div class="modal-head"><h2>피아노 레슨 수료증</h2><button data-ct="close" aria-label="닫기">✕</button></div>
      <canvas width="1400" height="990"></canvas>
      <div class="cert-foot"><label>이름 <input type="text" maxlength="20" autocomplete="off"></label><button class="primary" data-ct="save">그림으로 저장</button></div>
      <div class="lk-map" hidden></div>
    </div>`;
  document.body.appendChild(cert);

  function drawCertificate() {
    const cv = cert.querySelector('canvas');
    const c = cv.getContext('2d');
    const W = cv.width;
    const H = cv.height;
    const p = progress();
    const stars = LEVELS.reduce((s, l) => s + ((p.levels[l.id] || {}).stars || 0), 0);
    const when = LEVELS.reduce((m, l) => Math.max(m, (p.levels[l.id] || {}).passedAt || 0), 0) || Date.now();
    const d = new Date(when);
    const serif = '"Gowun Batang", "Nanum Myeongjo", Batang, serif';
    c.fillStyle = '#fffdf6';
    c.fillRect(0, 0, W, H);
    c.strokeStyle = '#2c3a63';
    c.lineWidth = 10;
    c.strokeRect(36, 36, W - 72, H - 72);
    c.lineWidth = 2;
    c.strokeRect(56, 56, W - 112, H - 112);
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    c.fillStyle = '#1d2440';
    c.font = `700 92px ${serif}`;
    c.fillText('수 료 증', W / 2, 220);
    c.font = `700 64px ${serif}`;
    const who = cert.querySelector('input').value.trim() || '피아노를 배운 사람';
    c.fillText(who, W / 2, 360, W - 300);
    c.fillStyle = '#c89b3c';
    c.fillRect(W / 2 - 260, 388, 520, 3);
    c.fillStyle = '#2d3352';
    c.font = `400 40px ${serif}`;
    ['바르게 앉는 법부터 양손 화음 연주까지', `피아노 레슨 ${LEVELS.length}개 레벨을 모두 마쳤습니다.`, '한 음씩 꾸준히 걸어온 시간을 축하합니다.'].forEach((t, i) => c.fillText(t, W / 2, 478 + i * 62));
    c.fillStyle = '#a87713';
    c.font = '700 40px sans-serif';
    c.fillText(`★ ${stars} / ${LEVELS.length * 3}`, W / 2, 690);
    c.fillStyle = '#2d3352';
    c.font = `400 36px ${serif}`;
    c.fillText(`${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`, W / 2, 752);
    const kw = 44; // 아래쪽 건반 무늬
    const x0 = W / 2 - kw * 10.5;
    for (let i = 0; i < 21; i++) { c.fillStyle = '#ffffff'; c.fillRect(x0 + i * kw, 806, kw, 104); c.strokeStyle = '#2c3a63'; c.lineWidth = 2; c.strokeRect(x0 + i * kw, 806, kw, 104); }
    c.fillStyle = '#1d2440';
    for (let i = 0; i < 20; i++) if (![2, 6].includes(i % 7)) c.fillRect(x0 + (i + 1) * kw - 13, 806, 26, 62);
  }

  function openCertificate() {
    const s = store.current();
    cert.querySelector('input').value = s ? s.name : '';
    cert.hidden = false;
    armKeys(400);
    refreshKeys();
    drawCertificate();
    if (document.fonts && document.fonts.load) Promise.all([document.fonts.load('700 92px "Gowun Batang"', '수료증'), document.fonts.load('400 40px "Gowun Batang"', '피아노')]).then(drawCertificate, () => {});
    cert.querySelector('input').focus();
  }
  cert.addEventListener('input', drawCertificate);
  cert.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (e.target === cert || (b && b.dataset.ct === 'close')) { cert.hidden = true; refreshKeys(); return; }
    if (!b || b.dataset.ct !== 'save') return;
    cert.querySelector('canvas').toBlob((blob) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = '피아노 레슨 수료증.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, 'image/png');
  });
  window.addEventListener('keydown', (e) => { if (!cert.hidden && e.code === 'Escape') { cert.hidden = true; refreshKeys(); e.stopImmediatePropagation(); } }, true);

  // ---------------------------------------------------------------- 단축키. true 를 돌려주면 자유 연습의 단축키로 넘기지 않는다
  function handleKey(e) {
    if (!cert.hidden) return true;
    if (!map.hidden) { if (e.code === 'Escape') closeMap(); return true; }
    if (!cur) return false;
    const onButton = e.target instanceof HTMLElement && e.target.closest('button, input, label');
    if (step && step.type === 'quiz' && /^(Digit|Numpad)[1-5]$/.test(e.code)) { answerQuiz(Number(e.code.slice(-1))); return true; }
    if (e.code === 'Space') {
      if (step && step.type === 'play' && strip.hidden === false) {
        e.preventDefault();
        if (!e.repeat && step.phase === 'ready') startPlay();
      } else if (!onButton) e.preventDefault();
      return true;
    }
    if (e.code === 'Escape') { if (cur.kind !== 'test') openMap(); return true; }
    return /^(Home|End|ArrowLeft|ArrowRight|KeyN)$/.test(e.code);
  }

  $('lessonBtn').addEventListener('click', openMap);

  window.PianoLesson = { openMap, isOpen: () => !!cur || !map.hidden || !cert.hidden, handleKey, summary };
})();
