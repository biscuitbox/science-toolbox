/*
 * 피아노 연습 웹앱 — 떨어지는 음표 방식.
 * 입력: USB 건반(Web MIDI), 화면 건반(터치·마우스), 컴퓨터 키보드.
 */
(function () {
  'use strict';

  // ---------------------------------------------------------------- 상수
  const RANGES = { '88': [21, 108], '76': [28, 103], '61': [36, 96], '49': [36, 84] };
  const SOLFEGE = ['도', '도#', '레', '레#', '미', '파', '파#', '솔', '솔#', '라', '라#', '시'];
  const LETTERS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const BLACK = [false, true, false, true, false, false, true, false, true, false, true, false];
  const SPEEDS = [0.25, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.25, 1.5];
  const HAND_COLOR = { R: '#4f9dff', L: '#ffa23a' };
  const HAND_LIGHT = { R: '#a9cfff', L: '#ffd29e' };
  const GROUP_WINDOW = 0.08; // 이 시간 안에 시작하는 음은 한 화음으로 본다 (초)
  const HIT_WINDOW = 0.2; // 따라치기 판정 허용 오차 (실제 시간, 초)
  const EARLY_WINDOW = 0.3; // 기다리기 모드에서 조금 일찍 눌러도 인정 (실제 시간, 초)
  const STORAGE_KEY = 'piano-practice:settings:v1';
  const KEY_MAP = {
    KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7,
    KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14, KeyP: 15, Semicolon: 16,
  };

  const DEFAULTS = {
    songId: 'twinkle',
    mode: 'wait',
    hand: 'both',
    speed: 1,
    range: '88',
    labels: 'solfege',
    lookahead: 3,
    keyHeight: 16,
    leadIn: 2,
    fitMode: 'fill',
    widthPct: 100,
    offsetPct: 0,
    screenCm: 0,
    whiteKeyMm: 23.5,
    offsetCm: 0,
    showGuides: false,
    soundMine: 'auto',
    soundAuto: true,
    midiIn: 'all',
    midiOut: 'none',
    splitMode: 'track',
    staffMode: 'off', // 악보: off(끄기) | split(떨어지는 음표와 함께) | full(악보 크게)
    showPedal: true,
  };
  const LESSON_WINDOW = 0.25; // 레슨에서는 조금 더 너그럽게 본다
  const PERFECT_WINDOW = 0.08; // 박자 게임: '완벽' 판정 (실제 시간, 초)

  // ---------------------------------------------------------------- 설정
  function loadSettings() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch (e) {
      return {};
    }
  }
  const settings = Object.assign({}, DEFAULTS, loadSettings());
  if (settings.showStaff === true && settings.staffMode === 'off') settings.staffMode = 'split'; // 예전 설정 옮기기
  delete settings.showStaff;
  if (!['off', 'split', 'full'].includes(settings.staffMode)) settings.staffMode = 'off';
  let settingsBackup = null; // 레슨 중에는 원래 설정을 여기 두고, 잠깐 바꾼 설정은 저장하지 않는다
  function saveSettings() {
    if (settingsBackup) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch (e) { /* 저장 불가 */ }
  }

  // ---------------------------------------------------------------- 상태
  const $ = (id) => document.getElementById(id);
  const canvas = $('canvas');
  const ctx = canvas.getContext('2d');
  const synth = new window.PianoSynth();

  const state = {
    song: null, // { title, notes, duration, maxDur, source }
    rawMidi: null, // 불러온 MIDI 파일 원본 (손 나누기 방식을 바꿀 때 다시 씀)
    t: 0,
    playing: false,
    finished: false,
    lastFrame: performance.now(),
    loopA: null,
    loopB: null,
    userNotes: [],
    groups: [],
    waitIdx: 0,
    waiting: false,
    judgeIdx: 0,
    autoIdx: 0,
    autoActive: [],
    stats: { hit: 0, miss: 0, wrong: 0 },
    practiceSec: 0, // 실제로 연습한 시간 (초)
    pressed: new Map(), // pitch -> { correct: true|false|null }
    effects: [],
    pointerNotes: new Map(),
    keyCodes: new Map(),
    octave: 4,
    midiAccess: null,
    midiOut: null,
    midiInputCount: 0,
    layout: null,
    dpr: 1,
    seeking: false,
    pedalUser: false, // 건반 페달(CC64) 또는 Shift 키
    pedalSong: false, // 곡에 적힌 페달
    rec: null, // 시범 녹음 중이면 { t0, notes, open, pedals, pedalOpen }
    rhythmIdx: 0,
    combo: 0,
    maxCombo: 0,
    score: 0,
    perfect: 0,
    judgeFx: null, // { text, color, born }
    lesson: null, // 레슨 중이면 { range, leadIn, metronome, fingers, hideHints, marks, trace, onFinish } (js/lesson.js)
  };

  // ---------------------------------------------------------------- 도움 함수
  const hitWindow = () => (state.lesson ? LESSON_WINDOW : HIT_WINDOW);
  const isBlack = (p) => BLACK[p % 12];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function noteName(p, withOctave, forceNames) {
    const style = forceNames || settings.labels;
    const names = style === 'letter' ? LETTERS : SOLFEGE;
    const n = names[p % 12];
    return withOctave ? n + (Math.floor(p / 12) - 1) : n;
  }

  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  function lowerBound(arr, t) {
    let lo = 0;
    let hi = arr.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (arr[mid].start < t) lo = mid + 1; else hi = mid;
    }
    return lo;
  }

  let toastTimer = 0;
  function toast(msg, ms) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), ms || 2200);
  }

  // ---------------------------------------------------------------- 곡 준비
  function getRange() {
    if (state.lesson && state.lesson.range) return state.lesson.range;
    if (settings.range !== 'auto' || !state.song || !state.song.notes.length) {
      return RANGES[settings.range] || RANGES['88'];
    }
    let min = 127;
    let max = 0;
    state.song.notes.forEach((n) => { min = Math.min(min, n.pitch); max = Math.max(max, n.pitch); });
    let lo = Math.floor(min / 12) * 12;
    let hi = Math.ceil((max + 1) / 12) * 12;
    if (hi - lo < 24) hi = lo + 24;
    return [clamp(lo, 21, 108), clamp(hi, 21, 108)];
  }

  function inRange(p) {
    const [lo, hi] = getRange();
    return p >= lo && p <= hi;
  }

  function isUserNote(n) {
    if (settings.mode === 'listen') return false;
    if (!inRange(n.pitch)) return false;
    if (settings.hand === 'both') return true;
    return (settings.hand === 'right') === (n.hand === 'R');
  }

  function assignHands(notes, mode) {
    const byPart = new Map();
    notes.forEach((n) => {
      const key = n.track * 16 + n.channel;
      if (!byPart.has(key)) byPart.set(key, []);
      byPart.get(key).push(n);
    });
    if (mode === 'pitch' || byPart.size < 2) {
      notes.forEach((n) => { n.hand = n.pitch >= 60 ? 'R' : 'L'; });
      return;
    }
    const parts = Array.from(byPart.values()).map((list) => ({
      list,
      avg: list.reduce((s, n) => s + n.pitch, 0) / list.length,
    }));
    parts.sort((a, b) => b.avg - a.avg);
    parts.forEach((part, i) => {
      let hand;
      if (i === 0) hand = 'R';
      else if (i === parts.length - 1) hand = 'L';
      else hand = part.avg >= 60 ? 'R' : 'L';
      part.list.forEach((n) => { n.hand = hand; });
    });
  }

  function setSong(title, notes, source, key, pedals, beats) {
    stop();
    notes.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
    notes.forEach((n, i) => { n.id = i; n.hit = false; n.missed = false; });
    state.song = {
      title,
      notes,
      source,
      key: key || source + ':' + title,
      duration: notes.reduce((m, n) => Math.max(m, n.end), 0),
      maxDur: notes.reduce((m, n) => Math.max(m, n.end - n.start), 0),
      pedals: pedals || [],
      beats: beats || null,
    };
    state.sheet = null;
    state.loopA = null;
    state.loopB = null;
    state.layout = null;
    resetStats();
    rebuildPractice(0);
    updateLoopUi();
    $('songLabel').textContent = '♪ ' + title;
    $('resultOverlay').hidden = true;

    const outside = notes.filter((n) => !inRange(n.pitch)).length;
    if (outside) toast(`건반 범위 밖의 음 ${outside}개는 자동으로 연주돼요.`, 3500);
  }

  function loadBuiltin(id) {
    const song = window.BUILTIN_SONGS.find((s) => s.id === id) || window.BUILTIN_SONGS[0];
    settings.songId = song.id;
    saveSettings();
    state.selectValue = song.id;
    setSong(song.title, song.build(), 'builtin', 'builtin:' + song.id, null, {
      segs: [{ beat: 0, sec: 0, spb: 60 / (song.bpm || 100) }],
      timeSigs: [{ beat: 0, num: (song.timeSig || [4, 4])[0], den: (song.timeSig || [4, 4])[1] }],
      keySigs: [],
    });
    updateSaveButton();
  }

  // ---------------------------------------------------------------- 곡 보관함
  // 공유 곡(모든 PC), 이 PC에 저장한 곡, 방금 불러온 파일
  const library = { shared: [], sharedState: 'loading', local: [] };

  // MIDI 바이트로 곡 열기. origin: 'file'(저장 안 한 파일) | 'local'(이 PC에 저장) | 'shared'(공유 곡)
  function openMidiBytes(title, bytes, origin, id) {
    const parsed = window.parseMidi(bytes);
    if (!parsed.notes.length) throw new Error('이 파일에는 연주할 음표가 없어요.');
    state.rawMidi = { name: title, parsed, bytes, origin, id: id || null };
    applyMidi();
    return parsed;
  }

  function loadMidiFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const name = file.name.replace(/\.(mid|midi|rmi)$/i, '');
        chooseSeq++;
        const parsed = openMidiBytes(name, reader.result, 'file');
        state.selectValue = '__file';
        renderSongSelect();
        toast(`'${name}' 불러왔어요 (음표 ${parsed.notes.length}개). 💾 저장하면 이 PC의 곡 목록에 남아요.`, 4000);
      } catch (e) {
        toast('파일을 열 수 없어요: ' + e.message, 4000);
      }
    };
    reader.readAsArrayBuffer(file);
  }

  function applyMidi() {
    const raw = state.rawMidi;
    if (!raw) return;
    const notes = raw.parsed.notes.map((n) => Object.assign({}, n));
    assignHands(notes, settings.splitMode);
    // 저장하기 전·후로 기록이 이어지도록, 공유 곡이 아니면 이름으로 구분한다
    setSong(raw.name, notes, 'file', raw.origin === 'shared' ? 'shared:' + raw.id : 'file:' + raw.name, raw.parsed.pedals, raw.parsed.beats);
    updateSaveButton();
  }

  function renderSongSelect() {
    const sel = $('songSelect');
    sel.innerHTML = '';
    const group = (label) => {
      const g = document.createElement('optgroup');
      g.label = label;
      sel.appendChild(g);
      return g;
    };
    const note = (g, text) => {
      const o = new Option(text, '');
      o.disabled = true;
      g.appendChild(o);
    };

    const g1 = group('기본 연습곡');
    window.BUILTIN_SONGS.forEach((s) => g1.appendChild(new Option('🎵 ' + s.title, s.id)));

    const g2 = group('공유 곡 (모든 PC)');
    if (library.sharedState === 'loading') note(g2, '불러오는 중…');
    else if (library.sharedState === 'file') note(g2, '(웹 주소로 열었을 때 보여요)');
    else if (!library.shared.length) note(g2, library.sharedState === 'ok' ? '(아직 없어요)' : '(불러오지 못했어요)');
    library.shared.forEach((s) => {
      g2.appendChild(new Option('🌐 ' + s.title + (s.composer ? ' — ' + s.composer : ''), 'shared:' + s.id));
    });
    if (library.sharedState !== 'file') g2.appendChild(new Option('🔄 공유 곡 새로 고침', '__refresh'));

    const g3 = group('이 PC에 저장한 곡');
    if (!library.local.length) note(g3, '(없음 — 파일을 열고 💾 저장)');
    library.local.forEach((s) => g3.appendChild(new Option('💾 ' + s.title, 'local:' + s.id)));

    if (state.rawMidi && state.rawMidi.origin === 'file') {
      group('불러온 파일 (저장 안 함)').appendChild(new Option('📄 ' + state.rawMidi.name, '__file'));
    }

    sel.value = state.selectValue || '';
    if (sel.value !== state.selectValue) sel.value = window.BUILTIN_SONGS[0].id;
  }

  async function refreshShared(force) {
    library.sharedState = 'loading';
    renderSongSelect();
    try {
      const r = await window.SongLibrary.loadShared(force);
      library.shared = r.songs;
      library.sharedState = r.available ? 'ok' : r.reason || 'error';
    } catch (e) {
      library.shared = [];
      library.sharedState = 'error';
    }
    renderSongSelect();
  }

  async function refreshLocal() {
    try {
      library.local = await window.SongLibrary.listLocal();
    } catch (e) {
      library.local = [];
    }
    renderSongSelect();
  }

  let chooseSeq = 0; // 곡을 여러 번 고르면 마지막에 고른 것만 연다
  async function chooseSong(v) {
    const my = ++chooseSeq;
    // 곡을 받아 오는 사이에 레슨을 시작했으면 곡은 바꾸지 않고 고른 것만 기억했다가, 레슨이 끝나면 연다
    const skip = () => {
      if (my !== chooseSeq) return true;
      if (state.lesson) state.selectValue = v;
      return !!state.lesson;
    };
    try {
      if (v === '__refresh') {
        renderSongSelect();
        await refreshShared(true);
        toast(`공유 곡 ${library.shared.length}곡을 불러왔어요.`);
        return;
      }
      if (v === '__file') {
        applyMidi();
      } else if (v.startsWith('shared:')) {
        const song = library.shared.find((x) => 'shared:' + x.id === v);
        if (!song) throw new Error('공유 곡을 찾을 수 없어요. 🔄 새로 고침을 눌러 보세요.');
        toast(`'${song.title}' 불러오는 중…`);
        const bytes = await window.SongLibrary.fetchSharedBytes(song);
        if (skip()) return;
        openMidiBytes(song.title, bytes, 'shared', song.id);
        $('toast').classList.remove('show');
      } else if (v.startsWith('local:')) {
        const rec = await window.SongLibrary.getLocal(v.slice(6));
        if (skip()) return;
        openMidiBytes(rec.title, rec.bytes, 'local', rec.id);
      } else {
        loadBuiltin(v);
      }
      state.selectValue = v;
      if (v !== '__file') {
        settings.songId = v;
        saveSettings();
      }
    } catch (e) {
      if (my !== chooseSeq) return;
      toast(e.message || String(e), 4000);
    }
    renderSongSelect();
    updateSaveButton();
  }

  // 💾 이 PC에 저장 / 🗑 이 PC에서 삭제
  function updateSaveButton() {
    const btn = $('saveSongBtn');
    const raw = state.rawMidi;
    const isFile = state.song && state.song.source === 'file' && raw;
    if (isFile && raw.origin === 'file') {
      btn.hidden = false;
      btn.textContent = '💾 이 PC에 저장';
      btn.dataset.action = 'save';
    } else if (isFile && raw.origin === 'local') {
      btn.hidden = false;
      btn.textContent = '🗑 저장 삭제';
      btn.dataset.action = 'delete';
    } else {
      btn.hidden = true;
    }
  }

  async function onSaveButton() {
    const raw = state.rawMidi;
    if (!raw) return;
    try {
      if ($('saveSongBtn').dataset.action === 'save') {
        const res = await window.SongLibrary.saveLocal(raw.name, raw.bytes);
        raw.origin = 'local';
        raw.id = res.id;
        state.selectValue = 'local:' + res.id;
        settings.songId = state.selectValue;
        saveSettings();
        await refreshLocal();
        toast(res.replaced ? `같은 이름의 저장된 곡을 새 파일로 바꿨어요.` : `'${raw.name}'을(를) 이 PC에 저장했어요. 다음에도 곡 목록에 있어요.`, 3500);
      } else {
        if (!confirm(`'${raw.name}'을(를) 이 PC의 곡 목록에서 지울까요? (연습 기록은 그대로 남아요)`)) return;
        await window.SongLibrary.removeLocal(raw.id);
        raw.origin = 'file';
        raw.id = null;
        state.selectValue = '__file';
        await refreshLocal();
        toast('이 PC의 곡 목록에서 지웠어요. 지금 화면의 곡은 계속 연습할 수 있어요.', 3500);
      }
    } catch (e) {
      toast('저장하지 못했어요: ' + (e.message || e), 4000);
    }
    renderSongSelect();
    updateSaveButton();
  }

  // 연습할 음표·화음 묶음을 다시 만든다 (손·모드·범위를 바꿨을 때)
  function rebuildPractice(atTime) {
    if (!state.song) return;
    state.userNotes = state.song.notes.filter(isUserNote);
    const groups = [];
    let cur = null;
    state.userNotes.forEach((n) => {
      if (!cur || n.start - cur.start > GROUP_WINDOW) {
        cur = { start: n.start, notes: [], pending: new Set(), done: false };
        groups.push(cur);
      }
      cur.notes.push(n);
    });
    state.groups = groups;
    seek(atTime === undefined ? state.t : atTime);
  }

  function resetStats() {
    state.stats = { hit: 0, miss: 0, wrong: 0 };
    state.practiceSec = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.score = 0;
    state.perfect = 0;
    state.judgeFx = null;
    state.lastRhythmHit = 0;
    updateScore();
  }

  function accuracyOf(s) {
    const total = s.hit + s.miss + s.wrong;
    return total ? Math.round((s.hit / total) * 100) : null;
  }

  // 지금까지의 연습을 현재 학생 기록으로 저장 (학생이 없거나 듣기 모드면 저장 안 함)
  function recordRun(section) {
    const s = state.stats;
    const acc = accuracyOf(s);
    if (!state.song || settings.mode === 'listen' || acc === null || !window.PracticeRecords) return null;
    return window.PracticeRecords.add({
      songKey: state.song.key,
      songTitle: state.song.title,
      mode: settings.mode,
      hand: settings.hand,
      speed: settings.speed,
      section: section || null,
      accuracy: acc,
      hit: s.hit,
      miss: s.miss,
      wrong: s.wrong,
      seconds: Math.round(state.practiceSec),
      score: settings.mode === 'rhythm' ? state.score : undefined,
      maxCombo: settings.mode === 'rhythm' ? state.maxCombo : undefined,
    });
  }

  // ---------------------------------------------------------------- 재생 제어
  function seek(t) {
    if (!state.song) return;
    releaseAllAuto();
    state.t = t;
    state.finished = false;
    state.waiting = false;
    const notes = state.song.notes;
    for (let i = lowerBound(notes, t - 1e-6); i < notes.length; i++) {
      notes[i].hit = false;
      notes[i].missed = false;
    }
    state.autoIdx = lowerBound(notes, t - 1e-6);
    state.groups.forEach((g) => {
      g.pending = g.start >= t - 1e-6 ? new Set(g.notes.map((n) => n.pitch)) : new Set();
      if (g.start >= t - 1e-6) { g.done = false; g.userHit = false; }
    });
    state.rhythmIdx = state.groups.findIndex((g) => g.start >= t - 1e-6);
    if (state.rhythmIdx < 0) state.rhythmIdx = state.groups.length;
    setSongPedal(false);
    clearRhythmSound();
    state.waitIdx = state.groups.findIndex((g) => g.start >= t - 1e-6);
    if (state.waitIdx < 0) state.waitIdx = state.groups.length;
    state.judgeIdx = lowerBound(state.userNotes, t - 1e-6);
  }

  function play() {
    if (!state.song) return;
    synth.ensure();
    $('resultOverlay').hidden = true;
    if (state.finished || state.t >= state.song.duration) {
      resetStats();
      seek(0);
    }
    if (state.t <= 0.001 && state.loopA === null) {
      state.t = -(state.lesson ? state.lesson.leadIn : settings.leadIn);
    }
    state.playing = true;
    state.lastFrame = performance.now();
    updatePlayButton();
  }

  function stop() {
    state.playing = false;
    state.waiting = false;
    setSongPedal(false);
    clearRhythmSound();
    releaseAllAuto();
    updatePlayButton();
  }

  function togglePlay() {
    if (state.playing) stop(); else play();
  }

  function restart() {
    const wasPlaying = state.playing;
    stop();
    resetStats();
    seek(state.loopA !== null ? state.loopA : 0);
    if (wasPlaying) play();
  }

  function finish() {
    stop();
    state.finished = true;
    if (settings.mode === 'listen') {
      if (state.lesson) { state.lesson.onFinish({ listen: true }); return; }
      toast('끝까지 들었어요.');
      return;
    }
    const s = state.stats;
    const acc = accuracyOf(s) || 0;
    const saved = recordRun(null);
    if (state.lesson) { state.lesson.onFinish({ accuracy: acc, stats: Object.assign({}, s), trace: state.lesson.trace }); return; }
    const note = $('resultRecord');
    if (!window.PracticeRecords || !window.PracticeRecords.current()) {
      note.textContent = '위에서 학생을 고르면 연습 기록이 저장돼요.';
    } else if (!saved || !saved.saved) {
      note.textContent = '저장 공간이 부족해서 기록을 저장하지 못했어요. 기록 창에서 백업 후 정리해 주세요.';
    } else if (saved.prevBest === null) {
      note.textContent = `${saved.student.name} 학생의 이 곡 첫 기록이에요! 📒`;
    } else if (acc > saved.prevBest) {
      note.textContent = `${saved.student.name} 학생 새 최고 기록! 🏆 (이전 최고 ${saved.prevBest}%)`;
    } else {
      note.textContent = `${saved.student.name} 학생 기록 저장 · 최고 기록 ${saved.prevBest}%`;
    }
    $('resultTitle').textContent = acc >= 90 ? '아주 잘했어요! 🎉' : acc >= 70 ? '잘했어요!' : '연습 완료!';
    $('resultAccuracy').textContent = acc + '%';
    $('resultDetail').textContent = settings.mode === 'rhythm'
      ? `점수 ${state.score} · 최대 콤보 ${state.maxCombo} · 완벽 ${state.perfect} · 좋아요 ${s.hit - state.perfect} · 놓침 ${s.miss}`
      : settings.mode === 'play'
        ? `맞음 ${s.hit} · 놓침 ${s.miss} · 틀림 ${s.wrong}`
        : `맞음 ${s.hit} · 틀림 ${s.wrong}`;
    const goal = window.PracticeRecords && window.PracticeRecords.todayInfo ? window.PracticeRecords.todayInfo() : null;
    $('resultGoal').textContent = goal ? goal.message : '';
    $('resultGoal').hidden = !goal;
    $('resultOverlay').hidden = false;
  }

  // ---------------------------------------------------------------- 자동 연주
  function autoNoteOn(n) {
    if (settings.soundAuto) synth.noteOn(n.pitch, n.velocity);
    if (state.midiOut) {
      try { state.midiOut.send([0x90, n.pitch, n.velocity || 90]); } catch (e) { /* 무시 */ }
    }
    state.autoActive.push(n);
  }

  function autoNoteOff(n) {
    if (settings.soundAuto && !state.pressed.has(n.pitch)) synth.noteOff(n.pitch);
    if (state.midiOut) {
      try { state.midiOut.send([0x80, n.pitch, 0]); } catch (e) { /* 무시 */ }
    }
  }

  function releaseAllAuto() {
    state.autoActive.forEach(autoNoteOff);
    state.autoActive = [];
    if (state.midiOut) {
      try { state.midiOut.send([0xb0, 123, 0]); } catch (e) { /* 무시 */ }
    }
  }

  function triggerAuto() {
    const notes = state.song.notes;
    const hold = settings.mode === 'wait' && state.waiting && state.groups[state.waitIdx]
      ? state.groups[state.waitIdx].start - 0.03
      : Infinity;
    while (state.autoIdx < notes.length) {
      const n = notes[state.autoIdx];
      if (n.start > state.t || n.start >= hold) break;
      state.autoIdx++;
      if (isUserNote(n)) continue;
      autoNoteOn(n);
    }
    state.autoActive = state.autoActive.filter((n) => {
      if (n.end <= state.t) {
        autoNoteOff(n);
        return false;
      }
      return true;
    });
  }

  // ---------------------------------------------------------------- 서스테인 페달
  function applySustain() {
    synth.setSustain(state.pedalUser || state.pedalSong);
  }

  function setUserPedal(down) {
    if (state.pedalUser === down) return;
    state.pedalUser = down;
    applySustain();
    const r = state.rec;
    if (r) {
      const at = (performance.now() - r.t0) / 1000;
      if (down && r.pedalOpen === null) r.pedalOpen = at;
      else if (!down && r.pedalOpen !== null) { r.pedals.push({ start: r.pedalOpen, end: at }); r.pedalOpen = null; }
    }
  }

  function setSongPedal(down) {
    if (state.pedalSong === down) return;
    state.pedalSong = down;
    applySustain();
    if (state.midiOut) {
      try { state.midiOut.send([0xb0, 64, down ? 127 : 0]); } catch (e) { /* 무시 */ }
    }
  }

  function songPedalAt(t) {
    const list = state.song ? state.song.pedals : null;
    if (!list || !list.length) return false;
    for (let i = 0; i < list.length; i++) {
      if (list[i].start > t) return false;
      if (t < list[i].end) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- 시간 진행
  function advance(dt) {
    const song = state.song;
    if (state.t >= 0) state.practiceSec += dt;
    let newT = state.t + dt * settings.speed;

    if (settings.mode === 'wait') {
      state.waiting = false;
      while (state.waitIdx < state.groups.length) {
        const g = state.groups[state.waitIdx];
        if (g.pending.size === 0) { state.waitIdx++; continue; }
        if (newT >= g.start) {
          newT = g.start;
          state.waiting = true;
        }
        break;
      }
    }

    if (state.loopA !== null && state.loopB !== null && newT >= state.loopB) {
      const acc = accuracyOf(state.stats);
      if (settings.mode !== 'listen' && acc !== null) {
        const saved = recordRun({ a: state.loopA, b: state.loopB });
        toast(`구간 한 바퀴 · 정확도 ${acc}%` + (saved && saved.saved ? ' · 기록 저장' : ''));
      }
      resetStats();
      seek(state.loopA);
      return;
    }

    // 레슨: 박자 소리 (기다리기에서는 박이 멈추므로 내지 않는다)
    if (state.lesson && state.lesson.metronome && settings.mode !== 'wait') {
      const { spb, num } = state.lesson;
      const beat = Math.floor(newT / spb + 1e-6);
      if (beat > Math.floor(state.t / spb + 1e-6) && newT < song.duration) synth.click(((beat % num) + num) % num === 0);
    }

    state.t = newT;
    setSongPedal(state.playing && songPedalAt(state.t));
    triggerAuto();

    if (settings.mode === 'rhythm') {
      const tol = hitWindow() * settings.speed;
      while (state.rhythmIdx < state.groups.length) {
        const g = state.groups[state.rhythmIdx];
        if (g.start + tol >= state.t) break;
        if (!g.done) {
          g.done = true;
          g.notes.forEach((n) => { n.missed = true; });
          state.stats.miss++;
          state.combo = 0;
          state.judgeFx = { text: '놓침', color: '#9aa3b8', born: performance.now() };
          updateScore();
        }
        state.rhythmIdx++;
      }
    }

    if (settings.mode === 'play') {
      const tol = hitWindow() * settings.speed;
      while (state.judgeIdx < state.userNotes.length) {
        const n = state.userNotes[state.judgeIdx];
        if (n.start + tol >= state.t) break;
        if (!n.hit && !n.missed) {
          n.missed = true;
          state.stats.miss++;
          updateScore();
        }
        state.judgeIdx++;
      }
    }

    if (state.t > song.duration + 0.6) finish();
  }

  // ---------------------------------------------------------------- 입력 처리
  function soundMineOn(source) {
    if (settings.soundMine === 'on') return true;
    if (settings.soundMine === 'off') return false;
    return source !== 'midi';
  }

  function handleNoteOn(pitch, velocity, source) {
    // 박자 게임에서는 아무 건반이나 쳐도 되니, 앱 소리는 맞힌 음(곡의 음)으로 낸다
    const rhythmPlaying = settings.mode === 'rhythm' && state.playing && state.song;
    if (soundMineOn(source) && !rhythmPlaying) synth.noteOn(pitch, velocity);
    if (state.rec) {
      const n = { pitch, start: (performance.now() - state.rec.t0) / 1000, end: null, velocity: velocity || 90 };
      state.rec.notes.push(n);
      if (state.rec.open.has(pitch)) state.rec.open.get(pitch).end = n.start;
      state.rec.open.set(pitch, n);
    }
    let correct = null;
    // 레슨: 버튼으로 쓴 건반이 두 번 튀거나 옆 건반이 같이 눌린 것은 채점하지 않는다
    const ignored = state.lesson && state.lesson.ignores(pitch);
    if (state.song && state.playing && settings.mode !== 'listen' && !ignored) correct = judgePress(pitch);
    state.pressed.set(pitch, { correct });
    // 사용법 안내(튜토리얼)가 '건반을 눌러 보세요' 단계를 확인할 수 있게 알린다
    window.dispatchEvent(new CustomEvent('piano:note', { detail: { pitch, source } }));
  }

  function handleNoteOff(pitch, source) {
    if (soundMineOn(source)) synth.noteOff(pitch);
    if (state.rec && state.rec.open.has(pitch)) {
      state.rec.open.get(pitch).end = (performance.now() - state.rec.t0) / 1000;
      state.rec.open.delete(pitch);
    }
    state.pressed.delete(pitch);
  }

  function addEffect(n) {
    state.effects.push({ pitch: n.pitch, hand: n.hand, born: performance.now() });
  }

  // 레슨: 어떤 음을 언제 맞히고 틀렸는지 적어 두었다가 약한 곳을 찾는다. dt = 늦은 정도(초, 빠르면 음수)
  function trace(entry) {
    if (state.lesson) state.lesson.trace.push(Object.assign({ t: state.t }, entry));
  }

  function judgePress(pitch) {
    if (settings.mode === 'rhythm') return judgeRhythm();
    if (settings.mode === 'wait') {
      const g = state.groups[state.waitIdx];
      const early = g ? (g.start - state.t) / settings.speed : Infinity;
      // 레슨은 '칠 때까지 기다린다'고 안내하므로, 순서만 맞으면 일찍 눌러도 맞은 것으로 보고 그 음까지 바로 간다
      if (g && g.pending.has(pitch) && (state.waiting || early <= EARLY_WINDOW || state.lesson)) {
        if (state.lesson && early > EARLY_WINDOW) state.t = g.start;
        g.pending.delete(pitch);
        const n = g.notes.find((x) => x.pitch === pitch && !x.hit);
        if (n) { n.hit = true; addEffect(n); trace({ hit: true, note: n }); }
        state.stats.hit++;
        if (g.pending.size === 0) {
          state.waitIdx++;
          state.waiting = false;
        }
        updateScore();
        return true;
      }
      state.stats.wrong++;
      trace({ wrong: pitch, note: g ? g.notes.find((x) => !x.hit) : null });
      updateScore();
      return false;
    }

    // 따라치기
    const tol = hitWindow() * settings.speed;
    const list = state.userNotes;
    for (let i = lowerBound(list, state.t - tol); i < list.length && list[i].start <= state.t + tol; i++) {
      const n = list[i];
      if (n.pitch === pitch && !n.hit && !n.missed) {
        n.hit = true;
        addEffect(n);
        trace({ hit: true, note: n, dt: (state.t - n.start) / settings.speed });
        state.stats.hit++;
        updateScore();
        return true;
      }
    }
    state.stats.wrong++;
    trace({ wrong: pitch, note: null });
    updateScore();
    return false;
  }

  // 박자 게임에서 낸 소리를 끄는 타이머 (같은 음을 다시 맞히면 이전 타이머는 무시)
  const rhythmVoice = new Map();
  let rhythmTimers = [];
  function clearRhythmSound() {
    rhythmTimers.forEach(clearTimeout);
    rhythmTimers = [];
    rhythmVoice.forEach((_, p) => synth.noteOff(p));
    rhythmVoice.clear();
  }

  // 박자 게임: 음 높이와 상관없이 박자만 맞추면 된다. 화음은 한 번에 하나로 센다
  function judgeRhythm() {
    if (!state.song || !state.playing) return false;
    const tol = hitWindow() * settings.speed;
    const now = performance.now();
    // 화음을 여러 손가락으로 함께 누른 경우: 방금(80ms 안) 맞힌 묶음의 일부로 본다
    if (now - state.lastRhythmHit < 80) return true;
    // 준비 카운트다운 중에 누른 건 세지 않는다
    const first = state.groups[state.rhythmIdx];
    if (!first || state.t < first.start - tol) return null;
    let justHit = false;
    for (let i = state.rhythmIdx; i < state.groups.length; i++) {
      const g = state.groups[i];
      if (g.start - tol > state.t) break;
      if (g.done) { if (g.userHit) justHit = true; continue; }
      g.done = true;
      g.userHit = true;
      state.lastRhythmHit = now;
      g.notes.forEach((n) => { n.hit = true; addEffect(n); if (settings.soundMine !== 'off') synth.noteOn(n.pitch, n.velocity); });
      const late = Math.abs(state.t - g.start) / settings.speed;
      const perfect = late <= PERFECT_WINDOW;
      state.stats.hit++;
      state.combo++;
      state.maxCombo = Math.max(state.maxCombo, state.combo);
      if (perfect) state.perfect++;
      trace({ hit: true, note: g.notes[0], dt: (state.t - g.start) / settings.speed });
      state.score += (perfect ? 100 : 60) + Math.min(50, state.combo * 2);
      state.judgeFx = perfect
        ? { text: '완벽!', color: '#3ddc97', born: now }
        : { text: '좋아요', color: '#8fc1ff', born: now };
      // 소리는 음 길이만큼 낸 뒤 끈다
      g.notes.forEach((n) => {
        const token = (rhythmVoice.get(n.pitch) || 0) + 1;
        rhythmVoice.set(n.pitch, token);
        rhythmTimers.push(setTimeout(() => {
          if (rhythmVoice.get(n.pitch) === token) { rhythmVoice.delete(n.pitch); synth.noteOff(n.pitch); }
        }, Math.max(120, ((n.end - n.start) / settings.speed) * 1000)));
      });
      updateScore();
      return true;
    }
    // 화음을 여러 손가락으로 함께 누른 경우: 방금 맞힌 음 묶음이면 틀림으로 세지 않는다
    if (justHit) return true;
    state.stats.wrong++;
    trace({ wrong: null, note: null });
    state.combo = 0;
    state.judgeFx = { text: '빗나감', color: '#ff5d5d', born: now };
    updateScore();
    return false;
  }

  // 화면 건반 (터치·마우스)
  function pitchAt(x, y) {
    const L = state.layout;
    if (!L || y < L.hitY) return null;
    const blackBottom = L.hitY + L.keyH * 0.62;
    if (y <= blackBottom) {
      for (const k of L.blackKeys) if (x >= k.x && x < k.x + k.w) return k.pitch;
    }
    for (const k of L.whiteKeys) if (x >= k.x && x < k.x + k.w) return k.pitch;
    return null;
  }

  function canvasPoint(e) {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  canvas.addEventListener('pointerdown', (e) => {
    const [x, y] = canvasPoint(e);
    // 박자 게임 중에는 악보 위를 눌러도 이동하지 않고 박자로 친다
    const tapping = settings.mode === 'rhythm' && state.playing;
    if (!tapping && settings.staffMode !== 'off' && state.layout && y < (settings.staffMode === 'full' ? state.layout.hitY : staffHeight(state.layout.H, state.layout.hitY))) {
      if (!state.lesson && scoreClick(x, y)) e.preventDefault();
      return;
    }
    const p = pitchAt(x, y);
    if (p === null) {
      // 박자 게임 중에는 화면 아무 곳이나 눌러도 된다
      if (settings.mode === 'rhythm' && state.playing && state.song) {
        e.preventDefault();
        judgeRhythm();
        window.dispatchEvent(new CustomEvent('piano:note', { detail: { pitch: null, source: 'touch' } }));
      }
      return;
    }
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
    state.pointerNotes.set(e.pointerId, p);
    handleNoteOn(p, 90, 'touch');
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!state.pointerNotes.has(e.pointerId)) return;
    const [x, y] = canvasPoint(e);
    const p = pitchAt(x, y);
    const old = state.pointerNotes.get(e.pointerId);
    if (p === old) return;
    if (old !== null) handleNoteOff(old, 'touch');
    state.pointerNotes.set(e.pointerId, p);
    if (p !== null) handleNoteOn(p, 90, 'touch');
  });

  const endPointer = (e) => {
    if (!state.pointerNotes.has(e.pointerId)) return;
    const old = state.pointerNotes.get(e.pointerId);
    state.pointerNotes.delete(e.pointerId);
    if (old !== null) handleNoteOff(old, 'touch');
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  // 컴퓨터 키보드
  function isTyping(e) {
    const tag = e.target && e.target.tagName;
    return tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';
  }

  window.addEventListener('keydown', (e) => {
    if (!$('recDialog').hidden && e.code === 'Escape') { $('recDialog').hidden = true; return; }
    if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (window.PracticeRecords && window.PracticeRecords.isOpen()) return;
    if (window.PianoGuide && window.PianoGuide.blocksKeys(e)) return;
    if (window.PianoLesson && window.PianoLesson.handleKey(e)) return;
    if (!$('recDialog').hidden) { if (e.code === 'Escape') $('recDialog').hidden = true; return; }
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); return; }
    if (e.code === 'Home') { e.preventDefault(); restart(); return; }
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      e.preventDefault();
      if (state.song) seek(clamp(state.t + (e.code === 'ArrowLeft' ? -3 : 3), 0, state.song.duration));
      return;
    }
    if (e.code === 'Escape') { $('settingsPanel').hidden = true; return; }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { setUserPedal(true); return; }
    if (e.repeat) return;
    if (e.code === 'KeyN') { toggleStaff(); return; }
    if (e.code === 'KeyZ' || e.code === 'KeyX') {
      state.octave = clamp(state.octave + (e.code === 'KeyZ' ? -1 : 1), 1, 7);
      toast(`컴퓨터 키보드: ${noteName((state.octave + 1) * 12, true, 'solfege')}부터`);
      return;
    }
    if (e.code in KEY_MAP && !state.keyCodes.has(e.code)) {
      const p = (state.octave + 1) * 12 + KEY_MAP[e.code];
      if (p > 127) return;
      state.keyCodes.set(e.code, p);
      handleNoteOn(p, 90, 'keyboard');
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { setUserPedal(false); return; }
    if (!state.keyCodes.has(e.code)) return;
    const p = state.keyCodes.get(e.code);
    state.keyCodes.delete(e.code);
    handleNoteOff(p, 'keyboard');
  });

  window.addEventListener('blur', () => {
    setUserPedal(false);
    state.keyCodes.forEach((p) => handleNoteOff(p, 'keyboard'));
    state.keyCodes.clear();
  });

  // USB 건반 (Web MIDI)
  function onMidiMessage(e) {
    const [status, d1, d2] = e.data;
    const type = status & 0xf0;
    if (type === 0x90 && d2 > 0) handleNoteOn(d1, d2, 'midi');
    else if (type === 0x80 || (type === 0x90 && d2 === 0)) handleNoteOff(d1, 'midi');
    else if (type === 0xb0 && d1 === 64) setUserPedal(d2 >= 64);
  }

  function refreshMidi() {
    const access = state.midiAccess;
    if (!access) return;
    const inputs = Array.from(access.inputs.values());
    const outputs = Array.from(access.outputs.values());

    const inSel = $('midiInSelect');
    const outSel = $('midiOutSelect');
    inSel.innerHTML = '<option value="all">연결된 모든 건반</option>';
    outSel.innerHTML = '<option value="none">보내지 않음</option>';
    inputs.forEach((i) => inSel.add(new Option(i.name || '이름 없는 장치', i.id)));
    outputs.forEach((o) => outSel.add(new Option(o.name || '이름 없는 장치', o.id)));
    inSel.value = inputs.some((i) => i.id === settings.midiIn) ? settings.midiIn : 'all';
    outSel.value = outputs.some((o) => o.id === settings.midiOut) ? settings.midiOut : 'none';

    const active = [];
    inputs.forEach((input) => {
      const use = inSel.value === 'all' || inSel.value === input.id;
      input.onmidimessage = use ? onMidiMessage : null;
      if (use) active.push(input.name || '건반');
    });
    state.midiOut = outputs.find((o) => o.id === outSel.value) || null;
    state.midiInputCount = active.length;

    const el = $('midiStatus');
    if (active.length) {
      el.textContent = '🎹 건반 연결됨: ' + active.join(', ');
      el.className = 'ok';
    } else {
      el.textContent = '건반 없음 — 화면 건반을 누르거나 컴퓨터 키보드(A~K)로 칠 수 있어요';
      el.className = '';
    }
    window.dispatchEvent(new CustomEvent('piano:midi')); // 레슨 화면이 건반 조작 안내를 켜고 끈다
  }

  async function initMidi() {
    const el = $('midiStatus');
    if (!navigator.requestMIDIAccess) {
      el.textContent = '이 브라우저는 건반 연결을 지원하지 않아요. 크롬이나 엣지에서 열어 주세요.';
      return;
    }
    try {
      state.midiAccess = await navigator.requestMIDIAccess({ sysex: false });
      state.midiAccess.onstatechange = refreshMidi;
      refreshMidi();
    } catch (e) {
      el.textContent = '건반 연결 권한이 없어요 (주소창 왼쪽 아이콘에서 MIDI 허용). 화면 건반·컴퓨터 키보드로는 칠 수 있어요.';
    }
  }

  // ---------------------------------------------------------------- 화면 배치
  function computeLayout() {
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    const keyH = Math.max(36, Math.round((H * settings.keyHeight) / 100));
    const hitY = H - keyH;
    const [lo, hi] = getRange();

    let whites = 0;
    for (let p = lo; p <= hi; p++) if (!isBlack(p)) whites++;

    let areaW;
    let areaX;
    if (settings.fitMode === 'cm' && settings.screenCm > 0) {
      const pxPerCm = W / settings.screenCm;
      areaW = whites * (settings.whiteKeyMm / 10) * pxPerCm;
      areaX = (W - areaW) / 2 + settings.offsetCm * pxPerCm;
    } else {
      areaW = (W * settings.widthPct) / 100;
      areaX = (W - areaW) / 2 + (W * settings.offsetPct) / 100;
    }

    const ww = areaW / whites;
    const bw = ww * 0.58;
    const keys = {};
    const whiteKeys = [];
    const blackKeys = [];
    let wi = 0;
    for (let p = lo; p <= hi; p++) {
      if (isBlack(p)) {
        const k = { pitch: p, x: areaX + wi * ww - bw / 2, w: bw, black: true };
        keys[p] = k;
        blackKeys.push(k);
      } else {
        const k = { pitch: p, x: areaX + wi * ww, w: ww, black: false };
        keys[p] = k;
        whiteKeys.push(k);
        wi++;
      }
    }
    return { W, H, keyH, hitY, lo, hi, ww, bw, areaX, areaW, keys, whiteKeys, blackKeys };
  }

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    state.dpr = dpr;
    state.layout = null;
  }
  new ResizeObserver(resize).observe(canvas);

  // ---------------------------------------------------------------- 그리기
  function roundRect(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawFinger(cx, cy, r, text, fill) {
    ctx.save();
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `bold ${Math.max(9, Math.round(r * 1.25))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#10131c';
    ctx.fillText(String(text), cx, cy + r * 0.08);
    ctx.restore();
  }

  function draw(now) {
    if (!state.layout) state.layout = computeLayout();
    const L = state.layout;
    const { W, H, hitY, keyH, keys } = L;
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

    // 배경과 건반 줄
    ctx.fillStyle = '#101218';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#0b0d12';
    L.blackKeys.forEach((k) => ctx.fillRect(k.x, 0, k.w, hitY));
    L.whiteKeys.forEach((k) => {
      const pc = k.pitch % 12;
      if (pc === 0 || pc === 5) {
        ctx.fillStyle = pc === 0 ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.045)';
        ctx.fillRect(Math.round(k.x), 0, 1, hitY);
      }
    });

    // 위치 맞춤 선
    if (settings.showGuides) {
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      L.whiteKeys.forEach((k) => {
        if (k.pitch % 12 !== 0) return;
        ctx.fillStyle = 'rgba(61,220,151,0.85)';
        ctx.fillRect(Math.round(k.x) - 1, 0, 2, H);
        ctx.fillText(noteName(k.pitch, true, settings.labels === 'letter' ? 'letter' : 'solfege'), k.x + 5, 8);
      });
      ctx.fillStyle = 'rgba(255,93,93,0.9)';
      ctx.fillRect(Math.round(L.areaX) - 2, 0, 3, H);
      ctx.fillRect(Math.round(L.areaX + L.areaW) - 1, 0, 3, H);
    }

    const song = state.song;
    const t = state.t;
    const look = settings.lookahead;
    const topY = settings.staffMode === 'full' ? hitY : settings.staffMode === 'split' ? staffHeight(H, hitY) : 0;
    // 안내 글자: 악보만 볼 때는 아래에 두되, 맨 아랫줄을 치는 중이면 위로 옮겨 음표를 가리지 않는다
    const full = settings.staffMode === 'full';
    const sheetH = full && W < 600 ? hitY - 60 : topY; // 휴대폰은 악보 아래에 안내 글자 자리를 비워 둔다
    const pillY = !full ? topY + 16 : sheetH < topY || !state.sheet || !state.sheet.lowRow ? hitY - 56 : 8;
    const pps = (hitY - topY) / look;

    // 페달 구간 (왼쪽 끝 세로 띠)
    if (song && settings.showPedal && song.pedals.length) {
      ctx.fillStyle = 'rgba(61,220,151,0.55)';
      song.pedals.forEach((pd) => {
        if (pd.end < t || pd.start > t + look) return;
        const yb = Math.min(hitY, hitY - (pd.start - t) * pps);
        const yt = Math.max(topY, hitY - (pd.end - t) * pps);
        if (yb - yt > 1) { roundRect(3, yt, 8, yb - yt - 2, 3); ctx.fill(); }
      });
    }

    // 떨어지는 음표
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, topY, W, hitY - topY);
    ctx.clip();
    if (song) {
      const notes = song.notes;
      const listen = settings.mode === 'listen';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      for (let i = lowerBound(notes, t - song.maxDur - 0.01); i < notes.length; i++) {
        const n = notes[i];
        if (n.start > t + look) break;
        if (n.end < t) continue;
        const k = keys[n.pitch];
        if (!k) continue;
        const yBottom = Math.min(hitY, hitY - (n.start - t) * pps);
        const yTop = hitY - (n.end - t) * pps;
        if (yBottom - yTop < 1) continue;
        const user = !listen && isUserNote(n);
        const pad = k.black ? 1 : Math.max(1, k.w * 0.08);
        const x = k.x + pad;
        const w = k.w - pad * 2;

        let fill = HAND_COLOR[n.hand] || HAND_COLOR.R;
        ctx.globalAlpha = user || listen ? 1 : 0.32;
        if (n.missed) fill = '#5b6273';
        else if (n.hit) fill = HAND_LIGHT[n.hand] || HAND_LIGHT.R;
        ctx.fillStyle = fill;
        roundRect(x, yTop, w, yBottom - yTop, Math.min(7, w / 3));
        ctx.fill();
        if (k.black && (user || listen)) {
          ctx.strokeStyle = 'rgba(0,0,0,0.45)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

        // 레슨에서는 손가락 번호가 먼저. 이름까지 들어갈 자리가 없으면 번호만 쓴다
        const finger = state.lesson && state.lesson.fingers && (user || listen) && w >= 13 ? n.finger : null;
        const fr = Math.min(17, w * 0.42);
        const named = settings.labels !== 'none' && w >= 13 && yBottom - yTop >= (finger ? 26 + fr * 2 : 18) && (user || listen);
        if (named) {
          const fs = Math.min(18, Math.floor(w * 0.6));
          ctx.font = `bold ${fs}px sans-serif`;
          ctx.fillStyle = 'rgba(6,16,31,0.85)';
          ctx.fillText(noteName(n.pitch, false), x + w / 2, yBottom - 3);
        }
        if (finger) drawFinger(x + w / 2, yBottom - fr - 3 - (named ? Math.min(18, Math.floor(w * 0.6)) + 3 : 0), fr, finger, '#ffffff');
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();

    if (settings.staffMode !== 'off') {
      // 악보 그리기에서 문제가 생겨도 연습 화면은 멈추지 않게 한다
      try { drawScore(W, sheetH); } catch (e) { if (!state.sheetErrorShown) { state.sheetErrorShown = true; console.error(e); toast('이 곡은 악보로 그리지 못했어요.'); } }
    }

    // 판정선
    const waitingGroup = settings.mode === 'wait' && state.waiting ? state.groups[state.waitIdx] : null;
    const pulse = 0.5 + 0.5 * Math.sin(now / 160);
    ctx.fillStyle = waitingGroup ? `rgba(255,255,255,${0.35 + 0.4 * pulse})` : 'rgba(255,255,255,0.28)';
    ctx.fillRect(0, hitY - 2, W, 2);

    // 맞혔을 때 빛 효과
    state.effects = state.effects.filter((fx) => now - fx.born < 380);
    state.effects.forEach((fx) => {
      const k = keys[fx.pitch];
      if (!k) return;
      const a = 1 - (now - fx.born) / 380;
      const cx = k.x + k.w / 2;
      const r = Math.max(26, k.w * 1.6) * (1.2 - a * 0.4);
      const grad = ctx.createRadialGradient(cx, hitY, 0, cx, hitY, r);
      grad.addColorStop(0, `rgba(255,255,255,${0.75 * a})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(cx - r, hitY - r, r * 2, r);
    });

    // 건반 색 정하기
    const autoKeys = new Map();
    state.autoActive.forEach((n) => autoKeys.set(n.pitch, n.hand));
    const waitKeys = new Map();
    const hints = !(state.lesson && state.lesson.hideHints); // 레슨 시험에서는 정답 건반을 알려 주지 않는다
    if (waitingGroup && hints) waitingGroup.notes.forEach((n) => { if (waitingGroup.pending.has(n.pitch)) waitKeys.set(n.pitch, n.hand); });

    const marks = state.lesson ? state.lesson.marks : null; // 음 → { text, hand } (설명·힌트로 짚어 줄 건반)
    function keyFill(k) {
      const pr = state.pressed.get(k.pitch);
      if (pr) {
        if (pr.correct === true) return '#3ddc97';
        if (pr.correct === false) return '#ff5d5d';
        return '#8fc1ff';
      }
      if (waitKeys.has(k.pitch)) {
        const c = HAND_COLOR[waitKeys.get(k.pitch)];
        ctx.globalAlpha = 0.45 + 0.55 * pulse;
        return c;
      }
      if (autoKeys.has(k.pitch)) {
        ctx.globalAlpha = 0.75;
        return HAND_COLOR[autoKeys.get(k.pitch)] || HAND_COLOR.R;
      }
      if (marks && marks.has(k.pitch)) return marks.get(k.pitch).color || HAND_COLOR[marks.get(k.pitch).hand] || HAND_COLOR.R;
      return null;
    }

    // 건반 영역 바깥
    ctx.fillStyle = '#05060a';
    ctx.fillRect(0, hitY, W, keyH);

    // 흰 건반
    const labelFs = Math.min(18, Math.floor(L.ww * 0.5));
    L.whiteKeys.forEach((k) => {
      ctx.fillStyle = '#f3f2ee';
      ctx.fillRect(k.x + 0.5, hitY, k.w - 1, keyH);
      const c = keyFill(k);
      if (c) {
        ctx.fillStyle = c;
        ctx.fillRect(k.x + 0.5, hitY, k.w - 1, keyH);
        ctx.globalAlpha = 1;
      }
      if (settings.labels !== 'none' && labelFs >= 8 && keyH >= 40) {
        const isC = k.pitch % 12 === 0;
        if (isC || L.ww >= 22) {
          ctx.font = `${isC ? 'bold ' : ''}${labelFs}px sans-serif`;
          ctx.fillStyle = isC ? '#30364a' : '#8a90a0';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(noteName(k.pitch, isC && L.ww >= 18), k.x + k.w / 2, hitY + keyH - 6);
        }
      }
    });

    // 검은 건반
    const bh = keyH * 0.62;
    L.blackKeys.forEach((k) => {
      ctx.fillStyle = '#1b1c22';
      ctx.fillRect(k.x, hitY, k.w, bh);
      const c = keyFill(k);
      if (c) {
        ctx.fillStyle = c;
        ctx.fillRect(k.x, hitY, k.w, bh);
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(k.x + k.w * 0.15, hitY + bh - 6, k.w * 0.7, 3);
      }
    });

    // 레슨: 건반 위에 손가락 번호나 짧은 글자
    if (state.lesson) {
      const badge = (p, text) => {
        const k = keys[p];
        if (!k || !text) return;
        const low = keyH - bh - (labelFs >= 8 && settings.labels !== 'none' ? labelFs + 8 : 6);
        const r = k.black ? Math.min(k.w * 0.42, 18) : Math.max(8, Math.min(k.w * 0.4, low / 2, 24));
        drawFinger(k.x + k.w / 2, k.black ? hitY + bh * 0.66 : hitY + bh + low / 2 + 1, r, text, '#ffffff');
      };
      if (marks) marks.forEach((m, p) => badge(p, m.text));
      if (waitingGroup && state.lesson.fingers) waitingGroup.notes.forEach((n) => { if (waitKeys.has(n.pitch)) badge(n.pitch, n.finger); });
    }

    // 건반 위 붉은 띠 (실제 피아노처럼)
    ctx.fillStyle = '#7a1f2b';
    ctx.fillRect(L.areaX, hitY, L.areaW, 3);

    // 기다리는 음 안내
    if (waitingGroup && waitKeys.size) {
      const fingerOf = (p) => {
        const n = state.lesson && waitingGroup.notes.find((x) => x.pitch === p);
        return n && n.finger ? ` (${n.finger}번)` : '';
      };
      const names = Array.from(waitKeys.keys()).sort((a, b) => a - b)
        .map((p) => noteName(p, !state.lesson, settings.labels === 'letter' ? 'letter' : 'solfege') + fingerOf(p));
      const msg = '이 건반을 눌러 주세요 ▸ ' + names.join(' · ');
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      let tw = ctx.measureText(msg).width + 36;
      if (tw > W - 16) { // 좁은 화면에서는 글자를 줄여 한 줄에 넣는다
        ctx.font = `bold ${Math.max(11, Math.floor(22 * (W - 52) / (tw - 36)))}px sans-serif`;
        tw = Math.min(W - 16, ctx.measureText(msg).width + 36);
      }
      ctx.fillStyle = 'rgba(16,18,24,0.85)';
      roundRect(W / 2 - tw / 2, pillY, tw, 44, 22);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(msg, W / 2, pillY + 23);
    }

    // 박자 게임: 판정 글자와 콤보
    if (settings.mode === 'rhythm' && song) {
      const fx = state.judgeFx;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (fx && now - fx.born < 650) {
        const a = 1 - (now - fx.born) / 650;
        ctx.globalAlpha = a;
        ctx.font = full ? 'bold 30px sans-serif' : 'bold 44px sans-serif';
        const jy = full ? pillY + 25 : hitY - 70 - (1 - a) * 20;
        const jw = ctx.measureText(fx.text).width + 40;
        const jx = full ? W / 2 - jw / 2 - 8 : W / 2; // 악보만 볼 때는 콤보와 나란히
        ctx.fillStyle = 'rgba(10,12,18,0.75)';
        roundRect(jx - jw / 2, jy - (full ? 23 : 32), jw, full ? 46 : 64, full ? 23 : 32);
        ctx.fill();
        ctx.fillStyle = fx.color;
        ctx.fillText(fx.text, jx, jy);
        ctx.globalAlpha = 1;
      }
      if (state.combo >= 2) {
        ctx.font = 'bold 30px sans-serif';
        const ct = state.combo + ' 콤보';
        const cw = ctx.measureText(ct).width + 36;
        ctx.fillStyle = 'rgba(10,12,18,0.75)';
        const cx = full ? W / 2 + cw / 2 + 8 : W / 2;
        roundRect(cx - cw / 2, pillY + 2, cw, 46, 23);
        ctx.fill();
        ctx.fillStyle = '#ffd166';
        ctx.fillText(ct, cx, pillY + 25);
      }
    }

    // 페달 표시 (밟고 있을 때)
    if (settings.showPedal && (state.pedalUser || state.pedalSong)) {
      const label = state.pedalUser ? '페달 ⬇' : '페달 (곡)';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const tw = ctx.measureText(label).width + 20;
      ctx.fillStyle = state.pedalUser ? 'rgba(61,220,151,0.9)' : 'rgba(61,220,151,0.55)';
      roundRect(16, hitY - 40, tw, 28, 14);
      ctx.fill();
      ctx.fillStyle = '#06140d';
      ctx.fillText(label, 26, hitY - 26);
    }

    // 녹음 중 표시
    if (state.rec) {
      const sec = (now - state.rec.t0) / 1000;
      const on = Math.floor(now / 500) % 2 === 0;
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(16,18,24,0.85)';
      roundRect(W - 200, pillY - 2, 184, 40, 20);
      ctx.fill();
      ctx.fillStyle = on ? '#ff5d5d' : '#7a2a2a';
      ctx.beginPath();
      ctx.arc(W - 178, pillY + 18, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText('녹음 중 ' + fmtTime(sec), W - 30, pillY + 18);
    }

    // 준비 카운트다운
    if (state.playing && t < 0) {
      const cy = full ? hitY / 2 : (topY + hitY) / 2;
      ctx.fillStyle = 'rgba(16,18,24,0.85)';
      ctx.beginPath();
      ctx.arc(W / 2, cy, 60, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = 'bold 72px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      // 레슨에서는 초가 아니라 남은 박을 센다
      ctx.fillText(String(Math.ceil(state.lesson ? -t / state.lesson.spb - 1e-6 : -t / settings.speed)), W / 2, cy + 4);
    }
  }

  // ---------------------------------------------------------------- 펼친 악보 (js/score.js)
  function staffHeight(H, hitY) {
    return Math.round(clamp(H * 0.5, 200, hitY * 0.62));
  }

  // 악보 크기(hs = 오선 반 칸 px) 정하기: 되도록 여러 줄(크게 3줄, 함께 2줄)이 한 쪽에 들어가면서 가장 큰 크기.
  // 읽기 어려울 만큼 작아지면(휴대폰은 가까이서 보니 조금 작아도 된다) 줄 수를 줄인다.
  function fitSheet(model, width, h, key) {
    const View = window.ScoreView;
    const smallest = width < 560 ? 3.25 : 4.75;
    const widest = Math.max.apply(null, model.measures.map((m) => m.need + Math.abs(m.sf) * 2.2)) + 15;
    const biggest = Math.max(3, Math.min(9, Math.floor(Math.min(h / 36, width / widest) * 4) / 4));
    let fallback = null;
    for (let rows = settings.staffMode === 'full' ? 3 : 2; rows > 1; rows--) {
      for (let hs = Math.min(biggest, Math.floor((h / rows / 36) * 4) / 4); hs >= smallest; hs -= 0.25) {
        const systems = View.layout(model, width, hs);
        if (systems.some((s) => s.height * hs > h)) continue;
        const pages = View.paginate(systems, hs, h).slice(0, -1); // 마지막 쪽은 줄이 모자랄 수 있다
        if (pages.filter((p) => p.systems.length >= rows).length >= pages.length * 0.6) return { key, hs, systems };
      }
    }
    for (let hs = biggest; hs >= 3; hs -= 0.25) {
      fallback = { key, hs, systems: View.layout(model, width, hs) };
      if (fallback.systems.every((s) => s.height * hs <= h)) break;
    }
    return fallback;
  }

  let scoreHits = [];
  function drawScore(W, h) {
    ctx.fillStyle = '#f7f4ec';
    ctx.fillRect(0, 0, W, h);
    const song = state.song;
    if (!song || !window.ScoreView) return;
    if (!state.sheet) {
      try { state.sheet = { model: window.ScoreView.build(song), cache: null }; } catch (e) { state.sheet = { error: e }; }
    }
    if (state.sheet.error) return;
    const key = W + '|' + h + '|' + settings.staffMode;
    if (!state.sheet.cache || state.sheet.cache.key !== key) state.sheet.cache = fitSheet(state.sheet.model, W - 40, h, key);
    const { hs, systems } = state.sheet.cache;
    const listen = settings.mode === 'listen';
    const waitingGroup = settings.mode === 'wait' && state.waiting ? state.groups[state.waitIdx] : null;
    const waiting = waitingGroup ? new Set(waitingGroup.notes.filter((n) => waitingGroup.pending.has(n.pitch))) : null;
    const res = window.ScoreView.drawPage(ctx, state.sheet.model, systems, {
      x: 10, y: 0, w: W - 20, h, hs,
      beat: state.sheet.model.map.secToBeat(Math.max(0, state.t)),
      waiting,
      hit: (n) => n.hit,
      missed: (n) => n.missed,
      fingerOf: state.lesson && state.lesson.fingers ? (n) => (listen || isUserNote(n) ? n.finger : null) : null,
      faint: (n) => !listen && !isUserNote(n),
      colorOf(n) {
        if (n.missed) return '#6f7686';
        if (n.hit) return '#0b7a4b';
        if (!listen && !isUserNote(n)) return 'rgba(29,29,36,0.35)';
        return '#1d1d24';
      },
    });
    scoreHits = res.hits;
    state.sheet.lowRow = res.rowBottom > h - 60; // 안내 글자가 지금 치는 줄을 가리는지
    ctx.fillStyle = '#3a3a44';
    ctx.fillRect(0, h - 1, W, 1);
  }

  // 악보의 마디를 누르면 그 마디로 이동
  function scoreClick(x, y) {
    const hit = scoreHits.find((r) => x >= r.x0 && x < r.x1 && y >= r.y0 && y < r.y1);
    if (!hit || !state.song || !state.sheet || !state.sheet.model) return false;
    const sec = clamp(state.sheet.model.map.beatToSec(hit.beat), 0, state.song.duration);
    resetStats();
    seek(sec);
    return true;
  }

  // 🎼 버튼: 끄기 → 함께 보기 → 악보 크게 → 끄기
  function toggleStaff() {
    settings.staffMode = settings.staffMode === 'off' ? 'split' : settings.staffMode === 'split' ? 'full' : 'off';
    saveSettings();
    syncSettingInputs();
    updateSegs();
    toast(settings.staffMode === 'split' ? '🎼 악보와 떨어지는 음표를 같이 보여 줘요. 한 번 더 누르면 악보를 크게 보여 줘요.'
      : settings.staffMode === 'full' ? '🎼 악보를 크게 보여 줘요. 마디를 누르면 그 마디로 이동해요.' : '악보를 숨겼어요.', 3200);
  }

  // ---------------------------------------------------------------- 화면 갱신
  function updatePlayButton() {
    $('playBtn').textContent = state.playing ? '⏸ 멈춤' : '▶ 시작';
  }

  function updateScore() {
    const s = state.stats;
    const total = s.hit + s.miss + s.wrong;
    if (settings.mode === 'listen' || !total) {
      $('scoreLabel').textContent = settings.mode === 'listen' ? '듣기 모드' : '';
      return;
    }
    const acc = Math.round((s.hit / total) * 100);
    if (settings.mode === 'rhythm') {
      $('scoreLabel').textContent = `점수 ${state.score} · 콤보 ${state.combo} (최대 ${state.maxCombo}) · 놓침 ${s.miss} · 정확도 ${acc}%`;
      return;
    }
    $('scoreLabel').textContent = settings.mode === 'play'
      ? `맞음 ${s.hit} · 놓침 ${s.miss} · 틀림 ${s.wrong} · 정확도 ${acc}%`
      : `맞음 ${s.hit} · 틀림 ${s.wrong} · 정확도 ${acc}%`;
  }

  function updateProgress() {
    if (!state.song) return;
    const d = state.song.duration || 1;
    if (!state.seeking) $('progress').value = String(Math.round((clamp(state.t, 0, d) / d) * 1000));
    $('timeLabel').textContent = `${fmtTime(state.t)} / ${fmtTime(d)}`;
  }

  function updateLoopUi() {
    const region = $('loopRegion');
    const d = state.song ? state.song.duration || 1 : 1;
    $('loopABtn').textContent = state.loopA !== null ? 'A ' + fmtTime(state.loopA) : 'A';
    $('loopBBtn').textContent = state.loopB !== null ? 'B ' + fmtTime(state.loopB) : 'B';
    $('loopABtn').classList.toggle('on', state.loopA !== null);
    $('loopBBtn').classList.toggle('on', state.loopB !== null);
    if (state.loopA !== null && state.loopB !== null) {
      region.hidden = false;
      region.style.left = (state.loopA / d) * 100 + '%';
      region.style.width = ((state.loopB - state.loopA) / d) * 100 + '%';
    } else {
      region.hidden = true;
    }
  }

  function updateSegs() {
    document.querySelectorAll('#modeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.mode === settings.mode));
    document.querySelectorAll('#handSeg button').forEach((b) => b.classList.toggle('on', b.dataset.hand === settings.hand));
    document.querySelectorAll('#fitSeg button').forEach((b) => b.classList.toggle('on', b.dataset.fit === settings.fitMode));
    document.querySelectorAll('[data-fit-panel]').forEach((p) => { p.hidden = p.dataset.fitPanel !== settings.fitMode; });
    $('speedLabel').textContent = '속도 ' + Math.round(settings.speed * 100) + '%';
    $('staffBtn').classList.toggle('on', settings.staffMode !== 'off');
    $('staffBtn').classList.toggle('full', settings.staffMode === 'full');
  }

  function frame(now) {
    const dt = Math.min(0.1, (now - state.lastFrame) / 1000);
    state.lastFrame = now;
    if (state.playing && state.song) advance(dt);
    draw(now);
    updateProgress();
    requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------------- 도구 막대
  $('songSelect').addEventListener('change', (e) => {
    const v = e.target.value;
    e.target.blur();
    chooseSong(v);
  });

  $('saveSongBtn').addEventListener('click', onSaveButton);

  $('openFileBtn').addEventListener('click', () => $('fileInput').click());
  $('fileInput').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) loadMidiFile(f);
    e.target.value = '';
  });

  // 파일 끌어다 놓기
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => { e.preventDefault(); if (state.lesson) return; dragDepth++; $('dropHint').hidden = false; });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('dropHint').hidden = true; } });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    $('dropHint').hidden = true;
    const f = e.dataTransfer.files && e.dataTransfer.files[0];
    if (f && !state.lesson) loadMidiFile(f);
  });

  // 버튼을 누른 뒤 포커스를 풀어서 스페이스바가 버튼을 다시 누르지 않게 한다
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('button');
    if (b) b.blur();
  });

  // ---------------------------------------------------------------- 선생님 시범 녹음
  let recorded = null; // 녹음을 끝낸 곡 { notes, pedals, bytes }

  function startRecording() {
    synth.ensure();
    state.rec = { t0: performance.now(), notes: [], open: new Map(), pedals: [], pedalOpen: state.pedalUser ? 0 : null };
    $('recBtn').textContent = '⏹ 녹음 끝';
    $('recBtn').classList.add('recording');
    toast('녹음을 시작했어요. 건반으로 시범 연주를 해 주세요.', 3000);
  }

  function stopRecording() {
    const r = state.rec;
    state.rec = null;
    $('recBtn').textContent = '⏺ 녹음';
    $('recBtn').classList.remove('recording');
    if (!r) return;
    const endAt = (performance.now() - r.t0) / 1000;
    r.notes.forEach((n) => { if (n.end === null) n.end = endAt; });
    if (r.pedalOpen !== null) r.pedals.push({ start: r.pedalOpen, end: endAt });
    const notes = r.notes.filter((n) => n.end - n.start > 0.02);
    if (!notes.length) { toast('녹음된 음이 없어요. 건반을 친 뒤에 끝내 주세요.'); return; }
    // 첫 음 0.5초 전부터 시작하도록 앞의 빈 시간을 자른다
    const shift = Math.max(0, notes[0].start - 0.5);
    notes.forEach((n) => { n.start -= shift; n.end -= shift; n.hand = n.pitch >= 60 ? 'R' : 'L'; });
    const pedals = r.pedals
      .map((p) => ({ start: Math.max(0, p.start - shift), end: p.end - shift }))
      .filter((p) => p.end > p.start);
    const len = notes.reduce((m, n) => Math.max(m, n.end), 0);
    recorded = { notes, pedals };
    const d = new Date();
    const pad = (x) => String(x).padStart(2, '0');
    $('recTitle').value = `시범 연주 ${d.getMonth() + 1}-${d.getDate()} ${pad(d.getHours())}${pad(d.getMinutes())}`;
    $('recSummary').textContent = `음표 ${notes.length}개 · 길이 ${fmtTime(len)}${pedals.length ? ` · 페달 ${pedals.length}번` : ''} · 가운데 도(C4)부터 오른손, 그 아래는 왼손으로 나눴어요.`;
    $('recDialog').hidden = false;
    setTimeout(() => $('recTitle').select(), 30);
  }

  function recordedBytes() {
    const title = ($('recTitle').value || '시범 연주').trim().slice(0, 60) || '시범 연주';
    const bytes = window.writeMidi(recorded.notes, title, recorded.pedals);
    return { title, buffer: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
  }

  function closeRecDialog() { $('recDialog').hidden = true; }

  $('recBtn').addEventListener('click', () => (state.rec ? stopRecording() : startRecording()));
  $('recOpenBtn').addEventListener('click', () => {
    if (!recorded) return;
    const { title, buffer } = recordedBytes();
    try {
      openMidiBytes(title, buffer, 'file');
      state.selectValue = '__file';
      renderSongSelect();
      updateSaveButton();
      closeRecDialog();
      toast('녹음한 곡을 열었어요. 💾 이 PC에 저장을 누르면 곡 목록에 남아요.', 3500);
    } catch (e) { toast(e.message, 3500); }
  });
  $('recSaveBtn').addEventListener('click', async () => {
    if (!recorded) return;
    const { title, buffer } = recordedBytes();
    try {
      const res = await window.SongLibrary.saveLocal(title, buffer);
      await refreshLocal();
      await chooseSong('local:' + res.id);
      closeRecDialog();
      toast(`'${title}'을(를) 이 PC의 곡 목록에 저장했어요.`, 3500);
    } catch (e) { toast('저장하지 못했어요: ' + (e.message || e), 4000); }
  });
  $('recDownloadBtn').addEventListener('click', () => {
    if (!recorded) return;
    const { title, buffer } = recordedBytes();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([buffer], { type: 'audio/midi' }));
    a.download = title.replace(/[\\/:*?"<>|]+/g, '_') + '.mid';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  });
  $('recCancelBtn').addEventListener('click', () => {
    if (confirm('녹음한 연주를 버릴까요?')) { recorded = null; closeRecDialog(); }
  });
  // 공유 곡 폴더에 올리는 GitHub 주소 (웹 주소로 열었을 때만)
  (function setUploadLink() {
    const link = $('recUploadLink');
    fetch('songs/index.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((idx) => {
      const repo = window.SongLibrary.detectRepo(idx && idx.repo);
      if (repo) link.href = `https://github.com/${repo}/upload/main/songs`;
      else link.closest('p').hidden = true;
    });
  })();

  $('staffBtn').addEventListener('click', toggleStaff);

  $('playBtn').addEventListener('click', togglePlay);
  $('restartBtn').addEventListener('click', restart);

  $('modeSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    settings.mode = b.dataset.mode;
    saveSettings();
    resetStats();
    rebuildPractice();
    updateSegs();
  });

  $('handSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    settings.hand = b.dataset.hand;
    saveSettings();
    resetStats();
    rebuildPractice();
    updateSegs();
  });

  function stepSpeed(dir) {
    let i = SPEEDS.findIndex((s) => Math.abs(s - settings.speed) < 0.001);
    if (i < 0) i = SPEEDS.indexOf(1);
    settings.speed = SPEEDS[clamp(i + dir, 0, SPEEDS.length - 1)];
    saveSettings();
    updateSegs();
  }
  $('slowerBtn').addEventListener('click', () => stepSpeed(-1));
  $('fasterBtn').addEventListener('click', () => stepSpeed(1));

  $('loopABtn').addEventListener('click', () => {
    if (!state.song) return;
    state.loopA = clamp(state.t, 0, state.song.duration);
    if (state.loopB !== null && state.loopB <= state.loopA) state.loopB = null;
    updateLoopUi();
    toast('반복 시작점(A)을 정했어요. 끝점에서 B를 누르세요.');
  });

  $('loopBBtn').addEventListener('click', () => {
    if (!state.song) return;
    const b = clamp(state.t, 0, state.song.duration);
    if (state.loopA === null) state.loopA = 0;
    if (b <= state.loopA + 0.3) { toast('끝점(B)은 시작점(A)보다 뒤여야 해요.'); return; }
    state.loopB = b;
    resetStats();
    seek(state.loopA);
    updateLoopUi();
    toast(`${fmtTime(state.loopA)} ~ ${fmtTime(state.loopB)} 구간을 반복해요.`);
  });

  $('loopClearBtn').addEventListener('click', () => {
    state.loopA = null;
    state.loopB = null;
    updateLoopUi();
  });

  const progress = $('progress');
  progress.addEventListener('pointerdown', () => { state.seeking = true; });
  progress.addEventListener('input', () => {
    if (!state.song) return;
    seek((Number(progress.value) / 1000) * state.song.duration);
  });
  progress.addEventListener('change', () => { state.seeking = false; progress.blur(); });
  window.addEventListener('pointerup', () => { state.seeking = false; });

  $('fullscreenBtn').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
  });

  $('resultRetryBtn').addEventListener('click', () => { $('resultOverlay').hidden = true; resetStats(); seek(0); play(); });
  $('resultCloseBtn').addEventListener('click', () => { $('resultOverlay').hidden = true; });

  // ---------------------------------------------------------------- 설정 창
  $('settingsBtn').addEventListener('click', () => { $('settingsPanel').hidden = !$('settingsPanel').hidden; });
  $('settingsCloseBtn').addEventListener('click', () => { $('settingsPanel').hidden = true; });

  $('fitSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    settings.fitMode = b.dataset.fit;
    saveSettings();
    state.layout = null;
    updateSegs();
  });

  const OUT_FORMAT = {
    lookahead: (v) => v + '초',
    keyHeight: (v) => v + '%',
    leadIn: (v) => v + '초',
    widthPct: (v) => v + '%',
    offsetPct: (v) => (v > 0 ? '+' : '') + v + '%',
    offsetCm: (v) => (v > 0 ? '+' : '') + v + 'cm',
  };

  function syncSettingInputs() {
    document.querySelectorAll('[data-setting]').forEach((el) => {
      const key = el.dataset.setting;
      const v = settings[key];
      if (el.type === 'checkbox') el.checked = !!v;
      else if (el.type === 'number') el.value = v ? String(v) : '';
      else if (el.tagName !== 'SELECT' || Array.from(el.options).some((o) => o.value === String(v))) el.value = String(v);
    });
    document.querySelectorAll('[data-out]').forEach((el) => {
      const key = el.dataset.out;
      el.textContent = OUT_FORMAT[key] ? OUT_FORMAT[key](settings[key]) : settings[key];
    });
  }

  function onSettingChange(key) {
    switch (key) {
      case 'range':
        state.layout = null;
        rebuildPractice();
        break;
      case 'midiIn':
      case 'midiOut':
        releaseAllAuto();
        refreshMidi();
        break;
      case 'splitMode':
        if (state.song && state.song.source === 'file') applyMidi();
        break;
      case 'staffMode':
        updateSegs();
        state.layout = null;
        break;
      case 'soundAuto':
        if (!settings.soundAuto) synth.allOff();
        break;
      default:
        state.layout = null;
    }
  }

  document.querySelectorAll('[data-setting]').forEach((el) => {
    const key = el.dataset.setting;
    el.addEventListener(el.tagName === 'SELECT' || el.type === 'checkbox' ? 'change' : 'input', () => {
      let v;
      if (el.type === 'checkbox') v = el.checked;
      else if (el.type === 'range' || el.type === 'number') v = el.value === '' ? 0 : Number(el.value);
      else v = el.value;
      if (typeof DEFAULTS[key] === 'number' && !Number.isFinite(v)) return;
      settings[key] = v;
      saveSettings();
      syncSettingInputs();
      onSettingChange(key);
    });
  });

  $('resetSettingsBtn').addEventListener('click', () => {
    const songId = settings.songId;
    Object.keys(settings).forEach((k) => delete settings[k]);
    Object.assign(settings, DEFAULTS, { songId });
    saveSettings();
    syncSettingInputs();
    updateSegs();
    refreshMidi();
    rebuildPractice();
    state.layout = null;
    toast('설정을 처음 상태로 되돌렸어요.');
  });

  // ---------------------------------------------------------------- 레슨 (js/lesson.js 에서 부른다)
  const lessonApi = {
    octave: 4, // 레슨 전의 컴퓨터 키보드 옥타브
    // 레슨 시작: 지금 설정을 따로 두고 잠깐 바꿔 쓴다
    enter() {
      if (state.lesson) return;
      stop();
      settingsBackup = Object.assign({}, settings);
      lessonApi.octave = state.octave;
      state.lesson = { spb: 1, num: 4, leadIn: 0, range: null, metronome: false, fingers: false, hideHints: false, marks: null, ignores: () => false, trace: [], onFinish() {} };
      $('settingsPanel').hidden = true;
      $('resultOverlay').hidden = true;
      state.layout = null;
    },
    // 레슨 끝: 설정과 치던 곡을 되돌린다
    exit() {
      if (!state.lesson) return;
      stop();
      synth.allOff();
      Object.assign(settings, settingsBackup);
      settingsBackup = null;
      state.lesson = null;
      state.octave = lessonApi.octave;
      state.layout = null;
      syncSettingInputs();
      updateSegs();
      lessonApi.restoreSong(state.selectValue || settings.songId);
    },
    async restoreSong(v) {
      const raw = state.rawMidi;
      if (raw && raw.id && v === raw.origin + ':' + raw.id) { applyMidi(); return; } // 이미 받아 둔 곡
      await chooseSong(v);
      if (state.lesson || (state.song && state.song.source !== 'lesson')) return;
      // 인터넷이 끊겨 곡을 못 받으면 기본 곡을 띄우되, 고른 곡은 잊지 않는다
      loadBuiltin('twinkle');
      settings.songId = v;
      saveSettings();
      renderSongSelect();
    },
    // 곡 올리기. song = { title, notes, spb, num, key }, use = 바꿔 쓸 설정, opts = state.lesson 에 넣을 값
    load(song, use, opts) {
      Object.assign(settings, use);
      Object.assign(state.lesson, { spb: song.spb, num: song.num, marks: null }, opts);
      setSong(song.title, song.notes.map((n) => Object.assign({}, n)), 'lesson', song.key, null, {
        segs: [{ beat: 0, sec: 0, spb: song.spb }],
        timeSigs: [{ beat: 0, num: song.num, den: 4 }],
        keySigs: [],
      });
      updateSegs();
    },
    // 처음부터 치기
    start(onFinish) {
      state.lesson.trace = [];
      state.lesson.onFinish = onFinish;
      stop();
      resetStats();
      seek(0);
      play();
      if (state.lesson.metronome && settings.mode !== 'wait') synth.click(true);
    },
    // 자유 연습에서 맞춰 둔 건반 크기·위치로 되돌린다 (전체 건반 보기)
    restoreFit() {
      ['fitMode', 'widthPct', 'offsetPct'].forEach((k) => { settings[k] = settingsBackup[k]; });
    },
    userLabels: () => (settingsBackup && settingsBackup.labels !== 'none' ? settingsBackup.labels : 'solfege'),
    // 곡 없이 건반만 쓰는 단계 (설명·건반 찾기)
    keysOnly(use, opts) {
      stop();
      Object.assign(settings, { staffMode: 'off' }, use);
      Object.assign(state.lesson, { marks: null, fingers: false, hideHints: false }, opts);
      state.song = null;
      $('songLabel').textContent = '';
      state.userNotes = [];
      state.groups = [];
      state.layout = null;
      resetStats();
    },
    range: getRange,
    setMarks(marks) { if (state.lesson) state.lesson.marks = marks; },
    markPressed(pitch, correct) { if (state.pressed.has(pitch)) state.pressed.get(pitch).correct = correct; },
    noteName,
  };

  // ---------------------------------------------------------------- 시작
  const wantedSong = settings.songId;
  window.PracticeRecords.init({
    toast,
    onStudentChange() {
      // 학생이 바뀌면 이전 학생의 점수가 섞이지 않게 처음부터
      stop();
      resetStats();
      seek(state.loopA !== null ? state.loopA : 0);
      $('resultOverlay').hidden = true;
    },
  });
  syncSettingInputs();
  updateSegs();
  // 기본 곡을 먼저 띄우고, 지난번에 고른 곡이 공유 곡·저장 곡이면 목록을 받은 뒤 다시 연다
  loadBuiltin(window.BUILTIN_SONGS.some((x) => x.id === wantedSong) ? wantedSong : 'twinkle');
  renderSongSelect();
  Promise.all([refreshLocal(), refreshShared(false)]).then(() => {
    if (/^(shared|local):/.test(wantedSong || '')) {
      const exists = wantedSong.startsWith('shared:')
        ? library.shared.some((x) => 'shared:' + x.id === wantedSong)
        : library.local.some((x) => 'local:' + x.id === wantedSong);
      if (exists && state.lesson) state.selectValue = wantedSong;
      else if (exists && !state.playing) chooseSong(wantedSong);
    }
  });
  initMidi();
  requestAnimationFrame(frame);

  // 테스트·디버깅용
  window.pianoApp = { state, settings, library, synth, handleNoteOn, handleNoteOff, play, stop, seek, chooseSong, refreshMidi, initMidi, lesson: lessonApi };
})();
