// 성균관대 2027 정시. 기대값은 2026-12-28 「수능 성적 반영방법」 계산식을 손으로 옮긴 것이고 점수는 모두 가상이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCompass } from '../compass-engine.js';
import { COMPASS_RULES_2027, COMPASS_UNITS_2027 } from '../compass-rules-2027.js';
import { compareUnit, lastYearRow, regionOf } from '../compass-find.js';

const rule = (t) => COMPASS_RULES_2027.find((r) => r.id === `skku-2027-${t}`);
const x = (type, percentile) => ({ type, subject: '', percentile, standard: 60 });
const student = (over = {}) => ({ korean: { standard: 125, percentile: 90 }, math: { standard: 130, percentile: 98, type: 'calculus' }, english: { grade: 2 }, history: { grade: 5 }, inquiry: [x('science', 90), x('social', 92)], ...over });
const total = (t, over) => calculateCompass(student(over), rule(t)).total;
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);
const r2 = (v) => Math.round(v * 100 + 1e-6) / 100;

test('가군: 계산식 그대로, 가산은 해당 모집단위만', () => {
  near(total('gaFree'), r2(125 * 1.75) + r2(130 * 2.25) + r2((66.28 + 64.99) * 0.5) + r2(127.5 * 0.5) - 1);
  near(total('gaSoc'), r2(125 * 1.75) + r2(133.9 * 2.25) + r2((64.35 + 64.99) * 0.5) + 63.75 - 1);
  // 자연과학계열: 수학 130 < 탐구 합 66.25 + 64.91 = 131.16이라 탐구에 2배
  near(total('gaNat'), 93.75 + 195 + r2((66.25 + 64.91) * 2) + r2(127.5 * 0.75) - 1);
  // 의상학과: 미적분 가산 뒤 수학이 더 높아 수학에 2배
  near(total('gaFashion'), 93.75 + r2(133.9 * 2) + r2((64.32 + 64.91) * 1.5) + 95.63 - 1);
  near(total('gaMed'), 187.5 + 195 + 66.28 + 64.99 + 127.5 - 1);
  near(total('gaArt'), r2(125 * 1.35) + r2((64.35 + 64.99) * 1.35) + 38.25 - 0.6);
  near(total('gaSport'), r2(125 * 1.225) + 113.75 + r2(64.99 * 2.1) + r2(127.5 * 0.35) - 0.7);
});

test('나군: 가산점을 더한 뒤 높은 과목 70%, 낮은 과목 30%', () => {
  // 과탐 90 → 92.70이 사탐 92보다 높아진다
  near(total('naEng'), 270 + 441 + r2(92.7 * 1.05) + r2(92 * 0.45) + 99 - 1);
  near(total('naFilm'), 270 + 441 + r2(92 * 1.05) + r2(90 * 0.45) + 99 - 1);
  near(total('naBiz'), 270 + r2(100.94 * 4.5) + r2(92 * 1.05) + r2(90 * 0.45) + 99 - 1);
  near(total('naHum'), 270 + 343 + r2(92 * 1.05) + r2(90 * 0.45) + 198 - 1);
  near(total('naElec', { korean: { standard: 135, percentile: 99 } }), 346.5 + 294 + r2(92.7 * 1.05) + r2(92 * 0.45) + 198 - 1);
});

test('다군: 가산점을 더한 뒤 높은 1과목', () => {
  near(total('daSemi'), 218.75 + 292.5 + 65.44 + 63.75 - 1);
  near(total('daEcon'), 218.75 + r2(133.9 * 2.25) + 64.35 + 63.75 - 1);
  near(total('daBiz'), 187.5 + r2(133.9 * 1.75) + r2(64.35 * 2.5) + 63.75 - 1);
  near(total('daBio'), 187.5 + 227.5 + r2(65.44 * 2.5) + 63.75 - 1);
});

test('기하는 가산하지 않고, 나군은 만점이 1,000점을 넘을 수 있다', () => {
  const geo = { math: { standard: 130, percentile: 98, type: 'geometry' } };
  near(total('gaSoc', geo), total('gaSoc', { math: { standard: 130, percentile: 98, type: 'probability' } }));
  near(total('naEng', { korean: { percentile: 100 }, math: { percentile: 100, type: 'calculus' }, english: { grade: 1 }, history: { grade: 1 }, inquiry: [x('science', 100), x('science', 100)] }), 1004.5);
});

test('모집인원은 요강 총괄표와 같고, 이름이 바뀐 학과도 작년과 견준다(가상 합격선)', () => {
  const units = COMPASS_UNITS_2027.성균관대학교; const sum = (g) => units.filter((u) => u.group === g).reduce((n, u) => n + u.quota, 0);
  assert.deepEqual([sum('가'), sum('나'), sum('다')], [615, 673, 175]);
  assert.equal(regionOf('성균관대학교'), '서울');
  for (const u of units) assert.ok(rule(u.track), u.unit);
  const row = (unit, g) => ({ university: '성균관대학교', unit, program_name: '수능 일반전형', csat_group: g, result_year: 2026, round: 'jeongsi', state: 'published', final_cut_70: 90, score_basis: '최종등록자 수능 백분위', note: '' });
  const hit = lastYearRow([row('소프트웨어학과', 'na'), row('공학계열', 'na')], '성균관대학교', units.find((u) => u.unit === '컴퓨터공학과'));
  assert.equal(hit.unit, '소프트웨어학과');
  assert.equal(compareUnit(student(), rule('naEng'), calculateCompass(student(), rule('naEng')), hit).how, 'average');
  assert.equal(lastYearRow([row('미술학과(동양화)', 'ga'), row('미술학과(서양화)', 'ga')], '성균관대학교', units.find((u) => u.unit === '미술학과(서양화)')).unit, '미술학과(서양화)');
});
