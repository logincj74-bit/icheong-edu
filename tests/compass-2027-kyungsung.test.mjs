// 경성대 약학과 2027 정시 나군. '공식 예시'는 시행계획·모집요강에 실린 계산 예시, 나머지 점수는 모두 가상이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCompass } from '../compass-engine.js';
import { COMPASS_RULES_2027, COMPASS_UNITS_2027 } from '../compass-rules-2027.js';
import { compareUnit, lastYearRow, regionOf } from '../compass-find.js';

const U = '경성대학교';
const rule = COMPASS_RULES_2027.find((r) => r.id === 'kyungsung-2027-medical');
const sci = (subject, standard, percentile = 80) => ({ type: 'science', subject, percentile, standard });
const student = (over = {}) => ({ korean: { standard: 112, percentile: 74 }, math: { standard: 109, percentile: 68, type: 'calculus' }, english: { grade: 2 }, history: { grade: 3 }, inquiry: [sci('화학Ⅰ', 50), sci('화학Ⅱ', 55)], ...over });
const run = (over) => calculateCompass(student(over), rule);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

test('공식 예시: 2027 시행계획 508.2점, 2026 모집요강 532.2점', () => {
  near(run().total, 508.2);
  near(run({ inquiry: [sci('화학Ⅰ', 64), sci('화학Ⅱ', 65)] }).total, 532.2);
});
test('과탐 Ⅱ는 과목마다 2점', () => {
  near(run({ inquiry: [sci('화학Ⅰ', 50), sci('생명과학Ⅰ', 55)] }).total, 506.2);
  near(run({ inquiry: [sci('화학Ⅱ', 50), sci('생명과학Ⅰ', 55)] }).total, 508.2);
  near(run({ inquiry: [sci('화학Ⅱ', 50), sci('생명과학Ⅱ', 55)] }).total, 510.2);
  const unknown = run({ inquiry: [sci('', 50), sci('', 55)] });
  near(unknown.total, 506.2); assert.equal(unknown.partial, true); assert.match(unknown.bonuses.map((b) => b.note).join(), /Ⅱ를 봤으면 과목을 골라/);
  assert.equal(run().partial, false);
});
test('영어 등급 환산점수', () => {
  [200, 198, 195, 190, 185, 180, 175, 170, 165].forEach((v, i) => near(run({ english: { grade: i + 1 } }).total, 112 + 109 * 1.2 + v * 0.8 + 107));
});
test('미적분·기하와 과탐 2과목만 계산하고, 요강에 없는 한국사는 점수에 넣지 않는다', () => {
  near(run({ math: { standard: 109, percentile: 68, type: 'geometry' } }).total, 508.2);
  assert.equal(run({ math: { standard: 109, percentile: 68, type: 'probability' } }).status, 'hold');
  assert.equal(run({ inquiry: [sci('화학Ⅱ', 55), { type: 'social', subject: '', percentile: 80, standard: 60 }] }).status, 'hold');
  near(run({ history: { grade: 9 } }).total, 508.2); near(run({ history: undefined }).total, 508.2);
});
test('나군 20명, 경상권, 작년 가군 결과와 과목별 컷으로 견준다', () => {
  assert.deepEqual(COMPASS_UNITS_2027[U], [{ unit: '약학과', group: '나', quota: 20, track: 'medical' }]); assert.equal(regionOf(U), '경상');
  const row = { university: U, unit: '약학과', program_name: '수능(일반전형)', csat_group: 'ga', result_year: 2026, round: 'jeongsi', state: 'published', final_cut_70: 500, score_basis: '최종등록자 수능 환산점수', note: '백분위 70% 국어 80.0 수학 80.0 탐구1 과탐 80.0 탐구2 과탐 80.0 평균백분위 80.0 영어등급 2.0' };
  const hit = lastYearRow([row], U, COMPASS_UNITS_2027[U][0]); assert.equal(hit, row);
  const result = compareUnit(student(), rule, run(), hit); assert.equal(result.how, 'area'); assert.ok(result.diff < 0);
});
