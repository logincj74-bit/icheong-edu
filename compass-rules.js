// 합격나침반 구조화 환산 규칙 (군산대·전주대·전북대·원광대·우석대 + 조선대·전남대·충남대·충북대, 2028학년도 시행계획)
// 모든 수치는 공식 입학처 원문에서 확인한 것만 넣었다. 확인 안 된 값은 notes에 미확인으로 남긴다.
// 모집단위 목록·군·인원은 저장소 pending CSV(2028 시행계획 수집본, review_status=미확인)에서 가져왔다.

const KUNSAN_SOURCE = {
  title: '2028학년도 국립군산대학교 대학입학전형시행계획',
  url: 'https://www.kunsan.ac.kr/iphak/board/download.kunsan?boardId=BBS_0000041&menuCd=DOM_000001212001000000&paging=ok&startPage=1&dataSid=1378957&command=update&fileSid=181304',
  pages: '3쪽(변경사항), 14쪽(반영비율·영어 환산·한국사 가산점)',
  announcedOn: '2026-04-30',
  checkedOn: '2026-12-22',
};
const JEONJU_SOURCE = {
  title: '2028학년도 전주대학교 대학입학전형시행계획',
  url: 'https://www.jj.ac.kr/iphak/assistant/notice.do?mode=download&articleNo=522050&attachNo=268351',
  pages: '16~17쪽(반영비율·영어 환산·한국사 가산점·산출 예시)',
  announcedOn: '2026-04-30',
  checkedOn: '2026-12-22',
};
const KUNSAN_COMMON = {
  university: '국립군산대학교', admissionYear: 2028, docStage: '시행계획',
  status: 'confirmed', kind: 'weighted',
  englishGradeTable: { 1: 100, 2: 95, 3: 90, 4: 85, 5: 80, 6: 75, 7: 70, 8: 65, 9: 60 },
  historyBonusTable: { 1: 5, 2: 4.5, 3: 4, 4: 3.5, 5: 3, 6: 2.5, 7: 2, 8: 1.5, 9: 1 },
  inquiry: { mode: 'average', requiredCount: 2, allowedTypes: ['social', 'science'] },
  scale: { base: 0, multiplier: 1, label: '가중 백분위 합 + 한국사 가산점 (시행계획 기준)' },
  roundingDecimals: null,
  source: KUNSAN_SOURCE,
};
const JEONJU_COMMON = {
  university: '전주대학교', admissionYear: 2028, docStage: '시행계획',
  status: 'confirmed', kind: 'topN',
  coreAreas: ['korean', 'math', 'english'], topCount: 2, coreWeight: 0.40, inquiryWeight: 0.20,
  englishGradeTable: { 1: 100, 2: 97, 3: 94, 4: 91, 5: 88, 6: 85, 7: 82, 8: 79, 9: 76 },
  historyBonusTable: { 1: 10, 2: 10, 3: 10, 4: 10, 5: 10, 6: 9, 7: 8, 8: 7, 9: 6 },
  inquiry: { mode: 'top', requiredCount: 1, topCount: 1, allowedTypes: ['social', 'science', 'vocational'] },
  scale: { base: 700, multiplier: 3, label: '전형총점 1,000점 기준 (기본점수 700 + 실질반영 300 + 한국사 가산점)' },
  roundingDecimals: null,
  source: JEONJU_SOURCE,
};

export const COMPASS_RULES = [
  { ...KUNSAN_COMMON, id: 'kunsan-2028-humanities', track: 'humanities',
    trackLabel: '인문·사회계열/해양경찰학부', program: '정시 다군 일반전형(수능위주) · 인문·사회계열/해양경찰학부',
    weights: { korean: 0.30, math: 0.20, english: 0.30, inquiry: 0.20 },
    notes: [
      '탐구는 사회/과학 평균 반영, 직업탐구 미반영 (2028 변경).',
      '자연·공학계열 과학탐구 가산점은 2028부터 미반영으로 변경됐다.',
      '1,000점 만점 환산식과 반올림 규칙은 시행계획에 명시되지 않아 미확인이다. 모집요강 확인 전에는 가중 백분위 기준으로만 표시한다.',
      '모집단위별 계열(인문·사회/자연·공학) 구분표는 시행계획에 없어, 계열은 사용자가 선택한다. 자율전공학부·해양경찰학부만 원문에 명시돼 있다.',
    ] },
  { ...KUNSAN_COMMON, id: 'kunsan-2028-natural', track: 'natural',
    trackLabel: '자연과학·공학계열', program: '정시 다군 일반전형(수능위주) · 자연과학·공학계열(해양경찰학부 제외)',
    weights: { korean: 0.20, math: 0.30, english: 0.30, inquiry: 0.20 },
    notes: [
      '탐구는 사회/과학 평균 반영, 직업탐구 미반영 (2028 변경).',
      '과학탐구 가산점은 2028부터 미반영으로 변경됐다.',
      '1,000점 만점 환산식과 반올림 규칙은 시행계획에 명시되지 않아 미확인이다.',
    ] },
  { ...KUNSAN_COMMON, id: 'kunsan-2028-autonomous', track: 'autonomous',
    trackLabel: '자율전공학부', program: '정시 다군 일반전형(수능위주) · 자율전공학부',
    weights: { korean: 0.25, math: 0.25, english: 0.30, inquiry: 0.20 },
    notes: ['1,000점 만점 환산식과 반올림 규칙은 시행계획에 명시되지 않아 미확인이다.'] },
  { ...JEONJU_COMMON, id: 'jeonju-2028-general', track: 'general', requiredArea: null,
    program: '정시 수능(일반학생전형) · 전 모집단위(수학교육과·과학교육과 제외)',
    notes: [
      '국어·수학·영어 중 상위 2개 영역 각 40% + 탐구(통합사회/통합과학/직업탐구) 상위 1과목 20%, 백분위 활용.',
      '한국사 가산점 표는 1~5등급 병합 칸(+10점)으로 읽었으며, 2026·2027 공식 모집요강의 동일 표(10~6점)와 일치한다.',
      '반올림 규칙은 시행계획에 명시되지 않아 미확인이다. 산출 예시(963.2점)와 엔진 결과가 일치함을 테스트로 확인했다.',
      '한국사 필수 응시. 수능최저학력기준 없음.',
    ] },
  { ...JEONJU_COMMON, id: 'jeonju-2028-math-required', track: 'mathRequired', requiredArea: 'math',
    program: '정시 수능(일반학생전형) · 수학교육과·과학교육과 (수학 필수)',
    notes: ['수학 영역 1개 필수 + 국어·영어 중 상위 1개 40% + 탐구 상위 1과목 20%.'] },
];


// ---- 조선대·전남대·충남대·충북대 (2028 시행계획, 2026-12-22 수집 PR #169·#171·#173·#174) ----
// 조선대·전남대 수집분은 main 병합(#172), 충남대·충북대는 병합 전 수집 CSV 기준이다.
// 표준점수 세부 산출식이 원문에 없는 전남대·충남대는 formulaMissing으로 총점 계산을 보류한다.
// 한국사 가산/감점 구간은 2026-12-22 원문 표 병합 셀을 시각 확인해 확정했다(조선 20쪽·전남 24쪽·충남 33쪽).
// 전남·충남 표준점수 산출식, 조선·충남 반올림, 충북 최고 표준점수 정의는 2028 시행계획 원문에 없음이 확정됐다(같은 날 전수 검색).
const CHOSUN_SOURCE = { title: '2028학년도 조선대학교 대학입학전형 기본계획(안) 수정 공고', url: 'https://i.chosun.ac.kr/r/VU1kbaO8Y0aR', pages: '20~21쪽(정시 반영방법·가중치·영어 환산·한국사 가산)', announcedOn: '2026-08-31', checkedOn: '2026-12-22' };
const CHONNAM_SOURCE = { title: '2028학년도 전남대학교 입학전형 시행계획(안)', url: 'https://admission.jnu.ac.kr/Data/tmfiles/admission/doc/2028/2028plan-260618.pdf', pages: '22~24쪽(반영 영역·배점·영어/한국사 등급점수)', announcedOn: '2026-06-18', checkedOn: '2026-12-22' };
const CHUNGNAM_SOURCE = { title: '2028학년도 충남대학교 대학입학전형 시행계획', url: 'https://ipsi.cnu.ac.kr/_prog/_board/common/download.php?code=notice_faculty&ntt_no=2025645&atch_no=1', pages: '본문 27~33쪽(전형 구성·영역 비율·영어/한국사 감점)', announcedOn: '2026-04-30', checkedOn: '2026-12-22' };
const CHUNGBUK_SOURCE = { title: '2028학년도 충북대학교 대학입학전형 시행계획', url: 'https://ipsi.chungbuk.ac.kr/cmm/fms/FileDown.do?atchFileId=FILE_000000000003240QCiQq&fileSn=0', pages: '본문 15~18쪽(영역 비율·기본/실질반영점수·산출식·영어 등급점수)', announcedOn: '2026-04-30', checkedOn: '2026-12-22' };

