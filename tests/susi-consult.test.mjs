import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { basisNote, campusRegion, compareCut, foldRegionDoctor, gradeCut, gradeFromRank, gradesFromRank, judgeCuts, isSpecial, judgeMinimum, linkResults, parseMinimum, programKey, regionKind, renamedResults, sameUnit, schoolGrade, typeName, unitDetail, cutsOf, yearsOf } from '../susi-consult.js';

const G = { korean: 1, math: 1, english: 1, social: 1, science: 2, history: null };
const status = (text, grades = G) => judgeMinimum(text, grades).status;

test('9등급제는 그대로, 5등급제는 가능한 범위로 바꾼다', () => {
  assert.deepEqual(schoolGrade({ system: 9, average: 1.3 }), { low: 1.3, high: 1.3, exact: true });
  assert.deepEqual(schoolGrade({ system: 5, average: 1.3 }), { low: 1.3, high: 2.6, exact: false });
  assert.deepEqual(schoolGrade({ system: 5, average: 1 }), { low: 1, high: 2, exact: false });
  assert.deepEqual(schoolGrade({ system: 5, average: 5 }), { low: 8, high: 9, exact: false });
  assert.ok(schoolGrade({ system: 5, average: 5.5 }).error);
  assert.ok(schoolGrade({ system: 9, average: NaN }).error);
});

test('5등급제 범위는 어떤 과목 조합의 9등급 평균도 벗어나지 않는다', () => {
  const low = [1, 2, 4, 6, 8]; const high = [2, 4, 6, 8, 9];
  for (let a = 1; a <= 5; a++) for (let b = 1; b <= 5; b++) for (let c = 1; c <= 5; c++) {
    const range = schoolGrade({ system: 5, average: (a + b + c) / 3 });
    assert.ok(range.low <= (low[a - 1] + low[b - 1] + low[c - 1]) / 3 + 0.01, `${a}${b}${c}`);
    assert.ok(range.high >= (high[a - 1] + high[b - 1] + high[c - 1]) / 3 - 0.01, `${a}${b}${c}`);
  }
});

test('석차를 넣으면 범위가 좁아지고, 맞지 않으면 알려 준다', () => {
  const nine = [4, 11, 23, 40, 60, 77, 89, 96, 100];
  assert.equal(gradeFromRank(8, 200, nine), 1);
  assert.equal(gradeFromRank(9, 200, nine), 2);
  assert.equal(gradeFromRank(200, 200, nine), 9);
  assert.equal(gradeFromRank(201, 200, nine), null);
  const wide = schoolGrade({ system: 5, average: 1 });
  const some = schoolGrade({ system: 5, average: 1, credits: 8, ranked: [{ credit: 4, rank: 5, total: 200 }] });
  assert.deepEqual([some.low, some.high], [1, 1.5]);
  assert.ok(some.high < wide.high);
  const all = schoolGrade({ system: 5, average: 1, credits: 4, ranked: [{ credit: 4, rank: 15, total: 200 }] });
  assert.deepEqual([all.low, all.high], [2, 2]);
  assert.ok(schoolGrade({ system: 5, average: 1, credits: 8, ranked: [{ credit: 4, rank: 150, total: 200 }] }).error);
  assert.ok(schoolGrade({ system: 5, average: 1, credits: 2, ranked: [{ credit: 4, rank: 5, total: 200 }] }).error);
});

test('수능최저: 상담에서 직접 확인한 문구', () => {
  assert.deepEqual(judgeMinimum('국어, 수학, 영어, 과학탐구 4개 영역 등급 합 5 이내; 국어·수학·탐구(사회·과학)·영어·한국사 모두 응시 필수(등급 합 계산 시 한국사 미포함)', G),
    { status: 'met', sum: 5, limit: 5, count: 4, margin: 0, need: null });
  assert.equal(judgeMinimum('국어, 수학, 영어, 통합과학 중 수학 포함 3개 영역 등급의 합이 6이내; 한국사 응시 필수', G).margin, 3);
  assert.equal(status('국어, 수학, 사회탐구, 과학탐구 중 1등급 2개 이상(수학 포함), 영어 3등급 이내, 한국사 4등급 이내'), 'met');
  assert.equal(status('국어, 수학, 영어, 탐구 4개 영역 등급의 합이 5 이내 및 한국사 4등급 이내(탐구: 사회·과학탐구 중 상위 1개 과목)'), 'met');
  assert.equal(status('없음'), 'none');
  assert.equal(status('미적용(28쪽 표기 외 전형)'), 'none');
});

