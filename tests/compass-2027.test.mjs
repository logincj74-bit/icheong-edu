import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCompass } from '../compass-engine.js';
import { COMPASS_RULES_2027, COMPASS_UNITS_2027 } from '../compass-rules-2027.js';
import { subjectGains } from '../compass-consult.js';

const rule = (track) => COMPASS_RULES_2027.find((r) => r.id === `jbnu-2027-${track}`);
const make = (k, m, e, h, inquiry, type = 'calculus') => ({ korean: { standard: k }, math: { standard: m, type }, english: { grade: e }, history: { grade: h }, inquiry });
const so = (percentile) => ({ name: '사회탐구', type: 'social', percentile });
const sc = (percentile) => ({ name: '과학탐구', type: 'science', percentile });

test('모집요강 43~46쪽의 공식 예시 6개와 같다', () => {
  // 예시는 2026 변환표를 썼으므로 예시에 적힌 변환표준점수를 표 자리에 넣어 산식만 검산한다.
  const cases = [
    ['a', make(104, 100, 3, 2, [so(63), so(71)]), [54.352, 57.111], 291.6],
    ['b', make(91, 104, 2, 6, [sc(62), sc(84)]), [59.2394 / 1.1, 68.1615 / 1.1], 298.8],
    ['math', make(120, 135, 2, 3, [so(77), sc(95)]), [59.185, 66.208], 353.45],
    ['science', make(120, 135, 2, 3, [sc(75), sc(95)]), [58.75, 66.208], 351.96],
    ['medical', make(126, 128, 2, 1, [sc(77), sc(97)], 'geometry'), [59.427, 67.396], 349.62],
    ['pe', make(118, 115, 4, 1, [so(83), so(92)]), [61.196, 64.62], 620.22],
    ['sports', make(100, 0, 4, 7, [sc(49), sc(28)]), [48.667, 42.194], 402.18],
  ];
  for (const [track, scores, values, total] of cases) {

    const table = { social: [], science: [] };
    scores.inquiry.forEach((x, i) => { table[x.type][x.percentile] = values[i]; });
    const r = calculateCompass(scores, { ...rule(track), inquiryTable: table });
    assert.equal(r.status, 'ok', track);
    assert.equal(r.total, total, track);
  }
});

test('공학계열1은 사탐 2과목도 되고 과탐은 과목마다 10%를 더한다', () => {
  const run = (inquiry) => calculateCompass(make(100, 100, 2, 1, inquiry), rule('b'));
  const both = run([so(80), so(63)]);
  assert.equal(both.status, 'ok');
  const base = 75 + 100 + 27 + 5;
  assert.ok(Math.abs(both.rawTotal - (base + 1.5 * (60.111 + 54.854) / 2)) < 1e-9);
  assert.ok(Math.abs(run([so(80), sc(63)]).rawTotal - (base + 1.5 * (60.111 + 54.448 * 1.1) / 2)) < 1e-9);
  assert.ok(Math.abs(run([sc(80), sc(63)]).rawTotal - (base + 1.5 * (60.456 + 54.448) * 1.1 / 2)) < 1e-9);
  assert.equal(run([so(80), { type: 'vocational', percentile: 90 }]).status, 'hold');
  assert.equal(run([so(80), so(63.5)]).status, 'hold');
});

test('인문계열과 의약 계열에는 과탐 가산점이 없고 의약은 필수 과목을 본다', () => {
  assert.equal(rule('a').inquiryBonus, undefined);
  assert.equal(rule('medical').inquiryBonus, undefined);
  assert.equal(calculateCompass(make(130, 130, 1, 1, [so(99), sc(99)]), rule('medical')).status, 'hold');
  assert.equal(calculateCompass(make(130, 130, 1, 1, [sc(99), sc(99)], 'probability'), rule('medical')).status, 'hold');
  assert.equal(calculateCompass(make(130, 130, 1, 1, [sc(99), sc(99)]), rule('medical')).status, 'ok');
  assert.equal(calculateCompass(make(130, 130, 1, 1, [so(99), so(99)], 'probability'), rule('math')).status, 'hold');
});

test('모집단위마다 규칙이 있고 인원 합이 모집요강과 같다', () => {
  const units = COMPASS_UNITS_2027.전북대학교;
  for (const u of units) assert.ok(rule(u.track), u.unit);
  const sum = (g) => units.filter((u) => u.group === g).reduce((n, u) => n + u.quota, 0);
  assert.deepEqual([sum('가'), sum('나')], [412, 546]);
  for (const r of COMPASS_RULES_2027.filter((x) => x.university === '전북대학교')) {
    assert.equal(r.ratio.korean + r.ratio.math + r.ratio.inquiry, 100);
    for (const t of ['social', 'science']) assert.equal(r.inquiryTable[t].length, 101);
  }
});

test('과목별 상승 점수: 국어·수학은 표준점수, 탐구는 백분위', () => {
  const gains = subjectGains(make(100, 100, 2, 1, [so(80), sc(63)]), rule('b'));
  assert.deepEqual(gains.find((g) => g.label === '수학 표준점수 1점')?.gain, 1);
  assert.ok(gains.some((g) => g.label === '과학탐구 백분위 1'));
});
