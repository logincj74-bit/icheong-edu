import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMPUSES, campusName, campusOfProgram, campusText } from '../compass-campus.js';
import { UNITS_2027 } from '../compass-final-2027.js';

test('표에 적은 학과는 모두 2027 모집단위에 있고 두 캠퍼스에 겹치지 않는다', () => {
  for (const [school, { rest }] of Object.entries(CAMPUSES)) {
    const names = UNITS_2027[school]?.map((u) => u.unit); assert.ok(names, school);
    for (const [, list] of rest) if (Array.isArray(list)) for (const n of list) assert.ok(names.includes(n), `${school} ${n}`);
    for (const n of names) assert.ok(rest.filter(([, l]) => (Array.isArray(l) ? l.includes(n) : l.test(n))).length <= 1, `${school} ${n}`);
  }
});
test('캠퍼스가 둘 이상인 대학은 모든 학과에 캠퍼스가 보인다', () => {
  for (const school of Object.keys(CAMPUSES)) for (const { unit } of UNITS_2027[school]) assert.ok(campusName(school, unit) || /\((?:세종|천안|여수|서울|글로벌|송도|강릉|원주|삼척|도계|연제)\)|^서울캠퍼스/.test(unit), `${school} ${unit}`);
});
test('요강에 적힌 캠퍼스', () => {
  for (const [school, unit, want] of [
    ['전북대학교', '수의예과', '특성화캠퍼스(익산) · 1학년은 전주에서 교양 수업 예정'], ['전북대학교', '환경생명자원계열', '특성화캠퍼스(익산)'], ['전북대학교', '의예과', '전주캠퍼스'],
    ['가천대학교', '의예과', '메디컬캠퍼스(인천)'], ['가천대학교', '한의예과', '글로벌캠퍼스(성남)'], ['경희대학교', '기계공학부', '국제캠퍼스(용인)'], ['경희대학교', '의예과', '서울캠퍼스'],
    ['중앙대학교', '예술공학부', '다빈치캠퍼스(안성)'], ['중앙대학교', '공연영상 영화', '서울캠퍼스'], ['부산대학교', '조경학과', '밀양캠퍼스'], ['경북대학교', '축산학과', '상주캠퍼스'], ['경북대학교', '농산업학과', '대구캠퍼스'],
    ['경상국립대학교', '에너지시스템공학과', '캠퍼스 확인 필요'], ['동국대학교', '약학과', '바이오메디캠퍼스(고양)'], ['서울대학교', '간호대학', '연건캠퍼스(종로)'],
  ]) assert.equal(campusText(school, unit), want);
});
test('캠퍼스가 하나이거나 이름에 이미 있거나 모르는 학과는 적지 않는다', () => {
  assert.equal(campusText('원광대학교', '의예과'), ''); assert.equal(campusText('전남대학교', '창의융합학부 (여수)'), '');
  assert.equal(campusText('전북대학교', '없는학과'), ''); assert.equal(campusText('constructor', 'x'), '');
});
test('수시 자료에 캠퍼스가 분명하면 그대로 둔다', () => {
  assert.equal(campusOfProgram({ university: '연세대학교', campus: '미래', unit: '의예과' }), '미래');
  assert.equal(campusOfProgram({ university: '강원대학교', campus: '삼척캠퍼스', unit: '간호학과' }), '삼척캠퍼스');
  assert.equal(campusOfProgram({ university: '전북대학교', campus: '특성화캠퍼스', unit: '융합자율전공학부2' }), '특성화캠퍼스(익산)');
  assert.equal(campusOfProgram({ university: '전북대학교', campus: null, unit: '간호학과' }), '전주캠퍼스');
  assert.equal(campusOfProgram({ university: '충남대학교', campus: '본교', unit: '없는학과' }), '');
});
