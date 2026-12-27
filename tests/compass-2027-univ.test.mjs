import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCompass } from '../compass-engine.js';
import { COMPASS_RULES_2027, COMPASS_UNITS_2027 } from '../compass-rules-2027.js';
import { subjectGains } from '../compass-consult.js';

const rule = (id) => COMPASS_RULES_2027.find((r) => r.id === id);
const area = (standard, percentile, maxStandard) => ({ standard, percentile, maxStandard });
const x = (type, standard, percentile, maxStandard) => ({ name: type, type, standard, percentile, maxStandard });
const scores = (korean, math, mathType, e, h, inquiry) => ({ korean, math: { ...math, type: mathType }, english: { grade: e }, history: { grade: h }, inquiry });
const total = (s, id) => { const r = calculateCompass(s, rule(id)); assert.equal(r.status, 'ok', `${id} ${r.reasons}`); return Math.round(r.total * 1e6) / 1e6; };

test('충남대: 모집요강 53쪽 공식 예시 2개와 같다', () => {
  const s = scores(area(116, 76), area(123, 88), 'calculus', 3, 4, [x('science', 63, 91), x('science', 68, 99)]);
  assert.equal(total(s, 'cnu-2027-consumer'), 179.475);
  assert.equal(calculateCompass(s, rule('cnu-2027-sci')).total.toFixed(2), '185.37');
  assert.equal(calculateCompass({ ...s, inquiry: [x('social', 63, 91), x('science', 68, 99)] }, rule('cnu-2027-medical')).status, 'hold');
  assert.equal(calculateCompass({ ...s, inquiry: [x('vocational', 63, 91), x('science', 68, 99)] }, rule('cnu-2027-sci')).status, 'hold');
  // 과탐은 본 과목에만 10%를 더한다.
  assert.equal(total({ ...s, inquiry: [x('social', 63, 91), x('science', 68, 99)] }, 'cnu-2027-sci'), 182.535);
});

test('전주대: 모집요강 49쪽 공식 예시와 같다', () => {
  const s = scores(area(0, 80), area(0, 75), 'calculus', 4, 1, [x('social', 0, 80), x('social', 0, 75)]);
  assert.equal(total(s, 'jeonju-2027-general'), 963.2);
  // 수학교육·과학교육은 수학이 필수다: 700 + (75×0.4 + 91×0.4 + 80×0.2)×3 + 10
  assert.equal(total(s, 'jeonju-2027-math'), 957.2);
});

test('조선대: 모집요강 58~59쪽 공식 예시와 같다', () => {
  const s = scores(area(0, 80), area(0, 79), 'probability', 1, 1, [x('social', 0, 76), x('social', 0, 82)]);
  assert.equal(total(s, 'chosun-2027-natural'), 690.8);
  assert.equal(calculateCompass(s, rule('chosun-2027-medical')).status, 'hold');
  assert.equal(total({ ...s, math: { percentile: 79, type: 'calculus' }, inquiry: [x('science', 0, 76), x('science', 0, 82)] }, 'chosun-2027-medical'), 689.6);
});

test('원광대: 표준점수 합산, 탐구는 (표준점수+백분위)의 절반이다', () => {
  const s = scores(area(130, 90), area(125, 88), 'probability', 2, 6, [x('science', 64, 90), x('science', 60, 80)]);
  assert.equal(total(s, 'wku-2027-medical'), 130 + 150 + 97 + 77 + 70 + 4);
  assert.equal(total(s, 'wku-2027-health'), 130 + 125 + 97 + 77 + 70 + 4);
  assert.equal(total(s, 'wku-2027-general'), 130 + 97 + 77 + 4);
  assert.equal(calculateCompass({ ...s, inquiry: [x('social', 64, 90), x('science', 60, 80)] }, rule('wku-2027-medical')).status, 'hold');
});

