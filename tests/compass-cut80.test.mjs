// 대학이 70% 대신 80% 컷만 발표한 전주교대. 점수와 합격선은 모두 가상이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCompass } from '../compass-engine.js';
import { COMPASS_RULES_2027, COMPASS_UNITS_2027 } from '../compass-rules-2027.js';
import { sameDepartment } from '../compass-consult.js';
import { OLDER_CUT, cut80, findPlaces, lastYearRow, meanCut } from '../compass-find.js';
import { compareLines, toPick } from '../compass-combo.js';

const name = '전주교육대학교'; const unit = COMPASS_UNITS_2027[name][0];
const x = (type, percentile) => ({ name: type, subject: '', type, percentile, standard: 60, maxStandard: 0 });
const scores = { korean: { percentile: 85, standard: 120 }, math: { type: 'probability', percentile: 81, standard: 120 }, english: { grade: 2 }, history: { grade: 3 }, inquiry: [x('social', 90), x('science', 77)] };
const row = (over = {}) => ({ university: name, campus: '본교', unit: '전체 모집단위(전형 합계)', program_name: '일반학생', result_year: 2026, round: 'jeongsi', state: 'published', quota: 100, extra_admits: 5, final_cut_70: null, score_basis: '수능 환산점수 80% cut(대학 공개 기준, 메모 참고)', note: '최종입학 99명; 수능 환산점수 80% cut(최종 입학자) 700.5; 충원 칸 = 추가합격 예비후보 번호(1~3차 누적, 대학 발표값)', ...over });

