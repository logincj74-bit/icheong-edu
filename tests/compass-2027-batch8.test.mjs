import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCompass } from '../compass-engine.js';
import { lastYearRow, regionOf } from '../compass-find.js';
import { COMPASS_RULES_2027, COMPASS_UNITS_2027 } from '../compass-rules-2027.js';

const rule = (id) => { const r = COMPASS_RULES_2027.find((x) => x.id === id); assert.ok(r, id); return r; };
const run = (s, r) => calculateCompass(s, typeof r === 'string' ? rule(r) : r);
const total = (s, r) => { const x = run(s, r); assert.equal(x.status, 'ok', String(x.reasons)); return Math.round(x.total * 1e6) / 1e6; };
const held = (s, id, text) => { const r = run(s, id); assert.equal(r.status, 'hold', id); assert.match(r.reasons.join(' '), text); };
const p = (type, percentile, subject) => ({ name: subject || type, type, percentile, subject });
const st = (type, standard, maxStandard) => ({ name: type, type, standard, maxStandard, percentile: 90 });
const make = (k, m, mathType, e, h, ...inquiry) => ({ korean: k, math: { ...m, type: mathType }, english: { grade: e }, history: { grade: h }, inquiry });
const S = (standard) => ({ standard });
const P = (percentile) => ({ percentile });

// 요강 예시는 변환표준점수를 바로 준다. 예시 값이 그대로 나오도록 표만 바꿔 같은 산식을 확인한다.
const withTable = (id, values, extra = {}) => ({ ...rule(id), inquiryTable: Object.fromEntries(values.map((v) => [v, v])), ...extra });

test('광운대: 요강 계산 예시 3개와 같다', () => {
  const zero = { historyBonusTable: null, mathMultiplier: null, inquiryBonus: null }; // 예시는 가산점 미포함
  assert.equal(total(make(S(116), S(129), 'probability', 2, 1, p('social', 61), p('social', 60)), withTable('kwangwoon-2027-nat', [61, 60], zero)), 691);
  assert.equal(total(make(S(125), S(137), 'probability', 2, 1, p('social', 63), p('social', 67)), withTable('kwangwoon-2027-hum', [63, 67], zero)), 719.25);
  assert.equal(total(make(S(120), S(110), 'probability', 4, 1, p('social', 62), p('social', 56)), withTable('kwangwoon-2027-biz', [62, 56], zero)), 653);
});

test('광운대: 자연계열만 미적분·기하와 과탐 3%, 정보융합학부는 가산 없음', () => {
  const s = make(S(116), S(129), 'calculus', 2, 5, p('science', 100), p('social', 100));
  const base = 5 * (116 * 0.2 + 129 * 0.35 + 198 * 0.2 + 69.24 * 2 * 0.25) + 9.8;
  const plus = 5 * (129 * 0.03 * 0.35 + 69.24 * 0.03 * 0.25);
  assert.equal(total(s, 'kwangwoon-2027-info'), Math.round(base * 1e3) / 1e3);
  assert.equal(total(s, 'kwangwoon-2027-nat'), Math.round((base + plus) * 1e3) / 1e3);
});

test('서울과기대: 요강 계산 예시 12개와 0.01점 안에서 같다', () => {
  // 예시의 전국 최고점(국어 134, 수학 136)은 2027 실제 최고점(139)과 달라 그 값으로 바꿔 계산한다.
  const sample = (id) => { const r = rule(id); const f = (a, top) => a && { ...a, factor: a.share / top }; const { korean, math, ...rest } = r.areas; return { ...r, topStandard: null, areas: { korean: f(korean, 134), ...(math ? { math: f(math, 136) } : {}), ...rest } }; };
  const A = make(S(131), S(130), 'geometry', 2, 2, st('science', 74, 80), st('science', 65, 78));
  const B = make(S(128), S(118), 'probability', 2, 2, st('social', 70, 74), st('social', 64, 78));
  const expected = { nat: [960.82, 911.09], hum: [947.6, 919.84], free: [946.51, 915.46], design: [952.53, 924.57], sport: [948.7, 925.35], art: [943.2, 935.66] };
  for (const [track, [a, b]] of Object.entries(expected)) {
    // 과탐 가산이 있는 자연계열 예시는 대학의 중간 반올림 때문에 0.01점 다르다.
    const gap = track === 'nat' ? 0.0101 : 1e-9;
    for (const [scores, want] of [[A, a], [B, b]]) assert.ok(Math.abs(total(scores, sample(`seoultech-2027-${track}`)) - want) < gap, `${track} ${want}`);
  }
  held(make(S(131), S(130), 'geometry', 2, 2, st('science', 74), st('science', 65)), 'seoultech-2027-nat', /최고 표준점수/);
});

