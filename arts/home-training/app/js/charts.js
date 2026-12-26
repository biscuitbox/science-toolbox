// 추이 그래프(선)와 주별 막대. 한 그래프에 한 가지 값만 그린다.
import { esc, fmt, dateText } from './ui.js';

function ticks(lo, hi, n = 4) {
  const span = hi - lo || 1, raw = span / n, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map(k => k * p).find(s => s >= raw);
  const out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6)); return out;
}
const time = d => { const [y, m, dd] = d.split('-').map(Number); return +new Date(y, m - 1, dd); };

function redrawOnResize(box, draw) {
  let w = 0;
  new ResizeObserver(() => { const n = Math.round(box.clientWidth); if (n && n !== w) { w = n; draw(n); } }).observe(box);
}

/** points: [{date, value}], band: {lo, hi, label} */
export function lineChart(box, { points, unit, label, band }) {
  box.classList.add('chart');
  redrawOnResize(box, W => {
    const H = 240, L = 44, R = 58, T = 16, B = 30;
    let lo = Math.min(...points.map(p => p.value)), hi = Math.max(...points.map(p => p.value));
    const pad = Math.max((hi - lo) * 0.25, 1); lo -= pad; hi += pad;
    const t0 = time(points[0].date), t1 = time(points.at(-1).date);
    const X = d => (t1 === t0 ? (L + W - R) / 2 : L + ((time(d) - t0) / (t1 - t0)) * (W - L - R)), Y = v => T + ((hi - v) / (hi - lo)) * (H - T - B);
    const xy = points.map(p => [X(p.date), Y(p.value)]), last = xy.at(-1);
    let b = '';
    if (band && band.hi > lo && band.lo < hi) {
      const y1 = Y(Math.min(hi, band.hi)), y2 = Y(Math.max(lo, band.lo));
      b = `<rect class="band" x="${L}" y="${y1}" width="${W - L - R}" height="${y2 - y1}"/><text class="bandtext" x="${L + 6}" y="${Math.min(y2 - 6, y1 + 16)}">${esc(band.label)}</text>`;
    }
    const marks = points.length > 1 ? [points[0], points.at(-1)] : [points[0]];
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(`${label}: ${dateText(points[0].date)} ${fmt(points[0].value)}${unit}, 최근 ${dateText(points.at(-1).date)} ${fmt(points.at(-1).value)}${unit}`)}">
      ${b}${ticks(lo, hi).map(v => `<line class="grid" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text class="axis" x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${fmt(v)}</text>`).join('')}
      ${marks.map((p, i) => `<text class="axis" x="${X(p.date)}" y="${H - 8}" text-anchor="${marks.length < 2 ? 'middle' : i ? 'end' : 'start'}">${dateText(p.date)}</text>`).join('')}
      <polyline class="line" points="${xy.map(p => p.join()).join(' ')}"/>
      ${(points.length <= 40 ? xy : [last]).map(p => `<circle class="dot" cx="${p[0]}" cy="${p[1]}" r="4"/>`).join('')}
      <text class="now" x="${last[0] + 10}" y="${last[1] + 5}">${fmt(points.at(-1).value)}</text>
      <line class="cross" y1="${T}" y2="${H - B}" hidden/><circle class="pick" r="6" hidden/>
    </svg><div class="tip" hidden></div>`;
    const svg = box.firstChild, tip = box.querySelector('.tip'), cross = box.querySelector('.cross'), pick = box.querySelector('.pick');
    const show = e => {
      const x = e.clientX - svg.getBoundingClientRect().left; let i = 0;
      xy.forEach((p, k) => { if (Math.abs(p[0] - x) < Math.abs(xy[i][0] - x)) i = k; });
      const [px, py] = xy[i]; cross.removeAttribute('hidden'); pick.removeAttribute('hidden');
      cross.setAttribute('x1', px); cross.setAttribute('x2', px); pick.setAttribute('cx', px); pick.setAttribute('cy', py);
      tip.hidden = false; tip.textContent = `${dateText(points[i].date)} · ${fmt(points[i].value)}${unit}`;
      tip.style.left = `${Math.max(60, Math.min(W - 60, px))}px`; tip.style.top = `${Math.max(0, py - 40)}px`;
    };
    svg.onpointermove = show; svg.onpointerdown = show;
    svg.onpointerleave = () => { tip.hidden = true; cross.setAttribute('hidden', ''); pick.setAttribute('hidden', ''); };
  });
}

/** weeks: store.weekly() 결과 */
export function weekBars(box, weeks, goal) {
  box.classList.add('chart');
  redrawOnResize(box, W => {
    const H = 220, L = 40, R = 12, T = 18, B = 30, hi = Math.max(goal * 1.15, ...weeks.map(w => w.minutes)) || 1;
    const Y = v => T + ((hi - v) / hi) * (H - T - B), slot = (W - L - R) / weeks.length, bw = Math.min(34, slot * 0.6);
    const bar = (x, y, h) => { const r = Math.min(4, h); return `M${x},${y + h}v${-(h - r)}q0,${-r} ${r},${-r}h${bw - 2 * r}q${r},0 ${r},${r}v${h - r}z`; };
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="주별 운동 시간">
      ${ticks(0, hi, 3).map(v => `<line class="grid" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text class="axis" x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
      ${weeks.map((w, i) => { const x = L + i * slot + (slot - bw) / 2, y = Y(w.minutes), name = i === weeks.length - 1 ? '이번 주' : `${w.from.getMonth() + 1}/${w.from.getDate()}`; return `<g class="week" data-i="${i}"><rect x="${L + i * slot}" y="${T}" width="${slot}" height="${H - T - B}" fill="transparent"/>${w.minutes ? `<path class="bar" d="${bar(x, y, H - B - y)}"/>` : ''}${i === weeks.length - 1 && w.minutes ? `<text class="now" x="${x + bw / 2}" y="${y - 6}" text-anchor="middle">${w.minutes}</text>` : ''}${slot > 38 || i % 2 === (weeks.length - 1) % 2 ? `<text class="axis" x="${x + bw / 2}" y="${H - 8}" text-anchor="middle">${name}</text>` : ''}</g>`; }).join('')}
      <line class="goal" x1="${L}" x2="${W - R}" y1="${Y(goal)}" y2="${Y(goal)}"/><text class="axis" x="${L + 4}" y="${Y(goal) - 5}">목표 ${goal}분</text>
    </svg><div class="tip" hidden></div>`;
    const tip = box.querySelector('.tip');
    box.querySelectorAll('.week').forEach(g => {
      const w = weeks[g.dataset.i];
      g.onpointerenter = g.onpointerdown = () => { tip.hidden = false; tip.textContent = `${w.from.getMonth() + 1}월 ${w.from.getDate()}일 주 · ${w.minutes}분, ${w.times}번`; tip.style.left = `${Math.max(80, Math.min(W - 80, L + (+g.dataset.i + 0.5) * slot))}px`; tip.style.top = `${Math.max(0, Y(w.minutes) - 40)}px`; };
      g.onpointerleave = () => { tip.hidden = true; };
    });
  });
}
