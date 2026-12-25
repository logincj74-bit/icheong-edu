import test from 'node:test';
import assert from 'node:assert/strict';
import { exactUniversity, groupSchools, matchingUniversities, parseField, splitWords } from '../school-search.js';

const U = ['가톨릭관동대학교', '가톨릭대학교', '대구가톨릭대학교', '전북대학교', '서울대학교', '서울교육대학교', '이화여자대학교', '연세대학교', '한국외국어대학교', '전주기전대학', '동국대학교', '동국대학교(WISE)'].map((name) => ({ name }));
const read = (q) => { const w = splitWords(q); return [w.university ? exactUniversity(U, w.university)?.name || null : '', parseField(w.field)]; };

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
  assert.deepEqual(read('경영학과 지역균형'), ['', { track: null, text: '경영학과 지역균형' }]);
  assert.deepEqual(matchingUniversities(U, '현대'), []);
});
test('본교와 따로 뽑는 캠퍼스는 나누고 나머지는 한 학교로 묶는다', () => {
  const row = (university, campus, units, region = '서울') => ({ university_id: university, university, region, campus, programs: 2, units });
  const g = groupSchools([row('연세대학교', '서울', ['의예과']), row('연세대학교', '미래', ['의예과']), row('전북대학교', null, ['의예과'], '전북'), row('경희대학교', '서울', ['경영학과']), row('경희대학교', '국제', ['국제경영'])]);
  assert.deepEqual(g.map((x) => [x.name, x.branch, x.region, x.programs, x.units.length]), [['경희대학교', '', '서울', 4, 2], ['연세대학교', '', '서울', 2, 1], ['연세대학교', '미래', '강원', 2, 1], ['전북대학교', '', '전북', 2, 1]]);
});