test('한국항공대: 요강 계산 예시 4개와 같다', () => {
  const hong = make(S(130), S(123), 'probability', 2, 1, st('social', 64), st('science', 60));
  assert.equal(total(hong, 'kau-2027-eng'), 569.25);
  assert.equal(total(hong, 'kau-2027-two'), 572.75);
  const go = make(S(134), S(131), 'calculus', 2, 2, st('science', 65), st('science', 58));
  assert.equal(total(go, 'kau-2027-eng'), 592.563);
  assert.equal(total(go, 'kau-2027-two'), 590);
});

test('동국대 WISE: 요강 계산 예시 3개와 만점 1,020점', () => {
  const s = make(P(85), P(79), 'calculus', 3, 4, p('science', 82, '물리학Ⅰ'), p('science', 80, '생명과학Ⅱ'));
  assert.equal(total(s, 'dongguk-wise-2027-all'), 849);
  assert.equal(total(s, 'dongguk-wise-2027-nurse'), 861.75);
  assert.equal(total(s, 'dongguk-wise-2027-medical'), 830);
  const full = make(P(100), P(100), 'calculus', 1, 1, p('science', 100, '화학Ⅱ'), p('science', 100, '생명과학Ⅱ'));
  assert.equal(total(full, 'dongguk-wise-2027-medical'), 1016); // 영어 1등급 98점: 1,020점은 영어 100점일 때 값
  assert.equal(total({ ...s, history: { grade: 3 } }, 'dongguk-wise-2027-all'), 850);
  const unknown = run(make(P(85), P(79), 'calculus', 3, 4, p('science', 82), p('science', 80)), 'dongguk-wise-2027-medical');
  assert.equal(unknown.partial, true);
  held(make(P(85), P(79), 'calculus', 3, 4, p('social', 82), p('science', 80)), 'dongguk-wise-2027-medical', /과학탐구/);
  held(make(P(85), P(79), 'calculus', 3, 4, p('vocational', 82), p('science', 80)), 'dongguk-wise-2027-nurse', /2과목/);
});

test('인하대: 과목 가산과 탐구 평균 반올림, A·B유형 중 높은 점수', () => {
  // 백분위 98 변환점수 67.43 → 과탐 3% 가산 69.4529, 두 과목 평균 69.45
  const s = make(S(130), S(137), 'calculus', 2, 5, p('science', 98), p('science', 98));
  const want = (130 / 139) * 250 + ((137 * 1.03) / 139) * 350 + 98 + (69.45 / 69.24) * 300 - 1;
  assert.equal(total(s, 'inha-2027-nat'), Math.round(want * 100) / 100);
  const free = ['A', 'B'].map((_, i) => (130 / 139) * 250 + (137 / 139) * [400, 350][i] + 98 + (67.43 / 69.24) * [250, 300][i] - 1);
  assert.equal(total(s, 'inha-2027-freeNat'), Math.round(Math.max(...free) * 100) / 100);
  const hum = make(S(130), S(137), 'calculus', 2, 1, p('social', 98), p('science', 98));
  assert.equal(total(hum, 'inha-2027-hum'), Math.round(((130 / 139) * 350 + (137 / 139) * 250 + 148 + (68.44 / 69.24) * 250) * 100) / 100);
  assert.equal(total({ ...s, history: { grade: 9 } }, 'inha-2027-pe'), Math.round(0.7 * ((130 / 139) * 400 + (148 / 150) * 300 + (67.43 / 69.24) * 300) * 100) / 100);
  held(make(S(130), S(137), 'calculus', 2, 1, p('vocational', 98), p('science', 98)), 'inha-2027-nat', /2과목/);
});