test('수능최저: 꼭 넣는 영역과 탐구 방법을 지킨다', () => {
  const weak = { korean: 1, math: 5, english: 1, social: 1, science: 6, history: 3 };
  assert.equal(status('국어, 수학, 영어, 탐구(1과목) 중 상위 2개 영역 합산 6등급 이내', weak), 'met');
  assert.equal(status('국어, 수학, 영어, 탐구(1과목) 중 상위 2개 영역 합산 6등급 이내(수학 필수 반영)', weak), 'met');
  assert.equal(status('국어, 수학, 영어, 탐구(1과목) 중 상위 2개 영역 합산 5등급 이내(수학 필수 반영)', weak), 'fail');
  assert.equal(parseMinimum('국어·수학·영어·과학탐구(1과목) 중 수학을 포함한 상위 3개 영역 등급 합 5 이내').inquiry, 'science');
  assert.equal(status('국어·수학·영어·과학탐구(1과목) 중 상위 3개 영역 등급 합 3 이내', { ...weak, math: 1 }), 'met');
  assert.equal(status('국어·수학·영어·과학탐구(1과목) 중 상위 3개 영역 등급 합 3 이내', { ...weak, math: 2 }), 'fail');
  assert.equal(status('수학·과학탐구 필수 응시, 국어·영어 중 선택 영역 포함 3개 영역 등급 합 7 이내', { ...weak, math: 1 }), 'fail');
  const half = { korean: 1, math: 1, english: 5, social: 1, science: 2, history: 3 };
  assert.equal(status('국어, 영어, 수학(필수), 탐구(2과목 평균, 소수점 절사) 중 상위 3개 영역 등급 합 3등급 이내, 한국사 응시 필수(등급 미반영)', half), 'met');
  assert.equal(status('국어·영어·수학·탐구(2과목 평균, 올림) 중 수학 포함 3개 영역 등급 합 3 이내', half), 'fail');
  // 절사인지 올림인지 적혀 있지 않고 결과가 갈리면 판정하지 않는다
  assert.equal(status('국어·수학·영어·탐구(사회/과학탐구 평균) 중 3개 영역 등급 합 3 이내', half), 'check');
});

test('수능최저: 영어·한국사 조건', () => {
  const text = '국어, 수학, 사회탐구, 과학탐구 중 2개 과목 등급 합 5 이내(수학 포함), 영어 3등급 이내, 한국사 4등급 이내';
  assert.equal(status(text, { ...G, english: 4 }), 'fail');
  assert.equal(status(text, { ...G, history: 5 }), 'fail');
  assert.match(judgeMinimum(text, G).need, /한국사 4등급/);
});

test('수능최저: 뜻이 갈리거나 학과마다 다른 문구는 원문 확인으로 남긴다', () => {
  for (const text of ['', null, '2개 영역 합 7등급 이내(20쪽)', '의예과·약학과만 적용', '적용(모집단위별 기준 / 원문 5쪽 표)', '미적용(4쪽 주석: 간호학과 제외)',
    '미적용(단, 치의예과는 국·수(필수)·영·통합과학 중 3개 영역 등급 합 6 이내, 원문 25쪽)',
    '없음(군 가산복무 지원금 지급 대상: 국어, 영어, 수학 3개 영역 중 1과목 5등급 이내, 한국사 응시 필수)',
    '인문계열 기준(2개 과목 등급 합 4 이내, 국어·수학 중 1개 포함) 또는 자연계열(일반) 기준(2개 과목 등급 합 5 이내, 수학 포함) 중 하나 충족, 영어 3등급 이내, 한국사 4등급 이내',
    '국어·수학·영어·사회탐구·과학탐구 중 2개 영역 등급 합 6 이내 (국어 또는 수학 반영 시 1개 등급 상향)',
    '국어, 수학, 영어, 탐구(상위 1개 과목) 중 상위 2개 영역 합 7등급 이내(영어 1·2등급은 모두 1등급으로 반영) 및 한국사 6등급 이내',
    '국어, 영어, 수학, 탐구(사회/과학 중 1과목) 중 상위 2개 영역 등급 합 7등급 이내(과학 필수), 한국사 응시 필수(등급 미반영)']) assert.equal(status(text), 'check', String(text));
});

