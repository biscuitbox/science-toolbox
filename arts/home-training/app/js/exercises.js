// 운동 동작 23가지와 체력 측정 4가지의 정의.
//  signal : 지금 자세를 나타내는 값. rest(시작 자세 쪽)에서 target(목표 쪽)까지 가면 다 한 것
//  checks : 자세 실수 검사. when: 'deep' = 깊이 들어갔을 때, 없으면 움직이는 동안 계속
//  pose   : 버티기 동작이 바른 자세인지 {ok, hint, id, joints}
//  demo   : 시범 인형의 자세 [머무는 초, 옮겨가는 초, 자세, 좌우]. bad는 자주 하는 실수
// 각도 기준은 초안이다. 실제로 해 보고 고칠 때는 rest·target 숫자만 바꾸면 된다.

const RAD = Math.PI / 180;
const other = s => (s === 'L' ? 'R' : 'L');
const SIDE = { L: '왼쪽', R: '오른쪽' };

// ── 시범 자세를 짧게 적기 위한 도우미 ──
const G = -0.04;                                              // 발목 높이
const stand = { hip: [0, -0.515], arm: [6, 5], leg: [2, 2] };
const foot = (x, bend = 1, y = G) => ({ to: [x, y], bend });
const hand = (x, y, bend = -1) => ({ to: [x, y], bend });
/** 발에서 어깨까지 곧은 몸. slope: 바닥과 이루는 각도, 발목 위치 기준 */
const straight = (slope, ax, ay) => ({ t: 90 - slope, hip: [ax + 0.4798 * Math.cos(slope * RAD), ay - 0.4798 * Math.sin(slope * RAD)], leg: foot(ax, 1, ay), foot: 5 });
const FLOOR_VIEW = { x0: -0.62, x1: 0.5, y0: -0.62, y1: 0.05 };
const LIE_VIEW = { x0: -0.5, x1: 0.42, y0: -0.6, y1: 0.05 };
const UPPER_VIEW = { x0: -0.36, x1: 0.36, y0: -1.05, y1: -0.45 };
const WIDE = { x0: -0.5, x1: 0.5, y0: -1.2, y1: 0.05 };

// ── 각도기 호를 그릴 자리 [끝, 꼭짓점, 끝] ──
const arcs = {
  knee: s => ['hip' + s, 'knee' + s, 'ankle' + s],
  elbow: s => ['shoulder' + s, 'elbow' + s, 'wrist' + s],
  hip: s => ['shoulder' + s, 'hip' + s, 'knee' + s],
  shoulder: s => ['hip' + s, 'shoulder' + s, 'elbow' + s],
};

const bodyLine = m => {            // 엎드린 자세에서 몸이 곧은지: 0 = 곧음, + = 엉덩이가 솟음, - = 처짐
  const bend = 180 - m.near.hip;
  return bend < 1 ? 0 : bend * (m.hipLift >= 0 ? 1 : -1);
};

