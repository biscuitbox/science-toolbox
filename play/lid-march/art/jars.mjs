// 장독 부대와 씨간장. 한 칸 68×92, 발바닥 가운데가 (34, 88)
import { R, INK, WHITE, mat, flat, plain, outline, halo, orb, createSprite, shapeProfile, shapeEllipse, shapeRect, formRound, formFlat, formBevel, paintSurface } from './kit.mjs';
export const CELL = [68, 92, 34, 88];
const KIND = { tong: { w: 42, h: 38, ramp: R.tong, belly: 0.4, foot: 0.6, cap: R.tong, capH: 11 }, gil: { w: 28, h: 50, ramp: R.gil, belly: 0.34, foot: 0.62, cap: R.gil, capH: 10 }, kko: { w: 27, h: 24, ramp: R.chili, belly: 0.42, foot: 0.62, cap: R.cream, capH: 9 } };
const smooth = k => k * k * (3 - 2 * k);
/** 뚜껑을 (hx, hy) 축으로 an만큼 돌려 찍는다. lw: 반지름 */
function lidOn(kind, hx, hy, an, lw, z) {
  const K = KIND[kind], pb = createSprite(68, 92, { z }), ca = Math.cos(an), sa = Math.sin(an), knobRamp = kind === 'kko' ? R.chili : K.cap, capH = K.capH;
  for (let y = 0; y < 92; y++) for (let x = 0; x < 68; x++) { const dx = x - hx, dy = hy - 0.5 - y, u = dx * ca + dy * sa - (lw - 1), v = -dx * sa + dy * ca; if (v < -0.4) continue;
    const knob = u * u + (v - capH - 1.2) ** 2 <= 12, dome = v <= 1.6 ? Math.abs(u) <= lw : (u / lw) ** 2 + ((v - 1) / capH) ** 2 <= 1; if (!knob && !dome) continue;
    const rim = dome && v < 1.2, lit = !dome ? -u / 7 + (v - capH - 1) / 6 : -u / lw * 0.55 + (v / capH - 0.45) * 0.9, ramp = !dome ? knobRamp : rim && kind === 'kko' ? R.red : K.cap;
    flat(pb, ramp, z); pb.put(x, y, ramp[rim ? (kind === 'kko' ? 4 : 3) : lit > 0.5 ? 6 : lit > -0.12 ? 5 : lit > -0.45 ? 4 : 3]); }
  outline(pb, z); return pb;
}
/** lid: 오른쪽이 들린 높이, face: calm sing blink flat, arm: 0~1, step: -1 0 1, guard: 뚜껑을 방패로, bare: 뚜껑 없이, elder: 씨간장 */
export function jar(kind, { lid = 0, face = 'calm', sq = 0, arm = 0, step = 0, guard = false, bare = false, elder = false } = {}) {
  const K = KIND[kind], pb = createSprite(68, 92, { z: 0.38 }), cx = 34, base = 88, w = K.w + sq, h = K.h - sq, top = base - 3 - h, z = 0.38, m = w * 0.36, r = w / 2, b = r * K.foot, lw = Math.round(m) + 3;
  for (const s of [-1, 1]) { const up = step === s ? 3 : 0; paintSurface(pb, shapeEllipse(cx + s * Math.round(w * 0.15) + step * s * 2, base - 1.5 - up, 4.4, 2.2), formFlat(), mat(R.straw), { z: z + 0.012 }); }
  const prof = shapeProfile(cx, top, h, t => (t < K.belly ? m + (r - m) * Math.sin(t / K.belly * Math.PI / 2) : r + (b - r) * smooth((t - K.belly) / (1 - K.belly))));
  paintSurface(pb, prof, formRound({ of: 'sphere', box: [cx - r * 1.05, top - h * 0.12, w * 1.05, h * 1.28], bands: 5, light: [-0.7, -1], tilt: [0.8, -0.7] }), mat(K.ramp, 4, { gloss: 0.2 }), { z });
  const inside = (x, y) => pb.zAt(x, y) > 0 && x > prof.x && x < prof.x + prof.w - 1, row = (y, dy, ramp, k) => { flat(pb, ramp, z - 0.004); for (let x = cx - (w >> 1); x <= cx + (w >> 1); x++) if (inside(x, y + dy(x))) pb.put(x, y + dy(x), ramp[k]); };
  row(Math.round(top + h * 0.2), x => ((x >> 1) % 3 === 0 ? 1 : 0), K.ramp, 6);
  if (kind === 'tong') { const y = Math.round(base - 3 - h * 0.34); for (let k = 0; k < 6; k++) row(y + k, () => 0, R.leaf, k === 0 ? 5 : 3); row(y + 6, x => (((x + 40) % 6) < 4 ? 0 : -1), R.leaf, 2); row(y + 2, x => (x % 7 === 3 ? 1 : 0), R.leaf, 4); }
  if (kind === 'gil') { const y = top + 4; for (const k of [0, 1]) row(y + k, x => Math.round(2.4 * (1 - ((x - cx) / m) ** 2)), R.straw, 4 - k); if (!elder) for (const s of [-4, 3]) { flat(pb, R.red, z - 0.008); pb.rect(cx + s, y + 5, 3, 5, R.red[4]); pb.rect(cx + s + 1, y + 10, 1, 2, R.red[3]); flat(pb, R.leaf, z - 0.008); pb.rect(cx + s, y + 4, 3, 1, R.leaf[3]); } }
  // 씨간장: 금빛 종이와 100
  if (elder) { flat(pb, R.gold, z - 0.008); const y = top + 29; for (let k = 0; k < 13; k++) for (let x = cx - 14; x <= cx + 14; x++) if (inside(x, y + k)) pb.put(x, y + k, R.gold[k === 0 || k === 12 ? 2 : x < cx - 7 ? 5 : 4]); plain(pb, z - 0.01); ['.#..###.###', '##..#.#.#.#', '.#..#.#.#.#', '.#..#.#.#.#', '.#..#.#.#.#', '.#..#.#.#.#', '###.###.###'].forEach((s, j) => [...s].forEach((q, i) => q === '#' && pb.put(cx - 5 + i, y + 3 + j, INK))); }
  flat(pb, K.ramp, z - 0.004); const gx = Math.round(cx - r * 0.74), gy = Math.round(top + h * 0.26); pb.rect(gx, gy, 2, Math.round(h * 0.2), K.ramp[7]); pb.rect(gx, gy + Math.round(h * 0.26), 2, 2, K.ramp[7]);
  // 뚜껑은 왼쪽 끝이 붙은 채 오른쪽만 들린다: 적을 향해 벌린 입
  const hx = cx - lw + 1, gap = x => Math.max(0, Math.round((x - hx - 1) / (lw * 2 - 2) * lid)), rx = Math.round(m);
  if (lid > 2) { plain(pb, z - 0.002); for (let x = cx - rx + 1; x <= cx + rx; x++) for (let y = 0; y <= gap(x); y++) pb.put(x, top - y, R.mouth[0]);
    const tw = rx - 2, th = Math.max(3, Math.round(lid * 0.42)); for (let y = 0; y < th; y++) { const k = Math.round(tw * Math.sqrt(1 - (y / th) ** 2)); for (let x = cx - k + 3; x < cx + k + 1; x++) if (y < gap(x)) pb.put(x, top - y, R.mouth[y >= th - 1 ? 3 : 2]); } }
  if (bare || guard) { plain(pb, z - 0.002); pb.ellipse(cx, top, rx, 2.6, INK); pb.ellipse(cx, top, rx - 1.5, 1.8, R.mouth[bare ? 2 : 1]); if (bare) pb.ellipse(cx, top, rx - 4, 1, R.mouth[4]); }
  else { flat(pb, K.ramp, z - 0.004); pb.rect(cx - rx + 1, top + 1, rx * 2, 1, K.ramp[6]); }
  const ay = Math.round(top + h * 0.48);
  for (const s of [-1, 1]) { const x0 = cx + s * Math.round(r - 1), x1 = x0 + s * 5, y1 = guard && s > 0 ? ay - 1 : ay + Math.round(7 - 17 * arm); plain(pb, z - 0.014); pb.line(x0, ay, x1, y1, INK, 4); pb.disc(x1, y1, 3, INK); flat(pb, R.straw, z - 0.016); pb.line(x0, ay, x1, y1, R.straw[4], 2); pb.disc(x1, y1, 2, R.straw[4]); }
  outline(pb, z + 0.004);
  if (guard) pb.blit(lidOn(kind, cx + Math.round(r) + 1, ay + lw, -Math.PI / 2 + Math.PI, lw, z - 0.02), 0, 0); else if (!bare) pb.blit(lidOn(kind, hx, top, lid ? Math.atan2(lid, lw * 2 - 2) : 0, lw, z - 0.01), 0, 0);
  const ey = Math.round(top + h * (kind === 'gil' ? (elder ? 0.36 : 0.46) : 0.42)), ex = Math.max(4, Math.round(w * 0.16)), big = kind !== 'kko'; plain(pb, z - 0.012);
  for (const s of [-1, 1]) { const x = cx + 2 + s * ex;
    if (face === 'sing') { const n = big ? 3 : 2; pb.rect(x - n + 1, ey - 2, n * 2 - 1, 2, INK); pb.rect(x - n, ey - 1, 2, 3, INK); pb.rect(x + n - 1, ey - 1, 2, 3, INK); }
    else if (face === 'blink' || face === 'flat') { pb.rect(x - 2, ey + 1, big ? 5 : 4, 2, INK); if (face === 'flat') pb.rect(x + (s < 0 ? 1 : -2), ey, 2, 1, INK); }
    else { const ww = big ? 4 : 3, hh = big ? 7 : 5, y = ey - 3; pb.rect(x - 1, y + 1, ww, hh, INK); pb.rect(x - 2, y, ww, hh, WHITE); pb.rect(x, y + 2, big ? 2 : 1, hh - 3, INK); } }
  if (kind === 'kko' || face === 'sing') { flat(pb, R.red, z - 0.012); for (const s of [-1, 1]) pb.rect(cx + 1 + s * (ex + 3), ey + 4, 3, 1, R.red[5]); }
  halo(pb, z + 0.008, base + 1); return pb;
}
const lone = kind => { const lw = Math.round(KIND[kind].w * 0.36) + 3, pb = lidOn(kind, 34 - lw + 1, 80, 0, lw, 0.37); halo(pb, 0.39); return pb; };
export const FRAMES = [{}, { sq: 3 }, { lid: 8, face: 'sing', arm: 0.4 }, { lid: 13, face: 'sing', arm: 1 }, { lid: 17, face: 'sing', arm: 1 }, { face: 'blink' }, { face: 'flat' }, { guard: true }, { guard: true, sq: 3 }, { lid: 8, face: 'sing', arm: 0.6, step: -1 }, { lid: 11, face: 'sing', arm: 0.3, step: 1 }, { lid: 12, face: 'flat', arm: 0.7 }, { bare: true, face: 'sing', arm: 1 }, null, { lid: 6, arm: 0.3 }];
export const jars = () => ['tong', 'gil', 'kko'].map(k => FRAMES.map(p => (p ? jar(k, k === 'kko' && p.lid ? { ...p, lid: Math.round(p.lid * 0.7) } : p) : lone(k))));
/** 씨간장: 보통, 눌림, 노래, 납작, 얼음 */
export function elder() {
  const list = [{}, { sq: 3 }, { lid: 9, face: 'sing' }, { face: 'flat' }, { face: 'flat' }].map(p => jar('gil', { ...p, elder: true })), pb = list[4], z = 0.3; const s = shapeRect(8, 14, 52, 76);
  const ice = createSprite(68, 92, { z }); paintSurface(ice, s, formBevel(s, { width: 4, profile: 'bevel' }), mat(R.ice, 5), { z }); outline(ice, z);
  // 얼음 속이 비쳐 보이게 한 칸씩 걸러 겹친다
  for (let y = 18; y < 86; y++) for (let x = 12; x < 56; x++) if (pb.has(x, y) && pb.colorAt(x, y) !== 0xffe2a4) { ice.erase(x, y); }
  ice.blit(pb, 0, 0, {}); flat(ice, R.ice, z - 0.01); for (const [x, y, n] of [[14, 22, 14], [14, 40, 4], [50, 66, 10]]) ice.rect(x, y, 3, n, R.ice[7]); for (const [x, y] of [[8, 14], [20, 14], [46, 14], [57, 14]]) ice.rect(x, y - 3, 4, 4, R.ice[6]); list[4] = ice; return list;
}
