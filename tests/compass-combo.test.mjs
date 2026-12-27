import test from 'node:test';
import assert from 'node:assert/strict';
import { comboCount, comboRows, emptyCombo, putPick, removePick, sanitizeCombo } from '../compass-combo.js';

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
