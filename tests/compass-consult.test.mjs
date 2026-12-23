import test from 'node:test';
import assert from 'node:assert/strict';
import { COMPASS_RULES } from '../compass-rules.js';
import { compareDepartments, departmentKeywords, myPercentile, publishedPercentile, resultSource, sameDepartment, subjectGains } from '../compass-consult.js';

// 점수와 입결은 모두 가상 값이다.
const scores = {
  korean: { percentile: 90, standard: 120, maxStandard: 150 }, math: { percentile: 80, standard: 120, maxStandard: 150 }, english: { grade: 2 }, history: { grade: 1 },
  inquiry: [{ name: '사회', type: 'social', percentile: 70, standard: 60, maxStandard: 75 }, { name: '과학', type: 'science', percentile: 90, standard: 60, maxStandard: 75 }],
};
const plan = (university, over = {}) => ({ university, campus: '본교', unit: '약학과', program_name: '수능(일반전형)', round: 'jeongsi', csat_group: 'ga', quota: 10, ...over });
const result = (university, over = {}) => ({ university, campus: null, unit: '약학과', program_name: '수능(일반전형)', round: 'jeongsi', state: 'published', note: '백분위 평균 70% 80.50', ...over });

test('내 백분위는 탐구 두 과목을 평균한 뒤 국·수·탐을 평균한다', () => {
  assert.equal(myPercentile(scores), 83.33);
  assert.equal(myPercentile({ ...scores, math: {} }), null);
});

test('과목별 상승 점수는 같은 산식의 차이이고 큰 순서다', () => {
  const gains = subjectGains(scores, COMPASS_RULES.find((r) => r.university === '전북대학교' && r.track === 'd'));
  assert.deepEqual(gains.map((g) => [g.label, g.gain]), [['영어 2등급 → 1등급', 10], ['수학 백분위 1', 1.5], ['과학 백분위 1', 1.25], ['국어 백분위 1', 1], ['사회 백분위 1', 0.25]]);
  assert.deepEqual(subjectGains(scores, COMPASS_RULES.find((r) => r.university === '전남대학교')), []);
});

test('대학별 백분위 표기를 읽고 컷과 평균을 구분한다', () => {
  const read = (note, over) => publishedPercentile({ note, ...over });
  assert.deepEqual(read('국어·수학·탐구 백분위 평균 70% 74.17'), { value: 74.17, kind: '70% 컷' });
  assert.deepEqual(read('백분위 평균 50% 97.0 · 70% 96.0; 백분위 50% 국어 98.0'), { value: 96, kind: '70% 컷' });
  assert.deepEqual(read('백분위 평균 50% 컷 77, 70% 컷 85; 50% 학생'), { value: 85, kind: '70% 컷' });
  assert.deepEqual(read('국/수/탐 평균 백분위 70% CUT=86.98'), { value: 86.98, kind: '70% 컷' });
  assert.deepEqual(read('70% cut 평균 백분위 52.25; 원문'), { value: 52.25, kind: '70% 컷' });
  assert.deepEqual(read('수능 백분위 70% 83; 수능 백분위 평균 82.86'), { value: 83, kind: '70% 컷' });
  assert.deepEqual(read('수능 백분위 평균 69.26 (국어 69.63'), { value: 69.26, kind: '평균' });
  assert.deepEqual(read('탐구 92.88·국수탐 92.55, 영어'), { value: 92.55, kind: '평균' });
  assert.deepEqual(read('평균 백분위 국어 90·수학 80·탐구1 70·탐구2 80, 영어'), { value: 81.67, kind: '평균' });
  assert.deepEqual(read(null, { score_basis: '최종등록자 수능 백분위', final_cut_70: 85 }), { value: 85, kind: '70% 컷' });
  assert.equal(read('수능환산점수 평균 372.17', { final_cut_70: 372 }), null);
});

test('같은 학과만 고른다', () => {
  assert.deepEqual(departmentKeywords('약학부(약학전공,제약학전공)'), ['약학']);
  assert.deepEqual(departmentKeywords('경영학과'), ['경영학']);
  assert.deepEqual(departmentKeywords('의예과'), ['의예', '의학']);
  for (const u of ['약학과', '약학부', '약학대학 약학부', '약학계열(6년제)']) assert.ok(sameDepartment(u, ['약학']), u);
  for (const u of ['한약학과', '제약학과', '미래산업약학전공']) assert.ok(!sameDepartment(u, ['약학']), u);
  for (const u of ['한의학과', '수의학과', '의학공학과']) assert.ok(!sameDepartment(u, ['의예', '의학']), u);
  assert.ok(!sameDepartment('수학교육과', ['수학']));
});

