// 수시 상담 계산 (순수 함수, DOM 없음). 내신 등급제 환산 범위, 수능최저 판정, 작년 입결 연결.
// 원칙: 문장을 끝까지 해석한 수능최저만 판정하고, 조금이라도 모르는 말이 남으면 '원문 확인'으로 돌려준다.
// 합격 확률이나 안정·소신 같은 판정은 만들지 않는다.

const round2 = (v) => Math.round(v * 100) / 100;

/* ---------- 내신: 5등급제 → 9등급제 범위 ---------- */
// 누적 비율: 5등급제 10·34·66·90·100%, 9등급제 4·11·23·40·60·77·89·96·100%.
const CUM5 = [10, 34, 66, 90, 100];
const CUM9 = [4, 11, 23, 40, 60, 77, 89, 96, 100];
// 5등급제 k등급 한 과목이 9등급제에서 될 수 있는 가장 좋은/나쁜 등급
const LOW = [1, 2, 4, 6, 8];
const HIGH = [2, 4, 6, 8, 9];
const between = (table, g) => {
  const i = Math.min(Math.floor(g), 4);
  return table[i - 1] + (table[i] - table[i - 1]) * (g - i);
};
// 석차와 수강자 수로 등급을 구한다. 등급별 누적 인원은 수강자 수 × 누적 비율을 반올림한다.
export function gradeFromRank(rank, total, cumulative) {
  if (!Number.isInteger(rank) || !Number.isInteger(total) || rank < 1 || total < rank) return null;
  return cumulative.findIndex((c) => rank <= Math.round((total * c) / 100)) + 1 || cumulative.length;
}
// 동점자가 있으면 같은 석차를 받은 학생들이 차지한 자리의 첫 등급과 끝 등급을 돌려준다. 등급 경계에 걸리면 한 값으로 단정하지 않는다.
export function gradesFromRank({ rank, total, ties = 1 }, cumulative) {
  const n = ties || 1; if (!Number.isInteger(n) || n < 1) return null;
  const first = gradeFromRank(rank, total, cumulative); const last = gradeFromRank(rank + n - 1, total, cumulative);
  return first && last ? [first, last] : null;
}
// ranked: [{ credit, rank, total, ties }] 석차를 아는 과목. ties: 나를 포함해 같은 석차인 학생 수. credits: 평균에 들어간 전체 학점(비우면 넣은 과목이 전부라고 본다).
export function schoolGrade({ system, average, ranked = [], credits = null }) {
  const max = system === 5 ? 5 : 9; const given = average >= 1 && average <= max;
  if (![5, 9].includes(system) || (!given && !(system === 5 && ranked.length && !average))) return { error: `내신은 1에서 ${max} 사이로 적어 주세요.` };
  if (system === 9) return { low: average, high: average, exact: true };
  if (!ranked.length) return { low: round2(between(LOW, average)), high: round2(between(HIGH, average)), exact: false };
  let known = 0; const five = [0, 0]; const nine = [0, 0];
  for (const [i, r] of ranked.entries()) {
    const g5 = gradesFromRank(r, CUM5); const g9 = gradesFromRank(r, CUM9);
    if (!g5 || !g9 || !(r.credit > 0)) return { error: `${r.name || `${i + 1}번째 과목`}의 학점·석차·수강자 수를 다시 확인해 주세요. 석차는 수강자 수보다 클 수 없어요.` };
    known += r.credit; for (const k of [0, 1]) { five[k] += g5[k] * r.credit; nine[k] += g9[k] * r.credit; }
  }
  const mean = five.map((v) => round2(v / known)); const said = mean[0] === mean[1] ? `${mean[0]}` : `${mean[0]}~${mean[1]}`;
  const fits = !given || (average >= five[0] / known - 0.06 && average <= five[1] / known + 0.06);
  const all = () => ({ low: round2(nine[0] / known), high: round2(nine[1] / known), exact: false, ranked: true, all: true, known, credits: known, five: mean });
  if (!credits) return fits ? all() : { error: `넣은 과목만으로 계산한 5등급제 평균은 ${said}이라 적은 내신 ${average}과 달라요. 아직 안 넣은 과목이 있으면 '전체 학점'을 적어 주세요.` };
  if (!(credits >= known)) return { error: '전체 학점은 석차를 넣은 과목의 학점 합보다 크거나 같아야 해요.' };
  const rest = credits - known;
  if (rest < 1e-9) return fits ? all() : { error: `석차로 계산한 5등급제 평균은 ${said}이에요. 적은 내신과 달라요.` };
  if (!given) return { error: '석차를 넣지 않은 과목이 있으면 내신 평균 등급도 적어 주세요.' };
  // 나머지 과목의 5등급제 평균을 거꾸로 구해, 그 과목들만 범위로 남긴다.
  const left = [(average * credits - five[1]) / rest, (average * credits - five[0]) / rest];
  if (left[1] < 0.95 || left[0] > 5.05) return { error: '적은 내신과 석차가 서로 맞지 않아요. 내신·학점·석차를 확인해 주세요.' };
  const [a, b] = left.map((v) => Math.min(5, Math.max(1, v)));
  return { low: round2((nine[0] + between(LOW, a) * rest) / credits), high: round2((nine[1] + between(HIGH, b) * rest) / credits), exact: false, ranked: true, known, credits };
}

