import test from 'node:test';
import assert from 'node:assert/strict';
import { methodLines, minimumLines, showsMinimum } from '../program-card.js';

test('수능최저: 뜻이 같은 말만 없음으로, 조건이 붙은 말은 원문 그대로', () => {
  for (const t of ['없음', '미적용', '해당 없음(정시)', '미적용(28쪽 표기 외 전형)', '미적용(20쪽 표)', '미적용(여수캠퍼스, 20쪽)']) assert.deepEqual(minimumLines(t), ['없음'], t);
  for (const t of ['미적용(단, 치의예과는 국·수(필수)·영 중 3개 영역 등급 합 6 이내, 원문 25쪽)', '없음(군 가산복무 지원금 지급 대상: 1과목 5등급 이내)', '의예과·약학과만 적용(원문 11쪽 표)', '없음(야간 모집단위)']) assert.deepEqual(minimumLines(t), [t]);
  assert.deepEqual(minimumLines('3개 영역 합 7 이내(20쪽)'), ['3개 영역 합 7 이내']);
  assert.deepEqual(minimumLines('4개 영역 등급 합 5 이내; 한국사 응시 필수(등급 합 미포함; 예외 있음)'), ['4개 영역 등급 합 5 이내', '한국사 응시 필수(등급 합 미포함; 예외 있음)']);
  assert.deepEqual(minimumLines(null), ['미확인']);
});
test('정시는 조건을 실제로 거는 전형만 수능최저를 보여 준다', () => {
  for (const t of [null, '', '없음', '미적용', '해당 없음', '해당 없음(정시)', '수능최저학력 기준을 적용하지 않음', '없음(원문: 최저학력기준 없음)', '해당 없음(정시, 모집단위별 수능 지정 응시영역 적용)']) assert.equal(showsMinimum({ round: 'jeongsi', csat_minimum: t }), false, String(t));
  for (const t of ['한국사 4등급 이내', '4개 영역 중 3개 영역 이상 각 3등급 이내', '미적용(단, 가상학과는 2개 영역 등급 합 6 이내)']) assert.equal(showsMinimum({ round: 'jeongsi', csat_minimum: t }), true, t);
  for (const t of [null, '없음']) assert.equal(showsMinimum({ round: 'susi', csat_minimum: t }), true);
});
test('전형방법: 단계는 줄로 나누고 숫자는 그대로 둔다', () => {
  assert.deepEqual(methodLines('[일괄합산] 학생부 교과 100%'), ['학생부 교과 100%']);
  assert.deepEqual(methodLines('[1단계(500%)] 서류 100%; [2단계] 서류 70%+면접 30%'), ['[1단계(500%)] 서류 100%', '[2단계] 서류 70%+면접 30%']);
  assert.deepEqual(methodLines('[일괄합산] 가 100%; [단계별] 나 50%'), ['[일괄합산] 가 100%', '[단계별] 나 50%']);
  assert.deepEqual(methodLines(''), ['미확인']);
});
