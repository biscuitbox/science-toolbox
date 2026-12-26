// 모험 그림: 몬스터, 배경, 모자, 옷 색, 각도기 조각, 타격 효과. 그림 파일 없이 캔버스로만 그린다.
//
// 몬스터 좌표: 키 = 100, 바닥 가운데 = (0, 0), 위쪽이 음수, 왼쪽(모험가 쪽)을 본다.
// 모양은 SVG 경로 글자로 적고(한 번만 해석), 움직임은 옮기기·돌리기·늘이기로만 만든다.

const INK = '#15272F', SHADOW = '#5F7682', WHITE = '#FFFDF6', RAD = Math.PI / 180, TAU = Math.PI * 2;
const paths = new Map();
const path = d => { if (!paths.has(d)) paths.set(d, new Path2D(d)); return paths.get(d); };
const wave = (t, speed = 1, shift = 0) => Math.sin(t * speed * TAU + shift);

/** 몬스터 붓. 실루엣(shadow)일 때는 겉모양만 한 색으로 칠하고 안쪽 무늬와 얼굴은 건너뛴다 */
function pen(ctx, t, mood, size) {
  const dark = mood === 'shadow', lw = Math.max(3, 170 / size);
  const p = {
    t, mood, dark, ctx,
    /** 겉모양: 칠하고 굵은 외곽선 */
    s(d, fill, w = lw) {
      const q = typeof d === 'string' ? path(d) : d;
      ctx.fillStyle = dark ? SHADOW : fill; ctx.fill(q);
      ctx.strokeStyle = dark ? SHADOW : INK; ctx.lineWidth = w; ctx.stroke(q);
    },
    /** 안쪽 면과 안쪽 선 */
    f(d, fill) { if (!dark) { ctx.fillStyle = fill; ctx.fill(path(d)); } },
    l(d, color = INK, w = lw * 0.8) { if (!dark) { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(path(d)); } },
    /** 팔다리: 외곽선이 있는 굵은 선 */
    limb(d, color, w) {
      ctx.strokeStyle = dark ? SHADOW : INK; ctx.lineWidth = w + lw * 2; ctx.stroke(path(d));
      if (!dark) { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(path(d)); }
    },
    o(x, y, r, fill, ry = r) { const q = new Path2D(); q.ellipse(x, y, r, ry, 0, 0, TAU); p.s(q, fill); },
    at(x, y, turn, fn, sx = 1, sy = sx) { ctx.save(); ctx.translate(x, y); ctx.rotate(turn); ctx.scale(sx, sy); fn(); ctx.restore(); },
    /** 얼굴. r: 눈 크기, gap: 두 눈 사이 반, lid: 졸린 정도 0~1, skin: 눈꺼풀 색, mouth: [x, y, 너비, 'smile'|'flat'|'frown'|'open'] */
    face(x, y, r, gap, { lid = 0, skin = WHITE, mouth, brow } = {}) {
      if (dark) return;
      ctx.strokeStyle = INK; ctx.lineWidth = Math.max(lw * 0.8, r * 0.26);
      const curve = (x0, y0, w, h) => { ctx.beginPath(); ctx.moveTo(x0 - w, y0); ctx.quadraticCurveTo(x0, y0 + h * 2, x0 + w, y0); ctx.stroke(); };
      const blink = mood === 'idle' && (t + x * 0.07) % 3.9 < 0.13;
      for (const side of [-1, 1]) {
        const ex = x + gap * side;
        if (mood === 'sleep' || blink) { curve(ex, y, r * 0.95, r * 0.42); continue; }
        if (mood === 'hurt') { ctx.beginPath(); ctx.moveTo(ex + side * r * 0.8, y - r * 0.75); ctx.lineTo(ex - side * r * 0.7, y); ctx.lineTo(ex + side * r * 0.8, y + r * 0.75); ctx.stroke(); continue; }
        const angry = mood === 'attack', half = angry ? 0.3 : lid;
        ctx.fillStyle = WHITE; ctx.beginPath(); ctx.arc(ex, y, r, 0, TAU); ctx.fill();
        ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(ex - r * (angry ? 0.3 : 0.22 + 0.12 * wave(t, 0.17)), y + r * (0.08 + half * 0.35), r * 0.52, 0, TAU); ctx.fill();
        ctx.fillStyle = WHITE; ctx.beginPath(); ctx.arc(ex - r * 0.42, y - r * 0.1 + r * half * 0.35, r * 0.16, 0, TAU); ctx.fill();
        if (half) { const a = Math.asin(half * 2 - 1), tilt = angry ? side * -0.42 : 0; ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(ex, y, r, Math.PI - a + tilt, TAU + a + tilt); ctx.closePath(); ctx.fill(); ctx.stroke(); }
        ctx.beginPath(); ctx.arc(ex, y, r, 0, TAU); ctx.stroke();
        if (brow && !angry) { ctx.beginPath(); ctx.moveTo(ex - r, y - r * 1.45 - brow * side * r); ctx.lineTo(ex + r, y - r * 1.45 + brow * side * r); ctx.stroke(); }
      }
      if (!mouth) return;
      const [mx, my, mw, kind] = mouth;
      if (mood === 'sleep') curve(mx, my - 1, mw * 0.5, mw * 0.16);
      else if (mood === 'hurt') { ctx.beginPath(); ctx.moveTo(mx - mw * 0.6, my); ctx.lineTo(mx - mw * 0.2, my - 3); ctx.lineTo(mx + mw * 0.2, my + 2); ctx.lineTo(mx + mw * 0.6, my - 2); ctx.stroke(); }
      else if (mood === 'attack' || kind === 'open') { ctx.fillStyle = '#5A2233'; ctx.beginPath(); ctx.ellipse(mx, my + 1, mw * 0.62, mw * 0.42, 0, 0, TAU); ctx.fill(); ctx.stroke(); }
      else curve(mx, my, mw * 0.7, { smile: mw * 0.28, flat: 0, frown: -mw * 0.25 }[kind] ?? 0);
    },
  };
  return p;
}

/** 톱니처럼 반복되는 경로를 짧게 적는다 */
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
const TICKS = (r0, r1, from = 0, to = 180, step = 10) => repeat(Math.round((to - from) / step) + 1, i => {
  const a = (from + i * step) * RAD, k = (from + i * step) % 30 ? 0.55 : 1, e = r0 + (r1 - r0) * k;
  return `M${(-Math.cos(a) * r0).toFixed(2)},${(-Math.sin(a) * r0).toFixed(2)}L${(-Math.cos(a) * e).toFixed(2)},${(-Math.sin(a) * e).toFixed(2)}`;
});

