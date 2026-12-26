// 입결 카드에 쓸 값 고르기. 대학이 발표한 값만 그대로 보여 주고 계산하거나 추정하지 않는다.
const clean = (s) => s.replace(/^원문 지표: /, '').replace(/^원문은 /, '').trim();
const segments = (note) => String(note ?? '').split(/;\s*/).map((s) => s.trim()).filter(Boolean);
const SCORE = /평균|컷|cut|최저 ?\d|(논술|실기)점수/i;
// 지원자 성적, 충족률·경쟁률, 산출 방법 설명은 합격자의 성적이 아니다.
const NOT_SCORE = /^지원자(?!.*(입학생|등록자))|^\d단계 합격자 (평균 \d|교과등급)|충족|경쟁률|출처|총점란|미기재|비공개|미공개|반영\(|^학생부 등급 단순평균|^환산점수 만점|^백분위 \d+% 표준편차/;
export const gradeTexts = (note) => segments(note).filter((s) => /\d/.test(s) && SCORE.test(s) && !NOT_SCORE.test(s)).map(clean);
export const hiddenReason = (note) => segments(note).filter((s) => /미공개|비공개|미기재/.test(s)).map((s) => clean(s).replace(/^원문: /, ''))[0] || '';

// 합격선: 70% 컷 → 50% 컷만 있는 경우 → 대학이 발표한 평균 등(원문 문구 그대로) → 사유
export function cutFacts(x) {
  const basis = x.score_basis || '';
  if (x.final_cut_70 != null) return { label: '합격선 (70% 컷)', value: String(x.final_cut_70), basis, half: x.final_cut_50 };
  if (x.final_cut_50 != null) return { label: '합격선 (50% 컷만 공개)', value: String(x.final_cut_50), basis };
  const texts = gradeTexts(x.note);
  if (texts.length) return { label: '대학이 발표한 성적', texts };
  return { label: '합격선', none: hiddenReason(x.note) || '자료 없음' };
}
export const hasGrade = (x) => !cutFacts(x).none;

// 같은 대학 안에 캠퍼스가 둘 이상이면 카드마다 캠퍼스를 적는다. 줄이 많은 캠퍼스가 먼저다.
export function campusLabels(rows) {
  const count = new Map();
  for (const x of rows) { const c = (x.campus || '').trim(); count.set(c, (count.get(c) || 0) + 1); }
  if (count.size < 2) return { list: [], of: () => '' };
  const of = (x) => (x.campus || '').trim() || '캠퍼스 구분 없음';
  return { list: [...count].sort((a, b) => b[1] - a[1]).map(([c, n]) => [c || '캠퍼스 구분 없음', n]), of };
}
export function sortResults(rows) {
  const { list, of } = campusLabels(rows), order = new Map(list.map(([c], i) => [c, i]));
  return [...rows].sort((a, b) => (order.get(of(a)) ?? 0) - (order.get(of(b)) ?? 0)
    || Number(hasGrade(b)) - Number(hasGrade(a))
    || String(a.program_name).localeCompare(String(b.program_name), 'ko') || String(a.unit).localeCompare(String(b.unit), 'ko'));
}
