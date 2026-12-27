// 게임 문장에 나오는 글자가 줄인 글꼴에 모두 들어 있는지 본다. 글꼴을 다시 뽑을 때 font/chars.txt도 함께 고친다.
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
const at = p => new URL('../' + p, import.meta.url), have = new Set(readFileSync(at('font/chars.txt'), 'utf8'));
const text = ['index.html', ...readdirSync(at('js/')).map(f => 'js/' + f)].map(f => readFileSync(at(f), 'utf8')).join(''), miss = [...new Set(text)].filter(c => c > '~' && !have.has(c));
assert.deepEqual(miss, [], '글꼴에 없는 글자: ' + miss.join('')); console.log('글꼴에 빠진 글자가 없어요');
