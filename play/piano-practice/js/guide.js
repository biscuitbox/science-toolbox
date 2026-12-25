/*
 * 인트로 이야기 · 첫 접속 사용법 안내 · 건반 연결 도움말
 *
 *  - 처음 접속하면: 인트로 이야기 → 사용법 안내(건반 연결 → 화면 둘러보기) 순서로 보여 준다.
 *  - 한 번 본 뒤에는 도구 막대의 '❔ 도움말'에서 다시 볼 수 있다.
 *  - 주소 끝에 ?intro 를 붙이면 인트로를, ?tour 를 붙이면 사용법 안내를 바로 연다.
 *  - 이야기 문장은 아래 SCENES 의 text 만 고치면 바뀐다.
 */
(function () {
  'use strict';

  const STORE_KEY = 'piano-practice:guide:v1';
  const $ = (id) => document.getElementById(id);
  const app = () => window.pianoApp || {};
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function loadState() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch (e) { return {}; }
  }
  function saveState(patch) {
    const s = Object.assign(loadState(), patch);
    try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch (e) { /* 저장 불가 */ }
  }

  let mode = null; // 'intro' | 'tour' | null
  let tourStep = null;

  // ================================================================ 소리
  let soundOn = true;
  let timers = [];
  function clearMusic() {
    timers.forEach(clearTimeout);
    timers = [];
    const s = app().synth;
    if (s && s.ctx) s.allOff();
  }
  // notes: [시작(초), 음높이, 세기, 길이(초)]
  function playNotes(notes) {
    const s = app().synth;
    if (!s || !soundOn) return;
    notes.forEach(([at, p, v, d]) => {
      timers.push(setTimeout(() => {
        if (!soundOn || mode !== 'intro') return;
        s.noteOn(p, v);
        timers.push(setTimeout(() => s.noteOff(p, 0.8), d * 1000));
      }, at * 1000));
    });
  }

  // ================================================================ 그림 도구
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  const lerp = (a, b, k) => a + (b - a) * k;

  // 별은 한 번만 만든다
  const STARS = Array.from({ length: 90 }, (_, i) => ({
    x: (Math.sin(i * 91.7) * 0.5 + 0.5),
    y: (Math.sin(i * 37.3 + 1) * 0.5 + 0.5) * 0.62,
    r: 0.6 + ((i * 7) % 5) * 0.28,
    ph: i * 1.7,
  }));

  function sky(ctx, w, h, top, bottom) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  function stars(ctx, w, h, t, alpha, streak) {
    ctx.save();
    STARS.forEach((s) => {
      const tw = 0.55 + 0.45 * Math.sin(t * 1.6 + s.ph);
      ctx.globalAlpha = alpha * tw;
      ctx.fillStyle = '#fff8e0';
      if (streak > 0) {
        // 시간이 빨리 흐르는 느낌: 별이 원을 그리며 꼬리를 남긴다
        const cx = w * 0.5, cy = h * 0.95;
        const dx = s.x * w - cx, dy = s.y * h - cy;
        const R = Math.hypot(dx, dy), a0 = Math.atan2(dy, dx);
        ctx.strokeStyle = '#fff8e0';
        ctx.lineWidth = s.r;
        ctx.beginPath();
        ctx.arc(cx, cy, R, a0 - streak * 0.25, a0);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    ctx.restore();
  }

  function ground(ctx, w, h, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.86);
    ctx.quadraticCurveTo(w * 0.5, h * 0.82, w, h * 0.86);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.fill();
  }

  // 사람 실루엣. grow 0 = 소년, 1 = 어른
  function person(ctx, x, footY, unit, grow, color, facing) {
    const H = unit * lerp(1.0, 1.55, grow);
    const headR = H * lerp(0.14, 0.105, grow);
    const bodyW = H * lerp(0.26, 0.24, grow);
    ctx.save();
    ctx.fillStyle = color;
    // 다리
    const legH = H * lerp(0.3, 0.42, grow);
    rr(ctx, x - bodyW * 0.36, footY - legH, bodyW * 0.3, legH, bodyW * 0.12);
    ctx.fill();
    rr(ctx, x + bodyW * 0.06, footY - legH, bodyW * 0.3, legH, bodyW * 0.12);
    ctx.fill();
    // 몸
    const bodyH = H - legH - headR * 2.1;
    rr(ctx, x - bodyW / 2, footY - legH - bodyH, bodyW, bodyH + bodyW * 0.1, bodyW * 0.35);
    ctx.fill();
    // 머리
    ctx.beginPath();
    ctx.arc(x + (facing || 0) * headR * 0.12, footY - legH - bodyH - headR * 1.05, headR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return { headY: footY - legH - bodyH - headR * 1.05, chestY: footY - legH - bodyH * 0.6, H };
  }

  // 건반 그리기. lit: Map(흰건반 번호 → 색)
  function keys(ctx, x, y, w, h, nWhite, opts) {
    const o = opts || {};
    const kw = w / nWhite;
    for (let i = 0; i < nWhite; i++) {
      const c = o.lit && o.lit.get(i);
      if (o.paper) {
        if (c) { ctx.fillStyle = c; ctx.fillRect(x + i * kw + 2, y + 2, kw - 4, h - 4); }
        ctx.strokeStyle = 'rgba(60,60,80,.75)';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(x + i * kw, y, kw, h);
      } else {
        ctx.fillStyle = c || '#f4f1ea';
        rr(ctx, x + i * kw + 1, y, kw - 2, h, Math.min(4, kw * 0.15));
        ctx.fill();
      }
    }
    // 검은 건반 (도 레 _ 파 솔 라 _)
    for (let i = 0; i < nWhite - 1; i++) {
      const step = i % 7;
      if (step === 2 || step === 6) continue;
      const bx = x + (i + 1) * kw - kw * 0.3;
      if (o.paper) {
        ctx.fillStyle = 'rgba(60,60,80,.6)';
        ctx.fillRect(bx, y, kw * 0.6, h * 0.6);
      } else {
        ctx.fillStyle = '#16171c';
        rr(ctx, bx, y - 1, kw * 0.6, h * 0.62, 3);
        ctx.fill();
      }
    }
  }

  function noteGlyph(ctx, x, y, size, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.font = `${size}px "Segoe UI Symbol", "Apple Symbols", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('♪', x, y);
    ctx.restore();
  }

  // ================================================================ 장면
  // 6번째 장면에서 떨어지는 음표 = 실제로 들리는 멜로디 (직접 만든 짧은 선율)
  const FINAL_TUNE = [
    // [박, 음높이, 길이(박)]
    [0, 64, 1], [1, 67, 1], [2, 72, 2], [4, 71, 1], [5, 69, 1], [6, 67, 2],
    [8, 65, 1], [9, 64, 1], [10, 62, 1], [11, 67, 1], [12, 60, 4],
  ];
  const FINAL_BASS = [[0, 48, 4], [4, 45, 4], [8, 41, 2], [10, 43, 2], [12, 36, 4]];
  const BEAT = 0.5; // 초
  const FALL = 2.2; // 음표가 떨어지는 시간(초)
  const FINAL_LOW = 36, FINAL_WHITES = 29; // C2부터 흰 건반 29개 (C2~C6)
  const WHITE_STEPS = [0, 2, 4, 5, 7, 9, 11];
  function whiteIndex(p) {
    const oct = Math.floor((p - FINAL_LOW) / 12);
    const pc = (p - FINAL_LOW) % 12;
    const wi = WHITE_STEPS.indexOf(pc);
    return wi < 0 ? null : oct * 7 + wi;
  }

  const SCENES = [
    {
      text: '옛날, 피아노를 배우고 싶은 한 소년이 있었습니다.',
      music: [[0.4, 76, 34, 1.2], [1.2, 79, 30, 1.2], [2.0, 84, 30, 1.6], [3.4, 83, 28, 1.2], [4.2, 79, 26, 2]],
      draw(ctx, w, h, t) {
        sky(ctx, w, h, '#0b1230', '#23284a');
        stars(ctx, w, h, t, 0.9, 0);
        // 건물과 불 켜진 창문
        const bx = w * 0.56, bw = w * 0.34, by = h * 0.3;
        ctx.fillStyle = '#151a33';
        ctx.fillRect(bx, by, bw, h * 0.6);
        const wx = bx + bw * 0.16, wy = by + h * 0.12, ww = bw * 0.68, wh = h * 0.3;
        const glow = ctx.createRadialGradient(wx + ww / 2, wy + wh / 2, 10, wx + ww / 2, wy + wh / 2, ww);
        glow.addColorStop(0, 'rgba(255,200,110,.35)');
        glow.addColorStop(1, 'rgba(255,200,110,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(wx - ww * 0.5, wy - wh * 0.5, ww * 2, wh * 2);
        ctx.fillStyle = '#ffcf7a';
        ctx.fillRect(wx, wy, ww, wh);
        // 창문 속 업라이트 피아노
        ctx.fillStyle = '#3b2a1c';
        const px = wx + ww * 0.2, pw = ww * 0.6, ph = wh * 0.55;
        ctx.fillRect(px, wy + wh - ph, pw, ph);
        ctx.fillStyle = '#f4f1ea';
        ctx.fillRect(px - 4, wy + wh - ph * 0.45, pw + 8, ph * 0.12);
        ctx.strokeStyle = '#151a33';
        ctx.lineWidth = 3;
        ctx.strokeRect(wx, wy, ww, wh);
        ctx.beginPath(); ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh); ctx.stroke();
        // 창문에서 흘러나오는 음표
        for (let i = 0; i < 4; i++) {
          const k = ((t * 0.25 + i / 4) % 1);
          noteGlyph(ctx, wx - k * w * 0.25 + Math.sin(k * 8 + i) * 12, wy + wh * 0.3 - k * h * 0.2, 22 + i * 3, '#ffd98f', Math.sin(k * Math.PI) * 0.8);
        }
        ground(ctx, w, h, '#0a0e22');
        person(ctx, w * 0.3, h * 0.86, h * 0.26, 0, '#05070f', 1);
      },
    },
    {
      text: '소년은 공책에 건반을 그려 놓고, 소리 나지 않는 피아노를 손가락으로 두드려 보곤 했습니다.',
      music: [],
      draw(ctx, w, h, t) {
        sky(ctx, w, h, '#2a2238', '#40324a');
        // 책상 위 램프 빛
        const lg = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.45, w * 0.6);
        lg.addColorStop(0, 'rgba(255,214,150,.35)');
        lg.addColorStop(1, 'rgba(255,214,150,0)');
        ctx.fillStyle = lg;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#5a3d2b';
        ctx.fillRect(0, h * 0.7, w, h * 0.3);
        // 공책
        ctx.save();
        ctx.translate(w * 0.5, h * 0.5);
        ctx.rotate(-0.04);
        const pw = Math.min(w * 0.7, 820), ph = pw * 0.42;
        ctx.fillStyle = '#fbf6e8';
        ctx.shadowColor = 'rgba(0,0,0,.35)';
        ctx.shadowBlur = 24;
        ctx.fillRect(-pw / 2, -ph / 2, pw, ph);
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(120,150,200,.35)';
        ctx.lineWidth = 1;
        for (let y = -ph / 2 + 18; y < ph / 2; y += 18) {
          ctx.beginPath(); ctx.moveTo(-pw / 2, y); ctx.lineTo(pw / 2, y); ctx.stroke();
        }
        // 연필로 그린 건반: 도레미파솔파미레도 순서로 눌러 본다
        const seq = [0, 1, 2, 3, 4, 3, 2, 1, 0, 2, 4, 7];
        const k = Math.floor(t / 0.55) % seq.length;
        const lit = new Map([[seq[k], 'rgba(90,90,120,.25)']]);
        const kx = -pw * 0.42, ky = -ph * 0.28, kw = pw * 0.84, kh = ph * 0.6;
        keys(ctx, kx, ky, kw, kh, 14, { paper: true, lit });
        // 손끝
        const fx = kx + (seq[k] + 0.5) * (kw / 14);
        const press = Math.max(0, Math.sin(((t / 0.55) % 1) * Math.PI));
        ctx.fillStyle = 'rgba(232,190,160,.95)';
        ctx.beginPath();
        ctx.ellipse(fx, ky + kh * 0.75 - press * 6, kw / 14 * 0.32, kw / 14 * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      },
    },
    {
      text: "하지만 피아노를 배울 기회는 좀처럼 오지 않았고, 그 꿈은 늘 '언젠가'로 미뤄졌습니다.",
      music: [[0.3, 57, 40, 3], [0.3, 60, 34, 3], [0.3, 64, 34, 3], [3.2, 53, 36, 3], [3.2, 57, 30, 3], [3.2, 60, 30, 3]],
      draw(ctx, w, h, t) {
        sky(ctx, w, h, '#1c2236', '#3a3550');
        // 넘어가는 달력 종이
        for (let i = 0; i < 9; i++) {
          const k = ((t * 0.22 + i / 9) % 1);
          const x = w * (0.15 + ((i * 0.37) % 0.7)) + k * w * 0.25;
          const y = h * 0.1 + k * h * 0.75;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(Math.sin(k * 6 + i) * 0.6);
          ctx.globalAlpha = Math.sin(k * Math.PI) * 0.85;
          const s = 46 + (i % 3) * 10;
          ctx.fillStyle = '#efe8d8';
          ctx.fillRect(-s / 2, -s * 0.6, s, s * 1.2);
          ctx.fillStyle = '#c0504d';
          ctx.fillRect(-s / 2, -s * 0.6, s, s * 0.25);
          ctx.fillStyle = '#4a4a5a';
          ctx.font = `bold ${s * 0.42}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(String(((i * 7) % 28) + 1), 0, s * 0.3);
          ctx.restore();
        }
        // '언젠가'라고 쓴 쪽지
        ctx.save();
        ctx.globalAlpha = 0.25 + 0.15 * Math.sin(t);
        ctx.fillStyle = '#fbf6e8';
        ctx.font = `${Math.round(h * 0.09)}px "Gowun Batang", "Nanum Myeongjo", serif`;
        ctx.textAlign = 'center';
        ctx.fillText('언젠가…', w * 0.5, h * 0.55);
        ctx.restore();
        ground(ctx, w, h, '#151a2a');
        person(ctx, w * 0.5, h * 0.86, h * 0.26, 0.15, '#06080f', 0);
      },
    },
    {
      text: '긴 시간이 흘러 소년은 어른이 되었습니다. 그래도 마음속 피아노 소리는 사라지지 않았습니다.',
      music: [[0.2, 53, 40, 2.5], [0.2, 65, 34, 2.5], [0.2, 69, 30, 2.5], [2.6, 55, 40, 2.5], [2.6, 67, 32, 2.5], [2.6, 71, 30, 2.5], [5.0, 72, 36, 2]],
      draw(ctx, w, h, t) {
        const k = ease(t / 4.5);
        // 밤 → 새벽
        const top = `rgb(${lerp(11, 60, k) | 0},${lerp(18, 70, k) | 0},${lerp(48, 120, k) | 0})`;
        const bot = `rgb(${lerp(35, 240, k) | 0},${lerp(40, 160, k) | 0},${lerp(74, 110, k) | 0})`;
        sky(ctx, w, h, top, bot);
        stars(ctx, w, h, t, 0.8 * (1 - k), reduceMotion ? 0 : Math.min(3, t * 0.9) * (1 - k));
        ground(ctx, w, h, `rgb(${lerp(10, 40, k) | 0},${lerp(14, 34, k) | 0},${lerp(34, 50, k) | 0})`);
        const p = person(ctx, w * 0.5, h * 0.86, h * 0.26, k, '#070910', 0);
        // 가슴에서 빛나는 작은 음표
        const pulse = 0.6 + 0.4 * Math.sin(t * 2.4);
        const g = ctx.createRadialGradient(w * 0.5, p.chestY, 2, w * 0.5, p.chestY, 40 * pulse + 10);
        g.addColorStop(0, 'rgba(255,215,120,.9)');
        g.addColorStop(1, 'rgba(255,215,120,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(w * 0.5, p.chestY, 50, 0, Math.PI * 2); ctx.fill();
        noteGlyph(ctx, w * 0.5, p.chestY + 8, 26, '#fff3c4', 0.9);
      },
    },
    {
      text: "어느 날 그는 생각했습니다. '지금이라도 한 음씩 배우면 되지 않을까?'",
      music: [[0.6, 60, 70, 0.6], [1.3, 62, 70, 0.6], [2.0, 64, 74, 1.2], [3.4, 64, 60, 0.6], [4.0, 67, 66, 1.4]],
      draw(ctx, w, h, t) {
        sky(ctx, w, h, '#1d2540', '#2b3557');
        // 모니터와 건반
        const mw = Math.min(w * 0.56, 760), mh = mw * 0.42;
        const mx = w * 0.5 - mw / 2, my = h * 0.14;
        ctx.fillStyle = '#0c0f18';
        rr(ctx, mx - 8, my - 8, mw + 16, mh + 16, 10);
        ctx.fill();
        ctx.fillStyle = '#121626';
        ctx.fillRect(mx, my, mw, mh);
        // 화면 속 떨어지는 막대
        for (let i = 0; i < 6; i++) {
          const kk = ((t * 0.35 + i / 6) % 1);
          ctx.fillStyle = i % 2 ? '#4f9dff' : '#ffa23a';
          rr(ctx, mx + mw * (0.18 + i * 0.12), my + kk * mh - 30, mw * 0.06, 30, 5);
          ctx.globalAlpha = 1;
          ctx.fill();
        }
        const kx = w * 0.5 - mw * 0.55, ky = my + mh + h * 0.08, kw = mw * 1.1, kh = h * 0.12;
        ctx.fillStyle = '#20232c';
        rr(ctx, kx - 14, ky - 18, kw + 28, kh + 26, 10);
        ctx.fill();
        const lit = new Map();
        const seq = [0, 1, 2, 2, 4];
        const idx = Math.floor((t - 0.6) / 0.7);
        if (t > 0.6 && idx < seq.length) lit.set(seq[idx] + 14, '#7cc4ff');
        keys(ctx, kx, ky, kw, kh, 28, { lit });
      },
    },
    {
      text: '그래서 직접 만들었습니다. 그 시절의 자신처럼 피아노를 꿈꾸는 누군가를 위한 연습 프로그램을.',
      final: true,
      draw(ctx, w, h, t) {
        sky(ctx, w, h, '#101528', '#1f2a4a');
        stars(ctx, w, h, t, 0.35, 0);
        const kh = Math.min(h * 0.17, 150);
        const ky = h * 0.6 - kh;
        const kx = w * 0.04, kw = w * 0.92;
        const kwid = kw / FINAL_WHITES;
        const lit = new Map();
        const all = FINAL_TUNE.map((n) => [n, '#ffa23a']).concat(FINAL_BASS.map((n) => [n, '#4f9dff']));
        const now = t - FALL; // 건반에 닿는 시각 기준
        all.forEach(([[beat, p, len], color]) => {
          const wi = whiteIndex(p);
          if (wi === null) return;
          const start = beat * BEAT, end = start + len * BEAT;
          // 막대: 아랫면이 start 시각에 건반에 닿는다
          const yBottom = ky - (start - now) / FALL * (ky - h * 0.05);
          const yTop = ky - (end - now) / FALL * (ky - h * 0.05);
          if (yBottom < 0 || yTop > ky) {
            if (now >= start && now < end) lit.set(wi, color);
            return;
          }
          ctx.fillStyle = color;
          ctx.shadowColor = color;
          ctx.shadowBlur = 14;
          rr(ctx, kx + wi * kwid + 3, Math.max(0, yTop), kwid - 6, Math.min(ky, yBottom) - Math.max(0, yTop), 6);
          ctx.fill();
          ctx.shadowBlur = 0;
          if (now >= start && now < end) lit.set(wi, color);
        });
        // 건반 위 빛줄기
        lit.forEach((color, wi) => {
          const g = ctx.createLinearGradient(0, ky - 120, 0, ky);
          g.addColorStop(0, 'rgba(255,255,255,0)');
          g.addColorStop(1, color);
          ctx.globalAlpha = 0.45;
          ctx.fillStyle = g;
          ctx.fillRect(kx + wi * kwid, ky - 120, kwid, 120);
          ctx.globalAlpha = 1;
        });
        ctx.fillStyle = '#20232c';
        ctx.fillRect(kx - 10, ky - 8, kw + 20, kh + 16);
        keys(ctx, kx, ky, kw, kh, FINAL_WHITES, { lit });
      },
    },
  ];

  function finalMusic() {
    const n = [];
    FINAL_TUNE.forEach(([b, p, l]) => n.push([FALL + b * BEAT, p, 80, l * BEAT]));
    FINAL_BASS.forEach(([b, p, l]) => n.push([FALL + b * BEAT, p, 62, l * BEAT]));
    return n;
  }
  const FINAL_LEN = FALL + 16 * BEAT + 0.8;

  // ================================================================ 인트로 화면
  const intro = document.createElement('div');
  intro.id = 'introOverlay';
  intro.hidden = true;
  intro.setAttribute('role', 'dialog');
  intro.setAttribute('aria-modal', 'true');
  intro.setAttribute('aria-label', '처음 이야기');
  intro.innerHTML = `
    <canvas class="intro-canvas" aria-hidden="true"></canvas>
    <div class="intro-start">
      <p class="intro-kicker">어느 소년의 오래된 꿈에서 시작된</p>
      <h1>피아노 연습</h1>
      <div class="intro-actions">
        <button class="primary big" data-act="begin">▶ 이야기 보기</button>
        <button data-act="skip-all">건너뛰기</button>
      </div>
      <p class="intro-note">🔊 소리가 나요 · 약 40초</p>
    </div>
    <div class="intro-story" hidden>
      <p class="intro-line" aria-live="polite"></p>
      <p class="intro-hint">화면을 누르면 다음으로 넘어가요</p>
    </div>
    <div class="intro-end" hidden>
      <p class="intro-kicker">한 음씩, 천천히.</p>
      <h2>이제 당신의 첫 곡을 시작해 볼까요?</h2>
      <div class="intro-actions">
        <button class="primary big" data-act="to-tour">사용법 알아보기</button>
        <button class="lesson" data-act="to-lesson">🎓 피아노가 처음이에요 (레슨)</button>
        <button data-act="to-app">바로 연습하기</button>
      </div>
    </div>
    <div class="intro-bar" hidden>
      <div class="intro-dots"></div>
      <button data-act="sound" title="소리 켜기/끄기">🔊</button>
      <button data-act="skip">건너뛰기 ⏭</button>
    </div>`;
  document.body.appendChild(intro);

  const cv = intro.querySelector('.intro-canvas');
  const cx = cv.getContext('2d');
  const lineEl = intro.querySelector('.intro-line');
  const dotsEl = intro.querySelector('.intro-dots');
  dotsEl.innerHTML = SCENES.map(() => '<i></i>').join('');

  let scene = -1, sceneStart = 0, typed = 0, holdUntil = 0, phase = 'start', raf = 0, lastT = 0;

  function resizeIntro() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(cv.clientWidth * dpr);
    cv.height = Math.round(cv.clientHeight * dpr);
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function showIntro() {
    closeTour();
    if (app().state && app().state.playing && app().stop) app().stop();
    mode = 'intro';
    phase = 'start';
    intro.hidden = false;
    intro.querySelector('.intro-start').hidden = false;
    intro.querySelector('.intro-story').hidden = true;
    intro.querySelector('.intro-end').hidden = true;
    intro.querySelector('.intro-bar').hidden = true;
    scene = 0;
    sceneStart = performance.now();
    resizeIntro();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(introFrame);
    intro.querySelector('[data-act="begin"]').focus();
  }

  function goScene(i) {
    clearMusic();
    scene = i;
    sceneStart = performance.now();
    typed = 0;
    holdUntil = 0;
    lineEl.textContent = '';
    dotsEl.querySelectorAll('i').forEach((d, k) => d.classList.toggle('on', k <= i));
    const sc = SCENES[i];
    playNotes(sc.final ? finalMusic() : sc.music);
  }

  function beginStory() {
    const s = app().synth;
    if (s) s.ensure(); // 사용자가 누른 순간에 소리 장치를 깨운다
    phase = 'story';
    intro.querySelector('.intro-start').hidden = true;
    intro.querySelector('.intro-story').hidden = false;
    intro.querySelector('.intro-bar').hidden = false;
    goScene(0);
  }

  function showEnd() {
    phase = 'end';
    saveState({ introSeen: true });
    intro.querySelector('.intro-story').hidden = true;
    intro.querySelector('.intro-bar').hidden = true;
    intro.querySelector('.intro-end').hidden = false;
    const tourBtn = intro.querySelector('[data-act="to-tour"]');
    tourBtn.focus();
  }

  function advance() {
    if (phase !== 'story') return;
    const text = SCENES[scene].text;
    if (typed < text.length) { typed = text.length; lineEl.textContent = text; return; }
    if (scene < SCENES.length - 1) goScene(scene + 1);
    else { clearMusic(); showEnd(); }
  }

  function closeIntro(next) {
    clearMusic();
    cancelAnimationFrame(raf);
    intro.hidden = true;
    mode = null;
    // '바로 연습하기'를 고르면 다음 접속 때 사용법 안내를 다시 띄우지 않는다 (❔에서 언제든 볼 수 있음)
    saveState(next === 'tour' ? { introSeen: true } : { introSeen: true, tourDone: true });
    if (next === 'tour') startTour();
  }

  function introFrame(now) {
    if (intro.hidden) return;
    raf = requestAnimationFrame(introFrame);
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    const t = (now - sceneStart) / 1000;
    const sc = SCENES[phase === 'start' ? 0 : phase === 'end' ? SCENES.length - 1 : scene];
    cx.save();
    sc.draw(cx, w, h, phase === 'end' ? t + FINAL_LEN : t);
    cx.restore();
    if (phase === 'start' || phase === 'end') {
      cx.fillStyle = 'rgba(8,10,20,.55)';
      cx.fillRect(0, 0, w, h);
    }
    // 장면 바뀔 때 살짝 어두웠다 밝아지기
    if (phase === 'story' && t < 0.6) {
      cx.fillStyle = `rgba(5,6,12,${1 - t / 0.6})`;
      cx.fillRect(0, 0, w, h);
    }
    if (phase !== 'story') return;
    // 한 글자씩 나오는 글
    const text = sc.text;
    if (typed < text.length) {
      const want = Math.floor((t - 0.5) / 0.055);
      if (want > typed) { typed = Math.min(text.length, want); lineEl.textContent = text.slice(0, typed); }
      if (typed >= text.length) holdUntil = 0;
    }
    if (typed >= text.length && !holdUntil) {
      const minEnd = sc.final ? FINAL_LEN : 0;
      holdUntil = Math.max(now + 3200, sceneStart + minEnd * 1000);
    }
    if (holdUntil && now >= holdUntil) {
      if (scene < SCENES.length - 1) goScene(scene + 1);
      else { clearMusic(); showEnd(); }
    }
    lastT = t;
  }

  intro.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]');
    if (act) {
      e.stopPropagation();
      const a = act.dataset.act;
      if (a === 'begin') beginStory();
      else if (a === 'skip-all') closeIntro(loadState().tourDone ? null : 'tour');
      else if (a === 'skip') { clearMusic(); showEnd(); }
      else if (a === 'sound') {
        soundOn = !soundOn;
        act.textContent = soundOn ? '🔊' : '🔇';
        if (!soundOn) clearMusic();
      }
      else if (a === 'to-tour') closeIntro('tour');
      else if (a === 'to-lesson') { closeIntro(null); window.PianoLesson.openMap(); }
      else if (a === 'to-app') closeIntro(null);
      return;
    }
    if (phase === 'story') advance();
  });

  window.addEventListener('resize', () => { if (!intro.hidden) resizeIntro(); });

  // ================================================================ 건반 연결 안내 (튜토리얼 첫 단계·도움말에서 같이 씀)
  const CONNECT_HTML = `
    <div class="connect">
      <svg class="connect-fig" viewBox="0 0 520 120" aria-hidden="true">
        <rect x="8" y="52" width="190" height="44" rx="6" fill="#2a2e3b" stroke="#55607a"/>
        ${Array.from({ length: 14 }, (_, i) => `<rect x="${16 + i * 12.6}" y="60" width="11" height="30" rx="2" fill="#f4f1ea"/>`).join('')}
        <rect x="150" y="40" width="40" height="10" rx="3" fill="#55607a"/>
        <text x="103" y="114" fill="#9aa3b8" font-size="13" text-anchor="middle">디지털 피아노 · 키보드</text>
        <path d="M190 45 C 260 10, 300 110, 360 70" fill="none" stroke="#ffa23a" stroke-width="4" stroke-dasharray="8 6"/>
        <text x="275" y="28" fill="#ffa23a" font-size="13" text-anchor="middle">USB 케이블</text>
        <rect x="360" y="18" width="130" height="76" rx="6" fill="#1a1d26" stroke="#55607a"/>
        <rect x="370" y="28" width="110" height="56" rx="3" fill="#232a44"/>
        <text x="425" y="61" fill="#4f9dff" font-size="13" text-anchor="middle">컴퓨터</text>
        <text x="425" y="114" fill="#9aa3b8" font-size="13" text-anchor="middle">크롬 · 엣지</text>
      </svg>
      <ol class="connect-steps">
        <li><b>건반 뒤쪽 단자를 확인해요.</b> <code>USB TO HOST</code> 또는 <code>USB</code>라고 적힌 단자가 있으면 USB 케이블 하나로 연결해요. 프린터에 쓰는 네모난 USB-B 단자가 가장 흔하고, USB-C인 건반도 있어요. 둥근 5핀 <code>MIDI OUT</code> 단자만 있다면 'USB MIDI 인터페이스 케이블'이 따로 필요해요.</li>
        <li><b>건반 전원을 켜고, 케이블로 컴퓨터와 연결해요.</b> USB 허브보다 컴퓨터 본체 단자에 바로 꽂는 게 안정적이에요.</li>
        <li><b>건반에 맞는 드라이버를 설치해요.</b> 요즘 건반은 꽂기만 하면 Windows가 알아서 잡는 경우가 많아요. 그래도 인식되지 않거나 소리가 끊기면, 건반 제조사 홈페이지의 <b>지원 · 다운로드</b> 메뉴에서 <b>모델명 + USB 드라이버</b>를 찾아 설치하세요. 예를 들어 야마하는 'Yamaha USB-MIDI Driver'나 'Yamaha Steinberg USB Driver', 롤랜드는 모델별 드라이버를 제공해요. 설치한 뒤에는 브라우저를 껐다가 다시 열어 주세요.</li>
        <li><b>크롬이나 엣지로 이 페이지를 열어요.</b> 처음 연결하면 'MIDI 장치 사용'을 물어보니 <b>허용</b>을 눌러 주세요. 사파리와 아이패드에서는 건반 연결이 되지 않아요.</li>
      </ol>
      <div class="connect-live">
        <span class="connect-state">확인 중…</span>
        <button data-act="rescan">🔄 다시 찾기</button>
      </div>
      <details class="connect-trouble">
        <summary>그래도 안 될 때</summary>
        <ul>
          <li>건반 전원이 켜져 있는지, 케이블이 <b>충전 전용</b>이 아닌지 확인하세요.</li>
          <li>Synthesia, DAW 같은 <b>다른 음악 프로그램을 닫아 주세요.</b> Windows에서는 한 번에 한 프로그램만 건반을 쓸 수 있는 경우가 많아요 (최신 Windows 11은 개선되는 중이에요).</li>
          <li>주소창 왼쪽 아이콘(자물쇠) → 사이트 설정에서 <b>MIDI 장치</b>가 '허용'인지 확인하세요.</li>
          <li>다른 USB 단자에 꽂아 보고, 컴퓨터를 다시 시작해 보세요.</li>
          <li>건반이 없어도 괜찮아요. 화면 건반을 누르거나 컴퓨터 키보드 <kbd>A</kbd>~<kbd>K</kbd>로 칠 수 있어요.</li>
        </ul>
      </details>
    </div>`;

  function midiStateText() {
    const st = $('midiStatus');
    if (!navigator.requestMIDIAccess) return { ok: false, text: '⚠ 이 브라우저는 건반 연결을 지원하지 않아요. 크롬이나 엣지에서 열어 주세요.' };
    const n = app().state ? app().state.midiInputCount || 0 : 0;
    if (n > 0) return { ok: true, text: st ? st.textContent : '🎹 건반 연결됨' };
    return { ok: false, text: '아직 연결된 건반이 보이지 않아요.' };
  }

  let liveTimer = 0;
  function bindLive(root) {
    clearInterval(liveTimer);
    const el = root.querySelector('.connect-state');
    if (!el) return;
    const upd = () => {
      if (!document.body.contains(el)) { clearInterval(liveTimer); return; }
      const s = midiStateText();
      el.textContent = (s.ok ? '✅ ' : '⏳ ') + s.text;
      el.classList.toggle('ok', s.ok);
    };
    upd();
    liveTimer = setInterval(upd, 600);
    const btn = root.querySelector('[data-act="rescan"]');
    if (btn) btn.onclick = () => {
      const a = app();
      if (a.state && a.state.midiAccess) a.refreshMidi(); else if (a.initMidi) a.initMidi();
      upd();
    };
  }

  // ================================================================ 사용법 안내 (화면 둘러보기)
  function keyboardRect() {
    const stage = $('stage');
    const r = stage.getBoundingClientRect();
    const kh = Math.max(36, Math.round(r.height * ((app().settings && app().settings.keyHeight) || 16) / 100));
    return { left: r.left, top: r.bottom - kh, width: r.width, height: kh };
  }
  const groupOf = (id) => () => { const el = $(id); return el && el.closest('.group'); };

  const TOUR = [
    {
      title: '반가워요! 1분이면 사용법을 알 수 있어요',
      body: '먼저 <b>디지털 피아노(키보드)를 컴퓨터에 연결</b>하는 방법부터 볼게요. 건반이 없어도 화면 건반과 컴퓨터 키보드로 해 볼 수 있어요.',
      center: true,
    },
    { title: '건반 연결하기', body: CONNECT_HTML, center: true, wide: true, live: true },
    {
      target: () => $('midiStatus'),
      title: '연결 상태',
      body: "여기에 건반 연결 상태가 나와요. <b>'🎹 건반 연결됨'</b>이 보이면 성공이에요. 나중에 연결이 안 되면 이 글자를 눌러 연결 방법을 다시 볼 수 있어요.",
    },
    {
      target: () => $('studentSelect'),
      title: '누가 연습하나요?',
      body: '연습하는 사람을 고르면 정확도와 연습 시간이 기록돼요. <b>손님</b>으로 두면 기록하지 않아요. 학생 추가는 이 목록에서 할 수 있어요.',
    },
    {
      target: () => $('lessonBtn'),
      title: '피아노가 처음이라면 레슨부터',
      body: '<b>🎓 레슨</b>을 누르면 앉는 자세와 손가락 번호부터 양손 연주까지 13개 레벨을 차례로 배워요. 레벨마다 시험을 보고, 통과하면 다음 레벨이 열려요.',
    },
    {
      target: groupOf('songSelect'),
      title: '곡 고르기',
      body: '기본 연습곡과 공유 곡 중에서 골라요. 갖고 있는 MIDI 파일(.mid)은 <b>📂 열기</b>를 누르거나 화면에 끌어다 놓으면 돼요.',
    },
    {
      target: () => $('recBtn'),
      title: '선생님 시범 녹음',
      body: '<b>⏺ 녹음</b>을 누르고 건반으로 연주한 뒤 <b>⏹ 녹음 끝</b>을 누르면 그 연주가 곡이 돼요. 이 PC에 저장해서 학생들이 기다리기 모드로 따라 칠 수 있고, MIDI 파일로 내려받아 공유 곡에 올릴 수도 있어요.',
    },
    {
      target: () => $('modeSeg'),
      title: '연습 방식',
      body: '<b>듣기</b>: 먼저 곡을 들어 봐요.<br><b>기다리기</b>: 맞는 건반을 칠 때까지 음악이 기다려 줘요. 처음엔 이걸로!<br><b>따라치기</b>: 음악이 멈추지 않고 흘러가요. 박자에 맞춰 쳐 봐요.<br><b>박자 게임</b>: 아무 건반이나 박자에 맞춰 치면 곡이 연주돼요. 콤보와 점수로 리듬 감각을 길러요.',
    },
    {
      target: () => $('handSeg'),
      title: '연습할 손',
      body: '한 손씩 연습하면 훨씬 쉬워요. 고르지 않은 손은 프로그램이 대신 쳐 줘요.',
    },
    {
      target: groupOf('slowerBtn'),
      title: '속도',
      body: '어려우면 <b>−</b>를 눌러 천천히 연습하세요. 익숙해지면 조금씩 올려요.',
    },
    {
      target: groupOf('loopABtn'),
      title: '어려운 부분만 반복',
      body: '반복하고 싶은 곳의 처음에서 <b>A</b>, 끝에서 <b>B</b>를 누르면 그 구간만 계속 연습해요.',
    },
    {
      target: () => $('playBtn'),
      title: '시작',
      body: '<b>▶ 시작</b>(또는 <kbd>스페이스바</kbd>)을 누르면 음표가 위에서 떨어져요. 음표가 아래 건반에 닿을 때 그 건반을 치면 돼요.',
    },
    {
      target: keyboardRect,
      title: '건반을 하나 눌러 볼까요?',
      body: '연결한 건반이나 화면 건반, 컴퓨터 키보드 <kbd>A</kbd>~<kbd>K</kbd> 중 아무거나 눌러 보세요.',
      waitNote: true,
      allowKeys: true,
    },
    {
      target: () => $('staffBtn'),
      title: '악보 보기 · 페달',
      body: '<b>🎼</b>(또는 <kbd>N</kbd>)을 누르면 위쪽에 마디가 나뉜 악보가 펼쳐지고, 지금 칠 음표가 빨갛게 바뀌어요. 한 번 더 누르면 악보만 크게 보여요. 마디를 누르면 그 마디로 이동해요.<br>건반의 <b>서스테인 페달</b>을 밟으면 화면에 \'페달\' 표시가 나오고, 곡에 페달이 있으면 왼쪽 끝 초록 띠로 보여 줘요. 건반이 없으면 <kbd>Shift</kbd>가 페달이에요.',
    },
    {
      target: () => $('recordsBtn'),
      title: '연습 기록 · 칭찬 도장',
      body: '학생별 연습 횟수, 정확도, 곡별 최고 기록을 볼 수 있어요. <b>연습 달력</b>에는 하루 목표 시간을 채운 날마다 \'참 잘했어요\' 도장이 찍히고, 며칠 연속 연습했는지도 보여 줘요.',
    },
    {
      target: () => $('settingsBtn'),
      title: '설정 · 전자칠판 맞춤',
      body: '건반 수(88·61건반 등), 음 이름 표시, 소리를 바꿀 수 있어요. <b>전자칠판 맞춤</b>에서 화면 속 건반 폭을 실제 건반에 맞추면 음표가 진짜 건반 바로 위로 떨어져요.',
    },
    {
      target: () => $('helpBtn'),
      title: '다 됐어요! 🎉',
      body: '사용법, 건반 연결 방법, 처음 이야기는 언제든 오른쪽 위 <b>❔</b>(도움말) 버튼에서 다시 볼 수 있어요. 즐겁게 연습하세요!',
      last: true,
    },
  ];

  const spot = document.createElement('div');
  spot.id = 'tourSpot';
  spot.hidden = true;
  const tip = document.createElement('div');
  tip.id = 'tourTip';
  tip.hidden = true;
  tip.setAttribute('role', 'dialog');
  tip.setAttribute('aria-modal', 'false');
  tip.setAttribute('aria-labelledby', 'tourTitle');
  document.body.appendChild(spot);
  document.body.appendChild(tip);

  function onNote() {
    const st = TOUR[tourStep];
    if (!st || !st.waitNote || tip.dataset.done) return;
    tip.dataset.done = '1';
    const ok = tip.querySelector('.tour-ok');
    if (ok) ok.hidden = false;
    setTimeout(() => { if (TOUR[tourStep] === st) showStep(tourStep + 1); }, 1300);
  }
  window.addEventListener('piano:note', onNote);

  function startTour(at) {
    closeIntro && !intro.hidden && closeIntro(null);
    // 열려 있는 창은 닫고 시작
    const sp = $('settingsPanel'); if (sp) sp.hidden = true;
    mode = 'tour';
    showStep(at || 0);
  }

  function showStep(i) {
    if (i >= TOUR.length) { finishTour(); return; }
    tourStep = i;
    const st = TOUR[i];
    delete tip.dataset.done;
    tip.className = st.wide ? 'wide' : '';
    tip.innerHTML = `
      <div class="tour-count">${i + 1} / ${TOUR.length}</div>
      <h3 id="tourTitle">${st.title}</h3>
      <div class="tour-body">${st.body}</div>
      ${st.waitNote ? '<p class="tour-ok" hidden>✅ 좋아요! 소리가 들렸나요?</p>' : ''}
      <div class="tour-actions">
        ${i > 0 ? '<button data-t="prev">◀ 이전</button>' : '<span></span>'}
        <span class="tour-gap"></span>
        ${st.last ? '' : '<button data-t="end" class="ghost">그만 보기</button>'}
        <button data-t="next" class="primary">${st.last ? '시작하기' : st.waitNote ? '건너뛰기 ▶' : i === 0 ? '좋아요 ▶' : '다음 ▶'}</button>
      </div>`;
    tip.hidden = false;
    if (st.live) bindLive(tip); else clearInterval(liveTimer);
    place();
    const nb = tip.querySelector('[data-t="next"]');
    if (nb && !st.waitNote) nb.focus({ preventScroll: true });
  }

  function place() {
    if (mode !== 'tour' || tourStep === null) return;
    const st = TOUR[tourStep];
    const vw = window.innerWidth, vh = window.innerHeight;
    let r = null;
    if (st.target) {
      const el = st.target();
      if (el) r = el.getBoundingClientRect ? el.getBoundingClientRect() : el;
      if (r && (!r.width || !r.height)) r = null;
    }
    tip.style.maxHeight = '';
    if (!r) {
      spot.hidden = false;
      spot.className = 'full';
      spot.style.cssText = '';
      tip.style.left = Math.max(12, (vw - tip.offsetWidth) / 2) + 'px';
      tip.style.top = Math.max(12, (vh - tip.offsetHeight) / 2) + 'px';
      return;
    }
    const pad = 6;
    spot.hidden = false;
    spot.className = '';
    const sl = Math.max(2, r.left - pad), st2 = Math.max(2, r.top - pad);
    const sr = Math.min(vw - 2, r.left + r.width + pad), sb = Math.min(vh - 2, r.top + r.height + pad);
    spot.style.left = sl + 'px';
    spot.style.top = st2 + 'px';
    spot.style.width = sr - sl + 'px';
    spot.style.height = sb - st2 + 'px';
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    let left = r.left + r.width / 2 - tw / 2;
    left = Math.max(12, Math.min(vw - tw - 12, left));
    let top;
    if (r.top + r.height + pad + 14 + th < vh) top = r.top + r.height + pad + 14;
    else if (r.top - pad - 14 - th > 0) top = r.top - pad - 14 - th;
    else top = Math.max(12, (vh - th) / 2);
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
  }

  function closeTour() {
    clearInterval(liveTimer);
    tip.hidden = true;
    spot.hidden = true;
    tourStep = null;
    if (mode === 'tour') mode = null;
  }
  function finishTour() {
    saveState({ tourDone: true });
    closeTour();
  }

  tip.addEventListener('click', (e) => {
    const b = e.target.closest('[data-t]');
    if (!b) return;
    if (b.dataset.t === 'next') showStep(tourStep + 1);
    else if (b.dataset.t === 'prev') showStep(Math.max(0, tourStep - 1));
    else if (b.dataset.t === 'end') finishTour();
  });
  window.addEventListener('resize', place);

  // ================================================================ 건반 연결 도움말 (따로 열기)
  const connectModal = document.createElement('div');
  connectModal.id = 'connectModal';
  connectModal.className = 'modal';
  connectModal.hidden = true;
  connectModal.innerHTML = `
    <div class="modal-box connect-box" role="dialog" aria-modal="true" aria-labelledby="connectTitle">
      <div class="modal-head">
        <h2 id="connectTitle">🎹 건반 연결 방법</h2>
        <button data-act="close" aria-label="닫기">✕</button>
      </div>
      <div class="connect-scroll">${CONNECT_HTML}</div>
    </div>`;
  document.body.appendChild(connectModal);
  function openConnect() {
    closeTour();
    connectModal.hidden = false;
    mode = 'connect';
    bindLive(connectModal);
    connectModal.querySelector('[data-act="close"]').focus();
  }
  function closeConnect() {
    connectModal.hidden = true;
    clearInterval(liveTimer);
    if (mode === 'connect') mode = null;
  }
  connectModal.addEventListener('click', (e) => {
    if (e.target === connectModal || e.target.closest('[data-act="close"]')) closeConnect();
  });

  // ================================================================ 도움말 메뉴
  const menu = document.createElement('div');
  menu.id = 'helpMenu';
  menu.hidden = true;
  menu.innerHTML = `
    <button data-h="tour">🧭 사용법 둘러보기</button>
    <button data-h="lesson">🎓 초보자 레슨</button>
    <button data-h="connect">🎹 건반 연결 방법</button>
    <button data-h="intro">📖 처음 이야기 다시 보기</button>`;
  document.body.appendChild(menu);

  const helpBtn = $('helpBtn');
  if (helpBtn) {
    helpBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!menu.hidden) { menu.hidden = true; return; }
      const r = helpBtn.getBoundingClientRect();
      menu.hidden = false;
      menu.style.top = r.bottom + 6 + 'px';
      menu.style.left = Math.max(8, Math.min(window.innerWidth - menu.offsetWidth - 8, r.right - menu.offsetWidth)) + 'px';
    });
  }
  menu.addEventListener('click', (e) => {
    const b = e.target.closest('[data-h]');
    if (!b) return;
    menu.hidden = true;
    if (b.dataset.h === 'tour') startTour(0);
    else if (b.dataset.h === 'lesson') window.PianoLesson.openMap();
    else if (b.dataset.h === 'connect') openConnect();
    else if (b.dataset.h === 'intro') showIntro();
  });
  document.addEventListener('click', (e) => { if (!menu.hidden && !menu.contains(e.target)) menu.hidden = true; });

  // 상태 표시줄의 '건반 없음' 글자를 누르면 연결 방법 열기
  const ms = $('midiStatus');
  if (ms) {
    ms.title = '눌러서 건반 연결 방법 보기';
    ms.style.cursor = 'pointer';
    ms.addEventListener('click', openConnect);
  }

  // ================================================================ 키보드
  window.addEventListener('keydown', (e) => {
    if (mode === 'intro' && !intro.hidden) {
      if ((e.code === 'Space' || e.code === 'Enter') && e.target.closest && e.target.closest('button')) return;
      if (e.code === 'Escape') { e.preventDefault(); if (phase === 'story') { clearMusic(); showEnd(); } else closeIntro(null); }
      else if ((e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowRight') && phase === 'story') { e.preventDefault(); advance(); }
    } else if (mode === 'tour' && e.code === 'Escape') {
      finishTour();
    } else if (mode === 'connect' && e.code === 'Escape') {
      closeConnect();
    }
  }, true);

  // ================================================================ 시작
  const st = loadState();
  const q = new URLSearchParams(location.search);
  if (q.has('tour')) startTour(0);
  else if (q.has('intro') || !st.introSeen) showIntro();
  else if (!st.tourDone) startTour(0);

  window.PianoGuide = {
    isOpen: () => mode !== null,
    blocksKeys(e) {
      if (mode === null) return false;
      if (mode === 'tour') {
        if (!(TOUR[tourStep] && TOUR[tourStep].allowKeys)) return true;
        // 건반 눌러 보기 단계: 음 내는 키만 통과 (스페이스 등으로 곡이 시작되지 않게)
        return !!(e && /^(Space|Home|End|ArrowLeft|ArrowRight|Escape)$/.test(e.code));
      }
      return true;
    },
    showIntro,
    startTour,
    openConnect,
  };
})();
