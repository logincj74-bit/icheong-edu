// 수시 상담 그래프: 가상 숫자로 자리와 나누기를 확인한다.
import assert from 'node:assert/strict'; import test from 'node:test';
import { chunkGroups, cutText, drawCuts, gradeAxis, verdict } from '../susi-chart.js';
const row = (name, cuts, side = 'in') => ({ name, sub: '최저 없음', minimum: '최저 없음', quota: 10, years: cuts.map((c, i) => ({ year: 2026 - i, cuts: [c] })), side });
const groups = [{ name: '가상대학교', note: '전북', rows: [row('일반', [2.5, 2.7]), row('추천', [3.4])] }];
test('눈금은 합격선과 학생 내신을 모두 담는다', () => {
  assert.deepEqual(gradeAxis(groups, { low: 1.3, high: 2.6 }), { from: 1, to: 4 });
  assert.deepEqual(gradeAxis([{ rows: [row('가', [1.2])] }], { low: 1.1, high: 1.1 }), { from: 1, to: 3 });
  assert.deepEqual(gradeAxis([{ rows: [row('가', [8.9])] }], { low: 8.5, high: 8.5 }), { from: 7, to: 9 });
});
for (const width of [300, 640, 940]) test(`합격선 점은 눈금 자리에 놓이고 그림 밖으로 나가지 않는다 (${width})`, () => {
  const d = drawCuts(groups, { low: 2, high: 2, exact: true }, width); const cuts = d.ops.filter((o) => o.t === 'rect' && o.w === 3 && o.h === 24); const me = d.ops.filter((o) => o.t === 'dot' && o.label);
  assert.equal(cuts.length, 2); assert.equal(me.length, 2); assert(me[0].x < cuts[0].x && cuts[0].x < cuts[1].x); const words = d.ops.map((o) => o.text || '').join('|');
  assert.match(words, /2026년 합격선 2\.5 \(2025년 2\.7\)/); assert.match(words, /학생 2\|/); assert.match(words, /10명 모집/); assert.match(words, /합격선보다 좋음/); assert.doesNotMatch(words, /걸침|안쪽|바깥쪽/);
  for (const o of d.ops) assert(o.x >= 0 && o.x + (o.w || 0) <= width + 0.01 && o.y <= d.height, JSON.stringify(o));
});
test('긴 목록은 대학 이름을 되풀이하며 쪽으로 나눈다', () => {
  const many = [{ name: '가', rows: Array.from({ length: 20 }, () => row('전형', [2])) }, { name: '나', rows: [row('전형', [2])] }];
  const parts = chunkGroups(many, 17); assert.equal(parts.flat().reduce((n, g) => n + g.rows.length, 0), 21); assert(parts.every((p) => p.reduce((n, g) => n + g.rows.length, 0) <= 17)); assert.equal(parts[1][0].name, '가');
  assert.equal(cutText('짧은 이름', 12, 200), '짧은 이름'); assert.match(cutText('아주 길게 늘어놓은 전형 이름입니다', 12, 80), /…$/);
});
test('판정은 쉬운 말로: 여유·부족·아직 알 수 없음', () => {
  const exact = { low: 2, high: 2, exact: true }; const range = { low: 1.5, high: 2.5 };
  assert.deepEqual(verdict({ side: 'in', gap: '0.5 여유' }, exact), ['0.5 여유', '합격선보다 좋음']); assert.deepEqual(verdict({ side: 'out', gap: '0.3 부족' }, exact), ['0.3 부족', '합격선에 부족']);
  assert.equal(verdict({ side: 'over' }, range)[0], '아직 알 수 없음'); assert.equal(verdict({ side: 'over' }, exact)[0], '확인 필요'); assert.equal(verdict({ side: 'in' }, range)[0], '합격선보다 좋음');
});
