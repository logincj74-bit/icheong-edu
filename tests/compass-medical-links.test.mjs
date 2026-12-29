// 의약학·초등 점검(2026-12-29)에서 고친 것. 점수와 합격선은 모두 가상이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCompass } from '../compass-engine.js';
import { COMPASS_RULES_2027, COMPASS_UNITS_2027 } from '../compass-rules-2027.js';
import { lastYearRow } from '../compass-find.js';

const row = (university, unit, program_name, csat_group, over = {}) => ({ university, unit, program_name, csat_group, result_year: 2026, round: 'jeongsi', state: 'published', final_cut_70: 400, note: '', ...over });
const unitOf = (u, name) => COMPASS_UNITS_2027[u].find((x) => x.unit === name);

test('서울대·고려대 의학과는 작년 의예과 결과와 잇는다', () => {
  const s1 = row('서울대학교', '의예과', '수능위주전형(정시모집 일반전형)', 'na'); const s2 = row('서울대학교', '의예과', '수능위주전형(정시모집 지역균형전형)', 'na');
  assert.equal(lastYearRow([s1, s2], '서울대학교', unitOf('서울대학교', '의학과')), s1);
  assert.equal(lastYearRow([s1, s2], '서울대학교', unitOf('서울대학교', '의학과 (지역균형)')), s2);
  const k = (y, unit, program) => row('고려대학교', unit, program, 'ga', { campus: '서울', result_year: y });
  const list = [k(2026, '의예과', '수능:일반전형'), k(2026, '의예과', '수능:교과우수전형'), k(2025, '의과대학', '수능:일반전형')];
  assert.equal(lastYearRow(list, '고려대학교', unitOf('고려대학교', '의학과')), list[0]);
  assert.equal(lastYearRow(list, '고려대학교', unitOf('고려대학교', '의학과 (교과우수전형)')), list[1]);
  assert.equal(lastYearRow(list, '고려대학교', unitOf('고려대학교', '의학과'), 2025), list[2]);
});
test('지역균형은 지역균형끼리만 견주고, 지역인재 같은 특별전형은 계속 뺀다', () => {
  const plain = row('서울대학교', '경제학부', '수능위주전형(정시모집 일반전형)', 'ga'); const local = row('서울대학교', '경제학부', '수능위주전형(정시모집 지역균형전형)', 'na');
  assert.equal(lastYearRow([plain, local], '서울대학교', unitOf('서울대학교', '경제학부 (지역균형)')), local);
  assert.equal(lastYearRow([plain], '서울대학교', unitOf('서울대학교', '경제학부 (지역균형)')), null);
  assert.equal(lastYearRow([local], '서울대학교', { unit: '경제학부', group: '가' }), null);
  assert.equal(lastYearRow([row('전북대학교', '의예과', '수능(지역인재전형)', 'na')], '전북대학교', unitOf('전북대학교', '의예과')), null);
});
test('부산대 연제캠퍼스 초등교육학부: 요강 산출식', () => {
  const rule = COMPASS_RULES_2027.find((r) => r.id === 'pusan-2027-elem');
  const x = (type, standard) => ({ type, subject: '', percentile: 90, standard });
  const s = { korean: { standard: 120, percentile: 88 }, math: { standard: 124, percentile: 85, type: 'probability' }, english: { grade: 2 }, history: { grade: 3 }, inquiry: [x('social', 60), x('science', 62)] };
  const got = calculateCompass(s, rule);
  assert.equal(got.total, 1.25 * (120 + 124 + 122) + 190); assert.equal(got.partial, true); // 면접 200점은 빠져 있다
  [200, 190, 176, 152, 118, 78, 44, 20, 0].forEach((v, i) => assert.equal(calculateCompass({ ...s, english: { grade: i + 1 }, history: undefined }, rule).total, 457.5 + v));
  assert.equal(calculateCompass({ ...s, inquiry: [x('social', 60), x('vocational', 62)] }, rule).status, 'hold');
  assert.deepEqual(unitOf('부산대학교', '초등교육학부 (연제)'), { unit: '초등교육학부 (연제)', group: '나', quota: 122, track: 'elem' });
});
