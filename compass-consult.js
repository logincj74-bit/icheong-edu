// 합격나침반 상담 보조 (순수 함수). 과목별로 오르는 점수, 같은 학과의 군별 모집·작년 백분위를 정리한다.
// 백분위는 대학이 공개한 값만 쓴다. 합격 확률이나 판정은 만들지 않는다.
import { calculateCompass } from './compass-engine.js?v=compass92';

// 정시 백분위를 공개해 원문 대조까지 끝난 대학. 새 대학을 게시하면 여기에 더한다.
// 목포대·대전대(원문 값이 1)와 상지대(반영 영역 2개라 과목별 컷이 맞지 않음)는 비교에 쓸 수 없어 넣지 않는다.
export const PERCENTILE_UNIVERSITIES = ['가톨릭관동대학교', '가톨릭대학교', '강원대학교', '건국대학교', '건양대학교', '경기대학교', '경북대학교', '경성대학교', '경인교육대학교', '경희대학교', '계명대학교', '고려대학교', '고신대학교', '공주교육대학교', '광운대학교', '광주교육대학교', '국립순천대학교', '단국대학교', '대구가톨릭대학교', '대구한의대학교', '덕성여자대학교', '동국대학교', '동국대학교(WISE)', '동덕여자대학교', '동신대학교', '동아대학교', '동의대학교', '명지대학교', '부산대학교', '삼육대학교', '상명대학교', '서울과학기술대학교', '서울대학교', '서울시립대학교', '성균관대학교', '성신여자대학교', '세명대학교', '숙명여자대학교', '순천향대학교', '숭실대학교', '아주대학교', '연세대학교', '영남대학교', '우석대학교', '울산대학교', '원광대학교', '을지대학교', '이화여자대학교', '인제대학교', '인하대학교', '전남대학교', '전주대학교', '제주대학교', '조선대학교', '진주교육대학교', '차의과학대학교', '청주교육대학교', '한국교원대학교', '한국기술교육대학교', '한국외국어대학교', '한국항공대학교', '한림대학교', '한양대학교'];
export const PERCENTILE_YEAR = 2026;

const SPECIAL = /농\s*[·.]?\s*어촌|기초생활|기회|특성화|저소득|재직|장애|특수교육|배려|보훈|한마음|이웃|정원\s*외|\(저\)|서해|만학/;
const REGIONAL = /지역인재|강원인재|수능지역/;
// 본교와 성적이 다른 캠퍼스. 서로 다른 캠퍼스의 작년 백분위는 붙이지 않는다.
const BRANCH = /세종|ERICA|미래|글로벌|글로컬|국제|상주|천안|춘천|강릉|삼척|원주|다빈치|여수/;
const branch = (campus) => (String(campus || '').match(BRANCH) || [''])[0];
const GROUPS = { ga: '가', na: '나', da: '다' };
const num = (v) => (v == null ? null : Number(v));
const round2 = (v) => Math.round(v * 100) / 100;

export function myPercentile(scores) {
  const inquiry = (scores?.inquiry || []).map((x) => x.percentile);
  const values = [scores?.korean?.percentile, scores?.math?.percentile, inquiry.length ? inquiry.reduce((a, b) => a + b, 0) / inquiry.length : NaN];
  return values.every(Number.isFinite) ? round2(values.reduce((a, b) => a + b, 0) / 3) : null;
}

