// 게임 내용: 장독 부대, 방해꾼, 단계. 난이도는 여기 숫자만 고치면 된다. 고친 뒤 test/game.test.mjs를 돌린다.

/** power: 한 번 공격의 힘, reach: 닿는 거리(px), fly: 날아다니는 적을 맞힐 수 있는지 */
export const UNITS = {
  tong: { name: '통이', power: 2, reach: 170, fly: false },
  gil: { name: '길쭉이', power: 3, reach: 480, fly: true },
  kko: { name: '꼬마', power: 3, reach: 300, fly: true },
};

/**
 * 방해꾼. acts: 차례마다 되풀이하는 행동. 다음 행동은 내 차례 동안 머리 위에 미리 보인다.
 *  rest 쉬기 / hit 약한 공격 / big 센 공격(꼭 막기) / dash 돌진(막으면 튕겨 나간다) / wrap 뚜껑 감기(막지 못하면 다음 공격이 약해진다) / open 문 열림(이때만 공격이 통한다)
 * armor: 힘을 모으지 않은 공격이 통하는 정도
 */
export const FOES = {
  fly: { name: '초파리 떼', hp: 18, air: true, acts: ['rest', 'hit'], hit: 4, w: 70 },
  mold: { name: '곰팡솜', hp: 40, acts: ['rest', 'rest', 'big'], big: 13, w: 80 },
  ice: { name: '각얼음병', hp: 44, armor: 0.35, acts: ['rest', 'hit', 'rest'], hit: 7, w: 66 },
  wrap: { name: '랩돌이', hp: 30, acts: ['rest', 'wrap', 'hit'], hit: 4, wrap: 3, w: 84 },
  can: { name: '통조림병', hp: 46, acts: ['rest', 'rest', 'dash'], dash: 15, w: 66 },
  bigcan: { name: '통조림 대장', hp: 190, boss: true, acts: ['rest', 'hit', 'rest', 'dash'], hit: 7, dash: 24, w: 150 },
  stone: { name: '누름돌 영감', hp: 300, boss: true, acts: ['rest', 'rest', 'big', 'rest', 'hit', 'big'], hit: 10, big: 28, crack: true, w: 260 },
  queen: { name: '곰팡 여왕', hp: 390, boss: true, acts: ['rest', 'hit', 'rest', 'big', 'wrap'], hit: 11, big: 30, wrap: 4, w: 270 },
  king: { name: '꽁꽁왕', hp: 440, boss: true, armor: 0.12, acts: ['big', 'open', 'open', 'hit', 'open'], hit: 13, big: 32, w: 300 },
};

export const ZONES = [
  { name: '옥상 장독대', sky: '#BFE3D6', ground: '#C96F4A', bpm: 108, root: 57 },
  { name: '고추 말리는 마당', sky: '#F5C842', ground: '#A8552B', bpm: 114, root: 60 },
  { name: '눈 온 김장 골목', sky: '#A9D3F0', ground: '#F4F9FC', bpm: 118, root: 55 },
  { name: '냉동탑 속', sky: '#164650', ground: '#0D2D35', bpm: 124, root: 58 },
];
export const BODY_TEMPO = 0.8;          // 몸동작으로 할 때는 이만큼 느리게

