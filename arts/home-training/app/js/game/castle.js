// 디펜스 그림: 성문, 탑 다섯 가지, 날아가는 공격. 몬스터와 배경은 art.js에 있다.
import { HIT_COLORS } from './art.js';

const INK = '#15272F', STONE = '#8FA3AE', LIGHT = '#B9C8D0', DARK = '#5F7682', GOLD = '#F2B632', TAU = Math.PI * 2;

/** 키 100짜리 좌표로 그린다. (0,0) = 바닥 가운데 */
function frame(ctx, x, y, size, draw) { ctx.save(); ctx.translate(x, y); ctx.scale(size / 100, size / 100); ctx.lineJoin = ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 4; draw(); ctx.restore(); }
const box = (c, x, y, w, h, fill, r = 2) => { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); c.stroke(); };
const dot = (c, x, y, r, fill) => { c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.stroke(); };
const star = (c, x, y, r, fill) => { c.fillStyle = fill; c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); c.fill(); c.stroke(); };

/** 성문. hearts: 남은 버팀(0~5), hit: 방금 부딪혔으면 0~1 */
export function drawGate(ctx, x, y, size, { hearts = 5, hit = 0, t = 0 } = {}) {
  frame(ctx, x, y, size, () => {
    ctx.translate(hit * Math.sin(t * 60) * 1.5, 0);
    box(ctx, -34, -84, 68, 84, STONE);
    for (const i of [0, 1, 2, 3]) box(ctx, -36 + i * 19.4, -97, 13, 16, LIGHT);
    ctx.fillStyle = DARK; for (const [a, b] of [[-26, -70], [14, -74], [-24, -20], [18, -30]]) ctx.fillRect(a, b, 10, 4);
    // 문짝: 버팀이 줄면 금이 간다
    ctx.fillStyle = '#9A5B2E'; ctx.beginPath(); ctx.moveTo(-19, 0); ctx.lineTo(-19, -34); ctx.arc(0, -34, 19, Math.PI, 0); ctx.lineTo(19, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(0, 0); ctx.moveTo(-18, -18); ctx.lineTo(18, -18); ctx.stroke();
    const cracks = ['M-12,-46L-6,-38L-10,-30', 'M12,-44L6,-34L12,-26L8,-20', 'M-14,-14L-6,-8L-10,-2', 'M4,-16L10,-10L5,-3'];
    ctx.strokeStyle = '#2A1408'; for (let i = 0; i < 5 - hearts && i < 4; i++) ctx.stroke(new Path2D(cracks[i]));
    // 깃발: 각도기 무늬
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, -97); ctx.lineTo(0, -124); ctx.stroke();
    const w = Math.sin(t * 3) * 2; ctx.fillStyle = GOLD; ctx.beginPath(); ctx.moveTo(0, -124); ctx.quadraticCurveTo(12, -128 + w, 24, -122 + w); ctx.lineTo(24, -108 + w); ctx.quadraticCurveTo(12, -113 + w, 0, -109); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(12, -112 + w, 6, Math.PI, 0); ctx.stroke();
  });
}

