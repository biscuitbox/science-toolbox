// 휴대폰 연결: 서버 없이 QR 두 번으로 같은 와이파이의 휴대폰과 컴퓨터를 바로 잇는다(WebRTC).
//  1. 컴퓨터가 초대 QR을 보여 주고, 휴대폰 카메라가 읽어 phone.html을 연다.
//  2. 휴대폰이 답 QR을 보여 주고, 컴퓨터 웹캠이 읽는다. (웹캠이 없으면 글자를 붙여 넣는다)
// QR에는 이 연결에만 쓰는 임시 암호와 집 안 주소만 들어가고, 영상은 두 기기 사이로만 간다.
const MARK = { offer: 'HT1O!', answer: 'HT1A!' };

// ───────────── 연결 정보 줄이기 ─────────────
const line = (sdp, key) => sdp.match(new RegExp(`^a=${key}:(.*)$`, 'm'))?.[1].trim();
const b64 = { on: hex => btoa(String.fromCharCode(...hex.split(':').map(h => parseInt(h, 16)))).replace(/=+$/, ''), off: s => [...atob(s)].map(c => c.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase()).join(':') };
/** 브라우저가 만든 긴 연결 정보(SDP)에서 꼭 필요한 것만 뽑아 QR에 들어갈 길이로 만든다 */
/** tie: 답에만 넣는 초대의 이름표. 지난번 답을 다시 읽는 일을 막는다 */
export function pack(sdp, type, tie) {
  const cands = [...new Set([...sdp.matchAll(/^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ host/gim)].map(m => `${m[1]},${m[2]}`))].sort((a, b) => a.includes(':') - b.includes(':')).slice(0, 4);
  const pt = sdp.match(/^a=rtpmap:(\d+) VP8\/90000/im)?.[1], order = [...sdp.matchAll(/^m=(\w)/gm)].map(m => m[1]).join('');
  if (!pt || !cands.length) return null;
  return MARK[type] + [...(type === 'answer' ? [tie] : []), line(sdp, 'ice-ufrag'), line(sdp, 'ice-pwd'), b64.on(line(sdp, 'fingerprint').replace(/^sha-256 /i, '')), pt, order, ...cands].join('!');
}
/** 줄인 정보를 다시 SDP로. type: 'offer' | 'answer' */
export function unpack(text, type, tie) {
  const at = String(text).indexOf(MARK[type]); if (at < 0) return null;
  const parts = String(text).slice(at + MARK[type].length).trim().split('!'); if (type === 'answer' && parts.shift() !== tie) return null;
  const [ufrag, pwd, fp, pt, order, ...cands] = parts;
  if (!/^[\w+/-]{4,256}$/.test(ufrag) || !/^[\w+/-]{22,256}$/.test(pwd ?? '') || !/^[\w+/]{43}$/.test(fp ?? '') || !/^\d{1,3}$/.test(pt ?? '') || !/^(va|av)$/.test(order ?? '')) return null;
  const ok = cands.slice(0, 4).filter(c => /^[\w.:-]{2,80},\d{1,5}$/.test(c)); if (!ok.length) return null;
  const same = ['c=IN IP4 0.0.0.0', `a=ice-ufrag:${ufrag}`, `a=ice-pwd:${pwd}`, `a=fingerprint:sha-256 ${b64.off(fp)}`, `a=setup:${type === 'offer' ? 'actpass' : 'active'}`];
  const host = ok.map((c, i) => { const [ip, port] = c.split(','); return `a=candidate:${i + 1} 1 udp ${2122260223 - i * 256} ${ip} ${port} typ host`; });
  const part = { v: ['m=video 9 UDP/TLS/RTP/SAVPF ' + pt, ...same, `a=rtpmap:${pt} VP8/90000`, `a=rtcp-fb:${pt} goog-remb`, `a=rtcp-fb:${pt} ccm fir`, `a=rtcp-fb:${pt} nack`, `a=rtcp-fb:${pt} nack pli`, 'a=rtcp-mux', `a=${type === 'offer' ? 'recvonly' : 'sendonly'}`], a: ['m=application 9 UDP/DTLS/SCTP webrtc-datachannel', ...same, 'a=sctp-port:5000', 'a=max-message-size:65536'] };
  return { type, sdp: ['v=0', 'o=- 4611731400430051336 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0 1', ...[...order].flatMap((k, i) => [...part[k], `a=mid:${i}`, ...(i ? [] : host)]), ''].join('\r\n') };
}
const gathered = pc => new Promise(done => { if (pc.iceGatheringState === 'complete') return done(); const t = setTimeout(done, 2500); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); done(); } }); });
const onlyVP8 = tr => { const all = (window.RTCRtpReceiver?.getCapabilities?.('video')?.codecs ?? []).filter(c => c.mimeType === 'video/VP8'); if (all.length) tr.setCodecPreferences?.(all); };