const DRAW = {
  // 이불말이: 옆으로 누운 이불 두루마리. 말린 끝에서 얼굴이 내다본다
  roll(p) {
    p.at(-12 + wave(p.t, 0.3) * 4, 0, wave(p.t, 0.3) * 0.05, () => {
      for (const y of [-58, -36]) p.at(60, y, wave(p.t, 0.35, y) * 0.12, () => p.s('M-8,-7 L10,-8 Q12,-20 20,-16 Q26,-4 21,8 L-8,7 Z', '#FFF0DC'));   // 삐져나온 두 발
      p.s('M10,-16 Q52,-22 66,-12 Q76,-5 88,-12 L92,-2 Q78,4 62,0 L10,0 Z', '#F3C7CC'); p.l('M72,-7 L74,-1 M81,-8 L83,-1', '#B9596B', 2.6);
      p.s('M-18,-92 L44,-86 Q64,-76 64,-46 Q64,-14 44,-5 L-18,-2 Z', '#E58C99');
      p.f('M10,-88 L26,-86 Q42,-46 26,-5 L10,-4 Q28,-46 10,-88 Z', '#F9E3DD');
      p.l('M46,-84 Q62,-46 46,-7', '#B9596B');
      p.o(-18, -47, 43, '#F9E3DD', 45);
      p.l('M22,-60 Q16,-86 -16,-85 Q-52,-82 -54,-46 Q-52,-14 -20,-12 Q12,-14 13,-46 Q10,-74 -18,-74', '#E58C99', 6);
      p.s('M-18,-72 Q-42,-70 -42,-46 Q-40,-22 -18,-22 Q4,-24 4,-48 Q2,-70 -18,-72 Z', '#FFF0DC');
      p.l('M-22,-71 Q-26,-62 -20,-60 M-14,-71 Q-12,-64 -16,-61', INK);
      p.face(-20, -47, 7.5, 10.5, { lid: 0.42, skin: '#F6D3BE', mouth: [-20, -33, 9, 'smile'] });
    });
  },
  // 하품구름: 떠다니는 구름. 입이 커졌다 작아졌다 한다
  yawn(p) {
    const low = p.mood === 'sleep', gape = low ? 0.25 : 0.72 + 0.28 * wave(p.t, 0.22);
    p.at(0, low ? 6 : -4 + wave(p.t, 0.35) * 3, 0, () => {
      p.s('M34,-22 Q50,-12 46,0 Q34,-2 24,-14 Z', '#BFD3EE');
      p.s('M-34,-16 Q-62,-18 -60,-42 Q-58,-60 -40,-62 Q-38,-88 -12,-90 Q6,-104 24,-86 Q46,-88 48,-64 Q66,-56 62,-36 Q58,-16 36,-16 Q20,-6 4,-12 Q-16,-4 -34,-16 Z', '#DCE9F8');
      p.f('M-34,-19 Q-56,-20 -57,-40 Q-40,-26 -10,-26 Q30,-24 59,-42 Q56,-19 36,-19 Q20,-9 4,-15 Q-16,-7 -34,-19 Z', '#B5CBEA');
      p.face(-4, -62, 8.5, 20, { lid: 0.6, skin: '#B5CBEA', brow: 0.25 });
      if (p.dark) return;
      if (low) p.l('M-12,-38 Q-4,-32 4,-38');
      else p.at(-4, -36, 0, () => { p.s('M0,-15 C15,-15 17,15 0,15 C-17,15 -15,-15 0,-15 Z', '#6E3147'); p.f('M-9,8 Q0,-2 9,8 Q0,16 -9,8 Z', '#EE8C93'); }, 1.05, gape);
      if (!low) p.s('M29,-56 Q36,-46 29,-43 Q22,-46 29,-56 Z', '#6FC3EC', 2);
    });
  },
  // 늦잠대장: 베개 몸통에 긴 잠모자, 옆구리에 꺼진 자명종
  pillow(p) {
    p.s('M-32,-4 Q-34,-14 -20,-14 L-6,-12 L-6,0 L-30,0 Z', '#4C78B8'); p.s('M6,0 L6,-12 L22,-14 Q38,-14 34,0 Z', '#4C78B8');
    p.s('M-40,-58 Q-68,-40 -58,2 L-34,-6 L34,-6 L60,2 Q70,-40 40,-58 Z', '#6B4C9A');
    p.s('M-52,-78 Q-44,-70 0,-73 Q44,-70 52,-78 Q58,-72 50,-62 Q44,-40 50,-18 Q58,-8 52,-3 Q44,-10 0,-8 Q-44,-10 -52,-3 Q-58,-8 -50,-18 Q-44,-40 -50,-62 Q-58,-72 -52,-78 Z', '#FFF3DE');
    p.f('M-43,-22 Q0,-15 43,-22 L46,-12 Q0,-10 -46,-12 Z', '#F2B9A6');
    p.l('M-49,-73 L-42,-65 M49,-73 L42,-65', '#C98E6B');
    p.at(-6, -71, wave(p.t, 0.25) * 0.03, () => {
      p.s('M-30,2 Q-28,-34 4,-34 Q38,-36 54,-22 Q68,-10 62,10 Q50,-12 30,2 Z', '#5B8FD6');
      p.f('M-9,-30 Q4,-34 15,-32 L15,-2 L-10,-2 Z', '#F9E3A8'); p.s('M-34,-2 Q0,-10 34,-2 Q38,6 33,9 Q0,1 -33,9 Q-38,4 -34,-2 Z', '#FFF9EC');
      p.at(62, 11, wave(p.t, 0.5) * 0.3, () => p.o(0, 4, 9, '#F9E3A8'));
    }, 0.84);
    p.face(-4, -47, 8.5, 16, { lid: 0.62, skin: '#F2CDB0', brow: 0.2 });
    p.s('M-4,-34 Q-14,-40 -24,-30 Q-12,-24 -4,-31 Q4,-24 16,-30 Q6,-40 -4,-34 Z', '#8C5A3C');
    if (p.mood === 'attack') p.s('M-12,-26 Q-4,-14 4,-26 Z', '#6E3147');
    p.at(-46, -30, p.mood === 'attack' ? 0.5 : wave(p.t, 0.3) * 0.06, () => {   // 끈 자명종
      p.limb('M2,-2 Q-8,2 -14,6', '#FFF3DE', 8);
      p.o(-22, -9, 5, '#F2B632'); p.o(-8, -9, 5, '#F2B632'); p.o(-15, 4, 13, '#E2574C'); p.f('M-15,-5 A9,9 0 1 1 -15.1,-5 Z', WHITE); p.l('M-15,-2 L-15,4 L-19,6', INK, 2.4);
    });
    p.limb('M46,-34 Q56,-28 48,-20', '#FFF3DE', 8);
  },
  // 거북목이: 앞으로 길게 나온 목, 코앞의 화면
  turtle(p) {
    const out = wave(p.t, 0.28) * 2 + (p.mood === 'attack' ? -6 : p.mood === 'sleep' ? 6 : 0);
    p.limb('M12,-14 L10,-5', '#7FB069', 13); p.limb('M46,-14 L48,-5', '#7FB069', 13);
    p.s('M58,-20 Q72,-18 74,-8 Q62,-8 54,-14 Z', '#7FB069');
    p.at(out, 0, 0, () => {
      p.limb('M12,-32 C-6,-30 -4,-68 -28,-70', '#7FB069', 15);
      p.s('M-22,-92 Q-50,-96 -58,-76 Q-62,-56 -40,-52 Q-20,-50 -14,-68 Q-10,-86 -22,-92 Z', '#93C47D');
      p.face(-37, -75, 7.8, 9.6, { lid: 0.2, skin: '#6A9A56', mouth: [-44, -60, 8, 'smile'] });
    });
    p.s('M-10,-22 Q-10,-78 30,-80 Q66,-78 68,-22 Q30,-10 -10,-22 Z', '#C9803F');
    p.l('M12,-28 L18,-52 L42,-52 L48,-28 M18,-52 L10,-66 M42,-52 L52,-66 M4,-40 L14,-38 M46,-38 L62,-40', '#7E4A1E');
    p.s('M-13,-24 Q30,-8 71,-24 Q72,-12 60,-11 Q30,-4 0,-11 Q-15,-13 -13,-24 Z', '#F0D49A');
    p.limb('M2,-14 Q-20,-10 -40,-22', '#7FB069', 10);
    p.at(-50, -26, -0.32, () => { p.s('M-6,-17 L6,-17 Q8,-17 8,-15 L8,13 Q8,15 6,15 L-6,15 Q-8,15 -8,13 L-8,-15 Q-8,-17 -6,-17 Z', '#2C424D'); p.f('M-5,-13 L5,-13 L5,9 L-5,9 Z', '#A6E6FF'); });
  },
  // 구부정나무: 갈고리처럼 굽은 줄기와 늘어진 가지
  stump(p) {
    const sway = wave(p.t, 0.2) * 0.03;
    p.s('M-8,-12 Q-20,-2 -34,0 L46,0 Q34,-4 30,-14 Z', '#7A5230');
    p.at(12, 0, sway, () => {
      p.limb('M20,-54 Q40,-54 46,-34', '#8E6239', 6); p.at(34, -34, sway * 4, () => p.s('M12,-4 Q24,8 12,22 Q0,8 12,-4 Z', '#8FB74A'));
      p.s('M-22,-4 Q-10,-30 -12,-44 Q-14,-60 -34,-56 L-50,-50 Q-64,-60 -56,-74 Q-34,-96 -6,-88 Q24,-78 24,-40 Q22,-14 32,-4 Q6,4 -22,-4 Z', '#A9753F');
      p.f('M10,-72 Q22,-58 20,-36 Q19,-14 26,-5 L12,-2 Q10,-20 11,-40 Q13,-58 10,-72 Z', '#7F5429');
      p.l('M-2,-20 Q2,-28 1,-38 M4,-8 Q6,-14 6,-20', '#6B4420');
      p.at(-54, -62, sway * 5 - 0.1, () => {
        p.s('M4,-14 Q-10,-20 -12,-6 Q-26,-2 -18,10 Q-22,24 -8,24 Q2,34 10,22 Q22,16 14,4 Q18,-10 4,-14 Z', '#8FB74A');
        p.l('M-8,2 Q-2,6 -4,14 M4,-4 Q8,2 6,10', '#55782A');
      });
      p.s('M-6,-88 Q-14,-104 2,-102 Q10,-96 -6,-88 Z', '#8FB74A');
      p.face(-14, -68, 7.5, 11, { lid: 0.45, skin: '#7F5429', brow: 0.4, mouth: [-14, -55, 8, 'frown'] });
    });
  },
  // 의자대왕: 등받이가 얼굴, 팔걸이가 주먹, 방석이 무릎
  throne(p) {
    p.limb('M-36,-22 L-40,-5', '#A8702C', 7); p.limb('M36,-22 L40,-5', '#A8702C', 7); p.limb('M-22,-22 L-23,-8', '#7F5220', 6); p.limb('M22,-22 L23,-8', '#7F5220', 6);
    p.s('M-34,-22 L-38,-78 L-46,-94 L-24,-86 L-14,-99 L0,-88 L14,-99 L24,-86 L46,-94 L38,-78 L34,-22 Z', '#D9A036');
    p.o(-14, -97, 3.4, '#6FD0F2'); p.o(14, -97, 3.4, '#6FD0F2'); p.o(-45, -93, 3.4, '#E2574C'); p.o(45, -93, 3.4, '#E2574C');
    p.s('M-27,-34 L-29,-72 Q0,-86 29,-72 L27,-34 Z', '#B83A4B');
    p.l('M-22,-42 L-22,-41 M22,-42 L22,-41 M-24,-68 L-24,-67 M24,-68 L24,-67', '#F3C46A', 4);
    p.face(0, -61, 8, 12.5, { lid: 0.3, skin: '#8C2538', brow: -0.3, mouth: [0, -45, 13, 'flat'] });
    p.s('M-34,-36 Q0,-42 34,-36 Q42,-30 38,-20 L-38,-20 Q-42,-30 -34,-36 Z', '#D9566A'); p.l('M-32,-28 Q0,-33 32,-28', '#F3A3AC');
    const up = p.mood === 'attack' ? -10 : wave(p.t, 0.4) * 1.5;
    for (const side of [-1, 1]) p.at(0, up * (side < 0 ? 1 : 0.5), 0, () => { p.limb('M36,-52 Q52,-54 51,-40 L41,-25', '#A8702C', 7); p.s('M42,-60 Q58,-64 61,-52 Q62,-42 51,-42 Q40,-42 40,-51 Q39,-58 42,-60 Z', '#F0C25C'); p.l('M50,-56 L50,-50 M55,-55 L55,-49', '#8A5A16', 2.4); }, side, 1);
  },
  // 삐걱나사: 뾰족한 끝으로 선 나사못. 나사산이 돌아 올라간다
  screw(p) {
    const turn = (p.mood === 'sleep' ? 0 : p.t * 0.5) % 1;
    p.at(0, 0, wave(p.t, 0.45) * (p.mood === 'sleep' ? 0.01 : 0.07), () => {
      p.s('M-15,-54 L15,-54 L13,-18 L0,0 L-13,-18 Z', '#B9C4C9');
      for (let i = 0; i < 4; i++) p.at(0, -49 + (i + (p.dark ? 0.4 : turn)) * 10.5, -0.16, () => p.s('M-21,-3 Q0,2 21,-3 Q23,1 20,3.5 Q0,7 -20,3.5 Q-23,1 -21,-3 Z', '#DDE4E6'), 1 - i * 0.13, 1);
      p.s('M-40,-58 Q-44,-90 -14,-96 L-9,-96 L-9,-86 L9,-86 L9,-96 L14,-96 Q44,-90 40,-58 Q36,-51 0,-51 Q-36,-51 -40,-58 Z', '#D08A4E');
      p.f('M18,-91 Q40,-84 37,-60 Q34,-54 14,-54 Q30,-66 18,-91 Z', '#A9622F'); p.f('M-32,-84 Q-24,-92 -18,-88 Q-20,-78 -30,-76 Z', '#F0C08A');
      p.face(-3, -71, 8.5, 13.5, { skin: '#A9622F', brow: -0.35, mouth: [-3, -58, 9, 'flat'] });
      p.l('M26,-66 L31,-63 L27,-59 L32,-56', '#6E3A16', 2.4);
    });
  },
  // 굳은돌: 각진 바위에 이끼 모자, 짧은 발
  rock(p) {
    p.s('M-34,0 L-32,-10 L-12,-10 L-10,0 Z', '#7C8790'); p.s('M12,0 L14,-10 L34,-10 L38,0 Z', '#7C8790');
    p.s('M-50,-8 L-60,-36 L-46,-70 L-16,-92 L24,-88 L52,-62 L60,-26 L46,-6 Z', '#A9B4BB');
    p.f('M24,-86 L50,-61 L58,-26 L45,-8 L18,-8 L34,-34 L20,-60 Z', '#828F98'); p.f('M-44,-68 L-17,-88 L-10,-80 L-34,-60 Z', '#CBD4D8');
    p.s('M-24,-86 L-16,-93 L24,-89 L42,-73 Q36,-62 28,-70 Q22,-60 12,-72 Q4,-64 -4,-75 Q-16,-70 -24,-86 Z', '#7DA34E');
    p.at(4, -90, wave(p.t, 0.3) * 0.12, () => { p.limb('M0,0 L1,-8', '#7DA34E', 2); p.s('M1,-8 Q-12,-10 -10,-16 Q0,-16 1,-8 Z M1,-8 Q12,-12 12,-16 Q2,-16 1,-8 Z', '#A9CB62', 2.4); });
    p.face(-9, -46, 9, 17, { lid: 0.5, skin: '#8B979F', mouth: [-9, -26, 14, 'flat'] });
    p.l('M44,-48 L34,-42 L38,-32 L30,-24 M-54,-34 L-44,-30 L-46,-22', '#4F5C65');
  },
  // 뻣뻣골렘: 관절 없이 네모난 돌을 쌓은 거인. 두 팔이 막대처럼 뻗어 있다
  golem(p) {
    const stiff = p.mood === 'attack' ? -0.22 : p.mood === 'sleep' ? 0.55 : wave(p.t, 0.2) * 0.03;
    p.s('M-32,0 L-32,-28 L-6,-28 L-6,0 Z', '#7F7599'); p.s('M6,0 L6,-28 L32,-28 L32,0 Z', '#7F7599');
    for (const side of [-1, 1]) p.at(30 * side, -62, stiff * side, () => { p.s('M0,-10 L24,-10 L24,8 L0,8 Z', '#8F85AB'); p.s('M22,-17 L46,-15 L46,16 L22,14 Z', '#ADA3C6'); p.l('M30,-1 L46,0 M30,7 L46,8', '#5F567A', 2.4); }, side, 1);
    p.s('M-40,-74 L40,-74 L34,-24 L-34,-24 Z', '#ADA3C6'); p.f('M18,-72 L38,-72 L32,-26 L14,-26 Z', '#8F85AB');
    p.s('M-22,-100 L22,-100 L24,-72 L-24,-72 Z', '#BFB6D4'); p.f('M10,-98 L20,-98 L22,-74 L10,-74 Z', '#9C92B8');
    p.s('M-26,-101 L-8,-101 L-10,-94 L-26,-92 Z', '#7DA34E'); p.s('M22,-75 L41,-75 L39,-62 L30,-66 L24,-62 Z', '#7DA34E');
    p.l('M-24,-52 L-14,-46 L-18,-36 L-10,-30 M-34,-66 L-24,-66', '#5F567A');
    if (!p.dark) p.at(4, -36, 0, () => { p.l('M-14,0 A14,14 0 0 1 14,0 Z', '#F2D16B', 3.2); p.l(TICKS(14, 9, 30, 150, 30), '#F2D16B', 2.4); });   // 움직이지 않는 0도 바늘
    p.face(-1, -86, 6.5, 10, { lid: 0.32, skin: '#7F7599', mouth: [-1, -76.5, 11, 'flat'] });
  },
  // 모래소파: 모래에 반쯤 잠긴 푹신한 소파
  sofa(p) {
    p.s('M-46,-14 L-46,-80 Q-44,-96 -24,-94 Q0,-98 24,-94 Q44,-96 46,-80 L46,-14 Z', '#E9A95B');
    p.l('M0,-94 L0,-84 M-22,-85 L-22,-84 M22,-85 L22,-84', '#A8661F', 4);
    p.face(0, -66, 9.5, 16, { lid: 0.35, skin: '#C98436', mouth: [0, -48, 15, 'smile'] });
    p.at(0, wave(p.t, 0.4), 0, () => { p.s('M-42,-36 Q-20,-42 0,-36 L0,-14 L-42,-14 Z', '#F6C98A'); p.s('M0,-36 Q20,-42 42,-36 L42,-14 L0,-14 Z', '#F6C98A'); });
    for (const side of [-1, 1]) p.at(0, p.mood === 'attack' ? -5 : 0, 0, () => { p.s('M40,-8 L40,-46 Q40,-58 52,-58 Q65,-58 65,-46 L62,-8 Z', '#D8893A'); p.o(52.5, -46, 6, '#F6C98A'); }, side, 1);
    p.s('M-74,0 Q-70,-12 -54,-14 Q-44,-24 -28,-15 Q-8,-22 8,-14 Q26,-26 44,-15 Q66,-16 74,0 Z', '#F3DDA6');
    p.l('M-52,-5 Q-42,-9 -32,-5 M10,-5 Q22,-10 34,-5', '#C9A55E', 2.6);
    if (!p.dark && p.mood !== 'sleep') for (let i = 0; i < 3; i++) { const k = (p.t * 0.6 + i / 3) % 1; p.at(-52 + i * 5, -52 + k * 38, 0, () => p.f('M-2,0 A2,2 0 1 0 2,0 A2,2 0 1 0 -2,0 Z', '#F3DDA6')); }
  },
  // 리모컨게: 리모컨 몸통, 눈자루, 두 집게와 여섯 다리
  remote(p) {
    const step = wave(p.t, 1.1) * (p.mood === 'sleep' ? 0 : 0.1), snap = p.mood === 'attack' ? 0.5 : 0.16 + 0.12 * wave(p.t, 0.8);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) p.at(18 * side, -26 + i * 6, (i % 2 ? step : -step), () => p.limb(['M0,0 L26,-6 L34,18', 'M0,0 L20,2 L25,17', 'M0,0 L12,3 L14,12'][i], '#D9503F', 4.5), side, 1);
      p.at(20 * side, -50, wave(p.t, 0.5, side) * 0.08, () => {
        p.limb('M0,0 Q20,6 28,-10', '#D9503F', 6);
        p.at(31, -20, 0.1, () => { p.at(0, 0, -snap, () => p.s('M-4,8 Q-20,-4 -8,-24 Q-4,-12 2,-4 L4,6 Z', '#EE6B55')); p.at(0, 0, snap, () => p.s('M4,9 Q24,-2 12,-26 Q8,-12 0,-3 L-4,6 Z', '#EE6B55')); });
      }, side, 1);
      p.limb(side < 0 ? 'M-9,-76 L-12,-88' : 'M9,-76 L12,-88', '#D9503F', 4.5);
    }
    p.s('M-17,-80 L17,-80 Q24,-80 24,-73 L22,-12 Q22,-5 15,-5 L-15,-5 Q-22,-5 -22,-12 L-24,-73 Q-24,-80 -17,-80 Z', '#36505D');
    p.f('M-15,-75 L15,-75 Q18,-75 18,-72 L18,-60 L-18,-60 L-18,-72 Q-18,-75 -15,-75 Z', '#26394A');
    for (let i = 0; i < 9; i++) p.at(-11 + (i % 3) * 11, -36 + Math.floor(i / 3) * 10, 0, () => p.f('M-3.6,-2.8 L3.6,-2.8 L3.6,2.8 L-3.6,2.8 Z', i === Math.floor(p.t * 2) % 9 ? '#FFF3B8' : ['#F2B632', '#DDE4E6', '#6FD0F2'][i % 3]));
    p.f('M0,-55 A5.5,5.5 0 1 1 -0.1,-55 Z', '#EE6B55');
    p.o(-12, -91, 8.5, '#EE6B55'); p.o(12, -91, 8.5, '#EE6B55');
    p.face(0, -91, 8.5, 12, { skin: '#EE6B55', mouth: p.mood === 'attack' && [0, -68, 11, 'open'] });
    if (!p.dark && p.mood !== 'attack') p.l(p.mood === 'sleep' ? 'M-5,-68 Q0,-64 5,-68' : 'M-8,-69 Q0,-62 8,-69', '#F4F7F5', 2.8);
  },
  // 소파고래: 등에 등받이와 방석이 달린 고래. 모래 물결 위에 뜬다
  whale(p) {
    const swim = p.mood === 'sleep' ? 0.3 : 1;
    p.at(-9, wave(p.t, 0.25) * 1.5, wave(p.t, 0.25, 1) * 0.02 * swim, () => {
      p.at(69, -27, 0.03 + wave(p.t, 0.4) * 0.1 * swim, () => p.s('M-16,14 Q2,8 6,-18 Q-10,-24 -12,-42 Q6,-44 12,-30 Q20,-44 36,-38 Q34,-20 18,-14 Q18,14 -8,26 Z', '#3D8C93'));
      p.s('M-6,-62 L-4,-88 Q-2,-98 10,-97 L42,-94 Q54,-92 53,-80 L50,-46 Z', '#D9774A'); p.l('M24,-95 L23,-66 M10,-84 L10,-83 M38,-82 L38,-81', '#8F421E', 3.4);
      p.s('M-80,-32 Q-78,-66 -40,-70 Q0,-74 34,-58 Q56,-48 66,-28 Q56,-4 14,-2 L-44,-2 Q-78,-4 -80,-32 Z', '#58B0B2');
      p.f('M-77,-26 Q-40,-14 2,-20 Q30,-22 42,-10 Q30,-4 14,-4 L-44,-4 Q-72,-6 -77,-26 Z', '#F6E7C8'); p.l('M-54,-17 L-50,-5 M-34,-15 L-32,-4 M-14,-16 L-13,-4 M6,-17 L6,-4', '#B99C68', 2.6);
      p.s('M-14,-66 Q8,-76 30,-66 Q38,-60 30,-54 Q6,-60 -14,-55 Q-22,-60 -14,-66 Z', '#F2A071');
      p.s('M34,-52 Q32,-70 46,-70 Q60,-68 57,-52 Q54,-40 44,-41 Q36,-42 34,-52 Z', '#D9774A'); p.o(46, -57, 5, '#F2A071');
      p.l('M8,-44 L8,-43 M26,-38 L26,-37 M8,-30 L8,-29', '#2B6F75', 4);
      p.at(-12, -22, wave(p.t, 0.4, 2) * 0.12 + (p.mood === 'attack' ? -0.6 : 0), () => p.s('M-4,-4 Q14,-8 26,6 Q18,18 2,12 Q-6,6 -4,-4 Z', '#3D8C93'));
      p.face(-50, -44, 8, 14, { lid: 0.4, skin: '#3D8C93', mouth: [-56, -27, 16, 'smile'] });
      if (p.mood !== 'sleep') p.at(-32, -70, 0, () => p.s('M-3,0 Q-4,-14 -14,-16 Q-16,-24 -8,-24 Q-2,-30 4,-24 Q14,-26 13,-17 Q5,-14 3,0 Z', '#F3DDA6'), 1, 0.85 + 0.15 * wave(p.t, 0.7));
    });
    p.s('M-94,0 Q-84,-10 -70,-7 Q-56,-15 -40,-6 Q-22,-13 -6,-6 Q12,-14 28,-6 Q46,-14 62,-7 Q80,-12 92,0 Z', '#F3DDA6');
  },
  // 계단도깨비: 계단 위에 버티고 앉은 도깨비와 혹 달린 방망이
  goblin(p) {
    p.s('M-58,0 L-58,-14 L-36,-14 L-36,-28 L-14,-28 L-14,-42 L44,-42 L44,0 Z', '#9FB0BC'); p.l('M-36,-14 L-36,0 M-14,-28 L-14,0 M-58,-7 L-36,-7 M-14,-21 L44,-21 M16,-42 L16,-21 M4,-21 L4,0 M28,-21 L28,0', '#667985', 2.6);
    p.at(50, -46, p.mood === 'attack' ? 0.85 : 0.5 + wave(p.t, 0.3) * 0.05, () => { p.s('M-4,6 L-10,-42 Q0,-56 10,-42 L4,6 Z', '#C08A45'); p.o(1, -42, 2.2, '#F2D16B'); p.o(-4, -32, 2.2, '#F2D16B'); p.o(4, -24, 2.2, '#F2D16B'); p.o(-3, -16, 2.2, '#F2D16B'); });
    p.limb('M4,-46 Q-8,-46 -12,-36 M24,-46 Q34,-46 34,-30', '#D95B3B', 9);
    p.s('M-14,-46 Q-14,-66 14,-66 Q42,-66 42,-46 Q14,-38 -14,-46 Z', '#F2B632'); p.l('M-2,-62 L-5,-46 M14,-64 L14,-44 M30,-62 L33,-46', '#9C5A12', 3.4);
    p.limb('M36,-56 Q50,-56 48,-46', '#D95B3B', 7); p.limb('M-8,-56 Q-20,-50 -22,-42', '#D95B3B', 7);
    p.s('M-10,-90 Q-12,-104 -4,-108 Q2,-98 2,-92 Z', '#FFF0C4'); p.s('M26,-92 Q28,-104 38,-106 Q40,-96 36,-88 Z', '#FFF0C4');
    p.s('M-16,-80 Q-28,-88 -30,-76 Q-28,-66 -16,-68 Z M44,-80 Q56,-88 58,-76 Q56,-66 44,-68 Z', '#D95B3B');
    p.s('M-18,-76 Q-18,-96 14,-96 Q46,-96 46,-76 Q46,-54 14,-54 Q-18,-54 -18,-76 Z', '#EE7B56');
    p.s('M-19,-78 Q-22,-98 0,-98 L8,-103 L16,-98 L26,-102 L30,-96 Q50,-94 47,-78 L36,-86 L24,-82 L12,-88 L0,-82 L-10,-87 Z', '#3B4A5E');
    p.face(11, -72, 7.5, 13, { lid: 0.18, skin: '#C2512F', brow: -0.4, mouth: [11, -60, 13, 'frown'] });
    if (p.mood !== 'hurt') p.f('M4,-58 L7,-65 L10,-59 Z M14,-59 L17,-65 L20,-58 Z', WHITE);
  },
  // 알람박쥐: 종 두 개가 귀, 시계판이 얼굴, 양옆에 박쥐 날개
  bat(p) {
    const down = p.mood === 'sleep', flap = down ? 0.75 : wave(p.t, p.mood === 'attack' ? 2.2 : 1.1) * 0.28;
    p.at(0, down ? 0 : -7 + wave(p.t, 0.5) * 3, down ? 0 : wave(p.t, 5) * 0.015, () => {
      for (const side of [-1, 1]) {
        p.at(24 * side, -46, flap * side, () => { p.s('M0,-10 Q18,-40 50,-38 Q44,-26 52,-10 Q40,-14 34,0 Q24,-8 16,6 Q8,2 0,10 Z', '#7E5AA8'); p.l('M4,-6 Q24,-24 46,-34 M8,-4 Q24,-12 34,-4', '#4E3373', 2.6); }, side, 1);
        p.limb(side < 0 ? 'M-16,-14 L-22,-3' : 'M16,-14 L22,-3', '#F2B632', 5);
        p.at(20 * side, -76, 0.5 * side, () => { p.s('M-14,4 Q-14,-15 0,-16 Q14,-15 14,4 Z', '#F2B632'); p.f('M4,-12 Q11,-10 11,1 L5,1 Z', '#C98A12'); });
      }
      p.limb('M-7,-80 Q0,-92 7,-80', '#C98A12', 4);
      p.o(0, -44, 36, '#7E5AA8'); p.o(0, -44, 27, '#FFF6DF');
      if (!p.dark) { p.l(repeat(12, i => `M${(Math.sin(i * 30 * RAD) * 25).toFixed(1)},${(-44 - Math.cos(i * 30 * RAD) * 25).toFixed(1)}L${(Math.sin(i * 30 * RAD) * 21).toFixed(1)},${(-44 - Math.cos(i * 30 * RAD) * 21).toFixed(1)}`), '#7E5AA8', 2.4); p.l('M0,-42 L0,-62 M0,-42 L10,-36', '#E2574C', 3.4); }
      p.face(-1, -47, 7.5, 11, { skin: '#C6A8E2', brow: 0.3, mouth: [-1, -30, 12, 'open'] });
      if (p.mood === 'idle' || p.mood === 'attack') p.f('M-6,-34 L-3.5,-28 L-1.5,-34 Z M1,-34 L3,-28 L5.5,-34 Z', WHITE);
    });
  },
  // 미루기왕: 달력을 뜯어 만든 망토, 각도기 왕관, 모래시계 지팡이
  later(p) {
    const nod = p.mood === 'sleep' ? 0.12 : wave(p.t, 0.18) * 0.035;
    for (let i = 0; i < 7; i++) p.at(-51 + i * 17, -13, (i - 3) * -0.07 + wave(p.t, 0.3, i) * 0.06, () => { p.s('M-9,-10 L9,-10 L9,13 L-9,13 Z', WHITE); p.f('M-8,-9 L8,-9 L8,-3 L-8,-3 Z', '#E2574C'); p.l('M-4,3 L4,3 M-4,8 L2,8', '#9AA9B0', 2.2); });
    p.s('M-26,-66 Q-56,-44 -64,-12 Q-30,-4 0,-8 Q32,-4 64,-12 Q56,-46 26,-66 Z', '#4B3A86'); p.f('M22,-62 Q52,-44 60,-14 Q42,-9 26,-10 Q34,-36 22,-62 Z', '#382A69');
    p.s('M-15,-58 Q-26,-30 -22,-8 L20,-8 Q26,-30 13,-58 Z', '#8F7BD1'); p.l('M-1,-40 L-1,-39 M-1,-28 L-1,-27 M-1,-16 L-1,-15', '#F2D16B', 5);
    p.at(46, -30, p.mood === 'attack' ? 0.4 : 0.1 + wave(p.t, 0.2) * 0.03, () => {
      p.limb('M0,28 L0,-26', '#C08A45', 4.5); p.s('M-11,-54 L11,-54 L11,-49 Q9,-42 2,-39 Q9,-36 11,-29 L11,-25 L-11,-25 L-11,-29 Q-9,-36 -2,-39 Q-9,-42 -11,-49 Z', '#CDEFFB');
      p.f('M-7,-28 Q0,-36 7,-28 Z M-6,-47 L6,-47 L0,-41 Z', '#F2B632'); p.limb('M-12,-55 L12,-55 M-12,-25 L12,-25', '#F2B632', 3);
      p.o(-1, -4, 7, '#C9B8F0');
    });
    p.s('M22,-60 Q44,-52 42,-32 Q34,-24 26,-32 Z', '#5E4AA0'); p.s('M-24,-60 Q-52,-50 -48,-26 Q-38,-18 -28,-28 Z', '#5E4AA0'); p.o(-39, -23, 7, '#C9B8F0');
    p.at(0, -58, nod, () => {
      p.s('M-31,-2 Q-36,-32 0,-33 Q36,-32 31,-2 Q22,9 0,9 Q-22,9 -31,-2 Z', '#C9B8F0');
      p.s('M-38,2 Q-20,-8 -8,4 Q0,10 8,4 Q20,-8 38,2 Q30,18 0,17 Q-30,18 -38,2 Z', '#FFF9EC'); p.l('M-24,6 Q-16,4 -10,10 M24,6 Q16,4 10,10', '#B7AD98', 2.6);
      p.face(-2, -13, 9, 14.5, { lid: 0.55, skin: '#9F8AD4', brow: 0.2, mouth: [-2, 8, 9, 'flat'] });
      p.at(0, -29, 0, () => { p.s('M-31,2 A31,29 0 0 1 31,2 L15,2 A15,13 0 0 0 -15,2 Z', '#F2B632'); p.l(TICKS(29, 20, 10, 170, 20), '#7A4E06', 2.4); p.s('M-34,-1 Q0,-8 34,-1 L33,7 Q0,0 -33,7 Z', '#F7CF6B'); });
    });
  },
};
const FLOATS = new Set(['yawn', 'bat']), HEAVY = new Set(['sofa', 'whale', 'goblin']);

