import test from 'node:test';
import assert from 'node:assert/strict';
import { departmentKeywords } from '../compass-consult.js';
import { familyOf, matchUnit, searchWords, splitPrograms } from '../susi-units.js';
import { foldRegionDoctor, judgeMinimum, linkResults, pastOf, renamedResults, sameUnit } from '../susi-consult.js';

const find = (wanted, university, unit) => matchUnit(university, unit, departmentKeywords(wanted), familyOf(wanted));
// 합격선은 모두 가상 값이다.
const past = (unit, name, cut, more = {}) => ({ unit, program_name: name, program_type: 'school_record', final_cut_70: cut, score_basis: '최종등록자 학생부등급', state: 'published', round: 'susi', result_year: 2026, ...more });
const plan = (unit, name, more = {}) => ({ unit, program_name: name, program_type: 'school_record', judged: { status: 'none' }, ...more });

test('계열로 묶어 뽑는 대학은 원문의 소속 학과로 찾는다', () => {
  assert.deepEqual(find('경영학과', '전북대학교', '경상계열'), { same: true, members: ['경영학과'] });
  assert.deepEqual(find('기계공학과', '원광대학교', '공학2계열'), { same: true, members: ['기계공학전공'] });
  assert.deepEqual(find('컴퓨터공학과', '조선대학교', '에이지테크대학(통합)'), { same: true, members: ['AIㆍSW학부(컴퓨터공학전공)'] });
  assert.deepEqual(find('컴퓨터공학과', '전북대학교', '공학계열2'), { same: false, members: ['컴퓨터인공지능학부'] });
  assert.equal(find('간호학과', '전북대학교', '공학계열2'), null);
  assert.equal(find('경영학과', '다른대학교', '경상계열'), null);
  assert.ok(searchWords(departmentKeywords('경영학과'), null).includes('경상계열'));
  assert.deepEqual(searchWords(departmentKeywords('간호학과'), familyOf('간호학과')), ['간호학', '간호대학']);
});

test('컴퓨터 관련 학과만 함께 찾고 다른 분야는 넣지 않는다', () => {
  for (const u of ['소프트웨어학과', '인공지능학부', '정보보안학과', 'AI·소프트웨어전공', 'AI학과', 'SW융합계열광역']) assert.deepEqual(find('컴퓨터공학과', '가상대학교', u), { same: false, members: [] }, u);
  for (const u of ['컴퓨터교육과', 'AI경영정보학과', 'AI디자인학과', 'AI의공학과', '경호보안학과', '의료인공지능공학과', '컴퓨터통계학과', '기계공학과']) assert.equal(find('컴퓨터공학과', '가상대학교', u), null, u);
  assert.equal(find('컴퓨터공학과', '가상대학교', '컴퓨터공학전공').same, true);
  assert.equal(familyOf('컴퓨터교육과'), null);
  assert.equal(familyOf('간호학과'), null);
});

test('학부와 전공, 가운뎃점만 다른 이름은 같은 학과로 본다', () => {
  assert.ok(sameUnit('컴퓨터공학전공', '컴퓨터공학부'));
  assert.ok(sameUnit('AIㆍSW학부(인공지능공학전공)', 'AI・SW학부(인공지능공학전공)'));
  assert.ok(!sameUnit('컴퓨터공학전공', '컴퓨터학과'));
});

test('따로 뽑는 전공은 학부 전체보다 같은 전공의 작년 자료를 쓰고, 다른 전공은 잇지 않는다', () => {
  const p = plan('컴퓨터공학전공', '학생부교과(일반)');
  const mine = past('컴퓨터공학부(컴퓨터공학전공)', '학생부교과(일반)', 5.1);
  const whole = past('컴퓨터공학부', '학생부교과(일반)', 4.1);
  const { linked, others } = linkResults([p], [whole, mine]);
  assert.deepEqual(linked[0].rows, [mine]);
  assert.deepEqual(others, [whole]);
  assert.deepEqual(linkResults([p], [whole]).linked[0].rows, [whole]);
  assert.deepEqual(linkResults([plan('건축학전공(5년제)', '일반')], [past('건축학부(건축공학전공)', '일반', 5)]).linked[0].rows, []);
});

