import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCompass } from '../compass-engine.js';
import { COMPASS_RULES_2027 as RULES, COMPASS_UNITS_2027 as UNITS } from '../compass-rules-2027.js';
import { REGION_NAMES, areaCuts, bandOf, compareUnit, findPlaces, findPlacesNext, lastYearRow, regionOf } from '../compass-find.js';

// 모든 점수와 컷은 시험용 가상 값이다.
const mine = {
  korean: { standard: 120, percentile: 80 }, math: { type: 'calculus', standard: 116, percentile: 74 }, english: { grade: 2 }, history: { grade: 3 }, secondLanguage: { grade: 0 },
  inquiry: [{ name: 'A', type: 'social', standard: 58, percentile: 75 }, { name: 'B', type: 'social', standard: 56, percentile: 70 }],
};
const row = (o) => ({ state: 'published', round: 'jeongsi', result_year: 2026, program_name: '수능(일반전형)', campus: null, csat_group: null, final_cut_70: '700', score_basis: '', note: '', ...o });
const same = '백분위 평균 50% 80.0 · 70% 75.0; 백분위 70% 국어 80.0 수학 74.0 탐구1 사탐 75.0 탐구2 사탐 70.0 평균백분위 75.0 한국사등급 3.0 영어등급 2.0';
const pick = (university, unit) => { const u = UNITS[university].find((x) => x.unit === unit); const rule = RULES.find((r) => r.university === university && r.track === u.track); return { u, rule }; };

