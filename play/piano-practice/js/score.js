/*
 * 펼친 악보(큰보표) 그리기.
 *  - 곡의 박자 정보(박 ↔ 초, 박자표, 조표)로 마디를 나누고, 음 길이를 16분음표 단위로 맞춰
 *    온·2분·4분·8분·16분음표(점음표 포함)와 쉼표로 그린다.
 *  - 오른손은 높은음자리표, 왼손은 낮은음자리표 줄에 그린다.
 *  - 여러 줄을 한 쪽에 펼쳐 놓고, 지금 치는 음표는 크고 빨갛게 바뀐다. 쪽이 끝나면 다음 쪽으로 넘긴다.
 *  - 마디를 넘는 음은 붙임줄로 다음 마디에 이어 그리고, 한 박 안의 8분·16분음표는 꼬리를 묶는다.
 *    셋잇단음표는 그리지 않는다.
 *  - 음자리표·쉼표·임시표는 컴퓨터에 깔린 글꼴과 상관없이 같은 모양이 나오도록 외곽선으로 그린다.
 */
(function (global) {
  'use strict';

  // Noto Music 글꼴(SIL Open Font License 1.1, Copyright 2022 The Noto Project Authors)의 외곽선.
  // 라이선스 전문: js/NotoMusic-OFL.txt
  // 단위: 오선 한 칸 = 250, 맨 아랫줄 = 0 (임시표는 음 높이 = 131), 위쪽이 +
  const GLYPHS = {
    treble: 'M314 801Q300 854 291 906Q282 958 282 1012Q282 1059 288 1100Q295 1142 307 1177Q320 1217 341 1252Q362 1288 386 1311Q409 1334 427 1334Q451 1334 493 1249Q514 1206 524 1156Q534 1106 534 1049Q534 978 515 908Q496 837 460 775Q423 713 372 666L407 498Q422 500 432 501Q442 502 447 502Q508 502 556 468Q604 433 632 377Q661 321 661 254Q661 177 622 116Q582 54 503 25Q508 8 532 -117Q538 -147 541 -164Q544 -182 545 -195Q546 -208 546 -225Q546 -275 522 -314Q497 -354 456 -376Q414 -398 363 -398Q311 -398 271 -378Q231 -359 208 -324Q185 -290 185 -245Q185 -197 212 -165Q238 -133 287 -133Q329 -133 356 -164Q382 -194 382 -236Q382 -272 357 -299Q332 -326 292 -326H282Q308 -365 364 -365Q433 -365 472 -320Q511 -275 511 -205Q511 -188 507 -160Q503 -131 493 -91Q483 -51 478 -25Q472 1 470 12Q436 2 390 2Q304 2 222 52Q142 102 96 184Q50 266 50 361Q50 451 91 530Q132 609 192 675Q253 741 314 801ZM341 826Q364 838 390 870Q416 903 440 945Q464 987 479 1030Q494 1072 494 1106Q494 1142 483 1163Q472 1184 445 1184Q421 1184 398 1162Q376 1140 358 1104Q341 1067 331 1022Q321 977 321 930Q321 898 328 872Q334 846 341 826ZM495 55Q593 97 593 227Q593 270 571 306Q549 341 512 362Q475 383 429 383ZM398 379Q371 373 347 354Q323 334 308 306Q294 279 294 248Q294 223 307 196Q320 170 339 154Q352 142 365 136Q380 129 380 123Q380 120 370 117Q332 126 302 151Q271 176 254 212Q236 247 236 287Q236 330 254 370Q271 410 302 442Q334 474 374 490L345 641Q229 547 174 456Q120 366 120 277Q120 212 154 156Q188 100 247 66Q306 31 380 31Q400 31 420 35Q441 39 464 45Z',
    bass: 'M50 123Q216 231 288 301Q336 348 373 408Q410 469 432 536Q453 603 453 669Q453 728 435 774Q417 819 383 845Q349 871 302 871Q284 871 264 867Q245 863 224 855Q181 839 158 814Q135 788 135 765Q135 756 143 752Q151 748 158 748Q168 748 183 752Q190 754 196 755Q203 756 210 756Q248 756 272 734Q296 711 296 674Q296 638 266 612Q236 586 195 586Q146 586 111 617Q76 648 76 697Q76 756 109 802Q142 848 198 874Q255 900 324 900Q400 900 460 867Q520 834 556 776Q591 719 591 646Q591 551 538 464Q511 419 476 379Q442 339 389 298Q336 256 256 208Q176 160 57 101ZM687 809Q710 809 726 793Q742 777 742 754Q742 731 726 716Q710 700 687 700Q664 700 648 716Q632 731 632 754Q632 777 648 793Q664 809 687 809ZM687 589Q710 589 726 573Q742 557 742 534Q742 511 726 496Q710 480 687 480Q664 480 648 496Q632 511 632 534Q632 557 648 573Q664 589 687 589Z',
    rest4: 'M147 878 307 683Q257 624 230 581Q203 538 203 494Q203 457 227 416Q251 376 303 314L287 292Q243 320 205 320Q177 320 163 302Q149 283 149 257Q149 225 162 196Q176 168 199 142L186 123Q117 173 84 214Q51 255 51 303Q51 346 78 366Q105 386 143 386Q173 386 221 363V365L67 570Q168 659 168 736Q168 797 104 878Z',
    rest8: 'M155 269 251 609Q230 590 204 582Q177 574 151 574Q108 574 79 597Q50 620 50 663Q50 691 70 710Q90 730 121 730Q150 730 168 712Q187 693 187 662Q187 640 177 623Q177 617 189 617Q244 617 294 703H312L191 269Z',
    rest16: 'M155 147 251 487Q230 468 204 460Q177 452 151 452Q108 452 79 475Q50 498 50 541Q50 569 70 588Q89 608 121 608Q150 608 168 590Q187 571 187 540Q187 518 177 501Q177 495 189 495Q230 495 267 541L319 731Q298 712 272 704Q245 696 219 696Q176 696 147 719Q118 742 118 785Q118 813 138 832Q158 852 189 852Q219 852 237 833Q255 814 255 784Q255 774 252 764Q249 753 245 745Q245 739 257 739Q312 739 362 825H380L191 147Z',
    sharp: 'M97 46V189L50 177V277L97 290V486H128V298L195 314V509H226V322L275 333V234L226 220V77L275 89V-14L226 -26V-214H195V-34L128 -52V-247H97V-59L50 -71V32ZM195 70V214L128 197V54Z',
    flat: 'M50 615H81V225Q118 262 165 262Q197 262 223 240Q249 219 249 178Q249 146 230 119Q211 92 179 65L110 6Q91 -10 76 -26Q61 -41 50 -55ZM81 12Q107 40 125 64Q143 87 153 105Q164 124 170 140Q175 156 175 170Q175 198 162 210Q149 223 134 223Q118 223 102 212Q87 200 81 180Z',
    natural: 'M226 316V-221H195V-9L50 -46V486H83V279ZM197 84V212L81 183V56Z',
  };
  const ACC_GLYPH = { '♯': 'sharp', '♭': 'flat', '♮': 'natural' };
  const glyphPaths = {};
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

  // 실제로 누른 길이(박) → 악보에 적을 길이. 음을 살짝 짧게 끊어 치는 것(약 92%)은 온전한 박자로 본다
  const onGrid = (raw) => raw > 0.2 && Math.abs(raw * 4 - Math.round(raw * 4)) < 0.016; // 이미 16분음표 단위에 딱 맞는 길이
  function notatedLength(raw) {
    if (onGrid(raw)) return Math.round(raw * 4) / 4;
    const v = VALUES.slice().reverse().find((x) => raw >= x * 0.915 && raw <= x * 1.02);
    if (v) return v;
    const near = [1, 2].map((k) => Math.ceil(raw * k - 0.02) / k).find((c) => raw >= c * 0.915); // 온박, 반박 순서로
    if (near) return near;
    return Math.max(0.25, Math.round(raw * 4) / 4);
  }

  // 한 박(3/8·6/8 등은 점4분음표) 안에서 이어지는 8분·16분음표의 꼬리를 묶는다
  function beamGroups(evs, m) {
    const unit = m.den === 8 && m.num % 3 === 0 ? 1.5 : 1;
    let run = [];
    const flush = () => {
      if (run.length > 1) {
        const staffMid = run[0].mid;
        const ds = run.flatMap((ev) => ev.heads.map((h) => h.d));
        const beam = { evs: run, up: ds.reduce((a, d) => a + d, 0) / ds.length < staffMid };
        run.forEach((ev) => { ev.beam = beam; });
      }
      run = [];
    };
    evs.forEach((ev) => {
      const ok = ev.type === 'chord' && VALUES.includes(ev.dur) && ev.dur < 1;
      if (run.length && (!ok || Math.floor(ev.beat / unit + 1e-6) !== Math.floor(run[0].beat / unit + 1e-6))) flush();
      if (ok) run.push(ev);
    });
    flush();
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
      const d = spell(n.pitch, 0).d;
      // 덧줄이 네 줄 넘게 필요한 음은 다른 쪽 오선으로 옮겨 적는다
      const staff = n.hand === 'L' ? (d > 34 ? 'R' : 'L') : (d < 22 ? 'L' : 'R');
      return { n, beat: q(b0), raw: b1 - b0, dur: notatedLength(b1 - b0), staff };
    });
    // 같은 오선의 다음 음 바로 앞까지 눌렀으면, 살짝 끊어 쳤어도 다음 음까지 이어진 길이로 적는다
    items.sort((a, b) => a.beat - b.beat);
    ['R', 'L'].forEach((st) => {
      let next = Infinity;
      let same = Infinity; // 지금 박보다 뒤에 있는 첫 음
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        if (it.staff !== st) continue;
        if (it.beat < next - 1e-6) { same = next; next = it.beat; }
        const room = same - it.beat;
        if (!onGrid(it.raw) && it.raw >= room * 0.9 && it.raw <= room * 1.02) it.dur = room;
      }
    });
    const endBeat = items.reduce((m, x) => Math.max(m, x.beat + x.dur), 0);

    // 마디 나누기
    const measures = [];
    let beat = 0;
    let tsIdx = 0;
    while (beat < endBeat - 1e-6 || measures.length === 0) {
      while (tsIdx + 1 < timeSigs.length && timeSigs[tsIdx + 1].beat <= beat + 1e-6) tsIdx++;
      const ts = timeSigs[tsIdx];
      const num = Math.max(1, ts.num || 4); // 깨진 파일의 박자표 대비
      const den = [1, 2, 4, 8, 16].includes(ts.den) ? ts.den : 4;
      const len = num * 4 / den;
      let sf = 0;
      keySigs.forEach((k) => { if (k.beat <= beat + 1e-6) sf = k.sf; });
      const prev = measures[measures.length - 1];
      measures.push({
        index: measures.length,
        start: beat,
        len,
        num,
        den,
        sf,
        showTime: !prev || prev.num !== num || prev.den !== den,
        showKey: !!prev && prev.sf !== sf,
        staves: { R: [], L: [] },
      });
      beat += len;
      if (measures.length > 4000) break;
    }

    // 마디마다 손별로 음표·쉼표 묶음 만들기
    let mi = 0;
    const byMeasure = measures.map(() => ({ R: [], L: [] }));
    items.forEach((it) => {
      while (mi + 1 < measures.length && measures[mi + 1].start <= it.beat + 1e-6) mi++;
      byMeasure[mi][it.staff].push(it);
    });
    // 마디를 넘는 음은 다음 마디 첫 박에 붙임줄로 이어 적는다
    let held = { R: [], L: [] };
    measures.forEach((m, i) => {
      const nextHeld = { R: [], L: [] };
      ['R', 'L'].forEach((st) => {
        const evs = [];
        const groups = [];
        byMeasure[i][st].forEach((it) => {
          const rel = Math.min(m.len - 0.25, Math.max(0, it.beat - m.start));
          const g = groups.length && Math.abs(groups[groups.length - 1].beat - rel) < 1e-6 ? groups[groups.length - 1] : null;
          if (g) g.items.push(it); else groups.push({ beat: rel, items: [it] });
        });
        if (held[st].length && !(groups.length && groups[0].beat < 1e-6)) {
          groups.unshift({ beat: 0, items: held[st], tied: true });
        }
        let cursor = 0;
        groups.forEach((g, gi) => {
          const last = gi === groups.length - 1;
          const room = (last ? m.len : groups[gi + 1].beat) - g.beat;
          if (g.beat > cursor + 1e-6) evs.push({ type: 'rest', beat: cursor, dur: g.beat - cursor });
          const want = Math.max.apply(null, g.items.map((x) => x.dur));
          const dur = Math.max(0.25, Math.min(want, room));
          const ev = { type: 'chord', beat: g.beat, dur, items: g.items, tied: !!g.tied, tieOut: new Set(), mid: (st === 'R' ? TREBLE : BASS).mid };
          if (last && i + 1 < measures.length) {
            g.items.forEach((x) => {
              if (x.dur < room + 0.25 - 1e-6) return;
              nextHeld[st].push({ n: x.n, beat: m.start + m.len, dur: x.dur - room, staff: st });
            });
            const following = byMeasure[i + 1][st][0];
            if (following && following.beat < m.start + m.len + 1e-6) nextHeld[st] = [];
            nextHeld[st].forEach((x) => ev.tieOut.add(x.n));
          }
          evs.push(ev);
          cursor = g.beat + dur;
        });
        if (cursor < m.len - 1e-6) evs.push({ type: 'rest', beat: cursor, dur: m.len - cursor, whole: !groups.length });

        // 임시표: 마디 안에서 같은 자리의 #/b/제자리표를 기억한다
        const ka = keyAlters(m.sf);
        const state = new Map();
        evs.forEach((ev) => {
          if (ev.type !== 'chord') return;
          ev.heads = ev.items.map((it) => {
            const sp = spell(it.n.pitch, m.sf);
            const cur = state.has(sp.d) ? state.get(sp.d) : ka[((sp.d % 7) + 7) % 7];
            let acc = null;
            if (sp.alter !== cur && !ev.tied) {
              acc = sp.alter === 1 ? '♯' : sp.alter === -1 ? '♭' : '♮';
              state.set(sp.d, sp.alter);
            }
            return { it, d: sp.d, acc };
          }).sort((a, b) => a.d - b.d);
          // 화음 안의 임시표가 서로 겹치지 않게 왼쪽으로 줄을 나눈다
          const cols = [];
          ev.heads.slice().reverse().forEach((h) => {
            if (!h.acc) return;
            let c = 0;
            while (cols[c] !== undefined && cols[c] - h.d < 6) c++;
            cols[c] = h.d;
            h.accCol = c;
          });
          ev.accCols = cols.length;
        });
        beamGroups(evs, m);
        m.staves[st] = evs;
      });
      held = nextHeld;
    });

    // 마디마다 필요한 너비(가장 짧은 음 기준)
    measures.forEach((m) => {
      let shortest = m.len;
      let count = 0;
      let accInside = false;
      m.accFirst = 0; // 첫 박 음표 앞에 놓일 임시표 줄 수
      ['R', 'L'].forEach((st) => m.staves[st].forEach((ev) => {
        splitValue(ev.dur).forEach((v) => { shortest = Math.min(shortest, v); count++; });
        const cols = ev.accCols || 0;
        if (cols && ev.beat < 1e-6) m.accFirst = Math.max(m.accFirst, cols);
        if (cols && ev.beat > 1e-6) accInside = true;
      }));
      m.need = Math.max(26, (m.len / Math.max(0.25, shortest)) * (accInside ? 5.4 : 4.2), count * 2.2) + m.accFirst * 2.2; // 반 칸(hs) 단위
    });

    const beatOf = new Map(items.map((it) => [it.n, it.beat])); // 음 → 악보에 적힌 박
    return { measures, map, endBeat, beatOf };
  }

  function stemUp(ev) {
    return ev.beam ? ev.beam.up : ev.heads.reduce((a, h) => a + h.d, 0) / ev.heads.length < ev.mid;
  }

  // ---------------------------------------------------------------- 줄 나누기
  function layout(score, width, hs) {
    const systems = [];
    let cur = null;
    score.measures.forEach((m) => {
      const extra = (m.showTime ? 4 : 0) + (m.showKey ? Math.abs(m.sf) * 2.2 + 2 : 0);
      let need = (m.need + extra) * hs;
      // 한 줄에 너무 많은 마디가 몰리지 않게 (초보자가 읽기 쉽게 최대 6마디)
      if (!cur || cur.measures.length >= 6 || (cur.used + need > width - cur.head && cur.measures.length)) {
        const h = (10.4 + Math.abs(m.sf) * 2.2 + (m.showTime ? 4 : 0)) * hs;
        cur = { measures: [], used: 0, head: h, sf: m.sf, firstTime: m.showTime };
        systems.push(cur);
        need = m.need * hs; // 줄 첫머리의 조표·박자표는 줄 머리 폭에 들어 있다
      }
      cur.measures.push({ m, need });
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
      // 덧줄이 많은 줄은 위아래로 자리를 더 준다 (반 칸 단위)
      let hi = 0;
      let lo = Infinity;
      sys.measures.forEach(({ m }) => {
        m.staves.R.forEach((ev) => { if (ev.heads) hi = Math.max(hi, ev.heads[ev.heads.length - 1].d + (stemUp(ev) ? 7 : ev.accCols ? 3 : 1)); });
        m.staves.L.forEach((ev) => { if (ev.heads) lo = Math.min(lo, ev.heads[0].d - (stemUp(ev) ? (ev.accCols ? 3 : 1) : 7)); });
      });
      sys.up = Math.max(6.5, hi - 38 + 1);
      sys.height = 26 + sys.up + Math.max(4, 18 - lo + 1);
      sys.startBeat = sys.measures[0].m.start;
      sys.endBeat = sys.measures[sys.measures.length - 1].m.start + sys.measures[sys.measures.length - 1].m.len;
    });
    return systems;
  }

  // 줄들을 화면 높이에 맞춰 쪽으로 나누고 줄마다 위치(offset)를 정한다
  function paginate(systems, hs, H) {
    const pages = [];
    let cur = null;
    systems.forEach((sys) => {
      const h = sys.height * hs;
      if (!cur || cur.used + h > H + 0.5) { cur = { systems: [], used: 0 }; pages.push(cur); }
      sys.page = pages.length - 1;
      cur.systems.push(sys);
      cur.used += h;
    });
    pages.forEach((pg) => {
      const gap = Math.max(0, Math.min((H - pg.used) / pg.systems.length, 7 * hs));
      let y = gap / 2;
      pg.systems.forEach((sys) => { sys.offset = y; y += sys.height * hs + gap; });
    });
    return pages;
  }

  // ---------------------------------------------------------------- 그리기 도구
  // x = 왼쪽 끝, y = 글리프 기준선(GLYPHS 설명 참고)의 화면 위치
  function glyph(ctx, name, x, y, hs, color) {
    if (!glyphPaths[name]) glyphPaths[name] = new Path2D(GLYPHS[name]);
    const k = hs / 125;
    ctx.save();
    ctx.translate(x - 50 * k, y);
    ctx.scale(k, -k);
    ctx.fillStyle = color;
    ctx.fill(glyphPaths[name]);
    ctx.restore();
  }

  function drawAccidental(ctx, sym, x, y, hs, color) {
    glyph(ctx, ACC_GLYPH[sym], x - hs * 0.9, y + hs * 131 / 125, hs, color);
  }

  function drawTie(ctx, x0, y0, x1, y1, dir, hs, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.2, hs * 0.25);
    ctx.beginPath();
    ctx.moveTo(x0, y0 + dir * hs * 1.1);
    ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + dir * hs * 2.4, x1, y1 + dir * hs * 1.1);
    ctx.stroke();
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

  const beamStemX = (beam, ev, xOfBeat, hs) => xOfBeat(ev.beat) + hs * 1.3 + (beam.up ? 1 : -1) * hs * 1.12;

  // 묶음 꼬리의 기울기와 높이: 모든 기둥이 충분히 길게 → x에서의 y를 돌려주는 함수
  function beamLine(beam, yOf, xOfBeat, hs) {
    const dir = beam.up ? -1 : 1;
    const pts = beam.evs.map((ev) => {
      const ds = ev.heads.map((h) => h.d);
      return { x: beamStemX(beam, ev, xOfBeat, hs), y: yOf(beam.up ? Math.max(...ds) : Math.min(...ds)) };
    });
    const a = pts[0];
    const z = pts[pts.length - 1];
    const slope = Math.max(-2 * hs, Math.min(2 * hs, (z.y - a.y) * 0.5)) / (z.x - a.x);
    const offs = pts.map((p) => p.y + dir * hs * 5.6 - slope * (p.x - a.x));
    const base = beam.up ? Math.min(...offs) : Math.max(...offs);
    return (x) => base + slope * (x - a.x);
  }

  function drawBeam(ctx, beam, yOf, xOfBeat, hs, color) {
    const line = beamLine(beam, yOf, xOfBeat, hs);
    const dir = beam.up ? 1 : -1; // 둘째 꼬리는 음표 머리 쪽으로
    const xs = beam.evs.map((ev) => beamStemX(beam, ev, xOfBeat, hs));
    const bar = (x0, x1, level) => {
      const o = dir * level * hs * 1.5;
      const t = dir * hs;
      ctx.beginPath();
      ctx.moveTo(x0, line(x0) + o); ctx.lineTo(x1, line(x1) + o);
      ctx.lineTo(x1, line(x1) + o + t); ctx.lineTo(x0, line(x0) + o + t);
      ctx.closePath();
      ctx.fill();
    };
    ctx.fillStyle = color;
    bar(xs[0], xs[xs.length - 1], 0);
    const six = beam.evs.map((ev) => ev.dur <= 0.25);
    six.forEach((on, i) => {
      if (!on) return;
      if (six[i + 1]) bar(xs[i], xs[i + 1], 1);
      else if (!six[i - 1]) bar(xs[i], xs[i] + (i > 0 ? -1 : 1) * hs * 2, 1); // 혼자인 16분음표는 짧은 꼬리
    });
  }

  function drawRest(ctx, v, x, yOf, staff, hs, ink) {
    const top = yOf(staff.lines[4]);
    const midY = yOf(staff.mid);
    ctx.fillStyle = ink;
    if (v >= 4) { ctx.fillRect(x - hs * 1.2, yOf(staff.lines[3]), hs * 2.4, hs * 1); return; }
    if (v >= 2) { ctx.fillRect(x - hs * 1.2, midY - hs * 1, hs * 2.4, hs * 1); }
    else if (v >= 1) glyph(ctx, 'rest4', x - hs * 1.0, yOf(staff.lines[0]), hs, ink);
    else if (v >= 0.5) glyph(ctx, 'rest8', x - hs * 1.0, yOf(staff.lines[0]), hs, ink);
    else glyph(ctx, 'rest16', x - hs * 1.3, yOf(staff.lines[0]), hs, ink);
    if (v === 3 || v === 1.5 || v === 0.75) {
      ctx.beginPath();
      ctx.arc(x + hs * 1.8, top + hs * 3, hs * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const NOW = '#d6152f'; // 지금 치는 음표
  const EARLY = 0.03; // 반올림 오차로 음이 늦게 켜지지 않게 살짝 앞당겨 본다 (박)
  const NOW_FAINT = 'rgba(214, 21, 47, 0.35)'; // 지금 울리지만 연습하지 않는 손

  // ---------------------------------------------------------------- 한 쪽 그리기
  // opts: { x, y, w, h, hs, beat, colorOf(note) → 색, hit/missed/faint(note) → 맞힌·놓친·연습하지 않는 손의 음인지, waiting: Set(note), fingerOf(note) → 손가락 번호(없으면 안 그림) }
  function drawPage(ctx, score, systems, opts) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, opts.y, opts.x * 2 + opts.w, opts.h); // 악보가 떨어지는 음표 쪽으로 넘치지 않게
    ctx.clip();
    try { return drawPageInner(ctx, score, systems, opts); } finally { ctx.restore(); }
  }

  function drawPageInner(ctx, score, systems, opts) {
    const { x: X, y: Y, w: W, h: H, hs } = opts;
    if (!systems.pages || systems.pagesFor !== H) {
      systems.pages = paginate(systems, hs, H);
      systems.pagesFor = H;
    }
    const pages = systems.pages;
    const beat = opts.beat;
    // 기다리는 음이 있으면 그 음이 적힌 줄을 보여 준다 (박보다 조금 일찍 친 녹음에서도 화면에 보이게)
    const waitBeats = opts.waiting ? Array.from(opts.waiting, (n) => score.beatOf.get(n)).filter((b) => b !== undefined) : [];
    const at = Math.max(beat + EARLY, ...waitBeats);
    let curSys = systems.findIndex((s) => at < s.endBeat - 1e-6);
    if (curSys < 0) curSys = systems.length - 1;
    const now = systems[curSys];
    const page = now.page;
    const ink = '#1d1d24';
    const hits = []; // 눌러서 이동할 마디 영역

    // 쪽의 마지막 줄을 반 넘게 치면, 다 친 윗줄 자리에 다음 쪽을 미리 펼친다 (다음 쪽에서도 같은 자리)
    let shown = pages[page].systems;
    let previewEnd = 0;
    if (shown.length > 1 && now === shown[shown.length - 1] && pages[page + 1] && beat >= (now.startBeat + now.endBeat) / 2) {
      const ahead = pages[page + 1].systems.filter((s) => s.offset + s.height * hs <= now.offset + 1);
      if (ahead.length) {
        const last = ahead[ahead.length - 1];
        previewEnd = last.offset + last.height * hs;
        shown = ahead.concat(shown.filter((s) => s.offset >= previewEnd - 1));
      }
    }

    // 지금 줄 배경 (모든 음표보다 먼저 칠한다)
    ctx.fillStyle = 'rgba(255, 214, 102, 0.32)';
    ctx.fillRect(X, Y + now.offset, W, now.height * hs);
    if (previewEnd) {
      ctx.fillStyle = '#d95f00';
      ctx.fillRect(X, Y + previewEnd - 1, W, 2);
    }

    shown.forEach((sys) => {
      const top = Y + sys.offset + sys.up * hs; // 높은음자리표 줄 맨 윗줄
      const yT = (d) => top + (38 - d) * hs; // 높은음자리표
      const yB = (d) => top + 18 * hs + (26 - d) * hs; // 낮은음자리표 (높은음 아래 10칸)
      const left = X + 10;
      const right = X + Math.min(W - 10, sys.width + 10);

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
      glyph(ctx, 'treble', left + hs * 1, yT(30), hs, ink);
      glyph(ctx, 'bass', left + hs * 1, yB(18) - hs * 0.84, hs, ink); // 두 점이 '파' 줄을 사이에 두도록
      const drawKey = (sf, x0) => {
        const n = Math.abs(sf);
        for (let i = 0; i < n; i++) {
          const dT = sf > 0 ? KEY_SHARP_D[i] : KEY_FLAT_D[i];
          const sym = sf > 0 ? '♯' : '♭';
          drawAccidental(ctx, sym, x0 + i * hs * 2.2, yT(dT), hs, ink);
          drawAccidental(ctx, sym, x0 + i * hs * 2.2, yB(dT - 14), hs, ink);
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
      const keyW = drawKey(sys.sf, left + hs * 8.4);
      if (sys.firstTime) drawTime(sys.measures[0].m, left + hs * 9.8 + keyW);

      // 마디 번호
      ctx.font = `${Math.round(Math.max(15, hs * 2.5))}px sans-serif`;
      ctx.fillStyle = '#4a4a56';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(String(sys.measures[0].m.index + 1), left + 2, yT(38) - hs * 3.2);

      const tieFrom = { R: null, L: null }; // 앞 마디에서 이어지는 음표 자리
      sys.measures.forEach((e, ei) => {
        const m = e.m;
        const mx = X + 10 + e.x;
        const mw = e.w;
        let inner = mx + hs * 1.6;
        if (ei > 0 && m.showKey) inner += drawKey(m.sf, inner + hs) + hs;
        if (ei > 0 && m.showTime) { drawTime(m, inner + hs * 1.5); inner += hs * 4; }
        inner += m.accFirst * hs * 2.2;
        const innerW = mx + mw - hs * 1.6 - inner;
        const xOfBeat = (b) => inner + (b / m.len) * innerW;
        // 지금 치는 음표(마디를 넘어 이어지는 음 포함)인지. 음이 끝날 때까지 색을 유지한다
        const here = sys === now ? beat - m.start + EARLY : -1;
        const waits = (ev) => !!(opts.waiting && ev.heads && !ev.tied && ev.heads.some((h) => opts.waiting.has(h.it.n)));
        // 같은 오선의 다음 음 때문에 짧게 적힌 음도 실제로 울리는 동안은 색을 유지한다
        const headNow = (ev, h) => here >= ev.beat && here < ev.beat + Math.max(ev.dur, h.it.dur);
        const isNow = (ev) => waits(ev) || (ev.heads ? ev.heads.some((h) => headNow(ev, h)) : here >= ev.beat && here < ev.beat + ev.dur);
        const sounding = here < 0 ? [] : [].concat(m.staves.R, m.staves.L).filter((ev) => ev.heads && isNow(ev));
        const noteNow = sounding.length > 0;
        // 바탕은 가장 최근에 시작한 음(과 기다리는 음)에만 깔아, 눈이 갈 곳을 하나로 만든다
        const newest = Math.max(-1, ...sounding.filter((ev) => ev.heads.some((h) => !opts.faint(h.it.n))).map((ev) => ev.beat));
        const headColor = (ev, h) => {
          const n = h.it.n;
          if (!(headNow(ev, h) || waits(ev)) || opts.hit(n)) return opts.colorOf(n);
          return opts.faint(n) ? NOW_FAINT : NOW;
        };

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
          const from = tieFrom[stKey];
          tieFrom[stKey] = null;
          m.staves[stKey].forEach((ev) => {
            const pieces = splitValue(ev.dur);
            let b = ev.beat;
            if (ev.type === 'rest') {
              const restInk = isNow(ev) && !noteNow ? NOW : ink; // 두 손 다 쉴 때는 쉼표를 칠해 자리를 알려 준다
              if (ev.whole) { drawRest(ctx, 4, mx + mw / 2, yOf, staff, hs, restInk); return; }
              pieces.forEach((v) => { drawRest(ctx, v, xOfBeat(b) + hs, yOf, staff, hs, restInk); b += v; });
              return;
            }
            const heads = ev.heads;
            const colors = heads.map((h) => headColor(ev, h)); // 음마다 맞힘·놓침을 따로 칠한다
            const color = colors.every((c) => c === colors[0]) ? colors[0] : ink; // 기둥·꼬리
            const up = stemUp(ev);
            let prevX = null;
            let prevYs = null;
            pieces.forEach((v, pi) => {
              const x = xOfBeat(b) + hs * 1.3;
              const hollow = v >= 2;
              const rx = hs * 1.18;
              const ry = hs * 0.86;
              // 붙임줄로 나뉜 음은 지금 지나가는 조각만 키운다
              const inPiece = here >= b && (here < b + v || pi === pieces.length - 1);
              const current = isNow(ev) && (waits(ev) ? pi === 0 : inPiece);
              const halo = current && (waits(ev) || ev.beat === newest);
              const grow = current ? 1.25 : 1; // 색을 구분하기 어려워도 알아보게 머리도 키운다
              // 2도 화음은 머리를 옆으로 비킨다
              const offs = heads.map(() => 0);
              if (up) { // 위 음을 오른쪽으로
                for (let i = 1; i < heads.length; i++) if (heads[i].d - heads[i - 1].d === 1 && !offs[i - 1]) offs[i] = rx * 2;
              } else { // 아래 음을 왼쪽으로
                for (let i = heads.length - 2; i >= 0; i--) if (heads[i + 1].d - heads[i].d === 1 && !offs[i + 1]) offs[i] = -rx * 2;
              }
              const ys = heads.map((h) => yOf(h.d));
              // 지금 치는 음표 뒤의 은은한 바탕 (머리보다 먼저 그린다)
              if (halo) {
                ctx.globalAlpha = 0.34;
                new Set(colors).forEach((c) => { // 화음은 한 덩어리로 칠해 겹친 곳이 진해지지 않게
                  ctx.fillStyle = c;
                  ctx.beginPath();
                  heads.forEach((h, i) => {
                    if (colors[i] !== c || opts.faint(h.it.n)) return;
                    ctx.moveTo(x + offs[i] + hs * 2.8, ys[i]);
                    ctx.arc(x + offs[i], ys[i], hs * 2.8, 0, Math.PI * 2);
                  });
                  ctx.fill();
                });
                ctx.globalAlpha = 1;
              }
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
                ctx.ellipse(0, 0, rx * grow, ry * grow, 0, 0, Math.PI * 2);
                if (hollow) {
                  ctx.strokeStyle = colors[i];
                  ctx.lineWidth = Math.max(1.4, hs * 0.38);
                  ctx.stroke();
                } else {
                  ctx.fillStyle = colors[i];
                  ctx.fill();
                }
                ctx.restore();
                // 놓친 음은 색만으로 구분하기 어려우니 ×를 겹쳐 그린다
                if (pi === 0 && !ev.tied && !isNow(ev) && opts.missed(h.it.n)) {
                  const a = hs * 1.35;
                  ctx.strokeStyle = '#4a5060';
                  ctx.lineWidth = Math.max(2, hs * 0.42);
                  ctx.beginPath();
                  ctx.moveTo(hx - a, y - a); ctx.lineTo(hx + a, y + a);
                  ctx.moveTo(hx + a, y - a); ctx.lineTo(hx - a, y + a);
                  ctx.stroke();
                }
                // 임시표 (첫 조각에만)
                if (h.acc && pi === 0) {
                  drawAccidental(ctx, h.acc, x - rx * 2.3 + Math.min(0, ...offs) - h.accCol * hs * 2.1, y, hs, colors[i]);
                }
                // 점
                if (v === 3 || v === 1.5 || v === 0.75) {
                  ctx.fillStyle = colors[i];
                  ctx.beginPath();
                  ctx.arc(x + rx * 2 + Math.max(0, ...offs), y - (h.d % 2 === 0 ? hs * 0.8 : 0), hs * 0.38, 0, Math.PI * 2);
                  ctx.fill();
                }
              });
              // 손가락 번호 (레슨): 두 손 모두 오선 위쪽에 (화음은 왼쪽부터 낮은 음)
              if (opts.fingerOf && pi === 0 && !ev.tied) {
                const nums = heads.map((h) => opts.fingerOf(h.it.n)).filter(Boolean);
                if (nums.length) {
                  const edge = Math.max(stKey === 'R' ? 41.5 : 29, heads[heads.length - 1].d + (up ? 9 : 3));
                  ctx.font = `bold ${Math.round(Math.max(11, hs * 2.5))}px sans-serif`;
                  ctx.fillStyle = '#4a4a56';
                  ctx.textAlign = 'center';
                  ctx.textBaseline = 'middle';
                  ctx.fillText(nums.join(' '), x, yOf(edge));
                }
              }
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
                if (ev.beam) y1 = beamLine(ev.beam, yOf, xOfBeat, hs)(sx);
                ctx.beginPath(); ctx.moveTo(sx, y0); ctx.lineTo(sx, y1); ctx.stroke();
                if (ev.beam && ev.beam.evs[0] === ev) {
                  const bc = ev.beam.evs.flatMap((o) => o.heads.map((h) => headColor(o, h)));
                  drawBeam(ctx, ev.beam, yOf, xOfBeat, hs, bc.every((c) => c === bc[0]) ? bc[0] : ink);
                }
                const flags = ev.beam ? 0 : v <= 0.25 ? 2 : v <= 0.75 ? 1 : 0;
                if (flags) drawFlag(ctx, sx, y1, up ? 1 : -1, hs, flags);
              }
              // 붙임줄: 한 음을 여러 조각으로 그린 경우와 앞 마디(또는 앞줄)에서 이어진 경우
              const dir = up ? 1 : -1;
              if (prevX !== null) {
                ys.forEach((y, i) => drawTie(ctx, prevX + rx, prevYs[i], x - rx, y, dir, hs, color));
              } else if (ev.tied) {
                heads.forEach((h, i) => {
                  const x0 = from && from.has(h.it.n) ? from.get(h.it.n) : x - hs * 4;
                  drawTie(ctx, x0, ys[i], x - rx, ys[i], dir, hs, color);
                });
              }
              if (pi === pieces.length - 1 && ev.tieOut.size) {
                tieFrom[stKey] = new Map(heads.map((h) => [h.it.n, x + rx]));
                if (ei === sys.measures.length - 1) { // 다음 줄로 넘어가는 붙임줄
                  heads.forEach((h, i) => { if (ev.tieOut.has(h.it.n)) drawTie(ctx, x + rx, ys[i], mx + mw - hs * 0.5, ys[i], dir, hs, color); });
                }
              }
              prevX = x;
              prevYs = ys;
              b += v;
            });
          });
        });
      });
    });

    // 쪽 번호
    if (pages.length > 1 && !opts.fingerOf) {
      ctx.font = `${Math.round(Math.max(15, hs * 2.5))}px sans-serif`;
      ctx.fillStyle = '#4a4a56';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText(`${page + 1} / ${pages.length}쪽`, X + W - 12, Y + 4);
    }
    return { hits, page, pages: pages.length, rows: pages[page].systems.length, rowBottom: now.offset + now.height * hs };
  }

  global.ScoreView = { GLYPHS, build, layout, paginate, drawPage, makeBeatMap, spell };
})(typeof window !== 'undefined' ? window : globalThis);
