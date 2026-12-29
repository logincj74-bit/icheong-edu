// 합격나침반 산식 엔진 (순수 함수, 네트워크/DB 접근 없음)
// 규칙은 compass-rules.js의 구조화 데이터로만 주입받는다.
// 원문에서 확인되지 않은 값은 규칙에 넣지 않으며, 입력이 부족하면 계산을 보류한다.
// 합격 확률·지원 구간은 이 엔진이 산출하지 않는다.

const AREA_LABEL = { korean: '국어', math: '수학', english: '영어', inquiry: '탐구', inquirySocial: '사회탐구', inquiryScience: '과학탐구' };

function isPercentile(v) { return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100; }
function isGrade(v) { return Number.isInteger(v) && v >= 1 && v <= 9; }

export function roundHalfUp(value, decimals) {
  if (decimals == null) return value;
  const f = 10 ** decimals;
  // 617.07325처럼 딱 중간인 값이 컴퓨터 소수 오차로 내려가지 않게 아주 작은 값을 더한다.
  return Math.round(value * f + 1e-6) / f;
}

// 과탐 과목 이름은 '물리학Ⅰ'처럼 분야와 Ⅰ·Ⅱ를 붙여 쓴다.
function scienceComboProblem(list, combo) {
  if (list.some((x) => !x.subject)) return '탐구 1·2의 과학 과목을 골라 주세요.';
  const [a, b] = list.map((x) => ({ field: x.subject.slice(0, -1), level: x.subject.slice(-1) }));
  if (a.field === b.field && a.level === b.level) return '탐구 1과 탐구 2는 서로 다른 과목이어야 해요.';
  if (combo.differentField && a.field === b.field) return '이 학과는 과탐 Ⅰ과 Ⅱ를 함께 볼 때 서로 다른 분야여야 해요.';
  if (combo.oneOf && ![a, b].some((x) => combo.oneOf.includes(x.field))) return `이 학과는 과탐에서 ${combo.oneOf.join('이나 ')}을 1과목 이상 봐야 지원할 수 있어요.`;
  return null;
}