export function drawMonster(ctx, id, { x, y, size, t = 0, mood = 'idle', flip = false }) {
  if (!DRAW[id]) return;
  const s = size / 100, u = size / 100;
  let dx = 0, turn = 0, sy = 1 + 0.018 * wave(t, 0.42);
  if (mood === 'hurt') { dx = wave(t, 9) * 3 + 4; turn = 0.09; sy = 0.93; }
  if (mood === 'attack') { dx = -5 + wave(t, 1.6) * 2; turn = -0.07; sy = 1.04; }
  if (HEAVY.has(id)) turn *= 0.3;   // 모래와 계단은 기울지 않게
  if (mood === 'sleep') sy = 0.9 + 0.025 * wave(t, 0.2);
  if (mood === 'shadow') { t = 0.6; sy = 1; }
  ctx.save();
  ctx.translate(x, y); ctx.lineCap = ctx.lineJoin = 'round'; ctx.setLineDash([]);
  if (mood !== 'shadow') { ctx.fillStyle = 'rgb(10 20 26 / .28)'; ctx.beginPath(); ctx.ellipse(0, 0, size * (FLOATS.has(id) ? 0.3 : 0.52), size * 0.045, 0, 0, TAU); ctx.fill(); }
  ctx.save();
  ctx.scale(flip ? -s : s, s); ctx.translate(dx, 0); ctx.rotate(turn); ctx.scale(2 - sy, sy);
  DRAW[id](pen(ctx, t, mood, size));
  ctx.restore();
  if (mood === 'sleep') for (let i = 0; i < 2; i++) {   // 편안한 숨: 떠오르는 Z
    const k = (t * 0.3 + i / 2) % 1, z = (4 + k * 5) * u;
    ctx.globalAlpha = Math.sin(k * Math.PI);
    const zx = (24 + k * 30) * u * (flip ? -1 : 1), zy = -(84 + k * 30) * u;
    for (const [c, w] of [[INK, 5.5], ['#CFEFFC', 2.6]]) { ctx.strokeStyle = c; ctx.lineWidth = w * u; ctx.beginPath(); ctx.moveTo(zx - z, zy - z); ctx.lineTo(zx + z, zy - z); ctx.lineTo(zx - z, zy + z); ctx.lineTo(zx + z, zy + z); ctx.stroke(); }
  }
  ctx.restore();
}

