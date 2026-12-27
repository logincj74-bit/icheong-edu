import test from 'node:test';
import assert from 'node:assert/strict';
import { admits, admitsText, cutTrend, groupChange, trendText } from '../compass-outlook.js';

// 모든 값은 시험용 가상 값이다.
const row = (o) => ({ result_year: 2026, quota: 10, extra_admits: 7, note: '', ...o });
test('추가합격 인원과 예비번호를 섞지 않는다', () => {
  assert.equal(admitsText(row()), '작년 10명 모집, 추가합격 7명');
  assert.equal(admitsText(row({ note: '충원 칸 = 충원최종 예비순위(대학 발표값)' })), '작년 10명 모집, 예비 7번까지 합격');
  assert.equal(admitsText(row({ note: '충원 칸 = 충원 합격순위(대학 발표값); 백분위 70% 국어 80' })), '작년 10명 모집, 예비 7번까지 합격');
  assert.equal(admits(row({ note: '충원 칸 = 충원인원(대학 발표값)' })).extraKind, 'count');
  // 다른 문장에 나온 '예비순위'는 충원 칸의 뜻을 바꾸지 않는다.
  assert.equal(admits(row({ note: '입학처 파일의 예비순위는 21' })).extraKind, 'count');
});
test('0명과 자료 없음을 구분하고 이월을 밝힌다', () => {
  assert.equal(admitsText(row({ extra_admits: 0 })), '작년 10명 모집, 추가합격 없음');
  assert.equal(admitsText(row({ extra_admits: null })), '작년 10명 모집');
  assert.equal(admitsText(row({ quota: null, extra_admits: null })), '');
  assert.equal(admitsText(row({ carryover: 3, final_quota: 13 })), '작년 13명 모집(수시 이월 3명 포함), 추가합격 7명');
  assert.equal(admitsText(row({ note: '수시 이월 2명, 최종 모집 12명(경쟁률은 최종 모집인원 기준 여부 원문 미표기)' })), '작년 12명 모집(수시 이월 2명 포함), 추가합격 7명');
  assert.equal(admitsText(row({ note: '모집인원은 수시 이월 포함; 수시 이월인원 0' })), '작년 10명 모집, 추가합격 7명');
  assert.equal(admitsText(null), '');
});
test('모집군이 바뀐 학과만 알린다', () => {
  assert.match(groupChange('가', row({ csat_group: 'na' })), /작년 나군에서 올해 가군/);
  assert.equal(groupChange('가', row({ csat_group: 'ga' })), '');
  assert.equal(groupChange('가', row({ csat_group: null })), '');
});
test('두 해 합격선은 같은 기준끼리만 견준다', () => {
  const p = (y, v) => row({ result_year: y, note: `백분위 평균 50% 90.0 · 70% ${v}` });
  const t = cutTrend(p(2026, '80.0'), p(2025, '77.0'));
  assert.deepEqual([t.type, t.change, t.years], ['percentile', 3, [2025, 2026]]);
  assert.match(trendText(t), /2025학년도 77 → 2026학년도 80 \(\+3\)/);
  const s = (y, v, b) => row({ result_year: y, final_cut_70: v, score_basis: b });
  const u = cutTrend(s(2026, '700', '환산'), s(2025, '690', '환산'));
  assert.deepEqual([u.type, u.change], ['score', null]);
  assert.equal(cutTrend(s(2026, '700', '환산'), s(2025, '690', '다른 기준')), null);
  assert.equal(cutTrend(p(2026, '80.0'), null), null);
  assert.equal(cutTrend({ ...p(2026, '80.0'), broad: '공과계열' }, p(2025, '77.0')), null);
  assert.match(trendText(null), /자료가 없어요/);
});
