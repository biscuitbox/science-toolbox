// 카메라와 MediaPipe 인식 모델. 영상은 이 기기 안에서만 처리하고 저장하거나 보내지 않는다.
// 모델과 라이브러리는 각도기 홈트(arts/home-training/app)에 있는 파일을 함께 쓴다.
const BASE = new URL('../../../../arts/home-training/app/', import.meta.url);
let model = null;

async function loadModel() {
  if (model) return model;
  const { FilesetResolver, PoseLandmarker } = await import(new URL('vendor/mediapipe/vision_bundle.mjs', BASE).href);
  const files = await FilesetResolver.forVisionTasks(new URL('vendor/mediapipe/wasm', BASE).href);
  // 박자 게임이라 정확한 모델보다 빠른 모델을 쓴다
  const make = delegate => PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: new URL('models/pose_landmarker_lite.task', BASE).href, delegate }, runningMode: 'VIDEO', numPoses: 1 });
  try { model = await make('GPU'); } catch { model = await make('CPU'); }
  return model;
}
const REASONS = {
  NotAllowedError: ['카메라 사용이 막혀 있어요', '주소창 왼쪽의 자물쇠(또는 카메라) 아이콘을 눌러 카메라를 허용한 뒤 다시 눌러 주세요.'],
  NotFoundError: ['카메라를 찾지 못했어요', '웹캠이 꽂혀 있는지, 노트북의 카메라 가리개를 확인해 주세요.'],
  NotReadableError: ['다른 프로그램이 카메라를 쓰고 있어요', '화상회의나 카메라 앱을 닫고 다시 눌러 주세요.'],
};
export class CameraError extends Error { constructor(title, help) { super(title); this.help = help; } }

export class Camera {
  constructor() { this.video = document.createElement('video'); this.video.muted = true; this.video.playsInline = true; this.fresh = 0; this.fps = 0; }
  /** 사람이 그만두었으면(stopped) 뒤늦게 허락된 카메라도 바로 끈다 */
  async start() {
    if (!navigator.mediaDevices?.getUserMedia) throw new CameraError('이 주소에서는 카메라를 쓸 수 없어요', 'https로 시작하는 주소에서 열어 주세요.');
    try { this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60, min: 15 } } }); }
    catch (e) { throw new CameraError(...(REASONS[e.name] ?? ['카메라를 열지 못했어요', `브라우저가 알려 준 이유: ${e.name}`])); }
    if (this.stopped) return this.stop();
    this.stream.getVideoTracks()[0].addEventListener('ended', () => { if (!this.stopped) this.onlost?.(); });
    this.video.srcObject = this.stream; await this.video.play(); if (this.stopped) return this.stop();
    try { this.model = await loadModel(); } catch (e) { this.stop(); console.error(e); throw new CameraError('동작 인식 모델을 불러오지 못했어요', '인터넷 연결을 확인하고 새로 고쳐 주세요. 크롬이나 엣지 최신판을 권해요.'); }
    if (this.stopped) return this.stop();
    this.#watch();
  }
  /** 장면마다 찍힌 시각을 적어 둔다. 알려 주지 않는 브라우저에서는 받은 시각을 쓰고, 차이는 박자 맞추기가 흡수한다 */
  #watch() {
    if (!this.video.requestVideoFrameCallback) { this.poll = true; return; }
    const next = (now, meta) => { if (this.stopped) return; const c = meta.captureTime; this.fresh = c && now - c >= 0 && now - c < 500 ? c : now; this.video.requestVideoFrameCallback(next); };
    this.video.requestVideoFrameCallback(next);
  }
  get aspect() { return this.video.videoWidth / this.video.videoHeight || 4 / 3; }
  /** 새 장면이 있으면 { lm: 관절점 | null, t: 찍힌 시각(초, performance.now 기준) }, 없으면 undefined */
  read() {
    const v = this.video; if (!this.model || v.readyState < 2 || this.stopped) return undefined;
    if (this.poll) { if (v.currentTime === this.seen) return undefined; this.seen = v.currentTime; this.fresh = performance.now(); }
    if (!this.fresh) return undefined;
    const t = this.fresh; this.fresh = 0;
    const stamp = Math.max((this.stamp ?? 0) + 1, performance.now()); this.stamp = stamp;
    const lm = this.model.detectForVideo(v, stamp).landmarks[0] ?? null;
    if (this.prev && t > this.prev) this.fps += (1000 / (t - this.prev) - this.fps) * 0.1; this.prev = t;
    return { lm, t: t / 1000 };
  }
  stop() { this.stopped = true; this.stream?.getTracks().forEach(t => t.stop()); this.video.srcObject = null; }
}
