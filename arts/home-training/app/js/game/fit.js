// 화면 맞추기: 온몸이 화면에 들어오게 돕는다. 게임을 하다가도, 설정에서도 연다.
//  웹캠이 찍는 것보다 넓게 보여 줄 수는 없다. 그래서 보이는 크기를 바꾸고, 웹캠이 더 넓게 찍을 수 있는지 시험하고, 몇 걸음 물러설지 알려 준다.
import { store } from '../store.js';
import { icon } from '../ui.js';
import { play } from '../sound.js';
import { say } from '../voice.js';

export const STEPS = 4;                                     // 보이는 크기: 0(찍힌 화면 전체) ~ 4(꽉 차게)
const TALL = 1.6, STEP = 0.5, FULL = 0.9;                   // 어림한 키(m), 한 걸음(m), 화면 높이에서 몸이 차지해도 되는 만큼
const DEG = Math.PI / 180;

/** 온몸의 높이가 화면 높이의 몇 배인지. 몸통 길이로 어림하므로 발이 잘려도 알 수 있다 */
export const heightOf = m => m.torso * 3.5;
/** 머리가 위로, 서 있는 자세인지(옆으로 누운 화면이면 false) */
export const upright = m => !!m && m.flat > 55 && m.hip.y - m.sh.y > m.torso * 0.7 && m.P.nose.y < m.sh.y;

/** 몇 걸음 물러서면 되는지. 보통 웹캠의 위아래 화각(가로로 두면 43도, 세우면 70도)으로 어림한다 */
export function stepsBack(m, turned = false) {
  const h = heightOf(m); if (h <= FULL) return 0;
  const far = x => TALL / (2 * x * Math.tan((turned ? 70 : 43) / 2 * DEG));
  return Math.max(1, Math.ceil((far(FULL) - far(h)) / STEP));
}
/** 지금 화면에 대한 한마디 → [문장, 말투, 그림] */
export function advice(m, turned) {
  if (!m) return ['카메라 앞에 서 주세요', 'wait', 'person'];
  if (!upright(m)) return ['똑바로 서서 카메라를 봐요', 'wait', 'person'];
  const n = stepsBack(m, turned); if (n) return [`약 ${n}걸음 뒤로 가요`, 'fix', 'person'];
  const top = m.P.nose.y - m.torso * 0.4, feet = Math.max(m.P.ankleL.y, m.P.ankleR.y) + m.torso * 0.12;
  if (top < 0) return feet > 1 ? ['약 1걸음 뒤로 가요', 'fix', 'person'] : ['카메라를 조금 위로 올려요', 'fix', 'arrow'];
  if (feet > 1) return ['카메라를 조금 아래로 내려요', 'fix', 'lower'];
  return ['좋아요, 온몸이 보여요', 'good', 'check'];
}

