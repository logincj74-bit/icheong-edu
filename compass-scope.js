// 합격나침반에 보일 대학과 학과. 원장이 정한 대상(2026-12-29 목록, 2027-01-01 확인)이 아니면 숨긴다.
// 자료와 계산 규칙은 지우지 않는다. 여기서 이름을 빼면 다시 보인다.
export const HIDDEN_UNIVERSITIES = ['상명대학교', '명지대학교', '광운대학교', '경기대학교', '성신여자대학교'];
// 의대·약대·한의대·수의대만 보이는 대학. 일반 학과는 숨긴다.
export const MEDICAL_ONLY = {
  '연세대학교 미래캠퍼스': ['의예과'],
  '동국대학교(WISE)': ['의예과', '한의예과'],
  제주대학교: ['의예과', '약학과', '수의예과'],
  '고려대학교 세종캠퍼스': ['약학과'],
  '건국대학교 글로컬캠퍼스': ['의예과'],
  동덕여자대학교: ['약학과'],
};
export const inScope = (name) => !HIDDEN_UNIVERSITIES.includes(name);
// '한의예과(유형Ⅰ)'처럼 괄호가 붙은 이름은 앞의 학과 이름으로 본다.
export const unitInScope = (name, unit) => inScope(name) && (!MEDICAL_ONLY[name] || MEDICAL_ONLY[name].includes(String(unit || '').replace(/\(.*$/, '').trim()));
export const scopedUnits = (units) => Object.fromEntries(Object.entries(units).filter(([name]) => inScope(name)).map(([name, list]) => [name, MEDICAL_ONLY[name] ? list.filter((u) => unitInScope(name, u.unit)) : list]));
// 전형 자료는 대학 이름과 캠퍼스가 따로 적혀 있다.
const BRANCH = { 연세대학교: [/미래/, '연세대학교 미래캠퍼스'], 고려대학교: [/세종/, '고려대학교 세종캠퍼스'], 건국대학교: [/글로컬/, '건국대학교 글로컬캠퍼스'] };
export function programInScope({ university, campus, unit }) {
  const [pattern, branch] = BRANCH[university] || [];
  return unitInScope(pattern?.test(campus || '') ? branch : university, unit);
}
