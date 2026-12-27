// 박자와 구호: 네 박에 친 북을 구호로 바꾼다. 화면 없이 계산만 한다(node로 시험할 수 있다).

/** 북 네 개. 몸동작 하나가 북 하나다 */
export const DRUMS = {
  kung: { name: '쿵', move: '허벅지 치기', shape: 'circle', color: '#f0523d', key: 'D' },
  ttak: { name: '딱', move: '손뼉', shape: 'square', color: '#ffcc38', key: 'F' },
  chaeng: { name: '챙', move: '만세', shape: 'triangle', color: '#3e8ef0', key: 'J' },
  ppi: { name: '삐', move: '양팔 벌리기', shape: 'drop', color: '#fffaea', key: 'K' },
};
export const ORDER = ['kung', 'ttak', 'chaeng', 'ppi'];
const K = 'kung', T = 'ttak', C = 'chaeng', P = 'ppi';

/**
 * 구호. 어느 두 구호를 견주어도 세 박 이상이 다르다. 그래서 한 박을 놓치거나 틀려도 무슨 구호인지 알 수 있다.
 * song: 장독들이 따라 부르는 노래. 한 칸이 한 박이고, 한 박 안의 글자는 고르게 나눠 부른다. [글자, 모음]
 */
export const COMMANDS = {
  march: { name: '전진', beats: [K, T, K, T], song: [[['굴', 'u'], ['러', 'eo']], [['굴', 'u'], ['러', 'eo']], [['앞', 'a'], ['으', 'eu'], ['로', 'o']], [['쿵', 'u']]], tune: [[0, 2], [0, 2], [3, 2, 1], [0]] },
  attack: { name: '공격', beats: [T, T, C, C], song: [[['뚜', 'u'], ['껑', 'eo']], [['열', 'eo'], ['고', 'o']], [['확', 'a']], [['쏴', 'a']]], tune: [[2, 2], [3, 3], [4], [5]] },
  guard: { name: '방어', beats: [K, K, P, P], song: [[['닫', 'a'], ['아', 'a']], [['꾹', 'u']], [['꾹', 'u']], [['꾹', 'u']]], tune: [[2, 1], [0], [1], [0]] },
  charge: { name: '힘 모으기', beats: [P, K, C, K], song: [[['보', 'o'], ['글', 'eu']], [['보', 'o'], ['글', 'eu']], [['부', 'u'], ['글', 'eu']], [['찼', 'a'], ['다', 'a']]], tune: [[0, 1], [1, 2], [2, 3], [4, 4]] },
  burst: { name: '뚜껑 폭발', beats: [C, P, C, P], song: [[['뚜', 'u']], [['껑', 'eo']], [['열', 'eo']], [['린', 'i'], ['다', 'a']]], tune: [[3], [4], [5], [7, 7]] },
};

export const TURN = 4, CYCLE = 8;       // 내 차례 네 박, 장독 차례 네 박

/** 박 사이가 가까우면 창도 좁아진다. 몸은 손가락보다 느려서 더 넉넉하게 본다 */
export function windows(beat, body) {
  return body ? { perfect: Math.min(0.13, beat * 0.22), good: Math.min(0.29, beat * 0.45) } : { perfect: Math.min(0.065, beat * 0.15), good: Math.min(0.14, beat * 0.32) };
}

/** 내 차례 첫 박에서 dt초 떨어진 순간 → { beat, off } */
export function place(dt, beat) { const i = Math.round(dt / beat); return { beat: i, off: dt - i * beat }; }

/**
 * 네 박 동안 친 북으로 구호를 찾는다.
 * hits: [{ drum, beat(0~3), off(초) }], allowed: 쓸 수 있는 구호, body: 몸동작이면 true
 * 몸동작은 자세를 옮기는 길에 다른 북을 스칠 수 있어, 그 박에 맞는 북이 하나라도 있으면 맞은 것으로 본다.
 * 돌려주는 값: { id, right: [맞은 박], perfect: 딱 맞은 박 수 } | { id: null, why }
 */
export function read(hits, beat, { allowed = Object.keys(COMMANDS), body = false, spare = body ? 1 : 0, extra = null } = {}) {
  const w = windows(beat, body), at = [0, 1, 2, 3].map(i => hits.filter(h => h.beat === i));
  if (!hits.some(h => h.beat >= 0 && h.beat < TURN)) return { id: null, why: 'none' };
  const score = beats => {
    let perfect = 0;
    const right = beats.map((drum, i) => {
      const pool = body ? at[i] : at[i].length === 1 ? at[i] : [];
      const best = pool.filter(h => h.drum === drum).sort((a, b) => Math.abs(a.off) - Math.abs(b.off))[0];
      if (!best || Math.abs(best.off) > w.good) return false;
      if (Math.abs(best.off) <= w.perfect) perfect++;
      return true;
    });
    return { right, perfect, n: right.filter(Boolean).length };
  };
  const list = extra ? [['drill', extra]] : allowed.map(id => [id, COMMANDS[id].beats]);
  const [id, top] = list.map(([id, beats]) => [id, score(beats)]).sort((a, b) => b[1].n - a[1].n || b[1].perfect - a[1].perfect)[0];
  if (top.n >= TURN - spare) return { id, ...top };
  // 왜 안 됐는지: 박자가 어긋났는지, 빠졌는지, 없는 구호인지
  const loose = [0, 1, 2, 3].flatMap(i => at[i]).filter(h => Math.abs(h.off) > w.good);
  if (loose.length > 1) return { id: null, why: loose.reduce((s, h) => s + h.off, 0) > 0 ? 'late' : 'early' };
  return { id: null, why: at.filter(a => a.length).length < 3 ? 'few' : 'unknown' };
}

export const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length ? s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 : 0; };
/** 박자 맞추기: 손뼉이 박보다 얼마나 늦게 잡히는지. 들쭉날쭉하면 null */
export function lagOf(offs) {
  if (offs.length < 5) return null;
  const m = median(offs), near = offs.filter(o => Math.abs(o - m) < 0.13);
  return near.length < Math.max(4, offs.length * 0.6) ? null : Math.min(0.5, Math.max(-0.1, median(near)));
}
