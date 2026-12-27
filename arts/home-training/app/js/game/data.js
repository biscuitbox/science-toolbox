// 모험 자료: 이야기, 지역, 몬스터, 기술, 꾸미기, 퀘스트. 숫자와 글만 고치면 게임이 바뀐다.
//
// 힘의 단위: 그 사람의 목표 횟수(또는 초)를 한 세트 다 하면 100. 몰려오는 한 물결의 체력을 합치면 100쯤이라 "한 물결 = 한 세트"다.
// 목표 횟수는 사람마다 자동으로 맞춰지므로(rules.js) 누가 해도 비슷하게 힘들고 비슷하게 지킨다.

/** 기술 묶음마다 탑의 모양과 공격 방식이 다르다(field.js) */
export const GROUPS = {
  cardio: { name: '숨', tower: '별 대포', how: '맨 앞 몬스터를 빠르게 맞혀요' }, leg: { name: '다리', tower: '땅울림 북', how: '몰려온 몬스터를 한꺼번에 흔들어요' },
  core: { name: '배', tower: '회오리 탑', how: '맞은 몬스터를 뒤로 밀어내요' }, arm: { name: '팔', tower: '무지개 활', how: '가장 튼튼한 몬스터를 세게 맞혀요' },
  flex: { name: '유연', tower: '바람 종', how: '몬스터를 느리게 하고 성문을 고쳐요' },
};

/** 운동 동작 → 기술. level: 배우는 레벨. 벽을 써야 하는 동작은 싸움 중에 하기 어려워 뺐다 */
export const SKILLS = {
  highknee: { name: '질주 연타', group: 'cardio', level: 1 },
  stepjack: { name: '별빛 스텝', group: 'cardio', level: 1 },
  squat: { name: '지진 스쿼트', group: 'leg', level: 1 },
  chest: { name: '날개 펴기', group: 'arm', level: 1 },
  sidebend: { name: '초승달 베기', group: 'flex', level: 1 },
  crosscrunch: { name: '회오리 비틀기', group: 'core', level: 1 },
  widesquat: { name: '거인의 발구름', group: 'leg', level: 2 },
  curl: { name: '쌍둥이 갈고리', group: 'arm', level: 2 },
  sideleg: { name: '바람 가르기', group: 'leg', level: 3 },
  jack: { name: '별 폭발', group: 'cardio', level: 3 },
  fold: { name: '폭포 숙이기', group: 'flex', level: 3 },
  press: { name: '하늘 밀기', group: 'arm', level: 4 },
  lunge: { name: '돌격 런지', group: 'leg', level: 4 },
  bridge: { name: '무지개 다리', group: 'core', level: 5 },
  crunch: { name: '번개 크런치', group: 'core', level: 5 },
  pushup: { name: '파도 푸시업', group: 'arm', level: 6 },
  plank: { name: '강철 다리', group: 'core', level: 6 },
  climber: { name: '절벽 오르기', group: 'cardio', level: 7 },
};

export const MONSTERS = {
  roll: { name: '이불말이', weak: 'cardio', line: '오 분만 더 굴러 있을래.', about: '이불에 돌돌 말린 채 굴러다닌다. 발소리에 약하다.' },
  yawn: { name: '하품구름', weak: 'flex', line: '하아암, 너도 졸리지?', about: '하품을 옮긴다. 기지개를 켜면 흩어진다.' },
  pillow: { name: '늦잠대장', weak: 'leg', boss: true, line: '알람은 내가 껐다!', about: '베개 산의 대장. 벌떡 일어서는 힘을 무서워한다.' },
  turtle: { name: '거북목이', weak: 'arm', line: '화면이 재미있어서 목이 나왔어.', about: '목을 앞으로 쭉 뺀 거북. 가슴을 펴면 목이 들어간다.' },
  stump: { name: '구부정나무', weak: 'flex', line: '펴는 법을 잊어버렸어.', about: '등이 굽은 나무. 옆구리를 늘려 주면 곧아진다.' },
  throne: { name: '의자대왕', weak: 'leg', boss: true, line: '앉아라. 계속 앉아 있어라.', about: '한번 앉으면 놓아주지 않는 의자들의 왕.' },
  screw: { name: '삐걱나사', weak: 'core', line: '삐걱, 삐걱. 돌리지 마.', about: '몸을 비틀면 헐거워지는 녹슨 나사.' },
  rock: { name: '굳은돌', weak: 'leg', line: '안 움직이면 편하단다.', about: '오래 가만히 있어 돌이 되었다. 땅이 울리면 금이 간다.' },
  golem: { name: '뻣뻣골렘', weak: 'flex', boss: true, line: '굽힐 줄 모르는 게 내 자랑이지.', about: '관절이 없는 거인. 부드러운 움직임을 따라오지 못한다.' },
  sofa: { name: '모래소파', weak: 'leg', line: '푹신하지? 못 나올걸.', about: '앉는 순간 가라앉는 모래로 된 소파.' },
  remote: { name: '리모컨게', weak: 'cardio', line: '다음 편, 다음 편!', about: '집게로 단추를 누르는 게. 빠른 발을 못 쫓아온다.' },
  whale: { name: '소파고래', weak: 'core', boss: true, line: '내 배 위에서 쉬다 가렴.', about: '사막을 헤엄치는 거대한 소파. 배 힘으로 버텨야 빠져나온다.' },
  goblin: { name: '계단도깨비', weak: 'leg', line: '승강기 타지 그래?', about: '계단마다 투덜대는 도깨비. 튼튼한 다리를 존경한다.' },
  bat: { name: '알람박쥐', weak: 'arm', line: '울렸다가, 껐다가!', about: '울리다 마는 자명종 박쥐. 두 팔을 휘저으면 달아난다.' },
  later: { name: '미루기왕', weak: 'cardio', boss: true, line: '운동은 내일부터 하는 거야.', about: '뻣뻣군단의 우두머리. "지금 한 번"을 가장 무서워한다.' },
};

