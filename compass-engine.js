// 합격나침반 산식 엔진 (순수 함수, 네트워크/DB 접근 없음)
// 규칙은 compass-rules.js의 구조화 데이터로만 주입받는다.
// 원문에서 확인되지 않은 값은 규칙에 넣지 않으며, 입력이 부족하면 계산을 보류한다.
// 합격 확률·지원 구간은 이 엔진이 산출하지 않는다.

const AREA_LABEL = { korean: '국어', math: '수학', english: '영어', inquiry: '탐구' };

function isPercentile(v) { return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100; }
function isGrade(v) { return Number.isInteger(v) && v >= 1 && v <= 9; }

export function roundHalfUp(value, decimals) {
  if (decimals == null) return value;
  const f = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * f) / f;
}

// scores: { korean:{percentile}, math:{percentile}, english:{grade},
//           history:{grade}, inquiry:[{name,type:'social'|'science'|'vocational',percentile}] }
export function calculateCompass(scores, rule) {
  const reasons = [];
  const components = [];
  const bonuses = [];
  if (!rule || rule.status !== 'confirmed') {
    return { status: 'hold', reasons: ['환산 규칙이 원문으로 확인되지 않았습니다.'], components, bonuses, total: null };
  }
  const s = scores || {};

  const areaValue = (area) => {
    if (area === 'english') {
      const g = s.english?.grade;
      if (!isGrade(g)) { reasons.push('영어 등급(1~9)이 필요합니다.'); return null; }
      const converted = rule.englishGradeTable?.[g];
      if (converted == null) { reasons.push('영어 등급 환산표가 규칙에 없습니다.'); return null; }
      return { input: `${g}등급`, converted };
    }
    const p = s[area]?.percentile;
    if (!isPercentile(p)) { reasons.push(`${AREA_LABEL[area]} 백분위(0~100)가 필요합니다.`); return null; }
    return { input: `백분위 ${p}`, converted: p };
  };

  const inquiryValue = () => {
    const spec = rule.inquiry || {};
    const list = Array.isArray(s.inquiry) ? s.inquiry : [];
    const allowed = list.filter((x) => x && spec.allowedTypes?.includes(x.type) && isPercentile(x.percentile));
    const excluded = list.filter((x) => x && !spec.allowedTypes?.includes(x.type));
    if (excluded.length) bonuses.push({ label: '반영 제외 탐구', points: 0, note: excluded.map((x) => x.name || x.type).join(', ') + ' — 규칙상 미반영' });
    const need = spec.requiredCount ?? 1;
    if (allowed.length < need) {
      reasons.push(`반영 가능한 탐구 과목이 ${need}개 필요합니다. (현재 ${allowed.length}개)`);
      return null;
    }
    const sorted = [...allowed].sort((a, b) => b.percentile - a.percentile);
    const used = spec.mode === 'top' ? sorted.slice(0, spec.topCount ?? 1) : sorted.slice(0, need);
    const value = spec.mode === 'top' ? used[0].percentile
      : used.reduce((sum, x) => sum + x.percentile, 0) / used.length;
    return { input: used.map((x) => `${x.name || x.type} ${x.percentile}`).join(' · '), converted: value, used };
  };

  const addComponent = (area, weight, value) => {
    if (!value) return;
    components.push({
      area, label: AREA_LABEL[area], input: value.input,
      converted: value.converted, weight,
      points: value.converted * weight,
    });
  };

  if (rule.kind === 'weighted') {
    for (const area of ['korean', 'math', 'english']) addComponent(area, rule.weights[area], areaValue(area));
    addComponent('inquiry', rule.weights.inquiry, inquiryValue());
  } else if (rule.kind === 'topN') {
    const core = rule.coreAreas.map((area) => ({ area, value: areaValue(area) })).filter((x) => x.value);
    if (core.length === rule.coreAreas.length) {
      let picked;
      if (rule.requiredArea) {
        const required = core.find((x) => x.area === rule.requiredArea);
        const rest = core.filter((x) => x.area !== rule.requiredArea)
          .sort((a, b) => b.value.converted - a.value.converted).slice(0, rule.topCount - 1);
        picked = [required, ...rest];
      } else {
        picked = [...core].sort((a, b) => b.value.converted - a.value.converted).slice(0, rule.topCount);
      }
      for (const { area, value } of picked) addComponent(area, rule.coreWeight, value);
      const dropped = core.filter((x) => !picked.includes(x));
      if (dropped.length) bonuses.push({ label: '반영 제외 영역', points: 0, note: dropped.map((x) => AREA_LABEL[x.area]).join(', ') + ' — 상위 영역 선택 규칙' });
    }
    addComponent('inquiry', rule.inquiryWeight, inquiryValue());
  } else {
    reasons.push('지원하지 않는 규칙 형식입니다.');
  }

  // 한국사 가산점 (규칙에 표가 있을 때만)
  if (rule.historyBonusTable) {
    const g = s.history?.grade;
    if (!isGrade(g)) reasons.push('한국사 등급(1~9)이 필요합니다. (필수 응시·가산점)');
    else if (rule.historyBonusTable[g] == null) reasons.push('한국사 가산점 표에 해당 등급이 없습니다.');
    else bonuses.push({ label: `한국사 ${g}등급 가산점`, points: rule.historyBonusTable[g] });
  }

  if (reasons.length) return { status: 'hold', reasons, components, bonuses, total: null };

  const weighted = components.reduce((sum, c) => sum + c.points, 0);
  const bonusPoints = bonuses.reduce((sum, b) => sum + b.points, 0);
  const scale = rule.scale || { base: 0, multiplier: 1, label: '가중 백분위' };
  const rawTotal = scale.base + weighted * scale.multiplier + bonusPoints;
  return {
    status: 'ok',
    reasons: [],
    components,
    bonuses,
    weightedPercentile: weighted,
    total: roundHalfUp(rawTotal, rule.roundingDecimals ?? null),
    rawTotal,
    scaleLabel: scale.label,
    notes: rule.notes || [],
  };
}
