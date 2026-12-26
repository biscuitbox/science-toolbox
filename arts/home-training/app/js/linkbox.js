// 컴퓨터 화면의 '휴대폰 연결' 창과, 이어진 휴대폰이 보낸 명령 나누어 주기
import { Host, drawQR, scan } from './link.js';
import { remote } from './camera.js';
import { store } from './store.js';

let host = null, box = null, watch = 0;
export const linked = () => !!host?.ready;

/** command(name): 휴대폰 단추, status(): 휴대폰에 보여 줄 지금 상태, changed(): 이어지거나 끊겼을 때 */
export function openLink({ command, status, changed }) {
  if (linked()) { host.close(); drop(changed); return; }
  box?.remove(); box = document.createElement('dialog'); box.className = 'linkbox';
  box.innerHTML = `<div class="linkhead"><h2>휴대폰 연결하기</h2><button class="btn ghost" data-x>닫기</button></div>
    <p>휴대폰과 이 컴퓨터를 <b>같은 와이파이</b>에 이어 주세요. 영상과 단추 신호는 두 기기 사이로만 오가요.</p>
    <div class="linkcols"><section><h3>1. 휴대폰 카메라로 찍기</h3><canvas class="qr" role="img" aria-label="휴대폰으로 찍을 초대 QR"></canvas><p class="muted" data-note>QR을 만들고 있어요.</p></section>
    <section><h3>2. 휴대폰 화면의 QR을 웹캠에 보이기</h3><video muted playsinline></video><p class="muted" data-see>웹캠을 켜고 있어요.</p>
      <details><summary>웹캠이 없어요</summary><p>휴대폰에서 '답 글자 복사'를 눌러 메신저 등으로 이 컴퓨터에 보낸 뒤 붙여 넣어요.</p><form class="row"><input name="answer" aria-label="휴대폰의 답 글자" autocomplete="off" required><button class="btn">잇기</button></form></details></section></div>
    <p class="formnote" role="status" data-status></p>`;
  document.body.append(box); box.showModal();
  const mine = box, $ = s => mine.querySelector(s), tell = t => { $('[data-status]').textContent = t; }, me = (host = new Host());
  let done = false, late = 0, stopScan = null, cam = null;
  const stopCam = () => { stopScan?.(); stopScan = null; cam?.getTracks().forEach(t => t.stop()); cam = null; };
  box.addEventListener('close', () => { stopCam(); clearTimeout(late); if (!done) { me.close(); if (host === me) host = null; } mine.remove(); });
  $('[data-x]').onclick = () => mine.close();
  const accept = async text => { if (!(await me.accept(text))) { tell('이 연결의 답이 아니에요. 휴대폰에서 1번 QR을 다시 찍어 주세요.'); return false; } stopCam(); tell('답을 읽었어요. 잇는 중이에요.'); late = setTimeout(() => tell('아직 이어지지 않았어요. 두 기기가 같은 와이파이인지 확인해 주세요. 학교 와이파이는 기기끼리 잇는 것을 막아 두기도 해요. 그럴 때는 휴대폰 핫스팟에 컴퓨터를 이으면 돼요.'), 9000); return true; };
  $('form').onsubmit = e => { e.preventDefault(); accept(e.target.answer.value); };
  me.onopen = () => {
    done = me.ready = true; mine.close(); changed(true);
    let last = ''; watch = setInterval(() => { const s = status(), key = JSON.stringify(s); if (key !== last) { last = key; me.send(s); } }, 300);
  };
  me.onlost = () => { if (host !== me) return; if (!done) { tell('이어지지 않았어요. 창을 닫고 다시 해 주세요.'); return; } drop(changed); };
  me.onmessage = m => {
    if (typeof m.do === 'string') command(m.do);
    if (m.bye) { me.bye(); return; }
    if ('cam' in m) { const was = remote.stream; remote.stream = m.cam ? me.stream : null; if (was && !m.cam) remote.onlost?.(); changed(true); }
  };
  (async () => {
    // 카메라를 먼저 허락받으면 브라우저가 집 안 주소를 가리지 않아 더 잘 이어진다
    try { const id = store.settings.camera; cam = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, ...(id && { deviceId: id }) } }); if (!mine.isConnected || !mine.open) { stopCam(); return; } $('video').srcObject = cam; await $('video').play(); if (!mine.open) { stopCam(); return; } $('[data-see]').textContent = '휴대폰 화면을 한 뼘쯤 떨어뜨려 보여 주세요.'; stopScan = scan($('video'), accept); } catch { if (!mine.isConnected) return; $('video').hidden = true; $('[data-see]').textContent = '웹캠을 켤 수 없어요. 아래 방법으로 이어 주세요.'; $('details').open = true; }
    try {
      const text = await me.invite(); if (!text) throw new Error('주소 없음');
      const url = new URL('phone.html', location.href.split('#')[0]).href + '#' + text; mine.dataset.url = url;
      await drawQR($('.qr'), url); $('[data-note]').textContent = /^(localhost|127\.)/.test(location.hostname) ? '지금 주소(localhost)는 이 컴퓨터에서만 열려요. 휴대폰은 공개된 사이트에서 이어 주세요.' : '카메라 앱으로 찍고, 뜨는 주소를 눌러요.';
    } catch (e) { if (!mine.isConnected) return; console.error(e); $('[data-note]').textContent = '이 브라우저나 네트워크에서는 연결을 만들 수 없어요.'; }
  })();
}
function drop(changed) { clearInterval(watch); host = null; const had = remote.stream; remote.stream = null; if (had) remote.onlost?.(); changed(false); }
