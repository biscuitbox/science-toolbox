// 몸동작 그림(SVG). 북의 모양과 색 위에 사람이 그 동작을 하고 있다.
import { DRUMS } from './beat.js';
const SHAPE = {
  circle: '<circle cx="50" cy="50" r="46"/>', square: '<rect x="5" y="5" width="90" height="90" rx="15"/>',
  triangle: '<path d="M50 3Q55 3 58 9L97 86Q100 96 89 97H11Q0 96 3 86L42 9Q45 3 50 3Z"/>', drop: '<path d="M50 2C64 21 93 38 93 61C93 84 73 98 50 98S7 84 7 61C7 38 36 21 50 2Z"/>',
};
// 팔 자세: [어깨 → 팔꿈치 → 손] 왼쪽만 적고 오른쪽은 뒤집는다
const ARM = { kung: 'M43 48L30 58L41 70', ttak: 'M43 48L32 61L48 57', chaeng: 'M43 48L33 36L37 17', ppi: 'M43 48L30 49L15 47' };
const MARK = { kung: 'M31 78l-7 5M69 78l7 5', ttak: 'M50 48v-1M42 44l-3-3M58 44l3-3', chaeng: '', ppi: '' };
export function move(id, cls = '') {
  const d = DRUMS[id], low = id === 'chaeng' ? 9 : id === 'ppi' ? 4 : 0;
  return `<svg class="${cls}" viewBox="0 0 100 100" role="img" aria-label="${d.name} (${d.move})"><g fill="${d.color}" stroke="#2B1712" stroke-width="3">${SHAPE[d.shape]}</g><g transform="translate(0 ${low})" fill="none" stroke="#2B1712" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"><circle cx="50" cy="31" r="8" fill="#2B1712" stroke="none"/><path d="M50 46V65M50 65L42 84M50 65L58 84"/><path d="${ARM[id]}" stroke-width="7"/><path d="${ARM[id]}" stroke-width="7" transform="matrix(-1 0 0 1 100 0)"/>${MARK[id] ? `<path d="${MARK[id]}" stroke-width="4"/>` : ''}</g></svg>`;
}
/** 화면 북: 모양과 이름 */
export function pad(id) {
  const d = DRUMS[id], y = d.shape === 'triangle' ? 70 : d.shape === 'drop' ? 64 : 53;
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><g fill="${d.color}" stroke="#FFF6E0" stroke-width="4">${SHAPE[d.shape]}</g><text x="50" y="${y}" text-anchor="middle" dominant-baseline="middle" font-size="34" font-family="'Bagel Fat One','Black Han Sans',sans-serif" fill="#2B1712">${d.name}</text></svg>`;
}
export const lids = (n, big = '') => `<span class="lids ${big}" role="img" aria-label="뚜껑 훈장 ${n}개">${[0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