test('작년 컷 학생과 과목별 성적이 같으면 차이는 0이다', () => {
  for (const [school, unit] of [['상명대학교', UNITS.상명대학교[0].unit], ['성신여자대학교', UNITS.성신여자대학교[0].unit], ['단국대학교', '국어국문학과']]) {
    const { rule } = pick(school, unit);
    const c = calculateCompass(mine, rule);
    assert.equal(c.status, 'ok');
    assert.equal(compareUnit(mine, rule, c, row({ university: school, unit, note: same, final_cut_70: null })).diff, 0, school);
  }
});
test('컷 학생이 더 높으면 음수, 더 낮으면 양수다', () => {
  const { rule } = pick('단국대학교', '국어국문학과');
  const c = calculateCompass(mine, rule);
  const at = (v) => compareUnit(mine, rule, c, row({ university: '단국대학교', note: `백분위 70% 국어 ${v}.0 수학 ${v}.0 탐구1 사탐 ${v}.0 탐구2 사탐 ${v}.0 평균백분위 ${v}.0 한국사등급 3.0 영어등급 2.0`, final_cut_70: null })).diff;
  assert.ok(at(90) < -5); assert.ok(at(60) > 5);
});
test('환산점수만 있는 대학은 확인한 곳만 같은 방식으로 견준다', () => {
  const { rule } = pick('전북대학교', '경상계열');
  const c = calculateCompass(mine, rule);
  const r = compareUnit(mine, rule, c, row({ university: '전북대학교', unit: '경상계열', final_cut_70: String(c.rawTotal), score_basis: '최종등록자 수능 환산점수' }));
  assert.equal(r.how, 'same'); assert.equal(r.diff, 0);
  // 충남대 식품영양학과는 2027에 과탐 가산이 생겨 참고만 한다.
  const cnu = pick('충남대학교', '식품영양학과').rule;
  const both = { ...mine, inquiry: mine.inquiry.map((x) => ({ ...x, type: 'science' })) };
  const food = calculateCompass(both, cnu); assert.equal(food.status, 'ok');
  const cutRow = (unit) => row({ university: '충남대학교', unit, final_cut_70: String(food.rawTotal), score_basis: '환산점수' });
  assert.equal(compareUnit(both, cnu, food, cutRow('식품영양학과')).how, 'score');
  assert.equal(compareUnit(both, cnu, food, cutRow('다른학과')).how, 'same');
  // 가산을 다 넣지 못한 규칙(scienceNote)은 과탐을 본 학생에게 참고만 한다.
  const full = pick('세종대학교', '컴퓨터공학과').rule, sejong = { ...full, scienceNote: '과탐 가산 미확인' };
  const how = (s) => { const k = calculateCompass(s, sejong); return compareUnit(s, sejong, k, row({ university: '세종대학교', unit: '컴퓨터공학과', final_cut_70: '600', score_basis: '환산점수' })).how; };
  assert.equal(how(both), 'score');
  assert.equal(how({ ...mine, inquiry: mine.inquiry.map((x) => ({ ...x, type: 'social' })) }), 'same');
  assert.equal(compareUnit(both, full, calculateCompass(both, full), row({ university: '세종대학교', unit: '컴퓨터공학과', final_cut_70: '600', score_basis: '환산점수' })).how, 'same');
});
test('가천대 일반전형1은 2026 방식(국·수·영 높은 순 35·25·20 + 탐구 20)으로 다시 계산해 견준다', () => {
  const { rule } = pick('가천대학교', '경영학과');
  const s = { ...mine, korean: { ...mine.korean, percentile: 70 }, math: { ...mine.math, percentile: 90 }, english: { grade: 2 }, inquiry: [{ ...mine.inquiry[0], type: 'social', percentile: 80 }, { ...mine.inquiry[1], type: 'social', percentile: 60 }] };
  const r = compareUnit(s, rule, calculateCompass(s, rule), row({ university: '가천대학교', unit: '경영학과', final_cut_70: '80', score_basis: '환산점수' }));
  assert.equal(r.how, 'old');
  assert.equal(Math.round(r.mine * 100) / 100, 85.75); // 95×0.35 + 90×0.25 + 70×0.2 + 80×0.2
});
test('비교할 자료가 없으면 차이를 만들지 않는다', () => {
  const { rule } = pick('국민대학교', '행정학과');
  assert.equal(compareUnit(mine, rule, calculateCompass(mine, rule), row({ university: '국민대학교', unit: '행정학과', final_cut_70: '85' })), null);
  assert.equal(compareUnit(mine, rule, calculateCompass(mine, rule), null), null);
});
test('캠퍼스와 특별전형이 다른 작년 결과는 붙이지 않는다', () => {
  const unit = { unit: '간호학과', group: '나' };
  const spring = row({ university: '강원대학교', campus: '춘천', unit: '간호학과', csat_group: 'na', final_cut_70: '430' });
  const samcheok = row({ university: '강원대학교', campus: '삼척·도계', unit: '간호학과', csat_group: 'na', final_cut_70: '180' });
  assert.equal(lastYearRow([samcheok, spring], '강원대학교', unit), spring);
  assert.equal(lastYearRow([samcheok, spring], '강원대학교', { unit: '간호학과 (삼척·도계)', group: '나' }), samcheok);
  assert.equal(lastYearRow([row({ university: '충남대학교', unit: '간호학과', program_name: '수능위주 전형[지역인재]' })], '충남대학교', unit), null);
  assert.equal(lastYearRow([{ ...spring, state: 'draft' }], '강원대학교', unit), null);
  assert.equal(lastYearRow([{ ...spring, result_year: 2025 }], '강원대학교', unit), null);
});
test('같은 학과 이름만 잇는다', () => {
  const rows = [row({ university: '국립군산대학교', unit: '경영학부' }), row({ university: '국립군산대학교', unit: '간호학부' })];
  assert.equal(lastYearRow(rows, '국립군산대학교', { unit: '경영학과', group: '다' }).unit, '경영학부');
  assert.equal(lastYearRow(rows, '국립군산대학교', { unit: '행정학과', group: '다' }), null);
  const pusan = row({ university: '부산대학교', unit: '간호대학 간호학과' });
  assert.equal(lastYearRow([pusan], '부산대학교', { unit: '간호학과', group: '가' }), pusan);
});
test('공개된 과목별 컷의 세 가지 표기를 읽는다', () => {
  assert.deepEqual(areaCuts({ note: '70% 학생 90/99/과76/사77/3/1; 끝' }), { korean: 90, math: 99, inquiry: [['science', 76], ['social', 77]], english: 3, history: 1 });
  assert.equal(areaCuts({ note: '입학자 백분위 70% cut 국어 86 · 입학자 백분위 70% cut 수학 88 · 입학자 백분위 70% cut 탐구(평균) 87 · 영어 평균등급 2.19' }).english, 2);
  assert.equal(areaCuts({ note: same }).math, 74);
  assert.equal(areaCuts({ note: '백분위 70% 국어 1.0 평균백분위 1.0' }), null);
});
test('모든 학과가 네 갈래 중 하나로 나뉘고 지역이 정해진다', () => {
  const o = findPlaces(mine, RULES, UNITS, []);
  const all = Object.values(UNITS).flat().length;
  assert.equal(o.found.length + o.noData.length + o.held.length + o.practical, all);
  assert.equal(o.found.length, 0);
  for (const x of o.noData) assert.ok(REGION_NAMES.includes(x.region));
  assert.equal(regionOf('단국대학교', '경영학과 (천안)'), '충청');
});
test('구간 기준', () => { assert.deepEqual([4, 1, -2, -2.1].map(bandOf), ['여유', '조금 높음', '비슷', '낮음']); });
test('2028학년도: 통합형 성적으로 찾고 환산점수만 있는 대학은 2027 산식으로 견준다', async () => {
  const { COMPASS_RULES: R28, COMPASS_UNITS: U28 } = await import('../compass-rules.js');
  const next = { ...mine, math: { ...mine.math, type: 'common' }, inquiry: [{ ...mine.inquiry[0], type: 'social' }, { ...mine.inquiry[1], type: 'science' }] };
  const base = { state: 'published', round: 'jeongsi', result_year: 2026, program_name: '일반학생', campus: null, note: null, final_cut_50: null };
  const rows = [
    { ...base, university: '전북대학교', unit: '간호학과', final_cut_70: 300, score_basis: '환산점수' },
    { ...base, university: '제주대학교', unit: U28['제주대학교'][0].unit, csat_group: { 가: 'ga', 나: 'na', 다: 'da' }[U28['제주대학교'][0].group], final_cut_70: null, note: '수능 백분위 70% 60.0' },
  ];
  const o = findPlacesNext(next, { rules: R28, units: U28 }, { rules: RULES, units: UNITS }, rows);
  assert.equal(o.found.length + o.noData.length + o.held.length + o.practical, Object.values(U28).flat().length);
  const nurse = o.found.find((x) => x.university === '전북대학교' && x.unit === '간호학과');
  assert.equal(nurse.how, 'score'); assert.equal(nurse.cut, 300);
  const jeju = o.found.find((x) => x.university === '제주대학교');
  assert.equal(jeju.how, 'average'); assert.equal(jeju.cut, 60);
  assert.equal(o.found.length, 2);
});
test('괄호 속 구분까지 같은 학과를 잇고 다르면 잇지 않는다', () => {
  const list = ['인문', '자연'].map((x) => row({ university: '원광대학교', unit: `치의예과(${x})`, program_name: '일반' }));
  assert.equal(lastYearRow(list, '원광대학교', { unit: '치의예과(인문)', group: '나' }), list[0]);
  assert.equal(lastYearRow([list[1]], '원광대학교', { unit: '치의예과(인문)', group: '나' }), null);
  const suwon = row({ university: '경기대학교', unit: '자유전공학부(수원)' });
  assert.equal(lastYearRow([suwon], '경기대학교', { unit: '자유전공학부(서울)', group: '나' }), null);
});
test('학부·대학 이름이 앞뒤로 붙은 전공과 이름이 바뀐 단과대학을 잇는다', () => {
  const one = (university, unit, now, o = {}) => { const r = row({ university, unit, ...o }); assert.equal(lastYearRow([r], university, { unit: now, group: '가' }), r); };
  one('중앙대학교', '경영학부(경영학)', '경영학부 경영학');
  one('부산대학교', '공과대학 전기전자공학부(전자공학전공)', '전기전자공학부 전자공학전공');
  one('고려대학교', '경영대학', '경영학과', { campus: '서울' });
  one('경북대학교', '치위생학과', '치위생학과', { campus: '상주' });
});
test('작년에 계열로 뽑은 세종대 학과는 그 계열과 비교하고 밝힌다', () => {
  const it = row({ university: '세종대학교', unit: 'IT계열', csat_group: 'ga' });
  assert.equal(lastYearRow([it], '세종대학교', { unit: '컴퓨터공학과', group: '나' }).broad, 'IT계열');
  assert.equal(lastYearRow([it], '세종대학교', { unit: '기계공학과', group: '가' }), null);
  assert.equal(lastYearRow([it], '세종대학교', { unit: 'IT계열', group: '가' }).broad, undefined);
});
test('합격선 칸이 비어도 과목별 백분위가 있으면 쓴다', () => {
  const r = row({ university: '홍익대학교', unit: '경영학부', final_cut_70: null, note: same });
  assert.equal(lastYearRow([r], '홍익대학교', { unit: '경영학부', group: '다' }), r);
});

test('과목별 백분위로 견준 학과는 내 점수와 작년 합격선 점수를 함께 준다', () => {
  const { rule } = pick('단국대학교', '국어국문학과'); const c = calculateCompass(mine, rule);
  const at = compareUnit(mine, rule, c, row({ university: '단국대학교', note: '백분위 70% 국어 99.0 수학 99.0 탐구1 사탐 99.0 탐구2 사탐 99.0 평균백분위 99.0 한국사등급 1.0 영어등급 1.0' }));
  assert.equal(at.points.mine, c.total); assert.ok(at.points.cut > at.points.mine); assert.ok(at.diff < 0); assert.equal(at.subjects.korean, 99);
});
