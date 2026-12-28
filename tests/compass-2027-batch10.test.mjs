// 의대 12개 대학 2027 정시(의예·약학). 기대값은 모집요강 산출식을 손으로 옮긴 것이고 점수는 모두 가상이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCompass } from '../compass-engine.js';
import { COMPASS_RULES_2027, COMPASS_UNITS_2027 } from '../compass-rules-2027.js';
import { compareUnit, lastYearRow, regionOf } from '../compass-find.js';

const rule = (code) => COMPASS_RULES_2027.find((r) => r.id === `${code}-2027-medical`);
const sci = (subject, percentile, standard, maxStandard) => ({ type: 'science', subject, percentile, standard, maxStandard });
const student = (over = {}) => ({
  korean: { standard: 130, percentile: 96 }, math: { standard: 132, percentile: 97, type: 'calculus' }, english: { grade: 2 }, history: { grade: 3 },
  inquiry: [sci('화학Ⅰ', 95, 66, 70), sci('생명과학Ⅰ', 91, 64, 72)], ...over,
});
const near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) < by, `${a} != ${b}`);
const total = (code, over) => calculateCompass(student(over), rule(code)).total;
const T = 139; const R = (66 / 70 + 64 / 72) / 2;

test('요강 산출식 그대로', () => {
  near(total('konyang'), 96 * 2 + 97 * 3 + 98 * 2 + 93 * 3);
  near(total('schu'), 800 + 2 * (96 * 0.2 + 97 * 1.1 * 0.3 + 92 * 0.3 + 93 * 1.1 * 0.2));
  near(total('hallym'), 130 / T * 200 + 132 / T * 400 + 95 + R * 300, 0.006);
  near(total('ulsan'), 1000 * (130 / T * 0.2 + 132 / T * 0.3 + 0.98 * 0.19 + R * 0.3 + 0.01));
  near(total('keimyung'), 96 + 97 * 1.2 + 98 * 0.8 + 93 + 4.5);
  near(total('kosin'), 130 + 132 * 1.5 + 133 * 1.5 + 130);
  near(total('dcu'), 4 * (130 * 0.3 + 132 * 0.3 + 180 * 0.1 + (R * 100 + 4) * 0.3), 0.0006);
  near(total('donga'), 130 + 132 + 198 + 130 * 1.05 + 1);
  near(total('eulji'), 10 * (96 * 0.3 + 97 * 0.3 + 95 * 0.1 + 93 * 0.3) + 5);
  near(total('inje'), 130 + 132 + 130 + 130);
  near(total('yu'), 96 * 2 + 97 * 2.8 + 95 * 0.8 + 93 * 2.4 + 9.6);
});

test('순천향대 최고점은 요강의 1,007.6점', () => {
  near(total('schu', { korean: { percentile: 100 }, math: { percentile: 100, type: 'geometry' }, english: { grade: 1 }, inquiry: [sci('물리학Ⅰ', 100), sci('화학Ⅰ', 100)] }), 1007.6);
});

test('가톨릭관동대: 과탐 2과목 5%, 화학Ⅱ·생명과학Ⅱ가 있으면 7%', () => {
  const want = (f) => 10 * (96 * 0.2 + 97 * 0.3 + 98 * 0.2 + 93 * f * 0.3) + 10;
  near(total('cku'), want(1.05));
  near(total('cku', { inquiry: [sci('화학Ⅱ', 95), sci('생명과학Ⅰ', 91)] }), want(1.07));
  near(total('cku', { inquiry: [sci('물리학Ⅱ', 95), sci('생명과학Ⅰ', 91)] }), want(1.05));
  near(total('cku', { inquiry: [sci('화학Ⅱ', 95), { type: 'social', percentile: 91 }] }), want(1));
  const blank = calculateCompass(student({ inquiry: [sci('', 95), sci('', 91)] }), rule('cku'));
  assert.ok(blank.bonuses.some((b) => /화학Ⅱ/.test(b.note || '')));
});