/* ───── 배경 ───── */

/** 지도와 카드용 밝은 색. ink는 bg 위 글자, accent는 흰 글자를 올려도 읽힌다 */
export const AREA_COLORS = {
  blanket: { bg: '#F6E3E4', ground: '#E3ADB4', accent: '#A63E55', ink: '#3F1520' },
  forest: { bg: '#E4EED3', ground: '#ABC983', accent: '#46731D', ink: '#1C300A' },
  cave: { bg: '#D8ECEC', ground: '#93C2C4', accent: '#1F6E76', ink: '#0D2F33' },
  desert: { bg: '#F8E7CD', ground: '#E4BC83', accent: '#9A5015', ink: '#40220B' },
  peak: { bg: '#E0E5F6', ground: '#A6B1DC', accent: '#4655A5', ink: '#1B2247' },
};
/** 싸움터용 어두운 색: 하늘, 먼 층, 가운데 층, 가까운 층, 땅, 땅의 선 */
const NIGHT = {
  blanket: ['#33253A', '#403048', '#4C3952', '#5A435D', '#3E2D42', '#8C6B84'],
  forest: ['#1D2A20', '#263629', '#304433', '#3B533C', '#25352A', '#6A8A5C'],
  cave: ['#13262B', '#1A3238', '#234047', '#2E5057', '#1A3036', '#5C8A92'],
  desert: ['#35261F', '#443127', '#543D2D', '#654A34', '#4A3627', '#A07E55'],
  peak: ['#1B2140', '#252D52', '#313A64', '#3E4976', '#262D4C', '#727EB4'],
};
/** 같은 자리에는 늘 같은 물건이 놓이도록 하는 섞기 (0~1) */
const pick = (n, k = 1) => { const v = Math.sin(n * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
/** 끊김 없이 이어지는 한 층. draw(왼쪽 x, 칸 번호) */
function layer(w, move, tile, draw) { for (let n = Math.floor(move / tile) - 1; n * tile - move < w + tile; n++) draw(n * tile - move, n); }
const poly = (ctx, color, pts) => { ctx.fillStyle = color; ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.fill(); };
const hump = (ctx, color, x, y, rx, ry) => { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, Math.PI, TAU); ctx.fill(); };
const strokes = (ctx, color, width, fn) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); fn(); ctx.stroke(); };

