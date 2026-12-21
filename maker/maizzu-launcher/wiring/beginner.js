{
// ===== 초보자용 그림 배선도 =====
// 좌표는 viewBox 1200×830 기준. 선이 서로 엇갈리지 않도록 부품 위치를 잡았다.
const svg = document.getElementById('brd');
const C = {v12: '#d8282b', v5: '#ff8a1f', v33: '#e05fb3', gnd: 'var(--gnd)', sw: '#a0522d', s26: '#1fa847', s32: '#2f7de1', s33: '#8e44d6', s25: '#8a8f96', lead: '#9aa0a6'};
const DARK = '#1c1f24', INK_ON_PART = '#222';
const T = (x, y, s, c = '', a = 'start', st = '') => `<text x="${x}" y="${y}" class="${c}" text-anchor="${a}"${st ? ` style="${st}"` : ''}>${s}</text>`;
const R = (x, y, w, h, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
const L = (pts, color, w = 2) => `<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

// ---------- 부품 그림 ----------
const BANDS = {'100Ω': ['#8b4513', '#111', '#8b4513'], '10kΩ': ['#8b4513', '#111', '#ff8c00'], '330Ω': ['#ff8c00', '#ff8c00', '#8b4513']};
function resBody(x, y, horiz, val) {
  const b = BANDS[val];
  if (horiz) return R(x + 14, y - 7, 32, 14, '#e8d3a6', 'rx="6"') + b.map((c, i) => R(x + 19 + i * 6, y - 7, 3, 14, c)).join('') + R(x + 39, y - 7, 3, 14, '#c9a227');
  return R(x - 7, y + 14, 14, 32, '#e8d3a6', 'rx="6"') + b.map((c, i) => R(x - 7, y + 19 + i * 6, 14, 3, c)).join('') + R(x - 7, y + 39, 14, 3, '#c9a227');
}
function resH(x, y, name, val, labelBelow = false) { // 왼쪽 끝 x, 길이 60
  return L([[x, y], [x + 60, y]], C.lead) + resBody(x, y, true, val) + T(x + 30, labelBelow ? y + 22 : y - 11, `${name} ${val}`, 'sm', 'middle');
}
function resV(x, y, name, val, side = 1) { // 위쪽 끝 y, 길이 60
  const a = side > 0 ? 'start' : 'end';
  return L([[x, y], [x, y + 60]], C.lead) + resBody(x, y, false, val) + T(x + side * 12, y + 28, name, 'sm', a) + T(x + side * 12, y + 42, val, 'sm', a);
}
function rails(y, topC, topLbl, note) { // 브레드보드 전원 레일 2줄: 윗줄 +, 아랫줄 −(GND)
  let s = R(100, y, 1010, 52, '#f3f1ea', 'rx="6" stroke="#c9c5b8"');
  s += L([[160, y + 5], [1100, y + 5]], topC, 3) + L([[160, y + 47], [1100, y + 47]], '#2a62d0', 3);
  for (let x = 160; x <= 1095; x += 15) s += R(x - 2.5, y + 11.5, 5, 5, '#6d6a62') + R(x - 2.5, y + 35.5, 5, 5, '#6d6a62');
  s += T(108, y + 19, '+ ' + topLbl, '', 'start', `fill:${topC};font-weight:700;font-size:13px`) + T(108, y + 43, '− GND', '', 'start', 'fill:#2a62d0;font-weight:700;font-size:13px');
  return s + note;
}
const LEFT = ['3V3', 'EN', 'VP', 'VN', '34', '35', '32', '33', '25', '26', '27', '14', '12', 'GND', '13', 'D2', 'D3', 'CMD', '5V'];
const RIGHT = ['GND', '23', '22', 'TX', 'RX', '21', 'GND', '19', '18', '5', '17', '16', '4', '0', '2', '15', 'D1', 'D0', 'CLK'];
const PY = i => 140 + i * 30;
function esp32(x, y) {
  const usedL = {'3V3': C.v33, '32': C.s32, '33': C.s33, '26': C.s26, '5V': C.v5};
  let s = R(x, y, 170, 603, DARK, 'rx="8" stroke="#6b717a" stroke-width="2"');
  s += R(x + 50, y + 8, 70, 22, '#c9a227', 'rx="2"') + T(x + 85, y + 23, '안테나', '', 'middle', `fill:${INK_ON_PART};font-size:11px`);
  s += R(x + 52, y + 60, 66, 70, '#a7adb5', 'rx="3"') + T(x + 85, y + 100, 'ESP32', '', 'middle', `fill:${DARK};font-weight:700;font-size:13px`);
  s += R(x + 65, y + 603, 40, 16, '#9aa0a6', 'rx="3"') + T(x + 120, y + 615, 'USB', '', 'start', 'fill:#8d939b;font-size:11px');
  const pin = (px, py, u) => `<circle cx="${px}" cy="${py}" r="${u ? 7 : 5}" style="fill:${u || '#c8a24a'}" stroke="#c8a24a" stroke-width="2"/>`;
  LEFT.forEach((n, i) => {
    const u = usedL[n];
    s += pin(x + 12, PY(i), u) + T(x + 24, PY(i) + 4, n, '', 'start', `fill:${u ? '#fff' : '#8d939b'};font-size:${u ? 13 : 11}px;font-weight:${u ? 700 : 400}`);
  });
  RIGHT.forEach((n, i) => {
    const usedR = {'19': C.s25, '18': C.s25, '17': C.s25};
    const u = (i === 0 || i === 6) ? C.gnd : (usedR[n] || '');
    s += pin(x + 158, PY(i), u) + T(x + 146, PY(i) + 4, n, '', 'end', `fill:${u ? '#fff' : '#8d939b'};font-size:${u ? 13 : 11}px;font-weight:${u ? 700 : 400}`);
  });
  s += T(x + 85, y + 330, 'ESP32', '', 'middle', 'fill:#d7dbe0;font-size:12px;font-weight:700') + T(x + 85, y + 346, 'DevKitC', '', 'middle', 'fill:#d7dbe0;font-size:12px');
  return s;
}
function buck(x, y) { // 130×80
  let s = R(x, y, 130, 80, '#1f62c9', 'rx="4"');
  s += `<circle cx="${x + 65}" cy="${y + 26}" r="9" fill="#2c6bd1" stroke="#cfe0ff" stroke-width="2"/>` + R(x + 47, y + 46, 36, 20, '#333', 'rx="2"');
  [['IN+', 15, 15], ['IN−', 15, 65], ['OUT+', 115, 15], ['OUT−', 115, 65]].forEach(([t, dx, dy]) => {
    s += `<circle cx="${x + dx}" cy="${y + dy}" r="6" fill="#c8a24a"/>` + T(x + dx + (dx < 50 ? 10 : -10), y + dy + 4, t, '', dx < 50 ? 'start' : 'end', 'fill:#fff;font-size:11px');
  });
  return s + T(x + 65, y - 9, '강압 모듈 (5.0V로 맞추기)', 'lb', 'middle');
}
function diodeH(x, y, x1, x2, band, color, bandC) { // 몸통 x~x+40, 다리 x1~x2
  return L([[x1, y], [x2, y]], C.lead) + R(x, y - 7, 40, 14, color, 'rx="3"') + R(band === 'left' ? x + 3 : x + 32, y - 7, 5, 14, bandC);
}
function ledSide(x, y, color, face) { // 옆에서 본 LED. face: 볼록한 쪽 방향
  const d = face === 'right' ? 1 : -1;
  return `<path d="M${x - d * 14},${y - 11}H${x + d * 4}a11,11 0 0 ${d > 0 ? 1 : 0} 0,22H${x - d * 14}Z" fill="${color}" stroke="#555" stroke-width="1.5"/>` + R(d > 0 ? x - 18 : x + 14, y - 13, 4, 26, color, 'stroke="#555"');
}
function mosfet(x, y) { // x: 가운데(D) 다리, y: 방열판 위
  let s = R(x - 22, y, 44, 16, '#b8bcc2', 'rx="2"') + `<circle cx="${x}" cy="${y + 8}" r="4" fill="#f3f1ea"/>`;
  s += R(x - 22, y + 16, 44, 44, '#151515', 'rx="2" stroke="#777"') + T(x, y + 34, 'IRLZ44N', '', 'middle', 'fill:#ddd;font-size:8px');
  [-16, 0, 16].forEach((dx, i) => { s += R(x + dx - 2, y + 60, 4, 48, '#c0c4c8') + T(x + dx, y + 54, 'GDS'[i], '', 'middle', 'fill:#fff;font-size:11px;font-weight:700'); });
  return s + T(x + 30, y + 30, 'MOSFET', 'lb') + T(x + 30, y + 46, '글자 면이 앞', 'sm');
}
function solenoid(x, y) { // 몸통 왼쪽 위. 몸통 110×40, 리드선은 위로 (x+20, x+90)
  let s = R(x - 20, y + 15, 22, 10, '#c0c4c8', 'rx="4"') + R(x + 108, y + 15, 42, 10, '#c0c4c8', 'rx="3"');
  for (let i = 0; i < 5; i++) s += `<path d="M${x + 114 + i * 7},${y + 9}l4,22" stroke="#666" stroke-width="2"/>`;
  s += R(x, y, 110, 40, '#8e9399', 'rx="3"') + T(x + 55, y + 25, 'JF-0826B', '', 'middle', `fill:${INK_ON_PART};font-size:11px`);
  s += L([[x + 20, y], [x + 20, y - 30]], '#6b6f76', 3) + L([[x + 90, y], [x + 90, y - 30]], '#6b6f76', 3);
  s += T(x + 20 - 6, y - 5, '+ 선', 'sm', 'end') + T(x + 90 + 6, y - 5, '− 선', 'sm');
  return s + T(x + 55, y + 60, '솔레노이드 12V', 'lb', 'middle');
}
function tact(x, y) { // 가운데 x,y. 다리: 왼쪽 x-28, 오른쪽 x+28
  return L([[x - 28, y], [x + 28, y]], '#c0c4c8', 4) + R(x - 18, y - 18, 36, 36, '#2b2b2b', 'rx="3" stroke="#777"') + `<circle cx="${x}" cy="${y}" r="9" fill="#111" stroke="#666"/>` + T(x, y - 25, '버튼', 'lb', 'middle');
}
function relay(x, y) { // 160×90. 위쪽 핀 GND·VCC·IN, 아래 단자 COM·NO·NC
  let s = R(x, y, 160, 90, '#1f62c9', 'rx="4"') + R(x + 20, y + 18, 56, 44, '#2a5bd7', 'stroke="#9cc0ff" rx="3"') + T(x + 48, y + 45, 'RELAY', '', 'middle', 'fill:#fff;font-size:10px');
  [['GND', 90], ['VCC', 115], ['IN', 140]].forEach(([t, dx]) => s += `<circle cx="${x + dx}" cy="${y}" r="5" fill="#c8a24a"/>` + T(x + dx, y + 20, t, '', 'middle', 'fill:#fff;font-size:10px;font-weight:700'));
  s += R(x + 2, y + 72, 90, 18, '#2a8f3a', 'rx="2"');
  [['COM', 15], ['NO', 45], ['NC', 75]].forEach(([t, dx]) => s += `<circle cx="${x + dx}" cy="${y + 90}" r="5" fill="#c8a24a"/>` + T(x + dx, y + 68, t, '', 'middle', 'fill:#fff;font-size:10px;font-weight:700'));
  return s + T(x + 170, y + 40, '릴레이 모듈', 'lb') + T(x + 170, y + 56, '3.3V 신호용', 'sm');
}
function mosModule(x, y) { // HW-517: 210×130, 위쪽 J1(GND·TRIG), 아래쪽 나사 단자(OUT+ OUT− VIN+ VIN−)
  let s = R(x, y, 210, 130, '#1f4fb8', 'rx="4" stroke="#7aa7ff"');
  [[x + 60, y + 34], [x + 120, y + 34]].forEach(([mx, my]) => { s += R(mx, my, 44, 40, '#151515', 'rx="2"') + R(mx + 8, my - 8, 28, 8, '#c0c4c8') + T(mx + 22, my + 24, 'D4184', '', 'middle', 'fill:#bbb;font-size:9px'); });
  s += R(x + 22, y + 46, 8, 14, '#e8f5e8', 'stroke="#5cd65c"') + T(x + 26, y + 74, 'LED', '', 'middle', 'fill:#fff;font-size:9px');
  [['GND', 50], ['TRIG', 100]].forEach(([t, dx]) => { s += `<circle cx="${x + dx}" cy="${y}" r="5" fill="#c8a24a"/>` + T(x + dx, y + 20, t, '', 'middle', 'fill:#fff;font-size:10px;font-weight:700'); });
  s += R(x + 8, y + 100, 70, 30, '#2a62d0', 'rx="2" stroke="#9cc0ff"') + R(x + 140, y + 100, 66, 30, '#2a62d0', 'rx="2" stroke="#9cc0ff"');
  [['OUT+', 20], ['OUT−', 50], ['VIN+', 162], ['VIN−', 192]].forEach(([t, dx]) => { s += `<circle cx="${x + dx}" cy="${y + 130}" r="5" fill="#c8a24a"/>` + T(x + dx, y + 94, t, '', 'middle', 'fill:#fff;font-size:10px;font-weight:700'); });
  return s + T(x + 220, y + 40, 'MOSFET 모듈', 'lb') + T(x + 220, y + 56, 'HW-517', 'sm');
}

// ---------- 고정 그림 ----------
let base = '';
base += rails(30, C.v33, '3.3V', T(1100, 20, '위쪽 전원 줄: + 줄 = 3.3V, − 줄 = GND', 'sm', 'end'));
base += rails(740, C.v12, '12V', T(1100, 812, '아래쪽 전원 줄: + 줄 = 12V, − 줄 = GND (위·아래 GND 줄은 1번 선으로 서로 이어요)', 'sm', 'end'));
base += esp32(880, 95);
base += buck(660, 580);
// 전원 단자: 3S 리포 배터리 → TRX 커넥터 → 퓨즈 5A → 스위치 → 나사 단자 (배터리 선은 자르지 않음)
base += R(18, 470, 72, 52, '#2b3f73', 'rx="6" stroke="#7d93c9"') + T(54, 494, '3S 리포', '', 'middle', 'fill:#fff;font-size:13px;font-weight:700') + T(54, 511, '11.1V', '', 'middle', 'fill:#fff;font-size:12px') +
  L([[40, 522], [40, 530]], C.v12, 4) + L([[72, 522], [72, 530]], C.gnd, 4) +
  R(18, 530, 72, 18, '#e0e0e0', 'rx="3" stroke="#888"') + T(54, 543, 'TRX 커넥터', '', 'middle', 'fill:#222;font-size:10px;font-weight:700') +
  L([[90, 539], [122, 539], [122, 625]], C.gnd, 4) +
  L([[40, 548], [40, 574]], C.v12, 4) + R(33, 574, 14, 26, '#f2f2f2', 'rx="3" stroke="#888"') + L([[40, 579], [40, 595]], '#888', 1.5) + T(52, 592, '퓨즈 5A', 'sm') +
  L([[40, 600], [40, 614]], C.v12, 4) + `<circle cx="40" cy="614" r="3.5" fill="var(--gnd)"/><circle cx="40" cy="644" r="3.5" fill="var(--gnd)"/>` + L([[40, 644], [52, 617]], C.gnd, 3) + T(58, 634, '스위치', 'sm') +
  L([[40, 644], [40, 665], [112, 665]], C.v12, 4) + T(30, 560, '+', 'sm', 'middle') +
  R(112, 625, 48, 55, '#222', 'rx="4" stroke="#777"') +
  `<circle cx="155" cy="640" r="5" fill="#c8a24a"/><circle cx="155" cy="665" r="5" fill="#c8a24a"/>` +
  T(143, 644, '−', '', 'end', 'fill:#fff;font-size:13px') + T(143, 669, '+', '', 'end', 'fill:#fff;font-size:13px') + T(82, 702, '배터리 선은 자르지 않아요', 'sm', 'middle') + T(82, 718, '(12V 3A 어댑터도 가능)', 'sm', 'middle');
// C1 전해 콘덴서 (다리는 바로 전원 줄에)
base += L([[238, 694], [238, 718]], C.lead) + L([[250, 694], [250, 708]], C.lead) + R(232, 650, 24, 44, '#1b3f8f', 'rx="5"') + R(249, 650, 6, 44, '#ddd') +
  T(244, 638, 'C1 1000µF', 'lb', 'middle') + T(262, 676, '흰 띠 = −', 'sm') + T(226, 712, '+', 'sm', 'end');
// 적외선 센서 모듈 (FC-51형): LED를 떼지 않고 그대로. LED 2개를 본체 옆벽 구멍에 나란히 끼움(반사형), 오른쪽 끝 핀 3개
base += R(620, 160, 160, 72, '#1f62c9', 'rx="4" stroke="#7aa7ff"');
[168, 176, 194, 202].forEach(y => { base += `<circle cx="626" cy="${y}" r="3" fill="#d4b04a"/>`; });
base += R(470, 158, 90, 64, 'none', 'stroke="#ff7fa8" stroke-dasharray="6 4" stroke-width="2"') + T(515, 194, '사탕 자리', '', 'middle', 'fill:#ff5d93;font-size:12px');
base += R(566, 150, 10, 80, '#b9b4a6', 'stroke="#8f8a7d"') + T(571, 244, '본체 옆벽', 'sm', 'middle');
base += ledSide(598, 172, '#dde8ff', 'left') + ledSide(598, 198, '#333', 'left');
base += L([[616, 168], [626, 168]], C.lead) + L([[616, 176], [626, 176]], C.lead) + L([[616, 194], [626, 194]], C.lead) + L([[616, 202], [626, 202]], C.lead);
base += T(560, 128, 'LED는 떼지 않고 모듈 그대로, 벽 구멍 2개에 끼워요', 'sm', 'middle') + T(540, 143, '송신(투명)·수신(검정) LED가 나란히', 'sm', 'middle');
base += R(668, 176, 22, 22, '#2a5bd7', 'stroke="#cfe0ff" rx="2"') + `<path d="M673,187h12M679,181v12" stroke="#cfe0ff" stroke-width="2"/>` + R(700, 200, 30, 20, '#111', 'rx="2"') + `<circle cx="712" cy="178" r="4" fill="#5cd65c"/>`;
[['VCC', 176], ['GND', 196], ['OUT', 216]].forEach(([t, y]) => { base += R(772, y - 2, 14, 4, '#d4b04a') + T(766, y + 4, t, '', 'end', 'fill:#fff;font-size:11px;font-weight:700'); });
base += T(700, 252, '적외선 센서 모듈 (FC-51형)', 'lb', 'middle') + T(700, 268, '핀 순서는 모듈에 적힌 글자를 보고 꽂아요', 'sm', 'middle');
// RGB LED 모듈 (ESP32 오른쪽): 핀 − R G B 세로, 왼쪽 끝
base += R(1084, 302, 66, 182, '#1b1b1b', 'rx="4" stroke="#6b717a"') + `<circle cx="1124" cy="364" r="14" fill="#f4f4f4" stroke="#bbb"/><circle cx="1119" cy="359" r="4" fill="#ff4d4d"/><circle cx="1129" cy="359" r="4" fill="#3ccf5a"/><circle cx="1124" cy="369" r="4" fill="#4d7dff"/>`;
[['−', 320], ['R', 350], ['G', 380], ['B', 410]].forEach(([t, y]) => { base += R(1084, y - 2, 12, 4, '#d4b04a') + T(1102, y + 4, t, '', 'start', 'fill:#fff;font-size:11px;font-weight:700'); });
base += T(1117, 276, 'RGB LED', 'lb', 'middle') + T(1117, 293, '모듈', 'lb', 'middle') + T(1117, 440, '저항 없으면', '', 'middle', 'fill:#ddd;font-size:10px') + T(1117, 455, 'R 220Ω', '', 'middle', 'fill:#ddd;font-size:10px') + T(1117, 470, 'G·B 100Ω', '', 'middle', 'fill:#ddd;font-size:10px');
base += tact(400, 350);
base += solenoid(420, 640);
base += diodeH(455, 625, 440, 510, 'left', '#2a2a2a', '#ddd').replace('rx="3"', 'rx="3" stroke="#777"') + T(475, 615, 'D2', 'sm', 'middle') + T(475, 716, 'D2 1N4007: 띠가 + 선 쪽', 'sm', 'middle');
base += diodeH(825, 680, 805, 892, 'right', '#333', '#ddd') + T(845, 668, 'D1 SS14', 'sm', 'middle') + T(840, 702, '띠 → ESP32', 'sm', 'middle');

// ---------- 모드별 부품 ----------
const partsMos = mosfet(510, 440) + resH(760, 410, 'R1', '100Ω', true) + resV(340, 570, 'R2', '10kΩ', -1);
const partsRel = relay(420, 440);
const partsMod = mosModule(420, 430);

// ---------- 전선: [단계, 색, 점들] ----------
const W_COMMON = [
  [1, 'gnd', [[1095, 68], [1160, 68], [1160, 778], [1095, 778]]],
  [2, 'gnd', [[155, 640], [185, 640], [185, 778]]],
  [2, 'v12', [[155, 665], [172, 665], [172, 754]]],
  [2, 'v12', [[238, 718], [238, 754]]],
  [2, 'gnd', [[250, 708], [265, 708], [265, 778]]],
  [3, 'v12', [[675, 595], [640, 595], [640, 754]]],
  [3, 'gnd', [[675, 645], [655, 645], [655, 778]]],
  [3, 'gnd', [[775, 645], [790, 645], [790, 778]]],
  [4, 'v5', [[775, 595], [805, 595], [805, 680]]],
  [4, 'gnd', [[1038, 140], [1065, 140], [1065, 68]]],
  [7, 'v33', [[892, 140], [870, 140], [870, 44]]],
  [8, 'v33', [[786, 176], [800, 176], [800, 44]]],
  [8, 'gnd', [[786, 196], [820, 196], [820, 68]]],
  [8, 's32', [[786, 216], [840, 216], [840, 320], [892, 320]]],
  [9, 's33', [[892, 350], [428, 350]]],
  [9, 'gnd', [[372, 350], [355, 350], [355, 68]]],
  [10, 'gnd', [[1038, 320], [1084, 320]]],
  [10, 's25', [[1038, 350], [1084, 350]]],
  [10, 's25', [[1038, 380], [1084, 380]]],
  [10, 's25', [[1038, 440], [1064, 440], [1064, 410], [1084, 410]]],
];
const W_MOS = [
  [5, 'v12', [[440, 610], [380, 610], [380, 754]]],
  [6, 'sw', [[510, 548], [510, 610]]],
  [6, 'gnd', [[526, 548], [526, 565], [610, 565], [610, 778]]],
  [6, 's26', [[892, 410], [820, 410]]],
  [6, 's26', [[760, 410], [340, 410], [340, 570]]],
  [6, 's26', [[340, 548], [494, 548]]],
  [6, 'gnd', [[340, 630], [340, 778]]],
];
const W_REL = [
  [5, 'gnd', [[510, 610], [610, 610], [610, 778]]],
  [6, 's26', [[892, 410], [560, 410], [560, 440]]],
  [6, 'v33', [[535, 440], [535, 422], [190, 422], [190, 44]]],
  [6, 'gnd', [[510, 440], [510, 434], [175, 434], [175, 68]]],
  [6, 'v12', [[435, 530], [435, 545], [380, 545], [380, 754]]],
  [6, 'sw', [[465, 530], [465, 590], [440, 590], [440, 610]]],
];
const W_MOD = [
  [5, 'v12', [[440, 560], [440, 610]]],
  [5, 'sw', [[470, 560], [470, 595], [510, 595], [510, 610]]],
  [6, 's26', [[892, 410], [520, 410], [520, 430]]],
  [6, 'gnd', [[470, 430], [470, 422], [175, 422], [175, 68]]],
  [6, 'v12', [[582, 560], [582, 754]]],
  [6, 'gnd', [[612, 560], [612, 778]]],
];
// 'sw'(갈색): MOSFET D, 모듈 OUT− 또는 릴레이 NO와 솔레노이드 사이. 전원 줄에 꽂으면 안 되는 선.
const DOTS = {mos: [[340, 548, 's26', 6]], mod: [], rel: []};
const BADGES = {
  mos: {1: [1160, 600], 2: [185, 710], 3: [655, 712], 4: [805, 640], 5: [380, 690], 6: [340, 480], 7: [870, 95], 8: [840, 280], 9: [700, 350], 10: [1064, 470]},
  mod: {1: [1160, 600], 2: [185, 710], 3: [655, 712], 4: [805, 640], 5: [440, 585], 6: [582, 700], 7: [870, 95], 8: [840, 280], 9: [700, 350], 10: [1064, 470]},
  rel: {1: [1160, 600], 2: [185, 710], 3: [655, 712], 4: [805, 640], 5: [610, 690], 6: [300, 422], 7: [870, 95], 8: [840, 280], 9: [700, 350], 10: [1064, 470]},
};

const STEPS = {
  mos: [
    ['GND 줄 잇기', '위쪽과 아래쪽 브레드보드의 − 줄(GND)을 선으로 이어요. 이제 GND는 어디에 꽂아도 모두 같은 줄이에요.'],
    ['배터리와 C1', 'TRX 수 커넥터 케이블을 준비해요(배터리 선은 자르지 않아요). 배터리는 모든 선을 다 꽂은 뒤 마지막에 연결해요. 케이블의 빨간 선 → 5A 퓨즈 → 스위치 → 나사 단자 +, 검은 선 → 단자 −. 퓨즈는 커넥터 바로 뒤에 달아요. 단자의 +는 아래쪽 + 줄(12V), −는 − 줄. C1은 긴 다리(+)를 + 줄, 흰 띠 쪽 다리(−)를 − 줄에 꽂아요. 작업하는 동안 스위치를 끄고 배터리 커넥터를 빼 두세요. 솔레노이드는 2A를 쓰니 전원 단자·솔레노이드·MOSFET으로 가는 선은 굵은 선(22AWG 이상)으로 짧게 하고, 가능하면 빵판 대신 나사 단자나 납땜으로 이어요.'],
    ['강압 모듈', 'IN+는 12V 줄, IN−와 OUT−는 GND 줄. 배터리를 잠깐 연결하고 멀티미터로 OUT+와 OUT− 사이를 재면서 파란 나사를 돌려 5.0V로 맞춘 뒤 다시 빼요.'],
    ['ESP32 전원', '강압 모듈 OUT+ → D1(띠가 ESP32 쪽) → ESP32 5V 핀. ESP32 오른쪽 맨 위 GND 핀 → 위쪽 − 줄.'],
    ['솔레노이드와 D2', '솔레노이드는 극성이 없어요. 두 선 색이 같으면 아무 선이나 + 선으로 정해 아래쪽 12V 줄에 꽂아요. D2는 띠가 있는 쪽을 + 선에, 반대쪽을 − 선에 연결해요.'],
    ['MOSFET', '글자 면을 앞으로 두면 왼쪽부터 G·D·S. 솔레노이드 − 선 → D (갈색 선, 전원 줄에 꽂지 않아요), S → GND 줄. GPIO26 → R1 100Ω → G. G에서 R2 10kΩ를 거쳐 GND 줄로.'],
    ['3.3V 줄', 'ESP32 3V3 핀 → 위쪽 + 줄. 이 줄은 3.3V 전용이에요. 12V 선을 여기에 꽂으면 ESP32가 망가져요.'],
    ['적외선 센서 모듈', 'LED는 떼지 않아요. 모듈을 본체 옆벽 받침판에 부품 면을 위로 눕혀 놓고, 송신(투명)·수신(검정) LED를 벽의 나란한 구멍 2개에 밀어 넣은 뒤 케이블타이로 묶어요. 모듈 VCC → 위쪽 + 줄(3.3V), GND → 위쪽 − 줄, OUT → GPIO32 (핀 순서는 모듈 글자를 보고). 5V에 연결하지 마세요. 사탕이 LED 앞에 오면 빛이 되돌아와 감지 LED가 켜지고 OUT이 LOW가 돼요.'],
    ['버튼 (선택)', '없어도 자동으로 동작해요. 달면 누를 때마다 일시정지(노랑)와 다시 시작이 바뀌고, 파랑 깜박임 중에 누르면 발사가 취소되고, 빨강일 때도 일시정지할 수 있어요. GPIO33 → 버튼 한쪽 다리, 다른 쪽 다리 → GND. 다리가 4개인 버튼은 대각선으로 마주 보는 두 다리를 쓰면 확실해요.'],
    ['RGB LED 모듈', 'ESP32 오른쪽 GND → 모듈 −, GPIO19 → R, GPIO18 → G, GPIO17 → B. 핀 순서는 모듈 글자를 보고 꽂아요. 모듈에 작은 저항이 없으면 R 선에 220Ω, G·B 선에 100Ω을 넣어요. 핀에 +가 적힌 공통 + 모듈이면 그 핀을 3.3V에 꽂고 펌웨어의 RGB_COMMON_ANODE를 true로 바꿔요. 초록 = 사탕 넣어도 돼요, 파랑 깜박임 = 곧 발사, 빨강 = 쉬는 중, 빨강 깜박임 = 걸림(전원을 끄고 꺼내요).'],
  ],
};
STEPS.mod = STEPS.mos.slice();
STEPS.mod[4] = ['솔레노이드와 D2', '솔레노이드는 극성이 없어요. 두 선 색이 같으면 아무 선이나 + 선으로 정해 모듈 OUT+에, 다른 선(갈색)은 OUT−에 나사로 조여요. D2는 띠가 있는 쪽을 + 선에, 반대쪽을 − 선에 연결해요. 이 모듈에는 역전압 다이오드가 없어서 D2를 꼭 달아야 해요.'];
STEPS.mod[5] = ['MOSFET 모듈', 'J1의 TRIG(PWM이라고 적힌 것도 있어요) → GPIO26, J1의 GND → 위쪽 GND 줄. 나사 단자 VIN+ → 12V, VIN− → GND. 2A가 흐르니 가능하면 빵판 줄을 거치지 말고 전원 단자에서 굵은 선으로 바로 이어요(빵판 12V 줄은 강압 모듈용). 모듈 안에 필요한 부품이 들어 있어서 R1·R2는 필요 없어요. 전원을 켤 때 솔레노이드가 한 번 튀면 TRIG와 GND 사이에 10kΩ을 하나 더 달아요. 단자 글자는 기판 뒷면이나 옆을 보고 확인해요.'];
STEPS.rel = STEPS.mos.slice();
STEPS.rel[4] = ['솔레노이드와 D2', '두 선 색이 같으면 아무 선이나 + 선으로 정해요. − 선은 GND 줄에 꽂고, D2는 띠가 있는 쪽을 + 선에, 반대쪽을 − 선에 연결해요.'];
STEPS.rel[5] = ['릴레이 모듈', '모듈 핀 글자를 보고 꽂아요. IN → GPIO26, VCC → 위쪽 3.3V 줄, GND → 위쪽 GND 줄. 나사 단자 COM → 12V 줄, NO → 솔레노이드 + 선(갈색). NC는 비워 둬요. 파란 5V 릴레이 모듈은 3.3V 신호로 안 켜질 수 있어 3.3V용이나 H/L 점퍼가 있는 모듈을 쓰고 점퍼는 H에 둬요. 낮은 신호로 켜지는 모듈이면 펌웨어의 SOL_ACTIVE_LOW를 true로 바꿔요.'];

let mode = 'mos', step = 0; // 0 = 전체
const fade = st => (step && st !== step ? 'faded' : '');
const wireSvg = ([st, c, pts]) => {
  const p = pts.map(q => q.join(',')).join(' ');
  const end = q => `<circle cx="${q[0]}" cy="${q[1]}" r="4.5" style="fill:${C[c]}" stroke="#fff" stroke-width="1.5"/>`;
  return `<g class="${fade(st)}"><polyline class="wh" points="${p}"/><polyline class="wc" points="${p}" style="stroke:${C[c]}"/>${end(pts[0])}${end(pts[pts.length - 1])}</g>`;
};
const badge = (st, [x, y]) => `<g class="badge ${fade(st)}"><circle cx="${x}" cy="${y}" r="11"/><text x="${x}" y="${y + 4}" text-anchor="middle">${st}</text></g>`;

function draw() {
  const W = W_COMMON.concat({mos: W_MOS, mod: W_MOD, rel: W_REL}[mode]);
  let s = base + {mos: partsMos, mod: partsMod, rel: partsRel}[mode];
  s += W.map(wireSvg).join('');
  s += DOTS[mode].map(([x, y, c, st]) => `<circle class="${fade(st)}" cx="${x}" cy="${y}" r="7" style="fill:${C[c]}" stroke="#fff" stroke-width="2"/>`).join('');
  s += Object.entries(BADGES[mode]).map(([k, p]) => badge(+k, p)).join('');
  svg.innerHTML = s;
  const list = STEPS[mode];
  document.getElementById('stepList').innerHTML = list.map((t, i) => `<li><button data-s="${i + 1}" aria-pressed="${step === i + 1}"><b>${i + 1}</b><span>${t[0]}<small>${t[1]}</small></span></button></li>`).join('');
  document.getElementById('stepNo').textContent = step ? `${step} / ${list.length}단계 · ${list[step - 1][0]}` : '전체 보기';
  document.getElementById('curTxt').textContent = step ? list[step - 1][1] : '다음 단계를 누르면 1단계부터 한 단계씩 선이 진하게 보여요. 작업하는 동안 배터리는 빼 두고, 모두 꽂은 뒤 마지막에 연결하세요.';
}
document.getElementById('stepList').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const s = +b.dataset.s; step = step === s ? 0 : s; draw(); document.querySelector('.cur').scrollIntoView({block: 'start', behavior: 'smooth'}); });
document.getElementById('prev').onclick = () => { step = step <= 1 ? STEPS[mode].length : step - 1; draw(); };
document.getElementById('next').onclick = () => { step = step >= STEPS[mode].length ? 1 : step + 1; draw(); };
document.getElementById('showAll').onclick = () => { step = 0; draw(); };
document.addEventListener('mode', e => { mode = e.detail; draw(); });

// 탭
const tabs = [['tabBeg', 'vBeg', 'beginner'], ['tabSch', 'vSch', 'schematic']];
function show(id) {
  tabs.forEach(([t, v, h]) => { const on = h === id; document.getElementById(t).setAttribute('aria-selected', on); document.getElementById(v).hidden = !on; });
}
tabs.forEach(([t, , h]) => document.getElementById(t).onclick = () => { show(h); try { history.replaceState(null, '', '#' + h); } catch (e) { /* 미리보기 환경 */ } });
show(location.hash === '#schematic' ? 'schematic' : 'beginner');
window.addEventListener('hashchange', () => show(location.hash === '#schematic' ? 'schematic' : 'beginner'));
draw();
}