test('묶어 뽑는 모집단위는 그 안의 학과가 따로 뽑던 작년 자료를 잇는다', () => {
  const p = plan('에이지테크대학(통합)', '학생부교과(일반전형)', { members: ['AIㆍSW학부(컴퓨터공학전공)'] });
  const mine = past('AI・SW학부(컴퓨터공학전공)', '학생부교과(일반전형)', 5.5);
  const other = past('AI・SW학부(정보보안전공)', '학생부교과(일반전형)', 6.5);
  const { linked, others } = linkResults([p], [mine, other]);
  assert.deepEqual(linked[0].rows, [mine]);
  assert.deepEqual(others, []);
});

test('한눈에 보기에는 다른 전공의 작년 합격선을 넣지 않는다', () => {
  const p = plan('AIㆍSW학부(인공지능공학전공)', '학생부교과(면접전형)');
  const other = past('AI・SW학부(정보보안전공)', '학생부교과(서류전형)', 6.5);
  const same = past('AI・SW학부(인공지능공학전공)', '학생부교과(서류전형)', 5.5);
  const { linked, others } = linkResults([p], [other, same]);
  assert.deepEqual(renamedResults(linked, others), [same]);
});

test('한국기술교육대 수능최저: 계열마다 꼭 넣는 과목이 다르다', () => {
  const base = '국어, 수학, 영어, 탐구(과/사 중 상위 1개) 중 상위 2개 영역 등급 합 8등급 이내; ';
  const g = { korean: 6, math: 6, english: 2, social: 5, science: 3, history: 3 };
  assert.deepEqual([judgeMinimum(`${base}공학·ICT계열 수학 필수 반영`, g)].map((x) => [x.status, x.sum]), [['met', 8]]);
  assert.equal(judgeMinimum(`${base}공학·ICT계열 수학 필수 반영`, { ...g, math: 7 }).status, 'fail');
  assert.equal(judgeMinimum(`${base}사회계열 국어 필수 반영`, { ...g, korean: 7 }).status, 'fail');
  assert.equal(judgeMinimum(`${base}사회계열 필수반영과목 없음`, { ...g, korean: 7, math: 7 }).sum, 5);
  assert.equal(judgeMinimum(`${base}수학 필수 반영 제외(디자인)`, { ...g, korean: 7, math: 7 }).sum, 5);
  assert.equal(judgeMinimum(`${base}처음 보는 조건`, g).status, 'check');
});

test('보건·경영·경제·기계·전자 분야도 함께 찾고, 닮은 글자만 있는 학과는 넣지 않는다', () => {
  const rows = {
    물리치료학과: [['작업치료학과', '방사선학과', '치위생과'], ['간호학과', '보건행정학과']],
    경영학과: [['회계학과', '경영정보학과', '회계세무학과 [야간]', '데이터경영전공'], ['인문사회계열', '호텔경영학과', '산업경영공학과', '문화예술경영전공', '소프트웨어경영학부']],
    경제학과: [['무역학과', '국제통상학부', '금융학부'], ['농업경제학과', '식품자원경제학과']],
    기계공학과: [['미래자동차학과', '로봇공학과', '항공우주공학과'], ['기계공학교육과', '생물산업기계공학과', '항공운항학과', '자동차·운송디자인학과']],
    전자공학과: [['전기공학과', '반도체공학과', '전기정보공학과'], ['전자상거래학과', '반도체물리학과', '신소재공학부(전자재료공학전공)']],
  };
  for (const [wanted, [yes, no]] of Object.entries(rows)) {
    for (const u of yes) assert.deepEqual(find(wanted, '가상대학교', u), { same: false, members: [] }, `${wanted} ${u}`);
    for (const u of no) assert.equal(find(wanted, '가상대학교', u), null, `${wanted} ${u}`);
  }
  for (const w of ['간호학과', '간호', '의예과', '국어교육과', '기계공학교육과']) assert.equal(familyOf(w), null, w);
  assert.equal(familyOf('경영'), familyOf('회계학과'));
  assert.equal(find('전자공학과', '조선대학교', '바이오메디컬대학(통합)'), null);
  assert.equal(find('경영학과', '조선대학교', '라이프케어대학(통합)'), null);
});

