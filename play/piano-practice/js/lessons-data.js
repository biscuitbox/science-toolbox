/*
 * 초보자 레슨 교육 과정 (js/lesson.js 가 읽어서 진행한다).
 *
 * 곡 표기법: "음이름옥타브/손가락:박자"  예) C4:1  F4/4:0.5  화음은 C3+E3+G3:4  쉼표는 R:1  마디줄 | 는 무시
 *   손가락을 쓰지 않으면 '도 자리'(엄지~새끼가 도~솔) 번호를 쓴다.
 * 단계(step) 종류
 *   info  설명 { title, html, fig, keys: [[음, 글자, 손]] }
 *   check 스스로 확인 { title, items: [글] }
 *   quiz  손가락 번호 맞히기 { hands: 'R'|'L'|'RL', count }
 *   drill 건반 찾기 { kind: 'name'|'staff'|'finger'|'black', pool: [음], any: 옥타브 상관없음, count, clef, show: 처음부터 자리 표시 }
 *   play  곡 치기 { song, mode: 'wait'|'play'|'rhythm', hand, speed, staff: 'off'|'split'|'full' }
 * 시험(test)은 { pass: 통과 점수, parts: [quiz·drill·play 단계] }
 */
(function (global) {
  'use strict';

  const DO = '도 자리';

  const SONGS = {
    walk: {
      title: '도레미 걷기', bpm: 72,
      right: 'C4:1 D4:1 E4:1 F4:1 | G4:2 G4:2 | G4:1 F4:1 E4:1 D4:1 | C4:4',
    },
    buns: {
      title: '핫 크로스 번 (영국 전래 동요)', bpm: 76,
      right: 'E4:2 D4:2 | C4:4 | E4:2 D4:2 | C4:4 | C4:1 C4:1 C4:1 C4:1 | D4:1 D4:1 D4:1 D4:1 | E4:2 D4:2 | C4:4',
    },
    moon: {
      title: '달빛 아래에서 (프랑스 민요)', bpm: 76,
      right: 'C4:1 C4:1 C4:1 D4:1 | E4:2 D4:2 | C4:1 E4:1 D4:1 D4:1 | C4:4 | C4:1 C4:1 C4:1 D4:1 | E4:2 D4:2 | C4:1 E4:1 D4:1 D4:1 | C4:4',
    },
    beat1: {
      title: '박자 연습 ① 4분음표와 2분음표', bpm: 72,
      right: 'C4:1 C4:1 C4:1 C4:1 | C4:2 C4:2 | C4:1 C4:1 C4:2 | C4:2 C4:1 C4:1',
    },
    beat2: {
      title: '박자 연습 ② 온음표와 쉼표', bpm: 76,
      right: 'C4:4 | C4:2 C4:2 | C4:1 R:1 C4:1 R:1 | C4:1 C4:1 C4:2 | C4:2 R:2 | C4:1 C4:1 C4:1 R:1 | C4:4',
    },
    beatTest: {
      title: '박자 시험', bpm: 76,
      right: 'C4:1 C4:1 C4:2 | C4:1 R:1 C4:2 | C4:2 C4:1 C4:1 | C4:4 | C4:1 C4:1 C4:1 R:1 | C4:2 C4:2 | C4:1 R:1 C4:1 C4:1 | C4:4',
    },
    butterfly: {
      title: '나비야 (독일 민요)', bpm: 84,
      right: 'G4:1 E4:1 E4:2 | F4:1 D4:1 D4:2 | C4:1 D4:1 E4:1 F4:1 | G4:1 G4:1 G4:2 | ' +
        'G4:1 E4:1 E4:1 E4:1 | F4:1 D4:1 D4:2 | C4:1 E4:1 G4:1 G4:1 | E4:1 E4:1 E4:2',
    },
    joy: {
      title: '환희의 송가 (베토벤)', bpm: 84,
      right: 'E4:1 E4:1 F4:1 G4:1 | G4:1 F4:1 E4:1 D4:1 | C4:1 C4:1 D4:1 E4:1 | E4:2 D4:2 | ' +
        'E4:1 E4:1 F4:1 G4:1 | G4:1 F4:1 E4:1 D4:1 | C4:1 C4:1 D4:1 E4:1 | D4:2 C4:2',
    },
    walkL: {
      title: '왼손 도레미 걷기', bpm: 66,
      left: 'C3:1 D3:1 E3:1 F3:1 | G3:2 G3:2 | G3:1 F3:1 E3:1 D3:1 | C3:4',
    },
    moonL: {
      title: '왼손으로 달빛 아래에서', bpm: 72,
      left: 'C3:1 C3:1 C3:1 D3:1 | E3:2 D3:2 | C3:1 E3:1 D3:1 D3:1 | C3:4 | C3:1 C3:1 C3:1 D3:1 | E3:2 D3:2 | C3:1 E3:1 D3:1 D3:1 | C3:4',
    },
    talk: {
      title: '주고받기', bpm: 76,
      right: 'E4:1 D4:1 C4:2 | R:4 | G4:1 F4:1 E4:2 | R:4 | C4:1 D4:1 E4:1 F4:1 | R:4 | G4:2 E4:2 | C4:4',
      left: 'R:4 | E3:1 D3:1 C3:2 | R:4 | G3:1 F3:1 E3:2 | R:4 | G3:1 F3:1 E3:1 D3:1 | R:4 | R:4',
    },
    talk2: {
      title: '메아리', bpm: 80,
      right: 'C4:1 E4:1 G4:2 | R:4 | G4:1 E4:1 C4:2 | R:4 | D4:1 E4:1 F4:2 | R:4 | E4:1 D4:1 C4:2 | R:4',
      left: 'R:4 | C3:1 E3:1 G3:2 | R:4 | G3:1 E3:1 C3:2 | R:4 | D3:1 E3:1 F3:2 | R:4 | E3:1 D3:1 C3:2',
    },
    together: {
      title: '왼손은 길게, 오른손은 걷기', bpm: 66,
      right: 'C4:1 D4:1 E4:1 F4:1 | G4:2 G4:2 | G4:1 F4:1 E4:1 D4:1 | C4:4',
      left: 'C3:4 | G3:4 | G3:4 | C3:4',
    },
    lamb: {
      title: '메리의 어린 양', bpm: 80,
      right: 'E4:1 D4:1 C4:1 D4:1 | E4:1 E4:1 E4:2 | D4:1 D4:1 D4:2 | E4:1 G4:1 G4:2 | ' +
        'E4:1 D4:1 C4:1 D4:1 | E4:1 E4:1 E4:1 E4:1 | D4:1 D4:1 E4:1 D4:1 | C4:4',
      left: 'C3:4 | C3:4 | G3:4 | C3:4 | C3:4 | C3:4 | G3:4 | C3:4',
    },
    eighth: {
      title: '8분음표 연습', bpm: 69,
      right: 'C4:0.5 D4:0.5 E4:1 C4:0.5 D4:0.5 E4:1 | E4:0.5 F4:0.5 G4:1 E4:0.5 F4:0.5 G4:1 | ' +
        'G4:0.5 F4:0.5 E4:0.5 D4:0.5 C4:2 | C4:0.5 E4:0.5 G4:1 C4:2',
    },
    jingle: {
      title: '징글벨 (피어폰트)', bpm: 88,
      right: 'E4:1 E4:1 E4:2 | E4:1 E4:1 E4:2 | E4:1 G4:1 C4:1.5 D4:0.5 | E4:4 | ' +
        'F4:1 F4:1 F4:1.5 F4:0.5 | F4:1 E4:1 E4:1 E4:0.5 E4:0.5 | E4:1 D4:1 D4:1 E4:1 | D4:2 G4:2',
      left: 'C3:4 | C3:4 | C3:4 | C3:4 | F3:4 | C3:4 | G3:4 | G3:4',
    },
    scaleR: {
      title: '오른손 다장조 음계', bpm: 69,
      right: 'C4/1:1 D4/2:1 E4/3:1 F4/1:1 | G4/2:1 A4/3:1 B4/4:1 C5/5:1 | C5/5:1 B4/4:1 A4/3:1 G4/2:1 | F4/1:1 E4/3:1 D4/2:1 C4/1:1',
    },
    scaleL: {
      title: '왼손 다장조 음계', bpm: 66,
      left: 'C3/5:1 D3/4:1 E3/3:1 F3/2:1 | G3/1:1 A3/3:1 B3/2:1 C4/1:1 | C4/1:1 B3/2:1 A3/3:1 G3/1:1 | F3/2:1 E3/3:1 D3/4:1 C3/5:1',
    },
    crossR: {
      title: '엄지 넘기기', bpm: 60,
      right: 'C4/1:1 D4/2:1 E4/3:1 F4/1:1 | E4/3:1 F4/1:1 E4/3:1 F4/1:1 | G4/2:1 F4/1:1 E4/3:1 D4/2:1 | C4/1:4',
    },
    chords: {
      title: '세 가지 화음', bpm: 60,
      left: 'C3/5+E3/3+G3/1:4 | C3/5+F3/2+A3/1:4 | C3/5+E3/3+G3/1:4 | B2/5+F3/2+G3/1:4 | C3/5+E3/3+G3/1:4',
    },
    star: {
      title: '작은별 (화음 반주)', bpm: 76,
      right: 'C4/1:1 C4/1:1 G4/4:1 G4/4:1 | A4/5:1 A4/5:1 G4/4:2 | F4/4:1 F4/4:1 E4/3:1 E4/3:1 | D4/2:1 D4/2:1 C4/1:2 | ' +
        'G4/5:1 G4/5:1 F4/4:1 F4/4:1 | E4/3:1 E4/3:1 D4/2:2 | G4/5:1 G4/5:1 F4/4:1 F4/4:1 | E4/3:1 E4/3:1 D4/2:2 | ' +
        'C4/1:1 C4/1:1 G4/4:1 G4/4:1 | A4/5:1 A4/5:1 G4/4:2 | F4/4:1 F4/4:1 E4/3:1 E4/3:1 | D4/2:1 D4/2:1 C4/1:2',
      left: 'C3/5+E3/3+G3/1:4 | C3/5+F3/2+A3/1:2 C3/5+E3/3+G3/1:2 | C3/5+F3/2+A3/1:2 C3/5+E3/3+G3/1:2 | B2/5+F3/2+G3/1:2 C3/5+E3/3+G3/1:2 | ' +
        'C3/5+E3/3+G3/1:2 C3/5+F3/2+A3/1:2 | C3/5+E3/3+G3/1:2 B2/5+F3/2+G3/1:2 | C3/5+E3/3+G3/1:2 C3/5+F3/2+A3/1:2 | C3/5+E3/3+G3/1:2 B2/5+F3/2+G3/1:2 | ' +
        'C3/5+E3/3+G3/1:4 | C3/5+F3/2+A3/1:2 C3/5+E3/3+G3/1:2 | C3/5+F3/2+A3/1:2 C3/5+E3/3+G3/1:2 | B2/5+F3/2+G3/1:2 C3/5+E3/3+G3/1:2',
    },
  };

  const R5 = [60, 62, 64, 65, 67];
  const L5 = [48, 50, 52, 53, 55];
  const R_KEYS = [[60, '1', 'R'], [62, '2', 'R'], [64, '3', 'R'], [65, '4', 'R'], [67, '5', 'R']];
  const L_KEYS = [[48, '5', 'L'], [50, '4', 'L'], [52, '3', 'L'], [53, '2', 'L'], [55, '1', 'L']];

  const STAGES = ['첫걸음', '오른손', '왼손', '양손'];

  const LEVELS = [
    // ------------------------------------------------------------ 첫걸음
    {
      id: 'posture', stage: 0, title: '앉는 자세와 손 모양', goal: '바르게 앉고, 손가락 번호와 검은건반 묶음을 알아요.', minutes: 10,
      steps: [
        { t: 'info', title: '바르게 앉기', fig: 'posture', html: '<ol><li>의자 <b>앞쪽 절반</b>에 앉아요.</li><li>허리를 펴고 어깨는 <b>힘을 빼요</b>.</li><li>팔꿈치와 손목이 <b>건반 높이</b>와 비슷하게 의자를 맞춰요.</li><li>두 발은 바닥에 붙여요. 배꼽은 건반 <b>한가운데</b>를 봐요.</li></ol>' },
        { t: 'info', title: '손 모양: 달걀을 쥔 것처럼', fig: 'handshape', html: '<p>손안에 <b>달걀 하나</b>를 살짝 쥐었다고 생각하고, 그대로 건반 위에 올려요.</p><ul><li>손가락은 둥글게, <b>손끝</b>으로 눌러요.</li><li>엄지는 <b>옆면 끝</b>으로 눌러요.</li><li>손목이 아래로 꺼지거나 위로 솟지 않게 해요.</li></ul>' },
        { t: 'check', title: '거울 보며 내 자세 확인하기', items: ['의자 앞쪽에 앉고 허리를 폈어요', '어깨를 올렸다가 툭 떨어뜨려 힘을 뺐어요', '손가락이 둥글고 손끝이 건반에 닿아요', '손목이 건반 높이와 비슷해요'] },
        { t: 'info', title: '손가락 번호', fig: 'hands', html: '<p>피아노에서는 손가락을 번호로 불러요. <b>양손 모두 엄지가 1번</b>이고, 새끼손가락이 5번이에요.</p><p>책상 위에 손을 올리고 1, 2, 3, 4, 5 하고 부르며 하나씩 두드려 보세요.</p>' },
        { t: 'quiz', title: '몇 번 손가락일까요?', hands: 'RL', count: 6 },
        { t: 'info', title: '검은건반을 찾아봐요', keys: [[61, '2', 'R'], [63, '2', 'R'], [66, '3', 'R'], [68, '3', 'R'], [70, '3', 'R']], html: '<p>검은건반은 <b>2개 묶음</b>과 <b>3개 묶음</b>이 번갈아 나와요. 이 모양이 건반의 길 안내판이에요.</p><p>아래 건반에서 2가 적힌 묶음과 3이 적힌 묶음을 찾아보세요.</p>' },
        { t: 'drill', title: '검은건반 묶음 찾기', kind: 'black', count: 6 },
      ],
      test: { pass: 80, parts: [{ t: 'quiz', hands: 'RL', count: 6 }, { t: 'drill', kind: 'black', count: 6 }] },
    },
    {
      id: 'names', stage: 0, title: '도레미파솔라시 찾기', goal: '글자가 없어도 흰건반 이름을 알아요.', minutes: 10,
      steps: [
        { t: 'info', title: '"도"는 어디에 있을까요?', keys: [[60, '도', 'R'], [48, '도', 'R'], [72, '도', 'R']], html: '<p><b>검은건반 2개 묶음의 바로 왼쪽</b> 흰건반이 "도"예요.</p><p>건반 한가운데 가까이에 있는 도를 <b>가운데 도</b>라고 불러요. 앞으로 가장 자주 만날 친구예요.</p>' },
        { t: 'drill', title: '여러 곳의 "도" 찾기', kind: 'name', pool: [60], any: true, count: 3, spread: true, show: true },
        { t: 'info', title: '도 · 레 · 미', keys: [[60, '도', 'R'], [62, '레', 'R'], [64, '미', 'R']], html: '<p>검은건반 <b>2개 묶음</b> 둘레에 <b>도 레 미</b>가 있어요.</p><p>레는 검은건반 두 개 <b>사이</b>에 있어요. 순서대로 눌러 보세요.</p>' },
        { t: 'drill', title: '도·레·미 찾기', kind: 'name', pool: [60, 62, 64], any: true, count: 6 },
        { t: 'info', title: '파 · 솔 · 라 · 시', keys: [[65, '파', 'R'], [67, '솔', 'R'], [69, '라', 'R'], [71, '시', 'R']], html: '<p>검은건반 <b>3개 묶음</b> 둘레에 <b>파 솔 라 시</b>가 있어요.</p><p>파는 3개 묶음의 바로 <b>왼쪽</b>, 시는 바로 <b>오른쪽</b>이에요.</p>' },
        { t: 'drill', title: '파·솔·라·시 찾기', kind: 'name', pool: [65, 67, 69, 71], any: true, count: 8 },
      ],
      test: { pass: 80, parts: [{ t: 'drill', kind: 'name', pool: [60, 62, 64, 65, 67, 69, 71], any: true, count: 10 }] },
    },
    // ------------------------------------------------------------ 오른손
    {
      id: 'right5', stage: 1, title: '오른손 다섯 손가락', goal: '오른손을 도 자리에 놓고 다섯 음을 쳐요.', minutes: 15,
      steps: [
        { t: 'info', title: `오른손 ${DO}`, fig: 'handR', keys: R_KEYS, html: '<p>오른손 <b>엄지(1번)를 가운데 도</b>에 올리고, 나머지 손가락을 옆 건반에 하나씩 놓아요.</p><p>한 손가락에 건반 하나! 손을 움직이지 않고도 <b>도 레 미 파 솔</b>을 칠 수 있어요.</p>' },
        { t: 'drill', title: '손가락 번호로 누르기', kind: 'finger', pool: R5, count: 6 },
        { t: 'play', title: '한 음씩 걸어가기', song: 'walk', mode: 'wait', hand: 'right', text: '음표에 적힌 번호의 손가락으로 쳐요. 맞게 칠 때까지 기다려 줘요.' },
        { t: 'play', title: '첫 노래: 핫 크로스 번', song: 'buns', mode: 'wait', hand: 'right', text: '미 · 레 · 도 세 음으로 된 노래예요. 3번, 2번, 1번 손가락을 써요.' },
        { t: 'play', title: '달빛 아래에서', song: 'moon', mode: 'wait', hand: 'right', text: '치지 않는 손가락도 건반 위에 가볍게 올려 두세요.' },
      ],
      test: { pass: 85, parts: [{ t: 'play', song: 'walk', mode: 'wait', hand: 'right' }, { t: 'play', song: 'moon', mode: 'wait', hand: 'right' }] },
    },
    {
      id: 'beat', stage: 1, title: '박자 세기', goal: '4분·2분·온음표와 쉼표를 세며 쳐요.', minutes: 15,
      steps: [
        { t: 'info', title: '음표마다 길이가 달라요', fig: 'values', html: '<ul><li><b>4분음표</b>: 한 박 "하나"</li><li><b>2분음표</b>: 두 박 "하나, 둘"</li><li><b>온음표</b>: 네 박 "하나, 둘, 셋, 넷"</li></ul><p>발끝으로 가볍게 박을 두드리면 훨씬 쉬워요. 긴 음은 박이 끝날 때까지 <b>누르고</b> 있어요.</p>' },
        { t: 'play', title: '딱, 딱! 박자에 맞추기', song: 'beat1', mode: 'rhythm', hand: 'right', staff: 'split', text: '음 높이는 상관없어요. 똑딱 소리를 들으며 아무 건반이나 박자에 맞춰 눌러요.' },
        { t: 'info', title: '쉼표는 "쉬는 소리"예요', fig: 'rests', html: '<p>쉼표가 나오면 손을 떼고 <b>조용히 세요</b>. 쉬는 동안에도 마음속 박은 계속 가요.</p><p>한 마디를 모두 쉴 때는 <b>온쉼표</b>를 써요. 나중에 양손 악보에서 쉬는 손에 자주 나와요.</p>' },
        { t: 'play', title: '쉼표까지 세기', song: 'beat2', mode: 'rhythm', hand: 'right', staff: 'split', text: '쉼표에서는 누르지 않아요. "하나, 쉬고, 셋, 쉬고".' },
      ],
      test: { pass: 75, parts: [{ t: 'play', song: 'beatTest', mode: 'rhythm', hand: 'right', staff: 'split' }] },
    },
    {
      id: 'treble', stage: 1, title: '높은음자리 악보 읽기', goal: '악보에서 도~솔을 보고 바로 찾아요.', minutes: 15,
      steps: [
        { t: 'info', title: '오선과 높은음자리표', fig: 'staffR', html: '<p>줄 다섯 개를 <b>오선</b>이라고 해요. 음표가 <b>위로 갈수록 높은 음</b>, 건반에서는 오른쪽이에요.</p><p>높은음자리표는 주로 <b>오른손</b> 악보예요. 가운데 도는 오선 아래에 <b>짧은 줄</b>을 하나 달고 있어요.</p>' },
        { t: 'drill', title: '도 · 레 · 미 읽기', kind: 'staff', clef: 'R', pool: [60, 62, 64], count: 6, show: true },
        { t: 'drill', title: '도에서 솔까지 읽기', kind: 'staff', clef: 'R', pool: R5, count: 10 },
        { t: 'play', title: '악보만 보고 치기', song: 'moon', mode: 'wait', hand: 'right', staff: 'full', text: '이번에는 떨어지는 음표 없이 악보를 봐요. 빨간 음표가 지금 칠 음이에요.' },
      ],
      test: { pass: 80, parts: [{ t: 'drill', kind: 'staff', clef: 'R', pool: R5, count: 10 }, { t: 'play', song: 'walk', mode: 'wait', hand: 'right', staff: 'full' }] },
    },
    {
      id: 'firstsong', stage: 1, title: '박자에 맞춰 첫 곡', goal: '나비야를 멈추지 않고 끝까지 쳐요.', minutes: 20,
      steps: [
        { t: 'info', title: '틀려도 멈추지 않기', html: '<p>이제부터는 음악이 <b>기다려 주지 않아요</b>. 틀려도 다시 돌아가지 말고 다음 음을 치세요.</p><p>연습 순서는 언제나 이렇게 해요.</p><ol><li><b>👂 듣기</b>로 노래를 익혀요.</li><li><b>기다리기</b>로 음을 익혀요.</li><li><b>🐢 천천히</b> 박자에 맞춰요.</li><li>원래 빠르기로 쳐요.</li></ol>' },
        { t: 'play', title: '나비야: 음 익히기', song: 'butterfly', mode: 'wait', hand: 'right', staff: 'split', text: '솔(5번)에서 시작해요. 천천히 음을 익혀요.' },
        { t: 'play', title: '나비야: 천천히 박자 맞추기', song: 'butterfly', mode: 'play', hand: 'right', staff: 'split', speed: 0.75, text: '똑딱 소리 네 번 뒤에 시작해요.' },
        { t: 'play', title: '나비야: 원래 빠르기', song: 'butterfly', mode: 'play', hand: 'right', staff: 'split', text: '노래하듯이 이어서 쳐 보세요.' },
        { t: 'play', title: '보너스 곡: 환희의 송가', song: 'joy', mode: 'play', hand: 'right', staff: 'split', speed: 0.8, text: '옆 건반으로 차례차례 움직이는 노래예요.' },
      ],
      test: { pass: 75, parts: [{ t: 'play', song: 'butterfly', mode: 'play', hand: 'right', staff: 'split' }] },
    },
    // ------------------------------------------------------------ 왼손
    {
      id: 'left5', stage: 2, title: '왼손 다섯 손가락', goal: '왼손을 도 자리에 놓고 쳐요.', minutes: 15,
      steps: [
        { t: 'info', title: `왼손 ${DO}`, fig: 'handL', keys: L_KEYS, html: '<p>가운데 도보다 <b>한 옥타브 낮은 도</b>에 왼손 <b>새끼손가락(5번)</b>을 놓아요. 그러면 엄지(1번)가 솔에 와요.</p><p>왼손은 오른손과 <b>거울처럼</b> 번호가 반대예요. 새끼손가락에 힘이 들어가 납작해지기 쉬우니 둥글게!</p>' },
        { t: 'drill', title: '왼손 번호로 누르기', kind: 'finger', pool: L5, count: 8 },
        { t: 'play', title: '왼손 걷기', song: 'walkL', mode: 'wait', hand: 'left', text: '5번부터 1번까지 차례로 걸어가요.' },
        { t: 'play', title: '왼손 걷기: 박자에 맞추기', song: 'walkL', mode: 'play', hand: 'left', speed: 0.85, text: '소리 크기가 고르게 나는지 들어 보세요.' },
        { t: 'play', title: '왼손으로 달빛 아래에서', song: 'moonL', mode: 'wait', hand: 'left', text: '오른손으로 쳤던 노래를 왼손으로 쳐요.' },
      ],
      test: { pass: 75, parts: [{ t: 'drill', kind: 'finger', pool: L5, count: 6 }, { t: 'play', song: 'moonL', mode: 'play', hand: 'left' }] },
    },
    {
      id: 'bass', stage: 2, title: '낮은음자리 악보 읽기', goal: '왼손 악보에서 도~솔을 읽어요.', minutes: 15,
      steps: [
        { t: 'info', title: '낮은음자리표', fig: 'staffL', html: '<p>낮은음자리표는 주로 <b>왼손</b> 악보예요. 점 두 개 사이의 줄이 <b>"파"</b> 자리예요.</p><p>왼손 도는 아래에서 <b>두 번째 칸</b>에 있어요. 여기에서 한 칸, 한 줄씩 올라가면 레, 미, 파, 솔이에요.</p>' },
        { t: 'drill', title: '도 · 레 · 미 읽기', kind: 'staff', clef: 'L', pool: [48, 50, 52], count: 6, show: true },
        { t: 'drill', title: '도에서 솔까지 읽기', kind: 'staff', clef: 'L', pool: L5, count: 10 },
        { t: 'play', title: '왼손 악보 보고 치기', song: 'moonL', mode: 'wait', hand: 'left', staff: 'full', text: '아래쪽 낮은음자리 줄을 보세요.' },
      ],
      test: { pass: 80, parts: [{ t: 'drill', kind: 'staff', clef: 'L', pool: L5, count: 10 }, { t: 'play', song: 'walkL', mode: 'wait', hand: 'left', staff: 'full' }] },
    },
    // ------------------------------------------------------------ 양손
    {
      id: 'talk', stage: 3, title: '양손 주고받기', goal: '오른손과 왼손이 번갈아 쳐요.', minutes: 15,
      steps: [
        { t: 'info', title: '두 손을 제자리에', fig: 'hands', keys: L_KEYS.concat(R_KEYS), html: '<p>왼손 5번은 낮은 도, 오른손 1번은 가운데 도에 놓아요. <b>두 손을 모두 올려 둔 채</b> 한 손씩 대화하듯 쳐요.</p><p>큰보표에서는 <b>위 줄이 오른손, 아래 줄이 왼손</b>이에요. 화면의 파란 음표는 오른손, 주황 음표는 왼손이에요.</p>' },
        { t: 'play', title: '주고받기: 음 익히기', song: 'talk', mode: 'wait', hand: 'both', staff: 'split', text: '오른손이 묻고 왼손이 대답해요.' },
        { t: 'play', title: '주고받기: 박자에 맞추기', song: 'talk', mode: 'play', hand: 'both', staff: 'split', speed: 0.85, text: '쉬는 손은 다음 차례를 미리 준비해요.' },
        { t: 'play', title: '메아리', song: 'talk2', mode: 'wait', hand: 'both', staff: 'split', text: '왼손이 오른손을 똑같이 따라 해요.' },
      ],
      test: { pass: 75, parts: [{ t: 'play', song: 'talk2', mode: 'play', hand: 'both', staff: 'split' }] },
    },
    {
      id: 'together', stage: 3, title: '양손 함께 치기', goal: '왼손의 긴 음 위에 오른손 멜로디를 얹어요.', minutes: 20,
      steps: [
        { t: 'info', title: '양손 연습의 비밀', html: '<p>양손이 어려운 건 당연해요. 학원에서도 꼭 이 순서로 연습해요.</p><ol><li>오른손만</li><li>왼손만</li><li>아주 천천히 양손</li></ol><p>왼손 긴 음은 오른손이 걷는 동안 <b>계속 누르고</b> 있어요.</p>' },
        { t: 'play', title: '왼손은 길게, 오른손은 걷기', song: 'together', mode: 'wait', hand: 'both', staff: 'split', text: '첫 박에 두 손을 같이 눌러요.' },
        { t: 'play', title: '메리의 어린 양: 오른손만', song: 'lamb', mode: 'play', hand: 'right', staff: 'split', speed: 0.85, text: '왼손은 프로그램이 쳐 줘요.' },
        { t: 'play', title: '메리의 어린 양: 왼손만', song: 'lamb', mode: 'play', hand: 'left', staff: 'split', speed: 0.85, text: '마디마다 한 번씩, 첫 박에 눌러요.' },
        { t: 'play', title: '메리의 어린 양: 양손', song: 'lamb', mode: 'wait', hand: 'both', staff: 'split', text: '기다려 주니까 서두르지 마세요.' },
        { t: 'play', title: '메리의 어린 양: 양손 천천히', song: 'lamb', mode: 'play', hand: 'both', staff: 'split', speed: 0.75, text: '이제 박자에 맞춰요.' },
      ],
      test: { pass: 75, parts: [{ t: 'play', song: 'lamb', mode: 'play', hand: 'both', staff: 'split', speed: 0.9 }] },
    },
    {
      id: 'eighth', stage: 3, title: '8분음표와 징글벨', goal: '한 박을 둘로 나누어 쳐요.', minutes: 20,
      steps: [
        { t: 'info', title: '한 박을 반으로', fig: 'eighths', html: '<p><b>8분음표</b>는 반 박이에요. 두 개가 모이면 꼬리를 이어 그려요. "<b>하나-와 둘-와</b>" 하고 세어요.</p><p><b>점4분음표</b>는 한 박 반이에요. 뒤에 짧은 8분음표가 따라오면 "따안-따" 하는 느낌이 나요.</p>' },
        { t: 'play', title: '8분음표 박자 맞추기', song: 'eighth', mode: 'rhythm', hand: 'right', staff: 'split', text: '아무 건반이나 박자에 맞춰 눌러요.' },
        { t: 'play', title: '8분음표 치기', song: 'eighth', mode: 'play', hand: 'right', staff: 'split', speed: 0.8, text: '짧은 음도 또렷하게.' },
        { t: 'play', title: '징글벨: 오른손', song: 'jingle', mode: 'wait', hand: 'right', staff: 'split', text: '왼손은 프로그램이 쳐 줘요.' },
        { t: 'play', title: '징글벨: 양손', song: 'jingle', mode: 'wait', hand: 'both', staff: 'split', text: '왼손은 도, 파, 솔 세 음만 나와요.' },
        { t: 'play', title: '징글벨: 양손 천천히', song: 'jingle', mode: 'play', hand: 'both', staff: 'split', speed: 0.75, text: '박자에 맞춰 신나게!' },
      ],
      test: { pass: 75, parts: [{ t: 'play', song: 'jingle', mode: 'play', hand: 'both', staff: 'split', speed: 0.85 }] },
    },
    {
      id: 'scale', stage: 3, title: '엄지 넘기기와 음계', goal: '손을 옮기며 도에서 높은 도까지 쳐요.', minutes: 20,
      steps: [
        { t: 'info', title: '손가락은 다섯, 음은 여덟', keys: [[60, '1', 'R'], [62, '2', 'R'], [64, '3', 'R'], [65, '1', 'R'], [67, '2', 'R'], [69, '3', 'R'], [71, '4', 'R'], [72, '5', 'R']], html: '<p>올라갈 때는 <b>3번이 미를 누르는 동안 엄지를 손바닥 아래로</b> 넣어 파를 눌러요.</p><p>내려올 때는 엄지 위로 <b>3번을 넘겨요</b>. 손목을 비틀지 말고 팔이 옆으로 따라가게 해요.</p>' },
        { t: 'play', title: '엄지 넘기기 연습', song: 'crossR', mode: 'wait', hand: 'right', text: '미(3번)와 파(1번) 사이를 천천히 오가요.' },
        { t: 'play', title: '오른손 음계', song: 'scaleR', mode: 'wait', hand: 'right', staff: 'split', text: '1 2 3 1 2 3 4 5, 내려올 때는 5 4 3 2 1 3 2 1.' },
        { t: 'play', title: '오른손 음계: 박자에 맞추기', song: 'scaleR', mode: 'play', hand: 'right', staff: 'split', speed: 0.85, text: '엄지를 넘길 때 소리가 튀지 않게 고르게.' },
        { t: 'play', title: '왼손 음계', song: 'scaleL', mode: 'wait', hand: 'left', staff: 'split', text: '5 4 3 2 1 3 2 1. 왼손은 올라갈 때 3번이 엄지 위로 넘어가요.' },
        { t: 'play', title: '왼손 음계: 박자에 맞추기', song: 'scaleL', mode: 'play', hand: 'left', staff: 'split', speed: 0.85, text: '천천히, 고르게.' },
      ],
      test: { pass: 75, parts: [{ t: 'play', song: 'scaleR', mode: 'play', hand: 'right', staff: 'split' }, { t: 'play', song: 'scaleL', mode: 'play', hand: 'left', staff: 'split' }] },
    },
    {
      id: 'chords', stage: 3, title: '화음과 졸업 연주', goal: '화음 반주로 작은별을 연주해요.', minutes: 25, low: 43,
      steps: [
        { t: 'info', title: '화음: 여러 음을 한꺼번에', keys: [[48, '5', 'L'], [52, '3', 'L'], [55, '1', 'L']], html: '<p>왼손 5·3·1번으로 <b>도·미·솔</b>을 함께 눌러 보세요. 이것이 <b>도 화음(C)</b>이에요.</p><p>세 음이 <b>동시에</b> 울리도록, 손가락 모양을 먼저 만들고 팔 무게로 내려놓아요.</p>' },
        { t: 'info', title: '파 화음', keys: [[48, '5', 'L'], [53, '2', 'L'], [57, '1', 'L']], html: '<p>새끼손가락은 <b>도에 그대로</b> 두고, 2번을 파, 1번을 라로 옮겨요. <b>도·파·라</b>, 파 화음(F)이에요.</p>' },
        { t: 'info', title: '솔7 화음', keys: [[47, '5', 'L'], [53, '2', 'L'], [55, '1', 'L']], html: '<p>엄지는 <b>솔에 그대로</b> 두고, 새끼손가락을 시로 내리고 2번으로 파를 눌러요. <b>시·파·솔</b>, 솔7 화음(G7)이에요.</p>' },
        { t: 'play', title: '세 화음 바꾸기', song: 'chords', mode: 'wait', hand: 'left', staff: 'split', text: '다음 화음 모양을 미리 생각하고 옮겨요.' },
        { t: 'play', title: '작은별: 오른손', song: 'star', mode: 'wait', hand: 'right', staff: 'split', text: '4번 손가락을 솔에, 5번을 라에 놓도록 손을 조금 넓혀요.' },
        { t: 'play', title: '작은별: 왼손', song: 'star', mode: 'play', hand: 'left', staff: 'split', speed: 0.75, text: '오른손은 프로그램이 쳐 줘요.' },
        { t: 'play', title: '작은별: 양손', song: 'star', mode: 'wait', hand: 'both', staff: 'split', text: '화음과 멜로디를 같이 눌러요.' },
        { t: 'play', title: '작은별: 양손 천천히', song: 'star', mode: 'play', hand: 'both', staff: 'split', speed: 0.7, text: '졸업 연주 연습이에요.' },
      ],
      test: { pass: 75, parts: [{ t: 'play', song: 'star', mode: 'play', hand: 'both', staff: 'split', speed: 0.85 }] },
    },
  ];

  const POS = { R: { 60: 1, 62: 2, 64: 3, 65: 4, 67: 5 }, L: { 48: 5, 50: 4, 52: 3, 53: 2, 55: 1 } };

  // 곡 정의 → 앱에서 쓰는 음표 목록 (초 단위)
  function buildSong(id) {
    const def = SONGS[id];
    if (!def) throw new Error('레슨 곡을 찾을 수 없어요: ' + id);
    const num = (def.ts || [4, 4])[0];
    const spb = 60 / def.bpm;
    const notes = [];
    let beats = 0;
    [['R', def.right], ['L', def.left]].forEach(([hand, text]) => {
      if (!text) return;
      let beat = 0;
      text.split(/\s+/).forEach((tok) => {
        if (!tok || tok === '|') return;
        const [names, len] = tok.split(':');
        const dur = Number(len);
        if (names !== 'R') names.split('+').forEach((nm) => {
          const [name, finger] = nm.split('/');
          const pitch = global.nameToPitch(name);
          notes.push({ pitch, start: beat * spb, end: (beat + dur * 0.92) * spb, velocity: 84, hand, finger: Number(finger) || POS[hand][pitch] || null });
        });
        beat += dur;
      });
      beats = Math.max(beats, beat);
    });
    notes.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
    return { id, title: def.title, notes, spb, num, bars: Math.round(beats / num) };
  }

  global.PianoLessons = { STAGES, LEVELS, SONGS, buildSong };
})(typeof window !== 'undefined' ? window : globalThis);