test('전형 구분: 특별전형과 지역 자격', () => {
  assert.equal(isSpecial({ program_name: '농어촌학생전형' }), true);
  assert.equal(isSpecial({ program_name: '학생부종합(성균인재)' }), false);
  assert.equal(regionKind({ program_name: '학생부교과(지역의사선발전형-전주권)' }), '지역의사');
  assert.equal(regionKind({ program_name: '지역인재교과전형(전북권)', schedule_note: '지역인재; 전북권' }), '지역인재');
  assert.equal(regionKind({ program_name: '일반전형' }), '');
});

test('지역의사 권역은 조건이 같을 때만 묶고, 분교는 실제 지역으로 본다', () => {
  const p = (program_name, quota, csat_minimum = '없음') => ({ program_name, quota, csat_minimum, unit: '의예과', campus: null, method: '교과 100', program_type: 'school_record' });
  const rows = foldRegionDoctor([p('일반전형', 5), p('지역의사(가권)', 2), p('지역의사(나권)', 3), p('지역의사(다권)', 1, '다른 기준')]);
  assert.deepEqual(rows.map((r) => [r.program_name, r.quota]), [['일반전형', 5], ['지역의사 전형 (2개 권역)', 5], ['지역의사(다권)', 1]]);
  assert.equal(foldRegionDoctor([p('지역의사(가권)', 2), p('지역의사(나권)', null)])[0].quota, null);
  assert.equal(campusRegion({ university: '건국대학교', campus: '글로컬' }, '서울'), '충북');
  assert.equal(campusRegion({ university: '경희대학교', campus: '국제' }, '서울'), '경기');
  assert.equal(campusRegion({ university: '가톨릭대학교', campus: '본교', unit: '의예과' }, '경기'), '서울');
  assert.equal(campusRegion({ university: '홍익대학교', campus: '서울캠퍼스' }, '세종'), '서울');
  assert.equal(campusRegion({ university: '홍익대학교', campus: '세종캠퍼스' }, '세종'), '세종');
  assert.equal(campusRegion({ university: '경기대학교', campus: '서울캠퍼스' }, '경기'), '서울');
  assert.equal(campusRegion({ university: '우석대학교', campus: '진천' }, '전북'), '충북');
  assert.equal(campusRegion({ university: '가톨릭대학교', campus: '성의캠퍼스', unit: '간호학과' }, '경기'), '서울');
  assert.equal(campusRegion({ university: '가톨릭대학교', campus: '성심캠퍼스', unit: '의예과·간호학과 제외 전체 모집단위' }, '경기'), '경기');
  assert.equal(campusRegion({ university: '가톨릭대학교', campus: '성심캠퍼스', unit: '약학과' }, '경기'), '경기');
  assert.equal(campusRegion({ university: '전북대학교', campus: null }, '전북'), '전북');
});

