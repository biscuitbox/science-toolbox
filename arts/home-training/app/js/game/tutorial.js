// 튜토리얼: 몸으로 배우는 일곱 단계. 화면과 카메라는 defense.js의 것을 그대로 쓰고, 여기에는 순서와 문장만 적는다.
//  어느 단계든 갇히지 않게 시간이 지나면 지원군이 대신해 주고, 기록(횟수·경험치·별)은 남기지 않는다.
import { Judge, visibility } from '../engine.js';
import { byId } from '../exercises.js';
import { say } from '../voice.js';
import { play } from '../sound.js';
import { store } from '../store.js';

const PICKS = ['stepjack', 'highknee'], FOE = 'roll', BLOWS = 3;
const ASK = {
  stepjack: { good: '한 발 옆, 두 팔 머리 위로!', less: '이번엔 팔을 어깨까지만!', shown: '팔이 덜 올라가면 안 나가요', joints: ['shoulderL', 'shoulderR', 'elbowL', 'elbowR'] },
  highknee: { good: '한쪽 무릎을 골반까지!', less: '이번엔 무릎을 조금만!', shown: '무릎이 낮으면 안 나가요', joints: ['hipL', 'hipR', 'kneeL', 'kneeR'] },
};
/** 일부러 덜 움직인 정도(0 = 가만히, 1 = 목표). 팔이나 무릎만 본다 */
const moved = { stepjack: m => (Math.min(m.L.shoulder, m.R.shoulder) - 30) / 108, highknee: m => (0.68 - Math.min(m.L.kneeDrop, m.R.kneeDrop)) / 0.42 };

