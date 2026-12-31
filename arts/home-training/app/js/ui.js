// 화면에서 함께 쓰는 작은 도구
/** 받침에 맞는 조사: josa('고래', '이', '가') → '고래가' */
export const josa = (word, a, b) => word + ((word.charCodeAt(word.length - 1) - 0xac00) % 28 ? a : b);
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const PATHS = {
  play: '<path d="M8 5.5v13l10-6.5z"/>', pause: '<path d="M9 5.5v13M15 5.5v13"/>', next: '<path d="M6 5.5v13l8-6.5zM18 5.5v13"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="M4.5 12.5 10 18 19.5 7"/>', arrow: '<path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/>', person: '<circle cx="12" cy="6" r="2.6"/><path d="M12 9v6M7 11h10M12 15l-3.5 5M12 15l3.5 5"/>',
  lower: '<path d="M12 5v14M5.5 12.5 12 19l6.5-6.5"/>', minus: '<path d="M5 12h14"/>', wide: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', turn: '<rect x="8" y="8" width="8" height="13" rx="1.5"/><path d="M4 11a8 8 0 0 1 12-7M16 1v3.5h-3.5"/>',
  camera: '<rect x="3" y="7" width="13" height="10" rx="1.5"/><path d="m16 11 5-3v8l-5-3z"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', trash: '<path d="M5 7h14M9 7V4.5h6V7M7 7l1 13h8l1-13"/>', up: '<path d="M6 15l6-6 6 6"/>', down: '<path d="M6 9l6 6 6-6"/>',
  sound: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>', mute: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15 9.5l5.5 5.5M20.5 9.5 15 15"/>',
  game: '<path d="M4 20V9l3 2V8l3 2V7h4v3l3-2v3l3-2v11zM10 20v-4a2 2 0 0 1 4 0v4M12 7V3l4 1.5L12 6"/>',
  today: '<path d="M4 11 12 4l8 7v9H4z"/>', workout: '<path d="M3 9v6M6 7v10M18 7v10M21 9v6M6 12h12"/>', body: '<path d="M4 18l5-6 4 3 7-9"/>', test: '<path d="M4 17a8 8 0 0 1 16 0M12 17l4-5"/>',
};
export const icon = name => `<svg class="i" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name] ?? ''}</svg>`;

/** 모든 소리를 끄고 켜는 단추. 누르는 일은 app.js와 각 화면이 맡는다 */
export const soundButton = (muted, name = 'w-btn') => `<button type="button" class="${name} sound" data-sound ${muted ? 'data-off' : ''} aria-label="${muted ? '소리 꺼짐, 누르면 켜기' : '소리 켜짐, 누르면 끄기'}" title="${muted ? '소리 켜기' : '소리 끄기'} (M)">${icon(muted ? 'mute' : 'sound')}<span>${muted ? '소리 꺼짐' : '소리'}</span></button>`;

export const dateText = d => { const [, m, day] = d.split('-').map(Number); return `${m}월 ${day}일`; };
export const minutesText = s => (s < 60 ? `${s}초` : `${Math.round(s / 60)}분`);
export const fmt = (v, digits = 1) => (Number.isInteger(v) ? String(v) : v.toFixed(digits).replace(/\.0$/, ''));
export const signed = (v, digits = 1) => { const t = fmt(Math.abs(+v.toFixed(digits)), digits); return v > 0.049 ? `+${t}` : v < -0.049 ? `−${t}` : '0'; };