// 아래 입결은 모두 가상 값이다.
const past = (program_name, final_cut_70, more = {}) => ({ state: 'published', round: 'susi', result_year: 2026, unit: '의예과', campus: null, program_name, final_cut_70, score_basis: '최종등록자 학생부 등급', ...more });
test('작년 전형은 이름이 같을 때만 잇고, 교과·종합을 모르면 따로 보여 준다', () => {
  const programs = ['학생부교과(일반학생전형)', '학생부교과(지역인재1유형전형)', '학생부종합(지역인재1유형전형)', '지역인재교과전형(전북권)'].map((program_name) => ({ program_name, unit: '의예과', campus: null }));
  const results = [past('일반학생', 2.1), past('지역인재1유형', 2.2), past('지역인재교과(전북)', 2.3), past('일반학생', 9, { state: 'draft' }), past('일반학생', 9, { unit: '간호학과' })];
  const { linked, others } = linkResults(programs, results);
  assert.deepEqual(linked.map((x) => x.rows.map((r) => r.final_cut_70)), [[2.1], [], [], [2.3]]);
  assert.deepEqual(others.map((r) => r.program_name), ['지역인재1유형']);
});

test('이름에 교과·종합이 없으면 저장된 전형 유형으로 잇는다', () => {
  const plan = (program_name, program_type) => ({ program_name, program_type, unit: '의예과', campus: null });
  const programs = [plan('학생부교과(지역인재1유형전형)', 'school_record'), plan('학생부종합(지역인재1유형전형)', 'comprehensive'), plan('학생부교과(지역인재2유형전형)', 'school_record')];
  const record = { program_type: 'school_record' };
  const results = [past('지역인재1유형', 2.2, record), past('지역인재1유형(호남권)', 2.4, { ...record, result_year: 2025 }), past('지역인재2유형(전북권)', 2.6, { ...record, result_year: 2025 }), past('지역인재2유형(호남권)', 2.8, record)];
  const { linked, others } = linkResults(programs, results);
  assert.deepEqual(linked.map((x) => x.rows.map((r) => r.final_cut_70)), [[2.2, 2.4], [], [2.6]]);
  assert.deepEqual(others.map((r) => r.final_cut_70), [2.8]);
  assert.equal(programKey('학생부위주(종합)-참사람전형', 'school_record').type, '종합');
  assert.equal(programKey('재외국민(중·고교과정)', 'special').type, '');
});

test('등급이 아닌 컷과 평균은 비교하지 않는다', () => {
  assert.equal(gradeCut(past('가', '2.5')), 2.5);
  for (const score_basis of ['최종등록자 환산점수', '주요교과 평균 등급 (평균만 공개)', '학생부 등급 평균·최저 (컷 아님)', null]) assert.equal(gradeCut(past('가', 2.5, { score_basis })), null);
  assert.equal(gradeCut(past('가', 700)), null);
  assert.equal(gradeCut(past('가', null)), null);
});

test('9등급제는 차이를, 5등급제는 범위와의 관계만 말한다', () => {
  assert.equal(compareCut({ low: 1.3, high: 1.3, exact: true }, 1.65).text, '0.35 여유');
  assert.equal(compareCut({ low: 1.3, high: 1.3, exact: true }, 1.21).text, '0.09 부족');
  const range = { low: 1.3, high: 2.6, exact: false };
  assert.equal(compareCut(range, 1.65).text, '아직 알 수 없음 · 석차 필요');
  assert.equal(compareCut(range, 2.6).text, '합격선보다 좋음');
  assert.equal(compareCut(range, 1.2).text, '합격선에 부족');
});

test('약학대학으로 모집하던 이름을 약학과와 잇는다', () => {
  for (const u of ['약학대학', '약학대학(약학과)', '약학과(6년제)', '약학부']) assert.ok(sameUnit(u, '약학과'), u);
  for (const u of ['제약학과', '한약학과', '첨단융합신약학과']) assert.ok(!sameUnit(u, '약학과'), u);
  assert.ok(sameUnit('초등교육학과', '초등교육과'));
});

test('걸친 합격선은 범위 안의 자리까지 알려 준다', () => {
  const range = { low: 1.8, high: 3.6, exact: false };
  assert.equal(compareCut(range, 3.4).text, '아직 알 수 없음 · 석차 필요');
  assert.equal(compareCut(range, 2.7).text, '아직 알 수 없음 · 석차 필요');
  assert.equal(compareCut(range, 2.13).text, '아직 알 수 없음 · 석차 필요');
  assert.deepEqual([3.82, 2.7, 1.5].map((c) => compareCut(range, c).side), ['in', 'over', 'out']);
});

