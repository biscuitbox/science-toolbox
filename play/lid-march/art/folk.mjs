// 인트로의 사람, 솥, 그리고 보따리
import { R, INK, WHITE, mat, flat, plain, outline, halo, orb, ball, createSprite, shapeEllipse, shapePoly, shapeRect, formRound, formFlat, formBevel, paintSurface } from './kit.mjs';
export const CELL = [96, 96, 48, 90];
/** 사람. left·hand: 손 자리(발바닥 가운데에서 잰 px), stick: 북채 */
export function person({ coat, hair, bun, sad, glad, stick, left, hand, nod = 0, small }) {
  const pb = createSprite(96, 96, { z: 0.38 }), z = 0.38, cx = 48, base = 90, k = small ? 0.8 : 1, h = Math.round(38 * k), top = base - 5 - h;
  for (const s of [-1, 1]) paintSurface(pb, shapeEllipse(cx + s * 7 * k, base - 2.5, 6 * k, 3), formFlat(), mat(R.navy, 2), { z: z + 0.01 });
  const body = shapePoly([cx - 10 * k, top, cx + 10 * k, top, cx + 16 * k, base - 5, cx - 16 * k, base - 5]); paintSurface(pb, body, formRound({ of: 'cylinder', box: [cx - 16 * k, top, 32 * k, h], light: [-1, -0.3], bands: 4 }), mat(coat, 3), { z });
  flat(pb, R.cream, z - 0.004); pb.rect(cx - 1, top + 2, 2, h - 5, R.cream[5]); if (bun) { const a = shapeRect(cx - 10, top + 17, 20, 15); paintSurface(pb, a, formFlat(), mat(R.cream, 5), { z: z - 0.006 }); flat(pb, R.cream, z - 0.008); pb.rect(cx - 10, top + 17, 20, 1, R.cream[3]); pb.rect(cx - 7, top + 22, 6, 1, R.cream[3]); }
  const hy = top - 11 * k + nod, r = 13.5 * k;
  if (bun) orb(pb, cx - 3, hy - 16, 6, 5, hair, 3, z - 0.01); orb(pb, cx, hy, r, r * 0.96, R.skin, 4, z - 0.02); outline(pb, z + 0.012);
  flat(pb, hair, z - 0.026); for (let y = -Math.ceil(r); y <= (bun ? -2 : -1); y++) for (let x = -Math.ceil(r); x <= Math.ceil(r); x++) if (x * x + (y / 0.96) ** 2 <= r * r + 1) { const line = bun ? -r * 0.35 - x * 0.1 : -r * 0.18 + (((x + 40) >> 2) % 2) * 2; if (y < line || (x < -r * 0.72 && y < 3)) pb.put(Math.round(cx + x), Math.round(hy + y), hair[y < -r * 0.72 ? hair.length - 1 : x < -r * 0.2 ? 3 : 2]); }
  plain(pb, z - 0.03); const ey = Math.round(hy + (bun ? 3 : 2)); for (const s of [-1, 1]) { const x = Math.round(cx + 2 + s * 5 * k); if (sad) { pb.rect(x - 2, ey + 1, 4, 1, INK); pb.rect(s < 0 ? x - 3 : x + 2, ey, 1, 1, INK); } else if (bun || glad) { pb.rect(x - 1, ey - 1, 3, 1, INK); pb.rect(x - 2, ey, 1, 2, INK); pb.rect(x + 2, ey, 1, 2, INK); } else { pb.rect(x - 1, ey - 1, 2, 4, INK); } }
  if (sad) { pb.rect(cx, ey + 6, 5, 1, INK); pb.rect(cx - 1, ey + 7, 1, 1, INK); pb.rect(cx + 5, ey + 7, 1, 1, INK); } else if (glad) { pb.rect(cx - 1, ey + 4, 7, 1, INK); pb.rect(cx, ey + 5, 5, 2, R.mouth[2]); } else { pb.rect(cx, ey + 6, 5, 1, INK); pb.rect(cx - 1, ey + 5, 1, 1, INK); pb.rect(cx + 5, ey + 5, 1, 1, INK); }
  flat(pb, R.red, z - 0.03); for (const s of [-1, 1]) pb.rect(Math.round(cx + 1 + s * 8 * k), ey + 3, 3, 2, R.red[5]);
  for (const [s, p] of [[-1, left], [1, hand]]) { const x0 = Math.round(cx + s * 9 * k), y0 = top + 5, x1 = cx + p[0], y1 = base + p[1], up = p[1] < -34; if (stick) { const ex = x1 + s * (up ? 5 : -5), ey2 = y1 + (up ? -13 : 13); plain(pb, z - 0.034); pb.line(x1, y1, ex, ey2, INK, 5); pb.disc(ex, ey2, 4, INK); flat(pb, R.straw, z - 0.036); pb.line(x1, y1, ex, ey2, R.straw[4], 3); pb.disc(ex, ey2, 2.8, R.straw[4]); }
    plain(pb, z - 0.038); pb.line(x0, y0, x1, y1, INK, 8); pb.disc(x1, y1, 4.6, INK); flat(pb, coat, z - 0.04); pb.line(x0, y0, x1, y1, coat[4], 6); flat(pb, R.skin, z - 0.042); pb.disc(x1, y1, 3.4, R.skin[4]); }
  halo(pb, z + 0.016, base + 1); return pb;
}
const G = { coat: R.violet, hair: R.gray, bun: true }, K = { coat: R.red, hair: R.hair, small: true }, up = { left: [-20, -62], hand: [20, -62] }, low = { left: [-12, -20], hand: [12, -20] };
export const folk = () => [
  [...[-41, -37, -32].map((x, i) => person({ ...G, left: [x, -58], hand: [15, -20], nod: i === 1 ? 0 : 1 })), person({ ...G, ...low, sad: true, nod: 3 }), person({ ...G, ...low }), person({ ...G, ...up, glad: true }), person({ ...G, ...low, glad: true })],
  [person({ ...K, left: [-15, -38], hand: [15, -38] }), person({ ...K, left: [-13, -46], hand: [13, -46], glad: true }), person({ ...K, ...low, left: [-11, -16], hand: [11, -16], sad: true, nod: 2 }), person({ ...K, stick: true, left: [-22, -44], hand: [22, -44] }), person({ ...K, stick: true, left: [-22, -44], hand: [15, -21] }), person({ ...K, stick: true, left: [-15, -21], hand: [22, -44] }), person({ ...K, left: [-18, -58], hand: [18, -58], glad: true })],
];
export function pot(sq) { const pb = createSprite(96, 96, { z: 0.36 }), z = 0.36, cx = 48, base = 90, h = 20 - sq, w = 21 + sq, y = base - h, s = shapePoly([cx - w, y, cx - w, y + h * 0.45, cx - w * 0.7, y + h * 0.85, cx - w * 0.3, base, cx + w * 0.3, base, cx + w * 0.7, y + h * 0.85, cx + w, y + h * 0.45, cx + w, y]); paintSurface(pb, s, formRound({ of: 'cylinder', box: [cx - w, y, w * 2, h], light: [-1, -0.4] }), mat(R.iron, 2), { z }); paintSurface(pb, shapeEllipse(cx, y, w + 2, 4.5), formFlat(), mat(R.iron, 4), { z: z - 0.006 }); plain(pb, z - 0.008); pb.ellipse(cx, y, w - 2, 2.6, 0x10141e); outline(pb, z + 0.004); halo(pb, z + 0.008, base + 1); return pb; }
/** 보따리. 한 칸 64×72, 매듭이 (32, 40)쯤 */
export function bundle(ramp, step = 4) {
  const pb = createSprite(64, 80, { z: 0.36 }), z = 0.36, cx = 32; plain(pb, z + 0.01); for (const x of [-20, 0, 20]) pb.line(cx + x, 22, cx, 46, R.cream[4], 1);
  for (const [i, x] of [[0, -17], [1, 17], [2, 0]]) { const s = shapeEllipse(cx + x, 20, 10, 17); paintSurface(pb, s, ball(cx, 22, 28, 22), mat(i === 2 ? R.cream : R.red, i === 2 ? 5 : 4), { z: z + (i === 2 ? 0 : 0.002) }); } for (let y = 21; y < 40; y++) for (let x = 0; x < 64; x++) if (pb.has(x, y) && pb.zAt(x, y) <= Math.round((z + 0.004) * 255) && pb.colorAt(x, y) !== INK) pb.erase(x, y);
  plain(pb, z + 0.01); for (const x of [-20, 0, 20]) pb.line(cx + x, 21, cx, 46, R.cream[4], 1);
  orb(pb, cx, 60, 17, 12, ramp, step, z - 0.01); for (const s of [-1, 1]) { const e = shapePoly([cx, 50, cx + s * 11, 41, cx + s * 13, 47, cx + s * 4, 52]); paintSurface(pb, e, formFlat(), mat(ramp, step + (s < 0 ? 1 : -1)), { z: z - 0.014 }); } flat(pb, ramp, z - 0.016); pb.rect(cx - 3, 48, 7, 5, ramp[Math.max(1, step - 1)]); for (const s of [-1, 1]) pb.line(cx + s * 3, 54, cx + s * 9, 62, ramp[Math.max(1, step - 2)], 1); outline(pb, z + 0.014); halo(pb, z + 0.018, 200); return pb;
}
/** 도착 깃발 (글자는 게임에서 쓴다) */
export function goal(ramp) { const pb = createSprite(72, 128, { z: 0.4 }), z = 0.4; flat(pb, R.straw, z); pb.rect(8, 8, 4, 116, R.straw[3]); pb.rect(8, 8, 1, 116, R.straw[5]); orb(pb, 10, 6, 4, 4, R.gold, 4, z - 0.01); const s = shapePoly([12, 14, 66, 28, 12, 45]); paintSurface(pb, s, formBevel(s, { width: 2, profile: 'bevel' }), mat(ramp, 4), { z: z - 0.004 }); outline(pb, z + 0.004); return pb; }