test('우석대: 상위 2개 선택과 수학 가산점을 학과별로 적용한다', () => {
  const s = scores(area(0, 90), area(0, 80), 'calculus', 2, 1, [x('science', 0, 70), x('science', 0, 60)]);
  assert.equal(total(s, 'wsu-2027-nursing'), 140 * 0.95 + 140 * 0.9 + 120 * 0.7 + 5);
  const base = 72 + 96 + 76 + 78 + 5;
  assert.equal(total(s, 'wsu-2027-pharmacy'), base);
  assert.equal(total(s, 'wsu-2027-herbal'), base + 8);
  assert.equal(total({ ...s, math: { percentile: 80, type: 'probability' } }, 'wsu-2027-oriental'), base);
  assert.equal(calculateCompass({ ...s, math: { percentile: 80, type: 'probability' } }, rule('wsu-2027-pharmacy')).status, 'hold');
});

test('국립군산대: 과탐 과목 수에 따라 탐구 평균의 5%·10%를 더한다', () => {
  const s = (a, b) => scores(area(0, 80), area(0, 70), 'probability', 3, 2, [x(a, 0, 60), x(b, 0, 80)]);
  const base = 160 + 210 + 270 + 140 + 4.5;
  assert.equal(total(s('social', 'vocational'), 'kunsan-2027-natural'), base);
  assert.equal(total(s('social', 'science'), 'kunsan-2027-natural'), base + 3.5);
  assert.equal(total(s('science', 'science'), 'kunsan-2027-natural'), base + 7);
  assert.equal(total(s('science', 'science'), 'kunsan-2027-hum'), 240 + 140 + 270 + 140 + 4.5);
  assert.equal(total(s('science', 'science'), 'kunsan-2027-art'), 320 + 360 + 140 + 4.5);
});

test('충북대: 기본점수에 전국 최고점 대비 비율을 더하고 최고점이 없으면 보류한다', () => {
  const s = scores(area(120, 0, 150), area(110, 0, 140), 'calculus', 2, 3, [x('science', 60, 0, 75), x('science', 65, 0, 70)]);
  for (const y of [s.korean, s.math, ...s.inquiry]) y.percentile = 50;
  assert.equal(total(s, 'cbnu-2027-science'), Math.round((160 + 40 * 120 / 150 + 240 + 60 * 110 / 140 + 160 + 9.5 * 40 / 10 + 240 + 60 * 125 / 145) * 100) / 100);
  assert.equal(calculateCompass({ ...s, korean: area(120, 50, 0) }, rule('cbnu-2027-science')).status, 'hold');
  assert.equal(calculateCompass({ ...s, korean: area(160, 50, 150) }, rule('cbnu-2027-science')).status, 'hold');
  const best = scores(area(150, 50, 150), area(140, 50, 140), 'calculus', 1, 1, [x('science', 75, 50, 75), x('science', 70, 50, 70)]);
  for (const [t, max] of [['hum', 1000], ['natural', 1000], ['hard', 1000], ['pe', 650], ['art', 500]]) assert.equal(total(best, `cbnu-2027-${t}`), max);
});

test('인원 합이 모집요강 총계와 같고 모든 모집단위에 규칙이 있다', () => {
  const official = { 충남대학교: { 가: 397, 나: 413 }, 충북대학교: { 가: 196, 나: 329, 다: 40 }, 원광대학교: { 가: 46, 나: 71, 다: 2 }, 전주대학교: { 가: 19, 나: 14, 다: 55 }, 국립군산대학교: { 가: 17, 다: 46 }, 우석대학교: { 나: 43 }, 조선대학교: { 가: 112 } };
  for (const [name, groups] of Object.entries(official)) {
    const units = COMPASS_UNITS_2027[name]; const sum = {};
    for (const u of units) {
      assert.ok(COMPASS_RULES_2027.some((r) => r.university === name && r.track === u.track), `${name} ${u.unit}`);
      if (u.quota) sum[u.group] = (sum[u.group] || 0) + u.quota;
    }
    assert.deepEqual(sum, groups, name);
    assert.equal(new Set(units.map((u) => u.unit)).size, units.length, name);
  }
  assert.equal(new Set(COMPASS_RULES_2027.map((r) => r.id)).size, COMPASS_RULES_2027.length);
});

