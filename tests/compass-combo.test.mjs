import test from 'node:test';
import assert from 'node:assert/strict';
import { gapText, scoreText, subjectPairs, verdictText, compareLines, refreshCompare, toPick, comboCount, comboRows, emptyCombo, putPick, removePick, sanitizeCombo } from '../compass-combo.js';
import { gaugeSpot, subjectFloor } from '../compass-chart.js';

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
  assert.deepEqual(added.compare, { band: '비슷', diff: 0.5, scores: '성적A', unsure: false, points: { mine: 700.123, cut: 699, unit: '점', rough: false, mean: false }, subjects: null, older: false, total: null, lines: ['내 700.12 / 작년 699 · 작년과 같은 계산 방식'] });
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

test('부족한 점수와 대략의 위치를 쉬운 말로 적는다', () => {
  assert.equal(gapText({ mine: 812.3, cut: 830.1, unit: '점' }), '17.8점 부족해요');
  assert.equal(gapText({ mine: 90, cut: 88.5, unit: '백분위' }), '백분위 1.5 높아요');
  assert.match(verdictText({ band: '여유', diff: 5 }), /합격 가능권/);
  assert.match(verdictText({ band: '비슷', diff: -1 }), /합격선 근처/);
  assert.match(verdictText({ band: '낮음', diff: -3 }), /추가합격/);
  assert.match(verdictText({ band: '낮음', diff: -9 }), /많이 낮아요/);
  assert.match(verdictText({ band: '여유', diff: 5, unsure: true, points: { mean: true } }), /^참고만: 작년 합격자 평균/);
});

test('넣은 성적과 과목별 비교를 적고, 쓰지 않는 표준점수는 적지 않는다', () => {
  const s = { korean: { standard: 120, percentile: 80 }, math: { standard: 110, percentile: 70, elective: '미적분' }, english: { grade: 2 }, history: { grade: 3 }, inquiry: [{ name: '사회탐구', standard: 0, percentile: 60 }, { name: '과학탐구', standard: 0, percentile: 71 }] };
  assert.equal(scoreText(s), '넣은 성적 (표준점수/백분위): 국어 120/80, 수학(미적분) 110/70, 사회탐구 백분위 60, 과학탐구 백분위 71, 영어 2등급, 한국사 3등급');
  assert.deepEqual(subjectPairs(s, { korean: 85, math: 75, inquiry: [['social', 70], ['science', 71]], english: 3 }), { rows: [['국어', 80, 85], ['수학', 70, 75], ['탐구', 65.5, 70.5]], english: [2, 3] });
  assert.equal(subjectPairs(s, null), null);
});

test('견주지 못한 까닭을 적고 저장해도 남긴다', () => {
  const combo = putPick(emptyCombo(), toPick(item, '2027', '성적A')).combo;
  const next = refreshCompare(combo, [], '2027', '성적B', null, () => '계산 보류');
  assert.equal(sanitizeCombo(JSON.parse(JSON.stringify(next)))['가'].why, '계산 보류');
});

test('도표: 합격선은 가운데, 벗어난 값은 끝에 두고 알린다', () => {
  assert.deepEqual(gaugeSpot(0, 0, 200), { x: 100, over: 0 });
  assert.deepEqual(gaugeSpot(-2, 0, 200), { x: 80, over: 0 });
  assert.deepEqual(gaugeSpot(-15, 0, 200), { x: 0, over: -1 });
  assert.deepEqual(gaugeSpot(12, 0, 200), { x: 200, over: 1 });
  assert.equal(subjectFloor([['국어', 78, 88], ['수학', 50, 84]]), 40);
  assert.equal(subjectFloor([['국어', 3, 88]]), 0);
});
