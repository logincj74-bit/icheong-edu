import test from 'node:test';
import assert from 'node:assert/strict';
import { exactUniversity, groupSchools, matchesAlso, matchingUniversities, parseField, splitProgram, splitWords, unitTotal, pickSchools } from '../school-search.js';

const U = ['가톨릭관동대학교', '가톨릭대학교', '대구가톨릭대학교', '전북대학교', '서울대학교', '서울교육대학교', '이화여자대학교', '연세대학교', '한국외국어대학교', '전주기전대학', '동국대학교', '동국대학교(WISE)'].map((name) => ({ name }));
const brief = ({ track, type, text, also }) => ({ track, text, ...(type && { type }), ...(also.length && { also }) });
const read = (q) => { const w = splitWords(q); return [w.university ? exactUniversity(U, w.university)?.name || null : '', brief(parseField(w.field))]; };

test('대학과 분야를 함께 써도, 붙여 써도, 줄여 불러도 나눈다', () => {
  const md = { track: 'medical_md', text: '' }, none = { track: null, text: '' };
  for (const q of ['전북대', '전북대학교', '전북 대학교'.replace(' ', '')]) assert.deepEqual(read(q), ['전북대학교', none], q);
  for (const q of ['전북대 의대', '전북대의대', '전북대학교 의예과']) assert.deepEqual(read(q), ['전북대학교', md], q);
  assert.deepEqual(read('전북대 공학'), ['전북대학교', { track: null, text: '공학' }]);
  assert.deepEqual(read('서울대 의대'), ['서울대학교', md]);
  assert.deepEqual(read('서울대간호학과'), ['서울대학교', { track: null, text: '간호' }]);
  assert.deepEqual(read('이화여대 약대'), ['이화여자대학교', { track: 'medical_pharm', text: '' }]);
  assert.deepEqual(read('연대 의대'), ['연세대학교', md]);
  assert.deepEqual(read('한국외대 경영'), ['한국외국어대학교', { track: null, text: '경영' }]);
  assert.deepEqual(read('서울교대'), ['서울교육대학교', none]);
  assert.deepEqual(read('가톨릭대학'), ['가톨릭대학교', none]);
  assert.deepEqual(read('동국대'), ['동국대학교', none]);
  assert.deepEqual(read('동국대학교(WISE)'), ['동국대학교(WISE)', none]);
  assert.deepEqual(read('전주기전대학'), ['전주기전대학', none]);
});
test('분야만 써도 찾는다', () => {
  assert.deepEqual(read('의대'), ['', { track: 'medical_md', text: '' }]);
  for (const q of ['경영', '경영학과', '경영대']) assert.deepEqual(read(q), ['', { track: null, text: '경영' }], q);
  assert.deepEqual(read('기계공학과'), ['', { track: null, text: '기계공학' }]);
  assert.deepEqual(read('의대 지역인재'), ['', { track: 'medical_md', text: '지역인재' }]);
  assert.deepEqual(read('경영학과 지역균형'), ['', { track: null, text: '경영', also: [['지역균형']] }]);
  assert.deepEqual(matchingUniversities(U, '현대'), []);
});
test('본교와 따로 뽑는 캠퍼스는 나누고 나머지는 한 학교로 묶는다', () => {
  const row = (university, campus, units, region = '서울') => ({ university_id: university, university, region, campus, programs: 2, units });
  const g = groupSchools([row('연세대학교', '서울', ['의예과']), row('연세대학교', '미래', ['의예과']), row('전북대학교', null, ['의예과'], '전북'), row('경희대학교', '서울', ['경영학과']), row('경희대학교', '국제', ['국제경영'])]);
  assert.deepEqual(g.map((x) => [x.name, x.branch, x.region, x.programs, x.units.length]), [['경희대학교', '', '서울', 4, 2], ['연세대학교', '', '서울', 2, 1], ['연세대학교', '미래', '강원', 2, 1], ['전북대학교', '', '전북', 2, 1]]);
});
test('학과 전체 모집인원은 캠퍼스를 나눠 더하고 정원 외는 따로 적는다', () => {
  const row = (campus, unit, o) => ({ campus, unit, susi: 0, jeongsi: 0, extra: 0, unmarked: 0, open: 0, susi_programs: 0, jeongsi_programs: 0, ...o });
  const R = [row('서울', '의예과', { susi: 70, jeongsi: 30, susi_programs: 3, jeongsi_programs: 1 }), row(null, '의예과', { extra: 2, open: 1, susi_programs: 2 }), row('미래', '의예과', { susi: 9, unmarked: 4, susi_programs: 1 }),
    row(null, '계약학과', { extra: 30 }), row(null, '의예과 제외 전체 모집단위', { susi: 5 }), row(null, '빈학과', { open: 1 })];
  assert.deepEqual(unitTotal(R, '연세대학교', '서울', '의예과'), { main: '총 100명 (수시 70 · 정시 30)', note: '수시 이월 전 기준 · 정원 외 2명 별도 · 인원이 정해지지 않은 전형 1개 제외' });
  assert.deepEqual(unitTotal(R, '연세대학교', '미래', '의예과'), { main: '수시 9명 (정시는 이 이름으로 모집 없음)', note: '수시 이월 전 기준 · 정원 안팎 표시가 없는 특별전형 4명 포함' });
  assert.equal(unitTotal(R, '연세대학교', null, '계약학과').main, '정원 외 30명');
  assert.equal(unitTotal(R, '연세대학교', null, '의예과 제외 전체 모집단위'), null);
  assert.equal(unitTotal(R, '연세대학교', null, '빈학과'), null);
  assert.equal(unitTotal([], '연세대학교', null, '의예과'), null);
});
test('학교·학과·전형을 줄임말로 함께 써도 찾는다', () => {
  const eq = { also: [['기회균형', '고른기회', '기회균등']] }, md = { track: 'medical_md', text: '지역균형' };
  for (const q of ['서울대 의대 지균', '서울대의대지균', '서울대 의대 지역균형전형', '의대 지균 서울대', '지균 의대 서울대', '서울대 의대지균']) assert.deepEqual(read(q), ['서울대학교', md], q);
  assert.deepEqual(read('의대지균'), ['', md]);
  assert.deepEqual(read('전북대 의대 지역인재'), ['전북대학교', { track: 'medical_md', text: '지역인재' }]);
  assert.deepEqual(read('전북대 의대 지역인재 교과'), ['전북대학교', { track: 'medical_md', text: '지역인재', type: 'school_record' }]);
  assert.deepEqual(read('연대 의대 논술'), ['연세대학교', { track: 'medical_md', text: '', type: 'essay' }]);
  assert.deepEqual(read('전북대 간호 지역인재 학종'), ['전북대학교', { track: null, text: '간호', type: 'comprehensive', also: [['지역인재']] }]);
  assert.deepEqual(read('서울대 의대 기균'), ['서울대학교', { track: 'medical_md', text: '', ...eq }]);
  assert.deepEqual(read('경영지균'), ['', { track: null, text: '경영', also: [['지역균형']] }]);
  for (const q of ['국어교육과', '사회교과교육과', '일반대학원', '스포츠종합']) assert.equal(parseField(q).also.length + (parseField(q).type ? 1 : 0), 0, q);
  assert.deepEqual(splitProgram('의대 지균'), { names: '지균', rest: '의대' });
  assert(matchesAlso({ unit: '경영학과', program_name: '고른기회전형' }, eq.also));
  assert(!matchesAlso({ unit: '경영학과', program_name: '일반전형' }, eq.also));
});