/** 지역별 그림. (g: 땅 높이, h: 화면 높이, c: NIGHT 색) */
const SCENES = {
  blanket(ctx, w, h, g, c, t, s) {
    layer(w, s * 0.12, h * 0.75, (x, n) => { const r = h * (0.26 + pick(n) * 0.12); hump(ctx, c[1], x, g, h * 0.52, r); strokes(ctx, c[2], h * 0.005, () => { for (const k of [0.45, 0.72]) ctx.ellipse(x, g, h * 0.52 * k, r * k, 0, Math.PI, TAU); }); });
    layer(w, s * 0.3, h * 0.66, (x, n) => {   // 빨랫줄에 넌 이불
      const y = h * 0.42, a = h * 0.66; ctx.lineCap = 'butt';
      strokes(ctx, c[3], h * 0.008, () => { ctx.moveTo(x, g); ctx.lineTo(x, y - h * 0.02); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + a / 2, y + h * 0.07, x + a, y); });
      const q = x + a * (0.24 + pick(n) * 0.12), b = h * 0.24, sag = wave(t, 0.12, n) * h * 0.008;
      poly(ctx, c[2], [[q, y + h * 0.026], [q + b, y + h * 0.034], [q + b + sag, y + h * 0.24], [q + sag, y + h * 0.23]]);
      strokes(ctx, c[1], h * 0.012, () => { for (const k of [0.33, 0.66]) { ctx.moveTo(q + b * k, y + h * 0.034); ctx.lineTo(q + b * k + sag, y + h * 0.232); } });
    });
    layer(w, s * 0.6, h * 0.42, (x, n) => { const r = h * (0.05 + pick(n, 2) * 0.04); hump(ctx, c[3], x, g + 1, h * 0.17, r); hump(ctx, c[3], x + h * 0.15, g + 1, h * 0.12, r * 0.7); });
  },
  forest(ctx, w, h, g, c, t, s) {
    const tree = (x, k, color, leaf, n) => {   // 모두 왼쪽으로 굽은 나무
      const sway = wave(t, 0.08, n) * h * 0.006; ctx.lineCap = 'round';
      strokes(ctx, color, h * 0.06 * k, () => { ctx.moveTo(x, g + h * 0.03); ctx.bezierCurveTo(x + h * 0.05 * k, g - h * 0.3 * k, x, g - h * 0.56 * k, x - h * 0.22 * k + sway, g - h * 0.5 * k); });
      ctx.fillStyle = leaf; ctx.beginPath(); for (const [a, b, r] of [[-0.22, 0.52, 0.13], [-0.34, 0.42, 0.1], [-0.06, 0.6, 0.12]]) { ctx.moveTo(x + (a + r) * h * k, g - b * h * k); ctx.arc(x + a * h * k + sway, g - b * h * k, r * h * k, 0, TAU); } ctx.fill();
    };
    layer(w, s * 0.12, h * 0.34, (x, n) => tree(x, 0.9 + pick(n) * 0.3, c[1], c[1], n));
    layer(w, s * 0.3, h * 0.62, (x, n) => tree(x + pick(n, 3) * h * 0.16, 1.05 + pick(n, 2) * 0.25, c[3], c[2], n));
    layer(w, s * 0.6, h * 0.3, (x, n) => { ctx.lineCap = 'round'; if (n % 3) strokes(ctx, c[3], h * 0.01, () => { for (const a of [-0.07, -0.035, 0, 0.035]) { ctx.moveTo(x, g); ctx.quadraticCurveTo(x + a * h * 0.4, g - h * 0.07, x + a * h - h * 0.03, g - h * 0.05); } }); else { poly(ctx, c[3], [[x - h * 0.008, g], [x - h * 0.008, g - h * 0.05], [x + h * 0.012, g - h * 0.05], [x + h * 0.012, g]]); hump(ctx, c[3], x, g - h * 0.045, h * 0.04, h * 0.035); } });
  },
  cave(ctx, w, h, g, c, t, s) {
    layer(w, s * 0.12, h * 0.3, (x, n) => { const d = h * (0.12 + pick(n) * 0.24), b = h * (0.06 + pick(n, 2) * 0.16); poly(ctx, c[1], [[x, 0], [x + h * 0.2, 0], [x + h * 0.1, d]]); poly(ctx, c[1], [[x + h * 0.08, g], [x + h * 0.34, g], [x + h * 0.21, g - b]]); });
    layer(w, s * 0.3, h * 0.72, (x, n) => {   // 땅에 반쯤 묻힌 녹슨 톱니와 돌기둥
      const r = h * (0.13 + pick(n) * 0.06), q = x + h * 0.2, turn = s * 0.0015 + t * 0.05; ctx.fillStyle = c[2]; ctx.beginPath();
      for (let i = 0; i < 20; i++) { const a = turn + i * TAU / 20, e = i % 2 ? r : r * 1.2; ctx.lineTo(q + Math.cos(a) * e, g - h * 0.02 + Math.sin(a) * e); ctx.lineTo(q + Math.cos(a + 0.2) * e, g - h * 0.02 + Math.sin(a + 0.2) * e); } ctx.fill();
      ctx.fillStyle = c[0]; ctx.beginPath(); ctx.arc(q, g - h * 0.02, r * 0.42, 0, TAU); ctx.fill();
      poly(ctx, c[2], [[x + h * 0.46, 0], [x + h * 0.62, 0], [x + h * 0.57, h * 0.34], [x + h * 0.6, g], [x + h * 0.48, g], [x + h * 0.51, h * 0.34]]);
    });
    layer(w, s * 0.6, h * 0.36, (x, n) => { const k = h * (0.06 + pick(n, 4) * 0.05); poly(ctx, c[3], [[x, g], [x + k * 0.1, g - k], [x + k * 0.4, g - k * 1.3], [x + k * 0.6, g]]); poly(ctx, c[3], [[x + k * 0.5, g], [x + k * 0.9, g - k * 0.7], [x + k * 1.1, g - k * 0.6], [x + k, g]]); });
  },
  desert(ctx, w, h, g, c, t, s) {
    layer(w, s * 0.12, h * 0.9, (x, n) => { const k = h * (0.2 + pick(n) * 0.1); ctx.fillStyle = c[1]; ctx.beginPath(); ctx.moveTo(x - h * 0.3, g); ctx.quadraticCurveTo(x + h * 0.2, g - k * 0.4, x + h * 0.4, g - k); ctx.quadraticCurveTo(x + h * 0.6, g - k * 0.2, x + h * 1.1, g); ctx.fill(); });
    layer(w, s * 0.3, h * 0.85, (x, n) => {   // 모래에 묻힌 소파와 전등
      const q = x + pick(n) * h * 0.1, k = h * 0.2; ctx.fillStyle = c[2]; ctx.beginPath(); ctx.roundRect(q, g - k, k * 1.9, k * 1.3, k * 0.25); ctx.roundRect(q - k * 0.3, g - k * 0.6, k * 0.5, k, k * 0.22); ctx.roundRect(q + k * 1.7, g - k * 0.6, k * 0.5, k, k * 0.22); ctx.fill();
      hump(ctx, c[2], q + k, g + 1, k * 2, k * 0.28);
      const z = x + h * 0.66; poly(ctx, c[2], [[z - h * 0.004, g], [z - h * 0.004, g - h * 0.36], [z + h * 0.004, g - h * 0.36], [z + h * 0.004, g]]); poly(ctx, c[3], [[z - h * 0.06, g - h * 0.32], [z - h * 0.035, g - h * 0.42], [z + h * 0.035, g - h * 0.42], [z + h * 0.06, g - h * 0.32]]);
    });
    layer(w, s * 0.6, h * 0.5, (x, n) => { hump(ctx, c[3], x, g + 1, h * 0.28, h * (0.035 + pick(n, 2) * 0.03)); });
  },
  peak(ctx, w, h, g, c, t, s) {
    layer(w, s * 0.12, h * 0.55, (x, n) => { const k = h * (0.36 + pick(n) * 0.18); poly(ctx, c[1], [[x - h * 0.32, g], [x, g - k], [x + h * 0.06, g - k * 0.86], [x + h * 0.12, g - k * 0.9], [x + h * 0.44, g]]); poly(ctx, c[2], [[x, g - k], [x - h * 0.07, g - k * 0.78], [x - h * 0.01, g - k * 0.82], [x + h * 0.04, g - k * 0.74], [x + h * 0.06, g - k * 0.86]]); });
    layer(w, s * 0.2, h * 0.95, (x, n) => {   // 구름과 멈춘 번개 (번쩍이지 않고 천천히 밝아진다)
      const y = h * (0.12 + pick(n) * 0.1); ctx.fillStyle = c[2]; ctx.beginPath(); ctx.roundRect(x, y, h * 0.42, h * 0.07, h * 0.035); ctx.roundRect(x + h * 0.09, y - h * 0.045, h * 0.2, h * 0.09, h * 0.045); ctx.fill();
      ctx.save(); ctx.globalAlpha *= 0.32 + 0.14 * wave(t, 0.09, n * 2); poly(ctx, '#D9C46A', [[x + h * 0.22, y + h * 0.075], [x + h * 0.16, y + h * 0.17], [x + h * 0.2, y + h * 0.165], [x + h * 0.17, y + h * 0.26], [x + h * 0.26, y + h * 0.14], [x + h * 0.22, y + h * 0.145], [x + h * 0.26, y + h * 0.075]]); ctx.restore();
    });
    layer(w, s * 0.3, h * 0.9, (x, n) => { const a = h * 0.055, up = 5 + Math.floor(pick(n, 2) * 3), pts = [[x, g]]; for (let i = 0; i < up; i++) pts.push([x + i * a, g - (i + 1) * a * 0.75], [x + (i + 1) * a, g - (i + 1) * a * 0.75]); pts.push([x + up * a + h * 0.12, g - up * a * 0.75], [x + up * a + h * 0.18, g]); poly(ctx, c[2], pts); });
    layer(w, s * 0.6, h * 0.4, (x, n) => { const k = h * (0.05 + pick(n, 4) * 0.04); poly(ctx, c[3], [[x, g], [x + k * 0.4, g - k * 0.9], [x + k * 1.1, g - k], [x + k * 1.7, g - k * 0.3], [x + k * 1.9, g]]); });
  },
};

