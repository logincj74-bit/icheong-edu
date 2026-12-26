import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCompass } from '../compass-engine.js';
import { COMPASS_RULES_2027 as RULES, COMPASS_UNITS_2027 as UNITS } from '../compass-rules-2027.js';

const rule = (id) => RULES.find((r) => r.id === id);
const x = (type, percentile, standard = 60, maxStandard = 70) => ({ type, name: type, percentile, standard, maxStandard });
const base = { korean: { standard: 128, percentile: 94, maxStandard: 140 }, math: { type: 'calculus', standard: 135, percentile: 96, maxStandard: 140 }, english: { grade: 2 }, history: { grade: 3 }, inquiry: [x('social', 93, 62), x('social', 98, 68)] };

test('서강대: 요강 35쪽 산출 예시와 같고 표 세 개를 계열에 맞게 쓴다', () => {
  const sample = Array(101).fill(0); sample[93] = 64.3; sample[98] = 67.4; // 예시의 임의 변환표준점수
  assert.equal(calculateCompass(base, { ...rule('sogang-2027-hum'), inquiryTable: sample }).total, 504.82);
  const ends = (t) => [0, 50, 100].map((p) => rule(`sogang-2027-${t}`).inquiryTable[p]);
  assert.deepEqual(ends('hum'), [30.53, 53.82, 70.5]);
  assert.deepEqual(ends('nat'), [30.53, 57.4, 71.5]);
  assert.deepEqual(ends('free'), [30.53, 50.44, 70]);
  assert.ok(['hum', 'nat', 'free'].every((t) => rule(`sogang-2027-${t}`).inquiryTable.length === 101));
});
test('건국대 글로컬: 가산 뒤 100점까지만 인정하고 우수 2영역만 본다', () => {
  const s = { ...base, korean: { ...base.korean, percentile: 60 }, math: { ...base.math, percentile: 95 }, english: { grade: 3 }, inquiry: [x('science', 50), x('science', 70)] };
  assert.equal(calculateCompass(s, rule('konkuk-glocal-2027-nat')).total, 925); // 수학 104.5→100, 영어 85
  assert.equal(calculateCompass(s, rule('konkuk-glocal-2027-hum')).total, 900); // 수학 95, 영어 85
  assert.equal(calculateCompass(s, rule('konkuk-glocal-2027-art')).total, 360);
  const med = { ...s, korean: { standard: 70, percentile: 60, maxStandard: 140 }, math: { type: 'calculus', standard: 105, percentile: 95, maxStandard: 140 }, english: { grade: 1 }, inquiry: [x('science', 90, 70), x('science', 70, 35)] };
  assert.equal(calculateCompass(med, rule('konkuk-glocal-2027-medical')).total, 750); // 100 + 225 + 200 + 225
  assert.equal(calculateCompass(base, rule('konkuk-glocal-2027-medical')).status, 'hold');
});
test('서강대·글로컬 인원 합이 요강과 같고 모든 학과에 규칙이 있다', () => {
  const sum = (u, g) => UNITS[u].filter((v) => !g || v.group === g).reduce((n, v) => n + v.quota, 0);
  assert.equal(sum('서강대학교'), 623); assert.equal(sum('서강대학교', '다'), 49 + 25 + 36);
  assert.equal(sum('건국대학교 글로컬캠퍼스'), 142 + 115);
  for (const u of ['서강대학교', '건국대학교 글로컬캠퍼스']) for (const v of UNITS[u]) assert.ok(RULES.some((r) => r.university === u && r.track === v.track), v.unit);
});
