/*
 * 학생별 연습 기록.
 * 이 PC의 브라우저(localStorage)에 저장하고, CSV(엑셀)와 백업 파일(JSON)로 내보낼 수 있다.
 */
(function (global) {
  'use strict';

  const KEY = 'piano-practice:records:v1';
  const MAX_RECORDS = 20000;
  const MODE_LABEL = { wait: '기다리기', play: '따라치기', listen: '듣기', rhythm: '박자 게임', lesson: '레슨' };
  const GOAL_CHOICES = [5, 10, 15, 20, 30, 45, 60];
  const HAND_LABEL = { both: '양손', right: '오른손', left: '왼손' };

  // ---------------------------------------------------------------- 저장소
  function emptyDb() {
    return { students: [], records: [], currentId: null, lessons: {} };
  }

  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      if (d && Array.isArray(d.students) && Array.isArray(d.records)) return d;
    } catch (e) { /* 손상된 데이터는 무시 */ }
    return emptyDb();
  }

  let db = load();

  function persist() {
    try {
      localStorage.setItem(KEY, JSON.stringify(db));
      return true;
    } catch (e) {
      return false;
    }
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  const store = {
    students() {
      return db.students.slice().sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    },
    get(id) {
      return db.students.find((s) => s.id === id) || null;
    },
    current() {
      return store.get(db.currentId);
    },
    setCurrent(id) {
      db.currentId = store.get(id) ? id : null;
      persist();
    },
    addStudent(name) {
      name = String(name || '').trim();
      if (!name) return { error: '이름을 입력해 주세요.' };
      if (name.length > 30) return { error: '이름이 너무 길어요 (30자까지).' };
      if (db.students.some((s) => s.name === name)) return { error: '같은 이름의 학생이 이미 있어요.' };
      const s = { id: uid(), name, created: Date.now() };
      db.students.push(s);
      persist();
      return { student: s };
    },
    renameStudent(id, name) {
      name = String(name || '').trim();
      const s = store.get(id);
      if (!s) return { error: '학생을 찾을 수 없어요.' };
      if (!name) return { error: '이름을 입력해 주세요.' };
      if (db.students.some((x) => x.name === name && x.id !== id)) return { error: '같은 이름의 학생이 이미 있어요.' };
      s.name = name;
      persist();
      return { student: s };
    },
    deleteStudent(id) {
      db.students = db.students.filter((s) => s.id !== id);
      db.records = db.records.filter((r) => r.studentId !== id);
      if (db.lessons) delete db.lessons[id];
      if (db.currentId === id) db.currentId = null;
      persist();
    },
    clearRecords(id) {
      db.records = db.records.filter((r) => r.studentId !== id);
      persist();
    },
    // 레슨 진도 { unlockAll, levels: { 레벨id: { step, best, stars, passedAt, tries, fails } } }. 손님은 'guest'
    lessonsOf(id) {
      if (!db.lessons || typeof db.lessons !== 'object') db.lessons = {};
      const key = id || 'guest';
      const p = db.lessons[key];
      if (!p || typeof p !== 'object' || !p.levels) db.lessons[key] = { levels: {} };
      return db.lessons[key];
    },
    saveLessons() { return persist(); },
    resetLessons(id) {
      if (db.lessons) delete db.lessons[id || 'guest'];
      persist();
    },
    goalMin() {
      return GOAL_CHOICES.includes(db.goalMin) ? db.goalMin : 10;
    },
    setGoalMin(m) {
      db.goalMin = Number(m) || 10;
      persist();
    },
    // 날짜(YYYY-MM-DD)별 연습 시간(초)
    daily(id) {
      const map = new Map();
      db.records.forEach((r) => {
        if (r.studentId !== id || !(r.seconds > 0)) return;
        const k = fmtDate(new Date(r.at));
        map.set(k, (map.get(k) || 0) + (r.seconds || 0));
      });
      return map;
    },
    recordsOf(id) {
      return db.records.filter((r) => r.studentId === id).sort((a, b) => b.at - a.at);
    },
    // 연습 한 번을 현재 학생 이름으로 저장한다. 학생을 고르지 않았으면 저장하지 않는다.
    add(entry) {
      const s = store.current();
      if (!s) return null;
      const same = db.records.filter((r) => r.studentId === s.id && !r.section &&
        r.songKey === entry.songKey && r.mode === entry.mode && r.hand === entry.hand);
      const prevBest = same.length ? Math.max.apply(null, same.map((r) => r.accuracy)) : null;
      const rec = Object.assign({ id: uid(), studentId: s.id, at: Date.now() }, entry);
      db.records.push(rec);
      if (db.records.length > MAX_RECORDS) db.records.splice(0, db.records.length - MAX_RECORDS);
      const saved = persist();
      return { record: rec, student: s, prevBest, saved };
    },
    exportJson() {
      return JSON.stringify({ app: 'piano-practice', version: 1, exportedAt: new Date().toISOString(), goalMin: db.goalMin, students: db.students, records: db.records, lessons: db.lessons || {} }, null, 1);
    },
    // 백업 파일을 합친다 (같은 id는 건너뛰고, 같은 이름의 학생은 한 명으로 합친다)
    importJson(text) {
      const d = JSON.parse(text);
      if (!d || !Array.isArray(d.students) || !Array.isArray(d.records)) throw new Error('연습 기록 백업 파일이 아니에요.');
      if (GOAL_CHOICES.includes(d.goalMin) && !GOAL_CHOICES.includes(db.goalMin)) db.goalMin = d.goalMin;
      const idMap = new Map();
      let addedStudents = 0;
      d.students.forEach((s) => {
        if (!s || !s.id || !s.name) return;
        const byId = store.get(s.id);
        const byName = db.students.find((x) => x.name === s.name);
        if (byId) idMap.set(s.id, byId.id);
        else if (byName) idMap.set(s.id, byName.id);
        else {
          db.students.push({ id: s.id, name: String(s.name).slice(0, 30), created: s.created || Date.now() });
          idMap.set(s.id, s.id);
          addedStudents++;
        }
      });
      const known = new Set(db.records.map((r) => r.id));
      let addedRecords = 0;
      d.records.forEach((r) => {
        if (!r || !r.id || known.has(r.id) || !idMap.has(r.studentId)) return;
        db.records.push(Object.assign({}, r, { studentId: idMap.get(r.studentId) }));
        known.add(r.id);
        addedRecords++;
      });
      db.records.sort((a, b) => a.at - b.at);
      // 레슨 진도는 더 잘한 쪽을 남긴다 (손님 진도는 옮기지 않는다)
      Object.keys(d.lessons || {}).forEach((sid) => {
        const from = d.lessons[sid];
        if (!idMap.has(sid) || !from || !from.levels) return;
        const to = store.lessonsOf(idMap.get(sid));
        Object.keys(from.levels).forEach((lv) => {
          const a = from.levels[lv] || {};
          const b = to.levels[lv] || {};
          const cap = (x, max) => Math.min(max, Math.max(0, Math.round(Number(x)) || 0));
          to.levels[lv] = {
            step: Math.max(Number(a.step) || 0, Number(b.step) || 0),
            best: Math.max(cap(a.best, 100), cap(b.best, 100)),
            stars: Math.max(cap(a.stars, 3), cap(b.stars, 3)),
            tries: Math.max(Number(a.tries) || 0, Number(b.tries) || 0),
            fails: b.tries ? cap(b.fails, 99) : cap(a.fails, 99),
            passedAt: b.passedAt || Number(a.passedAt) || null,
          };
        });
      });
      if (!persist()) throw new Error('저장 공간이 부족해요.');
      return { addedStudents, addedRecords };
    },
    exportCsv() {
      const head = ['학생', '날짜', '시각', '곡', '방식', '손', '속도(%)', '구간', '정확도(%)', '맞음', '틀림', '놓침', '연습 시간(초)'];
      const names = new Map(db.students.map((s) => [s.id, s.name]));
      const rows = db.records
        .filter((r) => names.has(r.studentId))
        .sort((a, b) => names.get(a.studentId).localeCompare(names.get(b.studentId), 'ko') || a.at - b.at)
        .map((r) => {
          const d = new Date(r.at);
          return [
            names.get(r.studentId), fmtDate(d), fmtClock(d), r.songTitle, MODE_LABEL[r.mode] || r.mode,
            HAND_LABEL[r.hand] || r.hand, Math.round(r.speed * 100), r.section ? `${fmtTime(r.section.a)}~${fmtTime(r.section.b)}` : '전체',
            r.accuracy, r.hit, r.wrong, r.miss, r.seconds,
          ];
        });
      const esc = (v) => {
        let s = String(v === undefined || v === null ? '' : v);
        if (/^[=+\-@]/.test(s)) s = "'" + s; // 엑셀 수식으로 해석되지 않게
        return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      };
      return '\ufeff' + [head].concat(rows).map((r) => r.map(esc).join(',')).join('\r\n');
    },
  };

  // ---------------------------------------------------------------- 형식
  function pad(n) { return String(n).padStart(2, '0'); }
  function fmtDate(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
  function addDays(d, n) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; }

  // 연속 연습 일수: 오늘(아직 안 했으면 어제)부터 거꾸로 센다. 최장 기록도 함께
  function streaks(daily) {
    let cur = 0;
    let d = new Date();
    if (!daily.has(fmtDate(d))) d = addDays(d, -1);
    while (daily.has(fmtDate(d))) { cur++; d = addDays(d, -1); }
    const days = Array.from(daily.keys()).sort();
    let best = 0;
    let run = 0;
    let prev = null;
    days.forEach((k) => {
      const [y, m, dd] = k.split('-').map(Number);
      const day = new Date(y, m - 1, dd);
      run = prev && fmtDate(addDays(prev, 1)) === k ? run + 1 : 1;
      best = Math.max(best, run);
      prev = day;
    });
    return { cur, best };
  }

  function fmtClock(d) { return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }
  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    return Math.floor(s / 60) + ':' + pad(s % 60);
  }
  function fmtDuration(sec) {
    sec = Math.round(sec || 0);
    if (sec < 60) return sec + '초';
    const m = Math.floor(sec / 60);
    if (m < 60) return m + '분' + (sec % 60 ? ' ' + (sec % 60) + '초' : '');
    return Math.floor(m / 60) + '시간' + (m % 60 ? ' ' + (m % 60) + '분' : '');
  }
  function fmtWhen(ts) {
    const d = new Date(ts);
    const today = new Date();
    const yest = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    if (fmtDate(d) === fmtDate(today)) return '오늘 ' + fmtClock(d);
    if (fmtDate(d) === fmtDate(yest)) return '어제 ' + fmtClock(d);
    return `${d.getMonth() + 1}/${d.getDate()} ${fmtClock(d)}`;
  }

  function download(filename, text, type) {
    const blob = new Blob([text], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  // ---------------------------------------------------------------- 화면
  const $ = (id) => document.getElementById(id);
  let viewId = null; // 기록 창에서 보고 있는 학생
  let hooks = { onStudentChange() {}, toast() {} };

  function el(tag, attrs, children) {
    const e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach((k) => {
      if (k === 'text') e.textContent = attrs[k];
      else if (k === 'class') e.className = attrs[k];
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k]);
    });
    (children || []).forEach((c) => c && e.appendChild(c));
    return e;
  }

  function fillStudentSelect() {
    const sel = $('studentSelect');
    sel.innerHTML = '';
    sel.add(new Option('👤 손님 (기록 안 함)', ''));
    store.students().forEach((s) => sel.add(new Option('👤 ' + s.name, s.id)));
    sel.add(new Option('➕ 학생 추가·관리…', '__manage'));
    const cur = store.current();
    sel.value = cur ? cur.id : '';
  }

  function selectStudent(id) {
    store.setCurrent(id);
    fillStudentSelect();
    window.dispatchEvent(new CustomEvent('piano:student'));
    hooks.onStudentChange(store.current());
  }

  function openPanel(focusAdd) {
    const cur = store.current();
    viewId = cur ? cur.id : (store.students()[0] || {}).id || null;
    render();
    $('recordsPanel').hidden = false;
    if (focusAdd || !store.students().length) setTimeout(() => $('newStudentName').focus(), 50);
  }

  function closePanel() {
    $('recordsPanel').hidden = true;
  }

  function addFromInput() {
    const input = $('newStudentName');
    const res = store.addStudent(input.value);
    if (res.error) { hooks.toast(res.error); return; }
    input.value = '';
    viewId = res.student.id;
    selectStudent(res.student.id);
    render();
    hooks.toast(`'${res.student.name}' 학생을 추가했어요.`);
  }

  function summary(records) {
    const total = records.reduce((s, r) => s + (r.seconds || 0), 0);
    const avg = records.length ? Math.round(records.reduce((s, r) => s + r.accuracy, 0) / records.length) : null;
    const days = new Set(records.map((r) => fmtDate(new Date(r.at)))).size;
    return { count: records.length, total, avg, days, last: records.length ? records[0].at : null };
  }

  function bySong(records) {
    const map = new Map();
    records.forEach((r) => {
      if (!map.has(r.songTitle)) map.set(r.songTitle, { title: r.songTitle, count: 0, best: null, last: null, lastAcc: null, seconds: 0 });
      const g = map.get(r.songTitle);
      g.count++;
      g.seconds += r.seconds || 0;
      if (!r.section) g.best = g.best === null ? r.accuracy : Math.max(g.best, r.accuracy);
      if (g.last === null || r.at > g.last) { g.last = r.at; g.lastAcc = r.accuracy; }
    });
    return Array.from(map.values()).sort((a, b) => b.last - a.last);
  }

  function accCell(acc) {
    const cls = acc === null ? '' : acc >= 90 ? 'acc good' : acc >= 70 ? 'acc ok' : 'acc low';
    return el('td', { class: cls, text: acc === null ? '–' : acc + '%' });
  }

  function render() {
    // 왼쪽: 학생 목록
    const list = $('studentList');
    list.innerHTML = '';
    const students = store.students();
    if (!students.length) list.appendChild(el('p', { class: 'empty', text: '아직 학생이 없어요. 아래에서 이름을 넣고 추가하세요.' }));
    students.forEach((s) => {
      const recs = store.recordsOf(s.id);
      const isCur = store.current() && store.current().id === s.id;
      list.appendChild(el('button', {
        class: 'student' + (s.id === viewId ? ' on' : ''),
        onclick: () => { viewId = s.id; render(); },
      }, [
        el('span', { class: 'name', text: s.name + (isCur ? ' ✓' : '') }),
        el('span', { class: 'meta', text: recs.length ? `${recs.length}회 · ${fmtWhen(recs[0].at)}` : '기록 없음' }),
      ]));
    });

    // 오른쪽: 선택한 학생
    const detail = $('studentDetail');
    detail.innerHTML = '';
    const s = store.get(viewId);
    if (!s) {
      detail.appendChild(el('p', { class: 'empty', text: '왼쪽에서 학생을 고르세요.' }));
      return;
    }
    const recs = store.recordsOf(s.id);
    const sum = summary(recs);
    const isCur = store.current() && store.current().id === s.id;

    detail.appendChild(el('div', { class: 'detail-head' }, [
      el('h3', { text: s.name }),
      el('div', { class: 'actions' }, [
        isCur
          ? el('span', { class: 'badge', text: '지금 연습 중인 학생' })
          : el('button', { class: 'primary', text: '이 학생으로 연습하기', onclick: () => { selectStudent(s.id); closePanel(); hooks.toast(`${s.name} 학생으로 연습해요. 기록이 저장돼요.`); } }),
        el('button', { text: '이름 바꾸기', onclick: () => {
          const name = prompt('새 이름', s.name);
          if (name === null) return;
          const res = store.renameStudent(s.id, name);
          if (res.error) hooks.toast(res.error);
          fillStudentSelect();
          render();
        } }),
        el('button', { text: '기록 지우기', onclick: () => {
          if (!recs.length || !confirm(`${s.name} 학생의 연습 기록 ${recs.length}개를 모두 지울까요? 되돌릴 수 없어요.`)) return;
          store.clearRecords(s.id);
          render();
        } }),
        el('button', { class: 'danger', text: '학생 삭제', onclick: () => {
          if (!confirm(`${s.name} 학생과 연습 기록을 모두 삭제할까요? 되돌릴 수 없어요.`)) return;
          store.deleteStudent(s.id);
          viewId = (store.students()[0] || {}).id || null;
          fillStudentSelect();
          hooks.onStudentChange(store.current());
          render();
        } }),
      ]),
    ]));

    detail.appendChild(el('div', { class: 'stats' }, [
      stat('연습 횟수', sum.count + '회'),
      stat('연습한 날', sum.days + '일'),
      stat('총 연습 시간', fmtDuration(sum.total)),
      stat('평균 정확도', sum.avg === null ? '–' : sum.avg + '%'),
    ]));

    if (window.PianoLesson) {
      const info = window.PianoLesson.summary(s.id);
      if (info.tried) detail.appendChild(el('p', { class: 'lesson-line', text: info.text }));
    }

    detail.appendChild(renderCalendar(s));

    if (!recs.length) {
      detail.appendChild(el('p', { class: 'empty', text: '아직 기록이 없어요. 곡을 끝까지 연습하거나 구간 반복을 한 바퀴 돌면 기록이 저장돼요.' }));
      return;
    }

    detail.appendChild(el('h4', { text: '곡별 기록' }));
    const songTable = el('table', null, [
      el('thead', null, [el('tr', null, ['곡', '횟수', '최고 정확도', '최근 정확도', '연습 시간', '마지막 연습'].map((h) => el('th', { text: h })))]),
    ]);
    const songBody = el('tbody');
    bySong(recs).forEach((g) => {
      songBody.appendChild(el('tr', null, [
        el('td', { text: g.title }), el('td', { text: g.count + '회' }), accCell(g.best), accCell(g.lastAcc),
        el('td', { text: fmtDuration(g.seconds) }), el('td', { text: fmtWhen(g.last) }),
      ]));
    });
    songTable.appendChild(songBody);
    detail.appendChild(el('div', { class: 'table-wrap' }, [songTable]));

    detail.appendChild(el('h4', { text: recs.length > 100 ? '최근 기록 (최근 100개)' : '최근 기록' }));
    const table = el('table', null, [
      el('thead', null, [el('tr', null, ['날짜', '곡', '방식', '손', '속도', '구간', '정확도', '맞음·틀림·놓침', '시간'].map((h) => el('th', { text: h })))]),
    ]);
    const body = el('tbody');
    recs.slice(0, 100).forEach((r) => {
      body.appendChild(el('tr', null, [
        el('td', { text: fmtWhen(r.at) }),
        el('td', { text: r.songTitle }),
        el('td', { text: MODE_LABEL[r.mode] || r.mode }),
        el('td', { text: HAND_LABEL[r.hand] || r.hand }),
        el('td', { text: Math.round(r.speed * 100) + '%' }),
        el('td', { text: r.section ? `${fmtTime(r.section.a)}~${fmtTime(r.section.b)}` : '전체' }),
        accCell(r.accuracy),
        el('td', { text: `${r.hit} · ${r.wrong} · ${r.mode === 'play' ? r.miss : '–'}` }),
        el('td', { text: fmtDuration(r.seconds) }),
      ]));
    });
    table.appendChild(body);
    detail.appendChild(el('div', { class: 'table-wrap' }, [table]));
  }

  // ---------------------------------------------------------------- 연습 달력과 칭찬 도장
  let calMonth = null; // 보고 있는 달의 1일

  function renderCalendar(s) {
    const daily = store.daily(s.id);
    const goalSec = store.goalMin() * 60;
    const st = streaks(daily);
    if (!calMonth) { const n = new Date(); calMonth = new Date(n.getFullYear(), n.getMonth(), 1); }
    const y = calMonth.getFullYear();
    const m = calMonth.getMonth();
    const today = fmtDate(new Date());
    let monthDays = 0;
    let monthGoal = 0;

    const grid = el('div', { class: 'cal-grid' });
    ['일', '월', '화', '수', '목', '금', '토'].forEach((w) => grid.appendChild(el('div', { class: 'cal-wd', text: w })));
    const first = new Date(y, m, 1).getDay();
    const last = new Date(y, m + 1, 0).getDate();
    for (let i = 0; i < first; i++) grid.appendChild(el('div', { class: 'cal-day empty' }));
    for (let d = 1; d <= last; d++) {
      const key = `${y}-${pad(m + 1)}-${pad(d)}`;
      const sec = daily.get(key) || 0;
      const cell = el('div', { class: 'cal-day' + (key === today ? ' today' : '') }, [el('span', { class: 'cal-num', text: String(d) })]);
      if (sec > 0) {
        monthDays++;
        const met = sec >= goalSec;
        if (met) monthGoal++;
        cell.appendChild(el('span', {
          class: 'stamp' + (met ? ' gold' : ''),
          title: `${fmtDuration(sec)} 연습` + (met ? ' · 목표 달성' : ''),
          text: met ? '참 잘했어요' : '연습',
        }));
        cell.appendChild(el('span', { class: 'cal-min', text: Math.max(1, Math.round(sec / 60)) + '분' }));
      }
      grid.appendChild(cell);
    }

    const goalSel = el('select', { 'aria-label': '하루 연습 목표', onchange: (e) => { store.setGoalMin(e.target.value); render(); } });
    GOAL_CHOICES.forEach((g) => goalSel.add(new Option(`하루 목표 ${g}분`, String(g))));
    goalSel.value = String(store.goalMin());

    return el('section', { class: 'calendar' }, [
      el('div', { class: 'cal-head' }, [
        el('h4', { text: '🗓 연습 달력' }),
        el('button', { text: '◀', 'aria-label': '이전 달', onclick: () => { calMonth = new Date(y, m - 1, 1); render(); } }),
        el('strong', { text: `${y}년 ${m + 1}월` }),
        el('button', { text: '▶', 'aria-label': '다음 달', onclick: () => { calMonth = new Date(y, m + 1, 1); render(); } }),
        goalSel,
      ]),
      el('div', { class: 'cal-chips' }, [
        el('span', { class: 'chip hot', text: `🔥 연속 ${st.cur}일` }),
        el('span', { class: 'chip', text: `최장 연속 ${st.best}일` }),
        el('span', { class: 'chip', text: `이번 달 연습 ${monthDays}일` }),
        el('span', { class: 'chip gold', text: `🎖 도장 ${monthGoal}개` }),
      ]),
      grid,
      el('p', { class: 'note', text: '하루 목표 시간을 채운 날에는 "참 잘했어요" 도장이 찍혀요. 목표는 모든 학생에게 똑같이 적용돼요.' }),
    ]);
  }

  // 연습을 마친 뒤 결과 화면에 보여 줄 오늘의 목표·연속 기록
  function todayInfo() {
    const s = store.current();
    if (!s) return null;
    const daily = store.daily(s.id);
    const goal = store.goalMin();
    const sec = daily.get(fmtDate(new Date())) || 0;
    const st = streaks(daily);
    const min = Math.floor(sec / 60);
    const left = Math.max(0, Math.ceil((goal * 60 - sec) / 60));
    const msg = sec >= goal * 60
      ? `오늘 ${min}분 연습 · 목표 ${goal}분 달성! 🎖 '참 잘했어요' 도장을 받았어요`
      : `오늘 ${min}분 연습 · 목표 ${goal}분까지 ${left}분 남았어요`;
    return { seconds: sec, goalMin: goal, streak: st.cur, met: sec >= goal * 60, message: msg + (st.cur >= 2 ? ` · 🔥 ${st.cur}일 연속` : '') };
  }

  function stat(label, value) {
    return el('div', { class: 'stat' }, [el('span', { class: 'label', text: label }), el('span', { class: 'value', text: value })]);
  }

  function init(options) {
    hooks = Object.assign(hooks, options || {});
    fillStudentSelect();

    $('studentSelect').addEventListener('change', (e) => {
      const v = e.target.value;
      e.target.blur();
      if (v === '__manage') {
        fillStudentSelect();
        openPanel(true);
        return;
      }
      selectStudent(v || null);
      const cur = store.current();
      hooks.toast(cur ? `${cur.name} 학생으로 연습해요. 기록이 저장돼요.` : '손님으로 연습해요. 기록은 저장되지 않아요.');
    });

    $('recordsBtn').addEventListener('click', () => openPanel(false));
    $('recordsCloseBtn').addEventListener('click', closePanel);
    $('recordsPanel').addEventListener('click', (e) => { if (e.target.id === 'recordsPanel') closePanel(); });
    $('addStudentBtn').addEventListener('click', addFromInput);
    $('newStudentName').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addFromInput(); }
    });

    const stamp = () => fmtDate(new Date());
    $('exportCsvBtn').addEventListener('click', () => {
      download(`piano-records_${stamp()}.csv`, store.exportCsv(), 'text/csv;charset=utf-8');
    });
    $('exportJsonBtn').addEventListener('click', () => {
      download(`piano-records-backup_${stamp()}.json`, store.exportJson(), 'application/json');
    });
    $('importJsonBtn').addEventListener('click', () => $('importJsonInput').click());
    $('importJsonInput').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f) return;
      f.text().then((text) => {
        const res = store.importJson(text);
        fillStudentSelect();
        viewId = viewId || (store.students()[0] || {}).id || null;
        render();
        hooks.toast(`백업을 합쳤어요: 학생 ${res.addedStudents}명, 기록 ${res.addedRecords}개 추가`, 3500);
      }).catch((err) => hooks.toast('불러올 수 없어요: ' + err.message, 4000));
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !$('recordsPanel').hidden) closePanel();
    });
  }

  global.PracticeRecords = {
    init,
    store,
    add: (entry) => store.add(entry),
    current: () => store.current(),
    isOpen: () => !$('recordsPanel').hidden,
    todayInfo,
    selectStudent,
    openPanel,
    MODE_LABEL,
    HAND_LABEL,
  };
})(typeof window !== 'undefined' ? window : globalThis);
