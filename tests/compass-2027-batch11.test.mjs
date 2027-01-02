// 한의대 6곳·약대 6곳·교대 8곳과 한국교원대 초등 2027 정시. '요강 예시'는 모집요강에 실린 계산 예시, 나머지 점수는 모두 가상이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCompass } from '../compass-engine.js';
import { COMPASS_RULES_2027, COMPASS_UNITS_2027 } from '../compass-rules-2027.js';
import { compareUnit, lastYearRow, regionOf } from '../compass-find.js';

const rule = (code, track = 'medical') => COMPASS_RULES_2027.find((r) => r.id === `${code}-2027-${track}`);
const sci = (subject, percentile, standard = 66, maxStandard = 70) => ({ type: 'science', subject, percentile, standard, maxStandard });
const soc = (percentile, standard = 66, maxStandard = 70) => ({ type: 'social', subject: '', percentile, standard, maxStandard });
const student = (over = {}) => ({
  korean: { standard: 130, percentile: 96 }, math: { standard: 132, percentile: 97, type: 'calculus' }, english: { grade: 2 }, history: { grade: 3 },
  inquiry: [sci('화학Ⅰ', 95, 66, 70), sci('생명과학Ⅰ', 91, 64, 72)], ...over,
});
const run = (code, over, track) => calculateCompass(student(over), rule(code, track));
const near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) < by, `${a} != ${b}`);
const T = 139;

test('요강 예시: 동신대·상지대·세명대·목포대·교원대', () => {
  near(run('dongshin', { korean: { percentile: 70 }, math: { percentile: 90, type: 'calculus' }, english: { grade: 2 }, history: { grade: 2 }, inquiry: [sci('화학Ⅰ', 80), sci('물리학Ⅰ', 70)] }).total, 841.25);
  near(run('sangji', { korean: { percentile: 84 }, math: { percentile: 85, type: 'calculus' }, english: { grade: 3 }, history: { grade: 1 }, inquiry: [sci('화학Ⅰ', 90), sci('물리학Ⅰ', 84)] }, 'a').total, 835);
  near(run('semyung', { korean: { percentile: 96 }, math: { percentile: 91, type: 'geometry' }, english: { grade: 1 }, inquiry: [sci('화학Ⅰ', 92), sci('물리학Ⅰ', 97)] }).total, 972.3);
  near(run('mokpo', { korean: { percentile: 90 }, math: { percentile: 80, type: 'calculus' }, english: { grade: 2 }, inquiry: [sci('화학Ⅰ', 93), sci('물리학Ⅰ', 97)] }).total, 80 * 1.1 * 4 + 95 * 1.05 * 3 + 285, 0.006);
  near(run('knue', { korean: { percentile: 96 }, math: { percentile: 100, type: 'probability' }, english: { grade: 2 }, inquiry: [soc(100), soc(100)] }, 'elem').total, 390.6);
});

test('요강 산출식 그대로: 한의대·약대', () => {
  near(run('haany', {}, 'nat').total, 600 + 4 * (96 + 97 + 98 + 93) / 4 + 9);
  near(run('daejeon').total, 96 * 2.7 + 97 * 2.8 + 90 * 2 + 93 * 2.5 + 5 + 3 + 3);
  near(run('dongeui', {}, 'calc').total, 130 + 132 + 131 + rule('dongeui', 'calc').inquiryTable[95] + rule('dongeui', 'calc').inquiryTable[91], 0.006);
  near(run('duksung').total, 10 * (96 * 0.25 + 97 * 0.3 + 98 * 0.2 + 93 * 1.2 * 0.25) + 10);
  near(run('suncheon').total, 97 + 93 + 96);
  near(run('sahmyook').total, 10 * (96 * 0.25 + 97 * 1.05 * 0.3 + 95 * 0.25 + 93 * 1.03 * 0.2), 1e-4);
  const E = rule('erica').inquiryTable;
  near(run('erica').total, 130 / T * 250 + 132 / T * 350 + 99 * 1.5 + (E[95] + E[91]) * 1.03 / (69.24 * 2) * 250 + 10);
});

test('차의과대: 화학Ⅱ·생명과학Ⅱ를 본 과목에만 5%', () => {
  const C = rule('cha').inquiryTable;
  const want = (a, b) => 130 / T * 20 + 132 / T * 30 + 19.2 + (C[95] * a + C[91] * b) / (69.75 * 2) * 30;
  near(run('cha').total, want(1, 1));
  near(run('cha', { inquiry: [sci('화학Ⅱ', 95), sci('생명과학Ⅰ', 91)] }).total, want(1.05, 1));
  near(run('cha', { inquiry: [sci('물리학Ⅱ', 95), sci('생명과학Ⅱ', 91)] }).total, want(1, 1.05));
  assert.equal(run('cha', { inquiry: [sci('', 95), sci('', 91)] }).partial, true);
});

test('대전대·경인교대는 가산점을 더해도 만점까지만', () => {
  const top = { korean: { percentile: 100 }, math: { percentile: 100, type: 'calculus' }, english: { grade: 1 }, history: { grade: 1 }, inquiry: [sci('화학Ⅰ', 100), sci('물리학Ⅰ', 100)] };
  near(run('daejeon', top).total, 1000);
  near(run('ginue', top, 'elem').total, 1000);
});