test('80% 컷은 그 기준으로 적힌 결과에서만 읽는다', () => {
  assert.equal(cut80(row()), 700.5);
  assert.equal(cut80(row({ final_cut_70: 650 })), null);
  assert.equal(cut80(row({ score_basis: '환산점수' })), null);
  assert.equal(cut80(row({ note: '수능 환산점수: 3명 이하 비공개' })), null);
});
test('올해 900점이 아니라 작년 800점 방식으로 계산한 점수와 견준다', () => {
  const { found } = findPlaces(scores, COMPASS_RULES_2027, { [name]: [unit] }, [row(), row({ program_name: '농어촌학생' })]);
  assert.equal(found.length, 1); const item = found[0];
  // 170 + 162 + 180 + 200×0.835 = 679, 올해 방식은 763.88
  assert.deepEqual([item.how, item.mine, item.cut, item.full, item.kind], ['old', 679, 700.5, 800, '80% 컷']);
  assert.equal(item.total, 763.88);
  assert.equal(Math.round(item.diff * 10) / 10, -3.6); // 백분위 1이 모두 바뀌면 6점
  assert.deepEqual(item.parts, [['국어', 170, 200], ['수학', 162, 200], ['영어', 180, 200], ['탐구', 167, 200]]);
  assert.deepEqual(toPick(item, '2027', '성적', scores).compare.total, { full: 800, parts: item.parts });
  const text = compareLines(item).map((l) => l.text).join(' ');
  assert.match(text, /작년 방식\(800점 만점\)으로 계산/); assert.match(text, /80% 컷/);
  assert.deepEqual([toPick(item, '2027', '성적', scores).compare.points.mine, toPick(item, '2027', '성적', scores).compare.points.cut], [679, 700.5]);
});
test('합격선을 공개하지 않은 대학은 비교하지 않되 모집·충원 결과는 찾는다', () => {
  const seoul = { university: '서울교육대학교', unit: '초등교육학과', group: '나' };
  const hidden = row({ university: '서울교육대학교', unit: '초등교육학과', program_name: '수능위주(일반전형)', score_basis: null, note: '성적 미공개: 추가 안내자료 참고' });
  assert.equal(lastYearRow([hidden], '서울교육대학교', seoul), null);
  assert.equal(lastYearRow([hidden], '서울교육대학교', seoul, undefined, false), hidden);
});
test("'초등'만 적어도 초등교육과를 찾고, '수학'은 수학교육과를 찾지 않는다", () => {
  assert.equal(sameDepartment('초등교육과', ['초등']), true);
  assert.equal(sameDepartment('유아교육과', ['유아']), true);
  assert.equal(sameDepartment('수학교육과', ['수학']), false);
  assert.equal(sameDepartment('특수체육교육과', ['특수']), false);
});
const at = (p, s) => ({ name: '사탐', subject: '', type: 'social', percentile: p, standard: s, maxStandard: 72 });
const std = { korean: { percentile: 80, standard: 118, maxStandard: 147 }, math: { type: 'probability', percentile: 70, standard: 112, maxStandard: 139 }, english: { grade: 2 }, history: { grade: 3 }, inquiry: [at(75, 57), at(70, 55)] };
const findOne = (university, rows) => findPlaces(std, COMPASS_RULES_2027, { [university]: COMPASS_UNITS_2027[university] }, rows);
test('청주교대: 올해 1,000점 대신 작년 800점 방식으로 견주고, 발표된 국어·수학만 도표로 그린다', () => {
  const cje = row({ university: '청주교육대학교', unit: '초등교육학과', program_name: '수능(일반전형)', csat_group: 'na', final_cut_70: 490, score_basis: '최종등록자 수능 환산점수', note: '백분위 평균 70% 66.0; 백분위 70% 국어 71.0 수학 61.0 평균백분위 66.0 영어등급 3.0' });
  const [item] = findOne('청주교육대학교', [cje]).found;
  assert.deepEqual([item.how, item.mine, item.cut, item.full], ['old', 534, 490, 800]); // 118 + 112 + 192 + 57 + 55
  const { compare } = toPick(item, '2027', '성적', std);
  assert.deepEqual(compare.subjects, { rows: [['국어', 80, 71], ['수학', 70, 61]], english: [2, 3] });
  assert.match(compare.lines.join(' '), /면접 200점/);
});
test('작년 합격선을 공개하지 않은 교대는 재작년 결과와 참고만으로 견주고, 모집·충원은 작년 것을 쓴다', () => {
  for (const university of OLDER_CUT) {
    const now = row({ university, unit: '초등교육학과', program_name: '수능(일반전형)', csat_group: 'na', quota: 50, score_basis: null, note: '성적 미공개: 추가 안내자료 참고' });
    const before = row({ university, unit: '초등교육학과', program_name: '수능(일반전형)', csat_group: 'na', result_year: 2025, final_cut_70: 1, score_basis: '최종등록자 수능 환산점수(총점 1000점)', note: university === '서울교육대학교' ? '백분위 평균 70% 81.5' : '백분위 70% 국어 75 수학 66 탐구1 72 탐구2 73 영어등급 3 한국사등급 2' });
    const [item] = findOne(university, [now, before]).found;
    assert.equal(item.older, 2025); assert.equal(item.row.quota, 50);
    const { compare } = toPick(item, '2027', '성적', std);
    assert.equal(compare.unsure, true); assert.ok(compare.subjects || compare.total, `${university} 도표`); assert.equal(compare.older, true); assert.match(compare.lines[0], /재작년\(2025학년도\)/);
    assert.equal(findOne(university, [now]).noData.length, 1);
  }
  // 목록에 없는 대학은 재작년 자료로 대신하지 않는다.
  const other = row({ university: '진주교육대학교', unit: '초등교육과', program_name: '수능(일반학생)', result_year: 2025, final_cut_70: 600, score_basis: '최종등록자 수능 환산점수(총점 800점)', note: '백분위 평균 70% 75.5' });
  assert.equal(findOne('진주교육대학교', [other]).found.length, 0);
});
// 아래 점수도 모두 가상이다.
const elem = (university, over) => row({ university, campus: null, unit: '초등교육학과', program_name: '수능(일반학생)', csat_group: 'na', ...over });
const MEAN = { score_basis: '수능 환산점수 평균·최저(최종등록자, 600점 만점)', note: '수시 이월 1명, 최종 모집 90명; 수능 환산점수(최종등록자) 평균 380.5 · 최저 370.2' };
test('춘천교대: 작년 평균·최저만 발표해 평균과 견주고 최저를 함께 적는다', () => {
  const now = elem('춘천교육대학교', MEAN); const before = elem('춘천교육대학교', { result_year: 2025, final_cut_70: 500, note: '백분위 70% 국어 75 수학 66 탐구1 72 탐구2 73 영어등급 3 한국사등급 2' });
  assert.deepEqual(meanCut(now), { mean: 380.5, lowest: 370.2 });
  assert.equal(meanCut({ ...now, score_basis: null }), null); assert.equal(meanCut({ ...now, final_cut_70: 400 }), null);
  const [item] = findOne('춘천교육대학교', [now, before]).found;
  // 118 + 112 + 영어 95 + 탐구 상위 1과목 57 + 한국사 9.6
  assert.deepEqual([item.how, item.mine, item.cut, item.lowest, item.kind, item.full, item.older], ['same', 391.6, 380.5, 370.2, '평균', 600, undefined]);
  assert.deepEqual(item.parts.map(([n, got, max]) => [n, got, Math.round(max)]), [['국어', 118, 200], ['수학', 112, 200], ['영어', 95, 100], ['탐구', 57, 100]]);
  const { compare } = toPick(item, '2027', '성적', std); const text = compare.lines.join(' ');
  assert.equal(compare.points.mean, true); assert.equal(compare.older, false); assert.match(text, /작년과 같은 계산 방식/); assert.match(text, /최저 370\.2점보다 21\.4점 높음/); assert.doesNotMatch(text, /재작년/);
});
test('서울교대: 작년 70% 컷이 들어오면 같은 산식의 점수로 견주고, 재작년 점수는 그대로 견주지 않는다', () => {
  const basis = '최종등록자 수능 환산점수'; const note = '백분위 평균 70% 81.5';
  const [now] = findOne('서울교육대학교', [elem('서울교육대학교', { final_cut_70: 570, score_basis: basis, note: '수능 환산점수(최종등록자) 평균 575 · 80% 컷 569' })]).found;
  assert.deepEqual([now.how, now.cut, now.full, now.kind], ['same', 570, 800, undefined]);
  const [old] = findOne('서울교육대학교', [elem('서울교육대학교', { score_basis: null, note: '성적 미공개' }), elem('서울교육대학교', { result_year: 2025, final_cut_70: 570, score_basis: basis, note })]).found;
  assert.deepEqual([old.how, old.older], ['average', 2025]);
});