export const EXERCISES = [
  // ───────────── 스트레칭 ─────────────
  {
    id: 'neck', name: '목 옆으로 늘리기', cat: 'stretch', part: '목·어깨', work: ['neck'], view: 'front', frame: 'upper', quiet: true,
    unit: 'hold', sides: 'each', amount: 15, met: 2.3, need: ['ear', 'shoulder'],
    how: ['의자에 앉거나 서서 카메라를 봐요.', '귀를 어깨 쪽으로 천천히 내려요.', '어깨는 올라가지 않게 두고 숨을 쉬어요.'],
    care: '목을 손으로 세게 당기거나 돌리지 않아요.',
    pose: m => {
      const side = m.headTilt > 0 ? 'L' : 'R', ok = Math.abs(m.headTilt) >= 11;
      if (ok && Math.abs(m.shoulderTilt) > 9) return { ok: false, side, id: 'shoulderUp', hint: '어깨를 내려요', joints: ['shoulderL', 'shoulderR'] };
      return { ok, side, hint: '고개를 옆으로 기울여요', progress: Math.min(1, Math.abs(m.headTilt) / 11) };
    },
    demo: { bounds: UPPER_VIEW, frames: [[0.4, 1, { ...stand, n: 0 }], [1.4, 1, { ...stand, n: 28 }, 'L'], [0.3, 1, { ...stand, n: 0 }], [1.4, 1, { ...stand, n: -28 }, 'R']], bad: { name: '어깨가 올라감', frames: [[2, 0.5, { ...stand, t: 13, n: 40 }], [0.4, 0.5, stand]] } },
  },
  {
    id: 'reach', name: '만세 전신 늘리기', cat: 'stretch', part: '전신', work: ['arm', 'core'], view: 'front', quiet: true,
    unit: 'hold', amount: 20, met: 2.3, need: ['shoulder', 'elbow', 'wrist', 'hip'],
    how: ['두 발을 골반 너비로 벌리고 서요.', '숨을 들이마시며 두 팔을 귀 옆까지 올려요.', '손끝을 천장으로 쭉 밀어요.'],
    care: '허리를 뒤로 꺾지 말고 배에 힘을 줘요.',
    pose: m => {
      const up = Math.min(m.L.wristUp, m.R.wristUp), bend = Math.min(m.L.elbow, m.R.elbow);
      if (up < 0.8) return { ok: false, hint: '두 팔을 위로 쭉 뻗어요', progress: Math.max(0, up / 0.8) };
      if (bend < 145) return { ok: false, id: 'elbow', hint: '팔꿈치를 펴요', joints: ['elbowL', 'elbowR'] };
      return { ok: true };
    },
    demo: { bounds: WIDE, frames: [[0.4, 1.4, stand], [2, 1.4, { ...stand, arm: [172, 178] }]], bad: { name: '팔꿈치가 굽음', frames: [[2, 0.5, { ...stand, arm: [140, 215] }], [0.4, 0.5, stand]] } },
  },
  {
    id: 'sidebend', name: '옆구리 늘리기', cat: 'stretch', part: '옆구리', work: ['core'], view: 'front', quiet: true,
    unit: 'hold', sides: 'each', amount: 15, met: 2.3, need: ['shoulder', 'elbow', 'wrist', 'hip'],
    how: ['발을 골반 너비로 벌리고 한 팔을 위로 올려요.', '올린 팔의 반대쪽으로 몸을 기울여요.', '가슴이 바닥을 보지 않게 정면을 유지해요.'],
    care: '허리가 아프면 기울기를 줄여요.',
    pose: m => {
      const side = m.tilt > 0 ? 'L' : 'R', up = m[other(side)].wristUp;
      if (Math.abs(m.tilt) < 13) return { ok: false, side, hint: '옆으로 조금 더 기울여요', progress: Math.abs(m.tilt) / 13 };
      if (up < 0.45) return { ok: false, side, id: 'armLow', hint: '위쪽 팔을 높이 올려요', joints: ['elbow' + other(side)] };
      return { ok: true, side };
    },
    demo: { bounds: WIDE, frames: [[0.3, 1.2, stand], [1.6, 1.2, { ...stand, hip: [-0.02, -0.513], t: 22, armR: [195, 218], armL: [12, 8] }, 'L'], [0.3, 1.2, stand], [1.6, 1.2, { ...stand, hip: [0.02, -0.513], t: -22, armL: [195, 218], armR: [12, 8] }, 'R']], bad: { name: '팔을 안 올림', frames: [[2, 0.5, { ...stand, t: 22 }], [0.4, 0.5, stand]] } },
  },
  {
    id: 'chest', name: '가슴 열기', cat: 'stretch', part: '가슴·어깨', work: ['upperArm'], view: 'front', frame: 'upper', quiet: true,
    unit: 'hold', amount: 20, met: 2.3, need: ['shoulder', 'elbow', 'wrist'],
    how: ['팔꿈치를 어깨 높이로 들고 ㄴ자로 굽혀요.', '팔꿈치를 뒤로 보내며 가슴을 활짝 열어요.', '날개뼈를 가운데로 모아요.'],
    care: '턱을 앞으로 내밀지 않아요.',
    pose: m => {
      const drop = Math.max(m.P.elbowL.y - m.P.shoulderL.y, m.P.elbowR.y - m.P.shoulderR.y) / m.shoulderWidth;
      const e = [m.L.elbow, m.R.elbow];
      const up = Math.min(m.L.wristUp, m.R.wristUp);
      if (up < -0.3) return { ok: false, hint: '두 팔을 들어 ㄴ자로 굽혀요', progress: 0.2 };
      if (drop > 0.32) return { ok: false, id: 'armLow', hint: '팔꿈치를 어깨 높이로', joints: ['elbowL', 'elbowR'], progress: 0.5 };
      if (up < 0.12) return { ok: false, hint: '손끝이 위를 보게 해요', progress: 0.6 };
      if (Math.max(...e) > 140) return { ok: false, id: 'elbow', hint: '팔꿈치를 ㄴ자로 굽혀요', joints: ['elbowL', 'elbowR'], progress: 0.6 };
      return { ok: true };
    },
    demo: { bounds: { x0: -0.45, x1: 0.45, y0: -1.12, y1: -0.45 }, frames: [[0.4, 1.2, { ...stand, arm: [35, 175] }], [2, 1.2, { ...stand, arm: [90, 180] }]], bad: { name: '팔꿈치가 처짐', frames: [[2, 0.5, { ...stand, arm: [40, 180] }], [0.4, 0.5, stand]] } },
  },
  {
    id: 'fold', name: '앞으로 숙이기', cat: 'stretch', part: '허벅지 뒤·허리', work: ['leg'], view: 'side', quiet: true,
    unit: 'hold', amount: 20, met: 2.3, arc: { at: 'hip', target: 100 },
    how: ['카메라에 옆모습이 보이게 서요.', '엉덩이를 뒤로 빼며 상체를 천천히 숙여요.', '팔과 목은 힘을 빼고 늘어뜨려요.'],
    care: '무릎은 살짝 굽혀도 괜찮아요. 반동을 주지 않아요. 어지러우면 바로 일어나요.',
    pose: m => {
      if (m.near.hip > 100) return { ok: false, hint: '조금 더 숙여요', progress: Math.min(1, (180 - m.near.hip) / 80) };
      if (m.near.knee < 140) return { ok: false, id: 'knee', hint: '무릎을 조금만 펴요', joints: ['knee' + m.S] };
      return { ok: true };
    },
    demo: { bounds: { x0: -0.45, x1: 0.45, y0: -1.05, y1: 0.05 }, frames: [[0.4, 1.8, stand], [2, 1.8, { hip: [-0.09, -0.505], t: 118, n: 140, arm: [8, 2], leg: foot(0) }]], bad: { name: '무릎을 많이 굽힘', frames: [[2, 0.6, { hip: [-0.16, -0.36], t: 110, n: 120, arm: [5, 5], leg: foot(0) }], [0.4, 0.6, stand]] } },
  },
  {
    id: 'quad', name: '허벅지 앞 늘리기', cat: 'stretch', part: '허벅지 앞', work: ['thigh'], view: 'side', quiet: true, prop: '벽',
    unit: 'hold', sides: 'each', amount: 15, met: 2.3, need: ['shoulder', 'hip', 'knee', 'ankle'], arc: { at: 'knee', target: 75, bySide: true },
    how: ['벽을 짚고 옆모습이 보이게 서요.', '한쪽 발목을 잡고 발뒤꿈치를 엉덩이 쪽으로 당겨요.', '두 무릎을 나란히 모아요. 다른 쪽은 돌아서서 해요.'],
    care: '무릎이 아프면 덜 당겨요. 꼭 벽이나 의자를 짚어요.',
    pose: m => {
      const side = m.L.knee < m.R.knee ? 'L' : 'R', k = m[side].knee;
      if (k > 78) return { ok: false, side, hint: '발뒤꿈치를 엉덩이로', progress: Math.min(1, (180 - k) / 102) };
      if (m[side].thighFromDown > 38) return { ok: false, side, id: 'kneeOut', hint: '두 무릎을 나란히', joints: ['knee' + side] };
      return { ok: true, side };
    },
    demo: { wall: 0.36, bounds: { x0: -0.4, x1: 0.42, y0: -1.05, y1: 0.05 }, frames: [[0.4, 1.4, { ...stand, armR: [70, 95] }, 'L'], [2.2, 1.4, { ...stand, armR: [70, 95], legL: [-4, -158], armL: [-28, -20], footL: -120 }, 'L'], [0.4, 1.4, { ...stand, armL: [70, 95] }, 'R'], [2.2, 1.4, { ...stand, armL: [70, 95], legR: [-4, -158], armR: [-28, -20], footR: -120 }, 'R']], bad: { name: '무릎이 벌어짐', frames: [[2, 0.6, { ...stand, armL: [70, 95], legR: [48, -112], armR: [0, 20], footR: -60 }], [0.4, 0.6, { ...stand, armL: [70, 95] }]] } },
  },

  // ───────────── 유산소·다이어트 ─────────────
  {
    id: 'jack', name: '팔벌려뛰기', cat: 'cardio', part: '전신', work: ['arm', 'leg'], view: 'front', quiet: false,
    unit: 'reps', amount: 20, met: 7.5, minRep: 0.3, need: ['shoulder', 'elbow', 'wrist', 'hip', 'ankle'], arc: { at: 'shoulder', target: 140, both: true },
    how: ['차렷 자세로 서요.', '뛰면서 발을 어깨보다 넓게, 팔은 머리 위로 벌려요.', '다시 뛰면서 처음 자세로 돌아와요.'],
    care: '무릎을 살짝 굽혀 부드럽게 착지해요. 매트를 깔면 소음이 줄어요.',
    rest: 0, target: 1, hard: 1,
    signal: m => {
      const arm = (Math.min(m.L.shoulder, m.R.shoulder) - 30) / 108, leg = (m.feet - 0.95) / 0.7;
      return { v: Math.min(arm, leg), parts: { arm, leg } };
    },
    partial: p => (p.arm < p.leg ? '팔을 머리 위까지' : '발을 더 넓게 벌려요'),
    checks: [{ id: 'bentArm', msg: '팔을 쭉 펴요', when: 'deep', joints: ['elbowL', 'elbowR'], cost: 10, test: m => Math.min(m.L.elbow, m.R.elbow) < 110 }],
    demo: { bounds: WIDE, frames: [[0.18, 0.4, { ...stand, arm: [12, 8], leg: [2, 2] }], [0.18, 0.4, { hip: [0, -0.485], arm: [152, 166], leg: [21, 21] }]], partial: { hip: [0, -0.485], arm: [82, 88], leg: [21, 21] }, bad: { name: '팔이 굽음', frames: [[0.2, 0.4, { ...stand, arm: [12, 8], leg: [2, 2] }], [0.4, 0.4, { hip: [0, -0.485], arm: [142, 245], leg: [21, 21] }]] } },
  },
  {
    id: 'stepjack', name: '스텝 잭', cat: 'cardio', part: '전신', work: ['arm', 'leg'], view: 'front', quiet: true,
    unit: 'reps', amount: 20, met: 3.8, minRep: 0.4, need: ['shoulder', 'elbow', 'wrist', 'hip', 'ankle'], arc: { at: 'shoulder', target: 140, both: true },
    how: ['차렷 자세로 서요.', '한 발을 옆으로 디디면서 두 팔을 머리 위로 올려요.', '돌아온 뒤 반대쪽 발로 바꿔요.'],
    care: '뛰지 않고 발을 가볍게 디뎌요.',
    rest: 0, target: 1, hard: 1,
    signal: m => {
      const arm = (Math.min(m.L.shoulder, m.R.shoulder) - 30) / 108, leg = (m.feet - 0.9) / 0.45;
      return { v: Math.min(arm, leg), parts: { arm, leg } };
    },
    partial: p => (p.arm < p.leg ? '팔을 머리 위까지' : '발을 더 옆으로 디뎌요'),
    checks: [{ id: 'bentArm', msg: '팔을 쭉 펴요', when: 'deep', joints: ['elbowL', 'elbowR'], cost: 10, test: m => Math.min(m.L.elbow, m.R.elbow) < 110 }],
    demo: { bounds: WIDE, frames: [[0.2, 0.6, { ...stand, arm: [12, 8] }], [0.25, 0.6, { hip: [0.04, -0.505], arm: [152, 166], legL: foot(0.26, 1), legR: foot(-0.07, 1) }], [0.2, 0.6, { ...stand, arm: [12, 8] }], [0.25, 0.6, { hip: [-0.04, -0.505], arm: [152, 166], legL: foot(0.07, 1), legR: foot(-0.26, 1) }]], partial: { hip: [0.04, -0.505], arm: [82, 88], legL: foot(0.26, 1), legR: foot(-0.07, 1) } },
  },
  {
    id: 'highknee', name: '제자리 무릎 들기', cat: 'cardio', part: '배·허벅지', work: ['thigh', 'core'], view: 'front', quiet: true,
    unit: 'reps', sides: 'both', amount: 30, met: 3.8, minRep: 0.25, arc: { at: 'hip', bySide: true },
    how: ['발을 골반 너비로 벌리고 서요.', '한쪽 무릎을 골반 높이까지 들어 올려요.', '내리고 바로 반대쪽 무릎을 들어요.'],
    care: '천천히 걷듯이 하면 조용해요. 몸을 뒤로 젖히지 않아요.',
    rest: 0.68, target: 0.26, partial: '무릎을 더 높이 들어요',
    signal: (m, s) => m[s].kneeDrop,
    checks: [{ id: 'tilt', msg: '상체를 똑바로 세워요', joints: ['shoulderL', 'shoulderR'], test: m => Math.abs(m.tilt) > 14 }],
    demo: { frames: [[0.05, 0.35, stand], [0.12, 0.35, { ...stand, legL: [40, 0, 0.12, 0.9], armR: [20, 130], armL: [15, 30] }], [0.05, 0.35, stand], [0.12, 0.35, { ...stand, legR: [40, 0, 0.12, 0.9], armL: [20, 130], armR: [15, 30] }]], partial: { ...stand, legL: [20, 0, 0.55, 0.95] }, bad: { name: '몸이 기욺', frames: [[0.1, 0.5, stand], [0.4, 0.5, { ...stand, t: -20, legL: [40, 0, 0.12, 0.9] }]] } },
  },
  {
    id: 'crosscrunch', name: '서서 무릎과 팔꿈치 닿기', cat: 'cardio', part: '배·옆구리', work: ['core', 'thigh'], view: 'front', quiet: true,
    unit: 'reps', sides: 'both', amount: 20, met: 3.8, minRep: 0.35, need: ['shoulder', 'elbow', 'hip', 'knee', 'ankle'],
    how: ['손을 귀 옆에 두고 서요.', '한쪽 무릎을 들며 반대쪽 팔꿈치를 가까이 가져가요.', '몸을 세운 뒤 반대쪽도 해요.'],
    care: '목을 손으로 당기지 말고 배의 힘으로 굽혀요.',
    rest: 0, target: 1, partial: p => (p.knee < p.near ? '무릎을 더 높이 들어요' : '팔꿈치를 무릎 쪽으로'),
    signal: (m, s) => {
      const e = m.P['elbow' + other(s)], k = m.P['knee' + s];
      const near = (1.6 - Math.hypot(e.x - k.x, e.y - k.y) / m.torso) / 0.65, knee = (0.68 - m[s].kneeDrop) / 0.38;
      return { v: Math.min(near, knee), parts: { near, knee } };
    },
    checks: [],
    demo: { frames: [[0.1, 0.55, { ...stand, arm: [105, 232] }], [0.2, 0.55, { ...stand, t: 12, ts: 0.86, armR: [-38, 170], armL: [105, 232], legL: [165, -6, 0.16, 0.9] }], [0.1, 0.55, { ...stand, arm: [105, 232] }], [0.2, 0.55, { ...stand, t: -12, ts: 0.86, armL: [-38, 170], armR: [105, 232], legR: [165, -6, 0.16, 0.9] }]], partial: { ...stand, t: 11, ts: 0.92, armR: [18, 190], armL: [105, 232], legL: [30, -4, 0.3, 0.9] } },
  },
  {
    id: 'climber', name: '마운틴 클라이머', cat: 'cardio', part: '배·전신', work: ['core', 'thigh'], view: 'side', floor: true, quiet: true,
    unit: 'reps', sides: 'both', amount: 20, met: 7.5, minRep: 0.25, need: ['shoulder', 'hip', 'knee'], arc: { at: 'hip', bySide: true, target: 95 },
    how: ['손을 어깨 아래에 짚고 엎드려요.', '한쪽 무릎을 가슴 쪽으로 당겨요.', '다리를 바꿔 가며 이어서 해요.'],
    care: '손목이 아프면 주먹을 쥐거나 의자에 손을 짚고 해요.',
    rest: 158, target: 98, partial: '무릎을 가슴 쪽으로 더',
    ready: m => (m.flat > 48 ? '손을 짚고 엎드려요' : null),
    signal: (m, s) => m[s].hip,
    checks: [{ id: 'pike', msg: '엉덩이를 낮춰요', joints: ['hipL', 'hipR'], when: 'always', after: 0.6, test: m => m.flat > 5 && m.P['hip' + m.S].y < m.P['shoulder' + m.S].y - 0.12 * m.torso }],
    demo: (() => {
      const s = straight(20, -0.5, -0.07), base = { t: s.t, hip: s.hip, arm: hand(0.22, -0.02), foot: 5, n: 75 };
      const back = foot(-0.5, 1, -0.07), fwd = foot(-0.08, 1, -0.06);
      return { bounds: FLOOR_VIEW, frames: [[0.12, 0.35, { ...base, legR: back, legL: fwd }], [0.12, 0.35, { ...base, legR: fwd, legL: back }]] };
    })(),
  },

  // ───────────── 근력 ─────────────
  {
    id: 'squat', name: '스쿼트', cat: 'strength', part: '허벅지·엉덩이', work: ['thigh'], view: 'side', quiet: true,
    unit: 'reps', amount: 12, met: 5, slow: 1, arc: { at: 'knee' },
    how: ['옆모습이 보이게 서서 발을 어깨너비로 벌려요.', '의자에 앉듯 엉덩이를 뒤로 빼며 내려가요.', '발바닥 전체로 밀며 일어나요.'],
    care: '무릎이 아프면 덜 앉아요. 발뒤꿈치가 뜨지 않게 해요.',
    rest: 160, target: 102, hard: 1.15, partial: '조금만 더 앉아요',
    signal: m => m.near.knee,
    checks: [
      { id: 'lean', msg: '가슴을 세워요', joints: ['shoulderL', 'shoulderR'], when: 'deep', test: m => m.lean > 52 },
      { id: 'kneeForward', msg: '엉덩이를 더 뒤로', joints: ['kneeL', 'kneeR'], when: 'deep', test: m => (m.P['knee' + m.S].x - m.P['toe' + m.S].x) * m.facing > 0.2 * m.torso },
    ],
    demo: { frames: [[0.35, 1.2, stand], [0.35, 1.1, { hip: [-0.12, -0.35], t: 36, n: 16, arm: [80, 88], leg: foot(0) }]], partial: { hip: [-0.08, -0.43], t: 24, n: 10, arm: [50, 60], leg: foot(0) }, bad: { name: '상체를 많이 숙임', frames: [[0.35, 1.2, stand], [0.35, 1.1, { hip: [-0.17, -0.37], t: 68, n: 60, arm: [60, 70], leg: foot(0) }]] } },
  },
  {
    id: 'widesquat', name: '와이드 스쿼트', cat: 'strength', part: '허벅지 안쪽', work: ['thigh'], view: 'front', quiet: true,
    unit: 'reps', amount: 12, met: 5, slow: 1,
    how: ['카메라를 보고 발을 어깨보다 넓게 벌려요.', '발끝과 무릎을 같은 쪽으로 향하게 해요.', '상체를 세운 채 앉았다 일어나요.'],
    care: '무릎이 안쪽으로 모이지 않게 해요.',
    rest: 0.72, target: 0.38, hard: 1.15, partial: '조금만 더 앉아요',
    ready: m => (m.feet < 1.35 ? '발을 더 넓게 벌려요' : null),
    signal: m => (m.L.kneeDrop + m.R.kneeDrop) / 2,
    checks: [
      { id: 'valgus', msg: '무릎을 바깥으로', joints: ['kneeL', 'kneeR'], when: 'deep', test: m => m.knees < m.feet * 0.78 },
      { id: 'tilt', msg: '몸을 가운데로', joints: ['shoulderL', 'shoulderR'], when: 'deep', test: m => Math.abs(m.tilt) > 11 },
    ],
    demo: { frames: [[0.35, 1.2, { hip: [0, -0.49], arm: [20, 330], leg: foot(0.2) }], [0.35, 1.1, { hip: [0, -0.33], arm: [20, 330], leg: foot(0.2) }]], partial: { hip: [0, -0.43], arm: [20, 330], leg: foot(0.2) }, bad: { name: '무릎이 안으로 모임', frames: [[0.35, 1.2, { hip: [0, -0.495], arm: [20, 330], leg: [17, 17] }], [0.35, 1.1, { hip: [0, -0.34], arm: [20, 330], leg: [10, 31, 0.4, 1] }]] } },
  },
  {
    id: 'lunge', name: '런지', cat: 'strength', part: '허벅지·엉덩이', work: ['thigh'], view: 'side', quiet: true,
    unit: 'reps', amount: 10, met: 3.8, slow: 1, arc: { at: 'knee', front: true },
    how: ['옆모습이 보이게 서서 한 발을 크게 앞으로 내디뎌요.', '두 무릎을 굽혀 몸을 곧게 내려요.', '올라온 뒤 발을 바꿔요.'],
    care: '흔들리면 벽이나 의자를 짚어요.',
    rest: 158, target: 108, hard: 1.12, partial: '무릎을 더 굽혀요',
    ready: m => (Math.abs(m.P.ankleL.x - m.P.ankleR.x) < 0.45 * m.torso ? '한 발을 앞으로 크게' : null),
    sideOf: m => ((m.P.ankleL.x - m.P.ankleR.x) * m.facing > 0 ? 'L' : 'R'),
    signal(m) { return m[this.sideOf(m)].knee; },
    checks: [
      { id: 'lean', msg: '상체를 세워요', joints: ['shoulderL', 'shoulderR'], when: 'deep', test: m => m.lean > 26 },
      { id: 'backKnee', msg: '뒤 무릎도 굽혀요', joints: ['kneeL', 'kneeR'], when: 'deep', test: m => Math.max(m.L.knee, m.R.knee) > 140 },
    ],
    demo: (() => {
      const up = a => ({ hip: [-0.02, -0.47], arm: [6, 5], ['leg' + a]: foot(0.2), ['leg' + other(a)]: foot(-0.24, 1, -0.07), ['foot' + other(a)]: 25 });
      const down = a => ({ ...up(a), hip: [-0.01, -0.31], t: 4 });
      return { bounds: { x0: -0.5, x1: 0.5, y0: -1.05, y1: 0.05 }, frames: [[0.25, 1, up('R')], [0.3, 1, down('R')], [0.25, 0.4, up('R')], [0.2, 0.4, stand], [0.25, 1, up('L')], [0.3, 1, down('L')], [0.25, 0.4, up('L')], [0.2, 0.4, stand]], partial: { ...up('R'), hip: [-0.02, -0.405] }, partialFrom: up('R'), bad: { name: '상체를 숙임', frames: [[0.35, 1.1, up('R')], [0.35, 1.1, { ...down('R'), t: 38 }]] } };
    })(),
  },
  {
    id: 'wallpush', name: '벽 푸시업', cat: 'strength', part: '가슴·팔', work: ['arm'], view: 'side', quiet: true, prop: '벽',
    unit: 'reps', amount: 12, met: 3, slow: 1, need: ['shoulder', 'elbow', 'wrist', 'hip', 'ankle'], arc: { at: 'elbow' },
    how: ['벽에서 한 걸음 떨어져 어깨높이로 손을 짚어요.', '몸을 곧게 편 채 가슴을 벽 쪽으로 보내요.', '벽을 밀며 돌아와요.'],
    care: '미끄러운 양말을 신고 하지 않아요.',
    rest: 150, target: 98, partial: '벽 쪽으로 조금 더',
    ready: m => (m.near.wristUp < -0.45 ? '손을 어깨높이로 짚어요' : null),
    signal: m => m.near.elbow,
    checks: [{ id: 'bodyLine', msg: '몸을 일직선으로', joints: ['hipL', 'hipR'], when: 'deep', test: m => m.near.line < 156 }],
    demo: (() => {
      const at = slope => { const s = straight(90 - slope, -0.12, G); return { t: s.t, hip: s.hip, leg: foot(-0.12), foot: 78, arm: hand(0.32, -0.74) }; };
      return { wall: 0.34, bounds: { x0: -0.4, x1: 0.42, y0: -1.05, y1: 0.05 }, frames: [[0.35, 1.1, at(10)], [0.35, 1.1, at(17)]], partial: at(13.4), bad: { name: '엉덩이가 빠짐', frames: [[0.35, 1.1, at(10)], [0.35, 1.1, { ...at(17), hip: [-0.1, -0.505], t: 47 }]] } };
    })(),
  },
  {
    id: 'pushup', name: '푸시업', cat: 'strength', part: '가슴·팔', work: ['arm'], view: 'side', floor: true, quiet: true,
    unit: 'reps', amount: 8, met: 3.8, slow: 0.9, need: ['shoulder', 'elbow', 'wrist', 'hip', 'knee'], arc: { at: 'elbow' },
    how: ['손을 어깨보다 조금 넓게 짚고 엎드려요. 힘들면 무릎을 바닥에 대요.', '몸을 곧게 편 채 팔꿈치를 굽혀 내려가요.', '바닥을 밀며 올라와요.'],
    care: '허리가 처지면 바로 무릎을 대고 해요.',
    rest: 150, target: 98, hard: 1.12, partial: '가슴을 더 내려요',
    ready: m => (m.flat > 42 ? '손을 짚고 엎드려요' : null),
    signal: m => m.near.elbow,
    checks: [
      { id: 'sag', msg: '배에 힘, 허리를 펴요', joints: ['hipL', 'hipR'], after: 0.3, test: m => bodyLine(m) < -22 },
      { id: 'pike', msg: '엉덩이를 낮춰요', joints: ['hipL', 'hipR'], after: 0.3, test: m => bodyLine(m) > 27 },
    ],
    demo: (() => {
      const at = slope => ({ ...straight(slope, -0.5, -0.07), arm: hand(0.22, -0.02), n: 78 });
      return { bounds: FLOOR_VIEW, frames: [[0.35, 1.1, at(20)], [0.35, 1.1, at(11)]], partial: at(15.6), bad: { name: '엉덩이가 솟음', frames: [[0.35, 1.1, { ...at(20), hip: [-0.05, -0.38], t: 84 }], [0.35, 1.1, { ...at(11), hip: [-0.04, -0.33], t: 104 }]] } };
    })(),
  },
  {
    id: 'bridge', name: '브릿지', cat: 'strength', part: '엉덩이·허리', work: ['thigh', 'core'], view: 'side', floor: true, quiet: true,
    unit: 'reps', amount: 12, met: 2.8, slow: 1, need: ['shoulder', 'hip', 'knee'], arc: { at: 'hip', target: 170 },
    how: ['등을 대고 누워 무릎을 세워요.', '엉덩이를 들어 어깨부터 무릎까지 곧게 만들어요.', '1초 멈춘 뒤 천천히 내려요.'],
    care: '허리를 꺾지 말고 엉덩이 힘으로 들어요.',
    rest: -0.4, target: -0.07, hard: 1.1, partial: '엉덩이를 더 들어요',
    adaptive: 'rest', restRange: [-0.45, -0.18],      // 누웠을 때의 값은 체형과 무릎 각도에 따라 다르다
    ready: m => (m.flat > 50 ? '등을 대고 누워요' : m.near.knee > 135 ? '무릎을 세워요' : null),
    signal: m => m.hipLift,          // 엉덩이가 어깨-무릎 선까지 올라왔는지
    checks: [{ id: 'footFar', msg: '발을 엉덩이 가까이', joints: ['ankleL', 'ankleR'], when: 'deep', test: m => m.near.knee > 122 }],
    demo: (() => {
      const at = q => ({ hip: [-0.29 + 0.29 * Math.cos(q * RAD), -0.06 - 0.29 * Math.sin(q * RAD)], t: -(90 + q), n: -90, arm: [88, 88], leg: foot(0.2) });
      return { bounds: LIE_VIEW, frames: [[0.35, 1, at(2)], [0.7, 1, at(27)]], partial: at(14) };
    })(),
  },
  {
    id: 'crunch', name: '크런치', cat: 'strength', part: '배', work: ['core'], view: 'side', floor: true, quiet: true,
    unit: 'reps', amount: 12, met: 2.8, slow: 1, need: ['shoulder', 'hip', 'knee'], adaptive: 'shift',
    how: ['등을 대고 누워 무릎을 세우고 손은 가슴에 둬요.', '숨을 내쉬며 어깨와 날개뼈만 들어 올려요.', '천천히 내려와요.'],
    care: '목을 당기지 말고 시선은 천장 쪽에 둬요.',
    rest: 6, target: 22, partial: '날개뼈까지 들어요',
    ready: m => (m.flat > 65 ? '등을 대고 누워요' : null),
    signal: m => m.flat,
    checks: [{ id: 'tooHigh', msg: '윗등만 들어도 돼요', joints: ['shoulderL', 'shoulderR'], when: 'deep', test: m => m.flat > 48 }],
    demo: (() => {
      const at = q => ({ hip: [0, -0.06], t: -(90 - q), n: -(90 - q * 1.5), arm: [70, 225], leg: foot(0.2) });
      return { bounds: LIE_VIEW, frames: [[0.35, 1, at(1)], [0.4, 1, at(28)]], partial: at(14), bad: { name: '끝까지 일어남', frames: [[0.35, 1, at(1)], [0.4, 1, at(62)]] } };
    })(),
  },
  {
    id: 'plank', name: '플랭크', cat: 'strength', part: '배·전신', work: ['core'], view: 'side', floor: true, quiet: true,
    unit: 'hold', amount: 30, met: 2.8, need: ['shoulder', 'hip', 'knee'], arc: { at: 'hip', target: 180 },
    how: ['팔꿈치를 어깨 아래에 두고 엎드려요.', '머리부터 발뒤꿈치까지 곧게 만들어요.', '배에 힘을 주고 숨을 계속 쉬어요.'],
    care: '허리가 아프면 멈추고 무릎을 대요. 숨을 참지 않아요.',
    pose: m => {
      if (m.flat > 38) return { ok: false, hint: '팔꿈치를 대고 엎드려요', progress: 0.2 };
      const b = bodyLine(m), joints = ['hipL', 'hipR'];
      if (b < -17) return { ok: false, id: 'sag', hint: '배에 힘, 허리를 펴요', joints };
      if (b > 24) return { ok: false, id: 'pike', hint: '엉덩이를 낮춰요', joints };
      if (m.near.knee < 135) return { ok: false, id: 'knee', hint: '무릎을 펴요', joints: ['kneeL', 'kneeR'] };
      return { ok: true };
    },
    demo: (() => {
      const ok = { ...straight(9, -0.5, -0.07), arm: [0, 90], n: 82 };
      return { bounds: FLOOR_VIEW, frames: [[1.5, 1, ok], [1.5, 1, { ...ok, hip: [ok.hip[0], ok.hip[1] - 0.006] }]], bad: { name: '허리가 처짐', frames: [[2.5, 0.5, { ...ok, hip: [-0.03, -0.04], t: 58 }], [0.5, 0.5, ok]] } };
    })(),
  },
  {
    id: 'wallsit', name: '벽 앉기', cat: 'strength', part: '허벅지', work: ['thigh'], view: 'side', quiet: true, prop: '벽',
    unit: 'hold', amount: 30, met: 2.8, arc: { at: 'knee', target: 110 },
    how: ['벽에 등을 대고 옆모습이 보이게 서요.', '무릎이 ㄱ자가 될 때까지 미끄러져 내려가요.', '등을 벽에 붙인 채 버텨요.'],
    care: '무릎이 아프면 조금 올라와요.',
    pose: m => {
      if (m.near.knee > 122) return { ok: false, hint: '조금 더 내려가요', progress: Math.min(1, (180 - m.near.knee) / 58) };
      if (m.near.knee < 68) return { ok: false, id: 'low', hint: '조금 올라와요', joints: ['kneeL', 'kneeR'] };
      if (Math.abs(m.lean) > 20) return { ok: false, id: 'lean', hint: '등을 벽에 붙여요', joints: ['shoulderL', 'shoulderR'] };
      return { ok: true };
    },
    demo: { wall: -0.13, bounds: { x0: -0.4, x1: 0.45, y0: -1.05, y1: 0.05 }, frames: [[0.4, 1.4, { ...stand, hip: [-0.05, -0.5], leg: foot(0.1) }], [2.4, 1.4, { hip: [-0.05, -0.29], arm: [12, 20], leg: foot(0.19) }]], bad: { name: '상체를 숙임', frames: [[2.2, 0.6, { hip: [-0.05, -0.29], t: 34, arm: [30, 30], leg: foot(0.19) }], [0.4, 0.6, { ...stand, hip: [-0.05, -0.5], leg: foot(0.1) }]] } },
  },
  {
    id: 'sideleg', name: '서서 옆으로 다리 들기', cat: 'strength', part: '엉덩이 옆', work: ['leg'], view: 'front', quiet: true,
    unit: 'reps', sides: 'both', amount: 20, met: 2.8, need: ['shoulder', 'hip', 'ankle'],
    how: ['벽이나 의자를 가볍게 짚고 카메라를 봐요.', '무릎을 편 채 한쪽 다리를 옆으로 들어요.', '천천히 내리고 반대쪽도 해요.'],
    care: '높이보다 몸을 세우는 것이 중요해요.',
    rest: 7, target: 24, partial: '다리를 조금 더 높이',
    signal: (m, s) => m[s].legOut,
    checks: [{ id: 'tilt', msg: '상체를 똑바로 세워요', joints: ['shoulderL', 'shoulderR'], when: 'deep', test: m => Math.abs(m.tilt) > 11 }],
    demo: { bounds: { x0: -0.5, x1: 0.5, y0: -1.05, y1: 0.05 }, frames: [[0.2, 0.7, stand], [0.3, 0.7, { ...stand, arm: [28, 20], legL: [32, 32] }], [0.2, 0.7, stand], [0.3, 0.7, { ...stand, arm: [28, 20], legR: [32, 32] }]], partial: { ...stand, legL: [19, 19] }, bad: { name: '몸이 기욺', frames: [[0.3, 0.8, stand], [0.4, 0.8, { ...stand, t: -18, legL: [32, 32] }]] } },
  },
  {
    id: 'curl', name: '물병 이두컬', cat: 'strength', part: '팔 앞쪽', work: ['upperArm'], view: 'front', frame: 'upper', quiet: true, prop: '물병', bottle: true,
    unit: 'reps', amount: 12, met: 3.5, slow: 1, need: ['shoulder', 'elbow', 'wrist'], arc: { at: 'elbow', both: true },
    how: ['물병을 들고 손바닥이 앞을 보게 서요.', '팔꿈치를 옆구리에 붙인 채 물병을 어깨까지 올려요.', '천천히 내려요.'],
    care: '뚜껑을 꼭 닫아요. 500mL부터 시작해요.',
    rest: 145, target: 68, partial: '어깨까지 올려요',
    signal: m => Math.max(m.L.elbow, m.R.elbow),
    checks: [{ id: 'elbowOut', msg: '팔꿈치를 몸에 붙여요', joints: ['elbowL', 'elbowR'], when: 'deep', test: m => Math.max(m.L.shoulder, m.R.shoulder) > 42 }],
    demo: { frames: [[0.3, 1, { ...stand, arm: [10, 12] }], [0.35, 1, { ...stand, arm: [10, 168, 1, 0.85] }]], partial: { ...stand, arm: [10, 92, 1, 0.8] }, bad: { name: '팔꿈치가 벌어짐', frames: [[0.3, 1, { ...stand, arm: [10, 12] }], [0.35, 1, { ...stand, arm: [62, 210] }]] } },
  },
  {
    id: 'press', name: '물병 숄더 프레스', cat: 'strength', part: '어깨', work: ['arm'], view: 'front', frame: 'upper', quiet: true, prop: '물병', bottle: true,
    unit: 'reps', amount: 10, met: 3.5, slow: 1, need: ['shoulder', 'elbow', 'wrist'], arc: { at: 'elbow', both: true },
    how: ['물병을 귀 옆 높이에 들어요.', '두 팔을 위로 쭉 밀어 올려요.', '귀 옆까지 천천히 내려요.'],
    care: '물병을 놓치지 않게 꼭 쥐어요. 허리를 젖히지 않아요.',
    rest: 0.62, target: 1.3, hard: 1.05, partial: '팔을 끝까지 펴요',
    // 상체만 보일 때도 되도록 몸통 대신 어깨너비를 기준으로 잰다
    ready: m => (Math.min(m.P.shoulderL.y - m.P.wristL.y, m.P.shoulderR.y - m.P.wristR.y) < -0.1 * m.shoulderWidth ? '물병을 귀 옆으로' : null),
    signal: m => Math.min(m.P.shoulderL.y - m.P.wristL.y, m.P.shoulderR.y - m.P.wristR.y) / m.shoulderWidth,
    checks: [{ id: 'uneven', msg: '두 팔을 같은 높이로', joints: ['wristL', 'wristR'], after: 0.35, test: m => Math.abs(m.P.wristL.y - m.P.wristR.y) > 0.3 * m.shoulderWidth }],
    demo: { bounds: WIDE, frames: [[0.3, 1, { ...stand, arm: [62, 186] }], [0.35, 1, { ...stand, arm: [168, 178] }]], partial: { ...stand, arm: [105, 183] }, bad: { name: '한쪽만 올라감', frames: [[0.3, 1, { ...stand, arm: [62, 186] }], [0.5, 1, { ...stand, armL: [168, 178], armR: [105, 183] }]] } },
  },
];