/** T: { ask, me(), camera(), whole(): 늘 전체를 보여 주는 때인지, retake(wide), turn(각도) } — defense.js가 준다. 시험한 값은 잘됐을 때만 저장한다 */
export async function fitView(T) {
  let job = null, note = '한 손을 들어 골라요. 작게 보기를 먼저 하고, 그래도 잘리면 뒤로 가요.', menu = null, closed = false, flash = 0, back = null;
  const cards = () => {
    const { fitView: size, camWide, camTurn } = store.settings, own = T.camera()?.shared, whole = T.whole();
    return [
      { value: 'small', title: '작게 보기', sub: '화면만 작게', art: icon('minus'), again: true, off: whole || size <= 0 }, { value: 'big', title: '크게 보기', sub: '화면만 크게', art: icon('plus'), again: true, off: whole || size >= STEPS },
      ...(own ? [] : [{ value: 'wide', title: camWide ? '원래대로 찍기' : '더 넓게 찍기', sub: '카메라가 넓게', art: icon('wide'), again: true }, { value: 'turn', title: camTurn ? '눕혀 찍기' : '세워 찍기', sub: camTurn ? '웹캠을 다시 눕혀요' : '웹캠을 옆으로 돌려요', art: icon('turn'), again: true }]),
      { value: 'back', title: '다 됐어요', art: icon('check'), tone: 'main' },
    ].map(k => (k.value === 'wide' && camWide ? { ...k, sub: '' } : k));
  };
  const size = () => { const n = store.settings.fitView; return T.whole() || n <= 0 ? '전체' : n >= STEPS ? '꽉 차게' : `크기 ${n + 1}/${STEPS + 1}`; };
  const view = () => ({ title: `화면 맞추기 <small>${size()}</small>`, body: `<p class="hm-note">${note}</p>`, cards: cards() });
  const finish = text => { if (closed) return; back = null; job = null; note = text; flash = 2.5; menu?.update(view()); menu?.rearm(); say(text); };

  const start = kind => {
    const { camWide, camTurn } = store.settings;
    const wide = on => T.retake(on), keep = (k, v, text) => { if (!closed) store.set(k, v); finish(text); }, undo = async text => { await back?.(); finish(text); };
    if (kind === 'turn' && camTurn) { T.turn(0); keep('camTurn', 0, '웹캠을 다시 눕혀 주세요.'); return; }
    if (kind === 'wide' && camWide) { store.set('camWide', false); job = { text: '원래대로 돌리고 있어요', run() {} }; wide(false).then(() => finish('원래대로 찍어요.')); return; }
    if (kind === 'wide') {                                  // 넓게 찍어 보고, 몸이 작아졌을 때만 그대로 둔다. 양옆만 잘라 내는 웹캠도 있다
      const mean = list => list.reduce((a, b) => a + b, 0) / list.length; let list = [], before = 0, wait = 0, ready = true; back = () => wide(false);
      job = { text: '그대로 서 있어요', run(dt) {
        if (!ready) return; const m = T.me(); wait += dt;
        if (upright(m) && (!before || wait > 1)) list.push(m.torso);
        if (list.length >= 12 && !before) { before = mean(list); list = []; ready = false; wide(true).then(() => { ready = true; wait = 0; }); }
        else if (list.length >= 12) { ready = false; if (T.camera().wide && mean(list) < before * 0.92) keep('camWide', true, '더 넓어졌어요.'); else undo('이 카메라는 지금이 가장 넓어요.'); }
        else if (wait > 10) { ready = false; undo('온몸이 보이게 서서 다시 해 봐요.'); }
      } };
      return;
    }
    let time = 0, ok = 0, all = 0, turn = 90; back = () => T.turn(0); T.turn(turn);     // 웹캠을 돌리는 동안 두 방향을 번갈아 보고, 사람이 똑바로 선 쪽으로 정한다
    job = { text: '웹캠을 옆으로 돌려 세워요', run(dt) {
      time += dt; all += dt; ok = upright(T.me()) ? ok + dt : 0;
      if (ok > 1 && T.camera().turn) keep('camTurn', T.camera().turn, '좋아요. 이제 위아래로 넓게 보여요.'); else if (all > 30) undo('돌린 웹캠을 찾지 못했어요. 다시 해 봐요.'); else if (time > 2.5 && !ok) { time = 0; turn = 360 - turn; T.turn(turn); }
    } };
  };
  let said = '', calm = 0;
  try {
    return await T.ask({
      kind: 'fit', state: 'menu', ...view(), voice: '화면 맞추기예요. 온몸이 보이게 서고, 한 손을 들어 골라요.',
      live: dt => {
        job?.run(dt); if (job) return [job.text, 'wait', 'person'];
        if (flash > 0) { flash -= dt; return [note, 'wait', 'person']; }
        const a = advice(T.me(), !!T.camera()?.turn); calm = a[0] === said ? calm + dt : 0; said = a[0]; if (calm > 1 && calm - dt <= 1) say(a[0], 'tip');
        return a;
      },
      onpick: (v, k, m) => {
        menu = m; if (!k.again || job) return;
        if (v === 'small' || v === 'big') { store.set('fitView', Math.min(STEPS, Math.max(0, store.settings.fitView + (v === 'big' ? 1 : -1)))); play('rep', { n: store.settings.fitView + 1 }); m.update(view()); return; }
        start(v); m.rearm();
      },
    });
  } finally { closed = true; await back?.(); }              // 시험하다가 나가면 처음대로 돌린다
}
