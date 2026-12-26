// 휴대폰 화면: 초대 QR로 열려 답 QR을 보여 주고, 이어지면 카메라와 리모컨이 된다
import { Guest, drawQR, unpack } from './link.js';
import { icon, esc } from './ui.js';

const root = document.getElementById('phone'), invite = (() => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; } })();
let guest = null, stream = null, facing = 'user', lock = null;
const $ = s => root.querySelector(s), stop = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; };
const page = (title, body) => { root.innerHTML = `<h1>${title}</h1>${body}`; };
const awake = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* 없어도 된다 */ } };
document.addEventListener('visibilitychange', () => { if (!document.hidden && guest) awake(); });

async function openCamera() {
  stop();
  stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
  return stream.getVideoTracks()[0];
}
function first(note = '') {
  if (!unpack(invite, 'offer')) return page('컴퓨터에서 시작해요', '<p>컴퓨터의 각도기 홈트에서 설정, 휴대폰 연결하기를 누르고 나온 QR을 이 휴대폰의 카메라 앱으로 찍어 주세요.</p>');
  page('이 휴대폰을 어떻게 쓸까요?', `<p>컴퓨터와 같은 와이파이에 이어져 있어야 해요. 영상은 그 컴퓨터로만 바로 가고 저장하지 않아요.</p>${note && `<p class="note">${esc(note)}</p>`}<button class="big" data-go="cam">${icon('camera')}카메라와 리모컨</button><button class="big ghost" data-go="key">리모컨만</button>`);
}
async function join(withCamera) {
  let track = null;
  if (withCamera) try { track = await openCamera(); } catch (e) { return first(e.name === 'NotAllowedError' ? '카메라가 막혀 있어요. 주소창의 설정에서 카메라를 허용하거나 리모컨만 써 주세요.' : '카메라를 열지 못했어요. 다른 앱이 카메라를 쓰고 있는지 확인해 주세요.'); }
  page('답을 만들고 있어요', '<p>잠깐만 기다려 주세요.</p>');
  guest = new Guest();
  guest.onopen = () => { guest.send({ cam: !!track }); awake(); control(); };
  guest.onmessage = m => { const a = $('[data-title]'), b = $('[data-say]'); if (a) a.textContent = m.title ?? ''; if (b) b.textContent = m.say ?? ''; };
  guest.onlost = () => { stop(); lock?.release?.(); guest = null; page('연결이 끊겼어요', '<p>컴퓨터에서 휴대폰 연결하기를 다시 누르고, 새 QR을 카메라 앱으로 찍어 주세요.</p>'); };
  let text = null; try { text = await guest.answer(invite, track); } catch (e) { console.error(e); }
  if (!text) { guest = null; stop(); return first('이 네트워크에서는 답을 만들지 못했어요. 와이파이를 확인하고 다시 해 주세요.'); }
  page('컴퓨터 웹캠에 보여 주세요', `<canvas class="qr" role="img" aria-label="컴퓨터에 보여 줄 답 QR"></canvas><p>화면을 밝게 하고, 웹캠에서 한 뼘쯤 떨어뜨려요. 이어지면 저절로 바뀌어요.</p><button class="btn ghost" data-copy>답 글자 복사</button><p class="formnote" role="status"></p>`);
  root.dataset.answer = text; drawQR($('.qr'), text);
}
function control() {
  const key = (name, label, pic, cls = '') => `<button class="key ${cls}" data-do="${name}">${pic}<span>${label}</span></button>`;
  page('연결됐어요', `<p class="phonesay"><b data-title></b><span data-say>컴퓨터 화면을 봐 주세요.</span></p>
    <div class="keys">${key('left', '왼쪽 고르기', '←')}${key('right', '오른쪽 고르기', '→')}${key('now', '시작 · 바로 가기', icon('check'), 'main')}${key('pause', '멈춤 · 계속', icon('pause'))}${key('skip', '건너뛰기', icon('next'))}${key('end', '끝내기', icon('close'))}</div>
    <div class="phonecam"><video muted playsinline ${stream ? '' : 'hidden'}></video><div class="row"><button class="btn" data-cam>${stream ? '카메라 끄기' : '카메라 켜기'}</button><button class="btn ghost" data-flip ${stream ? '' : 'hidden'}>앞뒤 카메라 바꾸기</button></div><p class="muted">${stream ? '휴대폰을 가슴 높이에 세우고 2~3m 떨어지면 온몸이 보여요.' : '컴퓨터의 웹캠을 그대로 써요.'}</p></div>`);
  if (stream) { $('video').srcObject = stream; $('video').play().catch(() => {}); }
}
root.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.go) { b.disabled = true; join(d.go === 'cam'); }
  if (d.do) { guest?.send({ do: d.do }); navigator.vibrate?.(20); }
  if ('copy' in d) { let ok = false; try { await navigator.clipboard.writeText(root.dataset.answer); ok = true; } catch { /* 아래에서 알린다 */ } $('.formnote').textContent = ok ? '복사했어요. 컴퓨터로 보내 붙여 넣어 주세요.' : '복사하지 못했어요. 웹캠에 QR을 보여 주세요.'; }
  if ('cam' in d || 'flip' in d) {
    b.disabled = true;
    if ('cam' in d && stream) { stop(); await guest?.camera(null); guest?.send({ cam: false }); }
    else { if ('flip' in d) facing = facing === 'user' ? 'environment' : 'user'; try { const t = await openCamera(); await guest?.camera(t); guest?.send({ cam: true }); } catch { stop(); await guest?.camera(null); guest?.send({ cam: false }); } }
    if (guest) control();
  }
});
addEventListener('pagehide', () => guest?.send({ bye: true }));
addEventListener('hashchange', () => location.reload());
first();