/* ---------- 수능최저 ---------- */
// 문장에서 뜻을 아는 부분을 차례로 지우고, 아는 낱말만 남았을 때만 해석했다고 본다.
export function parseMinimum(source) {
  const raw = String(source ?? '').trim();
  if (!raw) return { kind: 'unknown' };
  if (/^(없음|미적용|해당 없음)$/.test(raw)
    || /^미적용\((\d+쪽 표기 외 전형|\d+쪽 표|[가-힣]+캠퍼스, \d+쪽)\)$/.test(raw)
    || /^없음\((야간 모집단위|수능최저학력기준 미적용)\)$/.test(raw)
    || raw === '응시 제한 없으며, 수능 최저학력기준을 적용하지 않음') return { kind: 'none' };
  let t = raw.replace(/사\/과탐/g, '사탐/과탐').replace(/[·・]/g, ',').replace(/\s+/g, ' ')
    .replace(/\(기본 기준 합 \d에서 1등급 하향 적용\)/, ' ');
  // 한국기술교육대: 탐구는 과학·사회 중 잘 본 하나, 계열마다 꼭 넣는 과목이 다르다
  t = t.replace(/탐구\(과\/사 중 상위 1개\)/, '탐구(사회,과학 중 상위 1개)')
    .replace(/; ?공학,ICT계열 수학 필수 반영$/, ' 수학 필수').replace(/; ?사회계열 국어 필수 반영$/, ' 국어 필수')
    .replace(/; ?(?:사회계열 필수반영과목 없음|수학 필수 반영 제외\(디자인\))$/, '');
  // '과학 필수'는 과학을 꼭 넣으라는 뜻인지 탐구 과목이 과학이라는 뜻인지 문장만으로 알 수 없다
  if (/과학 필수/.test(t)) return { kind: 'unknown' };
  const take = (re) => { const m = t.match(re); if (m) t = t.replace(re, ' '); return m; };
  const out = { kind: 'rule', english: null, history: null, math: false, inquiryRequired: false, korean: false, oneOfKM: false, bothKM: false };

  if (/또는 (자연|인문)|상향|하향|간주|모두 1등급|영어 포함하여|대체 없음|만 적용|이상 응시|각 4등급 이내$/.test(t) && !/3개 영역 이상 각/.test(t)) {
    if (!take(/,? ?제2외국어\/한문 대체 없음/)) return { kind: 'unknown' };
  }
  // 한국사·쪽 번호·응시 의무 안내
  let m = take(/[,;]? ?(?:및|이고|이내이고,?)? ?\(?한국사 (\d)등급 이내\)?/);
  if (m) out.history = Number(m[1]);
  take(/\/ 국어,수학,영어,사회,과학,한국사 필수 응시\(등급 합에서 한국사 제외\)/);
  take(/; 국어,수학,탐구\(사회,과학\),영어,한국사 모두 응시 필수\(등급 합 계산 시 한국사 미포함\)/);
  take(/; 한국사는 수능최저학력기준 산정에 미반영\(단, 응시 필수\); 국어, 수학, 영어, 탐구 응시 필수/);
  take(/; 4개 영역\(국어, 수학, 영어, 탐구\) 응시 필수/);
  take(/[,;] ?한국사:? ?(?:필수 ?응시|응시 ?필수|응시)(?:\((?:등급 미반영|등급 반영 않음|등급 미적용)\))?/);
  take(/\(?(?:사범대학, )?\d+쪽\)?/);
  // 영어 별도 조건
  m = take(/,? ?(?:및|이고,?|이내이고,?)? ?영어 (\d)등급(?: 이내)?/);
  if (m) out.english = Number(m[1]);

  // 탐구 반영 방법
  let inquiry = null;
  const avg = /탐구[^;]*평균|평균 반영|통합과학\(2과목 평균\)|사탐\/과탐 2개 평균|2개 과목 평균|2과목\)의 평균|과학 평균|사회 평균/.test(t);
  if (avg) {
    inquiry = /절사하지 않음/.test(t) ? 'avg' : /절사/.test(t) ? 'avg-floor' : /반올림/.test(t) ? 'avg-round' : /올림/.test(t) ? 'avg-ceil' : 'avg-any';
  } else if (/과학탐구|통합과학|과탐/.test(t) && !/사회|사탐|직업/.test(t)) inquiry = 'science';
  else if (/사회탐구, ?과학탐구|사탐, ?과탐|사회, 과학 중|사회,과학 중(?! ?(?:상위 1|우수|1|선택))/.test(t) && !/탐구\(/.test(t)) inquiry = 'split';
  else if (/탐구:? ?과학 등급 반영|과학탐구만 반영|통합과학만 반영|탐구\((?:통합)?과학\)|탐구\(과학탐구\)|탐구\(과탐\)|탐\(과학\)|과탐\(1\)/.test(t)) inquiry = 'science';
  else if (/상위 1|최상위 1|1과목|1개 ?과목|1개 영역\)|우수 ?1?과목|우수 과목|중 1개 영역\)|\(1\)|중 선택|사회 또는 과학|\(1개 영역\)|상위 1개|탐구 상위/.test(t)) inquiry = 'best';
  else if (/(?:통합과학|과학탐구|과탐|, ?과학)(?![가-힣])/.test(t) && !/사회|사탐|탐구\(|, 탐구/.test(t)) inquiry = 'science';
  else if (/사회탐구/.test(t) && !/과학/.test(t)) inquiry = 'social';
  else if (/탐구|탐\(/.test(t)) inquiry = 'any';
  out.inquiry = inquiry;

  // 반드시 넣는 영역
  if (/국어, 수학 중 1개 과목 포함/.test(t)) out.oneOfKM = true;
  if (/국어, 수학 모두 포함/.test(t)) out.bothKM = true;
  if (/국어 포함|국어 필수$/.test(t)) out.korean = true;
  if (/수학 ?(?:을 )?(?:포함|필수|의무|영역 ?포함|영역 반영 필수)|수학\(필수\)|수학을 포함|수학(?:과|, ?)탐구 ?(?:2개 과목[^;]*)?포함|과 ?수학 ?합산|수학과 탐구|수학 필수/.test(t)) out.math = true;
  if (/탐구\(평균\)를 필수|수학과 탐구|수학, ?탐구 포함/.test(t)) out.inquiryRequired = true;
  if (/필수 응시, 국어,영어 중|응시 필수, 국어,영어 중/.test(t)) { out.math = true; out.inquiryRequired = true; }
  if (/탐구 2개 과목만으로 충족 불가/.test(t)) out.inquiryOnce = true;
  // 뜻은 읽었으므로 괄호 설명과 반영 방법 문장을 지운다
  t = t.replace(/\(탐구 상위 1개 영역만 포함\)|\(탐구 상위 1과목 반영\)|\(탐구 2개 과목만으로 충족 불가\)|\(국어, 수학 중 1개 과목 포함\)|\(탐구\(사회,과학\) 2개 과목 평균 반영\)/g, ' ')
    .replace(/\(탐구는[^()]*\)/g, ' ')
    .replace(/;? ?탐구 ?(?:영역은|는|:|2과목|영역 반영 시|반영 시)[^;]*/g, ' ')
    .replace(/, ?탐구 2개 ?과목 평균|, ?탐구2과목 평균 절사/g, ' ')
    .replace(/수학영역 반영 필수/g, ' ').replace(/※ 수학 의무 반영/g, ' ').replace(/, ?수학 의무 반영/g, ' ');

  // 몇 개 영역의 합 / 각 등급 / 1등급 개수
  const sums = [...t.matchAll(/합(?:산|이|계)? ?(?:이 )?(\d+)/g)];
  let head = t;
  if (sums.length === 1) {
    out.limit = Number(sums[0][1]);
    head = t.slice(0, sums[0].index);
    const after = t.slice(sums[0].index + sums[0][0].length).replace(/^ ?등급/, '');
    if (/\d/.test(after.replace(/\(\d+등급 포함\)/, ''))) return { kind: 'unknown' };
  } else if (sums.length) return { kind: 'unknown' };
  const flat = head.replace(/\([^)]*\)/g, ' ').replace(/탐구 2개 과목(?:의)? ?평균/g, '탐구').replace(/탐구 2개 과목/g, '탐구');
  const counts = [...flat.matchAll(/(\d) ?개 ?(?:영역|과목|등급|합|$)|(\d)과목 선택/g)].map((x) => Number(x[1] || x[2]));
  if (out.limit != null) {
    if (/^ ?(\d)합/.test(t) || /중 2$/.test(head.trim())) { out.count = Number((t.match(/(\d)합 \d/) || [])[1]); }
    else if (counts.length) out.count = counts.at(-1);
    else if (/상위 2개영역/.test(flat)) out.count = 3;
    else if (/^수학,과학 2개 $/.test(head)) out.count = 2;
    else if (/^국어,(?:수학,영어|영어,수학) (?:영역 )?등급 $/.test(head)) out.count = 3;
    if (/상위 2개 ?영역과 ?수학/.test(flat)) { out.count = 3; out.math = true; }
  } else if ((m = t.match(/중 (?:상위 )?(\d)개 ?영역(?: 이상)?,? ?각? ?(?:등급 )?(\d)(?:등급)? ?(?:이내)?(?!개)/)) || (m = t.match(/(\d)개 영역\(수학 포함\) 각 (\d)등급/)) || (m = t.match(/(\d)개 영역 각 (\d)등급/))) {
    out.count = Number(m[1]); out.each = Number(m[2]);
  } else if ((m = t.match(/1등급 (\d)개/))) { out.count = Number(m[1]); out.each = 1; } else return { kind: 'unknown' };
  if (!(out.count >= 1 && out.count <= 5)) return { kind: 'unknown' };

  // 어떤 영역에서 고르는지. 적혀 있지 않으면 해석하지 않는다.
  const pool = head;
  const has = (re) => re.test(pool);
  const areas = [];
  if (has(/국어|^ ?국, ?|, ?국,/)) areas.push('korean');
  if (has(/수학|, ?수(?:[,(])/)) areas.push('math');
  if (has(/영어|, ?영,/)) areas.push('english');
  if (/^한국사, /.test(raw)) areas.push('history');
  if (inquiry === 'split') areas.push('social', 'science'); else if (inquiry) areas.push('inquiry');
  if (areas.length < 2 || areas.length < out.count) return { kind: 'unknown' };
  if (out.limit != null && out.limit < out.count) return { kind: 'unknown' };
  out.areas = areas;
  // 아는 낱말을 모두 지웠을 때 다른 말이 남으면 해석하지 않는다
  const left = t.replace(/제2외국어 및 한문은 탐구영역으로 인정하지 않음|직업탐구|통합사회|통합과학|사회탐구|과학탐구|사탐|과탐|국어|수학|영어|한국사|탐구|사회|과학|직업|영역|과목|등급|상위|최상위|우수|평균|합산|합계|합|이내|이상|필수|반영|포함하여|포함한|포함|선택|혹은|또는|수능|모두|응시|충족|소수점|이하|첫째자리|절사하지 않음|절사|반올림|올림|기준|의무|불가|만으로|경우/g, ' ')
    .replace(/[국수영탐]|\d+|개|중|각|의|이|을|를|과|와|은|는|인|단|및|시|1과목|[()[\],;:/.※*~\s]/g, '');
  if (left) return { kind: 'unknown', left };
  return out;
}

const INQUIRY = {
  best: (s, c) => [Math.min(s, c)], science: (s, c) => [c], social: (s) => [s],
  avg: (s, c) => [(s + c) / 2], 'avg-floor': (s, c) => [Math.floor((s + c) / 2)],
  'avg-round': (s, c) => [Math.round((s + c) / 2)], 'avg-ceil': (s, c) => [Math.ceil((s + c) / 2)],
  'avg-any': (s, c) => [Math.floor((s + c) / 2), Math.ceil((s + c) / 2)],
  // 탐구를 어떻게 넣는지 적혀 있지 않은 경우: 가장 좋을 때와 나쁠 때를 모두 본다
  any: (s, c) => [Math.min(s, c), Math.max(s, c)],
};
const choose = (list, n) => (n === 0 ? [[]] : list.flatMap((x, i) => choose(list.slice(i + 1), n - 1).map((r) => [x, ...r])));

// grades: { korean, math, english, social, science, history(없으면 null) }
// 결과 status: none(최저 없음) · met · fail · check(원문 확인). margin은 합에서 남는 등급.
export function judgeMinimum(source, grades) {
  const rule = parseMinimum(source);
  if (rule.kind === 'none') return { status: 'none' };
  if (rule.kind !== 'rule') return { status: 'check', reason: '문장이 복잡해 자동으로 판정하지 않았어요.' };
  if (rule.areas.includes('history') && grades.history == null) return { status: 'check', reason: '한국사 등급을 넣어야 판정할 수 있어요.' };
  const options = rule.inquiry && rule.inquiry !== 'split' ? INQUIRY[rule.inquiry](grades.social, grades.science) : [null];
  const results = options.map((inquiry) => {
    const value = { ...grades, inquiry };
    const sets = choose(rule.areas, rule.count).filter((set) => (!rule.math || set.includes('math')) && (!rule.korean || set.includes('korean'))
      && (!rule.inquiryRequired || set.includes('inquiry')) && (!rule.oneOfKM || set.includes('korean') || set.includes('math'))
      && (!rule.bothKM || (set.includes('korean') && set.includes('math'))));
    if (!sets.length) return null;
    if (rule.each != null) return { ok: sets.some((set) => set.every((a) => value[a] <= rule.each)) };
    const sum = Math.min(...sets.map((set) => set.reduce((n, a) => n + value[a], 0)));
    return { ok: sum <= rule.limit, sum, margin: round2(rule.limit - sum) };
  });
  if (results.some((r) => !r)) return { status: 'check', reason: '문장이 복잡해 자동으로 판정하지 않았어요.' };
  if (rule.english != null && grades.english > rule.english) return { status: 'fail', reason: `영어 ${rule.english}등급 이내가 필요해요.` };
  if (rule.history != null && grades.history != null && grades.history > rule.history) return { status: 'fail', reason: `한국사 ${rule.history}등급 이내가 필요해요.` };
  if (results.some((r) => r.ok !== results[0].ok)) return { status: 'check', reason: '탐구 반영 방법에 따라 결과가 달라져요.' };
  const worst = results.reduce((a, b) => ((b.margin ?? 0) < (a.margin ?? 0) ? b : a));
  const need = rule.history != null && grades.history == null ? `한국사 ${rule.history}등급 이내도 필요해요.` : null;
  return { status: worst.ok ? 'met' : 'fail', sum: worst.sum, limit: rule.limit, count: rule.count, margin: worst.margin, need };
}

/* ---------- 전형과 작년 입결 ---------- */
const SPECIAL = /농\s*[·.]?\s*어촌|기초생활|기회|고른|특성화|저소득|차상위|재직|장애|특수교육|배려|보훈|한마음|이웃|사회통합|재외국민|외국인|다문화|북한|서해|만학|성인|평생|군위탁|계약|수급자|조무사|전문대|대학\s*졸업|정원\s*외/;
const REGION_DOCTOR = /지역의사/;
const REGIONAL = /지역인재|강원인재|지역의사/;
// 이름만으로는 알 수 없지만 기초·차상위 같은 자격이 필요한 지역인재 전형(각 대학 2028 시행계획에서 확인).
// 우석대·인제대·전북대의 지역인재 2는 소득 자격이 없으므로 넣지 않는다.
const LOW_INCOME_REGIONAL = ['국립군산대학교', '대전대학교', '전주대학교'];
const needsLowIncome = (p) => LOW_INCOME_REGIONAL.includes(p.university) && /지역인재\s*(?:Ⅱ|2)/.test(String(p.program_name || ''));
export const isSpecial = (p) => SPECIAL.test(`${p.program_name} `) || needsLowIncome(p) || /정원외|재외국민/.test(String(p.schedule_note || ''));
export const regionKind = (p) => {
  const text = `${p.program_name} ${p.schedule_note || ''}`;
  return REGION_DOCTOR.test(text) ? '지역의사' : REGIONAL.test(text) ? '지역인재' : '';
};
// 이름에서 '교과'·'종합' 구분과 나머지 이름을 나눈다. 예: '학생부교과(지역인재1유형전형)' → 교과 + 지역인재1유형
export function programKey(name, programType = '') {
  // '고교과정'의 '교과'는 전형 유형이 아니다.
  const text = String(name || '').replace(/고교\s*과정/g, '고교');
  const named = /교과/.test(text) && !/종합/.test(text) ? '교과' : /종합/.test(text) && !/교과/.test(text) ? '종합' : '';
  // 이름에 구분이 없을 때만 원문 표에서 옮긴 전형 유형을 쓴다.
  const type = named || { school_record: '교과', comprehensive: '종합' }[programType] || '';
  // 'Ⅰ'과 '1'은 같은 번호다.
  const key = text.replace(/Ⅰ/g, '1').replace(/Ⅱ/g, '2').replace(/Ⅲ/g, '3').replace(/학생부|종합|교과|위주|수시모집|수시|전형|[\s()[\]<>:·,_-]/g, '').replace(/권$/, '')
    // 전북대 2025: 지역인재1유형(호남권)·2유형(전북권). 유형 번호가 지역을 이미 정한다.
    .replace(/(지역인재1유형)호남$|(지역인재2유형)전북$/, '$1$2');
  return { type, key };
}
// 화면에 붙일 전형 유형. 이름만으로는 '일반학생'(종합)과 '일반전형'(교과)을 구분할 수 없다.
export const typeName = (p) => programKey(p.program_name, p.program_type).type || { essay: '논술', practical: '실기', special: '특별' }[p.program_type] || '';
const PAIRS = [/^(의예|의학|의과대학)/, /^(치의예|치의학)/, /^(한의예|한의학)/, /^(수의예|수의학)/];
const unitKey = (unit) => {
  const text = String(unit || '').replace(/\(.*?\)/g, '').replace(/[\s·ㆍ‧∙・•]/g, '');
  const pair = PAIRS.findIndex((re) => re.test(text));
  return pair >= 0 ? `#${pair}` : text.replace(/^약학대학.*$/, '약학과').replace(/(학과|학부|학전공|전공|과|부)$/, '');
};
// '예술학부 무대미술전공'·'공과대학 건축학과'의 앞 소속을 뗀 이름. 소속마다 따로 뽑는 자유전공·자율전공은 떼지 않는다.
const withoutParent = (unit) => {
  const text = String(unit || '').trim();
  const m = text.match(/^[^\s(]+(?:대학|학부)\s+(.*(?:학과|학부|전공|과|부)(?:\s*\(.*\))?)$/);
  return m && !/자유|자율|무전공|광역/.test(m[1]) ? m[1] : text;
};
// '연극전공 이론'은 '연극전공(이론)'과 같은 표기로 본다.
const bracketed = (unit) => String(unit || '').trim().replace(/(전공)\s+([^\s()]+)$/, (m, a, b) => (/(전공|학과|학부)$/.test(b) ? m : `${a}(${b})`));
// 괄호 안 세부 전공·계열. 학제 연수, 지역인재 표시처럼 학과를 가르지 않는 말은 뺀다.
const detailKey = (text) => (text.match(/\((.*)\)/) || ['', ''])[1].replace(/^.*(교과|종합|추천)전형.*$/, '')
  .replace(/지역인재(전형)?|(^|[^\d])[56]년제?|^[56]$/g, '$2').replace(/[\s·ㆍ‧∙・*,./&()[\]-]/g, '').replace(/(전공|학과|계열|과)$/, '');
const splitCache = new Map();
const splitUnit = (unit) => {
  if (!splitCache.has(unit)) {
    const text = bracketed(unit);
    const own = withoutParent(text);
    splitCache.set(unit, { whole: unitKey(text), own: unitKey(own), detail: /^약학대학/.test(own) ? '' : detailKey(own) });
  }
  return splitCache.get(unit);
};
// 같은 학과 이름인지 본다. 앞 소속은 한쪽에만 적혀 있어도 같은 학과로 본다. 세부 전공은 구분하지 않는다.
export const sameUnit = (a, b) => {
  const x = splitUnit(a); const y = splitUnit(b);
  return x.whole === y.whole || x.own === y.whole || x.whole === y.own;
};
export const unitDetail = (unit) => splitUnit(unit).detail;
// 계열로 묶어 뽑는 모집단위(p.members)는 그 안의 학과로 따로 뽑던 작년 자료도 같은 줄에 잇는다.
const memberUnit = (p, r) => (p.members || []).some((m) => sameUnit(r.unit, m) && unitDetail(r.unit) === unitDetail(m));
// 전공만 따로 뽑는 '융합경영전공'은 작년 '경영학부(융합경영전공)'과 같은 곳이다. '경영학부' 전체와는 잇지 않는다.
const majorOf = (p, r) => {
  const m = String(r.unit || '').trim().match(/^[^\s()]+학부\(([^()/,·ㆍ]+전공)\)$/);
  return !!m && /^[^\s()]+전공$/.test(String(p.unit || '').trim()) && unitKey(m[1]) === unitKey(p.unit);
};
// 2028 이름 → 작년 이름. 대학이 이름만 바꿨다고 밝혔거나 단과대학에 그 학과 하나만 있는 곳만 적는다.
const RENAMED = {
  // 2028학년도 시행계획 '학과(모집단위) 명칭 변경' 표
  성균관대학교: { 컴퓨터공학과: '소프트웨어학과', 전자전기정보공학부: '전자전기공학부', 글로벌AI융합학부: '글로벌융합학부' },
  // 2028학년도 시행계획 '학사구조 개편에 따른 모집단위 변경사항' 표의 명칭 변경(전기전자공학부는 두 전공으로 나누어 모집)
  명지대학교: { AI경영정보학과: '경영정보학과', AI컴퓨터공학전공: '컴퓨터공학전공', AI응용시스템전공: '정보통신공학전공', 전기정보공학전공: '전기전자공학부', 전자공학전공: '전기전자공학부' },
  // 2028학년도 시행계획 모집인원 표에서 경영대학은 경영학과, 간호대학은 간호학과 하나뿐이다.
  고려대학교: { 경영학과: '경영대학', 간호학과: '간호대학' },
  // 2028학년도 시행계획 모집인원 표
  인하대학교: { '경영학부(파이낸스경영학과)': '파이낸스경영학과' },
};
const renamedUnit = (p, r) => { const old = RENAMED[p.university]?.[p.unit]; return !!old && unitKey(old) === unitKey(r.unit); };
// '학부(전공)'·'학부 전공'·'학부-전공'은 같은 곳을 다르게 적은 이름이다.
const majorParts = (unit) => { const m = String(unit || '').trim().match(/^([^\s()-]+학부)(?:\(|\s+|-)([^()]+전공)\)?$/); return m && `${unitKey(m[1])}|${unitKey(m[2])}`; };
const sameMajor = (p, r) => { const a = majorParts(p.unit); return !!a && a === majorParts(r.unit); };
export const pastOf = (p, r) => sameUnit(r.unit, p.unit) || sameMajor(p, r) || renamedUnit(p, r) || majorOf(p, r) || memberUnit(p, r);

// 9등급제 내신으로 읽을 수 있는 최종등록자·입학자 컷만 비교한다.
export function gradeCut(row) {
  const basis = String(row?.score_basis || '');
  const v = row?.final_cut_70 == null ? NaN : Number(row.final_cut_70);
  if (!/등급/.test(basis) || /컷 아님|평균만|미공개|논술|80% ?cut|미표기|점수/.test(basis) || !(v >= 1 && v <= 9)) return null;
  return v;
}
// 같은 대학·같은 캠퍼스·같은 이름의 작년 전형만 잇는다. 이름이 바뀐 전형은 잇지 않고 따로 보여 준다.
const BRANCH = /세종|ERICA|미래|글로벌|글로컬|국제|상주|천안|춘천|강릉|삼척|원주|다빈치|여수/;
const branch = (c) => (String(c || '').match(BRANCH) || [''])[0];
// 본교와 다른 지역에 있는 캠퍼스. 희망 지역은 실제 다닐 캠퍼스로 찾는다.
const CAMPUS_REGION = [[/^서울/, '서울'], [/진천/, '충북'], [/글로컬/, '충북'], [/미래/, '강원'], [/세종/, '세종'], [/ERICA|글로벌|다빈치/, '경기'], [/천안/, '충남'], [/상주/, '경북'], [/여수/, '전남']];
export function campusRegion(program, home) {
  if (program.university === '경희대학교' && /국제/.test(program.campus || '')) return '경기';
  // 가톨릭대 의예과·간호학과는 부천이 아니라 서울 서초구 성의교정이다.
  if (program.university === '가톨릭대학교' && (/성의/.test(program.campus || '') || /^(?:의예과|간호학과)$/.test(program.unit || ''))) return '서울';
  return (CAMPUS_REGION.find(([re]) => re.test(program.campus || '')) || [0, home])[1];
}
// 권역만 다른 지역의사 전형은 한 줄로 묶는다. 전형방법이나 수능최저가 다르면 묶지 않는다.
export function foldRegionDoctor(programs) {
  // p.members(소속 학과)와 섞이지 않도록 묶은 전형은 따로 둔다.
  const groups = new Map(); const out = [];
  for (const p of programs) {
    if (regionKind(p) !== '지역의사') { out.push(p); continue; }
    const key = [p.unit, p.campus, p.program_type, p.method, p.csat_minimum].join('|');
    const g = groups.get(key);
    if (g) g.push(p); else { groups.set(key, [p]); out.push(key); }
  }
  return out.map((item) => {
    if (typeof item !== 'string') return item;
    const all = groups.get(item);
    if (all.length < 2) return all[0];
    const known = all.every((m) => m.quota != null);
    return { ...all[0], program_name: `지역의사 전형 (${all.length}개 권역)`, quota: known ? all.reduce((n, m) => n + m.quota, 0) : null };
  });
}
// 작년 자료에 교과·종합 구분이 없고 2028에 같은 이름이 둘이면 어느 쪽인지 알 수 없으므로 잇지 않는다.
export function linkResults(programs, results) {
  const usable = results.filter((r) => r.state === 'published' && r.round === 'susi');
  const used = new Set();
  const linked = programs.map((p) => {
    const mine = programKey(p.program_name, p.program_type);
    const detail = unitDetail(p.unit);
    // 세부 전공이 서로 다르면 잇지 않는다. 한쪽에만 적혀 있으면 잇고 화면에 작년 학과 이름을 함께 보여 준다.
    // '건축학전공'만 뽑는 모집단위에 작년 '건축학부(건축공학전공)'을 잇지 않는다.
    const base = String(p.unit || '').replace(/\(.*?\)/g, '').trim();
    const self = /전공$/.test(base) ? unitDetail(`(${base})`) : '';
    const otherMajor = (x) => self && /학부\(.*전공\)$/.test(x.unit) && unitDetail(x.unit) !== self;
    const near = (x) => branch(x.campus) === branch(p.campus)
      && ((sameUnit(x.unit, p.unit) && !otherMajor(x) && (!detail || !unitDetail(x.unit) || unitDetail(x.unit) === detail)) || sameMajor(p, x) || majorOf(p, x) || renamedUnit(p, x) || memberUnit(p, x));
    const twins = programs.filter((q) => { if (!near(q)) return false; const k = programKey(q.program_name, q.program_type); return k.key === mine.key && k.type !== mine.type; });
    const found = usable.filter((r) => {
      const k = programKey(r.program_name, r.program_type);
      return near(r) && k.key === mine.key && (k.type === mine.type || ((!k.type || !mine.type) && !twins.length));
    }).sort((x, y) => y.result_year - x.result_year);
    // 같은 해에 세부 전공까지 같은 자료가 있으면 그 해는 그것만 쓴다.
    // '컴퓨터공학전공'을 따로 뽑으면 작년 '컴퓨터공학부(컴퓨터공학전공)'이 '컴퓨터공학부' 전체보다 가깝다.
    const rank = (r) => { if (sameMajor(p, r)) return 2; const d = unitDetail(r.unit); return self && d === self ? 2 : d === detail && sameUnit(r.unit, p.unit) ? 1 : 0; };
    const best = new Map();
    for (const r of found) best.set(r.result_year, Math.max(best.get(r.result_year) || 0, rank(r)));
    const rows = found.filter((r) => rank(r) === best.get(r.result_year));
    rows.forEach((r) => used.add(r));
    return { program: p, rows };
  });
  const others = usable.filter((r) => !used.has(r) && programs.some((p) => pastOf(p, r) && branch(r.campus) === branch(p.campus))).sort((x, y) => y.result_year - x.result_year);
  return { linked, others };
}
// 이름이 달라 잇지 못한 작년 전형 가운데, 합격선이 이어지지 않은 2028 전형과 유형·지역인재 구분이 같은 것만 고른다.
// 같은 전형이라고 단정하지 않으므로 화면에는 작년 이름을 그대로 적는다. 가장 최근 해만 쓴다.
const otherDetail = (p, r) => unitDetail(p.unit) && unitDetail(r.unit) && unitDetail(p.unit) !== unitDetail(r.unit) && !sameMajor(p, r) && !renamedUnit(p, r) && !memberUnit(p, r);
export function renamedResults(linked, others) {
  const open = linked.filter(({ program, rows }) => program.judged?.status !== 'fail' && !rows.some((r) => gradeCut(r) != null));
  const found = others.filter((r) => gradeCut(r) != null && !isSpecial(r)
    && open.some(({ program: p }) => typeName(p) && typeName(p) === typeName(r) && regionKind(p) === regionKind(r) && pastOf(p, r) && !otherDetail(p, r)));
  const newest = Math.max(...found.map((r) => r.result_year));
  return found.filter((r) => r.result_year === newest);
}
// grade: schoolGrade() 결과. 9등급제는 차이를, 5등급제는 범위와의 관계만 돌려준다.
export function compareCut(grade, cut) {
  if (cut == null || !grade || grade.error) return null;
  if (grade.exact) {
    const diff = round2(cut - grade.low);
    return { side: diff >= 0 ? 'in' : 'out', diff, text: diff > 0 ? `${diff} 여유` : diff < 0 ? `${Math.abs(diff)} 부족` : '합격선과 같음' };
  }
  if (grade.high <= cut) return { side: 'in', text: '합격선보다 좋음' };
  if (grade.low > cut) return { side: 'out', text: '합격선에 부족' };
  // 범위 안에서 합격선이 놓인 자리만 말한다. 학생이 어디에 있는지는 모르므로 확률이 아니다.
  const at = (cut - grade.low) / (grade.high - grade.low);
  return { side: 'over', at, text: '아직 알 수 없음 · 석차 필요' };
}

/* ---------- 합격선 판정 ---------- */
// 이청 자료에서 이름과 기준이 같은 수시 전형 4,292쌍의 2025·2026 합격선 차이는 가운데 값이 0.26등급, 열에 아홉은 0.91등급 안이었다(2026-12-31 확인).
// 그래서 한 해 합격선과 0.3등급 안쪽이면 '좋음'이나 '부족'으로 단정하지 않는다.
export const NEAR = 0.3;
// 종합 점수 순서로 등록자를 세우는 대학은 50% 컷이 70% 컷보다 낮은 성적일 수 있다. 그때는 두 값을 모두 합격선으로 본다.
export function cutsOf(row) {
  const cut = gradeCut(row); if (cut == null) return [];
  const half = row.final_cut_50 == null ? NaN : Number(row.final_cut_50);
  return half <= 9 && half - cut >= NEAR ? [cut, half] : [cut];
}
/** 해마다 합격선을 모은다. 가장 최근 세 해만 쓴다. */
export function yearsOf(rows) {
  const by = new Map(); for (const r of rows) { const cuts = cutsOf(r); if (cuts.length) by.set(r.result_year, [...(by.get(r.result_year) || []), ...cuts]); }
  return [...by].map(([year, cuts]) => ({ year, cuts })).sort((a, b) => b.year - a.year).slice(0, 3);
}
const sideOf = (grade, cuts) => {
  const lo = Math.min(...cuts); const hi = Math.max(...cuts);
  if (grade.high - grade.low < 0.005) return lo - grade.low >= NEAR - 1e-9 ? 'in' : grade.low - hi >= NEAR - 1e-9 ? 'out' : 'near';
  return grade.high <= lo ? 'in' : grade.low > hi ? 'out' : 'over';
};
/** 판정과 그 까닭. side: in 좋음, near 비슷하거나 해마다 다름, over 석차가 필요함, out 부족. 확률이 아니다. */
export function judgeCuts(grade, years) {
  if (!years.length || !grade || grade.error) return null;
  const [last, before] = years; const side = sideOf(grade, last.cuts); const same = grade.high - grade.low < 0.005;
  const lo = Math.min(...last.cuts); const hi = Math.max(...last.cuts); const gap = compareCut({ ...grade, exact: true }, lo)?.text;
  if (side === 'over') return { side, say: '아직 알 수 없음', more: grade.ranked ? '석차를 더 넣어 주세요' : '석차를 넣으면 알 수 있어요' };
  if (side === 'near') return hi - lo >= NEAR ? { side, say: '합격선이 갈려요', more: `${lo}과 ${hi} 사이` } : { side, say: '합격선과 비슷', more: `${gap} · 단정 못 해요` };
  const past = before && sideOf(grade, before.cuts);
  if ((side === 'in' && past === 'out') || (side === 'out' && past === 'in')) return { side: 'near', say: '해마다 달라요', more: `${before.year}년에는 ${past === 'in' ? '좋음' : '부족'}` };
  const good = side === 'in'; const words = good ? '합격선보다 좋음' : '합격선에 부족';
  const more = before ? (past === side ? `최근 2년 모두 ${good ? '좋음' : '부족'}` : `${before.year}년과는 비슷`) : '한 해 자료뿐이에요';
  return { side, say: same && lo === hi ? gap : words, more: same && lo === hi ? (past === 'near' ? `${good ? '좋음' : '부족'} · ${before.year}년은 비슷` : `${words} · ${before ? '2년 모두' : '한 해 자료'}`) : more };
}
// 대학이 어떤 과목으로 계산한 등급인지. 학생의 전 과목 평균과 다를 수 있을 때만 알려 준다.
export function basisNote(row) {
  const b = String(row?.score_basis || '');
  if (/국영수사과/.test(b)) return '국영수사과 등급'; if (/주요 ?교과/.test(b)) return '주요 교과 등급'; if (/국어·영어/.test(b)) return '국어·영어 등급';
  if (/본교|환산|대학 교과전형/.test(b)) return '대학 방식으로 계산한 등급'; if (/진로선택|일반선택/.test(b)) return '진로선택 과목 제외';
  return '';
}