const pct = (area, maxPoints) => ({ area, maxPoints, metric: 'percentile' });
const stdMissing = (area, maxPoints) => ({ area, maxPoints, metric: 'standard', formulaMissing: true });
const inqPct = (maxPoints, allowedTypes = ['social', 'science']) => ({ area: 'inquiry', maxPoints, metric: 'percentile', inquiry: { mode: 'top', topCount: 1, requiredCount: 1, allowedTypes } });
const inqStdMissing = (maxPoints, mode = 'top', need = 1) => ({ area: 'inquiry', maxPoints, metric: 'standard', formulaMissing: true, inquiry: { mode, topCount: 1, requiredCount: need, allowedTypes: ['social', 'science', 'vocational'] } });
const engPts = (maxPoints) => ({ area: 'english', maxPoints, metric: 'englishPoints' });

const CHOSUN_COMMON = {
  university: '조선대학교', admissionYear: 2028, docStage: '시행계획', status: 'confirmed', kind: 'points',
  englishGradeTable: { 1: 200, 2: 195, 3: 190, 4: 185, 5: 180, 6: 175, 7: 170, 8: 165, 9: 0 },
  historyBonusTable: { 1: 10, 2: 10, 3: 10, 4: 9, 5: 9, 6: 9, 7: 8, 8: 8, 9: 8 },
  scale: { base: 0, multiplier: 1, label: '전형총점 800점 기준 + 한국사 가산점 (원문 20쪽: 1~3등급 10점, 4~6등급 9점, 7~9등급 8점)' },
  roundingDecimals: null, source: CHOSUN_SOURCE,
};
const CHONNAM_COMMON = {
  university: '전남대학교', admissionYear: 2028, docStage: '시행계획', status: 'confirmed', kind: 'points',
  historyBonusTable: { 1: 10, 2: 10, 3: 10, 4: 10, 5: 10, 6: 9, 7: 8, 8: 7, 9: 0 },
  scale: { base: 0, multiplier: 1, label: '전형총점 1,000점 기준 + 한국사 가산점 (원문 24쪽: 1~5등급 10점, 6등급 9점, 7등급 8점, 8등급 7점, 9등급 0점)' },
  roundingDecimals: 3, source: CHONNAM_SOURCE,
};
const CHUNGNAM_COMMON = {
  university: '충남대학교', admissionYear: 2028, docStage: '시행계획', status: 'confirmed', kind: 'points',
  historyBonusTable: { 1: 0, 2: 0, 3: 0, 4: -1, 5: -1, 6: -1, 7: -2, 8: -2, 9: -2 },
  scale: { base: 0, multiplier: 1, label: '수능 반영총점 300점 기준 (교과·출결 미반영, 한국사 감점 원문 33쪽: 1~3등급 0점, 4~6등급 -1점, 7~9등급 -2점)' },
  roundingDecimals: null, source: CHUNGNAM_SOURCE,
  excludedNotes: [
    '학생부 교과 15%·비교과(출결) 5%는 입력이 없어 반영하지 않았습니다. 수능 부분만이며 전형총점이 아닙니다.',
  ],
};
const CHUNGBUK_COMMON = {
  university: '충북대학교', admissionYear: 2028, docStage: '시행계획', status: 'confirmed', kind: 'points',
  englishGradeTable: { 1: 10, 2: 9.5, 3: 9, 4: 8, 5: 7, 6: 6, 7: 4.5, 8: 2.5, 9: 0 },
  scale: { base: 0, multiplier: 1, label: '전형총점 1,000점 기준 (기본점수 800 + 실질반영 200)' },
  roundingDecimals: 2, source: CHUNGBUK_SOURCE,
};
const ratio = (area, maxPoints, base, real) => ({ area, maxPoints, base, real, metric: 'standardRatio' });
const inqRatio = (area, maxPoints, base, real, type) => ({ area, maxPoints, base, real, metric: 'standardRatio', inquiry: { mode: 'top', topCount: 1, requiredCount: 1, allowedTypes: [type] } });