test('전주대 경영대학은 소속 학과로 찾고, 경영학과를 원하면 희망 학과로 본다', () => {
  assert.deepEqual(find('경영학과', '전주대학교', '경영대학'), { same: true, members: ['경영학과'] });
  assert.equal(find('경영학과', '가상대학교', '인문콘텐츠대학'), null);
  assert.ok(find('영어영문학과', '전주대학교', '인문콘텐츠대학').same);
});

test('전공만 뽑는 곳은 작년 학부(전공)과 잇고 학부 전체와는 잇지 않는다', () => {
  const p = { id: 'a', university: '가상대학교', campus: '본교', unit: '융합경영전공', program_type: 'school_record', program_name: '학생부교과(일반)' };
  const r = (id, unit, cut) => ({ id, unit, campus: '본교', round: 'susi', state: 'published', result_year: 2026, program_type: 'school_record', program_name: '학생부교과(일반)', final_cut_70: cut, score_basis: '최종등록자 학생부등급' });
  const { linked, others } = linkResults([p], [r('x', '경영학부', 5.1), r('y', '경영학부(융합경영전공)', 4.2), r('z', '경영학부(데이터경영전공)', 6.3)]);
  assert.deepEqual(linked[0].rows.map((x) => x.id), ['y']);
  assert.deepEqual(others, []);
});

test('희망 학과·관련 학과·전문대를 빠짐없이 한 곳씩 나눈다', () => {
  const list = [['가상대학교', true], ['가상대학교', false], ['전주비전대학교', true], ['전주비전대학교', false], ['전북대학교', true]].map(([university, same], id) => ({ id, university, same }));
  const { main, related, college } = splitPrograms(list);
  assert.deepEqual([main, related, college].map((x) => x.map((p) => p.id)), [[0, 4], [1], [2, 3]]);
});

test('국립군산대 단과대학 모집은 소속 학과로 찾고, 전자 분야는 메카트로닉스도 검색한다', () => {
  assert.ok(find('소프트웨어학과', '국립군산대학교', '컴퓨터소프트웨어특성화대학').same);
  assert.ok(find('스마트시티학과', '국립군산대학교', '첨단·에너지대학').same);
  assert.equal(find('기계공학과', '국립군산대학교', '첨단·에너지대학'), null);
  assert.ok(searchWords(departmentKeywords('전자공학과'), familyOf('전자공학과')).includes('메카트로닉스'));
});

test('소속 학과가 여럿인 단과대학 모집을 지역의사 전형으로 바꾸지 않는다', () => {
  const p = { unit: '가상대학', program_name: '일반전형', quota: 40, members: ['가학과', '나학과'] };
  const doctor = (name, quota) => ({ unit: '의예과', campus: '본교', program_name: `지역의사전형(${name})`, quota, members: [] });
  const rows = foldRegionDoctor([p, doctor('갑', 2), doctor('을', 3)]);
  assert.deepEqual(rows[0], p);
  assert.deepEqual(rows.slice(1).map((r) => [r.program_name, r.quota, r.members]), [['지역의사 전형 (2개 권역)', 5, []]]);
});

