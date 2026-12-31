// 카메라와 MediaPipe 인식 모델. 영상은 이 기기 안에서만 처리하고 저장하거나 보내지 않는다.
import { store } from './store.js';
import { solve, poseAt, toLandmarks, GESTURES } from './figure.js';

const here = p => new URL(p, import.meta.url).href;
let landmarker = null, loadedModel = null, people = 1, slow = false;     // slow: 이 컴퓨터에서 정확한 모델이 버거운지

async function loadModel(name, keep, count = 1) {
  if (landmarker && loadedModel === name) { if (people !== count) { await landmarker.setOptions({ numPoses: count }); people = count; } return landmarker; }
  const { FilesetResolver, PoseLandmarker } = await import('../vendor/mediapipe/vision_bundle.mjs');
  const files = await FilesetResolver.forVisionTasks(here('../vendor/mediapipe/wasm'));
  const make = delegate => PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: here(`../models/pose_landmarker_${name}.task`), delegate },
    runningMode: 'VIDEO', numPoses: count, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
  });
  const old = landmarker;
  if (!keep) { old?.close(); landmarker = null; }         // keep: 새 모델이 준비될 때까지 쓰던 것을 계속 쓴다
  let next;
  try { next = await make('GPU'); } catch { next = await make('CPU'); }
  landmarker = next; loadedModel = name; people = count;
  if (keep) setTimeout(() => old?.close(), 500);
  return landmarker;
}

const REASONS = {
  NotAllowedError: ['카메라 사용이 막혀 있어요', '주소창 왼쪽의 자물쇠(또는 카메라) 아이콘을 눌러 카메라를 허용한 뒤 다시 눌러 주세요.'],
  NotFoundError: ['카메라를 찾지 못했어요', '웹캠이 꽂혀 있는지, 노트북의 카메라 가리개나 끄기 단추를 확인해 주세요.'],
  NotReadableError: ['다른 프로그램이 카메라를 쓰고 있어요', '화상회의나 카메라 앱을 닫고 다시 눌러 주세요.'],
  OverconstrainedError: ['고른 카메라를 쓸 수 없어요', '설정에서 다른 카메라를 골라 주세요.'],
};
export class CameraError extends Error { constructor(title, help) { super(title); this.help = help; } }

/** 휴대폰을 카메라로 이었을 때 그 영상(link.js가 넣는다) */
export const remote = { stream: null, onlost: null };