export function drawScene(ctx, areaId, w, h, t = 0, scroll = 0) {
  const c = NIGHT[areaId] ?? NIGHT.blanket, g = h * 0.8;
  ctx.save(); ctx.setLineDash([]); ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
  ctx.fillStyle = c[0]; ctx.fillRect(0, 0, w, h);
  // 하늘에 걸린 흐릿한 각도기 달
  const mx = w * 0.5, r = Math.min(h * 0.46, w * 0.4);
  strokes(ctx, c[1], h * 0.012, () => { ctx.arc(mx, g - h * 0.12, r, Math.PI, TAU); ctx.moveTo(mx + r * 0.62, g - h * 0.12); ctx.arc(mx, g - h * 0.12, r * 0.62, 0, Math.PI, true); });
  strokes(ctx, c[1], h * 0.006, () => { for (let d = 10; d < 180; d += 10) { const a = d * RAD, e = d % 30 ? 0.9 : 0.8; ctx.moveTo(mx - Math.cos(a) * r, g - h * 0.12 - Math.sin(a) * r); ctx.lineTo(mx - Math.cos(a) * r * e, g - h * 0.12 - Math.sin(a) * r * e); } });
  (SCENES[areaId] ?? SCENES.blanket)(ctx, w, h, g, c, t, scroll);
  // 땅: 윗선은 자의 눈금이라 달린 거리가 보인다
  ctx.lineCap = 'butt'; ctx.fillStyle = c[4]; ctx.fillRect(0, g, w, h - g);
  strokes(ctx, c[5], Math.max(2, h * 0.006), () => { ctx.moveTo(0, g); ctx.lineTo(w, g); });
  strokes(ctx, c[5], Math.max(1.5, h * 0.003), () => layer(w, scroll, h * 0.05, (x, n) => { ctx.moveTo(x, g); ctx.lineTo(x, g + h * (n % 5 ? 0.014 : 0.03)); }));
  ctx.lineCap = 'round';
  strokes(ctx, c[3], Math.max(2, h * 0.008), () => layer(w, scroll * 1.25, h * 0.37, (x, n) => { const y = g + h * (0.08 + pick(n, 5) * 0.08); ctx.moveTo(x, y); ctx.lineTo(x + h * (0.05 + pick(n, 6) * 0.09), y); }));
  ctx.restore();
}

