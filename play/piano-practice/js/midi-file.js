/*
 * 표준 MIDI 파일(.mid) 해석기.
 * 외부 라이브러리 없이 파일을 읽어서 음표 목록(시작·끝 시각은 초 단위)을 만든다.
 */
(function (global) {
  'use strict';

  function parseMidi(buffer) {
    const bytes = new Uint8Array(buffer);
    const n = bytes.length;
    const u16 = (p) => (bytes[p] << 8) | bytes[p + 1];
    const u32 = (p) => ((bytes[p] << 24) >>> 0) + (bytes[p + 1] << 16) + (bytes[p + 2] << 8) + bytes[p + 3];
    const tag = (p) => String.fromCharCode(bytes[p], bytes[p + 1], bytes[p + 2], bytes[p + 3]);

    // 헤더 찾기 (RIFF로 감싼 .rmi 파일도 지원하려고 앞부분을 훑는다)
    let pos = -1;
    for (let i = 0; i + 14 <= n && i < 4096; i++) {
      if (bytes[i] === 0x4d && tag(i) === 'MThd') { pos = i; break; }
    }
    if (pos < 0) throw new Error('MIDI 파일이 아니에요. .mid 파일을 골라 주세요.');

    const headerLen = u32(pos + 4);
    const trackTotal = u16(pos + 10);
    const division = u16(pos + 12);
    pos += 8 + headerLen;

    let tpq = 480;
    let smpteSecPerTick = 0;
    if (division & 0x8000) {
      const fps = 256 - (division >> 8);
      const ticksPerFrame = division & 0xff;
      smpteSecPerTick = 1 / (fps * ticksPerFrame);
    } else {
      tpq = division || 480;
    }

    const tempos = [];
    const timeSigsRaw = []; // { tick, num, den }
    const keySigsRaw = []; // { tick, sf, mi }
    const raw = [];
    const pedalRaw = []; // { tick, down, channel } 서스테인 페달(CC64)
    let track = 0;

    function readTrack(p, end, trackIndex) {
      let tick = 0;
      let running = 0;
      const open = new Map();

      const readVar = () => {
        let v = 0;
        for (let i = 0; i < 4 && p < end; i++) {
          const b = bytes[p++];
          v = (v << 7) | (b & 0x7f);
          if (!(b & 0x80)) break;
        }
        return v;
      };

      while (p < end) {
        tick += readVar();
        if (p >= end) break;

        let status = bytes[p];
        if (status & 0x80) {
          p++;
        } else if (running) {
          status = running;
        } else {
          p++; // 손상된 데이터는 건너뛴다
          continue;
        }

        if (status === 0xff) {
          const type = bytes[p++];
          const len = readVar();
          if (type === 0x51 && len >= 3) {
            tempos.push({ tick, uspq: (bytes[p] << 16) | (bytes[p + 1] << 8) | bytes[p + 2] });
          } else if (type === 0x58 && len >= 2) {
            timeSigsRaw.push({ tick, num: bytes[p], den: Math.pow(2, bytes[p + 1]) });
          } else if (type === 0x59 && len >= 2) {
            keySigsRaw.push({ tick, sf: (bytes[p] << 24) >> 24, mi: bytes[p + 1] });
          }
          p += len;
          running = 0;
          if (type === 0x2f) break;
          continue;
        }
        if (status === 0xf0 || status === 0xf7) {
          p += readVar();
          running = 0;
          continue;
        }
        if (status > 0xf0) {
          running = 0;
          continue;
        }

        running = status;
        const type = status & 0xf0;
        const ch = status & 0x0f;
        const d1 = bytes[p++];
        const d2 = (type === 0xc0 || type === 0xd0) ? 0 : bytes[p++];
        if (d1 === undefined || d2 === undefined || p > end) break;

        if (type === 0xb0 && d1 === 64) {
          pedalRaw.push({ tick, down: d2 >= 64, channel: ch });
          continue;
        }
        const key = ch * 128 + d1;
        if (type === 0x90 && d2 > 0) {
          if (!open.has(key)) open.set(key, []);
          open.get(key).push({ tick, vel: d2 });
        } else if (type === 0x80 || type === 0x90) {
          const list = open.get(key);
          if (list && list.length) {
            const on = list.shift();
            raw.push({ track: trackIndex, channel: ch, pitch: d1, velocity: on.vel, startTick: on.tick, endTick: tick });
          }
        }
      }

      // 끝나지 않은 음은 트랙 끝에서 닫는다
      open.forEach((list, key) => {
        list.forEach((on) => {
          raw.push({
            track: trackIndex,
            channel: Math.floor(key / 128),
            pitch: key % 128,
            velocity: on.vel,
            startTick: on.tick,
            endTick: Math.max(tick, on.tick + tpq / 4),
          });
        });
      });
    }

    while (pos + 8 <= n && track < trackTotal) {
      const id = tag(pos);
      const len = u32(pos + 4);
      const start = pos + 8;
      const end = Math.min(start + len, n);
      pos = start + len;
      if (id !== 'MTrk') continue;
      readTrack(start, end, track);
      track++;
    }

    // 템포 지도: 틱 → 초
    tempos.sort((a, b) => a.tick - b.tick);
    const segs = [{ tick: 0, sec: 0, uspq: 500000 }];
    for (const t of tempos) {
      const last = segs[segs.length - 1];
      if (t.tick === last.tick) {
        last.uspq = t.uspq;
      } else {
        const sec = last.sec + (t.tick - last.tick) * last.uspq / 1e6 / tpq;
        segs.push({ tick: t.tick, sec, uspq: t.uspq });
      }
    }
    const toSec = smpteSecPerTick
      ? (tick) => tick * smpteSecPerTick
      : (tick) => {
        let lo = 0;
        let hi = segs.length - 1;
        while (lo < hi) {
          const mid = (lo + hi + 1) >> 1;
          if (segs[mid].tick <= tick) lo = mid; else hi = mid - 1;
        }
        const s = segs[lo];
        return s.sec + (tick - s.tick) * s.uspq / 1e6 / tpq;
      };

    const notes = raw
      .filter((r) => r.channel !== 9) // 10번 채널은 드럼이라 뺀다
      .map((r) => {
        const start = toSec(r.startTick);
        let end = toSec(r.endTick);
        if (end - start < 0.05) end = start + 0.05;
        return { pitch: r.pitch, start, end, velocity: r.velocity, track: r.track, channel: r.channel };
      })
      .sort((a, b) => a.start - b.start || a.pitch - b.pitch);

    const duration = notes.reduce((m, x) => Math.max(m, x.end), 0);

    // 페달 구간: 드럼을 뺀 모든 채널의 페달을 합쳐서 [시작, 끝] 목록으로 만든다
    const pedals = [];
    const downCount = new Map();
    let openAt = null;
    pedalRaw
      .filter((e) => e.channel !== 9)
      .sort((a, b) => a.tick - b.tick)
      .forEach((e) => {
        const was = downCount.get(e.channel) || false;
        if (was === e.down) return;
        downCount.set(e.channel, e.down);
        const anyDown = Array.from(downCount.values()).some(Boolean);
        if (anyDown && openAt === null) openAt = toSec(e.tick);
        else if (!anyDown && openAt !== null) {
          const end = toSec(e.tick);
          if (end > openAt) pedals.push({ start: openAt, end });
          openAt = null;
        }
      });
    if (openAt !== null) pedals.push({ start: openAt, end: Math.max(openAt + 0.1, duration) });

    // 악보 그리기용 박자 정보: 박(4분음표) ↔ 초 변환 구간, 박자표, 조표 (박 단위 위치)
    const dedupe = (list) => {
      const out = [];
      list.sort((a, b) => a.tick - b.tick).forEach((x) => {
        if (out.length && out[out.length - 1].tick === x.tick) out[out.length - 1] = x; else out.push(x);
      });
      return out;
    };
    const beats = smpteSecPerTick
      ? { segs: [{ beat: 0, sec: 0, spb: 0.5 }], timeSigs: [{ beat: 0, num: 4, den: 4 }], keySigs: [] }
      : {
        segs: segs.map((sg) => ({ beat: sg.tick / tpq, sec: sg.sec, spb: sg.uspq / 1e6 })),
        timeSigs: dedupe(timeSigsRaw).map((x) => ({ beat: x.tick / tpq, num: x.num, den: x.den })),
        keySigs: dedupe(keySigsRaw).map((x) => ({ beat: x.tick / tpq, sf: Math.max(-7, Math.min(7, x.sf)), mi: x.mi })),
      };
    if (!beats.timeSigs.length || beats.timeSigs[0].beat > 0) beats.timeSigs.unshift({ beat: 0, num: 4, den: 4 });

    return { notes, trackCount: track, duration, pedals, beats };
  }

  /*
   * 음표 목록 → 표준 MIDI 파일(형식 1).
   * 오른손(hand 'R')과 왼손(hand 'L')을 서로 다른 트랙에 넣어서, 다시 불러오면 손이 그대로 나뉜다.
   * meta = { bpm(4분음표 기준, 기본 120), timeSig: [분자, 분모], keySig: 조표(#이면 +, b이면 −) }
   */
  function writeMidi(notes, title, pedals, meta) {
    const TPQ = 480;
    const m = meta || {};
    const bpm = m.bpm || 120;
    const TICKS_PER_SEC = TPQ * bpm / 60;
    const uspq = Math.round(60e6 / bpm);
    const bytes = [];
    const push = (...b) => { for (const x of b) bytes.push(x & 0xff); };
    const u32 = (n) => push(n >>> 24, n >>> 16, n >>> 8, n);
    const vlq = (n) => {
      const out = [n & 0x7f];
      n >>>= 7;
      while (n) { out.unshift((n & 0x7f) | 0x80); n >>>= 7; }
      return out;
    };
    const text = (s) => Array.from(new TextEncoder().encode(s));

    function track(events) {
      const data = [];
      let last = 0;
      events.sort((a, b) => a.tick - b.tick || a.order - b.order);
      for (const e of events) {
        data.push(...vlq(e.tick - last), ...e.bytes);
        last = e.tick;
      }
      data.push(0, 0xff, 0x2f, 0);
      push(0x4d, 0x54, 0x72, 0x6b);
      u32(data.length);
      push(...data);
    }

    const parts = [['R', 0, '오른손'], ['L', 1, '왼손']]
      .map(([hand, ch, name]) => ({ ch, name, list: notes.filter((n) => (n.hand || 'R') === hand) }))
      .filter((p) => p.list.length);

    push(0x4d, 0x54, 0x68, 0x64);
    u32(6);
    push(0, 1, 0, parts.length + 1, TPQ >> 8, TPQ);

    const name = text(title || 'piano');
    track([
      { tick: 0, order: 0, bytes: [0xff, 0x03, ...vlq(name.length), ...name] },
      { tick: 0, order: 1, bytes: [0xff, 0x51, 3, (uspq >> 16) & 0xff, (uspq >> 8) & 0xff, uspq & 0xff] },
    ].concat(m.timeSig ? [{ tick: 0, order: 2, bytes: [0xff, 0x58, 4, m.timeSig[0], Math.round(Math.log2(m.timeSig[1])), 24, 8] }] : [])
      .concat(m.keySig !== undefined ? [{ tick: 0, order: 3, bytes: [0xff, 0x59, 2, m.keySig & 0xff, 0] }] : []));
    parts.forEach((p, pi) => {
      const nm = text(p.name);
      const ev = [{ tick: 0, order: 0, bytes: [0xff, 0x03, ...vlq(nm.length), ...nm] }];
      // 페달은 첫 트랙에 한 번만 넣는다
      if (pi === 0 && pedals) {
        pedals.forEach((pd) => {
          const a = Math.max(0, Math.round(pd.start * TICKS_PER_SEC));
          const b = Math.max(a + 1, Math.round(pd.end * TICKS_PER_SEC));
          ev.push({ tick: a, order: 1, bytes: [0xb0 | p.ch, 64, 127] });
          ev.push({ tick: b, order: 0, bytes: [0xb0 | p.ch, 64, 0] });
        });
      }
      for (const n of p.list) {
        const on = Math.max(0, Math.round(n.start * TICKS_PER_SEC));
        const off = Math.max(on + 1, Math.round(n.end * TICKS_PER_SEC));
        const vel = Math.max(1, Math.min(127, Math.round(n.velocity || 90)));
        ev.push({ tick: on, order: 2, bytes: [0x90 | p.ch, n.pitch, vel] });
        ev.push({ tick: off, order: 1, bytes: [0x80 | p.ch, n.pitch, 0] }); // 같은 틱이면 끄기를 먼저
      }
      track(ev);
    });
    return new Uint8Array(bytes);
  }

  global.parseMidi = parseMidi;
  global.writeMidi = writeMidi;
  if (typeof module !== 'undefined' && module.exports) module.exports = { parseMidi, writeMidi };
})(typeof window !== 'undefined' ? window : globalThis);