COMPASS_RULES.push(
  { ...CHOSUN_COMMON, id: 'chosun-2028-humanities', track: 'humanities', trackLabel: '인문계',
    program: '정시 가군 수능(일반·지역인재) · 인문계',
    pointAreas: [pct('korean', 240), pct('math', 200), engPts(200), inqPct(160)],
    notes: ['국어·수학·탐구 백분위, 영어 등급환산(200~165점, 9등급 0점). 탐구 통합사회·통합과학 중 우수 1과목, 직업탐구 미반영.', '계열별 모집단위 분류표는 원문에 없고, 정시 반올림 규칙도 원문에 없음 확정(2026-12-22) — 계열은 사용자가 선택합니다.'] },
  { ...CHOSUN_COMMON, id: 'chosun-2028-natural', track: 'natural', trackLabel: '자연계 (의예·치의예·약학 제외)',
    program: '정시 가군 수능(일반·지역인재) · 자연계',
    pointAreas: [pct('korean', 200), pct('math', 240), engPts(200), inqPct(160)],
    notes: ['탐구 통합사회·통합과학 중 우수 1과목, 직업탐구 미반영.', '계열 분류표 없음·반올림 원문에 없음 확정 — 계열은 사용자가 선택합니다.'] },
  { ...CHOSUN_COMMON, id: 'chosun-2028-medical', track: 'medical', trackLabel: '의예과·치의예과·약학과',
    program: '정시 가군 수능(일반·지역인재) · 의예과·치의예과·약학과',
    pointAreas: [pct('korean', 200), pct('math', 280), engPts(200), inqPct(120, ['science'])],
    notes: ['탐구는 통합과학만 반영합니다. 미응시 영역이 있으면 부적격입니다(원문).', '정시 반올림 규칙은 원문에 없음 확정(2026-12-22)입니다.'] },
  { ...CHOSUN_COMMON, id: 'chosun-2028-integrated', track: 'integrated', trackLabel: '통합계열',
    program: '정시 가군 수능 · 통합계열',
    pointAreas: [pct('korean', 200), pct('math', 200), engPts(200), inqPct(200)],
    notes: ['각 영역 25%. 계열 분류표 없음·반올림 원문에 없음 확정 — 계열은 사용자가 선택합니다.'] },
  { ...CHOSUN_COMMON, id: 'chosun-2028-arts', track: 'arts', trackLabel: '예체능계·라이프케어(실기)',
    program: '정시 실기 · 예체능계 (수학 미반영)',
    pointAreas: [pct('korean', 400), engPts(200), inqPct(200)],
    excludedNotes: ['실기 점수는 입력이 없어 반영하지 않았습니다. 수능 부분만입니다.'],
    notes: ['국어 50%·영어 25%·탐구 25%, 수학 미반영.'] },

  { ...CHONNAM_COMMON, id: 'chonnam-2028-humanities', track: 'humanities', trackLabel: '인문·인문자연계',
    program: '정시 수능위주 · 인문·인문자연계',
    englishGradeTable: { 1: 200, 2: 195, 3: 190, 4: 185, 5: 180, 6: 165, 7: 150, 8: 130, 9: 0 },
    pointAreas: [stdMissing('korean', 400), stdMissing('math', 300), inqStdMissing(100), engPts(200)],
    notes: ['국어·수학·탐구 표준점수, 영어·한국사 등급점수. 탐구 높은 1과목(사탐/과탐/직탐).', '표준점수→반영점수 세부 산출식은 시행계획 원문에 없음 확정(2026-12-22, 23~24쪽은 배점·등급점수만 기재), 계열 분류표도 없음 — 모집요강 확인 전 총점을 계산하지 않습니다.'] },
  { ...CHONNAM_COMMON, id: 'chonnam-2028-natural', track: 'natural', trackLabel: '자연계',
    program: '정시 수능위주 · 자연계',
    englishGradeTable: { 1: 200, 2: 195, 3: 190, 4: 185, 5: 180, 6: 165, 7: 150, 8: 130, 9: 0 },
    pointAreas: [stdMissing('korean', 300), stdMissing('math', 400), inqStdMissing(100), engPts(200)],
    notes: ['탐구 높은 1과목. 표준점수 세부 산출식 원문에 없음 확정·계열 분류표 없음 — 총점 계산 보류.'] },
  { ...CHONNAM_COMMON, id: 'chonnam-2028-medical', track: 'medical', trackLabel: '수의·약학·의과·치의학전문 (탐구 2과목 평균)',
    program: '정시 수능위주 · 수의과대학·약학대학·의과대학·치의학전문대학원',
    englishGradeTable: { 1: 200, 2: 195, 3: 190, 4: 185, 5: 180, 6: 165, 7: 150, 8: 130, 9: 0 },
    pointAreas: [stdMissing('korean', 300), stdMissing('math', 400), inqStdMissing(100, 'average', 2), engPts(200)],
    notes: ['탐구 2개 과목(사탐/과탐) 평균 반영. 표준점수 세부 산출식 원문에 없음 확정 — 총점 계산 보류.'] },
  { ...CHONNAM_COMMON, id: 'chonnam-2028-arts-theory', track: 'artsTheory', trackLabel: '미술학과(이론전공)',
    program: '정시 수능위주 · 미술학과(이론전공, 수학 미반영)',
    englishGradeTable: { 1: 300, 2: 292.5, 3: 285, 4: 277.5, 5: 270, 6: 247.5, 7: 225, 8: 195, 9: 0 },
    pointAreas: [stdMissing('korean', 500), inqStdMissing(200), engPts(300)],
    notes: ['표준점수 세부 산출식 원문에 없음 확정 — 총점 계산 보류.'] },
  { ...CHONNAM_COMMON, id: 'chonnam-2028-music-edu', track: 'musicEdu', trackLabel: '음악교육과 (수능 800+실기 200)',
    program: '정시 예체능 · 음악교육과',
    englishGradeTable: { 1: 240, 2: 234, 3: 228, 4: 222, 5: 216, 6: 198, 7: 180, 8: 156, 9: 0 },
    pointAreas: [stdMissing('korean', 400), inqStdMissing(160), engPts(240)],
    excludedNotes: ['실기 200점은 입력이 없어 반영하지 않았습니다.'],
    notes: ['표준점수 세부 산출식 원문에 없음 확정 — 총점 계산 보류.'] },
  { ...CHONNAM_COMMON, id: 'chonnam-2028-physical-edu', track: 'physicalEdu', trackLabel: '체육교육과 (수능 800+실기 200)',
    program: '정시 예체능 · 체육교육과',
    englishGradeTable: { 1: 160, 2: 156, 3: 152, 4: 148, 5: 144, 6: 132, 7: 120, 8: 104, 9: 0 },
    pointAreas: [stdMissing('korean', 320), stdMissing('math', 240), inqStdMissing(80), engPts(160)],
    excludedNotes: ['실기 200점은 입력이 없어 반영하지 않았습니다.'],
    notes: ['표준점수 세부 산출식 원문에 없음 확정 — 총점 계산 보류.'] },
  { ...CHONNAM_COMMON, id: 'chonnam-2028-arts-practical', track: 'artsPractical', trackLabel: '예술 실기 (수능 300+실기 700)',
    program: '정시 예체능 실기 · 미술(이론 제외)·국악·음악·디자인학과',
    englishGradeTable: { 1: 90, 2: 87.75, 3: 85.5, 4: 83.25, 5: 81, 6: 74.25, 7: 67.5, 8: 58.5, 9: 0 },
    pointAreas: [stdMissing('korean', 150), inqStdMissing(60), engPts(90)],
    excludedNotes: ['실기 700점은 입력이 없어 반영하지 않았습니다.'],
    notes: ['표준점수 세부 산출식 원문에 없음 확정 — 총점 계산 보류.'] },

  { ...CHUNGNAM_COMMON, id: 'chungnam-2028-humanities', track: 'humanities', trackLabel: '인문계',
    program: '정시 수능 일반·지역인재 · 인문계 단과대학',
    englishGradeTable: { 1: 0, 2: -2, 3: -5, 4: -8, 5: -11, 6: -14, 7: -18, 8: -22, 9: -26 },
    pointAreas: [stdMissing('korean', 120), stdMissing('math', 90),
      { area: 'inquirySocial', maxPoints: 45, metric: 'standard', formulaMissing: true, inquiry: { mode: 'top', topCount: 1, requiredCount: 1, allowedTypes: ['social', 'vocational'] } },
      { area: 'inquiryScience', maxPoints: 45, metric: 'standard', formulaMissing: true, inquiry: { mode: 'top', topCount: 1, requiredCount: 1, allowedTypes: ['science', 'vocational'] } },
      { area: 'english', maxPoints: 0, metric: 'englishDeduction' }],
    notes: ['수능 300점(80%)+교과 15%+출결 5%. 표준점수 활용, 영어 등급 감점.', '표준점수 세부 산출식·탐구 과목 수 규칙·계열 분류표 없음·반올림 원문에 없음 확정 — 총점 계산 보류. 직업탐구는 탐구 합산 비율 반영(원문)이나 세부 방식 미확인입니다.'] },
  { ...CHUNGNAM_COMMON, id: 'chungnam-2028-natural', track: 'natural', trackLabel: '자연계',
    program: '정시 수능 일반·지역인재 · 자연계 단과대학',
    englishGradeTable: { 1: 0, 2: -2, 3: -5, 4: -8, 5: -11, 6: -14, 7: -18, 8: -22, 9: -26 },
    pointAreas: [stdMissing('korean', 90), stdMissing('math', 120),
      { area: 'inquirySocial', maxPoints: 30, metric: 'standard', formulaMissing: true, inquiry: { mode: 'top', topCount: 1, requiredCount: 1, allowedTypes: ['social', 'vocational'] } },
      { area: 'inquiryScience', maxPoints: 60, metric: 'standard', formulaMissing: true, inquiry: { mode: 'top', topCount: 1, requiredCount: 1, allowedTypes: ['science', 'vocational'] } },
      { area: 'english', maxPoints: 0, metric: 'englishDeduction' }],
    notes: ['표준점수 세부 산출식 원문에 없음 확정 등 — 총점 계산 보류.'] },
  { ...CHUNGNAM_COMMON, id: 'chungnam-2028-autonomous', track: 'autonomous', trackLabel: '자율전공융합학부',
    program: '정시 수능 일반·지역인재 · 자율전공융합학부',
    englishGradeTable: { 1: 0, 2: -2, 3: -5, 4: -8, 5: -11, 6: -14, 7: -18, 8: -22, 9: -26 },
    pointAreas: [stdMissing('korean', 105), stdMissing('math', 105),
      { area: 'inquirySocial', maxPoints: 45, metric: 'standard', formulaMissing: true, inquiry: { mode: 'top', topCount: 1, requiredCount: 1, allowedTypes: ['social', 'vocational'] } },
      { area: 'inquiryScience', maxPoints: 45, metric: 'standard', formulaMissing: true, inquiry: { mode: 'top', topCount: 1, requiredCount: 1, allowedTypes: ['science', 'vocational'] } },
      { area: 'english', maxPoints: 0, metric: 'englishDeduction' }],
    notes: ['표준점수 세부 산출식 원문에 없음 확정 등 — 총점 계산 보류.'] },
  { ...CHUNGNAM_COMMON, id: 'chungnam-2028-physical', track: 'physical', trackLabel: '체육계 (스포츠과학과 포함)',
    program: '정시 수능 · 체육계',
    englishGradeTable: { 1: 0, 2: -1.5, 3: -3, 4: -4.5, 5: -6, 6: -7.5, 7: -9, 8: -10.5, 9: -12 },
    pointAreas: [stdMissing('korean', 120), stdMissing('math', 90),
      { area: 'inquirySocial', maxPoints: 45, metric: 'standard', formulaMissing: true, inquiry: { mode: 'top', topCount: 1, requiredCount: 1, allowedTypes: ['social', 'vocational'] } },
      { area: 'inquiryScience', maxPoints: 45, metric: 'standard', formulaMissing: true, inquiry: { mode: 'top', topCount: 1, requiredCount: 1, allowedTypes: ['science', 'vocational'] } },
      { area: 'english', maxPoints: 0, metric: 'englishDeduction' }],
    notes: ['체육교육과 가군은 2단계 실기 25% 포함(원문). 표준점수 세부 산출식 원문에 없음 확정 — 총점 계산 보류.'] },
  { ...CHUNGNAM_COMMON, id: 'chungnam-2028-arts', track: 'arts', trackLabel: '음악·무용·미술계 (수능 100점)',
    program: '정시 실기 · 음악/무용/미술계열 (수학 미반영)',
    englishGradeTable: { 1: 0, 2: -1, 3: -2, 4: -3, 5: -4, 6: -5, 7: -6, 8: -7, 9: -8 },
    scale: { base: 0, multiplier: 1, label: '수능 반영총점 100점 기준 (교과·출결·실기 미반영)' },
    pointAreas: [stdMissing('korean', 60),
      { area: 'inquirySocial', maxPoints: 20, metric: 'standard', formulaMissing: true, inquiry: { mode: 'top', topCount: 1, requiredCount: 1, allowedTypes: ['social', 'vocational'] } },
      { area: 'inquiryScience', maxPoints: 20, metric: 'standard', formulaMissing: true, inquiry: { mode: 'top', topCount: 1, requiredCount: 1, allowedTypes: ['science', 'vocational'] } },
      { area: 'english', maxPoints: 0, metric: 'englishDeduction' }],
    excludedNotes: [...CHUNGNAM_COMMON.excludedNotes, '실기 점수는 입력이 없어 반영하지 않았습니다.'],
    notes: ['표준점수 세부 산출식 원문에 없음 확정 — 총점 계산 보류.'] },

  { ...CHUNGBUK_COMMON, id: 'chungbuk-2028-humanities', track: 'humanities', trackLabel: '인문계',
    program: '정시 수능 · 인문계 (수능 1,000점 100%)',
    pointAreas: [ratio('korean', 300, 240, 60), ratio('math', 200, 160, 40),
      { area: 'english', maxPoints: 200, base: 160, real: 40, metric: 'englishGradeScore' },
      inqRatio('inquirySocial', 200, 160, 40, 'social'), inqRatio('inquiryScience', 100, 80, 20, 'science')],
    notes: ['국·수·탐구 = 기본점수 + (취득 표준점수/최고 표준점수)×실질반영점수. 사회·과학 탐구 분리 산출. 한국사 필수 응시·성적 미포함.', '최고 표준점수 정의는 원문에 없음 확정(2026-12-22, 18쪽 산출식의 분모로만 기재), 탐구 과목 수 규칙 미확인 — 최고 표준점수는 입력값으로 받습니다. 총점 소수점 셋째자리 반올림.'] },
  { ...CHUNGBUK_COMMON, id: 'chungbuk-2028-natural', track: 'natural', trackLabel: '자연계',
    program: '정시 수능 · 자연계 (수능 1,000점 100%)',
    pointAreas: [ratio('korean', 200, 160, 40), ratio('math', 300, 240, 60),
      { area: 'english', maxPoints: 200, base: 160, real: 40, metric: 'englishGradeScore' },
      inqRatio('inquirySocial', 100, 80, 20, 'social'), inqRatio('inquiryScience', 200, 160, 40, 'science')],
    notes: ['자연계 직업탐구 미반영(특성화고출신자 제외). 최고 표준점수 정의 원문에 없음 확정·탐구 과목 수 미확인.'] },
  { ...CHUNGBUK_COMMON, id: 'chungbuk-2028-arts', track: 'arts', trackLabel: '예체능계 실기/실적 (수능 500+실기 500)',
    program: '정시 실기/실적 나군 · 디자인·미술학과 (수학 미반영)',
    scale: { base: 0, multiplier: 1, label: '수능 반영총점 500점 기준 (실기 500점 미반영)' },
    pointAreas: [ratio('korean', 200, 120, 80),
      { area: 'english', maxPoints: 100, base: 60, real: 40, metric: 'englishGradeScore' },
      inqRatio('inquirySocial', 100, 60, 40, 'social'), inqRatio('inquiryScience', 100, 60, 40, 'science')],
    excludedNotes: ['실기 500점은 입력이 없어 반영하지 않았습니다. 수능 부분만이며 전형총점이 아닙니다.'],
    notes: ['기본점수 300 + 실질반영 200. 체육교육과(수능 650+실기 350)는 영역 비율 세부 미확인이라 규칙을 만들지 않았습니다.'] },
);

