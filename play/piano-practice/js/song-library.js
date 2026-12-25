/*
 * 곡 보관함.
 *  - 공유 곡: 저장소의 songs/ 폴더. 모든 PC에서 보인다.
 *      1) songs/index.json 에 적힌 곡 (제목·작곡가 정보 포함)
 *      2) songs/ 폴더에 올리기만 하고 index.json 에 적지 않은 .mid 파일도 GitHub API로 찾아서 보여 준다
 *         (파일 이름이 곡 제목이 된다. 학교에서 여러 PC가 같이 써도 괜찮도록 1시간 동안 기억해 둔다)
 *  - 이 PC에 저장한 곡: 브라우저의 IndexedDB. 이 PC, 이 브라우저에서만 보인다.
 */
(function (global) {
  'use strict';

  const INDEX_URL = 'songs/index.json';
  const API_CACHE_KEY = 'piano-practice:shared-list:v1';
  const API_CACHE_MS = 60 * 60 * 1000;
  const DB_NAME = 'piano-practice';
  const STORE = 'songs';
  const MIDI_RE = /\.(mid|midi)$/i;

  // ---------------------------------------------------------------- 공유 곡
  // GitHub Pages 주소(계정.github.io/저장소/)에서 저장소 이름을 알아낸다
  function detectRepo(indexRepo) {
    if (indexRepo && /^[\w.-]+\/[\w.-]+$/.test(indexRepo)) return indexRepo;
    const host = /^([\w-]+)\.github\.io$/i.exec(location.hostname);
    if (!host) return null;
    const first = location.pathname.split('/').filter(Boolean)[0];
    if (!first || /\.html?$/i.test(first)) return host[1] + '/' + host[1] + '.github.io';
    return host[1] + '/' + first;
  }

  function titleFromFile(name) {
    return name.replace(MIDI_RE, '').replace(/[_]+/g, ' ').trim();
  }

  async function fetchIndex() {
    const res = await fetch(INDEX_URL, { cache: 'no-cache' });
    if (!res.ok) throw new Error('index ' + res.status);
    const data = await res.json();
    return data && Array.isArray(data.songs) ? data : { songs: [] };
  }

  async function fetchFolderListing(repo, force) {
    try {
      const cached = JSON.parse(localStorage.getItem(API_CACHE_KEY) || 'null');
      if (!force && cached && cached.repo === repo && Date.now() - cached.at < API_CACHE_MS) return cached.files;
    } catch (e) { /* 무시 */ }
    try {
      const res = await fetch(`https://api.github.com/repos/${repo}/contents/songs`, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!res.ok) throw new Error('api ' + res.status);
      const list = await res.json();
      const files = list
        .filter((f) => f.type === 'file' && MIDI_RE.test(f.name))
        .map((f) => ({ name: f.name, url: f.download_url }));
      try { localStorage.setItem(API_CACHE_KEY, JSON.stringify({ repo, at: Date.now(), files })); } catch (e) { /* 무시 */ }
      return files;
    } catch (e) {
      // 한도 초과 등으로 실패하면 예전에 기억해 둔 목록이라도 쓴다
      try {
        const cached = JSON.parse(localStorage.getItem(API_CACHE_KEY) || 'null');
        if (cached && cached.repo === repo) return cached.files;
      } catch (err) { /* 무시 */ }
      return null;
    }
  }

  // 반환: { songs: [{ id, title, composer, note, url }], available: bool, reason }
  async function loadShared(force) {
    if (location.protocol === 'file:') {
      return { songs: [], available: false, reason: 'file' };
    }
    let index = { songs: [] };
    let indexOk = true;
    try { index = await fetchIndex(); } catch (e) { indexOk = false; }

    const songs = [];
    const seen = new Set();
    index.songs.forEach((s) => {
      if (!s || !s.file || !MIDI_RE.test(s.file) || seen.has(s.file)) return;
      seen.add(s.file);
      songs.push({
        id: s.file,
        title: s.title || titleFromFile(s.file),
        composer: s.composer || '',
        note: s.note || '',
        url: 'songs/' + encodeURIComponent(s.file),
      });
    });

    const repo = detectRepo(index.repo);
    if (repo) {
      const files = await fetchFolderListing(repo, force);
      (files || []).forEach((f) => {
        if (seen.has(f.name)) return;
        seen.add(f.name);
        // 방금 올린 파일은 웹사이트 반영 전일 수 있어서 원본 주소(raw)로 받는다
        songs.push({ id: f.name, title: titleFromFile(f.name), composer: '', note: '', url: f.url });
      });
    }

    songs.sort((a, b) => a.title.localeCompare(b.title, 'ko'));
    return { songs, available: indexOk || songs.length > 0, reason: indexOk ? '' : 'noindex' };
  }

  async function fetchSharedBytes(song) {
    const res = await fetch(song.url, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`곡 파일을 받지 못했어요 (${res.status}). 방금 올린 곡이면 1~2분 뒤에 다시 해 보세요.`);
    return res.arrayBuffer();
  }

  // ---------------------------------------------------------------- 이 PC에 저장한 곡
  let dbPromise = null;
  function openDb() {
    if (!global.indexedDB) return Promise.reject(new Error('이 브라우저는 곡 저장을 지원하지 않아요.'));
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'id' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('곡 저장소를 열 수 없어요.'));
      });
      dbPromise.catch(() => { dbPromise = null; });
    }
    return dbPromise;
  }

  function tx(mode, fn) {
    return openDb().then((db) => new Promise((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const store = t.objectStore(STORE);
      let out;
      Promise.resolve(fn(store)).then((v) => { out = v; });
      t.oncomplete = () => resolve(out);
      t.onerror = () => reject(t.error || new Error('저장소 오류'));
      t.onabort = () => reject(t.error || new Error('저장 공간이 부족해요.'));
    }));
  }

  function req2promise(r) {
    return new Promise((resolve, reject) => {
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  }

  async function listLocal() {
    const all = await tx('readonly', (s) => req2promise(s.getAll()));
    return (all || [])
      .map((x) => ({ id: x.id, title: x.title, added: x.added, size: x.bytes ? x.bytes.byteLength : 0 }))
      .sort((a, b) => a.title.localeCompare(b.title, 'ko'));
  }

  async function getLocal(id) {
    const rec = await tx('readonly', (s) => req2promise(s.get(id)));
    if (!rec) throw new Error('저장한 곡을 찾을 수 없어요.');
    return rec;
  }

  // 같은 제목이 있으면 덮어쓴다
  async function saveLocal(title, bytes) {
    const all = await listLocal();
    const same = all.find((x) => x.title === title);
    const id = same ? same.id : Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    await tx('readwrite', (s) => req2promise(s.put({ id, title, bytes: bytes.slice(0), added: Date.now() })));
    return { id, replaced: !!same };
  }

  async function removeLocal(id) {
    await tx('readwrite', (s) => req2promise(s.delete(id)));
  }

  global.SongLibrary = {
    loadShared,
    fetchSharedBytes,
    listLocal,
    getLocal,
    saveLocal,
    removeLocal,
    detectRepo,
  };
})(typeof window !== 'undefined' ? window : globalThis);
