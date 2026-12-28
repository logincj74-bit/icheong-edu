// 전주교대·예수대·호원대 2027 정시. 값은 모집요강 산출식을 손으로 계산한 것이고, 호원대 450점은 요강 15쪽 예시다. 점수는 모두 가상이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCompass } from '../compass-engine.js';
import { COMPASS_RULES_2027, COMPASS_UNITS_2027 } from '../compass-rules-2027.js';
import { subjectGains } from '../compass-consult.js';
import { compareUnit, findPlaces, regionOf } from '../compass-find.js';

const rule = (id) => COMPASS_RULES_2027.find((r) => r.id === id);
const x = (type, percentile, grade) => ({ type, percentile, grade, standard: 60 });
const scores = (k, m, type, e, inquiry, g = {}) => ({ korean: { percentile: k, standard: 120, grade: g.k }, math: { type, percentile: m, standard: 120, grade: g.m }, english: { grade: e }, history: { grade: 3 }, inquiry });
const run = (s, id) => calculateCompass(s, rule(id));
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test('전주교대: 네 영역 225점씩, 영역마다 소수 둘째 자리까지', () => {
  const r = run(scores(85, 81, 'probability', 2, [x('social', 90), x('science', 77)]), 'jnue-2027-elem');
  // 191.25 + 182.25 + 202.5 + 225×0.835=187.875→187.88
  near(r.total, 763.88);
  assert.equal(r.partial, true);
  near(run(scores(100, 100, 'calculus', 1, [x('social', 100), x('social', 100)]), 'jnue-2027-elem').total, 900);
  assert.equal(run(scores(85, 81, 'probability', 2, [x('social', 90), x('vocational', 77)]), 'jnue-2027-elem').status, 'hold');
});

test('예수대: 과목마다 기본 600점, 미적분·기하 10%, 과탐 3%', () => {
  near(run(scores(85, 80, 'calculus', 3, [x('science', 90), x('science', 70)]), 'yesu-2027-nursing').total, 981.52);
  near(run(scores(85, 80, 'probability', 3, [x('social', 90), x('social', 70)]), 'yesu-2027-nursing').total, 945);
  near(run(scores(100, 100, 'geometry', 1, [x('science', 100), x('social', 100)]), 'yesu-2027-nursing').total, 1039.5);
  assert.equal(run(scores(85, 80, 'calculus', 3, [x('vocational', 90), x('vocational', 70)]), 'yesu-2027-nursing').status, 'hold');
});

test('호원대: 등급이 좋은 2개 영역만 50%씩', () => {
  const r = run(scores(50, 40, 'probability', 4, [x('social', 30, 6), x('vocational', 40, 5)], { k: 3, m: 5 }), 'howon-2027-general');
  assert.equal(r.total, 450);
  assert.equal(r.partial, true);
  assert.deepEqual(r.components.map((c) => c.area), ['korean', 'english']);
  // 직업탐구 1등급 600 + 국어 3등급 480
  assert.equal(run(scores(50, 40, 'probability', 4, [x('social', 30, 6), x('vocational', 97, 1)], { k: 3, m: 5 }), 'howon-2027-nursing').total, 540);
  const none = run(scores(50, 40, 'probability', 4, [x('social', 30), x('social', 40)]), 'howon-2027-general');
  assert.equal(none.status, 'hold');
  assert.match(none.reasons[0], /등급/);
});

test('올리는 순서: 호원대는 등급, 두 대학은 백분위', () => {
  const h = subjectGains(scores(50, 40, 'probability', 4, [x('social', 30, 6), x('social', 40, 5)], { k: 3, m: 5 }), rule('howon-2027-general'));
  assert.deepEqual(h.map((g) => [g.label, g.gain]), [['영어 4등급 → 3등급', 30], ['국어 3등급 → 2등급', 30]]);
  assert.equal(subjectGains(scores(85, 80, 'calculus', 3, [x('science', 90), x('science', 70)]), rule('yesu-2027-nursing'))[0].label, '영어 3등급 → 2등급');
});

test('모집인원·지역·비교 방식', () => {
  const sum = (u) => COMPASS_UNITS_2027[u].reduce((n, y) => n + y.quota, 0);
  assert.deepEqual(['전주교육대학교', '예수대학교', '호원대학교'].map(sum), [79, 15, 30]);
  for (const u of ['전주교육대학교', '예수대학교', '호원대학교']) {
    assert.equal(regionOf(u), '전북');
    for (const y of COMPASS_UNITS_2027[u]) assert.ok(COMPASS_RULES_2027.some((r) => r.university === u && r.track === y.track), y.unit);
  }
  // 작년 산출식을 확인하지 못했으므로 예수대는 '방식 미확인'으로만 견준다(가상 합격선).
  const s = scores(85, 80, 'calculus', 3, [x('science', 90), x('science', 70)]); s.inquiry.forEach((y) => { y.maxStandard = 0; });
  const row = { university: '예수대학교', unit: '간호학부', program_name: '일반전형', csat_group: 'da', result_year: 2026, round: 'jeongsi', state: 'published', final_cut_70: 950, score_basis: '최종등록자 수능 환산점수(1,000점 만점)', note: '' };
  assert.equal(compareUnit(s, rule('yesu-2027-nursing'), run(s, 'yesu-2027-nursing'), row).how, 'score');
  const units = { 전주교육대학교: COMPASS_UNITS_2027.전주교육대학교, 예수대학교: COMPASS_UNITS_2027.예수대학교, 호원대학교: COMPASS_UNITS_2027.호원대학교 };
  const f = findPlaces(s, COMPASS_RULES_2027, units, [row]);
  assert.deepEqual([f.found.length, f.noData.length, f.held.length], [1, 1, 10]);
});