// 한 과목만 조금 올렸을 때 총점이 얼마나 오르는지 같은 산식으로 다시 계산한다.
export function subjectGains(scores, rule) {
  const before = calculateCompass(scores, rule);
  if (before.status !== 'ok') return [];
  const out = [];
  const tryWith = (label, change) => {
    const next = structuredClone(scores);
    if (change(next) === false) return;
    const after = calculateCompass(next, rule);
    const gain = after.status === 'ok' ? round2(after.rawTotal - before.rawTotal) : 0;
    if (gain > 0) out.push({ label, gain });
  };
  const g = scores.english?.grade;
  if (g > 1) tryWith(`영어 ${g}등급 → ${g - 1}등급`, (n) => { n.english.grade = g - 1; });
  if (rule.secondLanguageTable && scores.secondLanguage?.grade > 1) tryWith(`제2외국어/한문 ${scores.secondLanguage.grade}등급 → ${scores.secondLanguage.grade - 1}등급`, (n) => { n.secondLanguage.grade -= 1; });
  const byGrade = rule.kind === 'gradeTop';
  if (byGrade && scores.korean?.grade > 1) tryWith(`국어 ${scores.korean.grade}등급 → ${scores.korean.grade - 1}등급`, (n) => { n.korean.grade -= 1; });
  if (byGrade) (scores.inquiry || []).forEach((x, i) => { if (x.grade > 1) tryWith(`탐구 ${i + 1} ${x.grade}등급 → ${x.grade - 1}등급`, (n) => { n.inquiry[i].grade -= 1; }); });
  if ((rule.mathGradeTable || byGrade) && scores.math?.grade > 1) tryWith(`수학 ${scores.math.grade}등급 → ${scores.math.grade - 1}등급`, (n) => { n.math.grade -= 1; });
  const mixed = rule.gainUnit?.inquiry === 'percentile';
  const standard = (rule.gainUnit?.main === 'standard' && !mixed) || rule.metric === 'ratio' || (rule.pointAreas || []).some((a) => String(a.metric).startsWith('standard'));
  const table = rule.kind === 'standardSum' || mixed; // 국어·수학은 표준점수, 탐구는 백분위
  const raise = (x, isInquiry) => {
    if (table && !isInquiry) { if (x.standard >= 200) return false; x.standard += 1; return true; }
    if (standard) { if (x.standard >= (rule.topStandard || x.maxStandard || 300)) return false; x.standard += 1; return true; }
    if (x.percentile + 1 > 100) return false;
    x.percentile += 1; return true;
  };
  const unit = standard ? '표준점수 1점' : '백분위 1';
  const mainUnit = table ? '표준점수 1점' : unit;
  tryWith(`국어 ${mainUnit}`, (n) => raise(n.korean));
  tryWith(`수학 ${mainUnit}`, (n) => raise(n.math));
  (scores.inquiry || []).forEach((x, i) => tryWith(`${x.name || '탐구'} ${unit}`, (n) => raise(n.inquiry[i], true)));
  return out.sort((a, b) => b.gain - a.gain);
}

// 공개된 백분위 한 값을 읽는다. 70% 컷이 없고 평균만 있으면 평균이라고 밝힌다.
export function publishedPercentile(row) {
  const found = readPercentile(row);
  // 원문이 값을 내지 않으면서 1로 적어 둔 경우가 있어 백분위로 쓰지 않는다.
  return found && found.value > 1 ? found : null;
}
function readPercentile(row) {
  const note = String(row?.note || '');
  if (row?.score_basis === '최종등록자 수능 백분위' && num(row.final_cut_70) != null) return { value: num(row.final_cut_70), kind: '70% 컷' };
  const cut = note.match(/백분위 평균 (?:50% (?:컷 )?[\d.]+ ?[·,] ?)?70% (?:컷 )?([\d.]+\d)/)
    || note.match(/평균 백분위 70% CUT=([\d.]+)/) || note.match(/70% cut 평균 백분위 ([\d.]+\d)/) || note.match(/수능 백분위 70% ([\d.]+\d)/);
  if (cut) return { value: Number(cut[1]), kind: '70% 컷' };
  const avg = note.match(/·국수탐 ([\d.]+\d)/) || note.match(/수능 백분위 평균 ([\d.]+\d)/);
  if (avg) return { value: Number(avg[1]), kind: '평균' };
  const each = note.match(/평균 백분위 국어 ([\d.]+)·수학 ([\d.]+)·탐구1 ([\d.]+)·탐구2 ([\d.]+\d)/);
  if (each) {
    const [k, m, a, b] = each.slice(1).map(Number);
    return { value: round2((k + m + (a + b) / 2) / 3), kind: '평균' };
  }
  return null;
}