/* ───── 꾸미기 ───── */

// 머리 중심 = (0, 0), 머리 반지름 = 10. 좌우 대칭이라 정면과 옆모습에 함께 쓴다
const HATS = {
  'hat-band'(s) { s('M-10.2,-5.6 Q0,-8.6 10.2,-5.6 L10.8,-1.6 Q0,-4.4 -10.8,-1.6 Z', '#F4F7F5'); s('M-3,-7.7 L3,-7.7 L3,-3.2 L-3,-3.2 Z', '#E2574C'); },
  'hat-leaf'(s) { s('M-1,-9 Q-1.6,-14 0,-17 L1.6,-16.6 Q0.8,-13 1.2,-9 Z', '#5E8F33'); s('M0,-16.5 Q-3,-24 -13,-22 Q-11,-13.6 0,-16.5 Z', '#8CC152'); s('M0.4,-16.5 Q3,-26 14,-24.6 Q13,-14.6 0.4,-16.5 Z', '#A9D86E'); },
  'hat-cone'(s) { s('M-8.6,-6.4 L0,-29 L8.6,-6.4 Q0,-10 -8.6,-6.4 Z', '#EE6B8A'); s('M-6.6,-11.8 L-4.2,-18 L5.2,-15.4 L6.6,-11.8 L7.4,-9.6 Z', '#FFE08A', 0); s('M-2.6,-22.2 L-1.2,-25.9 L1.9,-24 L2.7,-21.8 Z', '#FFE08A', 0); s('M-8.6,-6.4 L0,-29 L8.6,-6.4 Q0,-10 -8.6,-6.4 Z'); s('M-3.4,-29 A3.4,3.4 0 1 1 3.4,-29 A3.4,3.4 0 1 1 -3.4,-29 Z', '#6FD0F2'); },
  'hat-cap'(s) { s('M-9.6,-6 Q-10,-19 0,-18.4 Q10,-19 9.6,-6 Z', '#D9A457'); s('M-9.8,-9.6 Q0,-12.6 9.8,-9.6 L9.8,-5.6 L-9.8,-5.6 Z', '#A63E55'); s('M-18,-3.4 Q-16,-7.4 -9,-7 Q0,-9 9,-7 Q16,-7.4 18,-3.4 Q9,-3.6 0,-4.8 Q-9,-3.6 -18,-3.4 Z', '#E9BD76'); },
  'hat-horn'(s) { for (const m of ['M-8,-9 Q-15,-8 -18,-19 Q-12,-15 -6.6,-15 Z', 'M8,-9 Q15,-8 18,-19 Q12,-15 6.6,-15 Z']) s(m, '#FFF3D6'); s('M-10.8,-3.6 Q-11.4,-17 0,-17 Q11.4,-17 10.8,-3.6 Q0,-7 -10.8,-3.6 Z', '#9FB2BE'); s('M-1.8,-16.8 L1.8,-16.8 L1.8,-5.6 L-1.8,-5.6 Z', '#F2B632'); s('M-11,-6.6 Q0,-10 11,-6.6 L11,-2.6 Q0,-6 -11,-2.6 Z', '#F2B632'); },
  'hat-crown'(s) { s('M-14,-7.6 A14,14 0 0 1 14,-7.6 L6,-7.6 A6,6 0 0 0 -6,-7.6 Z', '#F2B632'); s(HAT_TICKS, null, 1); s('M-1.8,-23 L0,-27.4 L1.8,-23 L0,-20.6 Z', '#E2574C'); s('M-11,-8.4 Q0,-11.4 11,-8.4 L10.6,-4 Q0,-7 -10.6,-4 Z', '#FFDD7A'); },
};
const HAT_TICKS = repeat(7, i => { const a = (30 + i * 20) * RAD, r = i % 3 ? 11.4 : 9.6; return `M${(-Math.cos(a) * 13.6).toFixed(2)},${(-7.6 - Math.sin(a) * 13.6).toFixed(2)}L${(-Math.cos(a) * r).toFixed(2)},${(-7.6 - Math.sin(a) * r).toFixed(2)}`; });