test('이름에 없는 교과·종합 구분과 로마 숫자', () => {
  assert.equal(typeName({ program_name: '일반학생', program_type: 'comprehensive' }), '종합');
  assert.equal(typeName({ program_name: '일반전형', program_type: 'school_record' }), '교과');
  assert.equal(programKey('지역인재Ⅰ', 'school_record').key, programKey('지역인재1', 'school_record').key);
  assert.notEqual(programKey('지역인재Ⅰ').key, programKey('지역인재Ⅱ').key);
  for (const n of ['간호조무사', '전문대이상 졸업자', '전문대학·대학졸업자(수시1차)', '지역인재수급자(호남권)']) assert.equal(isSpecial({ program_name: n }), true, n);
});

test('앞에 붙은 단과대학·학부 이름은 떼고 잇되, 자유전공은 소속까지 본다', () => {
  for (const [a, b] of [['무대미술전공', '예술학부 무대미술전공'], ['건축학과', '공과대학 건축학과'], ['치의예과', '치과대학 치의예과(지역인재전형)'], ['연극전공 이론', '예술학부 연극전공(이론)']]) assert.ok(sameUnit(a, b), `${a} ${b}`);
  assert.equal(unitDetail('연극전공 이론'), unitDetail('예술학부 연극전공(이론)'));
  assert.equal(unitDetail('건축학전공(5년제)'), '');
  assert.equal(unitDetail('사회학과(*)'), '');
  assert.ok(!sameUnit('자유전공학과', '인문대학 자유전공학과'));
  assert.ok(!sameUnit('전자공학부', '전자공학부 모바일공학전공'));
});

test('세부 전공이 다른 작년 합격선은 잇지 않는다', () => {
  const plan = (unit) => ({ program_name: '일반전형', program_type: 'school_record', unit, campus: null });
  const old = (unit, cut, year = 2026) => past('일반전형', cut, { unit, program_type: 'school_record', result_year: year });
  const link = (units, rows) => { const x = linkResults(units.map(plan), rows); return [x.linked.map((l) => l.rows.map((r) => r.final_cut_70)), x.others.map((r) => r.final_cut_70)]; };
  assert.deepEqual(link(['한의예과(인문)', '한의예과(자연)'], [old('한의예과(인문)', 1.1), old('한의예과(자연)', 1.2)]), [[[1.1], [1.2]], []]);
  assert.deepEqual(link(['디자인학부(공예)'], [old('디자인학부(패션)', 2.1)]), [[[]], [2.1]]);
  // 한쪽에만 적혀 있으면 잇는다. 같은 이름이 있으면 그것만 쓴다.
  assert.deepEqual(link(['한의예과'], [old('한의예과(인문)', 1.1), old('한의예과(자연)', 1.2)]), [[[1.1, 1.2]], []]);
  assert.deepEqual(link(['경영학과'], [old('경영학과', 3.1), old('경영학과(야)', 4.1)]), [[[3.1]], [4.1]]);
  assert.deepEqual(link(['간호학부'], [old('간호학부', 2.1), old('간호학부(자연)', 2.2, 2025)]), [[[2.1, 2.2]], []]);
});

test('소득 자격이 필요한 지역인재 2유형은 특별전형으로 본다', () => {
  for (const [university, program_name] of [['전주대학교', '학생부교과(지역인재2전형)'], ['국립군산대학교', '지역인재Ⅱ'], ['대전대학교', '지역인재Ⅱ전형']]) assert.equal(isSpecial({ university, program_name }), true, university);
  for (const [university, program_name] of [['전주대학교', '학생부교과(지역인재1전형)'], ['우석대학교', '지역인재2'], ['인제대학교', '지역인재Ⅱ전형'], ['전북대학교', '학생부교과(지역인재2유형전형)']]) assert.equal(isSpecial({ university, program_name }), false, university);
});

