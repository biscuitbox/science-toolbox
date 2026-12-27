// 픽셀코어의 preview.mjs가 여는 화면. ?sheet=이름 하나를 한 장에 늘어놓는다. 빈 곳은 KEY색이고 bake.py가 투명하게 바꾼다.
import { createApp, setFrame, setStyle, bakeScene, layerStack, mergeEnv, keyLight, buildPalette, registerPalette, hexToLinear, Z } from './engine/pixelcore.js';
import { R, INK, PAPER, WHITE, KEY } from './kit.mjs';
import * as J from './jars.mjs'; import * as F from './foes.mjs'; import * as P from './folk.mjs'; import { ZONE } from './places.mjs';
const name = new URLSearchParams(globalThis.location?.search ?? '').get('sheet') ?? 'jars', H = { shut: true }, Q = { sq: 2 };
const SHEET = {
  jars: () => J.jars(), elder: () => [J.elder()], foes: () => [[F.fly(1), F.fly(0)], [{}, Q, H, { big: 1 }].map(F.mold), [{}, Q, H, { weak: 1, shut: 1 }].map(F.ice), [{}, Q, H, { flap: 3 }].map(F.wrap), [{}, Q, H].map(o => F.can(false, o, 64, 56, 32, 52))],
  bigcan: () => [[{}, Q, H].map(F.bigcan)], stone: () => [[{}, { sq: 4 }, H].map(F.stone), [{}, { sq: 4 }, H].map(o => F.stone({ ...o, cracked: 1 }))], queen: () => [[{}, { sq: 3 }, H, { big: 1 }].map(F.queen)], king: () => [[{}, Q, H].map(F.king), [{ open: 1 }, { open: 1, shut: 1 }, { open: 1, empty: 1 }].map(F.king)],
  folk: () => { const [a, b] = P.folk(); return [a, b, [P.pot(0), P.pot(3)]]; }, bundle: () => [[P.bundle(R.leaf, 3), P.bundle(R.red), P.bundle(R.tin), P.bundle(R.gold), P.bundle(R.cream, 5)]], goal: () => [[P.goal(R.red), P.goal(R.ice)]],
};
const place = ZONE[name]?.(), rows = place ? null : SHEET[name](), cw = rows?.[0][0].w, ch = rows?.[0][0].h, W = place ? place.w : cw * Math.max(...rows.map(r => r.length)), T = place ? place.h : ch * rows.length;
setFrame(W, T); setStyle({ seed: 5 });
registerPalette('p', buildPalette({ ramps: place ? place.ramps : Object.values(R), colors: [INK, PAPER, WHITE, KEY, 0x101c3c, 0x10141e, ...(place?.colors ?? [])] }));
const stack = layerStack({ planes: 1, sky: true }), ENV = stack.apply(mergeEnv({ palette: 'p', ambient: { near: [0.4, 0.36, 0.46], far: [0.6, 0.5, 0.62] }, sun: { color: hexToLinear(0xffe0b8), intensity: 0.42 }, gi: { sky: [0.05, 0.04, 0.07], emissiveGain: 0 }, bloom: { enabled: false }, lights: { dither: 0 } }, keyLight({ azimuth: 140, elevation: 42 })));
const scene = app => ({ camera: { x: 0, y: 0 }, enter() {
  const baked = bakeScene({ layers: stack.layers, view: [W, T], size: [W, T], seed: 5, stages: [{ name: 'all', paint({ layers }) {
    layers.sky.brush({ mat: { unlit: true } }); layers.sky.rect(0, 0, layers.sky.w, layers.sky.h, KEY);
    if (place) place.paint(layers.surface); else rows.forEach((r, j) => r.forEach((s, i) => layers.surface.blit(s, i * cw, j * ch)));
  } }] }); app.renderer.setEnvironment(ENV); app.renderer.preloadPalette('p'); app.setLayers(baked); }, update() {}, render() {} });
const app = await createApp({ canvas: document.getElementById('view'), width: W, height: T, seed: 5, rendererOptions: { depth: stack.depth }, scenes: { main: scene }, initial: 'main' }); app.start();