export function drawHat(ctx, hatId, x, y, r, lean = 0) {
  if (!HATS[hatId]) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(lean); ctx.scale(r / 10, r / 10);
  ctx.lineJoin = ctx.lineCap = 'round'; ctx.setLineDash([]); ctx.strokeStyle = INK;
  const w = Math.max(1.3, 14 / r);
  HATS[hatId]((d, fill, line = w) => { if (fill) { ctx.fillStyle = fill; ctx.fill(path(d)); } if (line) { ctx.lineWidth = line; ctx.stroke(path(d)); } });
  ctx.restore();
}

/** 옷 색. near는 어두운 싸움터와 밝은 지도 어느 쪽에서도 3:1 안팎, work는 일하는 부위 */
const suit = (near, far, work) => ({ near, far, work, floor: '#7B9099', halo: '#101D24' });
export const SUITS = {
  'suit-blue': suit('#2F86BD', '#235E84', '#F7BE3E'), 'suit-green': suit('#3A8A4C', '#2A6137', '#F5BE3B'), 'suit-orange': suit('#D2601F', '#94461A', '#7FD3F2'),
  'suit-pink': suit('#CF4B80', '#93365B', '#F7C548'), 'suit-night': suit('#6C68C4', '#4A478C', '#F7D154'), 'suit-gold': suit('#A97C14', '#77580F', '#7FD3F2'),
};

/* ───── 각도기 조각과 타격 효과 ───── */

/** 각도기 다섯 조각. 왼쪽부터 채우고, 다 모이면 틈이 사라진다 */
export function drawPieces(ctx, x, y, r, count, { line = INK, fill = '#F2B632', ghost = '#9FB2BE' } = {}) {
  const inner = r * 0.42, whole = count >= 5, lw = Math.max(1.5, r * 0.028);
  ctx.save(); ctx.translate(x, y); ctx.lineJoin = 'round'; ctx.lineCap = 'butt'; ctx.setLineDash([]);
  for (let i = 0; i < 5; i++) {
    const got = i < count, gap = whole ? 0 : 1.6 * RAD, a = Math.PI + i * 36 * RAD + gap, b = Math.PI + (i + 1) * 36 * RAD - gap;
    ctx.globalAlpha = got ? 1 : 0.6; ctx.beginPath(); ctx.arc(0, 0, r, a, b); ctx.arc(0, 0, inner, b, a, true); ctx.closePath();
    if (got) { ctx.fillStyle = fill; ctx.fill(); if (whole) { ctx.strokeStyle = fill; ctx.lineWidth = 1; ctx.stroke(); } }
    ctx.strokeStyle = got ? line : ghost; ctx.lineWidth = got ? lw : lw * 0.7; if (!whole) ctx.stroke();
    ctx.lineWidth = lw * 0.8; ctx.beginPath();
    for (let d = Math.max(1, Math.ceil(i * 3.6 + (whole ? 0 : 0.3))); d < (i + 1) * 3.6 - (whole ? 0 : 0.3); d++) { const q = Math.PI + d * 10 * RAD, e = d % 3 ? 0.88 : 0.78; ctx.moveTo(Math.cos(q) * r, Math.sin(q) * r); ctx.lineTo(Math.cos(q) * r * e, Math.sin(q) * r * e); }
    ctx.stroke();
  }
  if (whole) { ctx.strokeStyle = line; ctx.lineWidth = lw * 1.4; ctx.beginPath(); ctx.arc(0, 0, r, Math.PI, TAU); ctx.closePath(); ctx.moveTo(inner, 0); ctx.arc(0, 0, inner, 0, Math.PI, true); ctx.stroke(); ctx.fillStyle = line; ctx.beginPath(); ctx.arc(0, 0, r * 0.05, 0, TAU); ctx.fill(); }
  ctx.restore();
}

export const HIT_COLORS = { cardio: '#FFD24A', leg: '#FF9466', core: '#7FDBFA', arm: '#CDB4FF', flex: '#93E6A8' };
const out = k => 1 - (1 - k) ** 3;
/** 묶음마다 다른 모양. (e: 빨리 나갔다 멈추는 진행, put: 어두운 테두리 + 밝은 선) */
const HITS = {
  // 숨: 사방으로 튀는 눈금 (별 모양)
  cardio(ctx, e, put) { put(0.05, () => { for (let i = 0; i < 16; i++) { const a = i * TAU / 16, far = i % 2 ? 0.36 : 0.5; ctx.moveTo(Math.cos(a) * (0.1 + e * far * 0.62), Math.sin(a) * (0.1 + e * far * 0.62)); ctx.lineTo(Math.cos(a) * (0.12 + e * far), Math.sin(a) * (0.12 + e * far)); } }); },
  // 다리: 바닥에서 솟는 납작한 반원 물결
  leg(ctx, e, put) {
    for (const [i, k] of [1, 0.62].entries()) put(0.055 - i * 0.012, () => ctx.ellipse(0, 0.34, 0.56 * e * k + 0.04, 0.42 * e * k + 0.02, 0, Math.PI, TAU));
    put(0.035, () => { for (let d = 0; d <= 180; d += 20) { const a = d * RAD, x = Math.cos(a), y = Math.sin(a); ctx.moveTo(x * (0.62 * e + 0.05), 0.34 - y * (0.48 * e + 0.03)); ctx.lineTo(x * (0.72 * e + 0.05), 0.34 - y * (0.58 * e + 0.03)); } });
  },
  // 배: 안에서 밖으로 풀리는 소용돌이
  core(ctx, e, put) {
    ctx.rotate(e * 2.6);
    for (const half of [0, Math.PI]) put(0.055, () => { for (let i = 0; i <= 26; i++) { const a = half + i * 0.17, r = (0.06 + i * 0.0165) * (0.3 + 0.7 * e); ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } });
    put(0.032, () => { for (let i = 0; i < 12; i++) { const a = i * TAU / 12; ctx.moveTo(Math.cos(a) * 0.52 * e, Math.sin(a) * 0.52 * e); ctx.lineTo(Math.cos(a) * 0.58 * e, Math.sin(a) * 0.58 * e); } });
  },
  // 팔: 양쪽에서 날아와 엇갈리는 두 호
  arm(ctx, e, put) {
    for (const m of [-1, 1]) {
      ctx.save(); ctx.scale(m, 1); ctx.translate(1 - e * 0.5, 0); ctx.rotate(0.12);
      put(0.075, () => ctx.arc(0, 0, 0.46, Math.PI - 1.05, Math.PI + 1.05)); put(0.035, () => { for (let d = -50; d <= 50; d += 20) { const a = Math.PI + d * RAD; ctx.moveTo(Math.cos(a) * 0.37, Math.sin(a) * 0.37); ctx.lineTo(Math.cos(a) * 0.29, Math.sin(a) * 0.29); } });
      ctx.restore();
    }
  },
  // 유연: 0도에서 180도까지 크게 도는 바늘
  flex(ctx, e, put) {
    const a = Math.PI + e * Math.PI; ctx.translate(0, 0.2);
    put(0.05, () => { ctx.arc(0, 0, 0.44, Math.PI, a); }); put(0.032, () => { for (let d = 0; d <= e * 180; d += 15) { const q = Math.PI + d * RAD, far = d % 45 ? 0.54 : 0.6; ctx.moveTo(Math.cos(q) * 0.49, Math.sin(q) * 0.49); ctx.lineTo(Math.cos(q) * far, Math.sin(q) * far); } });
    put(0.05, () => { ctx.moveTo(-0.46, 0); ctx.lineTo(0, 0); ctx.lineTo(Math.cos(a) * 0.4, Math.sin(a) * 0.4); });
  },
};

export function drawHit(ctx, group, x, y, size, k) {
  if (!HITS[group] || k <= 0 || k >= 1) return;
  ctx.save(); ctx.translate(x, y); ctx.scale(size, size);
  ctx.lineCap = ctx.lineJoin = 'round'; ctx.setLineDash([]);
  const fade = k < 0.6 ? 1 : (1 - k) / 0.4;
  HITS[group](ctx, out(Math.min(1, k * 1.35)), (width, trace) => {
    for (const [color, w] of [[INK, width * 1.9], [HIT_COLORS[group], width]]) { ctx.globalAlpha = fade; ctx.strokeStyle = color; ctx.lineWidth = w * (0.5 + 0.5 * fade); ctx.beginPath(); trace(); ctx.stroke(); }
  });
  ctx.restore();
}
