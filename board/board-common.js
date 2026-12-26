/* ============================================================
   과학 도구상자 — 자유게시판 공통 파일 (board-common.js)
   글쓰기 화면(index.html)과 관리 화면(admin.html)이 함께 씁니다.

   글은 파이어베이스 Firestore(구글의 저장 서비스)에 저장됩니다.
   누가 무엇을 할 수 있는지는 이 파일이 아니라
   파이어베이스의 '보안 규칙'(firestore-rules.txt)이 정합니다.
   ============================================================ */
window.Board = (function () {
  'use strict';

  // ===== 설정: apiKey 한 칸만 채우면 됩니다 (README 16번) =====
  // apiKey는 웹 페이지에 공개되도록 만들어진 '프로젝트 주소표'입니다. 비밀번호가 아닙니다.
  const CONFIG = {
    projectId: 'science-toolbox-7ff3d',
    authDomain: 'science-toolbox-7ff3d.firebaseapp.com',
    apiKey: 'AIzaSyAuPvY_ka6th5yUV5bcdR7IzFG4vbUqwsY',
    // 새 글 메일 알림을 받을 앱스 스크립트 웹 앱 주소. 비워 두면 알림을 보내지 않습니다.
    notifyUrl: 'https://script.google.com/macros/s/AKfycbxD1yWwuI8IAXVCpEj8_it3F_aMI7eVV3WjzPtW9jGN0aw36BODV-N4fRCT8vWtibH4KA/exec'
  };

  const KINDS = {
    feel:  { name: '소감',      hint: '예: 어떤 수업에서 어떻게 써 봤는지, 무엇이 좋았는지', icon: '<path d="M4 5h16v11H11l-4.5 4v-4H4z"/><path d="M8 9h8M8 12.3h5"/>' },
    lack:  { name: '부족한 점', hint: '예: 어떤 기기에서 무엇을 눌렀을 때 어떻게 안 됐는지',   icon: '<path d="M12 3.5 21.5 20h-19z"/><path d="M12 10v4.5M12 17.2v.1"/>' },
    want:  { name: '요청',      hint: '예: 어떤 단원의 어떤 도구가 있으면 좋겠는지',           icon: '<circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M8 12h8"/>' },
    free:  { name: '자유',      hint: '하고 싶은 이야기를 편하게 적어 주세요',                 icon: '<path d="m4 20 1-4.5L16.5 4 20 7.5 8.5 19z"/><path d="m14 6.5 3.5 3.5"/>' }
  };

  const STATUSES = {
    none:    { name: '표시 안 함' },
    checked: { name: '확인함',    mark: '✓' },
    planned: { name: '반영 예정', mark: '…' },
    done:    { name: '반영 완료', mark: '✔' }
  };

  const LIMIT = { name: 12, text: 500, reply: 500 };
  const DB = 'projects/' + CONFIG.projectId + '/databases/(default)/documents';
  const API = 'https://firestore.googleapis.com/v1/' + DB;

  // ===== Firestore와 주고받기 =====
  async function call(action, body, token) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const res = await fetch(API + ':' + action, { method: 'POST', headers, body: JSON.stringify(body) });
    if (!res.ok) {
      const err = new Error('HTTP ' + res.status);
      err.status = res.status;
      throw err;
    }
    return res.json();
  }

  function toPost(doc) {
    const f = doc.fields || {};
    const s = k => (f[k] && f[k].stringValue) || '';
    return {
      id: doc.name.split('/').pop(),
      ref: doc.name,
      name: s('name'), kind: KINDS[s('kind')] ? s('kind') : 'free', tool: s('tool'), text: s('text'),
      reply: s('reply'), status: STATUSES[s('status')] ? s('status') : 'none',
      likes: Number((f.likes && f.likes.integerValue) || 0),
      approved: !!(f.approved && f.approved.booleanValue),
      createdAt: (f.createdAt && f.createdAt.timestampValue) || ''
    };
  }

  // 글 목록 불러오기. 글 번호가 '최신일수록 작은 수'라서 번호 순서로 읽으면 최신 글부터 나옵니다.
  async function list({ approved, kind, tool, after, size = 30, token }) {
    const eq = (field, value) => ({ fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value } });
    const filters = [eq('approved', { booleanValue: approved })];
    if (kind) filters.push(eq('kind', { stringValue: kind }));
    if (tool) filters.push(eq('tool', { stringValue: tool }));
    const q = {
      from: [{ collectionId: 'board_posts' }],
      where: filters.length === 1 ? filters[0] : { compositeFilter: { op: 'AND', filters } },
      orderBy: [{ field: { fieldPath: '__name__' }, direction: 'ASCENDING' }],
      limit: size + 1
    };
    if (after) q.startAt = { values: [{ referenceValue: after }], before: false };
    const rows = await call('runQuery', { structuredQuery: q }, token);
    const posts = rows.filter(r => r.document).map(r => toPost(r.document));
    return { posts: posts.slice(0, size), more: posts.length > size };
  }

  function newId() {
    const rest = String(9999999999999 - Date.now()).padStart(13, '0');
    const abc = 'abcdefghijklmnopqrstuvwxyz0123456789';
    const rnd = crypto.getRandomValues(new Uint8Array(8));
    return rest + '-' + [...rnd].map(n => abc[n % 36]).join('');
  }

  // 새 글: 항상 '승인 전' 상태로 저장되고, 시각은 서버가 적습니다.
  function add({ name, kind, tool, text }) {
    return call('commit', { writes: [{
      update: {
        name: DB + '/board_posts/' + newId(),
        fields: {
          name: { stringValue: name }, kind: { stringValue: kind }, tool: { stringValue: tool }, text: { stringValue: text },
          approved: { booleanValue: false }, likes: { integerValue: '0' },
          reply: { stringValue: '' }, status: { stringValue: 'none' }
        }
      },
      currentDocument: { exists: false },
      updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }]
    }] });
  }

  // 새 글이 저장된 뒤 "글이 하나 왔다"는 신호만 보냅니다(별명·내용은 보내지 않음).
  // 알림이 실패해도 글은 이미 저장되었으므로 조용히 넘어갑니다.
  function notify(kind) {
    if (!CONFIG.notifyUrl) return;
    try {
      fetch(CONFIG.notifyUrl, { method: 'POST', mode: 'no-cors', keepalive: true, body: new URLSearchParams({ kind }) }).catch(() => {});
    } catch (e) {}
  }

  function like(ref) {
    return call('commit', { writes: [{
      transform: { document: ref, fieldTransforms: [{ fieldPath: 'likes', increment: { integerValue: '1' } }] }
    }] });
  }

  // 관리자 전용: 승인·답글·처리 상태
  function update(ref, changes, token) {
    const fields = {};
    Object.keys(changes).forEach(k => {
      fields[k] = typeof changes[k] === 'boolean' ? { booleanValue: changes[k] } : { stringValue: changes[k] };
    });
    return call('commit', { writes: [{
      update: { name: ref, fields }, updateMask: { fieldPaths: Object.keys(changes) }, currentDocument: { exists: true }
    }] }, token);
  }
  function remove(ref, token) {
    return call('commit', { writes: [{ delete: ref }] }, token);
  }

  // ===== 화면에서 함께 쓰는 것 =====
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));
  }
  function icon(kind) {
    return '<svg class="bd-icon" viewBox="0 0 24 24" aria-hidden="true">' + KINDS[kind].icon + '</svg>';
  }
  function date(iso) {
    const d = new Date(iso);
    return isNaN(d) ? '' : d.getFullYear() + '. ' + (d.getMonth() + 1) + '. ' + d.getDate() + '.';
  }

  const CATS = { physics: '물리', chemistry: '화학', biology: '생명과학', earth: '지구과학', maker: '메이커', arts: '예체능', common: '공통 도구', classroom: '학급 운영', play: '놀거리' };
  // 도구 목록은 사이트의 tools.json에서 그대로 가져옵니다(도구를 추가하면 여기도 자동으로 늘어남).
  async function loadTools() {
    const map = new Map();
    try {
      const data = await (await fetch('../tools.json', { cache: 'no-cache' })).json();
      (data.tools || []).forEach(t => map.set(t.id, { name: t.name, path: t.path, category: t.category }));
    } catch (e) { /* 목록을 못 불러와도 글은 쓸 수 있습니다 */ }
    return map;
  }
  function toolOptions(tools) {
    return Object.keys(CATS).map(c => {
      const items = [...tools].filter(([, t]) => t.category === c);
      return items.length ? '<optgroup label="' + CATS[c] + '">' +
        items.map(([id, t]) => '<option value="' + esc(id) + '">' + esc(t.name) + '</option>').join('') + '</optgroup>' : '';
    }).join('');
  }

  return { CONFIG, KINDS, STATUSES, LIMIT, list, add, notify, like, update, remove, esc, icon, date, loadTools, toolOptions };
})();