/** 컴퓨터 쪽: 초대를 만들고, 답을 받으면 잇는다 */
export class Host {
  constructor() {
    const pc = (this.pc = new RTCPeerConnection());
    this.channel = pc.createDataChannel('remote'); onlyVP8(pc.addTransceiver('video', { direction: 'recvonly' }));
    pc.ontrack = e => { this.stream = new MediaStream([e.track]); };
    this.channel.onopen = () => this.onopen?.();
    this.channel.onmessage = e => { try { this.onmessage?.(JSON.parse(e.data)); } catch { /* 알 수 없는 글은 버린다 */ } };
    this.channel.onclose = () => this.#lost(); pc.onconnectionstatechange = () => { clearTimeout(this.wait); if (pc.connectionState === 'failed') this.#lost(); if (pc.connectionState === 'disconnected') this.wait = setTimeout(() => this.#lost(), 6000); };
  }
  #lost() { if (!this.over) { this.over = true; this.pc.close(); this.onlost?.(); } }
  async invite() { await this.pc.setLocalDescription(await this.pc.createOffer()); await gathered(this.pc); return pack(this.pc.localDescription.sdp, 'offer'); }
  /** 답이 맞으면 true */
  async accept(text) { const a = unpack(text, 'answer', line(this.pc.localDescription?.sdp ?? '', 'ice-ufrag')); if (!a || this.pc.signalingState !== 'have-local-offer') return false; try { await this.pc.setRemoteDescription(a); return true; } catch (e) { console.error(e); return false; } }
  send(msg) { if (this.channel.readyState === 'open') this.channel.send(JSON.stringify(msg)); }
  /** 휴대폰이 창을 닫겠다고 알렸을 때 */
  bye() { this.#lost(); }
  close() { this.over = true; this.pc.close(); }
}

/** 휴대폰 쪽: 초대를 읽고 답을 만든다 */
export class Guest {
  constructor() {
    const pc = (this.pc = new RTCPeerConnection());
    pc.ondatachannel = e => { this.channel = e.channel; e.channel.onmessage = m => { try { this.onmessage?.(JSON.parse(m.data)); } catch { /* 버린다 */ } }; e.channel.onclose = () => this.#lost(); if (e.channel.readyState === 'open') this.onopen?.(); else e.channel.onopen = () => this.onopen?.(); };
    pc.onconnectionstatechange = () => { clearTimeout(this.wait); if (pc.connectionState === 'failed') this.#lost(); if (pc.connectionState === 'disconnected') this.wait = setTimeout(() => this.#lost(), 6000); };
  }
  #lost() { if (!this.over) { this.over = true; this.pc.close(); this.onlost?.(); } }
  async answer(text, track) {
    const o = unpack(text, 'offer'); if (!o) return null;
    await this.pc.setRemoteDescription(o);
    const tr = this.pc.getTransceivers().find(t => t.receiver.track.kind === 'video'); this.sender = tr.sender; tr.direction = 'sendonly'; onlyVP8(tr);
    if (track) await tr.sender.replaceTrack(track);
    await this.pc.setLocalDescription(await this.pc.createAnswer()); await gathered(this.pc);
    return pack(this.pc.localDescription.sdp, 'answer', line(o.sdp, 'ice-ufrag'));
  }
  /** 다시 잇지 않고 카메라를 바꾸거나 끈다 */
  camera(track) { return this.sender?.replaceTrack(track); }
  send(msg) { if (this.channel?.readyState === 'open') this.channel.send(JSON.stringify(msg)); }
}

// ───────────── QR ─────────────
export async function drawQR(canvas, text) {
  const { default: qrcode } = await import('../vendor/qr/qrcode.mjs');
  const q = qrcode(0, 'L'); q.addData(text); q.make();
  const n = q.getModuleCount(), size = n + 8, k = Math.max(2, Math.ceil(720 / size)), c = canvas.getContext('2d');
  canvas.width = canvas.height = size * k; c.fillStyle = '#fff'; c.fillRect(0, 0, size * k, size * k); c.fillStyle = '#000';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) c.fillRect((x + 4) * k, (y + 4) * k, k, k);
}
let reader = null;
const loadReader = () => (reader ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../vendor/qr/jsQR.js', import.meta.url).href; s.onload = () => ok(window.jsQR); s.onerror = () => { reader = null; no(new Error('jsQR')); }; document.head.append(s); }));
/** 영상에서 이 앱의 QR을 찾을 때까지 읽는다. found가 true를 돌려주면 멈춘다. 멈추는 함수를 돌려준다 */
export function scan(video, found) {
  let on = true; const cv = document.createElement('canvas'), c = cv.getContext('2d', { willReadFrequently: true });
  loadReader().then(async jsQR => {
    while (on) {
      if (video.readyState >= 2 && video.videoWidth) {
        const k = Math.min(1, 1280 / video.videoWidth), w = (cv.width = Math.round(video.videoWidth * k)), h = (cv.height = Math.round(video.videoHeight * k));
        c.drawImage(video, 0, 0, w, h);
        const r = jsQR(c.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
        if (on && r?.data.includes(MARK.answer) && (await found(r.data))) break;
      }
      await new Promise(go => setTimeout(go, 180));
    }
  }).catch(e => console.error(e));
  return () => { on = false; };
}