// '약학과'·'약학부' → '약학'. 의예과와 의학과처럼 대학마다 다른 이름은 함께 찾는다.
const PAIRS = [['의예', '의학'], ['치의예', '치의학'], ['한의예', '한의학'], ['수의예', '수의학'], ['초등교육', '초등교육학']];
export function departmentKeywords(unit) {
  const name = String(unit || '').replace(/\(.*?\)/g, ' ').trim().split(/\s+/)[0] || '';
  const short = name.replace(/(대학|전공|계열|과|부)$/, '');
  const key = short.length >= 2 ? short : name;
  return PAIRS.find((p) => p.includes(key)) || (key ? [key] : []);
}
// '한약학과'·'제약학과'는 '약학'과 다른 학과이고, '의학'은 '의학과'·'의학부'만 같은 학과로 본다.
export function sameDepartment(unit, keywords) {
  const text = String(unit || '');
  return keywords.some((k) => {
    const at = text.indexOf(k);
    if (at < 0 || /[가-힣A-Za-z]/.test(text[at - 1] || '')) return false;
    const rest = text.slice(at + k.length);
    // '초등'은 초등교육과를 찾는 말이다. '수학'으로 수학교육과를 찾지는 않는다.
    return (!/교육/.test(rest) || (/^(초등|유아|특수)$/.test(k) && /^교육/.test(rest))) && (!/의학$/.test(k) || /^(과|부|계열|전공|\s|\(|$)/.test(rest));
  });
}

export function compareDepartments(programs, results, keywords, mine) {
  const table = new Map();
  for (const p of programs || []) {
    if (p.round !== 'jeongsi' || !GROUPS[p.csat_group] || !sameDepartment(p.unit, keywords) || SPECIAL.test(p.program_name) || !(p.quota > 0)) continue;
    const key = `${p.csat_group}|${p.university}|${branch(p.campus)}`;
    const row = table.get(key) || { group: GROUPS[p.csat_group], university: p.university, campus: branch(p.campus), quota: 0, regional: 0, cuts: [] };
    if (REGIONAL.test(p.program_name)) row.regional += p.quota; else row.quota += p.quota;
    table.set(key, row);
  }
  for (const r of results || []) {
    if (r.state !== 'published' || r.round !== 'jeongsi' || !sameDepartment(r.unit, keywords) || SPECIAL.test(r.program_name) || REGIONAL.test(`${r.program_name} ${r.unit}`)) continue;
    const found = publishedPercentile(r);
    if (!found) continue;
    for (const row of table.values()) if (row.university === r.university && row.campus === branch(r.campus)) row.cuts.push(found);
  }
  const rows = [...table.values()].map(({ cuts, ...row }) => {
    if (!cuts.length) return { ...row, cut: null };
    const kind = cuts.some((c) => c.kind === '70% 컷') ? '70% 컷' : '평균';
    const values = cuts.filter((c) => c.kind === kind).map((c) => c.value);
    const low = Math.min(...values); const high = Math.max(...values);
    return { ...row, cut: { low, high, kind }, diff: mine == null ? null : [round2(mine - high), round2(mine - low)] };
  });
  return ['가', '나', '다'].map((group) => {
    const list = rows.filter((r) => r.group === group);
    return {
      group,
      open: list.filter((r) => r.cut).sort((a, b) => b.cut.high - a.cut.high),
      closed: list.filter((r) => !r.cut).sort((a, b) => a.university.localeCompare(b.university, 'ko')),
    };
  }).filter((g) => g.open.length || g.closed.length);
}

// 화면과 출력물에 쓴 작년 입결의 출처. 어디가 자료는 한국대학교육협의회를 반드시 밝혀야 한다.
export function resultSource(rows) {
  const portal = new Set(); const own = new Set();
  for (const r of rows || []) {
    if (!r?.university) continue;
    (/^https:\/\/(www\.)?adiga\.kr\//.test(r.source_url || '') ? portal : own).add(r.university.replace(/학교(?=$|\()/, ''));
  }
  const names = (set) => [...set].sort((a, b) => a.localeCompare(b, 'ko')).join(', ');
  const parts = [portal.size && `한국대학교육협의회 대입정보포털 어디가(${names(portal)})`, own.size && `각 대학 발표 자료(${names(own)})`].filter(Boolean);
  return parts.length ? `작년 입결 출처: ${parts.join(' · ')}` : '';
}