test('숙명여대: 계열별 탐구 3% 가산, 자유전공학부는 없음', () => {
  const s = make(S(130), S(137), 'calculus', 3, 5, p('social', 100), p('science', 100));
  const main = (k, m) => (130 / 139) * k + (137 / 139) * m + 141;
  const near = (id, want) => assert.ok(Math.abs(run(s, id).rawTotal - want) < 1e-6, id);
  near('sookmyung-2027-hum', main(350, 250) + 250 * 1.015 + 2);
  near('sookmyung-2027-nat', main(250, 350) + 250 * 1.015 + 2);
  near('sookmyung-2027-free', main(300, 300) + 250 + 2);
  near('sookmyung-2027-art60', 0.6 * ((130 / 139) * 400 + 282 + 300) + 2);
  near('sookmyung-2027-music20', 0.2 * ((130 / 139) * 600 + 376) + 2);
});

test('모집인원 합계가 요강과 같고 모든 학과에 규칙이 있다', () => {
  const official = { 인하대학교: [415, 549, 304], 광운대학교: [164, 111, 425], 서울과학기술대학교: 768, 숙명여자대학교: [648, 408, 0], 한국항공대학교: [99, 67, 55], '동국대학교(WISE)': [34, 0, 70] };
  for (const [u, want] of Object.entries(official)) {
    const list = COMPASS_UNITS_2027[u];
    const sum = (f) => list.filter(f).reduce((n, x) => n + x.quota, 0);
    if (Array.isArray(want)) assert.deepEqual(['가', '나', '다'].map((g) => sum((x) => x.group === g)), want, u); else assert.equal(sum(() => true), want, u);
    for (const x of list) assert.ok(COMPASS_RULES_2027.some((r) => r.university === u && r.track === x.track), `${u} ${x.unit}`);
    assert.equal(new Set(list.map((x) => x.unit + x.group)).size, list.length, u);
  }
  assert.equal(regionOf('인하대학교'), '경기·인천'); assert.equal(regionOf('동국대학교(WISE)'), '경상'); assert.equal(regionOf('광운대학교'), '서울');
});

test('이름이 바뀐 학과는 요강의 개편 안내대로 작년 결과에 붙는다', () => {
  const row = (university, unit, program_name = '수능(일반)') => ({ university, unit, program_name, state: 'published', round: 'jeongsi', result_year: 2026, csat_group: 'na', final_cut_70: 1, note: '' });
  const find = (rows, unit) => lastYearRow(rows, rows[0].university, { unit, group: '나' })?.unit;
  const inha = ['화학공학과', '이차전지융합학과', '경영학과', '파이낸스경영학과'].map((u) => row('인하대학교', u));
  assert.equal(find(inha, '화공에너지공학부(이차전지공학전공)'), '이차전지융합학과');
  assert.equal(find(inha, '경영학부(파이낸스경영학과)'), '파이낸스경영학과');
  assert.equal(find(inha, '경영학부(경영학과)'), '경영학과');
  assert.equal(find([row('광운대학교', '영어산업학과')], '영어영문학과'), '영어산업학과');
  const wise = [row('동국대학교(WISE)', '불교학전공', '수능위주-수능전형'), row('동국대학교(WISE)', '불교학전공', '학생부위주(교과)-교과전형'), row('동국대학교(WISE)', '한의예과(자연)'), row('동국대학교(WISE)', '한의예과(인문)')];
  assert.equal(lastYearRow(wise, '동국대학교(WISE)', { unit: '불교학전공', group: '나' }).program_name, '수능위주-수능전형');
  assert.equal(find(wise, '한의예과(유형Ⅰ)'), '한의예과(자연)');
});