export const byId = Object.assign(Object.create(null), Object.fromEntries(EXERCISES.map(e => [e.id, e])));
export const CATS = {
  stretch: { name: '스트레칭', note: '몸을 풀고 긴장을 덜어요' },
  cardio: { name: '유산소·다이어트', note: '숨이 차게 움직여요. 심장과 폐를 튼튼하게 해요' },
  strength: { name: '근력', note: '근육에 힘을 길러요' },
};

// ───────────── 체력 측정 ─────────────
export const TESTS = [
  {
    id: 'chair', name: '30초 의자 일어서기', area: '다리 근력', unitName: '회', better: 'up', mode: 'timed', seconds: 30,
    how: ['팔걸이 없는 의자를 벽에 붙이고 옆모습이 보이게 앉아요.', '팔을 가슴에 모으고 끝까지 일어섰다 앉기를 30초 동안 반복해요.', '30초가 끝날 때 일어서 있으면 그것도 1회로 세요.'],
    care: '바퀴 달린 의자는 쓰지 않아요.',
    ex: {
      id: 'chair', name: '의자 일어서기', view: 'side', unit: 'reps', met: 3.5, work: ['thigh'], minRep: 0.5, arc: { at: 'knee' }, chair: [-0.17, -0.24], amount: 99,
      rest: 105, target: 158, signal: m => m.near.knee, partial: '무릎을 끝까지 펴요', checks: [],
      demo: { chair: [-0.17, -0.24], frames: [[0.3, 0.8, { hip: [-0.17, -0.29], t: 8, arm: [30, 215], leg: foot(0.05) }], [0.2, 0.8, { ...stand, hip: [0.02, -0.515], arm: [30, 215], leg: foot(0.04) }]], partial: { hip: [-0.05, -0.47], t: 24, arm: [30, 215], leg: foot(0.05) } },
    },
  },
  {
    id: 'balance', name: '한 발 서기', area: '균형', unitName: '초', better: 'up', mode: 'max', max: 60,
    how: ['카메라를 보고 서서 한 발을 바닥에서 들어요.', '발이 바닥에 닿으면 끝나요. 60초까지 재요.'],
    care: '옆에 짚을 수 있는 벽이나 의자를 두어요.',
    ex: {
      id: 'balance', name: '한 발 서기', view: 'front', unit: 'hold', met: 2.3, work: ['leg'], amount: 60, need: ['shoulder', 'hip', 'knee', 'ankle'],
      pose: m => { const d = Math.abs(m.P.ankleL.y - m.P.ankleR.y) / m.torso; return { ok: d > 0.22, hint: '한 발을 들어요', progress: Math.min(1, d / 0.22) }; },
      demo: { frames: [[0.6, 0.8, stand], [3, 0.8, { ...stand, arm: [40, 45], legL: [14, -8, 0.5, 0.75] }]] },
    },
  },
  {
    id: 'plankmax', name: '플랭크 오래 버티기', area: '몸통 근지구력', unitName: '초', better: 'up', mode: 'max', max: 180,
    how: ['팔꿈치를 대고 엎드려 몸을 곧게 만들어요.', '자세가 2초 넘게 무너지면 끝나요.'],
    care: '허리가 아프면 바로 멈춰요. 3분을 넘기지 않아요.',
    grace: 2, exId: 'plank',
  },
  {
    id: 'flex', name: '앞으로 숙이기 각도', area: '유연성', unitName: '도', better: 'up', mode: 'angle', seconds: 10,
    how: ['옆모습이 보이게 서서 무릎을 편 채 10초 동안 천천히 숙여요.', '엉덩이가 얼마나 접혔는지 각도로 재요.'],
    care: '반동을 주지 않아요. 아프지 않은 곳에서 멈춰요.',
    exId: 'fold', measure: m => (m.near.knee >= 145 ? Math.round(180 - m.near.hip) : null),
  },
];
for (const t of TESTS) { t.ex ??= byId[t.exId]; t.ex.how ??= t.how; }