// scores: { korean:{percentile}, math:{percentile}, english:{grade},
//           history:{grade}, inquiry:[{name,type:'social'|'science'|'vocational',percentile}] }
export function calculateCompass(scores, rule) {
  // 산식이 둘인 대학(A·B 중 높은 점수): 각각 계산해 높은 쪽을 쓴다.
  if (rule?.variants) {
    const { variants, ...base } = rule;
    const results = variants.map((v) => ({ v, r: calculateCompass(scores, { ...base, ...v }) }));
    if (results.some((x) => x.r.status !== 'ok')) return results.find((x) => x.r.status !== 'ok').r;
    const best = results.reduce((a, b) => (b.r.rawTotal > a.r.rawTotal ? b : a));
    const note = results.map((x) => `${x.v.label} ${roundHalfUp(x.r.rawTotal, 3)}점`).join(', ');
    return { ...best.r, bonuses: [...best.r.bonuses, { label: `${best.v.label}으로 계산`, points: 0, note: `${note} 중 높은 점수` }] };
  }
  // scienceFirst: 미적분·기하와 과탐 2과목 조건을 채우면 그 기준으로, 아니면 기본 기준으로 계산하는 학과
  if (rule?.scienceFirst) {
    const { scienceFirst, ...base } = rule;
    const list = scores?.inquiry || [];
    const fits = scienceFirst.mathTypes.includes(scores?.math?.type) && list.length === 2 && list.every((x) => x?.type === 'science')
      && (list.some((x) => !x.subject) || !scienceComboProblem(list, scienceFirst.scienceCombo));
    return calculateCompass(scores, fits ? { ...base, secondLanguageTable: null, ...scienceFirst } : base);
  }
  const reasons = [];
  const components = [];
  const bonuses = [];
  let pending = false;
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

  } else if (rule.kind === 'points') {
    // 배점 방식: 영역별 만점(maxPoints)과 활용지표(metric)로 반영점수를 구한다.
    // 표준점수 세부 산출식이 원문에 없는 규칙(formulaMissing)은 총점을 추정하지 않고 보류한다.
    const totalMax = rule.pointAreas.reduce((sum, a) => sum + a.maxPoints, 0);
    const isStandard = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 300;
    for (const spec of rule.pointAreas) {
      const label = spec.label || AREA_LABEL[spec.area];
      let input = null; let converted = null; let points = null;
      if (spec.metric === 'englishPoints' || spec.metric === 'englishDeduction') {
        const g = s.english?.grade;
        if (!isGrade(g)) reasons.push('영어 등급(1~9)이 필요합니다.');
        else if (rule.englishGradeTable?.[g] == null) reasons.push('영어 등급 환산표가 규칙에 없습니다.');
        else { input = `${g}등급`; converted = rule.englishGradeTable[g]; points = converted; }
      } else if (spec.metric === 'englishDivisor') {
        const g = s.english?.grade;
        if (!isGrade(g)) reasons.push('영어 등급(1~9)이 필요합니다.');
        else if (rule.englishGradeTable?.[g] == null) reasons.push('영어 등급 환산표가 규칙에 없습니다.');
        else { input = `${g}등급`; converted = rule.englishGradeTable[g]; points = (converted / spec.divisor) * spec.maxPoints; }
      } else if (spec.metric === 'englishGradeScore') {
        const g = s.english?.grade;
        if (!isGrade(g)) reasons.push('영어 등급(1~9)이 필요합니다.');
        else if (rule.englishGradeTable?.[g] == null) reasons.push('영어 등급점수 표가 규칙에 없습니다.');
        else { input = `${g}등급 (등급점수 ${rule.englishGradeTable[g]})`; converted = rule.englishGradeTable[g]; points = spec.base + (converted * spec.real) / 10; }
      } else if (spec.area.startsWith('inquiry')) {
        const isplit = spec.inquiry || {};
        const list = Array.isArray(s.inquiry) ? s.inquiry : [];
        const field = spec.metric === 'percentile' ? 'percentile' : 'standard';
        const valid = (x) => field === 'percentile' ? isPercentile(x.percentile) : isStandard(x.standard);
        const allowed = list.filter((x) => x && isplit.allowedTypes?.includes(x.type) && valid(x));
        const excluded = list.filter((x) => x && !isplit.allowedTypes?.includes(x.type));
        if (excluded.length && spec.area === 'inquiry') bonuses.push({ label: '반영 제외 탐구', points: 0, note: excluded.map((x) => x.name || x.type).join(', ') + ' — 규칙상 미반영' });
        const need = isplit.requiredCount ?? 1;
        if (allowed.length < need) {
          reasons.push(`${label} 반영 가능한 과목이 ${need}개 필요합니다. (현재 ${allowed.length}개)`);
        } else {
          const sorted = [...allowed].sort((a, b) => b[field] - a[field]);
          const used = isplit.mode === 'top' ? sorted.slice(0, isplit.topCount ?? 1) : sorted.slice(0, need);
          converted = isplit.mode === 'top' ? used[0][field] : used.reduce((sum, x) => sum + x[field], 0) / used.length;
          input = used.map((x) => `${x.name || x.type} ${field === 'percentile' ? '백분위' : '표준점수'} ${x[field]}`).join(' · ');
          if (spec.metric === 'percentile') points = (converted / 100) * spec.maxPoints;
          else if (spec.metric === 'standardDivisor') points = (converted / spec.divisor) * spec.maxPoints;
          else if (spec.metric === 'standardRatio') {
            const maxStd = used[0].maxStandard;
            if (!isStandard(maxStd) || maxStd <= 0) reasons.push(`${label} 최고 표준점수 입력이 필요합니다. (산출식 분모, 정의는 원문에 없음 확정)`);
            else points = spec.base + (converted / maxStd) * spec.real;
          }
        }
      } else {
        const field = spec.metric === 'percentile' ? 'percentile' : 'standard';
        const v = s[spec.area]?.[field];
        const ok = field === 'percentile' ? isPercentile(v) : isStandard(v);
        if (!ok) reasons.push(`${label} ${field === 'percentile' ? '백분위(0~100)' : '표준점수'}가 필요합니다.`);
        else {
          input = `${field === 'percentile' ? '백분위' : '표준점수'} ${v}`; converted = v;
          if (spec.metric === 'percentile') points = (v / 100) * spec.maxPoints;
          else if (spec.metric === 'standardDivisor') points = (v / spec.divisor) * spec.maxPoints;
          else if (spec.metric === 'standardRatio') {
            const maxStd = s[spec.area]?.maxStandard;
            if (!isStandard(maxStd) || maxStd <= 0) reasons.push(`${label} 최고 표준점수 입력이 필요합니다. (산출식 분모, 정의는 원문에 없음 확정)`);
            else points = spec.base + (v / maxStd) * spec.real;
          }
        }
      }
      if (spec.formulaMissing) {
        reasons.push(`${label} 표준점수→반영점수 세부 산출식이 시행계획 원문에 없음이 확정돼 총점을 계산할 수 없습니다. (모집요강 확인 전 보류)`);
        points = null;
      }
      components.push({ area: spec.area, label, input: input || '입력 없음', converted, weight: totalMax ? spec.maxPoints / totalMax : 0, maxPoints: spec.maxPoints, points });
    }
  } else if (rule.kind === 'ranked') {
    // 반영비율 방식: 고정 비율(fixed)과 '우수한 영역 순' 비율(ranked)을 함께 쓴다.
    // metric이 'ratio'면 표준점수 ÷ 최고점 × 100, 아니면 백분위를 쓴다.
    const ratio = rule.metric === 'ratio';
    const isStd = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 300;
    const scoreOf = (x, label) => {
      if (!ratio) return isPercentile(x?.percentile) ? { input: `백분위 ${x.percentile}`, converted: x.percentile } : (reasons.push(`${label} 백분위(0~100)가 필요합니다.`), null);
      if (!isStd(x?.standard)) { reasons.push(`${label} 표준점수가 필요합니다.`); return null; }
      if (!isStd(x?.maxStandard)) { reasons.push(`${label} 최고 표준점수 입력이 필요합니다.`); return null; }
      if (x.standard > x.maxStandard) { reasons.push(`${label} 표준점수가 최고점보다 높습니다.`); return null; }
      return { input: `표준점수 ${x.standard}/${x.maxStandard}`, converted: (x.standard / x.maxStandard) * 100 };
    };
    const valueOf = (area) => {
      if (area === 'english') return areaValue(area);
      if (!area.startsWith('inquiry')) return scoreOf(s[area], AREA_LABEL[area]);
      const types = area === 'inquirySocial' ? ['social'] : area === 'inquiryScience' ? ['science'] : rule.inquiryTypes || ['social', 'science'];
      const list = (Array.isArray(s.inquiry) ? s.inquiry : []).filter((x) => x && types.includes(x.type));
      if (!list.length) { reasons.push(`${AREA_LABEL[area]} 반영 가능한 과목이 필요합니다.`); return null; }
      const values = list.map((x) => {
        const v = scoreOf(x, x.name || AREA_LABEL[area]);
        const extra = rule.inquiryBonus?.[x.type];
        return v && { input: `${x.name || x.type} ${v.input}${extra ? ` (가산 ${roundHalfUp((extra - 1) * 100, 1)}%)` : ''}`, converted: v.converted * (extra || 1) };
      });
      if (values.some((v) => !v)) return null;
      return values.sort((a, b) => b.converted - a.converted)[0];
    };
    for (const [area, weight] of Object.entries(rule.fixed || {})) addComponent(area, weight, valueOf(area));
    for (const group of rule.ranked || []) {
      const values = group.areas.map((area) => ({ area, value: valueOf(area) }));
      if (values.some((x) => !x.value)) continue;
      values.sort((a, b) => b.value.converted - a.value.converted);
      group.weights.forEach((weight, i) => addComponent(values[i].area, weight, values[i].value));
      const dropped = values.slice(group.weights.length);
      if (dropped.length) bonuses.push({ label: '반영 제외 영역', points: 0, note: dropped.map((x) => AREA_LABEL[x.area]).join(', ') + ' — 우수한 영역 선택 규칙' });
    }
  } else if (rule.kind === 'standardSum') {
    // 2027 수능 방식: 표준점수 × 가중점수 ÷ 배점(국어·수학 200, 탐구 100). 탐구는 백분위를 대학 변환표로 바꾼다.
    const labels = { calculus: '미적분', geometry: '기하' };
    if (rule.mathTypes && !rule.mathTypes.includes(s.math?.type)) reasons.push(`이 학과는 수학에서 ${rule.mathTypes.map((t) => labels[t]).join('이나 ')}를 봐야 지원할 수 있어요.`);
    for (const area of ['korean', 'math']) {
      const weight = rule.ratio[area] / 100;
      if (!weight) continue;
      const v = s[area]?.standard;
      if (typeof v !== 'number' || !(v >= 0 && v <= 200)) { reasons.push(`${AREA_LABEL[area]} 표준점수(0~200)가 필요합니다.`); continue; }
      components.push({ area, label: AREA_LABEL[area], input: `표준점수 ${v}`, converted: v, weight, points: (v * rule.full * weight) / 200 });
    }
    const list = Array.isArray(s.inquiry) ? s.inquiry : [];
    const usable = list.filter((x) => x && rule.inquiryTypes.includes(x.type));
    if (usable.length < rule.inquiryCount) {
      reasons.push(rule.inquiryTypes.length === 1 ? `이 학과는 과학탐구 ${rule.inquiryCount}과목을 봐야 지원할 수 있어요.` : `사회탐구나 과학탐구 ${rule.inquiryCount}과목이 필요해요. (직업탐구는 반영하지 않아요)`);
    } else if (usable.some((x) => rule.inquiryTable[x.type][x.percentile] == null)) {
      reasons.push('탐구 백분위는 0~100 사이의 정수로 넣어 주세요.');
    } else {
      const used = usable.slice(0, rule.inquiryCount).map((x) => ({ ...x, value: rule.inquiryTable[x.type][x.percentile] * (rule.inquiryBonus?.[x.type] || 1) }));
      const converted = used.reduce((sum, x) => sum + x.value, 0) / used.length;
      const weight = rule.ratio.inquiry / 100;
      const extra = (x) => (rule.inquiryBonus?.[x.type] ? ` (가산 ${roundHalfUp((rule.inquiryBonus[x.type] - 1) * 100, 1)}%)` : '');
      components.push({ area: 'inquiry', label: '탐구', input: used.map((x) => `${x.name || x.type} 백분위 ${x.percentile}${extra(x)}`).join(' · '), converted, weight, points: (converted * rule.full * weight) / 100 });
    }
    for (const [area, label, table] of [['english', '영어', rule.englishGradeTable], ['history', '한국사', rule.historyGradeTable]]) {
      const g = s[area]?.grade;
      if (!isGrade(g)) reasons.push(`${label} 등급(1~9)이 필요합니다.`);
      else bonuses.push({ label: `${label} ${g}등급 가산점`, points: table[g] * rule.gradeFactor });
    }
  } else if (rule.kind === 'areaSum') {
    // 2027 수능 방식(대학별): 영역마다 활용지표(metric)와 곱하는 수(factor)를 두고 더한다.
    // metric: percentile 백분위 / standard 표준점수 / mix 0.5×(표준점수+백분위) / ratio 기본점수+취득÷전국 최고×실질점수 / table 백분위→변환표준점수
    const mathNames = { calculus: '미적분', geometry: '기하', probability: '확률과통계' };
    let usedInquiry = [];
    const isStandard = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 200;
    // gradeLimit: 이 등급 안에 들어야 지원할 수 있는 수능최저(교대의 영어·한국사)
    for (const [area, limit] of Object.entries(rule.gradeLimit || {})) {
      const g = s[area]?.grade;
      if (!isGrade(g)) reasons.push(`${AREA_LABEL[area] || '한국사'} 등급(1~9)이 필요합니다.`);
      else if (g > limit) reasons.push(`이 학과는 ${AREA_LABEL[area] || '한국사'} ${limit}등급 안에 들어야 해요(수능최저).`);
    }
    if (rule.mathTypes && !rule.mathTypes.includes(s.math?.type)) reasons.push(`이 학과는 수학에서 ${rule.mathTypes.map((t) => mathNames[t]).join('이나 ')}를 봐야 지원할 수 있어요.`);
    const read = (x, metric, label) => {
      const needP = metric === 'percentile' || metric === 'mix' || metric === 'table';
      const needS = metric !== 'percentile' && metric !== 'table';
      if (needP && !isPercentile(x?.percentile)) { reasons.push(`${label} 백분위(0~100)가 필요합니다.`); return null; }
      if (needS && !isStandard(x?.standard)) { reasons.push(`${label} 표준점수(0~200)가 필요합니다.`); return null; }
      // topStandard: 공식 자료에 나온 그해 국어·수학 전국 최고 표준점수
      if (needS && rule.topStandard && x.standard > rule.topStandard) { reasons.push(`${label} 표준점수가 전국 최고점(${rule.topStandard}점)보다 높습니다.`); return null; }
      if (metric === 'ratio') {
        if (!isStandard(x.maxStandard) || x.maxStandard <= 0) { reasons.push(`${label} 전국 최고 표준점수가 필요합니다.`); return null; }
        if (x.standard > x.maxStandard) { reasons.push(`${label} 표준점수가 전국 최고점보다 높습니다.`); return null; }
      }
      if (metric === 'table') {
        // 사탐·과탐 공통 표(배열) 또는 과목 종류별 표({ social, science, vocational })
        const converted = (rule.inquiryTable[x.type] || rule.inquiryTable)[x.percentile];
        if (converted == null) { reasons.push('탐구 백분위는 0~100 사이의 정수로 넣어 주세요.'); return null; }
        // inquiryMax: 변환표준점수를 그 표의 최고점으로 나누는 대학(공통이면 숫자, 과목 종류별이면 객체)
        const top = rule.inquiryMax?.[x.type] ?? rule.inquiryMax;
        return { input: `백분위 ${x.percentile} → 변환표준점수 ${converted}${top ? `/${top}` : ''}`, value: converted, max: top };
      }
      const input = [needS && `표준점수 ${x.standard}${metric === 'ratio' ? `/${x.maxStandard}` : ''}`, needP && `백분위 ${x.percentile}`].filter(Boolean).join('·');
      // areaBase: 과목마다 기본점수를 깔고 백분위에 정해진 수를 곱해 더하는 대학(예수대 600 + 4×백분위)
      return { input, value: metric === 'percentile' ? (rule.areaBase ? rule.areaBase.base + rule.areaBase.per * x.percentile : x.percentile) : metric === 'mix' ? 0.5 * (x.standard + x.percentile) : x.standard, max: x.maxStandard };
    };
    // areaCap: 가산점을 더한 영역 점수가 이 값을 넘으면 이 값으로 본다.
    // bonusDecimals: 가산점을 곱한 값을 먼저 그 자리에서 반올림하는 대학
    const bonusRound = (v) => (rule.bonusDecimals == null ? v : roundHalfUp(v, rule.bonusDecimals));
    const finish = (area, spec, input, full, max, value = rule.areaCap ? Math.min(full, rule.areaCap) : full) => ({
      area, label: AREA_LABEL[area], input, converted: value, weight: spec.share,
      // ratioDecimals: 표준점수 ÷ 최고점 × 100을 먼저 반올림하는 대학
      points: spec.metric !== 'ratio' ? value * spec.factor : spec.base + (rule.ratioDecimals == null ? value / max : roundHalfUp((value / max) * 100, rule.ratioDecimals) / 100) * spec.real,
    });
    const valueOf = (area) => {
      const spec = rule.areas[area];
      if (area === 'english') {
        const g = s.english?.grade;
        if (!isGrade(g)) { reasons.push('영어 등급(1~9)이 필요합니다.'); return null; }
        return finish(area, spec, `${g}등급`, rule.englishGradeTable[g], 10);
      }
      if (area !== 'inquiry') {
        const v = read(s[area], spec.metric, AREA_LABEL[area]);
        // 미적분·기하를 본 학생의 수학 점수에 비율로 더하는 대학
        const extra = area === 'math' && (rule.mathMultiplierAny || (rule.mathMultiplierTypes || ['calculus', 'geometry']).includes(s.math?.type)) ? rule.mathMultiplier : null;
        return v && finish(area, spec, extra ? `${v.input} (가산 ${roundHalfUp((extra - 1) * 100, 1)}%)` : v.input, bonusRound(v.value * (extra || 1)), v.max);
      }
      const list = (Array.isArray(s.inquiry) ? s.inquiry : []).filter((x) => x && rule.inquiryTypes.includes(x.type));
      if (list.length < rule.inquiryCount) {
        const names = { social: '사회탐구', science: '과학탐구', vocational: '직업탐구' };
        reasons.push(`이 학과는 ${rule.inquiryTypes.map((t) => names[t]).join('·')} 중 ${rule.inquiryCount}과목이 필요해요.`);
        return null;
      }
      if (rule.needSocial && !list.some((x) => x.type === 'social')) { reasons.push('이 학과는 사회탐구를 1과목 이상 봐야 해요.'); return null; }
      if (rule.needScience && !list.some((x) => x.type === 'science')) { reasons.push('이 학과는 과학탐구를 1과목 이상 봐야 해요.'); return null; }
      // scienceNeed: 이 가운데 한 과목은 꼭 봐야 지원할 수 있는 대학. 과목을 고르지 않았으면 막지 않고 알려 준다.
      if (rule.scienceNeed && list.every((x) => x.subject) && !list.some((x) => rule.scienceNeed.includes(x.subject))) { reasons.push(`이 학과는 ${rule.scienceNeed.join(rule.scienceNeed.length > 2 ? '·' : '이나 ')} 중 한 과목을 꼭 봐야 해요.`); return null; }
      if (rule.scienceCombo) {
        const problem = scienceComboProblem(list, rule.scienceCombo);
        if (problem) { reasons.push(problem); return null; }
      }
      const values = list.map((x) => {
        const v = read(x, spec.metric, x.name || '탐구');
        // bothScience: 과탐만 2과목 본 학생에게만 더한다.
        const extra = rule.inquiryBonus?.[x.type]
          // bothScienceBy: 정해진 과목(화학Ⅱ 등)이 하나라도 있으면 두 과목 모두에 더 높은 비율을 쓰는 대학
          || (rule.bothScienceBy && list.every((y) => y.type === 'science') && list.some((y) => rule.bothScienceBy.subjects.includes(y.subject)) ? rule.bothScienceBy.factor : null)
          || (rule.bothScience && list.every((y) => y.type === 'science') ? rule.bothScience : null)
          || (rule.bothSocial && list.every((y) => y.type === 'social') ? rule.bothSocial : null)
          // subjectBonus: 정해진 과목(화학Ⅱ·생명과학Ⅱ)에만 더하는 대학
          || (rule.subjectBonus?.subjects.includes(x.subject) ? rule.subjectBonus.factor : null)
          // scienceTwoBonus: 과탐 Ⅱ를 본 과목에만 더하는 대학
          || (rule.scienceTwoBonus && String(x.subject).endsWith('Ⅱ') ? rule.scienceTwoBonus : null);
        // inquiryAdd: 과목마다 정해진 점수를 더하는 대학
        // scienceTwoAdd: 과탐 Ⅱ를 본 과목마다 정해진 점수를 더하는 대학
        const add = rule.inquiryAdd?.[x.type] || (rule.scienceTwoAdd && String(x.subject).endsWith('Ⅱ') ? rule.scienceTwoAdd : 0);
        return v && { ...v, type: x.type, percentile: x.percentile, raw: v.value, value: bonusRound(v.value * (extra || 1)) + add, input: `${x.name || x.type} ${v.input}${add ? ` (+${add}점)` : ''}${extra ? ` (가산 ${roundHalfUp((extra - 1) * 100, 1)}%)` : ''}` };
      });
      if (values.some((v) => !v)) return null;
      // pickRaw: 가산 전 점수로 높은 과목을 고른 뒤 가산한다.
      const used = values.sort((x, y) => (rule.pickRaw && y.raw - x.raw) || y.value - x.value).slice(0, rule.inquiryCount);
      // inquiryWeights: 높은 과목부터 다른 비중을 준다. (예: 1.2, 0.8)
      if (rule.inquiryWeights) used.forEach((v, i) => { v.value *= rule.inquiryWeights[i]; v.input += ` ×${rule.inquiryWeights[i]}`; });
      usedInquiry = used;
      if ((spec.metric === 'ratio' && rule.inquiryRatioEach) || rule.inquiryMax) {
        // inquiryRoundAverage: 두 과목 평균을 먼저 그 자리에서 반올림한 뒤 표 최고점으로 나누는 대학
        const each = rule.inquiryRoundAverage ? roundHalfUp(used.reduce((n, v) => n + v.value, 0) / used.length, rule.inquiryRoundAverage) / used[0].max
          : used.reduce((n, v) => n + v.value / v.max, 0) / used.length;
        const c = { ...finish(area, spec, used.map((v) => v.input).join(' · '), each, 1), converted: each * 100, points: (spec.base || 0) + each * spec.real };
        // truncateEach: 과목마다 배점을 나눠 계산하고 그 자리에서 버림한 뒤 더한다.
        if (rule.truncateEach) c.points = used.reduce((n, v) => n + Math.floor((v.value / v.max) * (spec.real / used.length) * 10 ** rule.truncateEach + 1e-6), 0) / 10 ** rule.truncateEach;
        return c;
      }
      // inquiryEach: 높은 과목부터 비중을 달리하고, 과목마다 배점을 곱해 반올림한 뒤 더한다. (예: 0.7, 0.3)
      if (rule.inquiryEach) {
        const c = finish(area, spec, used.map((v, i) => `${v.input} ×${rule.inquiryEach[i]}`).join(' · '), used.reduce((n, v, i) => n + v.value * rule.inquiryEach[i], 0));
        return { ...c, points: used.reduce((n, v, i) => n + roundHalfUp(v.value * rule.inquiryEach[i] * spec.factor, 2), 0) };
      }
      const sum = (key) => used.reduce((n, v) => n + v[key], 0);
      // inquiryCap: 가산을 더한 변환표준점수 합이 최고점의 2배를 넘지 않게 한다.
      if (rule.inquiryCap && sum('value') > rule.inquiryCap) return finish(area, spec, `${used.map((v) => v.input).join(' · ')} (탐구 만점으로 계산)`, rule.inquiryCap);
      return finish(area, spec, used.map((v) => v.input).join(' · '), sum('value') / (rule.inquiryAverage ? used.length : 1), sum('max'));
    };
    const found = Object.fromEntries(Object.keys(rule.areas).map((area) => [area, valueOf(area)]));
    if (Object.values(found).every(Boolean)) {
      for (const group of rule.order || []) {
        // 우수한 영역 순으로 정해진 비율을 준다.
        const sorted = group.areas.map((area) => found[area]).sort((x, y) => y.converted - x.converted);
        sorted.forEach((c, i) => { c.weight = group.shares[i]; c.points = c.converted * group.shares[i] * (group.per || 1); });
      }
      if (rule.roundEach) for (const c of Object.values(found)) c.points = roundHalfUp(c.points, rule.roundEach);
      if (rule.truncate) for (const c of Object.values(found)) c.points = Math.floor(c.points * 10 ** rule.truncate + 1e-6) / 10 ** rule.truncate;
      let picked = Object.values(found);
      if (rule.pick) {
        // 우수한 영역만 반영하는 대학: 필수 영역을 먼저 넣고 나머지는 높은 순서로 채운다.
        const rest = rule.pick.areas.filter((area) => area !== rule.pick.required).map((area) => found[area]).sort((x, y) => y.points - x.points);
        const chosen = [...(rule.pick.required ? [found[rule.pick.required]] : []), ...rest].slice(0, rule.pick.count);
        const dropped = picked.filter((c) => rule.pick.areas.includes(c.area) && !chosen.includes(c));
        picked = [...chosen, ...picked.filter((c) => !rule.pick.areas.includes(c.area))];
        bonuses.push({ label: '반영 제외 영역', points: 0, note: `${dropped.map((c) => c.label).join(', ')} — 우수한 영역 선택 규칙` });
      }
      components.push(...picked);
      if (rule.mathBonus && ['calculus', 'geometry'].includes(s.math?.type)) bonuses.push({ label: `수학 ${mathNames[s.math.type]} 가산점`, points: s.math.percentile * rule.mathBonus });
      // flatBonus: 미적분·기하와 과탐 과목마다 정해진 점수를 총점에 더하는 대학
      if (rule.flatBonus) {
        if (['calculus', 'geometry'].includes(s.math?.type)) bonuses.push({ label: `수학 ${mathNames[s.math.type]} 가산점`, points: rule.flatBonus.math });
        const count = usedInquiry.filter((x) => x.type === 'science').length;
        if (count) bonuses.push({ label: `과학탐구 ${count}과목 가산점`, points: count * rule.flatBonus.science });
      }
      if (rule.topScienceBonus) {
        const best = Math.max(0, ...s.inquiry.filter((x) => x.type === 'science').map((x) => x.percentile));
        if (best) bonuses.push({ label: '과학탐구 높은 1과목 가산점', points: best * rule.topScienceBonus });
      }
      if (rule.scienceBonus) {
        const count = Math.min(2, s.inquiry.filter((x) => x.type === 'science').length);
        // scienceBonusEach: 과목마다 가산점을 구해 그 자리에서 버린 뒤 더하는 대학
        const cut = 10 ** (rule.scienceBonusEach || 0);
        const each = rule.scienceBonusEach && usedInquiry.reduce((n, v) => n + Math.floor(v.raw * rule.scienceBonus[count] * cut + 1e-6), 0) / cut;
        if (count && rule.scienceBonus[count]) bonuses.push({ label: `과학탐구 ${count}과목 가산점`, points: rule.scienceBonusEach ? each : found.inquiry.converted * rule.scienceBonus[count] });
      }
      // 취득한 표준점수·백분위의 일정 비율을 총점에 더하는 대학
      if (rule.mathStandardBonus && ['calculus', 'geometry'].includes(s.math?.type)) bonuses.push({ label: `수학 ${mathNames[s.math.type]} 가산점`, points: s.math.standard * rule.mathStandardBonus });
      if (rule.inquiryPercentileBonus) {
        const target = usedInquiry.filter((x) => rule.inquiryPercentileBonus[x.type]);
        if (target.length) bonuses.push({ label: `탐구 ${target.length}과목 가산점`, points: target.reduce((n, x) => n + x.percentile * rule.inquiryPercentileBonus[x.type], 0) });
      }
      // scienceLevelBonus: 과탐 Ⅱ를 본 과목 수에 따라 정해진 점수를 더하는 대학
      if (rule.scienceLevelBonus) {
        const count = s.inquiry.filter((x) => String(x.subject).endsWith('Ⅱ')).length;
        bonuses.push({ label: '과학탐구 조정점수', points: rule.scienceLevelBonus[count], note: ['Ⅰ+Ⅰ', 'Ⅰ+Ⅱ', 'Ⅱ+Ⅱ'][count] });
      }
      if ((rule.scienceTwoBonus || rule.scienceTwoAdd) && s.inquiry.some((x) => x.type === 'science' && !x.subject)) { bonuses.push({ label: '미반영 요소', points: 0, note: '과탐 Ⅱ를 봤으면 과목을 골라 주세요. Ⅱ 과목 가산점은 아직 더하지 않았어요.' }); pending = true; }
      if (rule.scienceNeed && s.inquiry.some((x) => !x.subject) && !s.inquiry.some((x) => rule.scienceNeed.includes(x.subject))) { bonuses.push({ label: '확인할 것', points: 0, note: `${rule.scienceNeed.join(rule.scienceNeed.length > 2 ? '·' : '이나 ')} 중 한 과목을 봐야 지원할 수 있어요. 탐구 과목을 골라 주세요.` }); pending = true; }
      if (rule.bothScienceBy && s.inquiry.length === 2 && s.inquiry.every((x) => x.type === 'science') && s.inquiry.some((x) => !x.subject) && !s.inquiry.some((x) => rule.bothScienceBy.subjects.includes(x.subject))) { bonuses.push({ label: '미반영 요소', points: 0, note: `${rule.bothScienceBy.subjects.join('나 ')}를 봤으면 과목을 골라 주세요. 가산 비율이 더 높아요.` }); pending = true; }
      if (rule.subjectBonus && s.inquiry.some((x) => !x.subject)) { bonuses.push({ label: '미반영 요소', points: 0, note: `${rule.subjectBonus.subjects.join('나 ')}를 봤으면 과목을 골라 주세요. 그 과목의 가산점은 아직 더하지 않았어요.` }); pending = true; }
      // scienceNote: 과탐 가산 방식이 원문만으로 정해지지 않으면 더하지 않고 그 사실을 알린다.
      if (rule.scienceNote && usedInquiry.some((x) => x.type === 'science')) { bonuses.push({ label: '미반영 요소', points: 0, note: rule.scienceNote }); pending = true; }
    }
    if (rule.englishDeduction) {
      const g = s.english?.grade;
      if (!isGrade(g)) reasons.push('영어 등급(1~9)이 필요합니다.');
      else bonuses.push({ label: `영어 ${g}등급${rule.englishDeduction[g] < 0 ? ' 감점' : rule.englishDeduction[g] > 0 ? ' 가산점' : ''}`, points: rule.englishDeduction[g] });
    }
    // 등급만 감점으로 반영하는 영역
    for (const [label, grade, table] of [['수학', s.math?.grade, rule.mathGradeTable], ['제2외국어/한문', s.secondLanguage?.grade, rule.secondLanguageTable]]) {
      if (!table) continue;
      if (!isGrade(grade)) reasons.push(`이 학과는 ${label} 등급이 필요해요.`);
      else bonuses.push({ label: `${label} ${grade}등급${table[grade] < 0 ? ' 감점' : ''}`, points: table[grade] });
    }
  } else if (rule.kind === 'gradeTop') {
    // 등급만 쓰는 대학: 국어·수학·영어·탐구(높은 1과목)를 등급점수로 바꿔 우수한 영역만 같은 비율로 더한다.
    const types = (Array.isArray(s.inquiry) ? s.inquiry : []).filter((x) => x && rule.inquiryTypes.includes(x.type));
    const grades = types.map((x) => x.grade);
    if (![s.korean?.grade, s.math?.grade, s.english?.grade].every(isGrade) || !grades.length || !grades.every(isGrade)) {
      reasons.push('이 대학은 등급으로 계산해요. ‘한 학과 자세히’에서 국어·수학·영어·탐구 등급을 넣어 주세요.');
    } else {
      const list = [['korean', s.korean.grade], ['math', s.math.grade], ['english', s.english.grade], ['inquiry', Math.min(...grades)]]
        .map(([area, g]) => ({ area, label: AREA_LABEL[area], input: `${g}등급`, converted: rule.gradePoints[g], weight: 1 / rule.topCount, points: rule.gradePoints[g] / rule.topCount }))
        .sort((a, b) => b.converted - a.converted);
      components.push(...list.slice(0, rule.topCount));
      bonuses.push({ label: '반영 제외 영역', points: 0, note: `${list.slice(rule.topCount).map((c) => c.label).join(', ')} — 우수한 영역 선택 규칙` });
    }
  } else {
    reasons.push('지원하지 않는 규칙 형식입니다.');
  }

  // 원문 미확인으로 반영하지 못하는 요소는 부분 계산으로 명시한다(총점인 것처럼 표시 금지).
  for (const note of rule.excludedNotes || []) bonuses.push({ label: '미반영 요소', points: 0, note });

  // 한국사 가산/감점 (규칙에 표가 있을 때만, 감점은 음수)
  if (rule.historyBonusTable) {
    const g = s.history?.grade;
    if (!isGrade(g)) reasons.push('한국사 등급(1~9)이 필요합니다. (필수 응시·가산/감점)');
    else if (rule.historyBonusTable[g] == null) reasons.push('한국사 가산/감점 표에 해당 등급이 없습니다.');
    else bonuses.push({ label: `한국사 ${g}등급${rule.historyBonusTable[g] < 0 ? ' 감점' : rule.historyBonusTable[g] > 0 ? ' 가산점' : ''}`, points: rule.historyBonusTable[g] });
  }

  if (reasons.length) return { status: 'hold', reasons, components, bonuses, total: null };

  const weighted = components.reduce((sum, c) => sum + (c.points || 0), 0);
  const bonusPoints = bonuses.reduce((sum, b) => sum + b.points, 0);
  const scale = rule.scale || { base: 0, multiplier: 1, label: '가중 백분위' };
  let rawTotal = scale.base + weighted * scale.multiplier + bonusPoints;
  // truncateTotal: 가산점까지 더한 최종 점수를 그 자리에서 버린다. totalCap: 총점 상한.
  if (rule.truncateTotal) rawTotal = Math.floor(rawTotal * 10 ** rule.truncateTotal + 1e-6) / 10 ** rule.truncateTotal;
  if (rule.totalCap && rawTotal > rule.totalCap) rawTotal = rule.totalCap;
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
    partial: pending || (rule.excludedNotes || []).length > 0,
  };
}
