// 시험용 사람: 손목 자리(어깨 너비를 1로)로 MediaPipe 모양의 관절점을 만든다. [왼손 x, y, 오른손 x, y] x는 거울에 보이는 방향
export const POSES = {
  down: [-0.62, -1.5, 0.62, -1.5], kung: [-0.4, -1.5, 0.4, -1.5], chest: [-0.45, -0.6, 0.45, -0.6], apart: [-0.6, -0.5, 0.6, -0.5],
  ttak: [-0.12, -0.5, 0.12, -0.5], shoulder: [-0.75, 0.25, 0.75, 0.25], chaeng: [-0.5, 1.4, 0.5, 1.4], ppi: [-1.9, 0, 1.9, 0],
  cross: [0.3, -0.15, -0.3, -0.15], pointL: [-0.9, 0.7, 0.62, -1.5], pointR: [-0.62, -1.5, 0.9, 0.7],
};
export const blend = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
let s = 7; const rnd = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296 - 0.5;
export function person(p, { size = 0.2, noise = 0, aspect = 4 / 3, cx = 0.5, cy = 0.42 } = {}) {
  const at = (x, y) => ({ x: cx - (x * size) / aspect + rnd() * noise, y: cy - y * size + rnd() * noise, z: 0, visibility: 0.95 });
  const lm = Array.from({ length: 33 }, () => at(0, 0));
  lm[0] = at(0, 0.62); lm[11] = at(-0.5, 0); lm[12] = at(0.5, 0); lm[15] = at(p[0], p[1]); lm[16] = at(p[2], p[3]);
  const elbow = (sx, x, y) => { const dx = x - sx, dy = y, d = Math.hypot(dx, dy) || 1, h = Math.sqrt(Math.max(0, 0.64 - (d * d) / 4)), o = Math.sign(sx); return at(sx + dx / 2 + (o * h * Math.abs(dy)) / d, dy / 2 - (h * Math.abs(dx)) / d); };
  lm[13] = elbow(-0.5, p[0], p[1]); lm[14] = elbow(0.5, p[2], p[3]); lm[23] = at(-0.33, -1.5); lm[24] = at(0.33, -1.5);
  return lm;
}