// ───────────── 준비된 루틴 ───────────── [동작, 양(회 또는 초), 세트]
export const ROUTINES = [
  { id: 'morning', name: '아침 깨우기', cat: 'stretch', note: '자고 일어나 굳은 몸을 천천히 풀어요', rest: 8, items: [['reach', 20], ['neck', 15], ['sidebend', 15], ['chest', 20], ['fold', 20], ['quad', 15], ['reach', 20]] },
  { id: 'desk', name: '책상 앞 풀기', cat: 'stretch', note: '앉아서 할 수 있는 목·가슴 스트레칭', rest: 6, items: [['neck', 15], ['chest', 20], ['neck', 15], ['chest', 25]] },
  { id: 'quiet', name: '조용한 유산소', cat: 'cardio', note: '뛰지 않아 아래층 걱정이 없어요', rest: 25, items: [['reach', 15], ['stepjack', 20], ['highknee', 30], ['crosscrunch', 20], ['stepjack', 24], ['highknee', 40], ['crosscrunch', 24], ['sidebend', 12]] },
  { id: 'sweat', name: '땀나는 유산소', cat: 'cardio', note: '숨이 차게 움직여요. 매트를 깔고 해요', rest: 30, items: [['reach', 15], ['stepjack', 16], ['jack', 25], ['highknee', 40], ['climber', 20], ['jack', 30], ['crosscrunch', 24], ['climber', 24], ['fold', 20]] },
  { id: 'first', name: '처음 근력', cat: 'strength', note: '운동이 처음이거나 오랜만일 때', rest: 35, items: [['reach', 15], ['widesquat', 10, 2], ['wallpush', 10, 2], ['bridge', 12, 2], ['sideleg', 16], ['quad', 15]] },
  { id: 'full', name: '온몸 근력', cat: 'strength', note: '다리, 가슴, 배를 고르게 써요', rest: 40, items: [['stepjack', 16], ['squat', 12, 3], ['pushup', 8, 3], ['lunge', 10, 2], ['crunch', 12, 2], ['plank', 30, 2], ['fold', 20]] },
];

