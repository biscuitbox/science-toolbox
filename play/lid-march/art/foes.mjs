// 방해꾼과 우두머리
import { R, INK, WHITE, mat, flat, plain, outline, orb, ball, glare, frown, createSprite, shapeProfile, shapeEllipse, shapeRect, shapePoly, formRound, formFlat, formBevel, paintSurface } from './kit.mjs';
import { jar } from './jars.mjs';
/** 통조림. big: 대장 */
export function can(big, { shut = false, sq = 0 } = {}, W = 92, H = 128, cx = 46, base = 122) {
  const w = (big ? 66 : 26) + sq * 2, h = (big ? 84 : 32) - sq, top = base - h, z = 0.4, pb = createSprite(W, H, { z }), x0 = cx - (w >> 1), e = Math.round(w * 0.1);
  const body = shapeProfile(cx, top, h, t => { const d = h - t * h; return d < e ? (w / 2) * Math.sqrt(1 - ((e - d) / e) ** 2 * 0.35) : w / 2; });
  paintSurface(pb, body, formRound({ of: 'cylinder', box: [x0, top, w, h], cut: [0.18, 0.5, 0.74, 0.9], light: [-1, -0.2], tilt: [0.8, 0.45, 0.05, -0.45, -0.8] }), mat(R.tin, 4, { gloss: 0.6 }), { z });
  const curve = x => Math.round(e * Math.sqrt(Math.max(0, 1 - ((x - cx) / (w / 2)) ** 2)));
  const band = (y0, y1, ramp, step) => { for (let x = x0; x < x0 + w; x++) for (let y = y0; y < y1; y++) { const yy = y + curve(x) - (e >> 1); if (pb.has(x, yy)) { const i = (yy * W + x) * 4, nx = pb.aux[i + 2], ny = pb.aux[i + 3]; pb.brush({ z: z - 0.004, mat: { ramp, contrast: 1.5 } }); pb.put(x, yy, ramp[step]); pb.setNormal(x, yy, (nx - 128) / 127, (ny - 128) / 127); } } };
  const L0 = Math.round(top + h * (big ? 0.26 : 0.34)), L1 = Math.round(top + h * (big ? 0.8 : 0.74)); band(L0, L1, R.red, 4); band(L0 - 2, L0, R.cream, 5); band(L1, L1 + 2, R.cream, 5); if (big) { band(L0 - 8, L0 - 7, R.tin, 2); band(L1 + 6, L1 + 7, R.tin, 2); }
  paintSurface(pb, shapeEllipse(cx, top, w / 2 - 0.5, e + 0.5), formFlat(), mat(R.tin, 6), { z: z - 0.008 }); paintSurface(pb, shapeEllipse(cx, top, w / 2 - 3, Math.max(1, e - 1.5)), formFlat(), mat(R.tin, 3), { z: z - 0.01 });
  if (big) { flat(pb, R.tin, z - 0.012); pb.rect(x0 + 6, top + 13, 3, 8, R.tin[7]); pb.rect(x0 + 6, L1 + 8, 3, 5, R.tin[7]); flat(pb, R.red, z - 0.012); pb.rect(x0 + 6, L0 + 9, 3, 26, R.red[6]); pb.rect(x0 + 6, L0 + 38, 3, 3, R.red[6]); flat(pb, R.tin, z - 0.013); for (const [a, b, n] of [[50, 12, 6], [52, 14, 5], [47, 77, 7]]) pb.rect(x0 + a, top + b, n, 1, R.tin[1]);
    crown(pb, cx, top - 1, 21, R.gold, z); }
  outline(pb, z + 0.004); const fx = cx - (big ? 5 : 2), fy = Math.round(L0 + (L1 - L0) * 0.42) + 1; glare(pb, fx, fy, big ? 7 : 2.6, big ? 12 : 5, z - 0.02, shut);
  if (big) frown(pb, fx, fy + 13, 11, z - 0.02, shut); else { plain(pb, z - 0.02); pb.rect(fx - 3, fy + 6, 7, 1, INK); } return pb;
}
function crown(pb, cx, cy, w, ramp, z) { const s = shapePoly([cx - w * 0.86, cy + 2, cx - w, cy - 19, cx - w * 0.43, cy - 9, cx, cy - 24, cx + w * 0.43, cy - 9, cx + w, cy - 19, cx + w * 0.86, cy + 2]); paintSurface(pb, s, formBevel(s, { width: 3, profile: 'bevel' }), mat(ramp, 4, { gloss: 0.6 }), { z: z - 0.02 }); for (const [x, y] of [[-w, -20], [0, -25], [w, -20]]) orb(pb, cx + x, cy + y, 2.6, 2.6, ramp === R.gold ? R.red : R.film, 4, z - 0.022); flat(pb, ramp, z - 0.024); pb.rect(Math.round(cx - w * 0.8), cy - 2, Math.round(w * 1.6) + 1, 2, ramp[2]); }
const S = () => createSprite(64, 56, { z: 0.4 });                  // 작은 방해꾼 한 칸 64×56, 발바닥 (32, 52)
export function fly(up) { const pb = S(), z = 0.4; for (const s of [-1, 1]) { flat(pb, R.film, z - 0.01); pb.ellipse(32 + s * 4, up ? 40 : 46, 3.6, up ? 4 : 2, R.film[5]); } orb(pb, 32, 46, 5.4, 4.6, R.bug, 3, z); flat(pb, R.bug, z - 0.004); pb.rect(34, 43, 1, 7, R.bug[1]); outline(pb, z + 0.004); plain(pb, z - 0.02); pb.rect(28, 44, 3, 3, 0xf47e4c); pb.rect(28, 45, 1, 1, WHITE); return pb; }
export function mold({ shut, sq = 0, big = 0 } = {}) {
  const pb = S(), z = 0.4, cx = 32, r = 15 + big * 4 + sq, ry = r - sq * 2, cy = 52 - ry; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + 0.2, q = r * (0.36 + (i % 3) * 0.05); orb(pb, cx + Math.cos(a) * r * 0.72, cy + Math.sin(a) * ry * 0.72, q, q, R.mold, i % 2 ? 4 : 3, z + 0.002); }
  orb(pb, cx, cy, r * 0.86, ry * 0.86, R.mold, 4, z - 0.002); flat(pb, R.mold, z - 0.01); for (const [x, y, n] of [[-9, -8, 3], [7, -10, 2], [10, 4, 3], [-11, 5, 2], [0, 9, 2]]) pb.rect(cx + x, cy + y, n, n, R.mold[6]); outline(pb, z + 0.006); glare(pb, cx - 2, cy - 1, big ? 4 : 3.4, 6, z - 0.02, shut); plain(pb, z - 0.02); if (big) pb.ellipse(cx - 2, cy + 8, 5, 3, INK); else pb.rect(cx - 5, cy + 7, 7, 1, INK); return pb;
}
export function ice({ shut, sq = 0, weak } = {}) {
  const pb = S(), z = 0.4, cx = 34, w = 30 + sq * 2, h = 30 - sq, y = 52 - h, tip = shapePoly([cx - 24, 48, cx - 18, 14, cx - 11, 48]); paintSurface(pb, tip, formBevel(tip, { width: 2, profile: 'ridge' }), mat(R.ice, 4), { z: z + 0.004 });
  const s = shapeRect(cx - (w >> 1), y, w, h); paintSurface(pb, s, formBevel(s, { width: 4, profile: 'bevel' }), mat(R.ice, weak ? 7 : 4), { z }); for (const [a, b] of [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]]) pb.erase(cx - (w >> 1) + a, y + b);
  flat(pb, R.ice, z - 0.01); pb.rect(cx - 10, y + 5, 3, 8, R.ice[7]); pb.rect(cx - 10, y + 15, 3, 2, R.ice[7]); pb.line(cx + 6, y + h - 7, cx + 10, y + h - 11, R.ice[2], 2); outline(pb, z + 0.006); glare(pb, cx + 1, y + 14, 3.4, 6, z - 0.02, shut); plain(pb, z - 0.02); pb.rect(cx - 2, y + 22, 7, 1, INK); return pb;
}
export function wrap({ shut, sq = 0, flap = 0 } = {}) {
  const pb = S(), z = 0.4, h = 22 - sq, y = 51 - h, s = shapeRect(14 - sq, y, 38 + sq * 2, h); flat(pb, R.film, z + 0.01); pb.poly([[34, y + 2], [22, y - 10 - flap], [6, y - 7 + flap], [4, y - 2 + flap], [18, y - 3], [24, y + 4]], R.film[6]); pb.line(20, y - 6 - flap, 30, y, R.film[4], 1);
  paintSurface(pb, s, formRound({ of: 'cylinderX', box: [14, y, 38, h], light: [-0.3, -1], bands: 4 }), mat(R.film, 4), { z }); paintSurface(pb, shapeEllipse(15 - sq, y + h / 2, 6, h / 2), formFlat(), mat(R.film, 6), { z: z - 0.006 }); flat(pb, R.straw, z - 0.01); pb.ellipse(15 - sq, y + h / 2, 3, h / 4, R.straw[3]); plain(pb, z - 0.011); pb.ellipse(15 - sq, y + h / 2, 1.5, h / 7, INK); outline(pb, z + 0.012); glare(pb, 37, y + 9, 3.2, 6, z - 0.02, shut); plain(pb, z - 0.02); pb.rect(34, y + 16, 6, 1, INK); return pb;
}
const B = () => createSprite(152, 176, { z: 0.4 });                  // 우두머리 한 칸 152×176, 발바닥 (76, 170)
export const bigcan = o => can(true, o, 152, 176, 76, 170);
export function stone({ shut, sq = 0, cracked } = {}) {
  const pb = B(), z = 0.4, cx = 76, base = 170, k = 1 - sq * 0.012, P = pts => pts.flatMap(([x, y]) => [cx + x * (1 + sq * 0.01), base + y * k]), s = shapePoly(P([[-56, -4], [-61, -40], [-44, -72], [-8, -86], [30, -80], [55, -50], [58, -12], [42, 0], [-44, 0]]));
  paintSurface(pb, s, formBevel(s, { width: 13, profile: 'round' }), mat(R.stone, 4), { z }); const face = (pts, step) => { flat(pb, R.stone, z - 0.004); pb.poly(P(pts).reduce((a, v, i, q) => (i % 2 ? a : [...a, [v, q[i + 1]]]), []), R.stone[step]); };
  face([[-50, -42], [-38, -66], [-8, -80], [6, -76], [-20, -62], [-34, -40]], 6); face([[28, -74], [50, -48], [52, -14], [38, -6], [34, -40]], 3); flat(pb, R.stone, z - 0.008); for (const [x, y, n] of [[20, -20, 7], [26, -14, 5], [-46, -18, 6], [8, -68, 6], [36, -58, 4]]) pb.rect(cx + x, base + Math.round(y * k), n, 2, R.stone[2]);
  for (const [x, y, r] of [[-38, -74, 8], [-28, -80, 7], [34, -80, 9], [44, -70, 7], [24, -84, 6], [-54, -8, 6], [50, -6, 7]]) orb(pb, cx + x, base + y * k, r, r * 0.72, R.moss, 3, z - 0.01); outline(pb, z + 0.01);
  const fy = Math.round(base - 46 * k); if (cracked) { plain(pb, z - 0.018); for (const [a, b, c, d] of [[18, -82, 10, -62], [10, -62, 24, -50], [24, -50, 13, -32], [13, -32, 22, -14], [24, -50, 38, -44]]) pb.line(cx + a, base + b * k, cx + c, base + d * k, INK, 3); }
  glare(pb, cx - 14, fy, 8, 14, z - 0.02, shut); frown(pb, cx - 14, fy + 20, 9, z - 0.02, shut); flat(pb, R.cream, z - 0.024); for (const q of [-1, 1]) { pb.line(cx - 14 + q * 4, fy + 14, cx - 14 + q * 20, fy + 19, R.cream[5], 5); pb.line(cx - 14 + q * 20, fy + 19, cx - 14 + q * 25, fy + 26, R.cream[5], 3); } return pb;
}
export function queen({ shut, sq = 0, big = 0 } = {}) {
  const pb = B(), z = 0.4, cx = 76, r = 50 + big * 4 + sq, ry = 50 + big * 4 - sq * 2, cy = 170 - ry; for (let i = 0; i < 7; i++) { const a = -Math.PI * (0.18 + i * 0.107), x = cx + Math.cos(a) * (r + 17), y = cy + Math.sin(a) * (ry + 13); plain(pb, z + 0.02); pb.line(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * ry * 0.8, x, y, INK, 5); flat(pb, R.mold, z + 0.018); pb.line(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * ry * 0.8, x, y, R.mold[3], 3); orb(pb, x, y, i % 2 ? 7.5 : 6, i % 2 ? 7.5 : 6, i % 2 ? R.gold : R.pink, i % 2 ? 4 : 3, z + 0.01); }
  for (let i = 0; i < 13; i++) { const a = i / 13 * 6.283, q = r * (0.25 + (i % 3) * 0.035); orb(pb, cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * ry * 0.78, q, q, R.mold, 3 + (i % 2), z + 0.004); } orb(pb, cx, cy, r * 0.86, ry * 0.86, R.mold, 4, z - 0.002);
  for (const [x, y, n] of [[-25, -24, 5], [27, -26, 4], [33, 12, 6], [-32, 17, 5], [5, 35, 4]]) orb(pb, cx + x, cy + y, n, n * 0.8, R.mold, 6, z - 0.01); outline(pb, z + 0.024);
  glare(pb, cx - 6, cy - 6, 8, 14, z - 0.02, shut); plain(pb, z - 0.02); pb.ellipse(cx - 6, cy + 16, 9, big ? 9 : 5, INK); plain(pb, z - 0.022); pb.ellipse(cx - 6, cy + 18, 6, big ? 5 : 2, R.mouth[2]); if (big) for (const q of [-1, 1]) { plain(pb, z - 0.024); pb.poly([[cx - 9 + q * 5, cy + 8], [cx - 4 + q * 5, cy + 8], [cx - 6 + q * 5, cy + 13]], WHITE); } return pb;
}
/** 꽁꽁왕. open: 문이 열림, empty: 속이 빔 */
export function king({ shut, sq = 0, open, empty } = {}) {
  const pb = B(), z = 0.4, cx = 76, base = 170, w = 92 + sq * 2, h = 124 - sq, y = base - h - 1, x0 = cx - (w >> 1), s = shapeRect(x0, y, w, h); paintSurface(pb, s, formBevel(s, { width: 5, profile: 'bevel' }), mat(R.ice, 5), { z }); for (const [a, b] of [[0, 0], [1, 0], [0, 1], [w - 1, 0], [w - 2, 0], [w - 1, 1]]) pb.erase(x0 + a, y + b);
  const iy = y + 46, ih = h - 54; plain(pb, z - 0.004); pb.rect(x0 + 6, iy, w - 12, ih, 0x101c3c);
  if (open) { plain(pb, z - 0.006); for (let q = 0; q < 3; q++) pb.ellipse(cx, iy + ih / 2 + 2, 35 - q * 8, 33 - q * 8, [0x40200e, 0x985414, 0xe89c20][q]); if (!empty) { const j = jar('gil', { lid: 6, face: 'calm', elder: true }); for (let yy = 0; yy < 92; yy++) for (let xx = 0; xx < 68; xx++) if (j.has(xx, yy) && iy + ih - 90 + yy > iy + 1 && iy + ih - 90 + yy < iy + ih) { const i = (yy * 68 + xx) * 4; pb.brush({ z: z - 0.05, occ: 0, mat: { unlit: true } }); pb.put(cx - 34 + xx, iy + ih - 90 + yy, j.colorAt(xx, yy)); } }
    for (const q of [-1, 1]) { const a = q < 0 ? x0 + 6 : x0 + w - 7, b = a + q * 17, d = shapePoly([a, iy, b, iy - 7, b, iy + ih + 5, a, iy + ih]); paintSurface(pb, d, formFlat(), mat(R.ice, q < 0 ? 5 : 3), { z: z - 0.03 }); flat(pb, R.ice, z - 0.032); pb.line(b, iy - 7, b, iy + ih + 5, R.ice[2], 1); } }
  else for (const q of [0, 1]) { const dw = (w - 14) >> 1, d = shapeRect(x0 + 6 + q * (dw + 2), iy, dw, ih); paintSurface(pb, d, formBevel(d, { width: 2, profile: 'bevel' }), mat(R.ice, 4), { z: z - 0.03 }); plain(pb, z - 0.034); pb.rect(q ? x0 + 6 + dw + 7 : x0 + 6 + dw - 8, iy + 20, 4, 22, INK); flat(pb, R.film, z - 0.036); pb.rect(q ? x0 + 6 + dw + 8 : x0 + 6 + dw - 7, iy + 21, 2, 20, R.film[6]); flat(pb, R.ice, z - 0.036); pb.rect(x0 + 10 + q * (dw + 2), iy + 5, 2, 14, R.ice[7]); }
  crown(pb, cx, y - 1, 25, R.ice, z); for (const [a, n] of [[-40, 11], [-31, 7], [-23, 9], [28, 8], [36, 12], [42, 6]]) { const t = shapePoly([cx + a - 4, y, cx + a + 4, y, cx + a, y + n]); paintSurface(pb, t, formFlat(), mat(R.film, 6), { z: z - 0.012 }); } outline(pb, z + 0.004);
  glare(pb, cx - 6, y + 21, 7.5, 14, z - 0.05, shut); frown(pb, cx - 6, y + 34, 9, z - 0.05, false); return pb;
}