// ---- 전북대·원광대·우석대 (2028 시행계획, 메모 PR #183의 핵심 표를 공식본에서 대조) ----
const JBNU_SOURCE = { title: '2028학년도 전북대학교 대학입학전형 시행계획 (26년 8월 1차 수정)', url: 'https://enter.jbnu.ac.kr/detail.do?menuurl=69HsiUDd88Yz%2F6q8AbV4%2BA%3D%3D&board_seq=43577&categoryid=22', pages: '인쇄 54~55쪽(산출식·영어 환산·반영비율·한국사 감점)', announcedOn: '2026-08-04', checkedOn: '2026-12-22' };
const WKU_SOURCE = { title: '2028학년도 원광대학교 입학전형 시행계획(안) V2.1', url: 'https://ipsi.wku.ac.kr/file/download.do?sfn=20260910032421442_2028%ed%95%99%eb%85%84%eb%8f%84+%ec%9b%90%ea%b4%91%eb%8c%80%ed%95%99%ea%b5%90+%ec%9e%85%ed%95%99%ec%a0%84%ed%98%95+%ec%8b%9c%ed%96%89%ea%b3%84%ed%9a%8d(%ec%95%88)_%ea%b2%8c%ec%8b%9c%ec%9a%a9_V2.1.pdf&ofn=2028%ed%95%99%eb%85%84%eb%8f%84+%ec%9b%90%ea%b4%91%eb%8c%80%ed%95%99%ea%b5%90+%ec%9e%85%ed%95%99%ec%a0%84%ed%98%95+%ec%8b%9c%ed%96%89%ea%b3%84%ed%9a%8d(%ec%95%88)_%ea%b2%8c%ec%8b%9c%ec%9a%a9_V2.1.pdf', pages: '인쇄 19·25쪽(반영비율·영어/한국사 환산)', announcedOn: '2026-03', checkedOn: '2026-12-22' };
const WSU_SOURCE = { title: '2028학년도 우석대학교 대학입학전형 시행계획', url: 'https://enter.woosuk.ac.kr/main/filedown.php?menu=42&no=2578', pages: '인쇄 9쪽(반영비율·영어 환산·한국사 가산)', announcedOn: '2026-04-29', checkedOn: '2026-12-22' };

// 전북대: 변환점수(백분위×5)×반영비율. 탐구는 사회·과학을 따로 반영, 직업탐구 미반영.
const JBNU_HISTORY = { 1: 0, 2: 0, 3: 0, 4: 0, 5: -5, 6: -6, 7: -7, 8: -8, 9: -10 };
const jbnuRule = (track, trackLabel, [k, m, e, so, sc], full = 500, extra = {}) => {
  const english = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.2, 0];
  const points = (ratio) => (full * ratio) / 100;
  const inq = (area, ratio, type) => ({ area, maxPoints: points(ratio), metric: 'percentile', inquiry: { mode: 'top', topCount: 1, requiredCount: 1, allowedTypes: [type] } });
  return {
    university: '전북대학교', admissionYear: 2028, docStage: '시행계획', status: 'confirmed', kind: 'points',
    id: `jbnu-2028-${track}`, track, trackLabel, program: `정시 수능 · ${trackLabel}`,
    englishGradeTable: Object.fromEntries(english.map((v, i) => [i + 1, (points(e) * v * 10) / 10])),
    pointAreas: [pct('korean', points(k)), ...(m ? [pct('math', points(m))] : []), engPts(points(e)), inq('inquirySocial', so, 'social'), inq('inquiryScience', sc, 'science')],
    historyBonusTable: JBNU_HISTORY,
    scale: { base: 500, multiplier: 1, label: '전형총점 1,000점 기준 (기본점수 500 + 수능 500, 한국사 감점)' },
    roundingDecimals: null, source: JBNU_SOURCE,
    notes: ['사회·과학 탐구를 각각 반영하고 직업탐구는 반영하지 않아요. 반영 영역을 모두 응시해야 지원할 수 있어요.', '반올림 규칙과 한국사 감점을 빼는 위치는 원문에 없어요.'],
    ...extra,
  };
};
const jbnuSports = { historyBonusTable: undefined, scale: { base: 500, multiplier: 1, label: '기본점수 500 + 수능 반영점수 (실기 미반영)' } };