/** 루틴에 걸리는 시간(초) 어림값 */
export function estimate(items, rest) {
  let s = 0, sets = 0;
  for (const [id, amount, n = 1] of items) {
    const ex = byId[id];
    const one = ex.unit === 'hold' ? amount * (ex.sides === 'each' ? 2 : 1) : amount * (ex.minRep ? 1.3 : 3);
    s += n * (one + 8); sets += n;
  }
  return Math.round(s + rest * Math.max(0, sets - 1));
}

export const FAULTS = { partial: '끝까지 가지 않고 돌아옴', fast: '너무 빠르게 함', shoulderUp: '어깨가 따라 올라감', armLow: '팔 높이가 낮음', elbow: '팔꿈치 각도', wrist: '손 방향', knee: '무릎이 굽음', kneeOut: '무릎이 벌어짐', bentArm: '팔이 굽음', tilt: '상체가 옆으로 기욺', pike: '엉덩이가 솟음', sag: '허리가 처짐', lean: '상체를 많이 숙임', kneeForward: '무릎이 발끝보다 많이 나감', valgus: '무릎이 안쪽으로 모임', backKnee: '뒤 무릎이 펴짐', bodyLine: '몸이 꺾임', footFar: '발이 멀리 있음', tooHigh: '너무 많이 일어남', low: '너무 낮게 앉음', elbowOut: '팔꿈치가 벌어짐', uneven: '두 팔 높이가 다름' };
export const ADVICE = { partial: '횟수를 줄이더라도 끝까지 움직여 보세요.', fast: '내려갈 때 둘, 올라올 때 하나를 세며 해 보세요.', shoulderUp: '숨을 내쉬며 어깨를 아래로 내려 보세요.', armLow: '팔꿈치부터 끌어올린다고 생각해 보세요.', elbow: '시범 인형의 팔 모양을 따라 해 보세요.', wrist: '손끝을 천장으로 향해 보세요.', knee: '굽히는 정도를 조금 줄여 보세요.', kneeOut: '두 허벅지를 붙인다고 생각해 보세요.', bentArm: '손끝을 멀리 보낸다고 생각해 보세요.', tilt: '배에 힘을 주고 머리를 천장으로 끌어올려 보세요.', pike: '엉덩이를 어깨 높이까지 낮춰 보세요.', sag: '배꼽을 등 쪽으로 당겨 보세요. 힘들면 무릎을 대요.', lean: '가슴에 적힌 글씨를 앞사람에게 보여 준다고 생각해 보세요.', kneeForward: '뒤에 있는 의자에 앉듯 엉덩이부터 움직여 보세요.', valgus: '무릎을 새끼발가락 쪽으로 밀어 보세요.', backKnee: '몸을 앞이 아니라 아래로 내려 보세요.', bodyLine: '엉덩이와 배에 함께 힘을 줘 보세요.', footFar: '발뒤꿈치가 손끝에 닿을 만큼 당겨 보세요.', tooHigh: '날개뼈가 바닥에서 떨어지면 충분해요.', low: '허벅지가 바닥과 나란한 높이면 충분해요.', elbowOut: '겨드랑이에 수건을 끼웠다고 생각해 보세요.', uneven: '거울을 보듯 화면에서 두 손 높이를 맞춰 보세요.' };
export { SIDE, arcs, other };