/** 탑. level 1~3은 받침의 점, kick: 방금 쐈으면 1 → 0 */
const TOWERS = {
  cardio(c, col, kick) { c.save(); c.translate(-2, -62); c.rotate(-0.35); c.translate(-kick * 7, 0); box(c, -20, -12, 46, 24, '#4A6B7C', 8); box(c, 20, -15, 10, 30, col, 3); c.restore(); star(c, -6, -62, 12, col); },
  leg(c, col, kick) { c.fillStyle = '#B4553A'; c.beginPath(); c.moveTo(-28, -78); c.lineTo(-22, -46); c.lineTo(22, -46); c.lineTo(28, -78); c.closePath(); c.fill(); c.stroke(); c.lineWidth = 2.5; c.beginPath(); for (let i = -2; i <= 2; i++) { c.moveTo(i * 12, -76); c.lineTo(i * 10 + 4, -47); } c.stroke(); c.lineWidth = 4; c.fillStyle = col; c.beginPath(); c.ellipse(0, -79 + kick * 3, 29, 9, 0, 0, TAU); c.fill(); c.stroke(); c.beginPath(); c.moveTo(12, -112 + kick * 26); c.lineTo(3, -88 + kick * 6); c.stroke(); dot(c, 2, -88 + kick * 6, 5, '#F4F7F5'); },
  core(c, col, kick, t) { box(c, -13, -58, 26, 16, LIGHT); c.save(); c.translate(0, -76); c.rotate(t * (1.2 + kick * 14)); for (const s of [0, 1, 2]) { c.save(); c.rotate((s * TAU) / 3); c.fillStyle = col; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(20, -20, 28, -3); c.quadraticCurveTo(16, -4, 0, 0); c.fill(); c.stroke(); c.restore(); } dot(c, 0, 0, 7, '#F4F7F5'); c.restore(); },
  arm(c, col, kick) { c.save(); c.translate(2, -72); c.lineWidth = 13; c.beginPath(); c.arc(-14, 0, 34, -1.15, 1.15); c.stroke(); c.lineWidth = 6; c.strokeStyle = col; c.stroke(); c.strokeStyle = INK; c.lineWidth = 2.5; const p = kick ? 0 : -16; c.beginPath(); c.moveTo(0, -31); c.lineTo(p, 0); c.lineTo(0, 31); c.stroke(); if (!kick) { c.lineWidth = 4; c.beginPath(); c.moveTo(-16, 0); c.lineTo(28, 0); c.moveTo(21, -6); c.lineTo(29, 0); c.lineTo(21, 6); c.stroke(); } c.restore(); },
  flex(c, col, kick, t) { c.lineWidth = 5; c.beginPath(); c.moveTo(-27, -44); c.lineTo(-22, -104); c.lineTo(22, -104); c.lineTo(27, -44); c.stroke(); c.lineWidth = 4; c.save(); c.translate(0, -103); c.rotate(Math.sin(t * (kick ? 22 : 2)) * (0.06 + kick * 0.35)); dot(c, 0, 45, 5, INK); c.fillStyle = col; c.beginPath(); c.moveTo(-20, 42); c.quadraticCurveTo(-14, 34, -13, 20); c.arc(0, 19, 13, Math.PI, 0); c.quadraticCurveTo(14, 34, 20, 42); c.closePath(); c.fill(); c.stroke(); c.restore(); },
};
export function drawTower(ctx, group, x, y, size, { level = 1, kick = 0, t = 0 } = {}) {
  frame(ctx, x, y, size, () => {
    ctx.fillStyle = STONE; ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(-20, -44); ctx.lineTo(20, -44); ctx.lineTo(26, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    box(ctx, -25, -50, 50, 9, LIGHT);
    for (let i = 0; i < 3; i++) { ctx.lineWidth = 2.5; dot(ctx, (i - 1) * 12, -20, 4.2, i < level ? GOLD : DARK); } ctx.lineWidth = 4;
    TOWERS[group](ctx, HIT_COLORS[group], kick, t);
  });
}

/** 날아가는 공격. k: 0(탑) → 1(몬스터). auto: 탑이 스스로 쏜 작은 공격 */
export function drawShot(ctx, group, [x0, y0], [x1, y1], k, { auto = false, d = 1, sharp = false } = {}) {
  const col = HIT_COLORS[group], r = (auto ? 6 : sharp ? 15 : 11) * d, x = x0 + (x1 - x0) * k, arch = group === 'leg' ? 0 : Math.abs(x1 - x0) * 0.22, y = y0 + (y1 - y0) * k - Math.sin(k * Math.PI) * arch;
  ctx.save(); ctx.lineWidth = 3 * d; ctx.strokeStyle = INK; ctx.lineCap = 'round';
  if (group === 'cardio') star(ctx, x, y, r * 1.3, col);
  else if (group === 'leg') { ctx.strokeStyle = col; ctx.lineWidth = (auto ? 4 : 8) * d; for (const i of [0, 1, 2]) { ctx.globalAlpha = 1 - i * 0.3; ctx.beginPath(); ctx.arc(x - i * 16 * d, y1, r * 2.2, Math.PI * 1.15, Math.PI * 1.95); ctx.stroke(); } }
  else if (group === 'core') { ctx.translate(x, y); ctx.rotate(k * 14); ctx.strokeStyle = col; ctx.lineWidth = (auto ? 4 : 7) * d; for (const a of [0, Math.PI]) { ctx.beginPath(); ctx.arc(0, 0, r * 1.2, a, a + 2.2); ctx.stroke(); } }
  else if (group === 'arm') { const a = Math.atan2(y1 - y0 - Math.cos(k * Math.PI) * Math.PI * arch, x1 - x0); ctx.translate(x, y); ctx.rotate(a); ctx.lineWidth = (auto ? 9 : 13) * d; ctx.beginPath(); ctx.moveTo(-r * 2.4, 0); ctx.lineTo(r, 0); ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = (auto ? 4 : 7) * d; ctx.stroke(); }
  else { ctx.strokeStyle = col; ctx.lineWidth = (auto ? 4 : 6) * d; for (const i of [-1, 0, 1]) { ctx.beginPath(); ctx.moveTo(x - r * 2.4, y + i * r); ctx.quadraticCurveTo(x - r, y + i * r - r, x + r, y + i * r); ctx.stroke(); } }
  ctx.restore();
}