const WKU_ENGLISH = [100, 97, 93, 88, 83, 78, 73, 68, 63];
const wkuRule = (track, trackLabel, factor, excluded, withHistory, label) => ({
  university: '원광대학교', admissionYear: 2028, docStage: '시행계획', status: 'confirmed', kind: 'points',
  id: `wku-2028-${track}`, track, trackLabel, program: `정시 · ${trackLabel}`,
  englishGradeTable: Object.fromEntries(WKU_ENGLISH.map((v, i) => [i + 1, v * factor])),
  pointAreas: [pct('korean', 100 * factor), pct('math', 100 * factor), engPts(100 * factor),
    { area: 'inquiry', maxPoints: 100 * factor, metric: 'percentile', inquiry: { mode: 'average', requiredCount: 2, allowedTypes: ['social', 'science'] } }],
  ...(withHistory ? { historyBonusTable: { 1: 5, 2: 5, 3: 5, 4: 5, 5: 5, 6: 4, 7: 3, 8: 2, 9: 1 } } : {}),
  scale: { base: 0, multiplier: 1, label }, roundingDecimals: null, source: WKU_SOURCE,
  excludedNotes: excluded,
  notes: ['탐구는 통합사회·통합과학 2과목 백분위 평균이에요. 지정 영역 미응시는 0점, 의·치·한·약은 불합격이에요.', '반올림 규칙은 원문에 없어요.'],
});

const WSU_COMMON = {
  university: '우석대학교', admissionYear: 2028, docStage: '시행계획', status: 'confirmed',
  englishGradeTable: { 1: 100, 2: 95, 3: 90, 4: 85, 5: 80, 6: 75, 7: 70, 8: 65, 9: 60 },
  scale: { base: 0, multiplier: 1, label: '가중 백분위 (400점 환산식과 한국사 합산 방식은 원문에 없음)' },
  roundingDecimals: null, source: WSU_SOURCE,
  excludedNotes: ['한국사 가산점(1~5등급 5점, 6등급 4점, 7등급 3점, 8등급 2점, 9등급 1점)은 합산 방식이 원문에 없어 더하지 않았어요.'],
};

COMPASS_RULES.push(
  jbnuRule('a', '경상·교육학·사회과교육·어문·사회과학·인문계열', [30, 20, 20, 20, 10]),
  jbnuRule('b', '수학과학교육계열', [15, 30, 20, 5, 30]),
  jbnuRule('c', '생활과학계열', [25, 25, 20, 15, 15]),
  jbnuRule('d', '공학·농생명·약학·의예·치의예 등', [20, 30, 20, 5, 25]),
  jbnuRule('e', '간호·수의예·자연과학1·환경생명자원', [20, 30, 20, 10, 20]),
  jbnuRule('f', '융합자율전공학부', [30, 20, 20, 15, 15]),
  jbnuRule('pe', '체육교육과 (1단계 수능 400)', [30, 20, 20, 15, 15], 400, { ...jbnuSports, excludedNotes: ['2단계 실기 100점은 반영하지 않았어요.', '한국사 감점의 1단계 적용 여부는 원문에 없어 빼지 않았어요.'] }),
  jbnuRule('sports', '스포츠과학과 (수능 350, 수학 미반영)', [60, 0, 20, 10, 10], 350, { ...jbnuSports, excludedNotes: ['실기 150점은 반영하지 않았어요.', '한국사 감점 적용 여부는 원문에 없어 빼지 않았어요.'] }),
  wkuRule('general', '일반전형', 1, ['학생부 100점(교과 90·출결 10)은 반영하지 않았어요. 수능 부분만이며 전형총점이 아니에요.'], true, '수능 반영 400점 + 한국사 가산점 (학생부 100점 미반영)'),
  wkuRule('pe', '체육교육과', 0.625, ['학생부 100점과 실기 150점은 반영하지 않았어요.', '한국사 가산점에 비율을 곱하는지 원문에 없어 더하지 않았어요.'], false, '수능 반영 250점 (학생부·실기·한국사 미반영)'),
  wkuRule('practical', '실기전형', 0.375, ['학생부 100점과 실기 250점은 반영하지 않았어요.', '한국사 가산점에 비율을 곱하는지 원문에 없어 더하지 않았어요.'], false, '수능 반영 150점 (학생부·실기·한국사 미반영)'),
  { ...WSU_COMMON, id: 'wsu-2028-medical', track: 'medical', trackLabel: '약학·한약학·한의예과', program: '정시 가군 수능위주 · 약학·한약학·한의예과', kind: 'weighted',
    weights: { korean: 0.20, math: 0.30, english: 0.20, inquiry: 0.30 },
    inquiry: { mode: 'average', requiredCount: 2, allowedTypes: ['social', 'science'] },
    notes: ['탐구는 사회·과학 2과목 평균이에요. 직업탐구 응시자는 지원할 수 없어요.'] },
  { ...WSU_COMMON, id: 'wsu-2028-nursing', track: 'nursing', trackLabel: '간호학과', program: '정시 가군 수능위주 · 간호학과', kind: 'topN',
    coreAreas: ['korean', 'math', 'english'], topCount: 2, coreWeight: 0.35, inquiryWeight: 0.30,
    inquiry: { mode: 'top', requiredCount: 1, topCount: 1, allowedTypes: ['social', 'science'] },
    notes: ['국·수·영 중 상위 2개 영역 각 35% + 탐구 1과목 30%예요.', '탐구는 높은 과목을 쓰고 영어는 환산점수로 비교한다고 가정했어요(원문에 기준 문구 없음). 직업탐구 반영 여부도 원문에 없어요.'] },
);
for (const r of COMPASS_RULES) {
  if (!r.notes.some((n) => n.includes('학교폭력'))) r.notes.push('학교폭력 조치사항 감점은 반영하지 않은 값이에요.');
}

// 학교폭력 조치사항 감점은 계산에 넣지 않는다(해당자만 적용).
for (const r of COMPASS_RULES) r.notes.push('학교폭력 조치사항 감점은 반영하지 않은 값이에요.');