test('경영대학처럼 단과대학 이름으로 뽑는 곳을 희망 학과로 본다', () => {
  assert.ok(find('경영학과', '서울대학교', '경영대학').same);
  assert.ok(find('경영학과', '한국항공대학교', '항공•경영대학(사회적성)').same);
  assert.deepEqual(find('회계학과', '경희대학교', '경영회계계열').members, ['회계학과']);
  assert.ok(find('간호학과', '서울대학교', '간호대학').same);
  assert.notEqual(find('경영학과', '경기대학교', '소프트웨어경영대학')?.same, true);
  assert.ok(searchWords(departmentKeywords('간호학과'), null).includes('간호대학'));
});

test('대학이 이름만 바꾼 학과는 작년 이름과 잇고, 다른 대학에는 적용하지 않는다', () => {
  assert.ok(pastOf({ university: '성균관대학교', unit: '컴퓨터공학과' }, { unit: '소프트웨어학과' }));
  assert.ok(!pastOf({ university: '세종대학교', unit: '컴퓨터공학과' }, { unit: '소프트웨어학과' }));
  assert.ok(pastOf({ university: '고려대학교', unit: '경영학과' }, { unit: '경영대학' }));
  assert.ok(pastOf({ university: '한국항공대학교', unit: '항공•경영대학' }, { unit: '항공・경영대학' }));
  const p = { id: 'p', university: '명지대학교', campus: '', unit: 'AI컴퓨터공학전공', program_type: 'comprehensive', program_name: '학생부종합(가상전형)', round: 'susi' };
  const r = { id: 'r', university: '명지대학교', campus: '', unit: '컴퓨터공학전공', program_type: 'comprehensive', program_name: '학생부종합(가상전형)', round: 'susi', state: 'published', result_year: 2026, final_cut_70: 5, score_basis: '최종등록자 학생부등급' };
  assert.equal(linkResults([p], [r]).linked[0].rows.length, 1);
});

test('희망 분야를 이름에 나란히 적은 공학 학부는 희망 학과로 본다', () => {
  for (const u of ['전기전자공학부', '전자전기공학부', '정보통신전자공학부', '전자컴퓨터공학부(전자공학전공,컴퓨터정보통신공학전공)']) assert.equal(find('전자공학과', '가상대학교', u)?.same, true, u);
  assert.equal(find('컴퓨터공학과', '가상대학교', '전자컴퓨터공학부(전자공학전공,컴퓨터정보통신공학전공)').same, true);
  assert.equal(find('기계공학과', '가상대학교', '기계·로봇·자동차공학부').same, true);
  assert.equal(find('전기공학과', '가상대학교', '전기·생체공학부(전기공학전공)').same, true);
  assert.notEqual(find('전기공학과', '가상대학교', '전기·생체공학부(바이오메디컬공학전공)')?.same, true);
  for (const u of ['반도체공학과', '기계공학과', '전자재료공학과']) assert.notEqual(find('전자공학과', '가상대학교', u)?.same, true, u);
});

test('그 학과를 빼고 뽑는 모집은 희망 학과로 보지 않는다', () => {
  for (const u of ['의예과·간호학과 제외 전체 모집단위', '전체(의학과, 간호학과, 약학과 제외)', '자연계열(의예과·간호학과 제외)']) assert.equal(find('간호학과', '가상대학교', u), null, u);
});

test('학부와 전공을 괄호·빈칸·붙임표로 다르게 적어도 같은 전공만 잇는다', () => {
  const p = { university: '가상대학교', unit: '기계시스템공학부(미래자동차전공)' };
  for (const u of ['기계시스템공학부 미래자동차전공', '기계시스템공학부-미래자동차전공']) assert.ok(pastOf(p, { unit: u }), u);
  assert.ok(!pastOf(p, { unit: '기계시스템공학부 지능형로봇전공' }));
  assert.ok(pastOf({ university: '명지대학교', unit: '전자공학전공' }, { unit: '전기전자공학부' }));
});
