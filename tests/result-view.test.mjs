import test from 'node:test';
import assert from 'node:assert/strict';
import { campusLabels, cutFacts, sortResults } from '../result-view.js';

test('70% 컷이 없으면 대학이 발표한 평균을 원문 그대로 보여 준다', () => {
  assert.equal(cutFacts({ final_cut_70: 2.1, score_basis: '학생부등급' }).value, '2.1');
  assert.deepEqual(cutFacts({ note: '최종등록자 내신등급 평균 9.99; 수능최저충족률 50%' }).texts, ['최종등록자 내신등급 평균 9.99']);
  assert.deepEqual(cutFacts({ note: '지원자 평균 8.88; 합격자 평균 7.77' }).texts, ['합격자 평균 7.77']);
  assert.deepEqual(cutFacts({ note: '원문은 90% 컷만 공개: 6.66(70% 컷 없음)' }).texts, ['90% 컷만 공개: 6.66(70% 컷 없음)']);
});
test('합격자 성적이 아닌 값은 합격선처럼 보이지 않는다', () => {
  for (const note of ['지원자 평균 8.88', '1단계 합격자 평균 5.55', '실질경쟁률 10.0(수능최저 충족자)', '수능최저충족률(응시자기준) 51%', '충원 칸 = 예비순위(대학 발표값)', '', null]) assert.equal(cutFacts({ note }).none, '자료 없음', String(note));
  assert.match(cutFacts({ note: '성적 미공개: 모집인원 3명 이하' }).none, /미공개/);
});
test('캠퍼스가 섞이면 이름을 붙이고 큰 캠퍼스를 먼저 둔다', () => {
  const row = (campus, unit) => ({ campus, unit, program_name: '가상전형', final_cut_70: 1 });
  const rows = [row('세종', '가'), row('서울', '나'), row('서울', '다')], c = campusLabels(rows);
  assert.deepEqual(c.list, [['서울', 2], ['세종', 1]]); assert.equal(c.of({}), '캠퍼스 구분 없음');
  assert.deepEqual(sortResults(rows).map((x) => x.unit), ['나', '다', '가']);
  assert.equal(campusLabels([row('본교', '가')]).of(rows[0]), '');
});