/** g: Defense, T: 화면 도구. 돌려주는 값: 이어서 할 것('camera' | 'virtual' | null = 성 안 메뉴) */
export async function teach(g, T) {
  const p = g.players[0], f = g.fields[0];
  let ex = byId[PICKS[0]], pressed = null;
  g.act = v => { pressed = v; };
  const press = () => { const v = pressed; pressed = null; return v; };
  const wait = (seconds, moving = false) => T.phase('result', dt => { if (!moving) f.time += dt; return g.time > seconds ? true : undefined; }, () => true);
  const result = async (text, tone, fact, seconds = 2.4, voice = text) => { T.act(); T.tell(text, tone); T.fact(fact, tone); say(voice); await wait(seconds); T.fact(null); };

  /** 동작을 지켜본다. each({ dt, seen, events, tip })가 값을 돌려주면 끝. 안 보이는 동안은 시간이 가지 않는다 */
  async function watch({ ask, button, like, each }) {
    let gone = 0, seen = 0, until = 0, nag = 0;
    p.judge = new Judge(ex, { level: store.settings.level }); p.r = null; p.bad = null; pressed = null; g.ex = ex;
    T.demo(true, like); T.act(); if (g.virtual) { g.source.limit = 0; T.act(...button); } T.tell(ask(), 'wait'); say(ask());
    const tip = (text, tone) => { until = seen + 2.2; T.tell(text, tone); say(text, 'tip'); };
    const end = await T.phase('set', (dt, now, fresh) => {
      const act = press(); if (act === 'virtual' && !g.virtual) return 'virtual';
      if (act && g.virtual && !g.source.play(act)) pressed = act;          // 움직이는 중에 눌렀으면 끝난 뒤에 한다
      const hidden = p.m ? visibility(ex, p.m, { strictView: false }) : '카메라 앞에 서 주세요';
      if (hidden) {
        if ((gone += dt) > 0.8) { p.judge.lost(); p.r = null; T.tell(hidden, 'wait'); if (gone - nag > 6) { nag = gone; say(hidden); } }
        if (gone > 15 && !g.virtual) T.act('카메라 없이 배우기', 'virtual');
        return undefined;
      }
      if (gone > 15 && !g.virtual) T.act();
      gone = nag = 0; seen += dt; if (seen > until) T.tell(ask(), 'wait');
      const r = fresh && p.fresh ? (p.r = p.judge.update(p.m, now / 1000)) : null;
      T.bar(p.r?.progress ?? 0);
      for (const e of r?.events ?? []) if (e.type === 'rep') { T.pop(p); play('rep'); }
      return each({ dt, seen, events: r?.events ?? [], tip });
    }, () => 'skip');
    p.judge = null; p.r = null; T.act(); T.bar(0); T.big(false);
    return end;
  }

  // 1. 서기
  async function stand() {
    let ok = 0, nag = 0; g.ex = ex; g.outline = 'dash';
    const ask = g.virtual ? '가상 인물이 대신 움직여요' : '온몸이 보이게 서요'; T.tell(ask, 'wait'); say(ask);
    const end = await T.phase('place', dt => {
      if (press() === 'virtual') return 'virtual';
      const why = p.m ? visibility(ex, p.m) : '카메라 앞에 서 주세요';
      if (why) { ok = 0; g.outline = 'dash'; T.tell(g.time < 3 ? ask : why, 'wait'); if (g.time > 4 && g.time - nag > 7) { nag = g.time; say(why); } } else { ok += dt; g.outline = 'solid'; if (!g.virtual) T.tell('좋아요, 그대로 있어요', 'good'); }
      if (g.time > 15 && !g.virtual) T.act('카메라 없이 배우기', 'virtual');
      return ok > (g.virtual ? 1.8 : 1) ? true : undefined;
    }, () => 'skip');
    g.outline = null; T.act(); if (end === true) play('done');
    return end;
  }

  // 2. 손을 들어 고르기
  async function choose() {
    const i = await T.pick(PICKS.map(id => ({ canvas: `data-skill="${id}"`, title: byId[id].name })), {
      text: g.virtual ? '카드를 눌러 골라요' : '한 손을 높이 들어 골라요', limit: g.virtual ? 60 : 25, sim: Infinity,
      hint: t => (g.virtual ? null : t > 15 ? '카드를 눌러도 돼요' : t > 8 ? '손을 머리보다 높이 들어요' : null),
    });
    if (i === 'virtual') return i;
    ex = byId[PICKS[i]];
  }

  // 3. 한 번 바르게 = 한 방
  async function once() {
    let told = false;
    f.wave([FOE], { hp: 100, seconds: 14 }); f.foes[0].x = 0.6; f.towers = []; T.num(p, '0', '');
    const end = await watch({ ask: () => ASK[ex.id].good, button: ['바르게 하기', 'good'], each({ seen, events, tip }) {
      for (const e of events) { if (e.type === 'rep') return 'rep'; if (e.type === 'partial') tip(e.message, 'fix'); }
      T.big(seen > 12); if (g.virtual) return seen > 60 ? 'helped' : undefined;
      if (seen > 5 && !told) { told = true; say(ex.how[1]); }
      return seen > 25 ? 'helped' : undefined;
    } });
    if (end === 'virtual') return end;
    if (end === 'rep') T.num(p, 1, '');
    f.build('cardio'); play('build'); await wait(0.45); f.shoot('cardio', 22, { sharp: true }); play('cardio');
    await result('한 번 바르게 = 한 방!', 'good', end === 'rep' ? '별 대포가 깨어났어요' : '이번에는 지원군이 대신 쐈어요', 2.6, '한 번 바르게 하면 한 방이에요.');
  }

  // 4. 일부러 조금만: 모자라면 나가지 않는다
  async function less() {
    let armed = false, peak = 0, over = 0; const ask = ASK[ex.id], d = ex.demo, k = new Judge(ex, { level: store.settings.level }).k;      // k: 설정한 동작 기준(쉬움은 목표가 낮다)
    const end = await watch({ ask: () => ask.less, button: ['조금만 하기', 'partial'], like: { name: '조금만!', frames: [[0.4, 0.8, d.frames[0][2]], [0.5, 0.8, d.partial]] }, each({ seen, tip }) {
      const v = moved[ex.id](p.m) / k;
      if (!armed) armed = v < 0.25; else {
        peak = Math.max(peak, v);
        if (peak >= 0.3 && v < 0.2) { if (peak < 0.96) return 'less'; peak = 0; if (++over > 1) return 'shown'; tip('너무 잘했어요! 조금만 해 봐요', 'good'); }
      }
      return seen > (g.virtual ? 60 : peak >= 0.3 ? 15 : 12) ? 'shown' : undefined;
    } });
    if (end === 'virtual' || end === 'skip') return end;
    p.bad = new Set(ask.joints); play('miss'); T.puff();
    const deg = v => Math.round(30 + 108 * k * v);
    await result(end === 'less' ? '조금 모자라면 안 나가요' : ask.shown, 'fix', end === 'less' && ex.id === 'stepjack' ? `${deg(peak)}° / 목표 ${k === 1 ? ex.arc.target : deg(1)}°` : '횟수도 그대로예요', 2.8);
    p.bad = null; T.demo(false);
  }

  // 5. 몬스터 하나 막기. 탑이 저절로도 쏘지만 마지막 한 방은 언제나 세 번째 동작이다
  async function block() {
    let did = 0, hearts = 5; f.hearts = hearts; f.wave([FOE], { hp: 100, seconds: 14 }); if (!f.towers.length) f.build('cardio');
    T.num(p, '0', `/ ${BLOWS}`); T.blink(); T.fact('몬스터가 닿으면 성문 칸이 줄어요', 'good'); let factEnd = 4.5;
    const foe = f.foes[0], last = () => { if (!f.clear) { f.shoot('cardio', foe.hp, { sharp: true }); play('cardio'); } };
    const end = await watch({ ask: () => ['이불말이를 막아요!', '두 번 더!', '한 번 더!'][did], button: ['한 번 더 하기', 'good'], each({ dt, seen, events, tip }) {
      if (seen > factEnd) T.fact(null);
      foe.hp = Math.max(foe.hp, 10); f.update(dt); if (!f.hearts) f.recover();
      if (f.hearts < hearts) tip('성문에 부딪혔어요, 다시 밀어내요', 'wait'); hearts = f.hearts;
      for (const e of events) {
        if (e.type === 'partial') tip(e.message, 'fix');
        if (e.type !== 'rep') continue;
        did++; T.num(p, did, `/ ${BLOWS}`);
        if (did >= BLOWS) { last(); return 'clear'; }
        f.shoot('cardio', foe.hp / (BLOWS - did + 1) / 1.25, { sharp: e.score >= 95 }); play('cardio'); say(did === 1 ? '두 번 더!' : '한 번 더!');
        if (did === 1) { T.fact('이불말이의 약점은 별 대포예요', 'good'); factEnd = seen + 3; }
      }
      return seen > (g.virtual ? 90 : 35) ? 'helped' : undefined;
    } });
    T.fact(null);
    if (end === 'virtual') return end;
    if (end !== 'clear') last();
    await wait(0.4); play('clear'); await result('막았어요!', 'good', end === 'clear' ? null : '마지막은 지원군이 도왔어요', 1.8);
  }

  // 6. 물결을 막으면 탑이 자란다
  async function tower() {
    T.num(p, '', ''); T.demo(false); f.build('cardio'); play('build');
    await result('별 대포가 더 강해졌어요!', 'good', '물결을 막으면 탑이 서거나 강해져요', 3.6, '별 대포가 더 강해졌어요. 물결을 막으면 탑이 서거나 강해져요.');
  }

  // 7. 두 팔 X로 멈추기
  async function halt() {
    const ask = '두 팔을 가슴 앞에서 X로!'; g.ex = null; T.fact('손끝이 반대쪽 어깨를 향하게 올려요', 'good'); T.tell(ask, 'wait'); say('이번엔 멈추기예요. 두 팔을 가슴 앞에서 엑스로 엇갈려요. 손끝은 반대쪽 어깨를 향해요.');
    if (g.virtual) T.act('X 만들기', 'x'); pressed = null;
    const end = await T.phase('cross', () => {
      const v = press(); if (v === 'virtual') return 'virtual'; if (v === 'x') { g.source.hand = 'X'; T.act(); }
      T.tell(!p.m ? '카메라 앞에 서 주세요' : g.x > 0.2 ? '그대로 있어요' : ask, g.x > 0.2 ? 'good' : 'wait'); if (g.time > 15 && !g.virtual) T.act('카메라 없이 배우기', 'virtual');
      return g.x >= 1 ? 'x' : g.time > (g.virtual ? 60 : 22) ? 'late' : undefined;
    }, () => 'skip');
    if (g.virtual) g.source.hand = null;
    if (end === 'virtual' || end === 'skip') return end;
    play(end === 'x' ? 'done' : 'open');
    await result(end === 'x' ? '잘했어요, 이렇게 멈춰요' : '나중에 천천히 해 봐요', 'good', '다시 할 때는 한 손을 들어 골라요', 3.2, '운동하다 힘들면 이렇게 멈춰요. 다시 할 때는 한 손을 들어 골라요.');
  }

  const steps = [stand, choose, once, less, block, tower, halt];
  for (let i = 0; i < steps.length; i++) {
    T.step(i + 1, steps.length);
    if ((await steps[i]()) === 'virtual') { await T.virtual(); i--; }          // 카메라가 잘 안 되면 가상 인물로 바꿔 같은 단계를 다시
  }
  g.ex = null; g.won = true; T.demo(false);
  await T.show('<h2>준비 끝!</h2><p>바르게 한 번, 탑이 한 방</p><p>안 보이면 몬스터도 기다려요</p><p>힘들면 두 팔로 X</p>', 5, '준비 끝! 바르게 한 번이면 탑이 한 방. 힘들면 두 팔로 엑스를 만들어 멈춰요.');
  for (;;) {                                                             // 고르는 사이 카메라가 빠져 가상으로 바꾸면 카드를 다시 낸다
    const cards = g.virtual ? [{ canvas: 'data-art="camera"', title: '카메라로<br>첫 성' }, { canvas: 'data-art="person"', title: '카메라 없이<br>첫 성' }] : [{ canvas: 'data-art="map"', title: '성 안 보기' }, { canvas: 'data-art="gate"', title: '첫 성 지키기' }];
    const i = await T.pick(cards, { text: g.virtual ? '이제 진짜 성을 지켜요' : '손을 들어 골라요', voice: g.virtual ? '이제 진짜 성을 지켜요.' : '왼손은 성 안 보기, 오른손은 첫 성 지키기. 손을 들어 골라요.', limit: 90, sim: Infinity, late: null });
    if (i !== 'virtual') return i === null ? null : g.virtual ? ['camera', 'virtual'][i] : [null, 'camera'][i];
  }
}