export class CameraSource {
  /** count: 함께 찾을 사람 수(1~2) */
  constructor(count = 1) { this.count = count; this.video = document.createElement('video'); this.video.muted = true; this.video.playsInline = true; this.lastTime = -1; this.fps = 0; this.wide = store.settings.camWide; this.turn = store.settings.camTurn; }
  /** 웹캠을 연다. 넓게 찍기(wide)면 4:3을 달라고 하고, 웹캠에 줌이 있으면 가장 넓게 돌린다. 넓게 찍기를 거절하는 웹캠은 보통으로 연다 */
  async #open() {
    if (remote.stream) { this.shared = true; this.wide = false; this.turn = 0; remote.onlost = () => { if (!this.stopped) this.onended?.(); }; await this.#show(remote.stream); return; }
    if (!navigator.mediaDevices?.getUserMedia) throw new CameraError('이 주소에서는 카메라를 쓸 수 없어요', 'https로 시작하는 주소나 localhost에서 열어 주세요.');
    const { camera } = store.settings, get = (size, id) => navigator.mediaDevices.getUserMedia({ audio: false, video: { ...size, frameRate: { ideal: 30 }, ...(id ? { deviceId: { exact: id } } : { facingMode: 'user' }) } });
    const want = async size => { try { return await get(size, camera); } catch (e) { if (camera && ['OverconstrainedError', 'NotFoundError'].includes(e.name)) return get(size, ''); throw e; } };
    const end = s => s.getTracks().forEach(t => t.stop()), shape = s => { const { width, height } = s.getVideoTracks()[0].getSettings(); return width / height; };
    let stream = null;
    if (this.wide) try {
      stream = await want({ width: { ideal: 1280 }, height: { ideal: 960 }, aspectRatio: { ideal: 4 / 3 }, resizeMode: { ideal: 'none' }, zoom: true });
      if (shape(stream) > 1.4 && !this.stopped) { end(stream); stream = await want({ width: { ideal: 640 }, height: { ideal: 480 }, resizeMode: { ideal: 'none' }, zoom: true }); }      // 큰 4:3이 없는 웹캠은 작은 4:3으로
      const track = stream.getVideoTracks()[0], zoom = track.getCapabilities?.().zoom;
      if (zoom?.min < zoom?.max) await track.applyConstraints({ advanced: [{ zoom: zoom.min }] }).catch(() => {});
    } catch (e) { console.warn('넓게 찍기를 쓸 수 없어요', e.name); stream = null; this.wide = false; }
    if (!stream) try { stream = await want({ width: { ideal: 1280 }, height: { ideal: 720 } }); } catch (e) { throw new CameraError(...(REASONS[e.name] ?? ['카메라를 열지 못했어요', `브라우저가 알려 준 이유: ${e.name}`])); }
    if (this.stopped) { end(stream); return; }
    await this.#show(stream);
  }
  async #show(stream) {
    this.stream = stream; const track = stream.getVideoTracks()[0];
    track.addEventListener('ended', () => { if (stream === this.stream) this.onended?.(); });
    this.video.srcObject = stream;
    try { await this.video.play(); } catch (e) { if (!this.stopped) throw e; }
  }
  async start() {
    await this.#open(); if (this.stopped) return;
    const { model } = store.settings; this.auto = model === 'auto';
    try { this.model = await loadModel(model === 'lite' || (this.auto && slow) ? 'lite' : 'full', false, this.count); } catch (e) { this.stop(); console.error(e); throw new CameraError('동작 인식 모델을 불러오지 못했어요', '인터넷 연결을 확인하고 새로 고쳐 주세요. 크롬이나 엣지 최신판을 권해요.'); }
    if (this.stopped) this.stop();
  }
  /** 넓게 찍기를 켜거나 끄고 카메라만 다시 연다. 인식 모델은 그대로 쓴다. 겹쳐 불러도 하나씩 차례로 한다 */
  retake(wide) {
    const job = async () => {
      if (this.shared || this.stopped || wide === this.wide) return;
      this.wide = wide; const old = this.stream; this.stream = null; old?.getTracks().forEach(t => t.stop());
      await this.#open();
    };
    return (this.queue = (this.queue ?? Promise.resolve()).catch(() => {}).then(job));
  }
  /** 그림을 그릴 때 쓰는 장면. 웹캠을 세웠으면 바로 세운 그림이다 */
  get image() { return this.turn ? this.canvas : this.video; }
  get ready() { return this.video.readyState >= 2 && (!this.turn || !!this.canvas); }
  get aspect() { const { videoWidth: w, videoHeight: h } = this.video; return (this.turn ? h / w : w / h) || 16 / 9; }
  #upright() {
    const v = this.video, k = Math.min(1, 960 / v.videoWidth), w = Math.round(v.videoHeight * k), h = Math.round(v.videoWidth * k), cv = (this.canvas ??= document.createElement('canvas'));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const c = cv.getContext('2d'); c.setTransform(1, 0, 0, 1, w / 2, h / 2); c.rotate((this.turn * Math.PI) / 180); c.drawImage(v, -h / 2, -w / 2, h, w);
    return cv;
  }
  /** 새 장면이 있으면 관절점(사람이 없으면 null), 없으면 undefined */
  read(now) { const all = this.readAll(now); return all && (all[0] ?? null); }
  /** 새 장면이 있으면 찾은 사람들의 관절점, 없으면 undefined */
  readAll(now) {
    const v = this.video;
    if (!this.model || v.readyState < 2 || v.currentTime === this.lastTime) return undefined;
    this.lastTime = v.currentTime;
    // 모델은 시각이 늘 커지기를 바라므로 여러 번 시작해도 이어지는 performance.now()를 쓴다
    const t = performance.now(), r = this.model.detectForVideo(this.turn ? this.#upright() : v, now);
    this.cost = this.cost === undefined ? 0 : this.cost + (performance.now() - t - this.cost) * 0.1;
    if (this.auto && !slow && (this.reads = (this.reads ?? 0) + 1) > 25 && this.cost > 75) this.#lighter();
    const dt = now - (this.prev ?? now); this.prev = now;
    if (dt > 0 && dt < 2000) this.fps += (1000 / dt - this.fps) * 0.1;
    return r.landmarks;
  }
  /** 정확한 모델이 한 장에 75ms보다 오래 걸리면 빠른 모델로 바꾼다 */
  async #lighter() {
    slow = true;
    try { const m = await loadModel('lite', true, this.count); if (!this.stopped) this.model = m; } catch (e) { console.error(e); }
  }
  stop() { this.stopped = true; if (!this.shared) this.stream?.getTracks().forEach(t => t.stop()); this.video.srcObject = null; }
}

