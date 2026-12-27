// 그림 도구: 픽셀코어 엔진 위에서 쓰는 색 단계표(ramp)와 붓. 명암은 엔진의 조명이 단계표 안에서 고른다.
import { rampFrom, createSprite, shapeProfile, shapeRect, shapeEllipse, shapePoly, formRound, formFlat, formBevel, paintSurface, patternOf } from './engine/pixelcore.js';
export { rampFrom, createSprite, shapeProfile, shapeRect, shapeEllipse, shapePoly, formRound, formFlat, formBevel, paintSurface, patternOf };
export const INK = 0x24101c, PAPER = 0xffe2a4, WHITE = 0xfffaea, KEY = 0xff00ff;
export const R = {
  tong: rampFrom([0x2a1016, 0x6e2c1e, 0xb4582c, 0xe08a48, 0xffd296], 8), gil: rampFrom([0x1e0e18, 0x4a2428, 0x7c4430, 0xb4744a, 0xf2bc84], 8),
  chili: rampFrom([0x3a0a18, 0x6e1424, 0x9c1c28, 0xc83c34, 0xf08a68], 8), red: rampFrom([0x2c0a1a, 0x7c1626, 0xd2382c, 0xf47e4c, 0xffcf98], 8),
  cream: rampFrom([0x3c2a38, 0x94705e, 0xd8b88c, 0xf6e4ba, 0xfffaea], 8), leaf: rampFrom([0x16302a, 0x3a6c38, 0x7db343, 0xc0dc6c, 0xf2f8c8], 7),
  tin: rampFrom([0x1a2036, 0x4a5a74, 0x8498ac, 0xbcccd6, 0xf6fbff], 8), gold: rampFrom([0x40200e, 0x985414, 0xe89c20, 0xffcc38, 0xfff4b0], 7), straw: rampFrom([0x3a2016, 0x8a6030, 0xd0a04c, 0xf0d080], 6),
  mold: rampFrom([0x10242c, 0x1f4a4a, 0x3f7d66, 0x7ab894, 0xd0f0c8], 8), ice: rampFrom([0x1c3060, 0x3c70a8, 0x84c0e4, 0xc8ecfa, 0xffffff], 8), film: rampFrom([0x343a5c, 0x7484a4, 0xb4c4d8, 0xe6f0f8, 0xffffff], 8),
  stone: rampFrom([0x20182a, 0x4c4450, 0x857a74, 0xb8ac98, 0xeee2c4], 8), moss: rampFrom([0x1a2e24, 0x3e6434, 0x6e9a54, 0xb0cc74], 6), bug: rampFrom([0x20102c, 0x50346a, 0x8a60a0, 0xd0a8d8], 6), pink: rampFrom([0x4a1238, 0xa83870, 0xe86a9a, 0xffc0cc], 6),
  skin: rampFrom([0x5a2c30, 0xb87058, 0xf2b888, 0xffe0b8], 6), violet: rampFrom([0x241438, 0x5a3878, 0x9464b4, 0xd4a8e0], 7), hair: rampFrom([0x140c18, 0x3a2628, 0x6a4a3c], 5), gray: rampFrom([0x3a3448, 0x8c8490, 0xd0c8c8, 0xf6f0ea], 6), navy: rampFrom([0x101428, 0x2c3a54, 0x546c88], 5), iron: rampFrom([0x10141e, 0x2e3a44, 0x56686e, 0x94a8a8], 6),
  mouth: [0x5c0c1c, 0x9c1a20, 0xe04a2c, 0xff9a5c, 0xffe08a],
};
export const mat = (ramp, body = 4, o = {}) => ({ ramp, body, occ: 0, light: { ramp: true, contrast: 1.5, ...o } });
export const flat = (pb, ramp, z) => pb.brush({ z, occ: 0, emis: 0, nx: 0, ny: 0, mat: { ramp, contrast: 1.2 } });
/** 빛을 받지 않는 그대로의 색 */
export const plain = (pb, z) => pb.brush({ z, occ: 0, emis: 0, nx: 0, ny: 0, mat: { unlit: true } });
export const ball = (x, y, rx, ry = rx, o = {}) => formRound({ of: 'sphere', box: [x - rx, y - ry, rx * 2, ry * 2], light: [-0.7, -1], tilt: [0.8, -0.7], ...o });
export const orb = (pb, x, y, rx, ry, ramp, body, z, o) => paintSurface(pb, shapeEllipse(x, y, rx, ry), ball(x, y, rx, ry, o), mat(ramp, body), { z });
function ring(pb, z, color, max = 1e9) {
  const on = []; for (let y = 0; y < pb.h; y++) for (let x = 0; x < pb.w; x++) if (!pb.has(x, y) && (pb.has(x - 1, y) || pb.has(x + 1, y) || pb.has(x, y - 1) || pb.has(x, y + 1))) on.push([x, y]);
  plain(pb, z); for (const [x, y] of on) if (y < max) pb.put(x, y, color);
}
/** 먹선 한 줄. 우리 편에는 그 바깥에 종이를 오린 듯한 밝은 테를 한 줄 더 두른다 */
export const outline = (pb, z) => ring(pb, z, INK);
export const halo = (pb, z, max) => ring(pb, z, PAPER, max);
/** 화난 눈 한 쌍. r: 눈 반지름, gap: 가운데에서 눈까지 */
export function glare(pb, x, y, r, gap, z, shut) {
  plain(pb, z); const n = Math.round(r * 0.75);
  for (const s of [-1, 1]) { const ex = Math.round(x + s * gap);
    if (shut) { for (let i = -n; i <= n; i++) { const w = 2; pb.rect(ex + i, y + i, w, 1, INK); pb.rect(ex + i, y - i, w, 1, INK); } continue; }
    if (r > 4) { pb.disc(ex, y, r, INK); pb.disc(ex, y, r - 1.4, WHITE); pb.disc(ex - 2, y + 1, r * 0.37, INK); pb.rect(ex - 4, y - 1, 2, 2, WHITE); for (let i = 0; i < r * 1.85; i++) pb.rect(Math.round(ex + s * (i - r * 0.7)), Math.round(y - r * 0.7 - i * 0.5), 1, 4, INK); }
    else { pb.disc(ex, y, r, WHITE); pb.rect(ex - 1, y, 2, 2, INK); pb.line(ex - 3, y - r - 1 + (s < 0 ? 0 : 2), ex + 3, y - r - 1 + (s < 0 ? 2 : 0), INK, 2); } }
}
/** 입꼬리가 내려간 입 */
export const frown = (pb, x, y, w, z, open) => { plain(pb, z); if (open) return pb.disc(x, y + 2, w * 0.45, INK); for (let i = -w; i <= w; i++) pb.rect(x + i, y + Math.round((i / w) ** 2 * w * 0.45), 1, w > 6 ? 3 : 1, INK); };
