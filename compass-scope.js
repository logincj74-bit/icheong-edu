// 합격나침반에 보일 대학. 원장이 정한 대상(2026-12-29 목록, 2027-01-01 확인)이 아닌 대학은 숨긴다.
// 자료와 계산 규칙은 지우지 않는다. 여기서 이름을 빼면 다시 보인다.
export const HIDDEN_UNIVERSITIES = ['상명대학교', '명지대학교', '광운대학교', '경기대학교', '성신여자대학교'];
export const inScope = (name) => !HIDDEN_UNIVERSITIES.includes(name);
export const scopedUnits = (units) => Object.fromEntries(Object.entries(units).filter(([name]) => inScope(name)));
