import test from 'node:test';
import assert from 'node:assert/strict';
import { compareLines, refreshCompare, toPick, comboCount, comboRows, emptyCombo, putPick, removePick, sanitizeCombo } from '../compass-combo.js';

// 가상 데이터만 쓴다.
const pick = (group, university = '가상대학교', unit = '가상학과') => ({ year: '2027', university, unit, group, quota: 10 });

test('가·나·다군에 한 곳씩 담긴다', () => {
  let combo = emptyCombo();
  for (const group of ['가', '나', '다']) combo = putPick(combo, pick(group)).combo;
  assert.equal(comboCount(combo), 3);
  assert.deepEqual(comboRows(combo).map((r) => r.group), ['가', '나', '다']);
});

test('같은 군에 다시 담으면 교체하고 바뀐 것을 알려 준다', () => {
  const first = putPick(emptyCombo(), pick('가', '가상대학교', '첫학과'));
  const second = putPick(first.combo, pick('가', '다른가상대학교', '둘째학과'));
  assert.equal(comboCount(second.combo), 1);
  assert.equal(second.combo['가'].unit, '둘째학과');
  assert.equal(second.replaced.unit, '첫학과');
});

test('모집군이 없거나 잘못된 값은 담지 않는다', () => {
  const combo = emptyCombo();
  assert.equal(putPick(combo, { university: '가상대학교', unit: '가상학과' }).added, null);
  assert.equal(putPick(combo, pick('라')).added, null);
  assert.equal(putPick(combo, pick('가', '', '')).added, null);
  assert.equal(comboCount(combo), 0);
});

test('빼기와 저장값 되살리기에서 깨진 칸은 버린다', () => {
  const combo = putPick(emptyCombo(), pick('나')).combo;
  assert.equal(comboCount(removePick(combo, '나')), 0);
  const restored = sanitizeCombo({ 가: pick('가'), 나: pick('다'), 다: '깨짐', 라: pick('가') });
  assert.equal(comboCount(restored), 1);
  assert.equal(restored['가'].university, '가상대학교');
  assert.deepEqual(sanitizeCombo(null), emptyCombo());
});

test('모집인원이 없으면 확인 필요로 남기고 지어내지 않는다', () => {
  const { added } = putPick(emptyCombo(), { year: '2027', university: '가상대학교', unit: '가상학과', group: '다' });
  assert.equal(added.quota, null);
});

const item = { university: '가상대학교', unit: '가상학과', group: '가', quota: 10, band: '비슷', diff: 0.5, how: 'same', mine: 700.123, cut: 699 };

test('대학 찾기의 비교를 넣은 성적과 함께 옮긴다', () => {
  const { added } = putPick(emptyCombo(), toPick(item, '2027', '성적A'));
  assert.deepEqual(added.compare, { band: '비슷', diff: 0.5, scores: '성적A', lines: ['내 700.12 / 작년 699 · 작년과 같은 계산 방식'] });
  assert.deepEqual(compareLines({ how: 'average', kind: '평균' }), [{ text: '작년 합격자 평균과 비교', sure: false }]);
});

test('성적을 바꿔 다시 찾으면 비교도 바뀌고, 견주지 못한 곳은 옛 비교가 남지 않는다', () => {
  let combo = putPick(emptyCombo(), toPick(item, '2027', '성적A')).combo;
  combo = putPick(combo, toPick({ ...item, group: '나', unit: '다른학과' }, '2027', '성적A')).combo;
  const next = refreshCompare(combo, [{ ...item, diff: -3, band: '낮음' }], '2027', '성적B');
  assert.equal(next['가'].compare.scores, '성적B');
  assert.equal(next['가'].compare.diff, -3);
  assert.equal(next['나'].unit, '다른학과');
  assert.equal(next['나'].compare, null);
});

test('저장된 비교가 깨졌으면 비교 없이 되살린다', () => {
  assert.equal(sanitizeCombo({ 가: { ...pick('가'), compare: { band: '여유' } } })['가'].compare, null);
});