test('이름이 바뀐 작년 전형은 유형과 지역인재 구분이 같을 때만 최근 해를 고른다', () => {
  const plan = (program_name, status = 'met') => ({ program_name, program_type: 'school_record', unit: '간호학과', campus: null, judged: { status } });
  const old = (name, cut, extra) => past(name, cut, { unit: '간호학과', program_type: 'school_record', result_year: 2026, ...extra });
  const pick = (plans, rows) => { const x = linkResults(plans, rows); return renamedResults(x.linked, x.others).map((r) => r.final_cut_70); };
  const rows = [old('지역인재', 3.5), old('지역인재', 3.7, { result_year: 2025 }), old('교과중심', 3.1)];
  assert.deepEqual(pick([plan('지역인재(호남권)')], rows), [3.5]);
  assert.deepEqual(pick([plan('지역인재(호남권)', 'fail')], rows), []);
  assert.deepEqual(pick([plan('지역인재')], rows), []);
  assert.deepEqual(pick([plan('지역인재(호남권)')], [old('지역인재', 3.5, { program_type: 'comprehensive' })]), []);
});

test('전남대 수능최저: 시행계획 20쪽의 반영 영역을 적은 문장을 판정한다', () => {
  const g = { korean: 3, math: 3, english: 2, social: 3, science: 4, history: null };
  const areas = '국어, 수학, 영어, 탐구(1과목) 중 ';
  assert.equal(judgeMinimum(`${areas}3개 영역 합 9등급 이내(20쪽)`, g).sum, 8);
  assert.equal(judgeMinimum(`${areas}2개 영역 합 7등급 이내(20쪽)`, g).sum, 5);
  const pro = judgeMinimum('국어, 수학, 영어, 탐구(2개 과목 평균, 소수점 이하 절사하지 않음) 중 수학 포함 3개 영역 합 8등급 이내(20쪽)', { ...g, korean: 5 });
  assert.equal(pro.status, 'fail'); assert.equal(pro.sum, 8.5);
  const med = judgeMinimum('국어, 수학, 영어, 탐구(2개 과목 평균, 소수점 이하 절사하지 않음) 중 수학과 탐구 포함 3개 영역 합 9등급 이내(20쪽)', g);
  assert.equal(med.status, 'met'); assert.equal(med.sum, 8.5);
});

test('입시정보 지역 검색은 다른 지역 캠퍼스가 있는 대학도 찾는다', () => {
  const src = readFileSync(new URL('../release-data.js', import.meta.url), 'utf8');
  const [, map] = src.match(/OTHER_CAMPUS=(\{.*?\});/); const [, fn] = src.match(/inRegion=(.*?);\n/);
  const inRegion = new Function(`const OTHER_CAMPUS=${map};return ${fn}`)();
  assert.equal(inRegion({ name: '가톨릭대학교', region: '경기' }, '서울'), true);
  assert.equal(inRegion({ name: '홍익대학교', region: '세종' }, '서울'), true);
  assert.equal(inRegion({ name: '홍익대학교', region: '세종' }, '부산'), false);
  assert.equal(inRegion({ name: '전북대학교', region: '전북' }, ''), true);
});