test('군별로 나누고 특별전형·다른 캠퍼스·미게시 성적은 섞지 않는다', () => {
  const groups = compareDepartments([
    plan('가상대학교'), plan('가상대학교', { program_name: '수능(지역인재전형)', quota: 4 }), plan('가상대학교', { program_name: '수능(기회균형전형)', quota: 3 }),
    plan('나라대학교', { campus: '세종', csat_group: 'na' }), plan('다라대학교', { csat_group: 'na' }),
  ], [
    result('가상대학교'), result('가상대학교', { note: '백분위 평균 70% 82' }),
    result('가상대학교', { note: '백분위 평균 70% 10', program_name: '지역인재전형' }), result('가상대학교', { note: '백분위 평균 70% 11', state: 'draft' }),
    result('나라대학교', { campus: '서울' }),
  ], ['약학'], 83);
  assert.deepEqual(groups.map((g) => g.group), ['가', '나']);
  const [row] = groups[0].open;
  assert.deepEqual([row.quota, row.regional, row.cut, row.diff], [10, 4, { low: 80.5, high: 82, kind: '70% 컷' }, [1, 2.5]]);
  assert.deepEqual(groups[1].closed.map((r) => r.university), ['나라대학교', '다라대학교']);
});

test('캠퍼스가 다른 대학의 작년 백분위는 섞지 않고, 특별전형 백분위는 쓰지 않는다', () => {
  const program = (campus) => ({ university: '가상대학교', campus, unit: '경영학과', round: 'jeongsi', csat_group: 'ga', program_name: '수능(일반전형)', quota: 5 });
  const result = (campus, name, value) => ({ university: '가상대학교', campus, unit: '경영학과', round: 'jeongsi', state: 'published', program_name: name, note: `백분위 평균 50% ${value + 1} · 70% ${value}` });
  const [group] = compareDepartments([program('죽전캠퍼스'), program('천안캠퍼스')], [result('죽전캠퍼스', '수능(일반학생)', 80.5), result('천안캠퍼스', '수능(일반학생)', 60.5), result('천안캠퍼스', '수능(특성화고교졸업자)', 40.5)], ['경영'], null);
  assert.deepEqual(group.open.map((r) => [r.campus, r.cut.low, r.cut.high]), [['', 80.5, 80.5], ['천안', 60.5, 60.5]]);
});

test('원문이 1로 적어 둔 백분위는 쓰지 않는다', () => {
  assert.equal(publishedPercentile({ note: '백분위 평균 50% 1.0 · 70% 1.0' }), null);
  assert.equal(publishedPercentile({ note: '백분위 평균 50% 9.0 · 70% 1.0' }), null);
  assert.equal(publishedPercentile({ note: '백분위 평균 50% 5.0 · 70% 4.7' }).value, 4.7);
});

test('초등교육과와 초등교육학과는 같은 학과로 찾는다', () => {
  for (const unit of ['초등교육과', '초등교육학과']) for (const other of ['초등교육과', '초등교육학과']) assert.ok(sameDepartment(other, departmentKeywords(unit)), `${unit} ${other}`);
  assert.ok(!sameDepartment('유아교육과', departmentKeywords('초등교육과')));
});

test('작년 입결의 출처를 어디가와 대학 자료로 나누어 밝힌다', () => {
  const portal = 'https://www.adiga.kr/uct/acd/ade/criteriaAndResultPopup.do?searchSyr=2027';
  const rows = [result('나나대학교', { source_url: portal }), result('가가대학교', { source_url: portal }), result('가가대학교', { source_url: portal }), result('다다대학교', { source_url: 'https://ipsi.example.ac.kr/a?ref=adiga.kr' })];
  assert.equal(resultSource(rows), '작년 입결 출처: 한국대학교육협의회 대입정보포털 어디가(가가대, 나나대) · 각 대학 발표 자료(다다대)');
  assert.equal(resultSource([]), '');
});