test('수시 이월 때만 뽑는 학과는 인원을 지어내지 않고 표시하며 계열 비율이 원문과 같다', () => {
  const carry = (name) => COMPASS_UNITS_2027[name].filter((u) => u.carry);
  assert.equal(carry('조선대학교').length, 49); assert.equal(carry('전남대학교').length, 10);
  for (const u of [...carry('조선대학교'), ...carry('전남대학교')]) assert.equal(u.quota, null, u.unit);
  const best = scores(area(150, 100, 150), area(140, 100, 140), 'calculus', 1, 1, [x('science', 75, 100, 75), x('science', 70, 100, 70)]);
  for (const t of ['natural', 'nursing', 'hum', 'all', 'arts', 'medical']) assert.equal(total(best, `chosun-2027-${t}`), 810, t);
  const uneven = scores(area(100, 80), area(100, 60), 'probability', 2, 3, [x('social', 50, 70), x('social', 50, 40)]);
  assert.equal(total(uneven, 'chosun-2027-hum'), 629); // 192 + 120 + 195 + 112 + 10
  assert.equal(total(uneven, 'chosun-2027-all'), 625); // 160 + 120 + 195 + 140 + 10
  assert.equal(total(uneven, 'chosun-2027-arts'), 665); // 320 + 195 + 140 + 10
});

test('과목별 오르는 점수는 대학이 쓰는 지표로 계산한다', () => {
  const s = scores(area(120, 80), area(120, 80), 'calculus', 2, 1, [x('science', 60, 80), x('science', 60, 80)]);
  const gain = (id, label) => subjectGains(s, rule(id)).find((y) => y.label.startsWith(label));
  assert.deepEqual(gain('cnu-2027-sci', '수학'), { label: '수학 표준점수 1점', gain: 0.68 });
  assert.deepEqual(gain('kunsan-2027-hum', '국어'), { label: '국어 백분위 1', gain: 3 });
});

test('수시 이월 때만 뽑는 학과: 인원은 비우고 계산 규칙은 있다', () => {
  const want = {동덕여자대학교: 21, 국민대학교: 17, 인하대학교: 13, 경상국립대학교: 10, 경북대학교: 3, 세종대학교: 6, 가톨릭대학교: 1, 제주대학교: 1, 연세대학교: 1, 강원대학교: 8, 서강대학교: 1, 상명대학교: 1, '연세대학교 미래캠퍼스': 2, 가천대학교: 1, 중앙대학교: 3};
  for (const [name, n] of Object.entries(want)) {
    const list = COMPASS_UNITS_2027[name].filter((u) => u.carry); assert.equal(list.length, n, name);
    for (const u of list) { assert.equal(u.quota, null, u.unit); assert.ok(COMPASS_RULES_2027.some((r) => r.university === name && r.track === u.track), u.unit); assert.equal(COMPASS_UNITS_2027[name].filter((x) => x.unit === u.unit && x.group === u.group).length, 1, u.unit); }
  }
  const jeju = COMPASS_RULES_2027.find((r) => r.university === '제주대학교' && r.track === 'common');
  assert.equal(Math.round(Object.values(jeju.areas).reduce((a, x) => a + x.share, 0) * 100), 100); assert.equal(jeju.mathMultiplier, undefined);
});

test('연세 미래 국제계열·상명 국가안보: 모집요강 배점과 같다', () => {
  const find = (u, t) => COMPASS_RULES_2027.find((r) => r.university === u && r.track === t);
  const i = (p) => ({ name: 'a', type: 'social', standard: 60, percentile: p, maxStandard: 70, subject: '' });
  const s = { korean: { standard: 120, percentile: 80, maxStandard: 147 }, math: { standard: 110, percentile: 60, type: 'calculus', maxStandard: 139 }, english: { grade: 2 }, history: { grade: 1 }, inquiry: [i(90), i(70)] };
  const rule = find('연세대학교 미래캠퍼스', 'intl');
  const want = ((120 + 110 + 95 * 3 + rule.inquiryTable[90] * 2) * 1000) / 900 + 10;
  assert.ok(Math.abs(calculateCompass(s, rule).rawTotal - want) < 0.001);
  const army = find('상명대학교', 'army');
  assert.ok(Math.abs(calculateCompass(s, army).rawTotal - ((80 * 0.35 + 60 * 0.25 + 98 * 0.2 + 90 * 0.2) * 8 + 10)) < 0.001);
});
