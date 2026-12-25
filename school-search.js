// 검색어를 대학과 분야로 나눈다. '전북대', '전북대 의대', '전북대의대', '이화여대 약대', '의대', '경영' 모두 된다.
const squash = (x) => String(x || '').replace(/\s/g, '');
const SHORT = { 연대: '연세대학교', 고대: '고려대학교', 성대: '성균관대학교', 이대: '이화여자대학교', 외대: '한국외국어대학교', 홍대: '홍익대학교', 건대: '건국대학교', 시립대: '서울시립대학교', 과기대: '서울과학기술대학교', 숙대: '숙명여자대학교', 교원대: '한국교원대학교', 한국기술교대: '한국기술교육대학교', 군산대: '국립군산대학교', 목포대: '국립목포대학교', 순천대: '국립순천대학교', 한체대: '한국체육대학교', 항공대: '한국항공대학교', 서울예대: '서울예술대학교' };
// 줄여 부르는 대학 이름을 정식 이름으로 바꾼다.
export function fullName(q) {
  const k = squash(q).replace(/^(.+?)대학(?:교)?$/, '$1대');
  if (SHORT[k]) return SHORT[k];
  return squash(q).replace(/(.)여대(?=$|학)/, '$1여자대').replace(/(.)외대(?=$|학)/, '$1외국어대').replace(/(.)과기대(?=$|학)/, '$1과학기술대').replace(/(.)교대(?=$|학)/, '$1교육대').replace(/(.)예대(?=$|학)/, '$1예술대');
}
// '가톨릭대학'은 대구가톨릭대학교의 이름에도 들어 있지만, 이름이 꼭 맞는 대학이 있으면 그 대학이다.
export function exactUniversity(records, q) {
  const k = fullName(q);
  return k ? records.find((u) => [k, `${k}교`, `${k}학교`].includes(squash(u.name))) || null : null;
}
export const matchingUniversities = (records, q) => {
  const k = fullName(q), exact = exactUniversity(records, q);
  return !k ? records : exact ? [exact, ...records.filter((u) => u !== exact && squash(u.name).includes(k))] : records.filter((u) => squash(u.name).includes(k));
};

// 부르는 이름 → 계열 또는 모집단위에 들어가는 글자
const FIELDS = [
  [/^(의대|의과대|의과대학|의예과?|의학과)$/, { track: 'medical_md' }],
  [/^(치대|치과대학|치의대|치의예과?)$/, { track: 'medical_dent' }],
  [/^(한의대|한의과대학|한의예과?)$/, { track: 'medical_kmd' }],
  [/^(약대|약학대학|약학과?)$/, { track: 'medical_pharm' }],
  [/^(수의대|수의과대학|수의예과?)$/, { track: 'medical_vet' }],
  [/^(교대|교육대|교육대학)$/, { track: 'education' }],
  [/^의학계열$/, { track: 'medical' }],
  [/^(예체능|예체능계열)$/, { track: 'arts' }],
  [/^(간호대|간호대학|간호학?과?)$/, { text: '간호' }],
  [/^(공대|공과대학)$/, { text: '공학' }],
  [/^(경영대|경영대학|경영학[과부]?)$/, { text: '경영' }],
  [/^(법대|법과대학)$/, { text: '법학' }],
  [/^(미대|미술대학)$/, { text: '미술' }],
  [/^(음대|음악대학)$/, { text: '음악' }],
  [/^(체대|체육대학)$/, { text: '체육' }],
  [/^(사범대|사범대학)$/, { text: '교육과' }],
];
const fieldOf = (word) => FIELDS.find(([re]) => re.test(word))?.[1] || null;
// '기계공학과'로 찾아도 '기계공학부'가 나오게 끝 글자를 뺀다.
const stem = (word) => word.replace(/학[과부]$/, '학');
export function parseField(text) {
  let track = null; const rest = [];
  for (const word of String(text || '').trim().split(/\s+/).filter(Boolean)) {
    const f = fieldOf(word);
    if (f?.track && !track) track = f.track; else rest.push(word);
  }
  // 두 낱말 넘게 쓰면 '경영학과 지역균형'처럼 원문 순서 그대로 찾는다.
  return { track, text: rest.length === 1 ? fieldOf(rest[0])?.text || stem(rest[0]) : rest.join(' ') };
}
const isUniversity = (t) => /(대|대학|대학교|대학교\(WISE\))$/.test(t) && !fieldOf(t);
export function splitWords(input) {
  const univ = [], field = [];
  for (const t of String(input || '').trim().split(/\s+/).filter(Boolean)) {
    if (field.length) { field.push(t); continue; }
    // 띄어쓰기 없이 붙여 쓴 '전북대의대', '서울대간호학과'
    const m = !fieldOf(t) && t.match(/^(.+?(?:대학교|대))([^학(].+)$/);
    if (m) { univ.push(m[1]); field.push(m[2]); } else (isUniversity(t) ? univ : field).push(t);
  }
  return { university: univ.join(' '), field: field.join(' ') };
}

// 본교와 따로 뽑는 캠퍼스는 학교 목록에서 따로 보여 준다.
const BRANCH = { 고려대학교: [/세종/, '세종', '세종'], 한양대학교: [/ERICA/, 'ERICA', '경기'], 연세대학교: [/미래/, '미래', '강원'], 건국대학교: [/글로컬/, '글로컬', '충북'] };
export const branchOf = (university, campus) => (BRANCH[university]?.[0].test(campus || '') ? BRANCH[university][1] : '');
export function groupSchools(rows) {
  const out = new Map();
  for (const r of rows) {
    const branch = branchOf(r.university, r.campus), key = `${r.university_id}|${branch}`;
    const g = out.get(key) || { id: r.university_id, name: r.university, branch, region: branch ? BRANCH[r.university][2] : r.region, programs: 0, units: new Set() };
    g.programs += r.programs; for (const u of r.units || []) g.units.add(u);
    out.set(key, g);
  }
  return [...out.values()].map((g) => ({ ...g, units: [...g.units].sort((a, b) => a.localeCompare(b, 'ko')) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ko') || a.branch.localeCompare(b.branch, 'ko'));
}