test('필수 과목을 보지 않으면 계산하지 않는다', () => {
  const social = [{ type: 'social', percentile: 95, standard: 66, maxStandard: 70 }, sci('화학Ⅰ', 91, 64, 72)];
  for (const code of ['hallym', 'ulsan', 'keimyung', 'kosin', 'dcu', 'inje']) assert.equal(calculateCompass(student({ math: { standard: 132, percentile: 97, type: 'probability' } }), rule(code)).status, 'hold', code);
  for (const code of ['konyang', 'hallym', 'ulsan', 'keimyung', 'kosin', 'dcu', 'yu', 'eulji', 'inje']) assert.equal(calculateCompass(student({ inquiry: social }), rule(code)).status, 'hold', code);
  for (const code of ['schu', 'cku', 'donga']) assert.equal(calculateCompass(student({ inquiry: social }), rule(code)).status, 'ok', code);
});

test('모집인원·지역·작년 학과 이름', () => {
  const want = { 건양대학교: ['충청', 6], 순천향대학교: ['충청', 10], 가톨릭관동대학교: ['강원', 19], 한림대학교: ['강원', 25], 울산대학교: ['경상', 6], 계명대학교: ['경상', 18], 고신대학교: ['경상', 18], 대구가톨릭대학교: ['경상', 20], 동아대학교: ['경상', 20], 영남대학교: ['경상', 57], 을지대학교: ['충청', 7], 인제대학교: ['경상', 46] };
  for (const [u, [region, quota]] of Object.entries(want)) {
    assert.equal(regionOf(u), region, u);
    assert.equal(COMPASS_UNITS_2027[u].reduce((n, y) => n + y.quota, 0), quota, u);
  }
  // 표준점수를 어림한 값이 전국 최고점을 넘어도 비교가 막히지 않는다(가상 합격선).
  const row = { university: '울산대학교', unit: '의예과', program_name: '일반전형', csat_group: 'ga', result_year: 2026, round: 'jeongsi', state: 'published', final_cut_70: 900, note: '백분위 70% 국어 100 수학 100 탐구1 과탐 99 탐구2 과탐 98 평균백분위 99 영어등급 1' };
  assert.equal(compareUnit(student(), rule('ulsan'), calculateCompass(student(), rule('ulsan')), row).how, 'area');
  assert.ok(lastYearRow([{ ...row, university: '가톨릭관동대학교', unit: '의학과', csat_group: 'da' }], '가톨릭관동대학교', COMPASS_UNITS_2027.가톨릭관동대학교[0]));
});

test('을지대: 생명과학을 보지 않으면 지원할 수 없고, 과목을 고르지 않으면 알려 준다', () => {
  const run = (a, b) => calculateCompass(student({ inquiry: [sci(a, 95), sci(b, 91)] }), rule('eulji'));
  assert.match(run('물리학Ⅰ', '화학Ⅱ').reasons[0], /생명과학Ⅰ이나 생명과학Ⅱ/);
  assert.equal(run('물리학Ⅰ', '생명과학Ⅱ').status, 'ok');
  assert.ok(run('물리학Ⅰ', '').bonuses.some((b) => /생명과학/.test(b.note || '')));
});

test('인제대: 지역인재가 아닌 전형과 견주고 참고만 한다(가상 합격선)', () => {
  const row = (program_name, final_cut_70) => ({ university: '인제대학교', unit: '의예과', program_name, csat_group: 'ga', result_year: 2026, round: 'jeongsi', state: 'published', final_cut_70, score_basis: '최종등록자 수능 환산점수', note: '백분위 70% 국어 90 수학 90 평균백분위 90 영어등급 1' });
  const hit = lastYearRow([row('수능(지역인재전형)', 500), row('수능(수능전형)', 520), row('수능(기초생활수급권자전형)', 480)], '인제대학교', COMPASS_UNITS_2027.인제대학교[0]);
  assert.equal(hit.final_cut_70, 520);
  assert.equal(compareUnit(student(), rule('inje'), calculateCompass(student(), rule('inje')), hit).how, 'score');
});