test('수시 상담: 대학 이름과 학과를 함께 적으면 나눈다', () => {
  const list = ['서울대학교', '연세대학교', '고려대학교', '이화여자대학교', '서울과학기술대학교', '남서울대학교', '가톨릭대학교', '대구가톨릭대학교', '동국대학교', '동국대학교(WISE)'].map((name) => ({ name }));
  const run = (q) => { const r = pickSchools(list, q); return [r.schools.map((u) => u.name).join(), r.field, r.missing.join()]; };
  assert.deepEqual(run('서울대 경영'), ['서울대학교', '경영', '']);
  assert.deepEqual(run('서울대, 연세대, 고려대 경영학과'), ['서울대학교,연세대학교,고려대학교', '경영학과', '']);
  assert.deepEqual(run('경영 연대 고대'), ['연세대학교,고려대학교', '경영', '']);
  assert.deepEqual(run('서울대'), ['서울대학교', '', '']);
  assert.deepEqual(run('이대 의대'), ['이화여자대학교', '의대', '']);
  assert.deepEqual(run('가톨릭대 간호학과'), ['가톨릭대학교', '간호학과', '']);
  for (const q of ['간호학과', '의대', '교대', '공대', '경영대', '인문대', '사회과학대학']) assert.deepEqual(run(q), ['', q, ''], q);
  assert.equal(run('가상대 경영')[2], '가상대');
  assert.deepEqual(run('동국대(WISE) 의대'), ['동국대학교(WISE)', '의대', '']);
  assert.deepEqual([pickSchools(list, '전북 간호').areas, pickSchools(list, '전북 간호').field], [['전북'], '간호']);
  assert.equal(pickSchools(list, '고려대 세종 약대').field, '약대');
});
