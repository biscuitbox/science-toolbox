// 손동작: 한 손을 들어 가리키기(손 커서)와 두 팔 X로 멈추기. 화면 없이 계산만 한다(node로 시험할 수 있다).
// 관절점은 카메라가 찍은 그대로라 사람의 왼쪽이 x가 크다. 화면은 거울이므로 방향을 뒤집어 돌려준다.

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const SEEN = 0.35;                       // 이만큼은 또렷해야 그 관절을 믿는다

/** 한 손을 어깨 위로 들면 그 손이 커서가 된다. 먼저 든 손만 따라가고, 내릴 때까지 바꾸지 않는다 */
export class Pointer {
  constructor() { this.side = null; }
  /**
   * 돌려주는 값: { x, y } (메뉴 안의 자리, 왼쪽 위가 0) | null
   * 얼굴 앞으로 바로 올린 손은 물을 마시는 것으로 보고 따라가지 않는다. 옆으로 든 손은 가운데 카드를 가리키느라 얼굴 앞을 지나도 된다
   * sip: 물을 자주 마시는 때(쉬기, 멈춤). 따라가던 손도 얼굴에 가까워지면 놓는다
   */
  read(m, { sip = false } = {}) {
    if (!m || m.flat < 45 || m.hip.y < m.sh.y) { this.side = null; return null; }      // 누웠거나, 웹캠이 옆으로 돌아가거나 뒤집혀 있다
    const up = s => (m.P['wrist' + s].v < SEEN ? -9 : m[s].wristUp), near = s => Math.hypot(m.P['wrist' + s].x - m.P.nose.x, m.P['wrist' + s].y - m.P.nose.y) < m.torso * 0.5;
    if (this.side && (up(this.side) < -0.35 || (sip && near(this.side)))) this.side = null;
    if (!this.side) this.side = ['L', 'R'].filter(s => up(s) > 0.15 && !near(s)).sort((a, b) => up(b) - up(a))[0] ?? null;
    if (!this.side) return null;
    return { x: clamp(0.5 + (m.sh.x - m.P['wrist' + this.side].x) / m.torso / 1.8), y: clamp(0.95 - up(this.side)) };
  }
}

/** 두 팔을 가슴 앞에서 X로 엇갈렸는지. 팔짱은 손목이 팔꿈치보다 낮아서 X가 아니다 */
export function crossed(m) {
  if (!m || m.turn < 0.4) return false;
  const { wristL: a, wristR: b, elbowL, elbowR } = m.P, T = m.torso;
  if (Math.min(a.v, b.v) < SEEN || m.flat < 60) return false;
  if (b.x - a.x < 0.12 * T || a.x > m.sh.x + 0.04 * T || b.x < m.sh.x - 0.04 * T) return false;                  // 두 손목이 서로 자리를 바꿨다
  // 겹친 팔은 한쪽 손목이 낮게 읽히기도 한다. 그래서 두 팔의 평균으로 보고, 한 팔씩은 조금 낮아도 봐준다
  const liftL = elbowL.y - a.y, liftR = elbowR.y - b.y;
  if (liftL + liftR < 0.16 * T || Math.min(liftL, liftR) < -0.05 * T || elbowL.x - elbowR.x < -0.3 * T) return false;
  return [a, b].every(w => w.y > m.sh.y - 0.5 * T && w.y < m.hip.y - 0.25 * T);
}

/** 붙들고 있기: on이 이어지면 0에서 1로 찬다. 잠깐(grace초) 끊긴 것은 봐준다 */
export class Hold {
  constructor(seconds, grace = 0) { this.seconds = seconds; this.grace = grace; this.time = 0; this.gap = 0; }
  update(on, dt) {
    if (on) { this.gap = 0; this.time += dt; } else if ((this.gap += dt) > this.grace) this.time = Math.max(0, this.time - dt * 2);
    return clamp(this.time / this.seconds);
  }
  reset() { this.time = 0; this.gap = 0; }
}

/** 커서에서 가장 가까운 칸. 떨림으로 옆 칸에 튀지 않게, 다른 칸이 25% 넘게 가까울 때만 옮긴다. boxes: [{x, y, w, h}] */
export function nearest(p, boxes, now = -1) {
  // 한 줄로 놓인 카드는 놓인 방향만 본다. 세로 줄에서 손이 옆으로 멀어도 위아래로 잘 옮겨진다
  const spread = (k, size) => boxes.some(b => Math.abs(b[k] - boxes[0][k]) > boxes[0][size] / 2), sx = spread('x', 'w'), sy = spread('y', 'h');
  const far = b => Math.hypot(sx ? p.x - b.x - b.w / 2 : 0, sy ? p.y - b.y - b.h / 2 : 0), d = boxes.map(far), best = d.indexOf(Math.min(...d));
  return now >= 0 && now < boxes.length && best !== now && d[best] > d[now] * 0.75 ? now : best;
}