export const COMPASS_UNITS = {
  '국립군산대학교': [
  {
    "unit": "컴퓨터소프트웨어특성화대학",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "생명과학과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "해양수산공공인재학과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "해양생명과학과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "해양생물자원학과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "수산생명의학과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "식품영양학과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "기관공학과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "식품생명공학과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "경영학부",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "국제물류학과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "무역학과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "회계학부",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "금융부동산경제학과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "벤처창업학과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "자율전공학부",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "전자공학과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "전기공학과",
    "group": "다",
    "quota": 6
  },
  {
    "unit": "신소재공학과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "화학공학과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "환경공학과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "토목공학과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "해양건설공학과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "첨단과학기술학부",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "수학과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "국어국문학과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "영어영문학과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "일어일문학과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "중어중문학과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "역사학과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "철학과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "미디어문화학부",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "아동학부",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "사회복지학부",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "법행정경찰학부",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "간호학부",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "의류학부",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "해양경찰학부",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "기계공학부",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "건축공학부",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "공간디자인융합기술학부",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "첨단·에너지대학",
    "group": "다",
    "quota": 1
  }
],
  '전주대학교': [
  {
    "unit": "자유전공학부",
    "group": "나",
    "quota": 5
  },
  {
    "unit": "반려동물산업학부",
    "group": "가",
    "quota": 1
  },
  {
    "unit": "인문콘텐츠대학",
    "group": "가",
    "quota": 3
  },
  {
    "unit": "사회과학대학(통합선발)",
    "group": "나",
    "quota": 6
  },
  {
    "unit": "경영대학",
    "group": "다",
    "quota": 20
  },
  {
    "unit": "간호학과",
    "group": "다",
    "quota": 15
  },
  {
    "unit": "물리치료학과",
    "group": "다",
    "quota": 8
  },
  {
    "unit": "방사선학과",
    "group": "다",
    "quota": 8
  },
  {
    "unit": "보건관리학과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "작업치료학과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "의과학대학 통합선발(식품영양학과·재활학과·운동처방학과)",
    "group": "다",
    "quota": 3
  },
  {
    "unit": "건축공학과",
    "group": "가",
    "quota": 1
  },
  {
    "unit": "건축학과(5년제)",
    "group": "가",
    "quota": 1
  },
  {
    "unit": "토목환경공학과",
    "group": "가",
    "quota": 1
  },
  {
    "unit": "기계공학과",
    "group": "가",
    "quota": 1
  },
  {
    "unit": "기계자동차공학과",
    "group": "가",
    "quota": 1
  },
  {
    "unit": "소방안전공학과",
    "group": "가",
    "quota": 6
  },
  {
    "unit": "신소재화학공학과",
    "group": "가",
    "quota": 1
  },
  {
    "unit": "전기전자공학과",
    "group": "가",
    "quota": 1
  },
  {
    "unit": "정보통신공학과",
    "group": "가",
    "quota": 1
  },
  {
    "unit": "소프트웨어융합대학 통합선발(데이터사이언스학과·스마트미디어학과·인공지능학과·컴퓨터공학과)",
    "group": "가",
    "quota": 4
  },
  {
    "unit": "문화융합대학(통합선발)",
    "group": "다",
    "quota": 5
  },
  {
    "unit": "문화관광대학(통합선발)",
    "group": "나",
    "quota": 6
  },
  {
    "unit": "가정교육과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "과학교육과",
    "group": "다",
    "quota": 1,
    "mathRequired": true
  },
  {
    "unit": "국어교육과",
    "group": "다",
    "quota": 1
  },
  {
    "unit": "수학교육과",
    "group": "다",
    "quota": 1,
    "mathRequired": true
  },
  {
    "unit": "영어교육과",
    "group": "다",
    "quota": 2
  },
  {
    "unit": "중등특수교육과",
    "group": "다",
    "quota": 2
  },
  {
    "unit": "한문교육과",
    "group": "다",
    "quota": 1
  }
],

  '조선대학교': [
    {"unit": "간호학과", "group": "가", "quota": 50},
    {"unit": "건축학과(5년제)", "group": "가", "quota": 6},
    {"unit": "약학과", "group": "가", "quota": 15},
    {"unit": "의예과", "group": "가", "quota": 25},
    {"unit": "치의예과", "group": "가", "quota": 16},
  ],
  '전남대학교': [
    {"unit": "가정교육과", "group": "가", "quota": 2},
    {"unit": "간호학과", "group": "가", "quota": 30},
    {"unit": "건축디자인학과 (제2캠퍼스(여수))", "group": "다", "quota": 4},
    {"unit": "건축학부(건축·도시설계전공,건축공학전공)", "group": "가", "quota": 6},
    {"unit": "경영학부(경영학전공,회계학전공)", "group": "가", "quota": 50},
    {"unit": "경제학부", "group": "나", "quota": 16},
    {"unit": "고분자융합소재공학부(고분자공학전공,융합섬유공학전공)", "group": "가", "quota": 20},
    {"unit": "교육학과", "group": "가", "quota": 3},
    {"unit": "국어교육과", "group": "가", "quota": 6},
    {"unit": "국어국문학과", "group": "나", "quota": 12},
    {"unit": "기계공학부(에너지기계전공,정밀기계전공,지능기계전공)", "group": "가", "quota": 24},
    {"unit": "농생명화학과", "group": "가", "quota": 5},
    {"unit": "농업경제학과", "group": "가", "quota": 4},
    {"unit": "독일언어문학과(독어독문학전공,독일지역학전공)", "group": "가", "quota": 9},
    {"unit": "동물자원학부(동물자원과학전공,동물생명과학전공)", "group": "나", "quota": 9},
    {"unit": "문헌정보학과", "group": "나", "quota": 5},
    {"unit": "문화인류고고학과", "group": "가", "quota": 4},
    {"unit": "물리교육과", "group": "가", "quota": 3},
    {"unit": "물리학과", "group": "나", "quota": 8},
    {"unit": "미디어커뮤니케이션학과", "group": "가", "quota": 5},
    {"unit": "미래모빌리티학과", "group": "나", "quota": 12},
    {"unit": "바이오에너지공학과", "group": "가", "quota": 3},
    {"unit": "분자생명공학과", "group": "가", "quota": 3},
    {"unit": "불어불문학과(불어불문학전공,프랑스문화·지역학전공)", "group": "나", "quota": 10},
    {"unit": "빅데이터융합학과", "group": "나", "quota": 12},
    {"unit": "사학과", "group": "나", "quota": 7},
    {"unit": "사회학과", "group": "가", "quota": 4},
    {"unit": "산림자원학과", "group": "가", "quota": 6},
    {"unit": "산업공학과", "group": "나", "quota": 6},
    {"unit": "생명과학기술학부(생명과학전공,시스템생명공학전공)", "group": "가", "quota": 11},
    {"unit": "생물공학과", "group": "가", "quota": 5},
    {"unit": "생물교육과", "group": "나", "quota": 3},
    {"unit": "생물학과", "group": "나", "quota": 6},
    {"unit": "생활복지학과", "group": "가", "quota": 6},
    {"unit": "수산생명의학과 (제2캠퍼스(여수))", "group": "가", "quota": 4},
    {"unit": "수의예과", "group": "나", "quota": 16},
    {"unit": "수학과", "group": "나", "quota": 14},
    {"unit": "수학교육과", "group": "가", "quota": 8},
    {"unit": "식품공학과", "group": "가", "quota": 5},
    {"unit": "식품영양과학부(식품학전공,영양학전공)", "group": "나", "quota": 10},
    {"unit": "신소재공학부(금속재료공학전공,에너지나노재료전공,광·전자재료전공)", "group": "가", "quota": 15},
    {"unit": "심리학과", "group": "나", "quota": 5},
    {"unit": "약학부(약학전공,제약학전공)", "group": "나", "quota": 18},
    {"unit": "에너지자원공학과", "group": "가", "quota": 7},
    {"unit": "역사교육과", "group": "나", "quota": 3},
    {"unit": "영어교육과", "group": "나", "quota": 5},
    {"unit": "영어영문학과", "group": "가", "quota": 10},
    {"unit": "원예생명공학과", "group": "나", "quota": 3},
    {"unit": "유아교육과", "group": "나", "quota": 3},
    {"unit": "윤리교육과", "group": "나", "quota": 3},
    {"unit": "융합바이오시스템기계공학과", "group": "가", "quota": 8},
    {"unit": "음악교육과", "group": "나", "quota": 8},
    {"unit": "응용생물학과", "group": "나", "quota": 4},
    {"unit": "응용식물학과", "group": "나", "quota": 7},
    {"unit": "의공학부(바이오헬스케어전공,디지털헬스케어전공) (제2캠퍼스(여수))", "group": "다", "quota": 5},
    {"unit": "의류학과", "group": "가", "quota": 6},
    {"unit": "의학과", "group": "가", "quota": 37},
    {"unit": "인공지능학부(인공지능전공,소프트웨어전공,정보보안전공)", "group": "가", "quota": 27},
    {"unit": "일어일문학과", "group": "나", "quota": 10},
    {"unit": "임산공학과", "group": "가", "quota": 4},
    {"unit": "자율전공학부(1년)", "group": "가", "quota": 11},
    {"unit": "자율전공학부(4년)", "group": "가", "quota": 10},
    {"unit": "전기공학과", "group": "가", "quota": 9},
    {"unit": "전자컴퓨터공학부(전자공학전공,컴퓨터정보통신공학전공,시스템반도체공학전공)", "group": "가", "quota": 46},
    {"unit": "정치외교학과", "group": "나", "quota": 5},
    {"unit": "조경학과", "group": "나", "quota": 5},
    {"unit": "중어중문학과", "group": "가", "quota": 11},
    {"unit": "지구과학교육과", "group": "가", "quota": 3},
    {"unit": "지구환경과학부(지질환경전공,해양환경전공)", "group": "나", "quota": 10},
    {"unit": "지리교육과", "group": "가", "quota": 3},
    {"unit": "지리학과", "group": "나", "quota": 4},
    {"unit": "지역·바이오시스템공학과", "group": "나", "quota": 4},
    {"unit": "창의융합학부 (제2캠퍼스(여수))", "group": "나", "quota": 5},
    {"unit": "철학과", "group": "가", "quota": 5},
    {"unit": "치의학전문대학원(학석사통합과정)", "group": "가", "quota": 12},
    {"unit": "토목공학과", "group": "나", "quota": 6},
    {"unit": "통계학과", "group": "가", "quota": 4},
    {"unit": "특수교육학부(유아특수교육전공,초등특수교육전공,중등특수교육전공)", "group": "가", "quota": 8},
    {"unit": "해양수산광역(양식생물학과,해양생산관리학과,해양융합과학과,해양바이오식품학과,해양경찰학과) (제2캠퍼스(여수))", "group": "다", "quota": 12},
    {"unit": "행정학과", "group": "가", "quota": 12},
    {"unit": "화학공학부(화학공정전공,화공안전전공,화공소재전공)", "group": "나", "quota": 30},
    {"unit": "화학과", "group": "가", "quota": 6},
    {"unit": "화학교육과", "group": "나", "quota": 3},
    {"unit": "환경에너지공학과", "group": "나", "quota": 6},
  ],
  '충남대학교': [
    {"unit": "간호학과", "group": "가", "quota": 25},
    {"unit": "건설공학교육과", "group": "나", "quota": 8},
    {"unit": "건축학과(5년제)", "group": "나", "quota": 5},
    {"unit": "경영학부", "group": "가", "quota": 40},
    {"unit": "경제학과", "group": "가", "quota": 9},
    {"unit": "고고학과", "group": "가", "quota": 4},
    {"unit": "공공안전융합전공", "group": "나", "quota": 2},
    {"unit": "공학융합학부", "group": "가", "quota": 15},
    {"unit": "교육학과", "group": "나", "quota": 6},
    {"unit": "국사학과", "group": "가", "quota": 3},
    {"unit": "국어교육과", "group": "나", "quota": 5},
    {"unit": "국어국문학과", "group": "가", "quota": 7},
    {"unit": "국제학부", "group": "가", "quota": 2},
    {"unit": "기계공학교육과", "group": "나", "quota": 12},
    {"unit": "기계공학부", "group": "나", "quota": 16},
    {"unit": "기술교육과", "group": "나", "quota": 12},
    {"unit": "농생명융합학부", "group": "가", "quota": 28},
    {"unit": "도시·자치융합학과", "group": "나", "quota": 4},
    {"unit": "독어독문학과", "group": "가", "quota": 6},
    {"unit": "리더십과조직과학전공", "group": "나", "quota": 2},
    {"unit": "메카트로닉스공학과", "group": "나", "quota": 7},
    {"unit": "무역학과", "group": "가", "quota": 9},
    {"unit": "문헌정보학과", "group": "나", "quota": 3},
    {"unit": "문화와사회융합전공", "group": "나", "quota": 2},
    {"unit": "물리학과", "group": "가", "quota": 9},
    {"unit": "미생물·분자생명과학과", "group": "나", "quota": 6},
    {"unit": "반도체융합학과", "group": "가", "quota": 13},
    {"unit": "불어불문학과", "group": "가", "quota": 4},
    {"unit": "사학과", "group": "가", "quota": 3},
    {"unit": "사회복지학과", "group": "나", "quota": 3},
    {"unit": "사회학과", "group": "나", "quota": 2},
    {"unit": "생명정보융합학과", "group": "나", "quota": 6},
    {"unit": "생물과학과", "group": "나", "quota": 7},
    {"unit": "생화학과", "group": "가", "quota": 5},
    {"unit": "소비자학과", "group": "나", "quota": 4},
    {"unit": "수의예과", "group": "가", "quota": 20},
    {"unit": "수학과", "group": "가", "quota": 9},
    {"unit": "수학교육과", "group": "나", "quota": 5},
    {"unit": "스마트시티건축공학과", "group": "나", "quota": 10},
    {"unit": "스포츠과학과", "group": "가", "quota": 14},
    {"unit": "식품영양학과", "group": "나", "quota": 4},
    {"unit": "신소재공학과", "group": "나", "quota": 11},
    {"unit": "심리학과", "group": "나", "quota": 2},
    {"unit": "약학과", "group": "나", "quota": 12},
    {"unit": "언론정보학과", "group": "나", "quota": 4},
    {"unit": "언어학과", "group": "가", "quota": 3},
    {"unit": "에너지공학과", "group": "나", "quota": 10},
    {"unit": "영어교육과", "group": "나", "quota": 5},
    {"unit": "영어영문학과", "group": "가", "quota": 12},
    {"unit": "유기재료공학과", "group": "나", "quota": 14},
    {"unit": "응용화학공학과", "group": "나", "quota": 14},
    {"unit": "의류학과", "group": "나", "quota": 7},
    {"unit": "의예과", "group": "가", "quota": 32},
    {"unit": "인문사회융합학부", "group": "나", "quota": 30},
    {"unit": "일어일문학과", "group": "가", "quota": 3},
    {"unit": "자연과학융합학부", "group": "나", "quota": 15},
    {"unit": "자율운항시스템공학과", "group": "나", "quota": 10},
    {"unit": "자율전공융합학부", "group": "가", "quota": 23},
    {"unit": "전기․전자․통신공학교육과", "group": "나", "quota": 12},
    {"unit": "전기공학과", "group": "나", "quota": 7},
    {"unit": "전자공학과", "group": "나", "quota": 8},
    {"unit": "정보통계학과", "group": "가", "quota": 4},
    {"unit": "정보통신융합학부", "group": "나", "quota": 20},
    {"unit": "정치외교학과", "group": "나", "quota": 4},
    {"unit": "중어중문학과", "group": "가", "quota": 6},
    {"unit": "지질환경과학과", "group": "가", "quota": 9},
    {"unit": "천문우주과학과", "group": "가", "quota": 4},
    {"unit": "철학과", "group": "가", "quota": 6},
    {"unit": "체육교육과", "group": "가", "quota": 14},
    {"unit": "컴퓨터인공지능학부", "group": "나", "quota": 35},
    {"unit": "토목공학과", "group": "나", "quota": 11},
    {"unit": "한문학과", "group": "가", "quota": 4},
    {"unit": "항공우주공학과", "group": "나", "quota": 6},
    {"unit": "해양환경과학과", "group": "가", "quota": 4},
    {"unit": "행정학부", "group": "나", "quota": 9},
    {"unit": "화학공학교육과", "group": "나", "quota": 7},
    {"unit": "화학과", "group": "가", "quota": 12},
    {"unit": "환경공학과", "group": "나", "quota": 7},
  ],
  '충북대학교': [
    {"unit": "간호학과", "group": "나", "quota": 11},
    {"unit": "건축공학과", "group": "가", "quota": 6},
    {"unit": "건축학과", "group": "가", "quota": 4},
    {"unit": "경영정보학과", "group": "나", "quota": 8},
    {"unit": "경영학부", "group": "나", "quota": 22},
    {"unit": "경제학과", "group": "가", "quota": 7},
    {"unit": "고고미술사학과", "group": "나", "quota": 4},
    {"unit": "공업화학과", "group": "가", "quota": 5},
    {"unit": "공학자율전공학부", "group": "가", "quota": 12},
    {"unit": "교육학과", "group": "가", "quota": 3},
    {"unit": "국어교육과", "group": "가", "quota": 5},
    {"unit": "국어국문학과", "group": "나", "quota": 4},
    {"unit": "국제경영학과", "group": "나", "quota": 13},
    {"unit": "기계공학부", "group": "가", "quota": 10},
    {"unit": "농업경제학과", "group": "나", "quota": 5},
    {"unit": "도시공학과", "group": "가", "quota": 5},
    {"unit": "독일언어문화학과", "group": "나", "quota": 4},
    {"unit": "러시아언어문화학과", "group": "나", "quota": 4},
    {"unit": "목재∙종이과학과", "group": "나", "quota": 4},
    {"unit": "물리교육과", "group": "가", "quota": 3},
    {"unit": "물리학과", "group": "나", "quota": 6},
    {"unit": "미생물학과", "group": "나", "quota": 5},
    {"unit": "바이오시스템공학과", "group": "나", "quota": 5},
    {"unit": "바이오헬스학부", "group": "나", "quota": 10},
    {"unit": "반도체공학부", "group": "나", "quota": 9},
    {"unit": "사학과", "group": "나", "quota": 4},
    {"unit": "사회교육과", "group": "가", "quota": 3},
    {"unit": "사회학과", "group": "가", "quota": 5},
    {"unit": "산림학과", "group": "나", "quota": 5},
    {"unit": "생물교육과", "group": "가", "quota": 3},
    {"unit": "생물학과", "group": "나", "quota": 5},
    {"unit": "생화학과", "group": "나", "quota": 5},
    {"unit": "소비자학과", "group": "가", "quota": 3},
    {"unit": "소프트웨어학부", "group": "나", "quota": 8},
    {"unit": "수의예과", "group": "나", "quota": 14},
    {"unit": "수학과", "group": "나", "quota": 5},
    {"unit": "수학교육과", "group": "가", "quota": 5},
    {"unit": "식물의학과", "group": "나", "quota": 5},
    {"unit": "식물자원학과", "group": "나", "quota": 5},
    {"unit": "식품생명공학과", "group": "나", "quota": 6},
    {"unit": "식품영양학과", "group": "가", "quota": 4},
    {"unit": "신소재공학과", "group": "가", "quota": 5},
    {"unit": "심리학과", "group": "가", "quota": 3},
    {"unit": "아동복지학과", "group": "가", "quota": 4},
    {"unit": "안전공학과", "group": "가", "quota": 5},
    {"unit": "약학과", "group": "가", "quota": 6},
    {"unit": "역사교육과", "group": "가", "quota": 3},
    {"unit": "영어교육과", "group": "가", "quota": 5},
    {"unit": "영어영문학과", "group": "나", "quota": 4},
    {"unit": "원예과학과", "group": "나", "quota": 5},
    {"unit": "윤리교육과", "group": "가", "quota": 3},
    {"unit": "의류학과", "group": "가", "quota": 4},
    {"unit": "의예과", "group": "나", "quota": 39},
    {"unit": "인문사회자율전공계열", "group": "다", "quota": 10},
    {"unit": "자연과학자율전공계열", "group": "다", "quota": 30},
    {"unit": "전기공학부", "group": "나", "quota": 7},
    {"unit": "전자공학과", "group": "나", "quota": 6},
    {"unit": "전자정보자율전공학부", "group": "나", "quota": 9},
    {"unit": "정보통계학과", "group": "나", "quota": 5},
    {"unit": "정보통신공학부", "group": "나", "quota": 15},
    {"unit": "정치외교학과", "group": "가", "quota": 5},
    {"unit": "제약학과", "group": "가", "quota": 6},
    {"unit": "주거환경학과", "group": "가", "quota": 3},
    {"unit": "중어중문학과", "group": "나", "quota": 4},
    {"unit": "지구과학교육과", "group": "가", "quota": 3},
    {"unit": "지구환경과학과", "group": "나", "quota": 4},
    {"unit": "지능로봇공학과", "group": "나", "quota": 5},
    {"unit": "지리교육과", "group": "가", "quota": 3},
    {"unit": "지역건설공학과", "group": "나", "quota": 4},
    {"unit": "천문우주학과", "group": "나", "quota": 4},
    {"unit": "철학과", "group": "나", "quota": 4},
    {"unit": "체육교육과", "group": "가", "quota": 18},
    {"unit": "축산학과", "group": "나", "quota": 6},
    {"unit": "컴퓨터공학과", "group": "나", "quota": 5},
    {"unit": "토목공학부", "group": "가", "quota": 16},
    {"unit": "특용식물학과", "group": "나", "quota": 5},
    {"unit": "프랑스언어문화학과", "group": "나", "quota": 4},
    {"unit": "행정학과", "group": "가", "quota": 5},
    {"unit": "화학공학과", "group": "가", "quota": 5},
    {"unit": "화학과", "group": "나", "quota": 6},
    {"unit": "화학교육과", "group": "가", "quota": 3},
    {"unit": "환경공학과", "group": "가", "quota": 5},
    {"unit": "환경생명화학과", "group": "나", "quota": 5},
  ],
};

