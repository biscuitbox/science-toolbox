/*
 * 펼친 악보(큰보표) 그리기.
 *  - 곡의 박자 정보(박 ↔ 초, 박자표, 조표)로 마디를 나누고, 음 길이를 16분음표 단위로 맞춰
 *    온·2분·4분·8분·16분음표(점음표 포함)와 쉼표로 그린다.
 *  - 오른손은 높은음자리표, 왼손은 낮은음자리표 줄에 그린다.
 *  - 여러 줄을 한 쪽에 펼쳐 놓고, 지금 치는 곳을 세로선이 지나간다. 쪽이 끝나면 다음 쪽으로 넘긴다.
 *  - 간단한 악보라서 붙임줄(마디를 넘는 음), 셋잇단음표, 빔(꼬리 묶기)은 그리지 않는다.
 */
(function (global) {
  'use strict';

  const SYM_FONT = '"Segoe UI Symbol", "Noto Music", "Apple Symbols", "Bravura", serif';
  const VALUES = [4, 3, 2, 1.5, 1, 0.75, 0.5, 0.25]; // 4분음표 = 1
  const SHARP_STEP = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6]; // 검은 건반을 #으로 읽을 때 음이름 자리
  const FLAT_STEP = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6]; // b으로 읽을 때
  const NATURAL_PC = [0, 2, 4, 5, 7, 9, 11];
  const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6]; // 파 도 솔 레 라 미 시
  const FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3]; // 시 미 라 레 솔 도 파
  // 조표를 그릴 자리 (높은음자리표 기준 diatonic 번호, 낮은음자리표는 -14)
  const KEY_SHARP_D = [38, 35, 39, 36, 33, 37, 34];
  const KEY_FLAT_D = [34, 37, 33, 36, 32, 35, 31];
  const TREBLE = { lines: [30, 32, 34, 36, 38], mid: 34 };
  const BASS = { lines: [18, 20, 22, 24, 26], mid: 22 };

  // ---------------------------------------------------------------- 박 ↔ 초
  function makeBeatMap(info) {
    const segs = (info && info.segs && info.segs.length) ? info.segs : [{ beat: 0, sec: 0, spb: 0.5 }];
    return {
      secToBeat(sec) {
        let s = segs[0];
        for (let i = 1; i < segs.length && segs[i].sec <= sec; i++) s = segs[i];
        return s.beat + (sec - s.sec) / s.spb;
      },
      beatToSec(beat) {
        let s = segs[0];
        for (let i = 1; i < segs.length && segs[i].beat <= beat; i++) s = segs[i];
        return s.sec + (beat - s.beat) * s.spb;
      },
    };
  }

  // ---------------------------------------------------------------- 음이름 읽기
  function keyAlters(sf) {
    const a = [0, 0, 0, 0, 0, 0, 0];
    if (sf > 0) SHARP_ORDER.slice(0, sf).forEach((st) => { a[st] = 1; });
    if (sf < 0) FLAT_ORDER.slice(0, -sf).forEach((st) => { a[st] = -1; });
    return a;
  }

  // 음 높이 → { d: 오선 자리(가운데 도 = 28), alter: -1/0/1 }
  function spell(p, sf) {
    const oct = Math.floor(p / 12) - 1;
    const pc = p % 12;
    const ka = keyAlters(sf);
    // 조표에 있는 음이면 조표대로 읽는다 (예: 사장조의 파#)
    for (let st = 0; st < 7; st++) {
      if ((NATURAL_PC[st] + ka[st] + 12) % 12 === pc && ka[st] !== 0) {
        const o = oct + (NATURAL_PC[st] + ka[st] < 0 ? 1 : NATURAL_PC[st] + ka[st] > 11 ? -1 : 0);
        return { d: o * 7 + st, alter: ka[st] };
      }
    }
    const isBlack = [1, 3, 6, 8, 10].includes(pc);
    if (!isBlack) return { d: oct * 7 + SHARP_STEP[pc], alter: 0 };
    if (sf < 0) return { d: oct * 7 + FLAT_STEP[pc], alter: -1 };
    return { d: oct * 7 + SHARP_STEP[pc], alter: 1 };
  }

  function splitValue(len) {
    const out = [];
    let rest = Math.round(len * 4) / 4;
    while (rest > 0.001) {
      const v = VALUES.find((x) => x <= rest + 1e-6) || 0.25;
      out.push(v);
      rest = Math.round((rest - v) * 4) / 4;
    }
    return out;
  }

  // ---------------------------------------------------------------- 악보 만들기
  function build(song) {
    const map = makeBeatMap(song.beats);
    const timeSigs = (song.beats && song.beats.timeSigs && song.beats.timeSigs.length) ? song.beats.timeSigs : [{ beat: 0, num: 4, den: 4 }];
    const keySigs = (song.beats && song.beats.keySigs) || [];
    const q = (x) => Math.round(x * 4) / 4;

    const items = song.notes.map((n) => {
      const b0 = map.secToBeat(n.start);
      const b1 = map.secToBeat(n.end);
      return { n, beat: q(b0), dur: Math.max(0.25, q(b1 - b0)), staff: n.hand === 'L' ? 'L' : 'R' };
    });
    const endBeat = items.reduce((m, x) => Math.max(m, x.beat + x.dur), 0);

    // 마디 나누기
    const measures = [];
    let beat = 0;
    let tsIdx = 0;
    while (beat < endBeat - 1e-6 || measures.length === 0) {
      while (tsIdx + 1 < timeSigs.length && timeSigs[tsIdx + 1].beat <= beat + 1e-6) tsIdx++;
      const ts = timeSigs[tsIdx];
      const len = ts.num * 4 / ts.den;
      let sf = 0;
      keySigs.forEach((k) => { if (k.beat <= beat + 1e-6) sf = k.sf; });
      const prev = measures[measures.length - 1];
      measures.push({
        index: measures.length,
        start: beat,
        len,
        num: ts.num,
        den: ts.den,
        sf,
        showTime: !prev || prev.num !== ts.num || prev.den !== ts.den,
        showKey: !!prev && prev.sf !== sf,
        staves: { R: [], L: [] },
      });
      beat += len;
      if (measures.length > 4000) break;
    }

    // 마디마다 손별로 음표·쉼표 묶음 만들기
    let mi = 0;
    const byMeasure = measures.map(() => ({ R: [], L: [] }));
    items.sort((a, b) => a.beat - b.beat).forEach((it) => {
      while (mi + 1 < measures.length && measures[mi + 1].start <= it.beat + 1e-6) mi++;
      byMeasure[mi][it.staff].push(it);
    });
    // 앞 마디에서 이어지는 음이 있으면 그 동안은 쉼표를 그리지 않는다
    const carry = { R: 0, L: 0 };
    measures.forEach((m, i) => {
      ['R', 'L'].forEach((st) => {
        const list = byMeasure[i][st];
        const evs = [];
        let cursor = Math.max(0, Math.min(m.len, carry[st] - m.start));
        const groups = [];
        list.forEach((it) => {
          const rel = Math.min(m.len - 0.25, Math.max(0, it.beat - m.start));
          const g = groups.length && Math.abs(groups[groups.length - 1].beat - rel) < 1e-6 ? groups[groups.length - 1] : null;
          if (g) g.items.push(it); else groups.push({ beat: rel, items: [it] });
        });
        let carryEnd = carry[st];
        groups.forEach((g, gi) => {
          const next = gi + 1 < groups.length ? groups[gi + 1].beat : m.len;
          if (g.beat > cursor + 1e-6) evs.push({ type: 'rest', beat: cursor, dur: g.beat - cursor });
          let want = Math.max.apply(null, g.items.map((x) => x.dur));
          // 음을 살짝 끊어 친 것(스타카토·숨 쉬기)은 다음 음까지 이어진 박자로 본다
          const gapToNext = next - (g.beat + want);
          if (gapToNext > 0 && gapToNext <= Math.max(0.25, want * 0.3)) want = next - g.beat;
          const dur = Math.max(0.25, Math.min(want, next - g.beat));
          evs.push({ type: 'chord', beat: g.beat, dur, items: g.items });
          g.items.forEach((x) => { carryEnd = Math.max(carryEnd, m.start + g.beat + x.dur); });
          cursor = Math.max(cursor, g.beat + dur);
        });
        if (cursor < m.len - 1e-6) {
          if (!groups.length && cursor <= 1e-6) evs.push({ type: 'rest', beat: 0, dur: m.len, whole: true });
          else evs.push({ type: 'rest', beat: cursor, dur: m.len - cursor });
        }
        carry[st] = carryEnd;

        // 임시표: 마디 안에서 같은 자리의 #/b/제자리표를 기억한다
        const ka = keyAlters(m.sf);
        const state = new Map();
        evs.forEach((ev) => {
          if (ev.type !== 'chord') return;
          ev.heads = ev.items.map((it) => {
            const sp = spell(it.n.pitch, m.sf);
            const cur = state.has(sp.d) ? state.get(sp.d) : ka[((sp.d % 7) + 7) % 7];
            let acc = null;
            if (sp.alter !== cur) {
              acc = sp.alter === 1 ? '♯' : sp.alter === -1 ? '♭' : '♮';
              state.set(sp.d, sp.alter);
            }
            return { it, d: sp.d, acc };
          }).sort((a, b) => a.d - b.d);
        });
        m.staves[st] = evs;
      });
    });

    // 마디마다 필요한 너비(가장 짧은 음 기준)
    measures.forEach((m) => {
      let shortest = m.len;
      let count = 0;
      ['R', 'L'].forEach((st) => m.staves[st].forEach((ev) => {
        splitValue(ev.dur).forEach((v) => { shortest = Math.min(shortest, v); count++; });
      }));
      m.need = Math.max(14, (m.len / Math.max(0.25, shortest)) * 4.2, count * 2.2); // 반 칸(hs) 단위
    });

    return { measures, map, endBeat };
  }

  // ---------------------------------------------------------------- 줄 나누기
  function layout(score, width, hs, sfFirst) {
    const systems = [];
    let cur = null;
    const header = (m) => 9 + Math.abs(m.sf) * 2.2 + (m.showTime && !cur ? 4 : 0);
    score.measures.forEach((m) => {
      const extra = (m.showTime ? 4 : 0) + (m.showKey ? Math.abs(m.sf) * 2.2 + 2 : 0);
      const need = (m.need + extra) * hs;
      // 한 줄에 너무 많은 마디가 몰리지 않게 (초보자가 읽기 쉽게 최대 6마디)
      if (!cur || cur.measures.length >= 6 || (cur.used + need > width - cur.head && cur.measures.length)) {
        const h = (9 + Math.abs(m.sf) * 2.2 + (m.showTime ? 4 : 0)) * hs;
        cur = { measures: [], used: 0, head: h, sf: m.sf, firstTime: m.showTime };
        systems.push(cur);
      }
      cur.measures.push({ m, need, extra: extra * hs });
      cur.used += need;
    });
    // 남는 폭을 마디에 나눠 준다 (마지막 줄은 너무 늘이지 않는다)
    systems.forEach((sys, i) => {
      const free = width - sys.head - sys.used;
      const last = i === systems.length - 1;
      const k = last ? Math.min(1.6, (width - sys.head) / sys.used) : (width - sys.head) / sys.used;
      let x = sys.head;
      sys.measures.forEach((e) => {
        e.x = x;
        e.w = e.need * (free > 0 ? k : 1);
        x += e.w;
      });
      sys.width = x;
      sys.startBeat = sys.measures[0].m.start;
      sys.endBeat = sys.measures[sys.measures.length - 1].m.start + sys.measures[sys.measures.length - 1].m.len;
    });
    return systems;
  }

  // ---------------------------------------------------------------- 그리기 도구
  function glyph(ctx, ch, x, y, size, color) {
    ctx.font = `${Math.round(size)}px ${SYM_FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(ch, x, y);
  }

  function drawFlag(ctx, x, y, dir, hs, count) {
    for (let i = 0; i < count; i++) {
      const yy = y + dir * i * hs * 1.6;
      ctx.beginPath();
      ctx.moveTo(x, yy);
      ctx.bezierCurveTo(x + hs * 0.4, yy + dir * hs * 1.6, x + hs * 2.4, yy + dir * hs * 2.2, x + hs * 1.4, yy + dir * hs * 4.2);
      ctx.bezierCurveTo(x + hs * 1.9, yy + dir * hs * 2.6, x + hs * 0.6, yy + dir * hs * 2.2, x, yy + dir * hs * 1.5);
      ctx.fill();
    }
  }

  function drawRest(ctx, v, x, yOf, staff, hs, ink) {
    const top = yOf(staff.lines[4]);
    const midY = yOf(staff.mid);
    ctx.fillStyle = ink;
    if (v >= 4) { ctx.fillRect(x - hs * 1.2, yOf(staff.lines[3]), hs * 2.4, hs * 1); return; }
    if (v >= 2) { ctx.fillRect(x - hs * 1.2, midY - hs * 1, hs * 2.4, hs * 1); }
    else if (v >= 1) glyph(ctx, '\u{1D13D}', x, midY + hs * 3, hs * 7.5, ink);
    else if (v >= 0.5) glyph(ctx, '\u{1D13E}', x, midY + hs * 3, hs * 7.5, ink);
    else glyph(ctx, '\u{1D13F}', x, midY + hs * 3, hs * 7.5, ink);
    if (v === 3 || v === 1.5 || v === 0.75) {
      ctx.beginPath();
      ctx.arc(x + hs * 1.8, top + hs * 3, hs * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---------------------------------------------------------------- 한 쪽 그리기
  // opts: { x, y, w, h, hs, beat, colorOf(note) → 색, waiting: Set(note), page }
  function drawPage(ctx, score, systems, opts) {
    const { x: X, y: Y, w: W, h: H, hs } = opts;
    const sysH = 40 * hs;
    const perPage = Math.max(1, Math.floor(H / sysH));
    const beat = opts.beat;
    let curSys = systems.findIndex((s) => beat < s.endBeat - 1e-6);
    if (curSys < 0) curSys = systems.length - 1;
    const page = Math.floor(curSys / perPage);
    const pages = Math.ceil(systems.length / perPage);
    const gap = perPage > 1 ? (H - perPage * sysH) / perPage : (H - sysH) / 2;
    const ink = '#1d1d24';
    const hits = []; // 눌러서 이동할 마디 영역

    for (let k = 0; k < perPage; k++) {
      const si = page * perPage + k;
      const sys = systems[si];
      if (!sys) break;
      const top = Y + k * (sysH + gap) + gap / 2 + 9 * hs; // 높은음자리표 줄 맨 윗줄
      const yT = (d) => top + (38 - d) * hs; // 높은음자리표
      const yB = (d) => top + 18 * hs + (26 - d) * hs; // 낮은음자리표 (높은음 아래 10칸)
      const left = X + 10;
      const right = X + Math.min(W - 10, sys.width + 10);

      // 지금 줄 배경
      if (si === curSys) {
        ctx.fillStyle = 'rgba(255, 214, 102, 0.12)';
        ctx.fillRect(X, top - 7 * hs, W, sysH - 4 * hs);
      }

      // 오선
      ctx.strokeStyle = '#2b2b33';
      ctx.lineWidth = Math.max(1, hs * 0.16);
      [[TREBLE, yT], [BASS, yB]].forEach(([st, yOf]) => {
        st.lines.forEach((d) => {
          const y = Math.round(yOf(d)) + 0.5;
          ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(right, y); ctx.stroke();
        });
      });
      // 시작 세로줄과 괄호
      ctx.lineWidth = Math.max(1.5, hs * 0.3);
      ctx.beginPath(); ctx.moveTo(left, yT(38)); ctx.lineTo(left, yB(18)); ctx.stroke();
      ctx.lineWidth = Math.max(2, hs * 0.55);
      ctx.beginPath();
      ctx.moveTo(left - hs * 0.8, yT(38));
      ctx.quadraticCurveTo(left - hs * 2.4, (yT(38) + yB(18)) / 2, left - hs * 0.8, yB(18));
      ctx.stroke();

      // 음자리표, 조표, 박자표
      glyph(ctx, '\u{1D11E}', left + hs * 3, yT(32) + hs * 2.1, hs * 7.6, ink);
      glyph(ctx, '\u{1D122}', left + hs * 3, yB(24) + hs * 1.95, hs * 4, ink);
      const drawKey = (sf, x0) => {
        const n = Math.abs(sf);
        for (let i = 0; i < n; i++) {
          const dT = sf > 0 ? KEY_SHARP_D[i] : KEY_FLAT_D[i];
          const sym = sf > 0 ? '♯' : '♭';
          ctx.font = `bold ${Math.round(hs * 2.8)}px serif`;
          ctx.fillStyle = ink;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(sym, x0 + i * hs * 2.2, yT(dT) + (sf < 0 ? -hs * 0.5 : 0));
          ctx.fillText(sym, x0 + i * hs * 2.2, yB(dT - 14) + (sf < 0 ? -hs * 0.5 : 0));
        }
        return n * hs * 2.2;
      };
      const drawTime = (m, x0) => {
        ctx.font = `bold ${Math.round(hs * 4.2)}px "Times New Roman", serif`;
        ctx.fillStyle = ink;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        [yT, yB].forEach((yOf, i) => {
          const base = i === 0 ? 34 : 22;
          ctx.fillText(String(m.num), x0, yOf(base + 2));
          ctx.fillText(String(m.den), x0, yOf(base - 2));
        });
      };
      const keyW = drawKey(sys.sf, left + hs * 7.2);
      if (sys.firstTime) drawTime(sys.measures[0].m, left + hs * 8.6 + keyW);

      // 마디 번호
      ctx.font = `${Math.round(hs * 2.2)}px sans-serif`;
      ctx.fillStyle = '#6b6b78';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(String(sys.measures[0].m.index + 1), left + 2, yT(38) - hs * 4.5);

      sys.measures.forEach((e, ei) => {
        const m = e.m;
        const mx = X + 10 + e.x;
        const mw = e.w;
        let inner = mx + hs * 1.6;
        if (ei > 0 && m.showKey) inner += drawKey(m.sf, inner + hs) + hs;
        if (ei > 0 && m.showTime) { drawTime(m, inner + hs * 1.5); inner += hs * 4; }
        const innerW = mx + mw - hs * 1.6 - inner;
        const xOfBeat = (b) => inner + (b / m.len) * innerW;
        hits.push({ x0: mx, x1: mx + mw, y0: yT(38) - 5 * hs, y1: yB(18) + 5 * hs, beat: m.start });

        // 마디줄
        ctx.strokeStyle = '#2b2b33';
        ctx.lineWidth = Math.max(1, hs * 0.18);
        const bx = Math.round(mx + mw) + 0.5;
        ctx.beginPath(); ctx.moveTo(bx, yT(38)); ctx.lineTo(bx, yB(18)); ctx.stroke();
        if (m.index === score.measures.length - 1) {
          ctx.lineWidth = hs * 0.6;
          ctx.beginPath(); ctx.moveTo(bx + hs * 0.7, yT(38)); ctx.lineTo(bx + hs * 0.7, yB(18)); ctx.stroke();
        }

        [['R', TREBLE, yT], ['L', BASS, yB]].forEach(([stKey, staff, yOf]) => {
          m.staves[stKey].forEach((ev) => {
            const pieces = splitValue(ev.dur);
            let b = ev.beat;
            if (ev.type === 'rest') {
              if (ev.whole) { drawRest(ctx, 4, mx + mw / 2, yOf, staff, hs, ink); return; }
              pieces.forEach((v) => { drawRest(ctx, v, xOfBeat(b) + hs, yOf, staff, hs, ink); b += v; });
              return;
            }
            const heads = ev.heads;
            const color = opts.colorOf(heads.map((h) => h.it.n));
            const avg = heads.reduce((s, h) => s + h.d, 0) / heads.length;
            const up = avg < staff.mid;
            let prevX = null;
            let prevYs = null;
            pieces.forEach((v, pi) => {
              const x = xOfBeat(b) + hs * 1.3;
              const hollow = v >= 2;
              const rx = hs * 1.18;
              const ry = hs * 0.86;
              // 2도 화음은 머리를 옆으로 비킨다
              const offs = heads.map(() => 0);
              for (let i = 1; i < heads.length; i++) {
                if (heads[i].d - heads[i - 1].d === 1 && offs[i - 1] === 0) offs[i] = up ? rx * 2 : -rx * 2;
              }
              const ys = heads.map((h) => yOf(h.d));
              heads.forEach((h, i) => {
                const hx = x + offs[i];
                const y = ys[i];
                // 덧줄
                ctx.strokeStyle = '#2b2b33';
                ctx.lineWidth = Math.max(1, hs * 0.16);
                const lines = [];
                if (h.d > staff.lines[4]) for (let d = staff.lines[4] + 2; d <= h.d; d += 2) lines.push(d);
                if (h.d < staff.lines[0]) for (let d = staff.lines[0] - 2; d >= h.d; d -= 2) lines.push(d);
                lines.forEach((d) => {
                  const ly = Math.round(yOf(d)) + 0.5;
                  ctx.beginPath(); ctx.moveTo(hx - rx * 1.7, ly); ctx.lineTo(hx + rx * 1.7, ly); ctx.stroke();
                });
                // 음표 머리
                ctx.save();
                ctx.translate(hx, y);
                ctx.rotate(-0.33);
                ctx.beginPath();
                ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
                if (hollow) {
                  ctx.strokeStyle = color;
                  ctx.lineWidth = Math.max(1.4, hs * 0.38);
                  ctx.stroke();
                } else {
                  ctx.fillStyle = color;
                  ctx.fill();
                }
                ctx.restore();
                // 임시표 (첫 조각에만)
                if (h.acc && pi === 0) {
                  ctx.font = `bold ${Math.round(hs * 2.8)}px serif`;
                  ctx.fillStyle = color;
                  ctx.textAlign = 'center';
                  ctx.textBaseline = 'middle';
                  ctx.fillText(h.acc, x - rx * 2.3, y + (h.acc === '♭' ? -hs * 0.5 : 0));
                }
                // 점
                if (v === 3 || v === 1.5 || v === 0.75) {
                  ctx.fillStyle = color;
                  ctx.beginPath();
                  ctx.arc(x + rx * 2 + Math.max(0, ...offs), y - (h.d % 2 === 0 ? hs * 0.8 : 0), hs * 0.38, 0, Math.PI * 2);
                  ctx.fill();
                }
              });
              // 기둥과 꼬리
              if (v < 4) {
                ctx.strokeStyle = color;
                ctx.fillStyle = color;
                ctx.lineWidth = Math.max(1.2, hs * 0.2);
                const sx = up ? x + rx * 0.95 : x - rx * 0.95;
                const yLow = Math.max.apply(null, ys);
                const yHigh = Math.min.apply(null, ys);
                const y0 = up ? yLow : yHigh;
                let y1 = up ? yHigh - hs * 7 : yLow + hs * 7;
                // 기둥이 가운데 줄까지는 닿게
                const midY = yOf(staff.mid);
                if (up) y1 = Math.min(y1, midY); else y1 = Math.max(y1, midY);
                ctx.beginPath(); ctx.moveTo(sx, y0); ctx.lineTo(sx, y1); ctx.stroke();
                const flags = v <= 0.25 ? 2 : v <= 0.75 ? 1 : 0;
                if (flags) drawFlag(ctx, sx, y1, up ? 1 : -1, hs, flags);
              }
              // 붙임줄 (한 음을 여러 조각으로 그린 경우)
              if (prevX !== null) {
                ctx.strokeStyle = color;
                ctx.lineWidth = Math.max(1.2, hs * 0.25);
                ys.forEach((y, i) => {
                  const dir = up ? 1 : -1;
                  ctx.beginPath();
                  ctx.moveTo(prevX + rx, prevYs[i] + dir * hs * 1.1);
                  ctx.quadraticCurveTo((prevX + x) / 2, y + dir * hs * 2.4, x - rx, y + dir * hs * 1.1);
                  ctx.stroke();
                });
              }
              // 기다리는 음 표시
              if (opts.waiting && heads.some((h) => opts.waiting.has(h.it.n))) {
                ctx.strokeStyle = 'rgba(255,150,0,0.9)';
                ctx.lineWidth = Math.max(2, hs * 0.4);
                ctx.beginPath();
                ctx.arc(x, (Math.min(...ys) + Math.max(...ys)) / 2, Math.max(hs * 2.4, (Math.max(...ys) - Math.min(...ys)) / 2 + hs * 1.8), 0, Math.PI * 2);
                ctx.stroke();
              }
              prevX = x;
              prevYs = ys;
              b += v;
            });
          });
        });

        // 지금 위치 선
        if (si === curSys && beat >= m.start - 1e-6 && beat < m.start + m.len) {
          const cx = xOfBeat(Math.max(0, beat - m.start)) + hs * 1.3;
          ctx.fillStyle = 'rgba(220, 40, 60, 0.85)';
          ctx.fillRect(cx - Math.max(1.5, hs * 0.3), yT(38) - hs * 4, Math.max(3, hs * 0.6), yB(18) - yT(38) + hs * 8);
        }
      });
    }

    // 쪽 번호
    if (pages > 1) {
      ctx.font = `${Math.round(Math.max(12, hs * 2.2))}px sans-serif`;
      ctx.fillStyle = '#6b6b78';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${page + 1} / ${pages}쪽`, X + W - 12, Y + H - 4);
    }
    return { hits, page, pages, perPage, curSys };
  }

  global.ScoreView = { build, layout, drawPage, makeBeatMap, spell };
})(typeof window !== 'undefined' ? window : globalThis);
