// 몸동작 그림(SVG). 한 칸이 1인 네모로만 그린다. 북의 모양과 색 위에 사람이 그 동작을 하고 있다.
import { DRUMS } from './beat.js';
/** 북 모양: [너비, 높이, 줄마다 반 너비(0~1), 사람이 서는 줄] */
const SHAPE = {
  circle: [17, 17, t => Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)), 4], square: [15, 15, t => (t < 0.06 || t > 0.94 ? 0.88 : 1), 3],
  triangle: [21, 18, t => 0.08 + t * 0.94, 7], drop: [19, 19, t => (t < 0.5 ? Math.sin(t / 0.5 * Math.PI / 2) ** 1.4 * 0.94 : Math.sqrt(Math.max(0, 1 - ((t - 0.5) / 0.52) ** 2)) * 0.94), 6],
};
const span = (x, y, w, h = 1) => `M${x} ${y}h${w}v${h}h${-w}z`;
const body = ([W, H, half]) => Array.from({ length: H }, (_, y) => { const w = Math.max(0, Math.round(half((y + 0.5) / H) * W / 2 - 0.5)); return span((W - 1) / 2 - w, y, w * 2 + 1); }).join('');
/** 사람 9×10. o는 손 */
const MAN = {
  kung: '...###...|...###...|..#####..|.#.###.#.|#..###..#|#..###..#|.oo###oo.|..##.##..|..##.##..|.###.###.', ttak: '...###...|...###...|.........|.###o###.|##.ooo.##|.##.o.##.|...###...|..##.##..|..##.##..|.###.###.',
  chaeng: 'oo.....oo|#..###..#|#..###..#|##.###.##|.#######.|..#####..|...###...|...###...|..##.##..|.###.###.', ppi: '...###...|...###...|.........|oo#####oo|oo#####oo|...###...|...###...|..##.##..|..##.##..|.###.###.',
};
const dots = (id, ch, x0, y0) => MAN[id].split('|').map((r, y) => [...r].map((q, x) => (q === ch ? span(x0 + x, y0 + y, 1) : '')).join('')).join('');
export function move(id, cls = '') {
  const d = DRUMS[id], s = SHAPE[d.shape], x = (s[0] - 9) / 2, hand = id === 'ppi' ? '#e0372b' : '#fffaea';
  return `<svg class="${cls}" viewBox="0 0 ${s[0]} ${s[1]}" shape-rendering="crispEdges" role="img" aria-label="${d.name} (${d.move})"><path fill="${d.color}" d="${body(s)}"/><path fill="#24101c" d="${dots(id, '#', x, s[3])}"/><path fill="${hand}" d="${dots(id, 'o', x, s[3])}"/></svg>`;
}
/** 화면 북: 모양과 이름 */
export function pad(id) { const d = DRUMS[id], s = d.shape === 'triangle' ? [21, 18, t => 0.26 + t * 0.74] : SHAPE[d.shape]; return `<svg viewBox="0 0 ${s[0]} ${s[1] + 2}" shape-rendering="crispEdges" aria-hidden="true"><path fill="#6a2434" transform="translate(0 2)" d="${body(s)}"/><path fill="${d.color}" d="${body(s)}"/></svg><b>${d.name}</b>`; }
const LID = '...###...|...###...|..#####..|.#######.|#########|#########';
export const lids = (n, big = '') => `<span class="lids ${big}" role="img" aria-label="뚜껑 훈장 ${n}개">${[0, 1, 2].map(i => `<svg viewBox="-1 -1 11 8" shape-rendering="crispEdges" class="${i < n ? 'on' : ''}"><path class="e" d="${LID.split('|').map((r, y) => span(r.indexOf('#') - 1, y - 1, 9 - r.indexOf('#') * 2 + 2, 3)).join('')}"/><path d="${LID.split('|').map((r, y) => span(r.indexOf('#'), y, 9 - r.indexOf('#') * 2)).join('')}"/></svg>`).join('')}</span>`;
