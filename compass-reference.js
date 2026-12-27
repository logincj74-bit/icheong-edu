// 합격나침반 "참고 위치" (순수 함수). 게시(원문 대조 완료)한 정시 입결만 쓴다.
// 작년 결과와 내 점수의 기준이 같을 때만 구간을 말하고, 아니면 "비교 불가"와 이유를 돌려준다.
// 합격 확률은 계산하지 않는다.

// 작년 합격선과의 거리를 그대로 부르는 이름. 합격 가능성으로 읽히는 '안정·적정' 같은 말은 쓰지 않는다.
// 구간은 원장 확정 전의 임시 기준. diff = 내 백분위 - 작년 최종등록자 70% 컷.
export const REFERENCE_BANDS = [
  { label: '여유', min: 4 },
  { label: '조금 높음', min: 1 },
  { label: '비슷', min: -2 },
  { label: '낮음', min: -Infinity },
];

// 내 점수와 같은 척도라고 확인한 (대학, 입결 기준, 전형)만 여기에 둔다.
const COMPARABLE = {
  전주대학교: {
    basis: '최종등록자 수능 백분위', program: '수능(일반학생전형)',
    warning: '계산 정의 미확인: 전주대 입결 원문에는 백분위의 반영 영역·탐구 과목 수·영어 포함 여부가 없어요. 같은 방식이라고 가정한 값이니 판정을 그대로 믿지 마세요.',
  },
};

export const normalizeUnit = (name) => String(name || '')
  .replace(/\s*\(.*\)\s*$/, '').replace(/\s*통합선발$/, '').replace(/\s/g, '');

export function matchResults(rows, university, unit) {
  const key = normalizeUnit(unit);
  return (Array.isArray(rows) ? rows : [])
    .filter((r) => r && r.state === 'published' && r.round === 'jeongsi'
      && r.university === university && normalizeUnit(r.unit) === key)
    .sort((a, b) => b.result_year - a.result_year || String(a.program_name).localeCompare(String(b.program_name), 'ko'));
}

export function referencePosition(rows, university, unit, calculation) {
  const matched = matchResults(rows, university, unit);
  const none = (reason) => ({ status: 'none', reason, rows: matched });
  if (!matched.length) return none('이 모집단위의 게시한 정시 입결이 없어요.');
  const rule = COMPARABLE[university];
  if (!rule) return none('작년 결과의 점수 기준이 이 계산 방식과 같다고 확인되지 않았어요.');
  if (calculation?.status !== 'ok' || !Number.isFinite(calculation.weightedPercentile)) return none('내 점수를 계산할 수 없어요.');
  const usable = matched.filter((r) => r.program_name === rule.program && r.score_basis === rule.basis
    && r.final_cut_70 != null && Number.isFinite(Number(r.final_cut_70)));
  if (!usable.length) return none('비교할 수 있는 70% 컷이 공개되지 않았어요.');
  const latest = usable[0];
  const mine = Math.round(calculation.weightedPercentile * 100) / 100;
  const diff = Math.round((mine - Number(latest.final_cut_70)) * 100) / 100;
  return {
    status: 'ok', rows: matched, mine, diff, latest,
    cut: Number(latest.final_cut_70),
    warning: rule.warning,
    years: new Set(usable.map((r) => r.result_year)).size,
    label: REFERENCE_BANDS.find((b) => diff >= b.min).label,
  };
}