/**
 * 지역마다 성 하나, 단계 넷. waves: 한 물결에 몰려오는 몬스터들. 대장은 { boss, sets }로 적고 sets세트에 걸쳐 물리친다.
 * 첫 물결 앞에는 몸풀기, 마지막에는 스트레칭(end)이 저절로 붙는다.
 */
const stage = (name, waves, end) => ({ name, waves, end });
const boss = (id, sets) => ({ boss: id, sets });
export const AREAS = [
  { id: 'blanket', name: '이불 들판', intro: '포근한 이불이 끝없이 깔린 들판. 늦잠대장이 성을 이불로 덮으려 한다.', stages: [
    stage('들판 초소', [['roll', 'roll']], 'reach'), stage('하품 언덕', [['roll', 'roll'], ['yawn', 'roll', 'yawn']], 'sidebend'),
    stage('구르는 길', [['roll', 'roll', 'roll'], ['yawn', 'yawn', 'roll']], 'reach'), stage('이불성', [['roll', 'yawn', 'roll'], boss('pillow', 2)], 'sidebend')] },
  { id: 'forest', name: '구부정 숲', intro: '나무도 거북도 모두 앞으로 굽은 숲. 가슴을 펴야 멀리 보인다.', stages: [
    stage('굽은 오솔길', [['turtle', 'turtle'], ['turtle', 'roll', 'turtle']], 'chest'), stage('나무 그늘', [['stump', 'turtle'], ['stump', 'stump', 'yawn']], 'sidebend'),
    stage('거북 연못', [['turtle', 'turtle', 'turtle'], ['stump', 'turtle'], ['turtle', 'stump', 'turtle', 'stump']], 'chest'), stage('나무뿌리성', [['turtle', 'stump', 'turtle'], boss('throne', 2)], 'sidebend')] },
  { id: 'cave', name: '삐걱 동굴', intro: '움직일 때마다 삐걱 소리가 울리는 동굴. 몸을 부드럽게 써야 한다.', stages: [
    stage('녹슨 문', [['screw', 'screw'], ['screw', 'yawn', 'screw']], 'sidebend'), stage('돌의 방', [['rock', 'screw'], ['rock', 'rock'], ['screw', 'rock', 'screw']], 'fold'),
    stage('울림 복도', [['screw', 'screw', 'screw'], ['rock', 'turtle', 'rock'], ['rock', 'screw', 'rock', 'screw']], 'reach'), stage('수정성', [['rock', 'screw', 'rock'], ['screw', 'screw', 'rock'], boss('golem', 2)], 'fold')] },
  { id: 'desert', name: '소파 사막', intro: '앉으면 가라앉는 푹신한 모래. 멈추지 않고 움직여야 한다.', stages: [
    stage('푹신 모래언덕', [['sofa', 'sofa'], ['sofa', 'rock', 'sofa'], ['sofa', 'sofa', 'sofa']], 'fold'), stage('리모컨 해변', [['remote', 'remote', 'remote'], ['sofa', 'remote'], ['remote', 'sofa', 'remote']], 'reach'),
    stage('신기루', [['yawn', 'remote', 'yawn'], ['sofa', 'sofa'], ['remote', 'remote', 'remote', 'remote'], ['sofa', 'remote', 'sofa']], 'sidebend'), stage('모래성', [['remote', 'sofa', 'remote'], ['sofa', 'sofa', 'remote'], boss('whale', 2)], 'fold')] },
  { id: 'peak', name: '번개 봉우리', intro: '마지막 성이 있는 산. 미루기왕이 직접 군단을 이끌고 온다.', stages: [
    stage('천 계단', [['goblin', 'goblin'], ['goblin', 'screw', 'goblin'], ['goblin', 'goblin', 'goblin']], 'fold'), stage('자명종 둥지', [['bat', 'bat', 'bat'], ['goblin', 'bat'], ['bat', 'bat', 'goblin', 'bat']], 'chest'),
    stage('번개 길', [['goblin', 'bat', 'goblin'], ['remote', 'bat', 'remote'], ['rock', 'goblin'], ['bat', 'goblin', 'bat', 'goblin']], 'reach'), stage('각도기성', [['bat', 'goblin', 'bat'], ['goblin', 'goblin', 'bat'], boss('later', 3)], 'sidebend')] },
];
export const STAGES = AREAS.flatMap((a, i) => a.stages.map((s, k) => ({ ...s, id: `${a.id}${k + 1}`, area: a.id, areaIndex: i, index: k, boss: k === 3 })));

