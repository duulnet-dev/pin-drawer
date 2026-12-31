import test from 'node:test'; import assert from 'node:assert/strict';
import { parseName, ageDays, parseCsv, merge, makePack, readPack, colorBin } from '../js/util.js';
test('파일명', () => { assert.deepEqual(parseName('환상동물-000318-22D-용 여러 마리.jpg'), { f: '환상동물', h: 318, a: '22D', n: '용 여러 마리' }); assert.equal(ageDays('22D'), 22); assert.equal(ageDays('4M') | 0, 121); assert.equal(parseName('photo-1.jpg').f, ''); });
test('목록 csv', () => assert.deepEqual(parseCsv('\uFEFFno,file\r\n1,"가\\나, 다.jpg"\r\n'), [{ no: '1', file: '가\\나, 다.jpg' }]));
test('나중에 바꾼 쪽이 남음', () => { const l = new Map([['a', { id: 'a', t: 5 }], ['b', { id: 'b', t: 1 }], ['c', { id: 'c', t: 1 }]]); assert.deepEqual(merge(l, [{ id: 'a', t: 3 }, { id: 'b', t: 9 }]), { changed: true, stale: true }); assert.equal(l.get('a').t, 5); assert.equal(l.get('b').t, 9); assert.ok(l.has('c')); });
test('미리보기 묶음', async () => { const p = readPack(await (await makePack([['x', new Blob(['12'])], ['y', new Blob(['345'])]])).arrayBuffer()); assert.equal(await p[1][1].text(), '345'); });
test('색', () => { assert.equal(colorBin(20, 60, 200), 5); assert.equal(colorBin(250, 250, 250), 11); assert.equal(colorBin(5, 5, 5), 9); });