test('석차: 동점자가 경계에 걸리면 범위로, 전체 학점을 비우면 넣은 과목이 전부라고 본다', () => {
  const nine = [4, 11, 23, 40, 60, 77, 89, 96, 100];
  assert.deepEqual(gradesFromRank({ rank: 8, total: 200 }, nine), [1, 1]); assert.deepEqual(gradesFromRank({ rank: 7, total: 200, ties: 4 }, nine), [1, 2]); assert.equal(gradesFromRank({ rank: 199, total: 200, ties: 4 }, nine), null);
  const one = { credit: 4, rank: 5, total: 200 }; const two = { credit: 4, rank: 15, total: 200 };
  const all = schoolGrade({ system: 5, average: 1, ranked: [one, two] }); assert.deepEqual([all.low, all.high, all.all], [1.5, 1.5, true]);
  assert.deepEqual(schoolGrade({ system: 5, average: 0, ranked: [one, two] }).five, [1, 1]);
  assert.match(schoolGrade({ system: 5, average: 1.8, ranked: [one, two] }).error, /전체 학점/); assert.match(schoolGrade({ system: 5, average: 1, ranked: [{ ...one, name: '수학', rank: 300 }] }).error, /수학/);
  assert.ok(schoolGrade({ system: 5, average: 0, ranked: [one], credits: 20 }).error); assert.ok(schoolGrade({ system: 5, average: 0 }).error);
  const tie = schoolGrade({ system: 5, average: 1, ranked: [{ credit: 4, rank: 7, total: 200, ties: 4 }] }); assert.deepEqual([tie.low, tie.high], [1, 2]);
});
test('석차를 일부만 넣어도 참값은 언제나 범위 안에 있다', () => {
  const five = [10, 34, 66, 90, 100]; const nine = [4, 11, 23, 40, 60, 77, 89, 96, 100]; let seed = 7; const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let k = 0; k < 4000; k++) {
    const list = Array.from({ length: 2 + rnd(9) }, () => { const total = 20 + rnd(300); return { credit: 1 + rnd(4), total, rank: 1 + rnd(total) }; });
    const credits = list.reduce((n, r) => n + r.credit, 0); const mean = (t) => list.reduce((n, r) => n + gradeFromRank(r.rank, r.total, t) * r.credit, 0) / credits; const truth = mean(nine);
    const g = schoolGrade({ system: 5, average: mean(five), ranked: list.slice(0, rnd(list.length + 1)), credits });
    assert.ok(!g.error && g.low <= truth + 0.011 && g.high >= truth - 0.011, JSON.stringify({ list, g, truth }));
  }
});
test('판정: 0.3등급 안쪽은 비슷, 해마다 결과가 다르면 단정하지 않는다', () => {
  const at = (v) => ({ low: v, high: v, exact: true }); const y = (...c) => c.map((v, i) => ({ year: 2026 - i, cuts: [v].flat() })); const side = (g, ...c) => judgeCuts(g, y(...c)).side;
  assert.equal(side(at(2), 2.02), 'near'); assert.equal(side(at(2), 1.75), 'near'); assert.equal(side(at(2), 2.3), 'in'); assert.equal(side(at(2), 1.7), 'out');
  assert.deepEqual(judgeCuts(at(2), y(1.6, 2.6)), { side: 'near', say: '해마다 달라요', more: '2025년에는 좋음' }); assert.deepEqual(judgeCuts(at(2), y(2.6, 2.5)), { side: 'in', say: '0.6 여유', more: '합격선보다 좋음 · 2년 모두' });
  assert.equal(judgeCuts(at(2), y([1.5, 3])).say, '합격선이 갈려요'); const range = { low: 1.3, high: 2.6 };
  assert.equal(side(range, 1.66), 'over'); assert.equal(side(range, 2.88), 'in'); assert.equal(side(range, 1.1), 'out'); assert.equal(side(range, 2.88, 1.2), 'near'); assert.equal(judgeCuts({ ...range, ranked: true }, y(2)).more, '석차를 더 넣어 주세요'); assert.equal(judgeCuts(range, []), null);
});
test('50% 컷이 더 낮은 성적이면 두 값을 모두 합격선으로 본다', () => {
  const r = { score_basis: '최종등록자 학생부등급', result_year: 2026, final_cut_70: 2.7, final_cut_50: 5.84 };
  assert.deepEqual(cutsOf(r), [2.7, 5.84]); assert.deepEqual(cutsOf({ ...r, final_cut_50: 2.5 }), [2.7]); assert.deepEqual(yearsOf([{ ...r, result_year: 2025 }, r]).map((v) => v.year), [2026, 2025]);
  assert.equal(basisNote({ score_basis: '교과등급(국영수사과 이수단위 가중평균)' }), '국영수사과 등급'); assert.equal(basisNote({ score_basis: '최종등록자 학생부등급' }), '');
});
