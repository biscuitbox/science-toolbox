/*
 * 기본 연습곡 (모두 저작권이 없는 곡).
 * 표기법: "음이름옥타브:박자"  예) C4:1  E4:1.5  화음은 C3+E3+G3:4  쉼표는 R:1  마디줄 | 는 무시
 */
(function (global) {
  'use strict';

  const NOTE_INDEX = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  function nameToPitch(name) {
    const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
    if (!m) throw new Error('잘못된 음 이름: ' + name);
    const accidental = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
    return NOTE_INDEX[m[1]] + accidental + (parseInt(m[3], 10) + 1) * 12;
  }

  function parseLine(text, hand, secPerBeat) {
    const notes = [];
    let beat = 0;
    for (const token of text.split(/\s+/)) {
      if (!token || token === '|') continue;
      const [names, len] = token.split(':');
      const beats = parseFloat(len);
      if (names !== 'R') {
        for (const nm of names.split('+')) {
          notes.push({
            pitch: nameToPitch(nm),
            start: beat * secPerBeat,
            end: (beat + beats * 0.92) * secPerBeat, // 같은 음이 이어질 때 끊어 보이도록 살짝 짧게
            velocity: 90,
            hand,
          });
        }
      }
      beat += beats;
    }
    return notes;
  }

  function makeSong(def) {
    return {
      id: def.id,
      title: def.title,
      bpm: def.bpm,
      timeSig: def.timeSig || [4, 4],
      build() {
        const spb = 60 / def.bpm;
        const notes = parseLine(def.right, 'R', spb).concat(def.left ? parseLine(def.left, 'L', spb) : []);
        notes.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
        return notes;
      },
    };
  }

  const SONGS = [
    {
      id: 'scale-c',
      title: '다장조 음계 (양손)',
      bpm: 80,
      right: 'C4:1 D4:1 E4:1 F4:1 | G4:1 A4:1 B4:1 C5:1 | B4:1 A4:1 G4:1 F4:1 | E4:1 D4:1 C4:2',
      left: 'C3:1 D3:1 E3:1 F3:1 | G3:1 A3:1 B3:1 C4:1 | B3:1 A3:1 G3:1 F3:1 | E3:1 D3:1 C3:2',
    },
    {
      id: 'twinkle',
      title: '작은별',
      bpm: 100,
      right:
        'C4:1 C4:1 G4:1 G4:1 | A4:1 A4:1 G4:2 | F4:1 F4:1 E4:1 E4:1 | D4:1 D4:1 C4:2 | ' +
        'G4:1 G4:1 F4:1 F4:1 | E4:1 E4:1 D4:2 | G4:1 G4:1 F4:1 F4:1 | E4:1 E4:1 D4:2 | ' +
        'C4:1 C4:1 G4:1 G4:1 | A4:1 A4:1 G4:2 | F4:1 F4:1 E4:1 E4:1 | D4:1 D4:1 C4:2',
      left:
        'C3:4 | F3:2 C3:2 | F3:2 C3:2 | G2:2 C3:2 | ' +
        'C3:2 F3:2 | C3:2 G2:2 | C3:2 F3:2 | C3:2 G2:2 | ' +
        'C3:4 | F3:2 C3:2 | F3:2 C3:2 | G2:2 C3:2',
    },
    {
      id: 'mary',
      title: '메리의 어린 양',
      bpm: 110,
      right:
        'E4:1 D4:1 C4:1 D4:1 | E4:1 E4:1 E4:2 | D4:1 D4:1 D4:2 | E4:1 G4:1 G4:2 | ' +
        'E4:1 D4:1 C4:1 D4:1 | E4:1 E4:1 E4:1 E4:1 | D4:1 D4:1 E4:1 D4:1 | C4:4',
      left: 'C3:4 | C3:4 | G2:4 | C3:4 | C3:4 | C3:4 | G2:4 | C3:4',
    },
    {
      id: 'ode-to-joy',
      title: '환희의 송가 (베토벤)',
      bpm: 110,
      right:
        'E4:1 E4:1 F4:1 G4:1 | G4:1 F4:1 E4:1 D4:1 | C4:1 C4:1 D4:1 E4:1 | E4:1.5 D4:0.5 D4:2 | ' +
        'E4:1 E4:1 F4:1 G4:1 | G4:1 F4:1 E4:1 D4:1 | C4:1 C4:1 D4:1 E4:1 | D4:1.5 C4:0.5 C4:2',
      left: 'C3:4 | G2:4 | C3:4 | G2:4 | C3:4 | G2:4 | C3:4 | G2:2 C3:2',
    },
  ].map(makeSong);

  global.BUILTIN_SONGS = SONGS;
  global.nameToPitch = nameToPitch;
})(typeof window !== 'undefined' ? window : globalThis);