export async function listCameras() {
  try { return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput' && d.deviceId); } catch { return []; }
}

// ── 카메라 없이 체험: 가상 인물이 움직이고 같은 엔진이 판정한다 ──
export class VirtualSource {
  constructor(count = 1) { this.count = count; this.aspect = 16 / 9; this.mode = 'good'; this.clock = 0; this.last = null; this.virtual = true; this.fps = 30; this.hand = null; this.turn = 0; }
  async start() {}
  async retake() {}
  follow(ex, moving) { if (this.ex !== ex) { this.ex = ex; this.clock = 0; } if (moving && !this.moving) this.clock = 0; this.moving = moving; }
  setMode(m) { this.mode = m; this.clock = 0; }
  /** 한 번만 움직이고 선다(튜토리얼). limit가 있으면 그 시각에서 멈춘다 */
  play(mode) { if (this.clock < this.limit) return false; this.setMode(mode); const [a, b] = this.demo().frames; this.limit = a[0] + a[1] + b[0] + b[1]; return true; }
  demo() {
    const d = this.ex.demo;
    if (this.mode === 'partial' && d.partial) return { frames: [[0.4, 0.8, d.partialFrom ?? d.frames[0][2]], [0.3, 0.8, d.partial]] };
    if (this.mode === 'bad' && d.bad) return d.bad;
    return d;
  }
  read(now) { const all = this.readAll(now); return all && all[0]; }
  readAll(now) {
    if (!this.ex && !this.hand) return undefined;
    if (this.last !== null && now - this.last < 32) return undefined;
    const dt = this.last === null ? 0 : Math.min(0.1, (now - this.last) / 1000); this.last = now;
    if (this.moving) this.clock = Math.min(this.limit ?? Infinity, this.clock + dt);
    // hand: 게임을 조종하는 몸짓('L' | 'R' 한 손 들기, 'X' 두 팔 엇갈리기)
    if (this.hand) return this.#people([solve(GESTURES[this.hand], 'front')], { x0: -0.45, x1: 0.45 });
    const demo = this.demo(), b = demo.bounds ?? this.ex.demo.bounds ?? { x0: -0.45, x1: 0.45 };
    // 둘이 함께: 두 번째 사람은 조금 늦게 따라 한다
    return this.#people(Array.from({ length: this.count }, (_, i) => solve(this.moving ? poseAt(demo, Math.max(0, this.clock * (1 - i * 0.12)), this.ex.view) : demo.frames[0][2], this.ex.view)), b);
  }
  /** 가상 인물들의 자리. spots[i] = 화면(뒤집기 전) 가로 위치와 크기 */
  #people(all, b) {
    this.all = all; this.joints = all[0];
    const scale = all.length > 1 ? 0.7 : 0.78;
    this.spots = all.map((_, i) => ({ cx: (all.length > 1 ? [0.74, 0.26][i] : 0.5) - ((b.x0 + b.x1) / 2) * scale / this.aspect, scale }));
    return all.map((j, i) => toLandmarks(j, this.aspect, { noise: 0.0015, scale, floor: 0.95, cx: this.spots[i].cx }));
  }
  stop() {}
}
