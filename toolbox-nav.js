/* ============================================================
   과학 도구상자 — 공통 내비게이션 (toolbox-nav.js)

   ✅ 각 도구의 index.html 안에 이 한 줄만 넣으면 끝입니다.
      <script src="../../toolbox-nav.js"></script>

   ✅ 위치는 </head> 바로 앞이나 </body> 바로 앞 어디든 됩니다.

   ✅ 폴더 깊이가 2단계(카테고리/도구명/)이면 "../../"를 쓰세요.
      나중에 3단계(카테고리/하위분류/도구명/)가 되면 "../../../"으로 바꾸면 됩니다.

   ✅ 복귀 링크 옆에 "의견 남기기" 링크도 함께 들어갑니다.
      누르면 자유게시판(board/)이 이 도구가 골라진 채로 열립니다.

   ── 이 파일의 위치: 사이트 루트(index.html과 같은 폴더)
   ============================================================ */

(function () {
  'use strict';

  // ── 1. document.currentScript 는 스크립트 실행 시점에만 유효합니다.
  //       DOMContentLoaded 콜백 안에서는 이미 null이 되므로
  //       여기서 즉시 변수에 저장해 두어야 합니다.
  var script = document.currentScript;
  if (!script) {
    // 아주 오래된 브라우저(IE9 이하) 예외 처리 — 그냥 종료
    return;
  }

  // ── 2. 이 파일 자신의 URL에서 사이트 루트를 계산합니다.
  //       예) "https://user.github.io/science-toolbox/toolbox-nav.js"
  //        →  "https://user.github.io/science-toolbox/"
  //       경로 마지막 "/" 이후를 지우면 디렉터리(= 사이트 루트)가 됩니다.
  var rootUrl = script.src.replace(/\/[^/]+$/, '/');

  //       주소의 '분야/도구이름/' 부분에서 도구 이름도 알아냅니다.
  //       (게시판을 열 때 그 도구가 미리 골라져 있게 하려고 씁니다)
  var here = location.href.split(/[?#]/)[0];
  var parts = here.indexOf(rootUrl) === 0 ? here.slice(rootUrl.length).split('/') : [];
  var toolId = parts.length >= 3 && parts[0] !== 'board' ? decodeURIComponent(parts[1]) : '';

  // ── 3. 링크의 디자인 CSS ─────────────────────────────────────────────
  //       배경이 어둡든 밝든 잘 보이는 반투명 다크 글래스 스타일입니다.
  //       도구가 원한다면 .toolbox-back-link { ... }를 덮어쓰면 됩니다.
  var CSS = [
    '/* toolbox-nav.js 자동 주입 CSS */',
    '.toolbox-back-link {',
    '  position: fixed;',
    '  top: 14px;',
    '  left: 14px;',
    '  z-index: 9999;',
    '  display: inline-flex;',
    '  align-items: center;',
    '  gap: 0.3rem;',
    '  padding: 0.42rem 0.9rem;',
    '  font-family: var(--font-body, "Pretendard", "Noto Sans KR", system-ui, sans-serif);',
    '  font-size: 0.73rem;',
    '  letter-spacing: 0.04em;',
    '  color: rgba(220, 228, 248, 0.88);',
    '  text-decoration: none;',
    '  background: rgba(12, 18, 32, 0.72);',
    '  border: 1px solid rgba(255, 255, 255, 0.14);',
    '  border-radius: 999px;',
    '  backdrop-filter: blur(12px);',
    '  -webkit-backdrop-filter: blur(12px);',
    '  transition: color 0.18s, border-color 0.18s, background 0.18s;',
    '  line-height: 1;',
    '  white-space: nowrap;',
    '  user-select: none;',
    '  cursor: pointer;',
    '}',
    '.toolbox-back-link:hover {',
    '  color: #ffffff;',
    '  background: rgba(12, 18, 32, 0.92);',
    '  border-color: rgba(255, 255, 255, 0.32);',
    '}',
    '.toolbox-back-link:focus-visible {',
    '  outline: 2px solid rgba(56, 189, 248, 0.65);',
    '  outline-offset: 3px;',
    '}',
    /* 의견 남기기: 복귀 링크 바로 오른쪽. 화면을 내리면 함께 올라가 내용을 가리지 않습니다 */
    '.toolbox-back-link.toolbox-feedback-link { position: absolute; }',
    '.toolbox-back-link.toolbox-feedback-link[hidden] { display: none; }',
    '@media print {',
    '  .toolbox-back-link { display: none !important; }',
    '}',
    '@media (max-width: 600px) {',
    '  .toolbox-back-link {',
    '    top: 10px; left: 10px;',
    '    font-size: 0.65rem;',
    '    padding: 0.32rem 0.65rem;',
    '  }',
    '}'
  ].join('\n');

  // ── 4. CSS와 링크를 DOM에 삽입합니다 ────────────────────────────────
  function inject() {
    // 이미 삽입된 경우 중복 실행 방지
    if (document.querySelector('.toolbox-back-link')) return;

    // <style> 태그를 <head> 안에 추가
    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-source', 'toolbox-nav');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    // <a> 링크를 <body> 맨 첫 번째 자식으로 추가
    var link = document.createElement('a');
    link.href = rootUrl;
    link.className = 'toolbox-back-link';
    link.setAttribute('aria-label', '과학 도구상자 홈으로 돌아가기');
    link.textContent = '← 도구상자';
    document.body.insertBefore(link, document.body.firstChild);

    if (toolId) addFeedback(link);
  }

  // ── 5. "의견 남기기" 링크 ────────────────────────────────────────────
  //       누르면 자유게시판이 새 탭으로 열리고, 이 도구가 미리 골라져 있습니다.
  //       하던 실험이 사라지지 않도록 새 탭으로 엽니다.
  function addFeedback(back) {
    var fb = document.createElement('a');
    fb.href = rootUrl + 'board/?tool=' + encodeURIComponent(toolId);
    fb.target = '_blank';
    fb.rel = 'noopener';
    fb.className = 'toolbox-back-link toolbox-feedback-link';
    fb.setAttribute('aria-label', '이 도구에 의견 남기기 (새 탭)');
    fb.textContent = '의견 남기기';
    back.parentNode.insertBefore(fb, back.nextSibling);

    // 복귀 링크 옆에 나란히 놓습니다. 게임을 시작해 복귀 링크가 숨으면 함께 숨습니다.
    function place() {
      var r = back.getBoundingClientRect();
      var fixed = getComputedStyle(back).position === 'fixed';
      // 게임은 좁은 화면(휴대폰)에서 자리가 없어 보이지 않게 합니다
      var crowded = parts[0] === 'play' && window.innerWidth < 700;
      var show = r.width > 0 && fixed && !crowded;
      if (fb.hidden !== !show) fb.hidden = !show;
      if (!show) return;
      // body의 위치 설정과 상관없이 화면 기준 자리를 맞춥니다
      var box = fb.offsetParent ? fb.offsetParent.getBoundingClientRect() : { left: 0, top: 0 };
      if (!fb.offsetParent || (fb.offsetParent === document.body && getComputedStyle(document.body).position === 'static')) {
        box = { left: 0, top: 0 };
      }
      fb.style.left = Math.round(r.right + 6 - box.left) + 'px';
      fb.style.top = Math.round(r.top - (box.top ? box.top + window.scrollY : 0)) + 'px';
    }
    place();
    window.addEventListener('load', place);
    window.addEventListener('resize', place);
    if (window.MutationObserver) {
      var watch = new MutationObserver(place);
      watch.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
      watch.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }
  }

  // DOM 준비 상태에 따라 즉시 실행하거나 준비될 때까지 기다립니다
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inject);
  } else {
    inject(); // 이미 DOM이 준비된 경우 (스크립트를 body 끝에 넣었을 때)
  }

}());
