/* ============================================================
   독서활동상황 도우미
   책 찾는 순서: ① 전에 담았던 책 → ② books.js 목록 → ③ 인터넷
   인터넷 검색은 카카오 키가 있으면 카카오, 없으면 구글 도서를 씁니다.
   ============================================================ */
(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const STORE = 'toolbox.readingRecord.v1';
  const AREAS = {
    common:  { max: 500, path: '나이스 <b>[학급담임] - [학생생활] - [독서활동상황]</b>에 담임 선생님이 입력합니다.' },
    subject: { max: 250, path: '나이스 <b>[교과담임] - [성적처리] - [과목별 독서활동]</b>에 교과 선생님이 입력합니다.' }
  };

  // ===== 저장 =====
  const state = { area: 'common', etal: true, books: [], recent: [], key: '' };
  try { Object.assign(state, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch { /* 저장소를 못 쓰면 기본값 */ }
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { /* 무시 */ } };

  // ===== 글자 다루기 =====
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tidy = s => String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const norm = s => tidy(s).toLowerCase().replace(/[^0-9a-zㄱ-ㅎ가-힣\u3040-\u30ff\u4e00-\u9fff]/g, '');
  const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  const chosung = s => [...norm(s)].map(c => {
    const n = c.charCodeAt(0) - 0xac00;
    return n >= 0 && n < 11172 ? CHO[Math.floor(n / 588)] : c;
  }).join('');
  const hasHangul = s => /[가-힣]/.test(s);
  // 나이스 방식: 한글 3바이트, 영문·숫자·띄어쓰기 1바이트
  const bytes = s => new TextEncoder().encode(s).length;

  // ===== 양식 만들기 =====
  function authorText(raw) {
    const names = tidy(raw).split(/\s*[,;]\s*/).filter(Boolean);
    if (names.length < 2) return names[0] || '';
    return state.etal ? `${names[0]} 외` : names.join(', ');
  }
  function volumeText(raw) {
    const v = tidy(raw).replace(/권/g, '').replace(/\s*[-–—～∼]\s*/g, '~').replace(/\s*~\s*/g, '~').trim();
    return v ? ` ${v}권` : '';
  }
  const format = b => `${tidy(b.title)}(${authorText(b.author)})${volumeText(b.vol)}`;
  const complete = b => tidy(b.title) && authorText(b.author);
  const output = () => state.books.filter(complete).map(format).join(', ');

  // ===== 검색 ①②: 가지고 있는 목록 =====
  const builtin = (window.READING_BOOKS || '').split('\n').map(l => l.split('|').map(tidy))
    .filter(p => p[0] && p[1]).map(([title, author]) => ({ title, author, src: '도구 목록' }));

  function searchLocal(q) {
    const n = norm(q);
    if (!n) return [];
    const byCho = /^[ㄱ-ㅎ]{2,}$/.test(n);
    const words = tidy(q).split(' ').map(norm).filter(Boolean);
    const recent = state.recent.map(b => ({ ...b, src: '전에 담은 책' }));
    const scored = [];
    [...recent, ...builtin].forEach((b, i) => {
      const t = byCho ? chosung(b.title) : norm(b.title);
      const a = byCho ? chosung(b.author) : norm(b.author);
      let s = 0;
      if (t === n) s = 5;
      else if (t.startsWith(n)) s = 4;
      else if (t.includes(n)) s = 3;
      else if (a.includes(n)) s = 2;
      else if (words.length > 1 && words.every(w => (t + ' ' + a).includes(w))) s = 1;
      if (s) scored.push({ b, s: s * 1000 - i });
    });
    return dedupe(scored.sort((x, y) => y.s - x.s).map(x => x.b)).slice(0, 8);
  }
  const same = b => `${norm(b.title)}|${norm(b.author)}`;
  function dedupe(list, seen = new Set()) {
    return list.filter(b => !seen.has(same(b)) && seen.add(same(b)));
  }

  // ===== 검색 ③: 인터넷 =====
  // 서점식 꼬리말 정리: "아몬드(창비청소년문학 78)" → "아몬드"
  function cleanTitle(raw) {
    let t = tidy(raw).split(' : ')[0];
    for (let prev = ''; prev !== t;) { prev = t; t = t.replace(/\s*[([][^()[\]]*[)\]]\s*$/, '').trim(); }
    return t || tidy(raw);
  }
  const cleanAuthor = raw => tidy(raw).replace(/\s*\((지은이|원작|글|저|저자)\)/g, '').trim();
  const NOT_FOR_SCHOOL = /\[?BL\]?\b|19세|\(완결|완결\)|합본|\[세트|세트\s*[([]|전\s?\d+권/i;

  function arrange(items, q) {
    const n = norm(q);
    const words = tidy(q).split(' ').map(norm).filter(Boolean);
    let list = items.filter(b => b.title && !NOT_FOR_SCHOOL.test(b.raw || b.title)).filter(b => {
      const all = norm(b.title) + ' ' + norm(b.author);
      return all.includes(n) || words.every(w => all.includes(w));
    });
    // 같은 제목에 한글 저자가 있는 결과가 있으면, 저자가 없거나 영문인 결과는 뺌
    const good = new Set(list.filter(b => hasHangul(b.author)).map(b => norm(b.title)));
    list = list.filter(b => hasHangul(b.author) || !hasHangul(b.title) || !good.has(norm(b.title)));
    const rank = b => (norm(b.title) === n ? 4 : norm(b.title).startsWith(n) ? 3 : norm(b.title).includes(n) ? 2 : 1) + (hasHangul(b.author) ? .5 : 0);
    return dedupe(list.map((b, i) => ({ b, r: rank(b) - i / 1000 })).sort((x, y) => y.r - x.r).map(x => x.b)).slice(0, 12);
  }

  async function kakao(q, key, signal) {
    const url = 'https://dapi.kakao.com/v3/search/book?size=30&query=' + encodeURIComponent(q);
    const res = await fetch(url, { headers: { Authorization: 'KakaoAK ' + key }, signal });
    if (!res.ok) throw Object.assign(new Error('kakao'), { status: res.status });
    const data = await res.json();
    return data.documents.map(d => ({
      raw: d.title, title: cleanTitle(d.title), author: (d.authors || []).map(cleanAuthor).join(', '),
      src: [d.publisher, (d.datetime || '').slice(0, 4), d.translators && d.translators.length ? d.translators.join(', ') + ' 옮김' : ''].filter(Boolean).join(' · ')
    }));
  }

  // 구글 도서: 키가 필요 없는 옛 방식(JSONP). 짧은 시간에 여러 번 부르면 잠시 막힘
  let jsonpId = 0;
  function google(q) {
    return new Promise((resolve, reject) => {
      const cb = '__gbooks' + (++jsonpId);
      const s = document.createElement('script');
      const end = (fn, v) => { clearTimeout(timer); s.remove(); window[cb] = () => {}; fn(v); };
      const timer = setTimeout(() => end(reject, new Error('timeout')), 8000);
      window[cb] = data => end(resolve, data);
      s.onerror = () => end(reject, new Error('blocked'));
      const query = q.includes(' ') ? q : 'intitle:' + q;
      s.src = 'https://www.google.com/books/feeds/volumes?max-results=20&alt=json-in-script&callback=' + cb + '&q=' + encodeURIComponent(query);
      document.head.append(s);
    }).then(data => ((data.feed && data.feed.entry) || []).map(e => {
      const all = k => (e[k] || []).map(x => tidy(x.$t)).filter(Boolean);
      const titles = all('dc$title');
      return {
        raw: titles.join(' : '), check: true, title: cleanTitle(titles[0]), author: all('dc$creator').map(cleanAuthor).join(', '),
        src: [all('dc$publisher')[0], (all('dc$date')[0] || '').slice(0, 4)].filter(Boolean).join(' · ')
      };
    }));
  }

  const cache = new Map();
  let webTimer = 0, webTurn = 0, webAbort = null;

  function searchWeb(q) {
    clearTimeout(webTimer);
    if (webAbort) webAbort.abort();
    const turn = ++webTurn;
    const id = (state.key ? 'k:' : 'g:') + tidy(q);
    if (norm(q).length < 2 || /^[ㄱ-ㅎ]+$/.test(norm(q))) { view.web = []; view.status = ''; return; }
    if (cache.has(id)) { view.web = cache.get(id); view.status = 'done'; return; }
    view.web = []; view.status = 'wait';
    const run = async retried => {
      webAbort = new AbortController();
      try {
        const raw = state.key ? await kakao(tidy(q), state.key, webAbort.signal) : await google(tidy(q));
        const list = arrange(raw, q);
        cache.set(id, list);
        if (turn !== webTurn) return;
        view.web = list; view.status = 'done';
      } catch (err) {
        if (turn !== webTurn) return;
        if (!retried && !err.status) { webTimer = setTimeout(() => run(true), 2500); return; }
        view.status = err.status === 401 || err.status === 403 ? 'badkey' : 'fail';
      }
      draw();
    };
    webTimer = setTimeout(() => run(false), state.key ? 250 : 600);
  }

  // ===== 검색 목록 화면 =====
  const q = $('q'), drop = $('drop'), opts = $('opts');
  const view = { local: [], web: [], status: '', items: [], active: 0, open: false };

  function mark(text, query) {
    const i = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
    return i < 0 ? esc(text) : esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + query.length)) + '</mark>' + esc(text.slice(i + query.length));
  }

  function draw() {
    const query = tidy(q.value);
    const seen = new Set(view.local.map(same));
    const known = new Set(view.local.filter(b => b.author).map(b => norm(b.title)));
    const web = dedupe(view.web, seen).filter(b => hasHangul(b.author) || !known.has(norm(b.title)));
    view.items = [...view.local, ...web];
    if (query) view.items.push({ title: query, author: '', direct: true });
    view.active = Math.min(view.active, Math.max(0, view.items.length - 1));

    opts.innerHTML = view.items.map((b, i) => {
      const sel = i === view.active;
      const body = b.direct
        ? `<span class="t">‘${esc(b.title)}’ 직접 적기</span><span class="s">찾는 책이 없을 때 제목을 담고 저자를 적습니다</span>`
        : `<span class="t">${mark(b.title, query)}<span class="a">(${b.author ? mark(b.author, query) : '저자 정보 없음'})</span></span>` +
          `<span class="s">${esc(b.src || '')}</span>`;
      return `<li class="opt" role="option" id="opt-${i}" data-i="${i}" aria-selected="${sel}">${body}</li>`;
    }).join('');

    const where = state.key ? '카카오' : '구글 도서';
    $('drop-state').textContent = {
      wait: `${where}에서 더 찾는 중입니다.`,
      done: web.length ? '' : `${where}에는 더 나온 책이 없습니다.`,
      fail: `${where} 검색이 잠시 막혔습니다. 조금 뒤에 다시 입력하거나 직접 적어 주세요.`,
      badkey: '카카오 키가 맞지 않습니다. 맨 아래 ‘카카오 책 검색 연결’에서 키를 확인해 주세요.'
    }[view.status] || '';
    $('drop-state').hidden = !$('drop-state').textContent;

    view.open = !!query && document.activeElement === q;
    drop.hidden = !view.open;
    q.setAttribute('aria-expanded', String(view.open));
    if (view.open) q.setAttribute('aria-activedescendant', 'opt-' + view.active);
    else q.removeAttribute('aria-activedescendant');
  }

  function moveTo(i) {
    view.active = (i + view.items.length) % view.items.length;
    opts.querySelectorAll('.opt').forEach((el, k) => el.setAttribute('aria-selected', String(k === view.active)));
    const el = $('opt-' + view.active);
    if (el) el.scrollIntoView({ block: 'nearest' });
    q.setAttribute('aria-activedescendant', 'opt-' + view.active);
  }

  function pick(i) {
    const b = view.items[i];
    if (!b) return;
    // 한글을 조합하던 중이면 마지막 글자가 다시 들어오므로, 초점을 뺐다가 비움
    q.blur(); q.value = '';
    clearTimeout(webTimer); webTurn++;
    Object.assign(view, { local: [], web: [], status: '', items: [], active: 0 });
    addBook(b);
    if (!b.direct && b.author) q.focus();
    draw();
  }

  q.addEventListener('input', () => {
    view.active = 0;
    view.local = searchLocal(q.value);
    searchWeb(q.value);
    draw();
  });
  q.addEventListener('focus', draw);
  q.addEventListener('blur', () => setTimeout(draw, 0));
  let enterAfterCompose = false;
  q.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      if (e.isComposing) { enterAfterCompose = true; return; }
      e.preventDefault();
      if (view.open) pick(view.active);
    } else if (e.key === 'ArrowDown' && view.items.length) { e.preventDefault(); moveTo(view.active + 1); }
    else if (e.key === 'ArrowUp' && view.items.length) { e.preventDefault(); moveTo(view.active - 1); }
    else if (e.key === 'Escape') { drop.hidden = true; view.open = false; q.setAttribute('aria-expanded', 'false'); }
  });
  q.addEventListener('compositionend', () => {
    if (!enterAfterCompose) return;
    enterAfterCompose = false;
    setTimeout(() => { if (view.open && q.value) pick(view.active); }, 0);
  });
  opts.addEventListener('mousedown', e => e.preventDefault()); // 누르는 동안 목록이 닫히지 않게
  opts.addEventListener('mousemove', e => {
    const li = e.target.closest('.opt');
    if (li && +li.dataset.i !== view.active) moveTo(+li.dataset.i);
  });
  opts.addEventListener('click', e => { const li = e.target.closest('.opt'); if (li) pick(+li.dataset.i); });

  // ===== 담은 책 =====
  let undoBooks = null;

  function say(msg, undo) {
    $('said').textContent = msg;
    undoBooks = undo || null;
    $('undo').hidden = !undo;
  }

  function remember(b) {
    if (!complete(b)) return;
    const r = { title: tidy(b.title), author: tidy(b.author) };
    state.recent = [r, ...state.recent.filter(x => same(x) !== same(r))].slice(0, 200);
  }

  function addBook(b) {
    const book = { title: b.title || '', author: b.author || '', vol: '' };
    if (b.check && /,/.test(book.author)) book.check = true;
    state.books.push(book);
    remember(book);
    render();
    say(complete(book) ? `담았습니다: ${format(book)}` : '저자를 적으면 양식에 들어갑니다.');
    if (!complete(book)) {
      const row = $('books').lastElementChild;
      (row.querySelector(book.title ? '[data-f="author"]' : '[data-f="title"]')).focus();
    }
  }

  const SVG = {
    up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
    down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'
  };

  function hintFor(b) {
    if (!tidy(b.title)) return '제목을 적어 주세요.';
    if (!authorText(b.author)) return '저자를 적어 주세요. 적기 전에는 위 양식에 들어가지 않습니다.';
    const m = !tidy(b.vol) && tidy(b.title).match(/^(.*\D)\s(\d{1,2})$/);
    if (m) return `시리즈라면 권수를 따로 적습니다. <button type="button" class="linkish" data-act="split">‘${esc(tidy(m[1]))}(…) ${m[2]}권’으로 바꾸기</button>`;
    if (b.check && /,/.test(b.author)) return '옮긴이나 그린이가 섞여 있을 수 있습니다. 지은이만 남겨 주세요. 지은이가 2명 이상일 때만 ‘외’를 붙입니다.';
    if (hasHangul(b.title) && !hasHangul(b.author)) return '저자 이름이 영문입니다. 책 표지의 한글 표기를 확인해 주세요.';
    return '';
  }

  function render() {
    $('none').hidden = state.books.length > 0;
    $('books').hidden = !state.books.length;
    $('books').innerHTML = state.books.map((b, i) => {
      const name = esc(tidy(b.title) || `${i + 1}번째 책`);
      return `<li data-i="${i}">
        <div class="f-title"><label for="t${i}">도서명</label><input id="t${i}" data-f="title" value="${esc(b.title)}" autocomplete="off"></div>
        <div class="f-author"><label for="a${i}">저자 (여럿이면 쉼표)</label><input id="a${i}" data-f="author" value="${esc(b.author)}" autocomplete="off"></div>
        <div class="f-vol"><label for="v${i}">권수</label><input id="v${i}" data-f="vol" value="${esc(b.vol)}" autocomplete="off" placeholder="1~10"></div>
        <div class="row-btns">
          <button type="button" class="ib" data-act="up" aria-label="${name} 앞으로 옮기기" title="앞으로"${i ? '' : ' disabled'}>${SVG.up}</button>
          <button type="button" class="ib" data-act="down" aria-label="${name} 뒤로 옮기기" title="뒤로"${i < state.books.length - 1 ? '' : ' disabled'}>${SVG.down}</button>
          <button type="button" class="ib" data-act="del" aria-label="${name} 빼기" title="빼기">${SVG.x}</button>
        </div>
        <p class="hint"></p>
      </li>`;
    }).join('');
    refresh();
  }

  // 글자를 고치는 동안에는 입력 칸을 다시 그리지 않고 결과만 새로 계산
  function refresh() {
    [...$('books').children].forEach((li, i) => {
      const b = state.books[i], hint = hintFor(b), p = li.querySelector('.hint');
      p.innerHTML = hint; p.hidden = !hint;
      li.querySelector('[data-f="title"]').classList.toggle('need', !tidy(b.title));
      li.querySelector('[data-f="author"]').classList.toggle('need', !authorText(b.author));
    });

    const area = AREAS[state.area];
    document.querySelectorAll('[data-area]').forEach(btn => {
      const on = btn.dataset.area === state.area;
      btn.setAttribute('aria-pressed', String(on));
      btn.classList.toggle('active', on);
    });
    $('path').innerHTML = area.path;
    $('etal').checked = state.etal;

    const text = output();
    $('text').textContent = text || '위에서 책을 찾아 누르면 여기에 이어서 적힙니다. 예) 아몬드(손원평), 공중그네(오쿠다 히데오)';
    $('text').classList.toggle('is-empty', !text);

    const used = bytes(text), max = area.max * 3, over = used - max;
    $('m-byte').innerHTML = `<b>${used.toLocaleString()}</b> / ${max.toLocaleString()}바이트 (한글 ${area.max}자)`;
    $('m-left').textContent = over > 0 ? `${over.toLocaleString()}바이트 넘었습니다` : '1·2학기를 합친 학년 기준';
    $('meter').classList.toggle('is-over', over > 0);

    const warn = [];
    const skipped = state.books.filter(b => !complete(b)).length;
    if (skipped) warn.push(`제목이나 저자가 비어 있는 책 ${skipped}권은 빠져 있습니다.`);
    const count = {};
    state.books.filter(complete).forEach(b => { const f = format(b); count[f] = (count[f] || 0) + 1; });
    Object.keys(count).filter(f => count[f] > 1).forEach(f => warn.push(`${f}: 같은 책이 ${count[f]}번 있습니다. 증빙자료가 서로 다를 때만 함께 적을 수 있습니다.`));
    $('warn').innerHTML = warn.map(w => `<li>${esc(w)}</li>`).join('');

    $('copy').disabled = !text;
    $('clear').disabled = !state.books.length;
    save();
  }

  $('books').addEventListener('input', e => {
    const f = e.target.dataset.f;
    if (!f) return;
    state.books[+e.target.closest('li').dataset.i][f] = e.target.value;
    refresh();
  });
  $('books').addEventListener('change', e => {
    if (e.target.dataset.f) { remember(state.books[+e.target.closest('li').dataset.i]); save(); }
  });
  $('books').addEventListener('click', e => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const i = +btn.closest('li').dataset.i, act = btn.dataset.act, before = state.books.map(b => ({ ...b }));
    let focus = i;
    if (act === 'del') {
      const [gone] = state.books.splice(i, 1);
      render();
      say(`뺐습니다: ${tidy(gone.title) || '빈 책'}`, before);
      q.focus();
      return;
    }
    if (act === 'split') {
      const m = tidy(state.books[i].title).match(/^(.*\D)\s(\d{1,2})$/);
      if (m) Object.assign(state.books[i], { title: tidy(m[1]), vol: m[2] });
      render();
      $('v' + i).focus();
      return;
    }
    focus = act === 'up' ? i - 1 : i + 1;
    [state.books[i], state.books[focus]] = [state.books[focus], state.books[i]];
    render();
    const li = $('books').children[focus];
    const again = li.querySelector(`[data-act="${act}"]`);
    (again.disabled ? li.querySelector('[data-act="del"]') : again).focus();
  });

  $('manual').addEventListener('click', () => addBook({ title: '', author: '' }));
  $('etal').addEventListener('change', e => { state.etal = e.target.checked; refresh(); });
  document.querySelectorAll('[data-area]').forEach(btn => btn.addEventListener('click', () => { state.area = btn.dataset.area; refresh(); }));

  $('copy').addEventListener('click', async () => {
    const text = output();
    try {
      await navigator.clipboard.writeText(text);
      say('복사했습니다. 나이스 입력 칸에 붙여 넣으세요.');
    } catch {
      const r = document.createRange();
      r.selectNodeContents($('text'));
      const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      say('자동 복사가 막혀 글을 선택해 두었습니다. Ctrl+C를 눌러 주세요.');
    }
  });
  $('clear').addEventListener('click', () => {
    const before = state.books;
    state.books = [];
    render();
    say('비웠습니다.', before);
    q.focus();
  });
  $('undo').addEventListener('click', () => {
    if (!undoBooks) return;
    state.books = undoBooks;
    render();
    say('되돌렸습니다.');
    q.focus();
  });

  // ===== 카카오 키 =====
  function keyView() {
    $('key-state').textContent = state.key ? '연결됨' : '선택';
    $('key').value = state.key;
    $('key-del').hidden = !state.key;
  }
  $('key-save').addEventListener('click', async () => {
    const key = $('key').value.trim();
    if (!key) { $('key-said').textContent = '키를 붙여 넣어 주세요.'; return; }
    if (!/^[0-9a-zA-Z_-]+$/.test(key)) { $('key-said').textContent = '키는 영문과 숫자로만 되어 있습니다. 다시 복사해 주세요.'; return; }
    $('key-said').textContent = '확인하는 중입니다.';
    try {
      const found = await kakao('아몬드 손원평', key);
      state.key = key; cache.clear(); save(); keyView();
      $('key-said').textContent = `연결했습니다. 시험 검색에서 ${found.length}권을 찾았습니다.`;
    } catch (err) {
      $('key-said').textContent = err.status
        ? `카카오가 이 키를 받지 않았습니다(오류 ${err.status}). REST API 키가 맞는지 확인해 주세요.`
        : '카카오에 연결하지 못했습니다. 인터넷 연결이나 학교망 차단을 확인해 주세요.';
    }
  });
  $('key-del').addEventListener('click', () => {
    state.key = ''; cache.clear(); save(); keyView();
    $('key-said').textContent = '이 브라우저에서 키를 지웠습니다.';
  });

  keyView();
  render();
})();