/** start는 인트로 자막(뜨는 때는 intro.js의 CUES), end는 마지막 성을 지킨 뒤의 글 */
export const STORY = {
  lengths: [4.6, 6.2, 3.8, 5.3, 6.8, 4.6],        // 여섯 장면의 길이(초). 그림과 음악이 함께 쓴다
  start: ['왕국에는 모든 움직임을 재는 커다란 각도기가 있었어요.', '그런데 어느 날, 미루기왕이 나타났어요.', '각도기가 다섯 조각이 났어요!', '조각은 다섯 성으로 날아갔어요.', '뻣뻣군단이 그 성들을 노리고 있어요.', '하지만 바르게 움직일 때마다 성의 탑이 깨어나요!', '수비대장이 되어 성을 지켜 주세요!'],
  end: ['다섯 성을 모두 지켜 각도기가 다시 180도가 되었어요.', '미루기왕은 "내일부터 착해질게"라고 말하려다, 지금 바로 스트레칭을 시작했답니다.', '지켜 낸 성은 언제든 다시 도전할 수 있어요.'],
};

/** 꾸미기. 능력치는 없다(운동으로만 강해진다) */
export const GEAR = [
  { id: 'hat-none', kind: 'hat', name: '모자 없음', price: 0 }, { id: 'hat-band', kind: 'hat', name: '땀밴드', price: 0 },
  { id: 'hat-leaf', kind: 'hat', name: '새싹', price: 60 }, { id: 'hat-cone', kind: 'hat', name: '고깔', price: 90 }, { id: 'hat-cap', kind: 'hat', name: '챙모자', price: 120 },
  { id: 'hat-horn', kind: 'hat', name: '뿔투구', price: 200 }, { id: 'hat-crown', kind: 'hat', name: '각도기 왕관', price: 0, need: 'peak4', needText: '미루기왕을 이기면 받아요' },
  { id: 'suit-blue', kind: 'suit', name: '하늘 옷', price: 0 }, { id: 'suit-green', kind: 'suit', name: '숲 옷', price: 60 }, { id: 'suit-orange', kind: 'suit', name: '노을 옷', price: 60 },
  { id: 'suit-pink', kind: 'suit', name: '꽃잎 옷', price: 90 }, { id: 'suit-night', kind: 'suit', name: '밤하늘 옷', price: 150 }, { id: 'suit-gold', kind: 'suit', name: '황금 옷', price: 300 },
];

/** 오늘의 퀘스트 후보. need(하루 요약) = 지금까지 한 양. 요약은 rules.js의 dayOf()가 만든다 */
export const QUESTS = [
  { id: 'leg', text: '다리 기술 20회', goal: 20, need: d => d.reps.leg }, { id: 'cardio', text: '숨 기술 30회', goal: 30, need: d => d.reps.cardio },
  { id: 'flex', text: '스트레칭 60초', goal: 60, need: d => d.stretch }, { id: 'core', text: '배 기술 15회', goal: 15, need: d => d.reps.core },
  { id: 'win', text: '몬스터 5마리 물리치기', goal: 5, need: d => d.wins }, { id: 'good', text: '정확도 85% 넘는 세트 3번', goal: 3, need: d => d.good },
  { id: 'kinds', text: '서로 다른 동작 4가지', goal: 4, need: d => d.kinds }, { id: 'min', text: '10분 움직이기', goal: 10, need: d => Math.floor(d.total / 60) },
  { id: 'habit', text: '잠, 물, 식사 적기', goal: 3, need: d => d.habits },
];
export const WEEKLY = [
  { id: 'days3', text: '사흘 운동하기', goal: 3, need: w => w.days, coins: 40 }, { id: 'str2', text: '근력 운동 이틀', goal: 2, need: w => w.strengthDays, coins: 40 },
  { id: 'rest1', text: '하루는 푹 쉬기', goal: 1, need: w => w.restDays, coins: 20 },
];