// 게시한 2028 시행계획 전형 자료의 정시 모집단위. track은 화면에서 계열을 자동으로 고르는 데 쓴다.
Object.assign(COMPASS_UNITS, {
  "전북대학교": [
    {
      "unit": "경상계열",
      "group": "가",
      "quota": 64,
      "track": "a"
    },
    {
      "unit": "교육학과",
      "group": "가",
      "quota": 3,
      "track": "a"
    },
    {
      "unit": "사회과교육학부",
      "group": "가",
      "quota": 9,
      "track": "a"
    },
    {
      "unit": "어문교육계열",
      "group": "가",
      "quota": 11,
      "track": "a"
    },
    {
      "unit": "인문계열",
      "group": "가",
      "quota": 76,
      "track": "a"
    },
    {
      "unit": "수학과학교육계열",
      "group": "가",
      "quota": 17,
      "track": "b"
    },
    {
      "unit": "생활과학계열",
      "group": "가",
      "quota": 22,
      "track": "c"
    },
    {
      "unit": "농업생명과학계열",
      "group": "가",
      "quota": 81,
      "track": "d"
    },
    {
      "unit": "스마트팜학과",
      "group": "가",
      "quota": 7,
      "track": "d"
    },
    {
      "unit": "자연과학계열2",
      "group": "가",
      "quota": 32,
      "track": "d"
    },
    {
      "unit": "치의예과",
      "group": "가",
      "quota": 3,
      "track": "d"
    },
    {
      "unit": "사회과학계열",
      "group": "나",
      "quota": 47,
      "track": "a"
    },
    {
      "unit": "공학계열1",
      "group": "나",
      "quota": 173,
      "track": "d"
    },
    {
      "unit": "공학계열2",
      "group": "나",
      "quota": 100,
      "track": "d"
    },
    {
      "unit": "약학과",
      "group": "나",
      "quota": 6,
      "track": "d"
    },
    {
      "unit": "의예과",
      "group": "나",
      "quota": 26,
      "track": "d"
    },
    {
      "unit": "이차전지공학과",
      "group": "나",
      "quota": 6,
      "track": "d"
    },
    {
      "unit": "첨단방위산업학과",
      "group": "나",
      "quota": 4,
      "track": "d"
    },
    {
      "unit": "간호학과",
      "group": "나",
      "quota": 24,
      "track": "e"
    },
    {
      "unit": "자연과학계열1",
      "group": "나",
      "quota": 37,
      "track": "e"
    },
    {
      "unit": "수의예과",
      "group": "나",
      "quota": 10,
      "track": "e"
    },
    {
      "unit": "환경생명자원계열",
      "group": "나",
      "quota": 19,
      "track": "e"
    },
    {
      "unit": "융합자율전공학부1",
      "group": "나",
      "quota": 26,
      "track": "f"
    },
    {
      "unit": "융합자율전공학부2",
      "group": "나",
      "quota": 5,
      "track": "f"
    },
    {
      "unit": "체육교육과",
      "group": "나",
      "quota": 20,
      "track": "pe"
    },
    {
      "unit": "자연과학계열1(스포츠과학과)",
      "group": "나",
      "quota": 13,
      "track": "sports"
    }
  ],
  "원광대학교": [
    {
      "unit": "간호학과",
      "group": "가",
      "quota": 30,
      "track": "general"
    },
    {
      "unit": "디자인융합계열",
      "group": "가",
      "quota": 7,
      "track": "general"
    },
    {
      "unit": "체육교육과",
      "group": "가",
      "quota": 9,
      "track": "pe"
    },
    {
      "unit": "경찰·공공행정계열",
      "group": "나",
      "quota": 8,
      "track": "general"
    },
    {
      "unit": "물리치료학과",
      "group": "나",
      "quota": 13,
      "track": "general"
    },
    {
      "unit": "방사선학과",
      "group": "나",
      "quota": 8,
      "track": "general"
    },
    {
      "unit": "소방행정·방재계열",
      "group": "나",
      "quota": 5,
      "track": "general"
    },
    {
      "unit": "약학과",
      "group": "나",
      "quota": 3,
      "track": "general"
    },
    {
      "unit": "응급구조학과",
      "group": "나",
      "quota": 3,
      "track": "general"
    },
    {
      "unit": "의예과",
      "group": "나",
      "quota": 8,
      "track": "general"
    },
    {
      "unit": "작업치료학과",
      "group": "나",
      "quota": 3,
      "track": "general"
    },
    {
      "unit": "치의예과",
      "group": "나",
      "quota": 10,
      "track": "general"
    },
    {
      "unit": "한약학과",
      "group": "나",
      "quota": 4,
      "track": "general"
    },
    {
      "unit": "한의예과",
      "group": "나",
      "quota": 6,
      "track": "general"
    },
    {
      "unit": "건축학과(5년제)",
      "group": "다",
      "quota": 2,
      "track": "general"
    },
    {
      "unit": "디자인융합계열 (실기전형)",
      "group": "가",
      "quota": 5,
      "track": "practical"
    },
    {
      "unit": "스포츠과학부 (실기전형)",
      "group": "가",
      "quota": 8,
      "track": "practical"
    }
  ],
  "우석대학교": [
    {
      "unit": "간호학과",
      "group": "가",
      "quota": 15,
      "track": "nursing"
    },
    {
      "unit": "약학과",
      "group": "가",
      "quota": 18,
      "track": "medical"
    },
    {
      "unit": "한약학과",
      "group": "가",
      "quota": 4,
      "track": "medical"
    },
    {
      "unit": "한의예과",
      "group": "가",
      "quota": 4,
      "track": "medical"
    }
  ]
});