/** foes: [자리, 방해꾼 이름들]. army: [통이, 길쭉이, 꼬마] 수 */
export const STAGES = [
  { zone: 0, name: '첫 행진', army: [2, 1, 1], foes: [[900, 'fly'], [1500, 'mold'], [2050, 'fly fly']], end: 2500 },
  { zone: 0, name: '빨래 사이로', army: [2, 1, 2], foes: [[800, 'mold'], [1400, 'can'], [2000, 'fly can']], end: 2500 },
  { zone: 0, name: '통조림 대장', army: [2, 2, 2], foes: [[800, 'fly fly'], [1400, 'can'], [2150, 'bigcan']], end: 2700 },
  { zone: 1, name: '고추 멍석', army: [2, 2, 2], foes: [[800, 'wrap'], [1400, 'mold fly'], [2050, 'can wrap']], end: 2600 },
  { zone: 1, name: '기와지붕 아래', army: [2, 2, 3], foes: [[800, 'can can'], [1450, 'wrap mold'], [2100, 'fly fly mold']], end: 2650 },
  { zone: 1, name: '누름돌 영감', army: [2, 2, 3], foes: [[800, 'fly wrap'], [1500, 'mold'], [2250, 'stone']], end: 2800 },
  { zone: 2, name: '얼어붙은 골목', army: [2, 3, 3], foes: [[800, 'ice'], [1400, 'fly fly ice'], [2050, 'ice mold']], end: 2650 },
  { zone: 2, name: '배추 더미', army: [2, 3, 3], foes: [[800, 'ice wrap'], [1450, 'can mold'], [2100, 'ice can']], end: 2700 },
  { zone: 2, name: '곰팡 여왕', army: [3, 3, 3], foes: [[800, 'mold fly'], [1500, 'ice'], [2250, 'queen']], end: 2850 },
  { zone: 3, name: '성에 낀 선반', army: [3, 3, 3], foes: [[800, 'ice can'], [1450, 'wrap ice'], [2100, 'ice fly fly']], end: 2700 },
  { zone: 3, name: '차가운 배관', army: [3, 3, 3], foes: [[800, 'can can'], [1450, 'ice mold wrap'], [2150, 'ice ice']], end: 2750 },
  { zone: 3, name: '꽁꽁왕', army: [3, 3, 3], foes: [[800, 'ice'], [1450, 'can wrap'], [2300, 'king']], end: 2950 },
];

/** 단계를 처음 깨면 하나 고른다 */
export const SPICES = {
  pepper: { name: '고춧가루', text: '공격 힘 +8%' },
  salt: { name: '굵은소금', text: '받는 피해 -6%' },
  rice: { name: '찹쌀풀', text: '부대 체력 +10' },
};

/** 처음 배우기. drill: 같은 동작 네 번, order: 이 구호를 해낼 때까지 */
export const LESSONS = [
  { drill: 'kung', text: '박자에 맞춰 두 손으로 허벅지를 네 번 쳐요', keys: '박자에 맞춰 쿵을 네 번 쳐요' },
  { drill: 'ttak', text: '이번에는 가슴 앞에서 손뼉을 네 번 쳐요', keys: '이번에는 딱을 네 번 쳐요' },
  { drill: 'chaeng', text: '두 팔을 머리 위로 네 번 뻗어요. 어깨까지 내렸다 다시 올려요', keys: '이번에는 챙을 네 번 쳐요' },
  { drill: 'ppi', text: '두 팔을 옆으로 네 번 벌려요. 가슴으로 모았다 다시 벌려요', keys: '이번에는 삐를 네 번 쳐요' },
  { order: 'march', text: '쿵 딱 쿵 딱! 장독 부대가 앞으로 굴러가요' },
  { order: 'attack', foe: 'mold', text: '딱 딱 챙 챙! 뚜껑을 열고 쏴요' },
  { order: 'guard', foe: 'mold', text: '쿵 쿵 삐 삐! 센 공격이 올 때 뚜껑을 닫아요' },
  { order: 'charge', foe: 'mold', text: '삐 쿵 챙 쿵! 힘을 모으면 다음 공격이 훨씬 세요' },
];

/** 아이템 보따리. 방해꾼을 물리치거나 우두머리와 싸울 때 떨어지고, 장독 차례에 만세(챙)를 하면 받는다 */
export const ITEMS = {
  kimchi: { name: '묵은지', text: '체력 회복!', color: '#7DB343' },
  bomb: { name: '고추 폭탄', text: '펑! 앞의 적 공격', color: '#F0523D' },
  lid: { name: '솥뚜껑', text: '다음 공격을 막아 줘요', color: '#A3B0BB' },
  oil: { name: '참기름', text: '세 차례 동안 공격 1.5배', color: '#FFC72E' },
  soda: { name: '톡톡 식혜', text: '바로 피버!', color: '#FFF6E0' },
};