test('교대 산출식', () => {
  near(run('cje', {}, 'elem').total, 1.25 * (130 + 132 + 130) + 240);
  near(run('cnue', {}, 'elem').total, 130 + 132 + 66 + 95 + 9.6);
  near(run('dnue', {}, 'elem').total, (130 + 132) / T * 300 + (66 / 70 + 64 / 72) * 100 + 195, 0.006);
  near(run('gjue', {}, 'elem').total, (130 + 132 + 190 + 130) / 800 * 500 + 1.75, 0.006);
  near(run('gnue', {}, 'elem').total, (96 + 97 + 93) / 300 * 750 + 240 + 1.5);
  near(run('ginue', {}, 'elem').total, 2.5 * (96 + 97 * 1.03 + 95 + 93), 0.0006);
  near(run('cue', {}, 'elem').total, 2 * (96 + 97 + 93) + 194);
  near(run('snue', {}, 'elem').total, (130 + 132 + 130) * 266.7 / 160, 0.0003);
});

test('지원 자격과 수능최저에 맞지 않으면 계산하지 않는다', () => {
  const prob = { math: { standard: 132, percentile: 97, type: 'probability' } };
  for (const [c, t] of [['haany', 'nat'], ['dongeui', 'calc'], ['sangji', 'a'], ['mokpo'], ['suncheon'], ['cha']]) assert.equal(run(c, prob, t).status, 'hold', c);
  assert.match(run('haany', {}, 'hum').reasons.join(), /확률과통계/);
  assert.equal(run('haany', { ...prob, inquiry: [soc(95), soc(91)] }, 'hum').status, 'ok');
  assert.match(run('mokpo', { inquiry: [sci('물리학Ⅰ', 95), sci('지구과학Ⅰ', 91)] }).reasons.join(), /화학/);
  for (const c of ['ginue', 'snue']) {
    assert.match(run(c, { english: { grade: 4 } }, 'elem').reasons.join(), /영어 3등급/);
    assert.match(run(c, { history: { grade: 5 } }, 'elem').reasons.join(), /한국사 4등급/);
  }
});

test('모집인원과 지역', () => {
  const want = { 대구한의대학교: ['경상', 20], 대전대학교: ['충청', 11], 동신대학교: ['광주·전남', 8], 동의대학교: ['경상', 14], 상지대학교: ['강원', 24], 세명대학교: ['충청', 14], 덕성여자대학교: ['서울', 30], 국립목포대학교: ['광주·전남', 11], 국립순천대학교: ['광주·전남', 12], 삼육대학교: ['서울', 12], 차의과학대학교: ['경기·인천', 12], '한양대학교 ERICA캠퍼스': ['경기·인천', 10], 청주교육대학교: ['충청', 68], 춘천교육대학교: ['강원', 120], 대구교육대학교: ['경상', 56], 공주교육대학교: ['충청', 159], 광주교육대학교: ['광주·전남', 53], 경인교육대학교: ['경기·인천', 172], 진주교육대학교: ['경상', 102], 서울교육대학교: ['서울', 108], 한국교원대학교: ['충청', 33] };
  for (const [u, [region, n]] of Object.entries(want)) {
    assert.equal(regionOf(u), region, u);
    assert.equal(COMPASS_UNITS_2027[u].reduce((s, x) => s + x.quota, 0), n, u);
    for (const x of COMPASS_UNITS_2027[u]) assert.ok(COMPASS_RULES_2027.some((r) => r.university === u && r.track === x.track), u);
  }
});

test('작년 결과 연결(가상 합격선)', () => {
  const row = (university, unit, program_name, note, over = {}) => ({ university, unit, program_name, csat_group: 'na', result_year: 2026, round: 'jeongsi', state: 'published', final_cut_70: 500, score_basis: '최종등록자 수능 환산점수', note, ...over });
  const good = '백분위 평균 50% 91.0 · 70% 90.0; 백분위 70% 국어 90.0 수학 90.0 탐구1 과탐 90.0 탐구2 과탐 90.0 평균백분위 90.0 영어등급 2.0';
  const how = (code, university, rows) => { const hit = lastYearRow(rows, university, COMPASS_UNITS_2027[university][0]); return hit && compareUnit(student(), rule(code), run(code), hit)?.how; };
  assert.equal(how('cha', '차의과학대학교', [row('차의과학대학교', '약학대학', '수능(일반전형)', good)]), 'area');
  assert.equal(how('erica', '한양대학교 ERICA캠퍼스', [row('한양대학교', '약학과', '수능(일반)', good, { campus: 'ERICA' })]), 'area');
  assert.equal(how('duksung', '덕성여자대학교', [row('덕성여자대학교', '약학과(6년제)', '수능(수능100%전형)', good, { csat_group: 'ga' })]), 'area');
  // 원문이 1로 적은 백분위는 쓰지 않는다. 환산점수가 있을 때만 그 점수로 참고만 견준다.
  const ones = '백분위 평균 50% 1.0 · 70% 1.0; 백분위 70% 국어 1.0 평균백분위 1.0';
  assert.equal(how('mokpo', '국립목포대학교', [row('국립목포대학교', '약학과', '수능위주(일반전형)', ones)]), 'score');
  assert.ok(!how('mokpo', '국립목포대학교', [row('국립목포대학교', '약학과', '수능위주(일반전형)', ones, { final_cut_70: null })]));
  // 상지대는 전형 이름에 A·B가 적힌 결과만 그 형에 붙인다
  assert.match(lastYearRow([row('상지대학교', '한의예과', '수능(정시-수능일반, 한의대A)', good), row('상지대학교', '한의예과', '수능(정시-수능일반, 한의대B)', good)], '상지대학교', COMPASS_UNITS_2027.상지대학교[0]).program_name, /한의대A/);
  assert.equal(lastYearRow([row('상지대학교', '한의예과', '수능(정시-수능일반)', good)], '상지대학교', COMPASS_UNITS_2027.상지대학교[0]), null);
});
