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


// ---- 5순위: 서울권 16개교·부산대·경북대·경상국립대·강원대 (2028 시행계획, 2026-12-23 조사) ----
// 산출식이 원문에 없는 대학은 formulaMissing으로 총점을 보류한다(추정 금지). 상세: 조사 문서 p5-rules-20261223.md
const stdDiv = (area, maxPoints, divisor) => ({ area, maxPoints, metric: 'standardDivisor', divisor });
const inqStdDiv = (maxPoints, divisor, type) => ({ area: 'inquiry' + (type === 'social' ? 'Social' : 'Science'), maxPoints, metric: 'standardDivisor', divisor, inquiry: { mode: 'top', topCount: 1, requiredCount: 1, allowedTypes: [type] } });
const inqMiss = (maxPoints, type) => ({ area: 'inquiry' + (type === 'social' ? 'Social' : type === 'science' ? 'Science' : ''), maxPoints, metric: 'standard', formulaMissing: true, inquiry: { mode: 'top', topCount: 1, requiredCount: 1, allowedTypes: type ? [type] : ['social', 'science'] } });
const inqDiv = (maxPoints, type) => ({ ...inqMiss(maxPoints, type), metric: 'standardDivisor', divisor: 100, formulaMissing: undefined });
const engDed = () => ({ area: 'english', maxPoints: 0, metric: 'englishDeduction' });
const engMiss = (maxPoints) => ({ area: 'english', maxPoints, metric: 'englishPoints', formulaMissing: true });
const p5 = (university, id, track, trackLabel, source, extra) => ({
  university, admissionYear: 2028, docStage: '시행계획', status: 'confirmed', kind: 'points',
  id, track, trackLabel, program: `정시 수능 · ${trackLabel}`,
  scale: { base: 0, multiplier: 1, label: '수능 반영점수 기준' }, roundingDecimals: null, source, notes: [], ...extra,
});
const SRC = {
  snu: { title: '2028학년도 서울대학교 대학 신입학생 입학전형 시행계획', url: 'https://admission.snu.ac.kr/undergraduate/notice?md=down&bbsidx=168854&fileidx=51182', pages: '본문 15-23·25-31쪽', announcedOn: '2026-04-30', checkedOn: '2026-12-23' },
  yonsei: { title: '2028학년도 연세대학교 입학전형 시행계획(서울캠퍼스)', url: 'https://www2.yonsei.ac.kr/entrance/plan/2028_plan.pdf', pages: '본문 20-25쪽', announcedOn: '2026-04-30', checkedOn: '2026-12-23' },
  korea: { title: '2028학년도 고려대학교(서울) 입학전형시행계획', url: 'https://oku.korea.ac.kr/ajaxfile/FR_SVC/FileDown.do?GBN=X01&BOARD_SEQ=5&SITE_NO=2&BBS_SEQ=1791&FILE_SEQ=2', pages: '본문 23-29쪽', announcedOn: '2026-04-30', checkedOn: '2026-12-23' },
  skku: { title: '2028학년도 성균관대학교 입학전형 시행계획', url: 'https://admission.skku.edu/common/download.php?fpath=board/20260430150152YP45S9.pdf', pages: '본문 32-41쪽', announcedOn: '2026-04-30', checkedOn: '2026-12-23' },
  hanyang: { title: '2028학년도 한양대학교 신입학 전형계획(서울)', url: 'https://go.hanyang.ac.kr/file/download.do?menu=boardfile&file_no=3471', pages: '본문 24-30쪽', announcedOn: '2026-06-18', checkedOn: '2026-12-23' },
  sogang: { title: '2028학년도 서강대학교 신입학 전형시행계획', url: 'https://admission.sogang.ac.kr/upload/GUIDES/20260430161704MS56GA.pdf', pages: '본문 32-33쪽', announcedOn: '2026-04-30', checkedOn: '2026-12-23' },
  chungang: { title: '2028학년도 중앙대학교 입학전형시행계획', url: 'https://admission.cau.ac.kr/file/download.do?sfn=20260818022402832_47171d4916a141a5a426c247d13ab456.pdf', pages: '본문 7-8·31-40쪽', announcedOn: '2026-04-30', checkedOn: '2026-12-23' },
  kyunghee: { title: '2028학년도 경희대학교 대학입학전형 시행계획(안)', url: 'https://iphak.khu.ac.kr/file/download.do?sfn=20260601021626456_2028%ed%95%99%eb%85%84%eb%8f%84+%ea%b2%bd%ed%9d%ac%eb%8c%80%ed%95%99%ea%b5%90+%eb%8c%80%ed%95%99%ec%9e%85%ed%95%99%ec%a0%84%ed%98%95%ea%b3%84%ed%9a%8d(%ec%95%88)_20260601_fv_%ea%b3%b5%ec%a7%80.pdf', pages: '본문 44-50·62-63쪽', announcedOn: '2026-04-30', checkedOn: '2026-12-23' },
  hufs: { title: '2028학년도 한국외국어대학교 대학입학전형시행계획', url: 'https://adms.hufs.ac.kr/ajaxfile/FileCpnt/fileDown.do?gbn=d01&BOARD_SEQ=4&SITE_NO=2&BBS_SEQ=21191&FILE_SEQ=1', pages: '본문 14-18쪽', announcedOn: '2026-04-30', checkedOn: '2026-12-23' },
  uos: { title: '2028학년도 서울시립대학교 입학전형 시행계획', url: 'https://admission.uos.ac.kr/common/board-download.do?listId=OB1&seq=1300&fSeq=2', pages: '본문 13-16·19-20쪽', announcedOn: '2026-04-30', checkedOn: '2026-12-23' },
  kookmin: { title: '2028학년도 국민대학교 대학입학전형계획 주요사항', url: 'https://admission.kookmin.ac.kr/common/file_download.php?id=notice&no=2170', pages: '본문 38-47쪽', announcedOn: '2026-04-30', checkedOn: '2026-12-23' },
  sejong: { title: '2028학년도 세종대학교 대학입학전형 시행계획(안)', url: 'https://ipsi.sejong.ac.kr/ipsi/regular/notice.do?mode=download&articleNo=2641&attachNo=2650', pages: '본문 22-23쪽', announcedOn: '2026-04-30', checkedOn: '2026-12-23' },
  konkuk: { title: '2028학년도 건국대학교 입학전형 시행계획(서울)', url: 'https://admission.konkuk.ac.kr/bbs/admission/6282/1221757/download.do', pages: '본문 35-48쪽', announcedOn: '2026-05-26', checkedOn: '2026-12-23' },
  hongik: { title: '2028학년도 홍익대학교 입학전형 시행계획', url: 'https://www.hongik.ac.kr/kr/admission/notice-admission.do?mode=download&articleNo=151353&attachNo=90076', pages: '서울 본문 19-27쪽', announcedOn: '2026-04-30', checkedOn: '2026-12-23' },
  soongsil: { title: '2028학년도 숭실대학교 입학전형 시행계획', url: 'https://admission.ssu.ac.kr/upload/2028_plan.pdf', pages: '본문 26-29·40쪽', announcedOn: '2026-04-30', checkedOn: '2026-12-23' },
  dongguk: { title: '2028학년도 동국대학교 대학입학전형 시행계획(서울)', url: 'https://ipsi.dongguk.edu/upload/file/20260429100224WB9MPS.PDF', pages: '본문 26-28·37-39쪽', announcedOn: '2026-04-29', checkedOn: '2026-12-23' },
  pusan: { title: '2028학년도 부산대학교 대학입학전형 기본계획', url: 'https://go.pusan.ac.kr/_common/new_download_file.asp?menu=boardfile&file_no=4421', pages: '본문 27-30쪽', announcedOn: '2026-08-31', checkedOn: '2026-12-23' },
  kyungpook: { title: '2028학년도 경북대학교 대학입학전형 시행계획(안)', url: 'https://ipsi1.knu.ac.kr/upload_data/mojib/20260602095809_31.pdf', pages: '본문 43-45·48쪽', announcedOn: '2026-04', checkedOn: '2026-12-23' },
  gnu: { title: '2028학년도 경상국립대학교 대학입학전형 기본계획', url: 'https://www.gnu.ac.kr/common/nttFileDownload.do?fileKey=e1af667e8d0e114ba69780c916a4be2a', pages: '본문 16-17쪽', announcedOn: '2026-04-30', checkedOn: '2026-12-23' },
  kangwon: { title: '2028학년도 강원대학교 대학입학전형 시행계획 공고', url: 'https://admission.kangwon.ac.kr/admission/bbs/1147/detail.do?pstSn=1873', pages: '춘천 본문 33쪽·강릉 본문 26쪽', announcedOn: '2026-04-30', checkedOn: '2026-12-23' },
};
const tbl = (arr) => Object.fromEntries(arr.map((v, i) => [i + 1, v]));
// 원문: '영역별 반영 비율과 감점 기준을 적용하여 산출한 백분위 합산 점수×(60/300)' → 감점에도 60/300이 곱해진다.
const SNU_ENG = tbl([0, -0.1, -0.4, -0.8, -1.2, -1.6, -2, -2.4, -2.8]);
const snuRule = (track, label, so, sc) => p5('서울대학교', `snu-2028-${track}`, track, label, SRC.snu, {
  englishGradeTable: SNU_ENG,
  pointAreas: [pct('korean', 20), pct('math', 24),
    { area: 'inquirySocial', maxPoints: so, metric: 'percentile', inquiry: { mode: 'top', topCount: 1, requiredCount: 1, allowedTypes: ['social'] } },
    { area: 'inquiryScience', maxPoints: sc, metric: 'percentile', inquiry: { mode: 'top', topCount: 1, requiredCount: 1, allowedTypes: ['science'] } }, engDed()],
  scale: { base: 0, multiplier: 1, label: '수능 60점 기준 (교과역량 40점 미반영)' },
  excludedNotes: ['교과역량평가 40점은 반영하지 않았어요. 수능 부분만이에요.'],
  notes: ['백분위 반영비율 합 300 기준 ×(60/300), 영어 등급 감점(0~14점)도 같은 비율로 줄여 반영. 1단계 등급 환산은 반영하지 않았어요.', '반올림은 원문에 없어요.'],
});
COMPASS_RULES.push(
  snuRule('humanities', '인문·사회·경영 등', 10, 6),
  snuRule('natural', '자연·공과·약학·치의학 등', 6, 10),
  snuRule('integrated', '학부대학·간호·식품영양·의류', 8, 8),
  // 연세대 서울: 표준점수 직접 반영 (국어 300=표준점수×3/2 등). 의예과·유형Ⅲ은 총점을 다시 환산한다.
  ...[['type1', '서울 유형Ⅰ', 300, 200, 200, 100, 1, 900, 100], ['type2', '서울 유형Ⅱ (의예과 제외)', 200, 300, 100, 200, 1, 900, 100],
    ['type2-medical', '서울 유형Ⅱ 의예과', 200, 300, 100, 200, 850 / 900, 850, 0],
    ['type3', '서울 유형Ⅲ (상경·국제·생활과학·간호)', 200, 200, 100, 100, 900 / 700, 900, 100]].map(([track, label, k, m, so, sc, multiplier, full, doc]) =>
    p5('연세대학교', `yonsei-2028-${track}`, track, label, SRC.yonsei, {
      englishGradeTable: tbl([100, 95, 87.5, 75, 60, 40, 25, 12.5, 5]),
      historyBonusTable: tbl([0, 0, 0, 0, -0.2, -0.4, -0.6, -0.8, -1]),
      pointAreas: [stdDiv('korean', k, 200), stdDiv('math', m, 200), engPts(100), inqStdDiv(so, 100, 'social'), inqStdDiv(sc, 100, 'science')],
      scale: { base: 0, multiplier, label: `수능 ${full}점 기준 (${doc ? '서류평가 100점' : '서류·면접평가'} 미반영)` },
      excludedNotes: [doc ? '서류평가 100점은 반영하지 않았어요.' : '의예과 서류·면접평가는 반영하지 않았어요.'],
      notes: ['국어·수학·탐구 표준점수, 영어 등급점수, 한국사 5등급부터 감점. 반올림은 원문에 없어요.',
        ...(multiplier === 1 ? [] : ['영역 합계를 원문 비율로 다시 환산했어요. 한국사 감점은 환산 뒤에 뺐고, 순서는 원문에 없어요.'])],
    })),
  // 고려대 서울: 산출식 미확인 보류
  ...[['natural', '서울 자연계열', 200, 240, 200], ['humanities', '서울 인문·체능계열', 200, 200, 160]].map(([track, label, k, m, iq]) =>
    p5('고려대학교', `korea-2028-${track}`, track, label, SRC.korea, {
      englishGradeTable: tbl([0, -1, -3, -6, -12, -15, -18, -21, -24]),
      historyBonusTable: tbl([0, 0, 0, 0, -0.2, -0.4, -0.6, -0.8, -2]),
      pointAreas: [stdMissing('korean', k), stdMissing('math', m), inqMiss(iq), engDed()],
      notes: ['일반전형 표준점수, 영어·한국사 등급 감점. 탐구 과목 수와 반영점수 산출식은 원문에 없어요.'],
    })),
  // 성균관대: 자체 변환점수 미확인 보류
  ...[['general-a', '일반형 가군(우수한 순 45/30)', 45, 30, 15, 10], ['medical', '일반형 의예과', 30, 35, 20, 15],
      ['special-social', '특화형 사회·인문과학계열', 40, 10, 40, 10], ['special-natural', '특화형 자연·공학계열', 10, 40, 40, 10]].map(([track, label, k, m, iq, e]) =>
    p5('성균관대학교', `skku-2028-${track}`, track, label, SRC.skku, {
      historyBonusTable: tbl([0, 0, 0, 0, -1, -2, -5, -10, -20]),
      pointAreas: [stdMissing('korean', k), stdMissing('math', m), inqMiss(iq), engMiss(e)],
      notes: ['백분위+표준점수 자체 변환점수 산출식과 영어 변환표가 원문에 없어요. 비율은 우수한 영역에 큰 비율이 적용돼요.'],
    })),
  // 한양대 서울 유형 A/B, ERICA
  ...[['seoul-a', '서울 유형 A(우수한 순 35/30)', 35, 30, 10, 25], ['seoul-b', '서울 유형 B(우수한 순 40/35)', 40, 35, 10, 15]].map(([track, label, k, m, e, iq]) =>
    p5('한양대학교', `hanyang-2028-${track}`, track, label, SRC.hanyang, {
      pointAreas: [stdMissing('korean', k), stdMissing('math', m), engMiss(e), inqMiss(iq)],
      excludedNotes: ['학생부종합평가 10%와 한국사 감점은 반영하지 않았어요.'],
      notes: ['영어·탐구 자체 변환표준점수는 수능 성적 발표 후 공지 예정이라 원문에 없어요. A·B 중 상위 점수가 반영돼요.'],
    })),
  // 서강대 2유형(지역균형) 백분위 계산 가능
  ...[['type2-a', '2유형(지역균형) A유형', 120, 140], ['type2-b', '2유형(지역균형) B유형', 140, 120]].map(([track, label, k, m]) =>
    p5('서강대학교', `sogang-2028-${track}`, track, label, SRC.sogang, {
      englishGradeTable: tbl([50, 49.5, 48.5, 47, 45, 42.5, 39.5, 36, 32]),
      historyBonusTable: tbl([50, 50, 50, 50, 49.5, 49, 48.5, 48, 47.5]),
      pointAreas: [pct('korean', k), pct('math', m),
        { area: 'inquiry', maxPoints: 40, metric: 'percentile', inquiry: { mode: 'average', requiredCount: 2, allowedTypes: ['social', 'science'] } }, engPts(50)],
      scale: { base: 0, multiplier: 1, label: '수능 가중합+영어·한국사 가산점 (교과·출결 미반영)' },
      roundingDecimals: 2,
      excludedNotes: ['교과(정량) 10%와 출결(정량) 10%는 반영하지 않았어요.'],
      notes: ['백분위×가중치, 탐구는 사회·과학 백분위 평균×0.4. A·B 중 상위 점수가 반영돼요. 소수점 2번째 자리까지 반올림해요.'],
    })),
  p5('서강대학교', 'sogang-2028-type1', 'type1', '1유형(일반 등, 탐구 변환 미확인)', SRC.sogang, {
    englishGradeTable: tbl([50, 49.5, 48.5, 47, 45, 42.5, 39.5, 36, 32]),
    historyBonusTable: tbl([50, 50, 50, 50, 49.5, 49, 48.5, 48, 47.5]),
    pointAreas: [stdMissing('korean', 140), stdMissing('math', 140), inqMiss(40), engPts(50)],
    notes: ['국어·수학 표준점수×가중치(1.2/1.4), 탐구 변환표준점수는 수능 성적 발표 후 공지 예정이라 원문에 없어요.'],
  }),
  // 중앙대 수능89
  ...[['humanities-a', '수능89 인문 A안', 40, 20, 15, 15], ['natural-a', '수능89 자연 A안', 30, 40, 5, 15]].map(([track, label, k, m, so, sc]) =>
    p5('중앙대학교', `chungang-2028-${track}`, track, label, SRC.chungang, {
      pointAreas: [stdMissing('korean', k), stdMissing('math', m), inqMiss(so, 'social'), inqMiss(sc, 'science'), engMiss(10)],
      excludedNotes: ['학생부(출결) 11%와 한국사 가산점은 반영하지 않았어요.'],
      notes: ['표준점수 환산 세부와 영어 변환표가 원문에 없어요. A·B안 중 높은 환산점수가 반영돼요.'],
    })),
  // 경희대
  ...[['humanities', '인문계열', 40, 35, null, 25], ['social', '사회계열', 35, 35, null, 30], ['natural', '자연계열', 30, 40, 10, 20]].map(([track, label, k, m, so, iq]) =>
    p5('경희대학교', `kyunghee-2028-${track}`, track, label, SRC.kyunghee, {
      pointAreas: [stdMissing('korean', k), stdMissing('math', m), ...(so ? [inqMiss(so, 'social'), inqMiss(iq, 'science')] : [inqMiss(iq)])],
      excludedNotes: ['영어·한국사 등급 감점(중간 등급 값 미확인)과 학생부 반영은 넣지 않았어요.'],
      notes: ['활용지표와 환산 산출식이 원문에 없어요.'],
    })),
  // 한국외대 A/B
  ...[['a', 'A유형', 300, 200], ['b', 'B유형', 200, 300]].map(([track, label, k, m]) =>
    p5('한국외국어대학교', `hufs-2028-${track}`, track, label, SRC.hufs, {
      englishGradeTable: tbl([200, 198, 194, 188, 180, 170, 150, 120, 0]),
      historyBonusTable: { 1: 0, 2: -0.2, 3: -0.4, 4: -0.6, 5: -0.8, 6: -1, 7: -2 },
      pointAreas: [stdMissing('korean', k), stdMissing('math', m), engPts(200), inqMiss(300)],
      scale: { base: 0, multiplier: 1, label: '수능 1,000점 기준' },
      notes: ['A·B유형 중 상윗값 반영, 탐구는 통합사회·통합과학 중 상위 1개. 산출식 세부와 한국사 8·9등급 감점은 원문에 없어요.'],
    })),
  // 서울시립대
  ...[['humanities1', '인문계열Ⅰ', 280, 280, 240, [0, -3, -12, -24, -44, -60, -84, -108, -120]],
      ['humanities2', '인문계열Ⅱ', 320, 200, 280, [0, -5, -13, -32, -56, -80, -112, -144, -160]],
      ['natural', '자연계열', 240, 320, 240, [0, -2, -8, -16, -28, -40, -56, -72, -80]]].map(([track, label, k, m, iq, eng]) =>
    p5('서울시립대학교', `uos-2028-${track}`, track, label, SRC.uos, {
      englishGradeTable: tbl(eng),
      historyBonusTable: { 1: 0, 2: -2, 3: -4, 4: -6, 5: -8, 6: -10 },
      pointAreas: [stdMissing('korean', k), stdMissing('math', m), inqMiss(iq), engDed()],
      scale: { base: 0, multiplier: 1, label: '수능 800점 기준 (학생부 200점 미반영)' },
      excludedNotes: ['학생부 교과 180점·출결 20점은 반영하지 않았어요.'],
      notes: ['표준점수 환산식과 한국사 7~9등급 감점은 원문에 없어요. 탐구 3% 가산(계열별)도 산출식 미확인이라 넣지 않았어요.'],
    })),
  // 국민대
  ...[['humanities', '인문계열', 400, 300, 200], ['natural', '자연계열', 300, 400, 200]].map(([track, label, k, m, iq]) =>
    p5('국민대학교', `kookmin-2028-${track}`, track, label, SRC.kookmin, {
      englishGradeTable: tbl([100, 98, 95, 90, 85, 80, 75, 70, 0]),
      pointAreas: [stdMissing('korean', k), stdMissing('math', m), engMiss(100), inqMiss(iq)],
      scale: { base: 0, multiplier: 1, label: '수능 1,000점 기준' },
      excludedNotes: ['한국사 감점(5등급 이하부터 0.2점씩, 시작값 해석 미확인)은 반영하지 않았어요.'],
      notes: ['표준점수 환산 산식과 영어 배점 적용 방식이 원문에 없어요. 가산점은 폐지됐어요.'],
    })),
  // 세종대: 산출식 확정, 계산 가능
  ...[['exam-humanities', '일반학생(수능형) 인문계열', 1000, [35, 30, 15, 10, 10], [200, 195, 190, 185, 170, 150, 120, 100, 0], false],
      ['exam-natural', '일반학생(수능형) 자연계열', 1000, [20, 40, 15, 10, 15], [200, 198, 196, 194, 170, 150, 120, 100, 0], false],
      ['fusion-humanities', '일반학생(융합형) 인문계열', 900, [30, 30, 20, 10, 10], [200, 195, 190, 185, 170, 150, 120, 100, 0], true],
      ['fusion-natural', '일반학생(융합형) 자연계열', 900, [20, 35, 20, 10, 15], [200, 198, 196, 194, 170, 150, 120, 100, 0], true]].map(([track, label, total, ratio, eng, partial]) => {
    const pts = ratio.map((r) => (total * r) / 100);
    return p5('세종대학교', `sejong-2028-${track}`, track, label, SRC.sejong, {
      englishGradeTable: tbl(eng),
      historyBonusTable: tbl([10, 10, 10, 9.8, 9.6, 9.4, 9.2, 9, 8.8]),
      pointAreas: [stdDiv('korean', pts[0], 200), stdDiv('math', pts[1], 200),
        { area: 'english', maxPoints: pts[2], metric: 'englishDivisor', divisor: 200 },
        inqStdDiv(pts[3], 100, 'social'), inqStdDiv(pts[4], 100, 'science')],
      scale: { base: 0, multiplier: 1, label: `수능 ${total}점 + 한국사 가산점${partial ? ' (학생부교과 100점 미반영)' : ''}` },
      excludedNotes: partial ? ['학생부교과(정성) 100점은 반영하지 않았어요.'] : [],
      notes: ['국어·수학 (표준점수÷200)×배점, 탐구 (표준점수÷100)×배점, 영어 (등급환산점수÷200)×배점.', '탐구 과목 수와 반올림은 원문에 없어요.'],
    });
  }),
  // 건국대 A/B
  ...[['a', 'KU일반 A안', 450, 350], ['b', 'KU일반 B안', 350, 450]].map(([track, label, k, m]) =>
    p5('건국대학교', `konkuk-2028-${track}`, track, label, SRC.konkuk, {
      historyBonusTable: tbl([0, 0, 0, 0, -1, -1.75, -3, -4.25, -5]),
      pointAreas: [stdMissing('korean', k), stdMissing('math', m), inqMiss(100), engMiss(100)],
      scale: { base: 0, multiplier: 1, label: '수능 1,000점 기준' },
      notes: ['영역별 반영점수 산출식은 원문이 정시모집요강 참조로 명시해 없어요. A·B안 중 높은 점수가 반영돼요.'],
    })),
  // 홍익대 서울
  ...[['humanities', '서울 인문계열', 30, 30, 15, 10], ['natural', '서울 자연계열', 20, 35, 10, 20]].map(([track, label, k, m, so, sc]) =>
    p5('홍익대학교', `hongik-2028-${track}`, track, label, SRC.hongik, {
      historyBonusTable: tbl([10, 10, 10, 9.9, 9.8, 9.7, 9.6, 9.5, 9.4]),
      pointAreas: [stdMissing('korean', k), stdMissing('math', m), inqMiss(so, 'social'), inqMiss(sc, 'science'), engMiss(15)],
      excludedNotes: ['학생부교과 10%는 반영하지 않았어요.'],
      notes: ['활용지표와 산출식이 원문에 없어요.'],
    })),
  // 숭실대
  ...[['humanities', '인문계열', 35, 20, 15, 10, [200, 200, 197, 193, 160, 144, 120, 72, 0]],
      ['business', '경상계열', 25, 35, 15, 10, [150, 150, 148, 145, 120, 108, 90, 54, 0]],
      ['natural', '자연계열', 25, 35, 10, 15, [150, 150, 148, 145, 120, 108, 90, 54, 0]]].map(([track, label, k, m, so, sc, eng]) =>
    p5('숭실대학교', `soongsil-2028-${track}`, track, label, SRC.soongsil, {
      englishGradeTable: tbl(eng),
      historyBonusTable: tbl([0, 0, 0, 0, -2, -2.5, -3, -3.5, -4]),
      pointAreas: [stdMissing('korean', k * 10), stdMissing('math', m * 10), engPts(eng[0]), inqMiss(so * 10, 'social'), inqMiss(sc * 10, 'science')],
      scale: { base: 0, multiplier: 1, label: '환산총점 1,000점 기준' },
      notes: ['환산 산출식·기본점수와 탐구 과목 수가 원문에 없어요. 가산점은 폐지됐어요.'],
    })),
  // 동국대 서울
  ...[['humanities', '인문계열', 350, 250, 150, 100], ['natural', '자연계열', 250, 350, 100, 150]].map(([track, label, k, m, so, sc]) =>
    p5('동국대학교', `dongguk-2028-${track}`, track, label, SRC.dongguk, {
      englishGradeTable: tbl([200, 199, 197, 190, 180, 140, 90, 20, 0]),
      historyBonusTable: tbl([0, 0, 0, -2, -4, -6, -8, -10, -10]),
      pointAreas: [stdMissing('korean', k), stdMissing('math', m), engPts(150), inqMiss(so, 'social'), inqMiss(sc, 'science')],
      scale: { base: 0, multiplier: 1, label: '수능 800점 기준 (학생부평가 200점 미반영)' },
      excludedNotes: ['학생부평가 200점은 반영하지 않았어요.'],
      notes: ['표준점수 환산 방식과 탐구 과목 수가 원문에 없어요.'],
    })),
  // 부산대: 국·수 산출식 확정, 탐구는 과목별 표준점수 ÷ 100 × 배점 (본문 29-30쪽 재대조 2026-12-23)
  ...[['humanities', '인문·사회계열', 240, 200, 150, 50], ['natural', '자연계열', 160, 240, 60, 180], ['broad', '광역(자유전공 등)', 220, 220, 100, 100]].map(([track, label, k, m, so, sc]) =>
    p5('부산대학교', `pusan-2028-${track}`, track, label, SRC.pusan, {
      englishGradeTable: tbl([160, 158, 155, 150, 145, 140, 135, 130, 125]),
      historyBonusTable: tbl([10, 10, 10, 10, 9.8, 9.6, 9.4, 9.2, 9]),
      pointAreas: [stdDiv('korean', k, 200), stdDiv('math', m, 200), engPts(160), inqDiv(so, 'social'), inqDiv(sc, 'science')],
      scale: { base: 0, multiplier: 1, label: '수능 800점 + 한국사 가산점 (학업충실도평가 20% 미반영)' },
      excludedNotes: ['학업충실도평가 20%는 반영하지 않았어요.'],
      notes: ['국어·수학은 표준점수×배점÷200, 사회·과학탐구는 과목별 표준점수×배점÷100이에요.'],
    })),
  // 경북대
  ...[['humanities', '인문계열', 300, 200, 200, 100], ['natural', '자연계열', 200, 300, 100, 200], ['autonomous', '자율전공·생태환경·과학기술', 250, 250, 150, 150]].map(([track, label, k, m, so, sc]) =>
    p5('경북대학교', `kyungpook-2028-${track}`, track, label, SRC.kyungpook, {
      englishGradeTable: tbl([100, 97, 92, 87, 82, 77, 72, 67, 62]),
      historyBonusTable: tbl([10, 10, 10, 10, 9.8, 9.6, 9.4, 9.2, 9]),
      pointAreas: [stdMissing('korean', k), stdMissing('math', m), engPts(100), inqMiss(so, 'social'), inqMiss(sc, 'science')],
      scale: { base: 0, multiplier: 1, label: '수능 900점 + 한국사 추가점수 (교과 100점 미반영)' },
      excludedNotes: ['학생부 교과 100점은 반영하지 않았어요.'],
      notes: ['영역 배점과 표준점수 합 산출의 관계가 원문에 없어요.'],
    })),
  // 경상국립대: 최고점 비율식, 영어는 원문 환산점수표의 배점(200점)을 그대로 더함 (본문 16-17쪽 재대조 2026-12-23)
  ...[['humanities', '인문·광역계열', 300, 200, 200, 100], ['natural', '자연계열', 200, 300, 100, 200]].map(([track, label, k, m, so, sc]) =>
    p5('경상국립대학교', `gnu-2028-${track}`, track, label, SRC.gnu, {
      englishGradeTable: tbl([200, 196, 192, 188, 184, 180, 176, 172, 168]),
      pointAreas: [
        { area: 'korean', maxPoints: k, base: 0, real: k, metric: 'standardRatio' },
        { area: 'math', maxPoints: m, base: 0, real: m, metric: 'standardRatio' },
        engPts(200),
        { area: 'inquirySocial', maxPoints: so, base: 0, real: so, metric: 'standardRatio', inquiry: { mode: 'top', topCount: 1, requiredCount: 1, allowedTypes: ['social'] } },
        { area: 'inquiryScience', maxPoints: sc, base: 0, real: sc, metric: 'standardRatio', inquiry: { mode: 'top', topCount: 1, requiredCount: 1, allowedTypes: ['science'] } }],
      scale: { base: 0, multiplier: 1, label: '수능 1,000점 기준' },
      notes: ['배점×(취득 표준점수/전국 최고점) 합. 영어는 등급별 환산점수를 그대로 더해요. 사회·과학탐구를 따로 반영하고, 직업탐구 응시자는 계산하지 않아요. 전국 최고점은 성적 발표 후 대학이 안내해요. 한국사는 응시 필수, 배점 없음.'],
    })),
  // 강원대 춘천 백분위 계산 가능(가산점 미반영), 강릉 치의예
  ...[['chuncheon-humanities', '춘천 인문사회계열', 150, 100, 100, 50], ['chuncheon-natural', '춘천 자연과학·공학계열', 100, 150, 50, 100]].map(([track, label, k, m, so, sc]) =>
    p5('강원대학교', `kangwon-2028-${track}`, track, label, SRC.kangwon, {
      englishGradeTable: tbl([100, 96, 92, 88, 80, 72, 64, 56, 0]),
      historyBonusTable: tbl([1.5, 1, 0.5, 0, -0.5, -1, -1.5, -2, -2.5]),
      pointAreas: [pct('korean', k), pct('math', m), engPts(100),
        { area: 'inquirySocial', maxPoints: so, metric: 'percentile', inquiry: { mode: 'top', topCount: 1, requiredCount: 1, allowedTypes: ['social'] } },
        { area: 'inquiryScience', maxPoints: sc, metric: 'percentile', inquiry: { mode: 'top', topCount: 1, requiredCount: 1, allowedTypes: ['science'] } }],
      scale: { base: 0, multiplier: 1, label: '수능 500점 + 한국사 가감점 (가산점 미반영)' },
      excludedNotes: ['가산점(인문 사회탐구 10%, 자연 수학 10%)은 적용 순서·상한이 원문에 없어 반영하지 않았어요.'],
      notes: ['백분위 반영, 영어 등급 백분위 점수. 반올림은 원문에 없어요.'],
    })),
  p5('강원대학교', 'kangwon-2028-dental', 'gangneung-dental', '강릉 치의예과', SRC.kangwon, {
    englishGradeTable: tbl([200, 192, 184, 176, 160, 144, 128, 112, 0]),
    historyBonusTable: tbl([1.5, 1, 0.5, 0, -0.5, -1, -1.5, -2, -2.5]),
    pointAreas: [pct('korean', 200), pct('math', 350), engPts(200),
      { area: 'inquiryScience', maxPoints: 250, metric: 'percentile', inquiry: { mode: 'top', topCount: 1, requiredCount: 1, allowedTypes: ['science'] } }],
    scale: { base: 0, multiplier: 1, label: '수능 1,000점 + 한국사 가감점' },
    notes: ['국어 200·수학 350·영어 200·통합과학 250 백분위 반영. 영어 등급 백분위 점수를 200점 배점으로 환산했어요.'],
  }),
);

// ---- 반영비율 방식 12개교 (2028 시행계획 원문 직접 대조 2026-12-23) ----
// 산출식이나 반영비율·등급표가 원문에 모두 있는 대학만 넣었다. 표준점수 산출식이 없는 학과는 목록에서 뺐다.
const HISTORY_10 = { 1: 10, 2: 10, 3: 10, 4: 10, 5: 9.8, 6: 9.6, 7: 9.4, 8: 9.2, 9: 9 };
const src3 = (title, url, pages) => ({ title, url, pages, checkedOn: '2026-12-23' });
const p6 = (university, prefix, source, common, tracks) => tracks.map(([track, trackLabel, extra]) => ({
  university, admissionYear: 2028, docStage: '시행계획', status: 'confirmed', kind: 'ranked',
  id: `${prefix}-2028-${track}`, track, trackLabel, program: `정시 수능 · ${trackLabel}`,
  roundingDecimals: null, source, ...common, ...extra,
  notes: [...(common.notes || []), ...(extra.notes || [])],
}));
const mix = (korean, math, english, social, science) => ({ fixed: { korean, math, english, inquirySocial: social, inquiryScience: science } });
const best = (korean, math, english, inquiry) => ({ fixed: { korean, math, english, inquiry } });
const scale = (multiplier, label) => ({ base: 0, multiplier, label });

COMPASS_RULES.push(
  ...p6('아주대학교', 'ajou', src3('2028학년도 아주대학교 입학전형 시행계획(안)', 'https://www.iajou.ac.kr/_common/new_download_file.php?menu=boardfile&file_no=4595', '본문 7쪽'), {
    metric: 'ratio', scale: scale(10, '수능 1,000점 기준 (한국사 감점 반영)'),
    englishGradeTable: { 1: 100, 2: 98, 3: 96, 4: 84, 5: 60, 6: 40, 7: 20, 8: 10, 9: 0 },
    historyBonusTable: { 1: 0, 2: 0, 3: 0, 4: 0, 5: -5, 6: -10, 7: -20, 8: -30, 9: -40 },
    notes: ['국어·수학·탐구는 표준점수÷그해 최고점×반영비율×1,000이에요. 최고점은 입력값을 써요.'],
  }, [
    ['natural', '자연', mix(0.20, 0.40, 0.10, 0.05, 0.25)],
    ['humanities1', '인문1 (경영대학·간호 교차)', mix(0.25, 0.35, 0.15, 0.20, 0.05)],
    ['humanities2', '인문2 (인문·사회과학)', mix(0.35, 0.20, 0.15, 0.25, 0.05)],
    ['medical', '의학과', { ...mix(0.20, 0.40, 0.10, 0.05, 0.25), excludedNotes: ['면접 5%는 반영하지 않았어요.'] }],
  ]),
  ...p6('이화여자대학교', 'ewha', src3('2028학년도 이화여자대학교 입학전형 시행계획', 'https://admission.ewha.ac.kr/upload/BBS0004/20260430100032838YL7.PDF', '본문 15-16쪽'), {
    metric: 'ratio', scale: scale(10, '수능 1,000점 + 한국사 가산점'),
    englishGradeTable: { 1: 100, 2: 96, 3: 88, 4: 76, 5: 68, 6: 60, 7: 52, 8: 44, 9: 36 },
    historyBonusTable: { 1: 10, 2: 10, 3: 10, 4: 10, 5: 9.8, 6: 9.6, 7: 9.4, 8: 9.2, 9: 8.5 },
    notes: ['국어·수학·탐구는 표준점수÷최고점×반영비율이에요. 최고점은 입력값을 써요.'],
  }, [
    ['general', '수능전형 가·나군', { fixed: { korean: 0.30, math: 0.30, english: 0.10 }, ranked: [{ areas: ['inquirySocial', 'inquiryScience'], weights: [0.20, 0.10] }] }],
    ['da', '수능전형 다군 간호·인공지능데이터', best(0.35, 0.35, 0.10, 0.20)],
    ['international', '수능전형 다군 국제학부', best(0.35, 0.25, 0.20, 0.20)],
    ['record', '수능-학생부전형', { ...mix(0.30, 0.30, 0.10, 0.15, 0.15), scale: scale(8.5, '수능 850점 + 한국사 가산점 (서류 15% 미반영)'), excludedNotes: ['서류 15%는 반영하지 않았어요.'] }],
  ]),
  ...p6('동덕여자대학교', 'dongduk', src3('2028학년도 동덕여자대학교 대학입학전형 시행계획', 'https://ipsi.dongduk.ac.kr/afile/fileDownload/ZJrmn', '본문 37-38쪽'), {
    scale: scale(10, '총점 1,000점 + 한국사 가산점'),
    englishGradeTable: { 1: 100, 2: 99, 3: 96, 4: 85, 5: 70, 6: 55, 7: 40, 8: 20, 9: 0 },
    historyBonusTable: { 1: 3, 2: 3, 3: 3, 4: 3, 5: 2.5, 6: 2, 7: 1.5, 8: 1, 9: 0.5 },
  }, [
    ['general', '일반 모집단위', { fixed: { english: 0.20, inquiry: 0.20 }, ranked: [{ areas: ['korean', 'math'], weights: [0.35, 0.25] }] }],
    ['pharmacy', '약학과', { fixed: { korean: 0.25, math: 0.35, english: 0.20, inquiryScience: 0.20 } }],
  ]),
  ...p6('경기대학교', 'kyonggi', src3('2028학년도 경기대학교 대학입학전형 시행계획', 'https://enter.kyonggi.ac.kr/ajaxfile/FR_SVC/FileDown.do?GBN=X01&BOARD_SEQ=3&SITE_NO=2&BBS_SEQ=4054&FILE_SEQ=14', '본문 30쪽'), {
    scale: scale(1, '반영비율로 합친 백분위 (100점 기준)'),
    englishGradeTable: { 1: 100, 2: 99, 3: 96, 4: 92, 5: 80, 6: 70, 7: 60, 8: 50, 9: 0 },
    excludedNotes: ['한국사 감점(6·7등급 0.5점, 8·9등급 1점)은 몇 점 만점 기준인지 원문에 없어 반영하지 않았어요.'],
  }, [
    ['humanities', '인문·사회·예술체육·관광문화대학', best(0.40, 0.25, 0.20, 0.15)],
    ['natural', '소프트웨어경영·융합과학·창의공과대학', best(0.30, 0.35, 0.20, 0.15)],
    ['free', '자유전공학부 (일반학생Ⅱ)', { fixed: { english: 0.20 }, ranked: [{ areas: ['korean', 'math'], weights: [0.35, 0.20] }, { areas: ['inquirySocial', 'inquiryScience'], weights: [0.15, 0.10] }],
      excludedNotes: ['학생부 5%와 한국사 감점은 반영하지 않았어요.'] }],
  ]),
  ...p6('명지대학교', 'myongji', src3('2028학년도 명지대학교 대학입학전형 시행계획', 'https://iphak.mju.ac.kr/_common/new_download_file.php?menu=boardfile&file_no=10511', '본문 40쪽'), {
    scale: scale(9, '수능 900점 + 한국사 가산점 (출결 10% 미반영)'),
    englishGradeTable: { 1: 100, 2: 98, 3: 96, 4: 90, 5: 80, 6: 60, 7: 40, 8: 20, 9: 0 },
    historyBonusTable: { 1: 3, 2: 2.8, 3: 2.6, 4: 2.4, 5: 2.2, 6: 2, 7: 1.8, 8: 1.6, 9: 1.4 },
    excludedNotes: ['학생부 출결 10%는 반영하지 않았어요.'],
  }, [
    ['humanities', '인문사회계열 (경영대학 외)', { ...best(0.35, 0.25, 0.20, 0.20), inquiryBonus: { social: 1.1 } }],
    ['business', '경영대학', { ...best(0.30, 0.30, 0.20, 0.20), inquiryBonus: { social: 1.1 } }],
    ['natural', '자연공학계열', { ...best(0.25, 0.35, 0.20, 0.20), inquiryBonus: { science: 1.1 } }],
  ]),
  ...p6('성신여자대학교', 'sungshin', src3('2028학년도 성신여자대학교 대입전형 기본계획 주요사항', 'https://ipsi.sungshin.ac.kr/bbs/filedown.php?bbsid=notice&file_seq=2944&save_file_nm=notice_20260826093955_8507.pdf', '본문 13·20쪽'), {
    scale: scale(5, '총점 500점 + 한국사 가산점'),
    englishGradeTable: { 1: 100, 2: 98, 3: 95, 4: 90, 5: 85, 6: 80, 7: 60, 8: 40, 9: 0 },
    historyBonusTable: { 1: 2, 2: 2, 3: 2, 4: 2, 5: 1.8, 6: 1.4, 7: 0.8, 8: 0.2, 9: 0 },
  }, [
    ['lang', '어문·사학·문화예술경영', mix(0.30, 0.20, 0.30, 0.15, 0.05)],
    ['social', '사회과학·경영·법·의류·소비자', mix(0.30, 0.25, 0.20, 0.15, 0.10)],
    ['natural', '자연·공학·간호·첨단분야', mix(0.20, 0.30, 0.20, 0.10, 0.20)],
    ['ai', 'AI융합·융합AI반도체', mix(0.10, 0.35, 0.25, 0.10, 0.20)],
    ['edu', '교육계열', mix(0.30, 0.20, 0.20, 0.20, 0.10)],
    ['free', '창의융합학부 자유전공', mix(0.30, 0.30, 0.20, 0.10, 0.10)],
  ]),
  ...p6('상명대학교', 'sangmyung', src3('2028학년도 상명대학교 신입학전형안내 (서울캠퍼스)', 'https://admission.smu.ac.kr/bbs/filedown.php?bbsid=seoul_notice&file_seq=8550', '본문 27-28쪽'), {
    scale: scale(10, '총점 1,000점 (한국사 가산점 포함)'), roundingDecimals: 3,
    englishGradeTable: { 1: 100, 2: 98, 3: 96, 4: 94, 5: 90, 6: 80, 7: 60, 8: 40, 9: 0 },
    historyBonusTable: { 1: 10, 2: 9.8, 3: 9.6, 4: 9.4, 5: 9, 6: 8, 7: 7, 8: 6, 9: 5 },
  }, [
    ['seoul-humanities', '서울 인문계열·자유전공(예체능)', { ...best(0.35, 0.30, 0.25, 0.10), inquiryBonus: { social: 1.05 } }],
    ['seoul-natural', '서울 자연계열·애니메이션', { ...best(0.30, 0.35, 0.25, 0.10), inquiryBonus: { science: 1.05 } }],
    ...[['cheonan-humanities', '천안 인문·예체능계열', { fixed: { inquiry: 0.20 }, ranked: [{ areas: ['korean', 'math', 'english'], weights: [0.40, 0.40] }] }],
      ['cheonan-natural', '천안 자연계열', { fixed: { math: 0.40, inquiry: 0.20 }, ranked: [{ areas: ['korean', 'english'], weights: [0.40] }] }]]
      .map(([t, l, x]) => [t, l, { ...x, source: src3('2028학년도 상명대학교 신입학전형안내 (천안캠퍼스)', 'https://admission.smu.ac.kr/bbs/filedown.php?bbsid=chunan_notice&file_seq=8536', '본문 29쪽') }]),
  ]),
  ...p6('가톨릭대학교', 'catholic', src3('2028학년도 가톨릭대학교 대학입학전형 시행계획(안)', 'https://ipsi.catholic.ac.kr/file/download.do?sfn=20260528043239511_2028%ed%95%99%eb%85%84%eb%8f%84+%ea%b0%80%ed%86%a8%eb%a6%ad%eb%8c%80%ed%95%99%ea%b5%90+%eb%8c%80%ed%95%99%ec%9e%85%ed%95%99%ec%a0%84%ed%98%95+%ec%8b%9c%ed%96%84%ea%b3%84%ed%9a%8d_%ec%b5%9c%ec%a2%85(0528).pdf', '본문 28-29쪽'), {
    scale: scale(1, '반영비율로 합친 백분위 (100점 기준)'),
    englishGradeTable: { 1: 100, 2: 98, 3: 95, 4: 85, 5: 70, 6: 50, 7: 30, 8: 10, 9: 0 },
    excludedNotes: ['한국사 감점(5·6등급 1점, 7~9등급 2점)은 몇 점 만점 기준인지 원문에 없어 반영하지 않았어요.'],
    notes: ['의예과·약학과·간호학과는 표준점수 산출식이 원문에 없어 목록에서 뺐어요.'],
  }, [
    ['type1', '일반전형Ⅰ', { fixed: { english: 0.20, inquiry: 0.20 }, ranked: [{ areas: ['korean', 'math'], weights: [0.40, 0.20] }] }],
    ['type2', '일반전형Ⅱ', { fixed: { english: 0.20, inquiry: 0.30 }, ranked: [{ areas: ['korean', 'math'], weights: [0.50] }] }],
  ]),
  ...p6('한국기술교육대학교', 'koreatech', src3('2028학년도 한국기술교육대학교 대학입학전형시행계획', 'https://www.koreatech.ac.kr/boardDownload.es?mid=a40601000000&bid=0036&list_no=55718&seq=1', '본문 4·12쪽'), {
    scale: scale(1, '총점 100점 기준'),
    // 원문의 영어 환산점수는 20점 만점(20%)이라 100점 만점으로 바꿔 넣었다.
    englishGradeTable: { 1: 100, 2: 97.5, 3: 95, 4: 90, 5: 80, 6: 70, 7: 60, 8: 50, 9: 40 },
    notes: ['원문의 정시 반영방법에는 한국사 반영이 적혀 있지 않아요.'],
  }, [
    ['natural', '공학·ICT융합 / 자율전공(자연)', { fixed: { korean: 0.20, math: 0.35, english: 0.20, inquiryScience: 0.25 } }],
    ['humanities', '사회융합 / 자율전공(인문)', best(0.35, 0.20, 0.20, 0.25)],
  ]),
  ...p6('제주대학교', 'jeju', src3('2028학년도 제주대학교 대학입학전형 시행계획', 'https://ibsi.jejunu.ac.kr/files/ibsi/content/202604/b4b03050ad5cb3c162492e94147179c5.pdf', '본문 47-48쪽'), {
    scale: scale(10, '총점 1,000점 + 한국사 가산점'), roundingDecimals: 1,
    englishGradeTable: { 1: 100, 2: 95, 3: 90, 4: 85, 5: 80, 6: 70, 7: 60, 8: 50, 9: 30 },
    historyBonusTable: HISTORY_10, inquiryTypes: ['social', 'science', 'vocational'],
  }, [
    ['humanities', '인문사회계열', best(0.30, 0.20, 0.20, 0.30)],
    ['natural', '자연·공학계열', best(0.20, 0.30, 0.20, 0.30)],
    ['science', '의예·수의예·약학·물리교육·생물교육 (과학탐구 필수)', { fixed: { korean: 0.20, math: 0.30, english: 0.20, inquiryScience: 0.30 } }],
  ]),
  ...p6('단국대학교', 'dankook', src3('2028학년도 단국대학교 대학입학전형시행계획', 'https://ipsi.dankook.ac.kr/bbs/filedown.php?bbsid=che_ipca&file_seq=6721', '본문 33쪽'), {
    scale: scale(9, '수능 900점 + 한국사 가산점 (학생부 10% 미반영)'),
    englishGradeTable: { 1: 100, 2: 98, 3: 95, 4: 85, 5: 70, 6: 40, 7: 15, 8: 5, 9: 0 },
    historyBonusTable: { 1: 5, 2: 5, 3: 5, 4: 5, 5: 4, 6: 3, 7: 2, 8: 1, 9: 0 },
    excludedNotes: ['학생부 정성평가 10%는 반영하지 않았어요.'],
    notes: ['의예과·치의예과·약학과는 표준점수 산출식이 원문에 없어 목록에서 뺐어요.'],
  }, [
    ['jukjeon-econ', '죽전 경영경제·국제경영·퇴계혁신', mix(0.25, 0.35, 0.20, 0.10, 0.10)],
    ['jukjeon-humanities', '죽전 인문', mix(0.35, 0.25, 0.20, 0.15, 0.05)],
    ['jukjeon-natural', '죽전 자연', mix(0.25, 0.35, 0.20, 0.05, 0.15)],
    ['jukjeon-arch', '죽전 건축학전공(5년제)', mix(0.35, 0.25, 0.20, 0.10, 0.10)],
    ['jukjeon-film', '죽전 영화전공(이론·연출·스탭)', { fixed: { korean: 0.50, english: 0.30, inquirySocial: 0.10, inquiryScience: 0.10 } }],
    ['cheonan-free', '천안 율곡혁신·간호·심리', best(0.30, 0.35, 0.20, 0.15)],
    ['cheonan-humanities', '천안 인문', best(0.35, 0.25, 0.20, 0.20)],
    ['cheonan-natural', '천안 자연', best(0.20, 0.40, 0.20, 0.20)],
  ]),
  ...p6('가천대학교', 'gachon', src3('2028학년도 가천대학교 대학입학전형시행계획 (대교협 모음집)', 'https://www.adiga.kr/cmm/com/file/fileDown.do?fileId=00000000000000256172&fileSn=1', '본문 2·25쪽'), {
    scale: scale(1, '우수한 영역 순 5:4:3:2로 합친 백분위 (100점 기준)'),
    englishGradeTable: { 1: 98, 2: 95, 3: 92, 4: 86, 5: 80, 6: 60, 7: 50, 8: 40, 9: 30 },
    notes: ['국어·수학·영어·사회탐구·과학탐구 중 우수한 4개 영역을 반영해요. 한국사는 응시만 필수예요.', '의예과·한의예과·약학과는 반영비율이 달라 목록에서 뺐어요.'],
  }, [
    ['general', '일반전형1 (전체 모집단위)', { ranked: [{ areas: ['korean', 'math', 'english', 'inquirySocial', 'inquiryScience'], weights: [5 / 14, 4 / 14, 3 / 14, 2 / 14] }] }],
  ]),
);
for (const r of COMPASS_RULES) {
  if (r.source?.checkedOn === '2026-12-23' && !r.notes.some((n) => n.includes('학교폭력'))) {
    r.notes.push('학교폭력 조치사항 감점은 반영하지 않은 값이에요.');
  }
}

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

// 5순위 대학 정시 모집단위 (pending CSV 정시 행, 계열은 사용자가 선택)
Object.assign(COMPASS_UNITS, {
  "서울대학교": [
    {
      "unit": "간호대학 (본교)",
      "group": "나",
      "quota": 19
    },
    {
      "unit": "건설환경도시공학부 (본교)",
      "group": "나",
      "quota": 17
    },
    {
      "unit": "건축학과 (본교)",
      "group": "나",
      "quota": 15
    },
    {
      "unit": "경영대학 (본교)",
      "group": "나",
      "quota": 50
    },
    {
      "unit": "경제학부 (본교)",
      "group": "나",
      "quota": 62
    },
    {
      "unit": "공과대학 광역 (본교)",
      "group": "나",
      "quota": 16
    },
    {
      "unit": "공과대학 전체 (본교)",
      "group": "나",
      "quota": 17
    },
    {
      "unit": "공예과 (본교)",
      "group": "나",
      "quota": 15
    },
    {
      "unit": "국어교육과 (본교)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "기계공학부 (본교)",
      "group": "나",
      "quota": 32
    },
    {
      "unit": "농경제사회학부 (본교)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "농업생명과학대학 전체 (본교)",
      "group": "나",
      "quota": 12
    },
    {
      "unit": "동양화과 (본교)",
      "group": "나",
      "quota": 15
    },
    {
      "unit": "디자인과 (본교)",
      "group": "나",
      "quota": 21
    },
    {
      "unit": "물리·천문학부 물리학전공 (본교)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "물리·천문학부 천문학전공 (본교)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "물리교육과 (본교)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "미술대학 전체 (본교)",
      "group": "나",
      "quota": 1
    },
    {
      "unit": "바이오시스템·소재학부 (본교)",
      "group": "나",
      "quota": 15
    },
    {
      "unit": "사범대학 전체(체육교육과 제외) (본교)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "사회과학대학 전체 (본교)",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "사회교육과 (본교)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "사회학과 (본교)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "산림과학부 (본교)",
      "group": "나",
      "quota": 12
    },
    {
      "unit": "산업공학과 (본교)",
      "group": "나",
      "quota": 16
    },
    {
      "unit": "생명과학부 (본교)",
      "group": "나",
      "quota": 18
    },
    {
      "unit": "생물교육과 (본교)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "생활과학대학 전체 (본교)",
      "group": "나",
      "quota": 3
    },
    {
      "unit": "서양화과 (본교)",
      "group": "나",
      "quota": 20
    },
    {
      "unit": "성악과 (본교)",
      "group": "나",
      "quota": 25
    },
    {
      "unit": "소비자아동학부 소비자학전공 (본교)",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "소비자아동학부 아동가족학전공 (본교)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "수리과학부 (본교)",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "수의예과 (본교)",
      "group": "나",
      "quota": 15
    },
    {
      "unit": "수학교육과 (본교)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "스마트시스템과학과 (본교)",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "식물생산과학부 (본교)",
      "group": "나",
      "quota": 18
    },
    {
      "unit": "식품·동물생명공학부 (본교)",
      "group": "나",
      "quota": 13
    },
    {
      "unit": "식품영양학과 (본교)",
      "group": "나",
      "quota": 11
    },
    {
      "unit": "심리학과 (본교)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "약학계열 (본교)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "에너지자원공학과 (본교)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "역사교육과 (본교)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "역사학부 (본교)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "영어교육과 (본교)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "원자핵공학과 (본교)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "음악대학 전체 (본교)",
      "group": "나",
      "quota": 2
    },
    {
      "unit": "음악학과 (본교)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "응용생물화학부 (본교)",
      "group": "나",
      "quota": 11
    },
    {
      "unit": "의류학과 (본교)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "의학과 (본교)",
      "group": "나",
      "quota": 30
    },
    {
      "unit": "인문계열 (본교)",
      "group": "나",
      "quota": 67
    },
    {
      "unit": "인문대학 전체 (본교)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "자연과학대학 전체 (본교)",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "자유전공학부 (본교)",
      "group": "나",
      "quota": 41
    },
    {
      "unit": "작곡과 (본교)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "재료공학부 (본교)",
      "group": "나",
      "quota": 35
    },
    {
      "unit": "전기·정보공학부 (본교)",
      "group": "나",
      "quota": 52
    },
    {
      "unit": "정치외교학부 (본교)",
      "group": "나",
      "quota": 16
    },
    {
      "unit": "조경·지역시스템공학부 (본교)",
      "group": "나",
      "quota": 11
    },
    {
      "unit": "조선해양공학과 (본교)",
      "group": "나",
      "quota": 14
    },
    {
      "unit": "조소과 (본교)",
      "group": "나",
      "quota": 19
    },
    {
      "unit": "지구과학교육과 (본교)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "지구환경과학부 (본교)",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "지리교육과 (본교)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "지리학과 (본교)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "첨단융합학부 (본교)",
      "group": "나",
      "quota": 50
    },
    {
      "unit": "체육교육과 (본교)",
      "group": "나",
      "quota": 32
    },
    {
      "unit": "치의학과 (본교)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "컴퓨터공학부 (본교)",
      "group": "나",
      "quota": 25
    },
    {
      "unit": "통계학과 (본교)",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "학부대학 광역 (본교)",
      "group": "나",
      "quota": 22
    },
    {
      "unit": "항공우주공학과 (본교)",
      "group": "나",
      "quota": 12
    },
    {
      "unit": "화학교육과 (본교)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "화학부 (본교)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "화학생물공학부 (본교)",
      "group": "나",
      "quota": 31
    }
  ],
  "연세대학교": [
    {
      "unit": "AI반도체학부 (미래)",
      "group": "가군",
      "quota": 12
    },
    {
      "unit": "AI보건정보관리학과 (미래)",
      "group": "가군",
      "quota": 6
    },
    {
      "unit": "IT융합공학전공 (서울)",
      "group": "가군",
      "quota": 4
    },
    {
      "unit": "간호학과 (미래)",
      "group": "가군",
      "quota": 10
    },
    {
      "unit": "간호학과 (서울)",
      "group": "가군",
      "quota": 27
    },
    {
      "unit": "건축공학과 (서울)",
      "group": "가군",
      "quota": 15
    },
    {
      "unit": "경영학과 (서울)",
      "group": "가군",
      "quota": 95
    },
    {
      "unit": "경제학부 (서울)",
      "group": "가군",
      "quota": 39
    },
    {
      "unit": "관현악과 (서울)",
      "group": "나군",
      "quota": 40
    },
    {
      "unit": "교육학부 (서울)",
      "group": "가군",
      "quota": 20
    },
    {
      "unit": "교회음악과 (서울)",
      "group": "나군",
      "quota": 17
    },
    {
      "unit": "국어국문학과 (서울)",
      "group": "가군",
      "quota": 16
    },
    {
      "unit": "기계공학부 (서울)",
      "group": "가군",
      "quota": 23
    },
    {
      "unit": "노어노문학과 (서울)",
      "group": "가군",
      "quota": 12
    },
    {
      "unit": "대기과학과 (서울)",
      "group": "가군",
      "quota": 6
    },
    {
      "unit": "데이터사이언스학부 (미래)",
      "group": "가군",
      "quota": 10
    },
    {
      "unit": "도시공학과 (서울)",
      "group": "가군",
      "quota": 10
    },
    {
      "unit": "독어독문학과 (서울)",
      "group": "가군",
      "quota": 12
    },
    {
      "unit": "디스플레이융합공학과 (서울)",
      "group": "가군",
      "quota": 6
    },
    {
      "unit": "디자인예술학부 (미래)",
      "group": "나군",
      "quota": 30
    },
    {
      "unit": "디지털헬스케어학부 (미래)",
      "group": "가군",
      "quota": 17
    },
    {
      "unit": "모빌리티시스템전공 (서울)",
      "group": "가군",
      "quota": 6
    },
    {
      "unit": "문헌정보학과 (서울)",
      "group": "가군",
      "quota": 12
    },
    {
      "unit": "문화인류학과 (서울)",
      "group": "가군",
      "quota": 5
    },
    {
      "unit": "물리치료학과 (미래)",
      "group": "가군",
      "quota": 9
    },
    {
      "unit": "물리학과 (서울)",
      "group": "가군",
      "quota": 7
    },
    {
      "unit": "방사선학과 (미래)",
      "group": "가군",
      "quota": 8
    },
    {
      "unit": "불어불문학과 (서울)",
      "group": "가군",
      "quota": 11
    },
    {
      "unit": "사학과 (서울)",
      "group": "가군",
      "quota": 17
    },
    {
      "unit": "사회복지학과 (서울)",
      "group": "가군",
      "quota": 12
    },
    {
      "unit": "사회학과 (서울)",
      "group": "가군",
      "quota": 12
    },
    {
      "unit": "사회환경시스템공학부 (서울)",
      "group": "가군",
      "quota": 18
    },
    {
      "unit": "산업공학과 (서울)",
      "group": "가군",
      "quota": 9
    },
    {
      "unit": "상경계열 (서울)",
      "group": "가군",
      "quota": 55
    },
    {
      "unit": "생명공학과 (서울)",
      "group": "가군",
      "quota": 10
    },
    {
      "unit": "생명과학부 (서울)",
      "group": "가군",
      "quota": 10
    },
    {
      "unit": "생화학과 (서울)",
      "group": "가군",
      "quota": 3
    },
    {
      "unit": "성악과 (서울)",
      "group": "나군",
      "quota": 24
    },
    {
      "unit": "소프트웨어학부 (미래)",
      "group": "가군",
      "quota": 47
    },
    {
      "unit": "수학과 (서울)",
      "group": "가군",
      "quota": 9
    },
    {
      "unit": "스포츠응용산업학과 (서울)",
      "group": "가군",
      "quota": 24
    },
    {
      "unit": "시스템반도체공학과 (서울)",
      "group": "가군",
      "quota": 20
    },
    {
      "unit": "시스템생물학과 (서울)",
      "group": "가군",
      "quota": 4
    },
    {
      "unit": "식품영양학과 (서울)",
      "group": "가군",
      "quota": 6
    },
    {
      "unit": "신소재공학부 (서울)",
      "group": "가군",
      "quota": 19
    },
    {
      "unit": "신학과 (서울)",
      "group": "가군",
      "quota": 20
    },
    {
      "unit": "실내건축학과 (서울)",
      "group": "가군",
      "quota": 6
    },
    {
      "unit": "심리학과 (서울)",
      "group": "가군",
      "quota": 11
    },
    {
      "unit": "아동·가족학과 (서울)",
      "group": "가군",
      "quota": 6
    },
    {
      "unit": "약학과 (서울)",
      "group": "가군",
      "quota": 9
    },
    {
      "unit": "언더우드학부(인문·사회) (서울)",
      "group": "가군",
      "quota": 5
    },
    {
      "unit": "언론홍보영상학부 (서울)",
      "group": "가군",
      "quota": 15
    },
    {
      "unit": "영어영문학과 (서울)",
      "group": "가군",
      "quota": 26
    },
    {
      "unit": "융합과학공학부(ISE) (서울)",
      "group": "가군",
      "quota": 10
    },
    {
      "unit": "융합인문사회과학부(HASS) (서울)",
      "group": "가군",
      "quota": 5
    },
    {
      "unit": "음악대학(예능계열) (서울)",
      "group": "나군",
      "quota": 2
    },
    {
      "unit": "응용통계학과 (서울)",
      "group": "가군",
      "quota": 12
    },
    {
      "unit": "의류환경학과 (서울)",
      "group": "가군",
      "quota": 6
    },
    {
      "unit": "의예과 (미래)",
      "group": "나군",
      "quota": 19
    },
    {
      "unit": "의예과 (서울)",
      "group": "가군",
      "quota": 34
    },
    {
      "unit": "임상병리학과 (미래)",
      "group": "가군",
      "quota": 10
    },
    {
      "unit": "자율융합계열 (미래)",
      "group": "나군",
      "quota": 140
    },
    {
      "unit": "작곡과 (서울)",
      "group": "나군",
      "quota": 19
    },
    {
      "unit": "작업치료학과 (미래)",
      "group": "가군",
      "quota": 9
    },
    {
      "unit": "전기전자공학부 (서울)",
      "group": "가군",
      "quota": 33
    },
    {
      "unit": "정치외교학과 (서울)",
      "group": "가군",
      "quota": 26
    },
    {
      "unit": "중어중문학과 (서울)",
      "group": "가군",
      "quota": 11
    },
    {
      "unit": "지구시스템과학과 (서울)",
      "group": "가군",
      "quota": 8
    },
    {
      "unit": "지능형반도체전공 (서울)",
      "group": "가군",
      "quota": 9
    },
    {
      "unit": "진리자유학부(인문) (서울)",
      "group": "가군",
      "quota": 39
    },
    {
      "unit": "진리자유학부(자연) (서울)",
      "group": "가군",
      "quota": 34
    },
    {
      "unit": "천문우주학과 (서울)",
      "group": "가군",
      "quota": 7
    },
    {
      "unit": "철학과 (서울)",
      "group": "가군",
      "quota": 12
    },
    {
      "unit": "첨단컴퓨팅학부 (서울)",
      "group": "가군",
      "quota": 39
    },
    {
      "unit": "체육교육학과 (서울)",
      "group": "가군",
      "quota": 27
    },
    {
      "unit": "치위생학과 (미래)",
      "group": "가군",
      "quota": 7
    },
    {
      "unit": "치의예과 (서울)",
      "group": "가군",
      "quota": 18
    },
    {
      "unit": "통합디자인학과 (서울)",
      "group": "가군",
      "quota": 6
    },
    {
      "unit": "피아노과 (서울)",
      "group": "나군",
      "quota": 20
    },
    {
      "unit": "해당 모집단위 통합선발(고른기회전형 농어촌학생) (서울)",
      "group": "가군",
      "quota": 81
    },
    {
      "unit": "해당 모집단위 통합선발(고른기회전형 연세한마음학생) (서울)",
      "group": "가군",
      "quota": 77
    },
    {
      "unit": "해당 모집단위 통합선발(고른기회전형 특성화고교졸업자) (서울)",
      "group": "가군",
      "quota": 24
    },
    {
      "unit": "행정학과 (서울)",
      "group": "가군",
      "quota": 25
    },
    {
      "unit": "화공생명공학부 (서울)",
      "group": "가군",
      "quota": 16
    },
    {
      "unit": "화학과 (서울)",
      "group": "가군",
      "quota": 10
    }
  ],
  "고려대학교": [
    {
      "unit": "가정교육과 (서울)",
      "group": "가",
      "quota": 9
    },
    {
      "unit": "간호학과 (서울)",
      "group": "가",
      "quota": 15
    },
    {
      "unit": "건축사회환경공학부 (서울)",
      "group": "가",
      "quota": 21
    },
    {
      "unit": "건축학과 (서울)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "경영학과 (서울)",
      "group": "가",
      "quota": 79
    },
    {
      "unit": "경제통계학부 (세종)",
      "group": "가",
      "quota": 14
    },
    {
      "unit": "경제학과 (서울)",
      "group": "가",
      "quota": 31
    },
    {
      "unit": "공공사회·통일외교학부 (세종)",
      "group": "다",
      "quota": 17
    },
    {
      "unit": "공과대학 (서울)",
      "group": "가",
      "quota": 16
    },
    {
      "unit": "교육학과 (서울)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "국어교육과 (서울)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "국어국문학과 (서울)",
      "group": "가",
      "quota": 13
    },
    {
      "unit": "국제스포츠학부 (세종)",
      "group": "가",
      "quota": 15
    },
    {
      "unit": "국제학부 (서울)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "글로벌학부 (세종)",
      "group": "나",
      "quota": 35
    },
    {
      "unit": "글로벌한국융합학부 (서울)",
      "group": "가"
    },
    {
      "unit": "기계공학부 (서울)",
      "group": "가",
      "quota": 31
    },
    {
      "unit": "노어노문학과 (서울)",
      "group": "가",
      "quota": 9
    },
    {
      "unit": "데이터과학과 (서울)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "독어독문학과 (서울)",
      "group": "가",
      "quota": 9
    },
    {
      "unit": "디자인조형학부 (서울)",
      "group": "가",
      "quota": 35
    },
    {
      "unit": "디지털헬스케어공학과 (세종)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "문화유산융합학부 (세종)",
      "group": "다",
      "quota": 12
    },
    {
      "unit": "문화창의학부 (세종)",
      "group": "다",
      "quota": 15
    },
    {
      "unit": "물리학과 (서울)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "미디어학부 (서울)",
      "group": "가",
      "quota": 15
    },
    {
      "unit": "미래모빌리티학과 (세종)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "바이오시스템의과학부 (서울)",
      "group": "가",
      "quota": 16
    },
    {
      "unit": "바이오의공학부 (서울)",
      "group": "가",
      "quota": 20
    },
    {
      "unit": "반도체공학과 (서울)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "반도체물리학부 (세종)",
      "group": "나",
      "quota": 13
    },
    {
      "unit": "보건정책관리학부 (서울)",
      "group": "가",
      "quota": 18
    },
    {
      "unit": "보건환경융합과학부 (서울)",
      "group": "가",
      "quota": 28
    },
    {
      "unit": "불어불문학과 (서울)",
      "group": "가",
      "quota": 9
    },
    {
      "unit": "빅데이터사이언스학부 (세종)",
      "group": "다",
      "quota": 13
    },
    {
      "unit": "사이버국방학과 (서울)",
      "group": "가",
      "quota": 20
    },
    {
      "unit": "사학과 (서울)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "사회학과 (서울)",
      "group": "가",
      "quota": 18
    },
    {
      "unit": "산업경영공학부 (서울)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "생명공학부 (서울)",
      "group": "가",
      "quota": 26
    },
    {
      "unit": "생명과학부 (서울)",
      "group": "가",
      "quota": 23
    },
    {
      "unit": "생명정보공학과 (세종)",
      "group": "다",
      "quota": 14
    },
    {
      "unit": "서어서문학과 (서울)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "수학과 (서울)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "수학교육과 (서울)",
      "group": "가",
      "quota": 9
    },
    {
      "unit": "스마트도시학부 (세종)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "스마트모빌리티학부 (서울)",
      "group": "가",
      "quota": 20
    },
    {
      "unit": "스마트보안학부 (서울)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "식품공학과 (서울)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "식품생명공학과 (세종)",
      "group": "다",
      "quota": 15
    },
    {
      "unit": "식품자원경제학과 (서울)",
      "group": "가",
      "quota": 13
    },
    {
      "unit": "신소재공학부 (서울)",
      "group": "가",
      "quota": 29
    },
    {
      "unit": "신소재화학과 (세종)",
      "group": "나",
      "quota": 11
    },
    {
      "unit": "심리학부 (서울)",
      "group": "가",
      "quota": 9
    },
    {
      "unit": "약학과 (세종)",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "언어학과 (서울)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "역사교육과 (서울)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "영어교육과 (서울)",
      "group": "가",
      "quota": 14
    },
    {
      "unit": "영어영문학과 (서울)",
      "group": "가",
      "quota": 25
    },
    {
      "unit": "융합경영학부 (세종)",
      "group": "가",
      "quota": 41
    },
    {
      "unit": "융합에너지공학과 (서울)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "응용수리과학부 (세종)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "의학과 (서울)",
      "group": "가",
      "quota": 26
    },
    {
      "unit": "인공지능사이버보안학과 (세종)",
      "group": "나",
      "quota": 16
    },
    {
      "unit": "인공지능학과 (서울)",
      "group": "가",
      "quota": 25
    },
    {
      "unit": "일어일문학과 (서울)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "자유전공학부 (서울)",
      "group": "가",
      "quota": 24
    },
    {
      "unit": "자유전공학부(공공정책) (세종)",
      "group": "나",
      "quota": 12
    },
    {
      "unit": "자유전공학부(과학기술) (세종)",
      "group": "가",
      "quota": 9
    },
    {
      "unit": "자유전공학부(글로벌비즈니스) (세종)",
      "group": "다",
      "quota": 12
    },
    {
      "unit": "자유전공학부(문화스포츠) (세종)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "전기전자공학부 (서울)",
      "group": "가",
      "quota": 51
    },
    {
      "unit": "전자·기계융합공학과 (세종)",
      "group": "다",
      "quota": 18
    },
    {
      "unit": "전자및정보공학과 (세종)",
      "group": "다",
      "quota": 30
    },
    {
      "unit": "정부행정학부 (세종)",
      "group": "다",
      "quota": 13
    },
    {
      "unit": "정치외교학과 (서울)",
      "group": "가",
      "quota": 18
    },
    {
      "unit": "중어중문학과 (서울)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "지구환경과학과 (서울)",
      "group": "가",
      "quota": 8
    },
    {
      "unit": "지능형반도체공학과 (세종)",
      "group": "가",
      "quota": 19
    },
    {
      "unit": "지리교육과 (서울)",
      "group": "가",
      "quota": 9
    },
    {
      "unit": "차세대통신학과 (서울)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "철학과 (서울)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "첨단융합신약학과 (세종)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "체육교육과 (서울)",
      "group": "가",
      "quota": 40
    },
    {
      "unit": "컴퓨터소프트웨어학과 (세종)",
      "group": "다",
      "quota": 19
    },
    {
      "unit": "컴퓨터학과 (서울)",
      "group": "가",
      "quota": 30
    },
    {
      "unit": "통계학과 (서울)",
      "group": "가",
      "quota": 20
    },
    {
      "unit": "표준·지식학과 (세종)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "학부대학 (서울)",
      "group": "가",
      "quota": 9
    },
    {
      "unit": "한국사학과 (서울)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "한문학과 (서울)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "행정학과 (서울)",
      "group": "가",
      "quota": 18
    },
    {
      "unit": "화공생명공학과 (서울)",
      "group": "가",
      "quota": 20
    },
    {
      "unit": "화학과 (서울)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "환경생태공학부 (서울)",
      "group": "가",
      "quota": 16
    },
    {
      "unit": "환경시스템공학과 (세종)",
      "group": "다",
      "quota": 13
    }
  ],
  "성균관대학교": [
    {
      "unit": "건설환경공학부 (자연과학)",
      "group": "다",
      "quota": 20
    },
    {
      "unit": "경영학과 (인문사회)",
      "group": "나",
      "quota": 78
    },
    {
      "unit": "공학계열 (자연과학)",
      "group": "나",
      "quota": 214
    },
    {
      "unit": "교육학과 (인문사회)",
      "group": "다",
      "quota": 10
    },
    {
      "unit": "글로벌AI융합학부 (인문사회)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "글로벌경영학과 (인문사회)",
      "group": "다",
      "quota": 48
    },
    {
      "unit": "글로벌경제학과 (인문사회)",
      "group": "다",
      "quota": 34
    },
    {
      "unit": "글로벌리더학부 (인문사회)",
      "group": "나",
      "quota": 23
    },
    {
      "unit": "글로벌바이오메디컬공학과 (자연과학)",
      "group": "다",
      "quota": 12
    },
    {
      "unit": "디자인학과 (인문사회)",
      "group": "가",
      "quota": 38
    },
    {
      "unit": "미술학과(동양화) (인문사회)",
      "group": "가",
      "quota": 18
    },
    {
      "unit": "미술학과(서양화) (인문사회)",
      "group": "가",
      "quota": 19
    },
    {
      "unit": "바이오신약·규제과학과 (자연과학)",
      "group": "나",
      "quota": 16
    },
    {
      "unit": "반도체시스템공학과 (자연과학)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "반도체융합공학과 (자연과학)",
      "group": "다",
      "quota": 36
    },
    {
      "unit": "배터리학과 (자연과학)",
      "group": "다",
      "quota": 10
    },
    {
      "unit": "사회과학계열 (인문사회)",
      "group": "가",
      "quota": 142
    },
    {
      "unit": "수학교육과 (인문사회)",
      "group": "다",
      "quota": 10
    },
    {
      "unit": "스포츠과학과 (자연과학)",
      "group": "가",
      "quota": 28
    },
    {
      "unit": "약학과 (자연과학)",
      "group": "가",
      "quota": 30
    },
    {
      "unit": "양자정보공학과 (자연과학)",
      "group": "다",
      "quota": 11
    },
    {
      "unit": "에너지학과 (자연과학)",
      "group": "다",
      "quota": 16
    },
    {
      "unit": "영상학과 (인문사회)",
      "group": "나",
      "quota": 16
    },
    {
      "unit": "응용AI융합학부(AI융합운영) (인문사회)",
      "group": "다",
      "quota": 5
    },
    {
      "unit": "응용AI융합학부(산업인공지능) (자연과학)",
      "group": "다",
      "quota": 5
    },
    {
      "unit": "의상학과 (인문사회)",
      "group": "가",
      "quota": 16
    },
    {
      "unit": "의예과 (자연과학)",
      "group": "가",
      "quota": 15
    },
    {
      "unit": "인문과학계열 (인문사회)",
      "group": "나",
      "quota": 138
    },
    {
      "unit": "자연과학계열",
      "group": "가",
      "quota": 100
    },
    {
      "unit": "자유전공계열 (인문사회·자연과학)",
      "group": "가",
      "quota": 110
    },
    {
      "unit": "전자전기정보공학부 (자연과학)",
      "group": "나",
      "quota": 69
    },
    {
      "unit": "지능형소프트웨어학과 (자연과학)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "컴퓨터공학과 (자연과학)",
      "group": "나",
      "quota": 20
    },
    {
      "unit": "컴퓨터교육과 (인문사회)",
      "group": "다",
      "quota": 10
    },
    {
      "unit": "한문교육과 (인문사회)",
      "group": "다",
      "quota": 10
    }
  ],
  "한양대학교": [
    {
      "unit": "ICT융합학부 (ERICA)",
      "group": "가",
      "quota": 16
    },
    {
      "unit": "LIONS자율전공학부(인문사회계열) (ERICA)",
      "group": "나",
      "quota": 28
    },
    {
      "unit": "LIONS자율전공학부(자연계열) (ERICA)",
      "group": "나",
      "quota": 34
    },
    {
      "unit": "LIONS자율전공학부(전계열) (ERICA)",
      "group": "다",
      "quota": 94
    },
    {
      "unit": "간호학과 (서울)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "건설환경공학과 (ERICA)",
      "group": "가",
      "quota": 15
    },
    {
      "unit": "건설환경공학과 (서울)",
      "group": "가",
      "quota": 16
    },
    {
      "unit": "건축공학부 (서울)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "건축학부(5년제) (서울)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "건축학부(건축공학전공) (ERICA)",
      "group": "가",
      "quota": 14
    },
    {
      "unit": "건축학부(건축학전공) (ERICA)",
      "group": "가",
      "quota": 14
    },
    {
      "unit": "경영학부 (ERICA)",
      "group": "가",
      "quota": 30
    },
    {
      "unit": "경영학부 (서울)",
      "group": "나",
      "quota": 65
    },
    {
      "unit": "경제금융학부 (서울)",
      "group": "가",
      "quota": 31
    },
    {
      "unit": "경제학부 (ERICA)",
      "group": "나",
      "quota": 20
    },
    {
      "unit": "관광학부 (서울)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "관현악과 (서울)",
      "group": "나",
      "quota": 21
    },
    {
      "unit": "광고홍보학과 (ERICA)",
      "group": "가",
      "quota": 14
    },
    {
      "unit": "교육공학과 (서울)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "교육학과 (서울)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "교통·물류공학과 (ERICA)",
      "group": "가",
      "quota": 15
    },
    {
      "unit": "국방지능정보융합공학부(지능형시스템공학전공) (ERICA)",
      "group": "가",
      "quota": 20
    },
    {
      "unit": "국어교육과 (서울)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "국어국문학과 (서울)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "국제학부 (서울)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "글로벌문화통상학부 (ERICA)",
      "group": "가",
      "quota": 30
    },
    {
      "unit": "기계공학과 (ERICA)",
      "group": "가",
      "quota": 24
    },
    {
      "unit": "기계공학부 (서울)",
      "group": "가",
      "quota": 45
    },
    {
      "unit": "데이터사이언스학부 (서울)",
      "group": "나",
      "quota": 17
    },
    {
      "unit": "도시공학과 (서울)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "디자인계열 (ERICA)",
      "group": "다",
      "quota": 75
    },
    {
      "unit": "로봇공학과 (ERICA)",
      "group": "나",
      "quota": 14
    },
    {
      "unit": "문화인류학과 (ERICA)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "문화콘텐츠학과 (ERICA)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "물리학과 (서울)",
      "group": "가",
      "quota": 9
    },
    {
      "unit": "미디어커뮤니케이션학과 (서울)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "미디어학과 (ERICA)",
      "group": "나",
      "quota": 14
    },
    {
      "unit": "미래자동차공학과 (서울)",
      "group": "나",
      "quota": 17
    },
    {
      "unit": "바이오신약융합학부(바이오나노공학전공) (ERICA)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "바이오신약융합학부(분자의약전공) (ERICA)",
      "group": "가",
      "quota": 13
    },
    {
      "unit": "바이오신약융합학부(학부 모집) (ERICA)",
      "group": "나",
      "quota": 25
    },
    {
      "unit": "반도체공학과 (서울)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "배터리소재화학공학과 (ERICA)",
      "group": "가",
      "quota": 21
    },
    {
      "unit": "보험계리학과 (ERICA)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "사학과 (서울)",
      "group": "가",
      "quota": 8
    },
    {
      "unit": "사회학과 (서울)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "산업경영공학과 (ERICA)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "산업공학과 (서울)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "산업융합학부 (서울)",
      "group": "",
      "quota": 3
    },
    {
      "unit": "상경계열 (ERICA)",
      "group": "가",
      "quota": 2
    },
    {
      "unit": "상경계열 (서울)",
      "group": "가",
      "quota": 8
    },
    {
      "unit": "상경계열 (서울)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "생명공학과 (서울)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "생명과학과 (서울)",
      "group": "나",
      "quota": 12
    },
    {
      "unit": "성악과 (서울)",
      "group": "가",
      "quota": 25
    },
    {
      "unit": "수리데이터사이언스학과 (ERICA)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "수학과 (서울)",
      "group": "나",
      "quota": 11
    },
    {
      "unit": "수학교육과 (서울)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "스포츠과학부 (ERICA)",
      "group": "가",
      "quota": 29
    },
    {
      "unit": "스포츠산업과학부(스포츠매니지먼트전공) (서울)",
      "group": "가",
      "quota": 14
    },
    {
      "unit": "스포츠산업과학부(스포츠사이언스전공) (서울)",
      "group": "나",
      "quota": 17
    },
    {
      "unit": "식품영양학과 (서울)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "신소재공학부 (서울)",
      "group": "나",
      "quota": 25
    },
    {
      "unit": "실내건축디자인학과 (서울)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "약학과 (ERICA)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "에너지공학과 (서울)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "에너지바이오학과 (ERICA)",
      "group": "나",
      "quota": 13
    },
    {
      "unit": "연극영화학과(연기) (서울)",
      "group": "가",
      "quota": 13
    },
    {
      "unit": "연극영화학과(연출및스탭) (서울)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "연극영화학과(영화) (서울)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "영어교육과 (서울)",
      "group": "가",
      "quota": 8
    },
    {
      "unit": "영어영문학과 (서울)",
      "group": "가",
      "quota": 15
    },
    {
      "unit": "원자력공학과 (서울)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "유기나노공학과 (서울)",
      "group": "가",
      "quota": 8
    },
    {
      "unit": "융합전자공학부 (서울)",
      "group": "나",
      "quota": 55
    },
    {
      "unit": "의류학과 (서울)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "의예과 (서울)",
      "group": "나",
      "quota": 44
    },
    {
      "unit": "인공지능학과 (ERICA)",
      "group": "나",
      "quota": 23
    },
    {
      "unit": "인문계열 (ERICA)",
      "group": "가",
      "quota": 2
    },
    {
      "unit": "인문계열 (서울)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "인문계열 (서울)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "자연계열 (ERICA)",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "자연계열 (서울)",
      "group": "가",
      "quota": 30
    },
    {
      "unit": "자연계열 (서울)",
      "group": "나",
      "quota": 16
    },
    {
      "unit": "자원환경공학과 (서울)",
      "group": "가",
      "quota": 9
    },
    {
      "unit": "작곡과 (서울)",
      "group": "가",
      "quota": 14
    },
    {
      "unit": "전기·생체공학부(바이오메디컬공학전공) (서울)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "전기·생체공학부(전기공학전공) (서울)",
      "group": "나",
      "quota": 15
    },
    {
      "unit": "전자공학부 (ERICA)",
      "group": "가",
      "quota": 44
    },
    {
      "unit": "정보시스템학과(상경) (서울)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "정책학과 (서울)",
      "group": "나",
      "quota": 28
    },
    {
      "unit": "정치외교학과 (서울)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "중어중문학과 (서울)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "차세대반도체융합공학부(반도체·디스플레이공학전공) (ERICA)",
      "group": "가",
      "quota": 15
    },
    {
      "unit": "차세대반도체융합공학부(신소재·반도체공학전공) (ERICA)",
      "group": "가",
      "quota": 27
    },
    {
      "unit": "차세대반도체융합공학부(학부 모집) (ERICA)",
      "group": "나",
      "quota": 20
    },
    {
      "unit": "철학과 (서울)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "컴퓨터소프트웨어학부 (서울)",
      "group": "다",
      "quota": 45
    },
    {
      "unit": "컴퓨터학부(지능형클라우드전공) (ERICA)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "컴퓨터학부(컴퓨터전공) (ERICA)",
      "group": "가",
      "quota": 14
    },
    {
      "unit": "컴퓨터학부(학부 모집) (ERICA)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "파이낸스경영학과 (서울)",
      "group": "다",
      "quota": 20
    },
    {
      "unit": "피아노과 (서울)",
      "group": "가",
      "quota": 19
    },
    {
      "unit": "한양인터칼리지학부 (서울)",
      "group": "다",
      "quota": 55
    },
    {
      "unit": "해양융합공학과 (ERICA)",
      "group": "가",
      "quota": 14
    },
    {
      "unit": "행정학과 (서울)",
      "group": "나",
      "quota": 12
    },
    {
      "unit": "화학공학과 (서울)",
      "group": "나",
      "quota": 14
    },
    {
      "unit": "화학과 (서울)",
      "group": "가",
      "quota": 12
    }
  ],
  "서강대학교": [
    {
      "unit": "경제학과·경영학부·지식융합미디어학부 선발단위 (본교)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "수학과·물리학과·화학과·생명과학과·전자공학과·화공생명공학과·기계공학과·컴퓨터공학과 선발단위 (본교)",
      "group": "나",
      "quota": 20
    },
    {
      "unit": "인문학부·영문학부·유럽문화학과·중국문화학과·사회과학부·경제학과·경영학부·지식융합미디어학부·글로벌한국학부 선발단위 (본교)",
      "group": "나",
      "quota": 28
    },
    {
      "unit": "전자공학과·화공생명공학과·기계공학과·컴퓨터공학과 선발단위 (본교)",
      "group": "나",
      "quota": 3
    }
  ],
  "중앙대학교": [
    {
      "unit": "AI학과 (서울)",
      "group": "가",
      "quota": 20
    },
    {
      "unit": "간호학과 (서울)",
      "group": "가",
      "quota": 68
    },
    {
      "unit": "건축학부 (서울)",
      "group": "가",
      "quota": 15
    },
    {
      "unit": "경영경제대학[전공개방모집] (서울)",
      "group": "나",
      "quota": 52
    },
    {
      "unit": "경영학부(경영학) (서울)",
      "group": "다",
      "quota": 199
    },
    {
      "unit": "경영학부(글로벌금융) (서울)",
      "group": "나",
      "quota": 21
    },
    {
      "unit": "경제학부 (서울)",
      "group": "가",
      "quota": 27
    },
    {
      "unit": "공공인재학부 (서울)",
      "group": "가",
      "quota": 23
    },
    {
      "unit": "공과대학[전공개방모집] (서울)",
      "group": "나",
      "quota": 31
    },
    {
      "unit": "공연영상창작학부(공간연출) (서울)",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "공연영상창작학부(문예창작) (다빈치)",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "공연영상창작학부(사진) (다빈치)",
      "group": "나",
      "quota": 23
    },
    {
      "unit": "공연영상창작학부(연극(연출)) (서울)",
      "group": "나",
      "quota": 12
    },
    {
      "unit": "공연영상창작학부(영화) (서울)",
      "group": "나",
      "quota": 22
    },
    {
      "unit": "광고홍보학부(광고홍보학) (서울)",
      "group": "나",
      "quota": 12
    },
    {
      "unit": "교육학과 (서울)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "국어국문학부(국어국문학) (서울)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "국제물류학과 (서울)",
      "group": "나",
      "quota": 11
    },
    {
      "unit": "기계공학부 (서울)",
      "group": "가",
      "quota": 43
    },
    {
      "unit": "도시계획·부동산학과 (서울)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "디자인학부(공예) (다빈치)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "디자인학부(산업디자인) (다빈치)",
      "group": "가",
      "quota": 8
    },
    {
      "unit": "디자인학부(시각디자인) (다빈치)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "디자인학부(실내환경디자인) (다빈치)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "디자인학부(패션) (다빈치)",
      "group": "가",
      "quota": 23
    },
    {
      "unit": "문헌정보학과 (서울)",
      "group": "가",
      "quota": 8
    },
    {
      "unit": "물리학과 (서울)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "미디어커뮤니케이션학부 (서울)",
      "group": "나",
      "quota": 18
    },
    {
      "unit": "미술학부(서양화) (다빈치)",
      "group": "가",
      "quota": 15
    },
    {
      "unit": "미술학부(조소) (다빈치)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "미술학부(한국화) (다빈치)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "사회과학대학[전공개방모집] (서울)",
      "group": "가",
      "quota": 25
    },
    {
      "unit": "사회기반시스템공학부(건설환경플랜트공학) (서울)",
      "group": "다",
      "quota": 15
    },
    {
      "unit": "사회기반시스템공학부(도시시스템공학) (서울)",
      "group": "가",
      "quota": 8
    },
    {
      "unit": "사회복지학부 (서울)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "사회학과 (서울)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "산업보안학과(자연) (서울)",
      "group": "나",
      "quota": 11
    },
    {
      "unit": "생명공학대학[전공개방모집] (다빈치)",
      "group": "나",
      "quota": 65
    },
    {
      "unit": "생명과학과 (서울)",
      "group": "가",
      "quota": 13
    },
    {
      "unit": "생명자원공학부(동물생명공학) (다빈치)",
      "group": "가",
      "quota": 15
    },
    {
      "unit": "생명자원공학부(식물생명공학) (다빈치)",
      "group": "나",
      "quota": 12
    },
    {
      "unit": "소프트웨어학부 (서울)",
      "group": "다",
      "quota": 70
    },
    {
      "unit": "수학과 (서울)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "스포츠과학부(생활·레저스포츠, 스포츠산업) (다빈치)",
      "group": "나",
      "quota": 52
    },
    {
      "unit": "시스템생명공학과 (다빈치)",
      "group": "가",
      "quota": 14
    },
    {
      "unit": "식품공학부(식품공학) (다빈치)",
      "group": "가",
      "quota": 24
    },
    {
      "unit": "식품공학부(식품영양학) (다빈치)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "심리학과 (서울)",
      "group": "나",
      "quota": 14
    },
    {
      "unit": "아시아문화학부(일본어문학) (서울)",
      "group": "다",
      "quota": 8
    },
    {
      "unit": "아시아문화학부(중국어문학) (서울)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "약학부 (서울)",
      "group": "가",
      "quota": 35
    },
    {
      "unit": "에너지시스템공학부 (서울)",
      "group": "나",
      "quota": 20
    },
    {
      "unit": "역사학과 (서울)",
      "group": "가",
      "quota": 8
    },
    {
      "unit": "영어교육과 (서울)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "영어영문학과 (서울)",
      "group": "가",
      "quota": 15
    },
    {
      "unit": "예술공학부 (다빈치)",
      "group": "나",
      "quota": 57
    },
    {
      "unit": "유럽문화학부(독일어문학) (서울)",
      "group": "다",
      "quota": 6
    },
    {
      "unit": "유럽문화학부(러시아어문학) (서울)",
      "group": "다",
      "quota": 6
    },
    {
      "unit": "유럽문화학부(프랑스어문학) (서울)",
      "group": "다",
      "quota": 10
    },
    {
      "unit": "유아교육과 (서울)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "융합공학부 (서울)",
      "group": "나",
      "quota": 14
    },
    {
      "unit": "음악학부(관현악) (다빈치)",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "음악학부(성악) (다빈치)",
      "group": "나",
      "quota": 14
    },
    {
      "unit": "음악학부(작곡) (다빈치)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "음악학부(피아노) (다빈치)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "응용통계학과 (서울)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "의학부 (서울)",
      "group": "나",
      "quota": 32
    },
    {
      "unit": "인문대학[전공개방모집] (서울)",
      "group": "나",
      "quota": 36
    },
    {
      "unit": "자연과학대학[전공개방모집] (서울)",
      "group": "나",
      "quota": 30
    },
    {
      "unit": "전자전기공학부 (서울)",
      "group": "나",
      "quota": 26
    },
    {
      "unit": "전통예술학부(음악예술) (다빈치)",
      "group": "가",
      "quota": 2
    },
    {
      "unit": "정치국제학과 (서울)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "지능형반도체공학과 (서울)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "지식경영학부 (서울)",
      "group": "",
      "quota": 10
    },
    {
      "unit": "창의ICT공과대학[전공개방모집] (서울)",
      "group": "다",
      "quota": 114
    },
    {
      "unit": "철학과 (서울)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "첨단소재공학과 (다빈치)",
      "group": "가",
      "quota": 15
    },
    {
      "unit": "체육교육과 (서울)",
      "group": "가",
      "quota": 15
    },
    {
      "unit": "화학공학과 (서울)",
      "group": "가",
      "quota": 27
    },
    {
      "unit": "화학과 (서울)",
      "group": "나",
      "quota": 10
    }
  ],
  "경희대학교": [
    {
      "unit": "Hospitality경영학과 (서울)",
      "group": "가",
      "quota": 31
    },
    {
      "unit": "PostModern음악학과 (국제)",
      "group": "나",
      "quota": 2
    },
    {
      "unit": "간호학과 (서울)",
      "group": "가",
      "quota": 28
    },
    {
      "unit": "건축공학과 (국제)",
      "group": "나",
      "quota": 25
    },
    {
      "unit": "건축학과 (국제)",
      "group": "나",
      "quota": 17
    },
    {
      "unit": "경영회계계열 (서울)",
      "group": "가",
      "quota": 85
    },
    {
      "unit": "경제학과 (서울)",
      "group": "가",
      "quota": 31
    },
    {
      "unit": "골프산업학과 (국제)",
      "group": "나",
      "quota": 16
    },
    {
      "unit": "관광·엔터테인먼트학부 (서울)",
      "group": "가",
      "quota": 18
    },
    {
      "unit": "국어국문학과 (서울)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "국제학과",
      "group": "가",
      "quota": 33
    },
    {
      "unit": "글로벌Hospitality·관광학과 (서울)",
      "group": "가",
      "quota": 3
    },
    {
      "unit": "글로벌커뮤니케이션학부 (국제)",
      "group": "가",
      "quota": 16
    },
    {
      "unit": "기계공학부 (국제)",
      "group": "나",
      "quota": 47
    },
    {
      "unit": "기악과 (서울)",
      "group": "가",
      "quota": 71
    },
    {
      "unit": "도예학과 (국제)",
      "group": "나",
      "quota": 2
    },
    {
      "unit": "디지털콘텐츠학과 (국제)",
      "group": "나",
      "quota": 2
    },
    {
      "unit": "러시아어학과 (국제)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "무역학과 (서울)",
      "group": "가",
      "quota": 23
    },
    {
      "unit": "물리학과 (서울)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "미디어학과 (서울)",
      "group": "가",
      "quota": 17
    },
    {
      "unit": "미래정보디스플레이학부 (서울)",
      "group": "가",
      "quota": 31
    },
    {
      "unit": "미술학부 조소 (서울)",
      "group": "나",
      "quota": 11
    },
    {
      "unit": "미술학부 한국화 (서울)",
      "group": "나",
      "quota": 12
    },
    {
      "unit": "미술학부 회화 (서울)",
      "group": "나",
      "quota": 22
    },
    {
      "unit": "빅데이터응용학과 (서울)",
      "group": "가",
      "quota": 8
    },
    {
      "unit": "사학과 (서울)",
      "group": "가",
      "quota": 8
    },
    {
      "unit": "사회기반시스템공학과 (국제)",
      "group": "나",
      "quota": 25
    },
    {
      "unit": "사회학과 (서울)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "산업경영공학과 (국제)",
      "group": "나",
      "quota": 24
    },
    {
      "unit": "산업디자인학과 (국제)",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "생물학과 (서울)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "생체의공학과 (국제)",
      "group": "가",
      "quota": 18
    },
    {
      "unit": "성악과 (서울)",
      "group": "가",
      "quota": 33
    },
    {
      "unit": "소프트웨어융합학과 (국제)",
      "group": "가",
      "quota": 20
    },
    {
      "unit": "수학과 (서울)",
      "group": "가",
      "quota": 13
    },
    {
      "unit": "스마트팜과학과 (국제)",
      "group": "나",
      "quota": 11
    },
    {
      "unit": "스페인어학과 (국제)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "스포츠의학과 (국제)",
      "group": "나",
      "quota": 14
    },
    {
      "unit": "스포츠지도학과 (국제)",
      "group": "나",
      "quota": 2
    },
    {
      "unit": "시각디자인학과 (국제)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "식품생명공학과 (국제)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "식품영양학과 (서울)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "신소재공학과 (국제)",
      "group": "나",
      "quota": 24
    },
    {
      "unit": "아동가족학과 (서울)",
      "group": "가",
      "quota": 8
    },
    {
      "unit": "약과학과 (서울)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "약학과 (서울)",
      "group": "나",
      "quota": 12
    },
    {
      "unit": "연극영화학과 영화연출 및 제작 (국제)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "영어영문학과 (서울)",
      "group": "가",
      "quota": 14
    },
    {
      "unit": "우주과학과 (국제)",
      "group": "나",
      "quota": 13
    },
    {
      "unit": "원자력공학과 (국제)",
      "group": "나",
      "quota": 18
    },
    {
      "unit": "유전생명공학과 (국제)",
      "group": "나",
      "quota": 15
    },
    {
      "unit": "융합바이오·신소재공학과 (국제)",
      "group": "나",
      "quota": 13
    },
    {
      "unit": "응용물리학과 (국제)",
      "group": "나",
      "quota": 13
    },
    {
      "unit": "응용수학과 (국제)",
      "group": "나",
      "quota": 12
    },
    {
      "unit": "응용영어통번역학과 (서울)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "응용화학과 (국제)",
      "group": "나",
      "quota": 17
    },
    {
      "unit": "의류디자인학과 (국제)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "의상학과 (서울)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "의예과 (서울)",
      "group": "나",
      "quota": 33
    },
    {
      "unit": "일본어학과 (국제)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "자유전공학부 (국제)",
      "group": "가",
      "quota": 72
    },
    {
      "unit": "자율전공학부 (서울)",
      "group": "가",
      "quota": 46
    },
    {
      "unit": "작곡과 (서울)",
      "group": "가",
      "quota": 16
    },
    {
      "unit": "전자공학부 반도체공학과 (국제)",
      "group": "가",
      "quota": 8
    },
    {
      "unit": "전자공학부 전자공학과 (국제)",
      "group": "가",
      "quota": 36
    },
    {
      "unit": "정치외교학과 (서울)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "조리&푸드디자인학과 (서울)",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "주거환경학과 (서울)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "중국어학과 (국제)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "지리학과(인문) (서울)",
      "group": "가",
      "quota": 9
    },
    {
      "unit": "지리학과(자연) (서울)",
      "group": "가",
      "quota": 9
    },
    {
      "unit": "철학과 (서울)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "체육학과 (국제)",
      "group": "나",
      "quota": 23
    },
    {
      "unit": "치의예과 (서울)",
      "group": "나",
      "quota": 24
    },
    {
      "unit": "컴퓨터공학부 인공지능학과 (국제)",
      "group": "가",
      "quota": 14
    },
    {
      "unit": "컴퓨터공학부 컴퓨터공학과 (국제)",
      "group": "가",
      "quota": 31
    },
    {
      "unit": "태권도학과 (국제)",
      "group": "나",
      "quota": 21
    },
    {
      "unit": "프랑스어학과 (국제)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "한국어학과 (국제)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "한약학과 (서울)",
      "group": "가",
      "quota": 15
    },
    {
      "unit": "한의예과(인문) (서울)",
      "group": "나",
      "quota": 11
    },
    {
      "unit": "한의예과(자연) (서울)",
      "group": "나",
      "quota": 20
    },
    {
      "unit": "행정학과 (서울)",
      "group": "가",
      "quota": 20
    },
    {
      "unit": "화학공학과 (국제)",
      "group": "나",
      "quota": 21
    },
    {
      "unit": "화학과 (서울)",
      "group": "가",
      "quota": 9
    },
    {
      "unit": "환경조경디자인학과 (국제)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "환경학및환경공학과 (국제)",
      "group": "나",
      "quota": 15
    }
  ],
  "한국외국어대학교": [
    {
      "unit": "AI데이터융합학부 (글로벌)",
      "group": "다",
      "quota": 24
    },
    {
      "unit": "AI융합대학[통합모집] (글로벌)",
      "group": "가",
      "quota": 20
    },
    {
      "unit": "Culture & Technology융합대학[통합모집] (글로벌)",
      "group": "가",
      "quota": 31
    },
    {
      "unit": "ELLT학과 (서울)",
      "group": "나",
      "quota": 14
    },
    {
      "unit": "Finance & AI융합학부 (글로벌)",
      "group": "다",
      "quota": 24
    },
    {
      "unit": "Global Business & Technology학부 (글로벌)",
      "group": "다",
      "quota": 17
    },
    {
      "unit": "Language & AI융합학부 (서울)",
      "group": "다",
      "quota": 29
    },
    {
      "unit": "Language & Diplomacy학부 (서울)",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "Language & Trade학부 (서울)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "Social Science & AI융합학부 (서울)",
      "group": "나",
      "quota": 29
    },
    {
      "unit": "경상대학[통합모집] (글로벌)",
      "group": "가",
      "quota": 19
    },
    {
      "unit": "경영학부 (서울)",
      "group": "다",
      "quota": 42
    },
    {
      "unit": "경제학부 (서울)",
      "group": "나",
      "quota": 17
    },
    {
      "unit": "공과계열 (글로벌)",
      "group": "가",
      "quota": 68
    },
    {
      "unit": "국가전략언어계열 (글로벌)",
      "group": "가",
      "quota": 52
    },
    {
      "unit": "국제금융학과 (글로벌)",
      "group": "다",
      "quota": 5
    },
    {
      "unit": "국제통상학과 (서울)",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "국제학부 (서울)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "그리스·불가리아학과 (글로벌)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "글로벌스포츠산업학부",
      "group": "다",
      "quota": 8
    },
    {
      "unit": "기후변화융합학부 (글로벌)",
      "group": "다",
      "quota": 12
    },
    {
      "unit": "네덜란드어과 (서울)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "노어과 (서울)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "독일어과 (서울)",
      "group": "나",
      "quota": 17
    },
    {
      "unit": "디지털콘텐츠학부 (글로벌)",
      "group": "다",
      "quota": 10
    },
    {
      "unit": "루마니아학과 (글로벌)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "말레이·인도네시아어과 (서울)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "몽골어과 (서울)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "미디어커뮤니케이션학부 (서울)",
      "group": "나",
      "quota": 11
    },
    {
      "unit": "바이오메디컬공학부 (글로벌)",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "반도체전자공학부(반도체공학전공) (글로벌)",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "반도체전자공학부(전자공학전공) (글로벌)",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "베트남어과 (서울)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "사학과 (글로벌)",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "사회과학대학[통합모집] (서울)",
      "group": "가",
      "quota": 31
    },
    {
      "unit": "산업경영공학과 (글로벌)",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "상경대학[통합모집] (서울)",
      "group": "가",
      "quota": 26
    },
    {
      "unit": "생명공학과 (글로벌)",
      "group": "다",
      "quota": 9
    },
    {
      "unit": "세르비아·크로아티아학과 (글로벌)",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "수학과 (글로벌)",
      "group": "다",
      "quota": 7
    },
    {
      "unit": "스칸디나비아어과 (서울)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "스페인어과 (서울)",
      "group": "나",
      "quota": 17
    },
    {
      "unit": "아랍어과 (서울)",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "아프리카학부 (글로벌)",
      "group": "나",
      "quota": 17
    },
    {
      "unit": "언어인지과학과 (글로벌)",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "영미문학·문화학과 (서울)",
      "group": "나",
      "quota": 14
    },
    {
      "unit": "영어교육과 (서울)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "영어대학[통합모집] (서울)",
      "group": "가",
      "quota": 37
    },
    {
      "unit": "영어통번역학과 (서울)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "우크라이나학과 (글로벌)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "융합인재학부 (글로벌)",
      "group": "다",
      "quota": 48
    },
    {
      "unit": "융합일본지역학부 (서울)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "이탈리아어과 (서울)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "인도어과 (서울)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "인문대학[통합모집] (글로벌)",
      "group": "가",
      "quota": 21
    },
    {
      "unit": "일본언어문화학부 (서울)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "일본학대학[통합모집] (서울)",
      "group": "가",
      "quota": 16
    },
    {
      "unit": "자연과학대학[통합모집] (글로벌)",
      "group": "가",
      "quota": 48
    },
    {
      "unit": "자유전공학부(글로벌)",
      "group": "다",
      "quota": 70
    },
    {
      "unit": "자유전공학부(서울)",
      "group": "다",
      "quota": 21
    },
    {
      "unit": "전자물리학과 (글로벌)",
      "group": "다",
      "quota": 7
    },
    {
      "unit": "정보통신공학과 (글로벌)",
      "group": "나",
      "quota": 15
    },
    {
      "unit": "정치외교학과 (서울)",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "중국언어문화학부 (서울)",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "중국외교통상학부 (서울)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "중국학대학[통합모집] (서울)",
      "group": "가",
      "quota": 21
    },
    {
      "unit": "중앙아시아학과 (글로벌)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "철학과 (글로벌)",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "체코·슬로바키아학과 (글로벌)",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "컴퓨터공학부 (글로벌)",
      "group": "나",
      "quota": 30
    },
    {
      "unit": "태국학과 (서울)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "통계학과 (글로벌)",
      "group": "다",
      "quota": 7
    },
    {
      "unit": "투어리즘 & 웰니스학부 (글로벌)",
      "group": "다",
      "quota": 10
    },
    {
      "unit": "튀르키예·아제르바이잔학과 (서울)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "특수외국어(유럽지역)계열 (서울)",
      "group": "가",
      "quota": 24
    },
    {
      "unit": "특수외국어(인도·아세안지역)계열 (서울)",
      "group": "가",
      "quota": 24
    },
    {
      "unit": "특수외국어(중동지역)계열 (서울)",
      "group": "가",
      "quota": 21
    },
    {
      "unit": "페르시아어·이란학과 (서울)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "포르투갈어과 (서울)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "폴란드학과 (글로벌)",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "프랑스어학부 (서울)",
      "group": "나",
      "quota": 14
    },
    {
      "unit": "한국어교육과 (서울)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "한국학과 (글로벌)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "핵심외국어계열 (서울)",
      "group": "가",
      "quota": 54
    },
    {
      "unit": "행정학과 (서울)",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "헝가리학과 (글로벌)",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "화학과 (글로벌)",
      "group": "다",
      "quota": 9
    },
    {
      "unit": "환경학과 (글로벌)",
      "group": "다",
      "quota": 9
    }
  ],
  "서울시립대학교": [
    {
      "unit": "건축학부(건축공학전공) (본교)",
      "group": "나",
      "quota": 12
    },
    {
      "unit": "건축학부(건축학전공) (본교)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "경영학부 (본교)",
      "group": "나",
      "quota": 67
    },
    {
      "unit": "경제학부 (본교)",
      "group": "나",
      "quota": 31
    },
    {
      "unit": "공간정보공학과 (본교)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "교통공학과 (본교)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "국사학과 (본교)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "국어국문학과 (본교)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "국제관계학과 (본교)",
      "group": "나",
      "quota": 13
    },
    {
      "unit": "기계정보공학과 (본교)",
      "group": "나",
      "quota": 12
    },
    {
      "unit": "도시공학과 (본교)",
      "group": "나",
      "quota": 11
    },
    {
      "unit": "도시사회학과 (본교)",
      "group": "나",
      "quota": 14
    },
    {
      "unit": "도시행정학과 (본교)",
      "group": "가",
      "quota": 14
    },
    {
      "unit": "물리학과 (본교)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "사회복지학과 (본교)",
      "group": "나",
      "quota": 13
    },
    {
      "unit": "생명과학과 (본교)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "세무학과 (본교)",
      "group": "나",
      "quota": 37
    },
    {
      "unit": "수학과 (본교)",
      "group": "나",
      "quota": 11
    },
    {
      "unit": "스포츠과학과 (본교)",
      "group": "나",
      "quota": 30
    },
    {
      "unit": "신소재공학과 (본교)",
      "group": "나",
      "quota": 22
    },
    {
      "unit": "영어영문학과 (본교)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "융합응용화학과 (본교)",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "음악학과 (본교)",
      "group": "나",
      "quota": 21
    },
    {
      "unit": "인공지능학과 (본교)",
      "group": "가",
      "quota": 15
    },
    {
      "unit": "자유전공학부(인문) (본교)",
      "group": "가",
      "quota": 45
    },
    {
      "unit": "자유전공학부(자연) (본교)",
      "group": "가",
      "quota": 45
    },
    {
      "unit": "전자전기컴퓨터공학부 (본교)",
      "group": "나",
      "quota": 54
    },
    {
      "unit": "조각학과 (본교)",
      "group": "가",
      "quota": 36
    },
    {
      "unit": "조경학과 (본교)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "중국어문화학과 (본교)",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "철학과 (본교)",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "첨단융합학부(융합바이오헬스전공) (본교)",
      "group": "가",
      "quota": 2
    },
    {
      "unit": "첨단융합학부(지능형반도체전공) (본교)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "첨단융합학부(첨단인공지능전공) (본교)",
      "group": "나",
      "quota": 3
    },
    {
      "unit": "컴퓨터과학부 (본교)",
      "group": "나",
      "quota": 20
    },
    {
      "unit": "토목공학과 (본교)",
      "group": "나",
      "quota": 12
    },
    {
      "unit": "통계학과 (본교)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "행정학과 (본교)",
      "group": "나",
      "quota": 28
    },
    {
      "unit": "화학공학과 (본교)",
      "group": "나",
      "quota": 15
    },
    {
      "unit": "환경공학부 (본교)",
      "group": "나",
      "quota": 27
    },
    {
      "unit": "환경원예학과 (본교)",
      "group": "나",
      "quota": 9
    }
  ],
  "국민대학교": [
    {
      "unit": "AI디자인학과 (본교)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "AI빅데이터융합경영학과 (본교)",
      "group": "다",
      "quota": 8
    },
    {
      "unit": "AI빅데이터융합경영학과(자연) (본교)",
      "group": "다",
      "quota": 5
    },
    {
      "unit": "경영정보학부(자연) (본교)",
      "group": "다",
      "quota": 8
    },
    {
      "unit": "경영학부 경영학전공 (본교)",
      "group": "다",
      "quota": 27
    },
    {
      "unit": "경제학과 (본교)",
      "group": "다",
      "quota": 10
    },
    {
      "unit": "공간디자인학과 (본교)",
      "group": "가",
      "quota": 25
    },
    {
      "unit": "공업디자인학과 (본교)",
      "group": "가",
      "quota": 23
    },
    {
      "unit": "교육학과 (본교)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "국제통상금융학과 (본교)",
      "group": "다",
      "quota": 12
    },
    {
      "unit": "금속공예학과 (본교)",
      "group": "가",
      "quota": 16
    },
    {
      "unit": "도자공예학과 (본교)",
      "group": "가",
      "quota": 15
    },
    {
      "unit": "동아시아국제학부 (본교)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "러시아·유라시아학과 (본교)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "미디어·광고학부 광고홍보학전공 (본교)",
      "group": "다",
      "quota": 3
    },
    {
      "unit": "미디어·광고학부 미디어전공 (본교)",
      "group": "다",
      "quota": 6
    },
    {
      "unit": "미술학부 입체미술전공 (본교)",
      "group": "나",
      "quota": 18
    },
    {
      "unit": "미술학부 회화전공 (본교)",
      "group": "가",
      "quota": 20
    },
    {
      "unit": "바이오소재융합공학과 (본교)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "법학부 (본교)",
      "group": "다",
      "quota": 10
    },
    {
      "unit": "사회학과 (본교)",
      "group": "다",
      "quota": 4
    },
    {
      "unit": "산림기후환경학과 (본교)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "소프트웨어학부 (본교)",
      "group": "다",
      "quota": 14
    },
    {
      "unit": "스포츠교육학과 (본교)",
      "group": "가",
      "quota": 20
    },
    {
      "unit": "스포츠산업경영학과 (본교)",
      "group": "가",
      "quota": 20
    },
    {
      "unit": "시각디자인학과 (본교)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "식품영양학과 (본교)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "신소재공학부 에너지·모빌리티재료전공 (본교)",
      "group": "다",
      "quota": 7
    },
    {
      "unit": "신소재공학부 전자화학재료전공 (본교)",
      "group": "다",
      "quota": 7
    },
    {
      "unit": "양자융합공학과 (본교)",
      "group": "다",
      "quota": 7
    },
    {
      "unit": "에너지반도체화학공학과 (본교)",
      "group": "다",
      "quota": 5
    },
    {
      "unit": "영상디자인학과 (본교)",
      "group": "가",
      "quota": 20
    },
    {
      "unit": "융합바이오공학과 (본교)",
      "group": "다",
      "quota": 3
    },
    {
      "unit": "음악학부 관현악전공 (본교)",
      "group": "나",
      "quota": 35
    },
    {
      "unit": "음악학부 성악전공 남자 (본교)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "음악학부 성악전공 여자 (본교)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "음악학부 작곡전공 (본교)",
      "group": "나",
      "quota": 15
    },
    {
      "unit": "음악학부 피아노전공 (본교)",
      "group": "나",
      "quota": 19
    },
    {
      "unit": "의상디자인학과 (본교)",
      "group": "가",
      "quota": 22
    },
    {
      "unit": "인공지능학부 (본교)",
      "group": "다",
      "quota": 11
    },
    {
      "unit": "인문기술융합학부 미래융합전공(A) (본교)",
      "group": "나",
      "quota": 126
    },
    {
      "unit": "인문기술융합학부 미래융합전공(B) (본교)",
      "group": "나",
      "quota": 157
    },
    {
      "unit": "인문기술융합학부 미래융합전공(C) (본교)",
      "group": "나",
      "quota": 65
    },
    {
      "unit": "인문기술융합학부 자유전공(A) (본교)",
      "group": "가",
      "quota": 105
    },
    {
      "unit": "인문기술융합학부 자유전공(B) (본교)",
      "group": "가",
      "quota": 105
    },
    {
      "unit": "자동차·운송디자인학과 (본교)",
      "group": "가",
      "quota": 18
    },
    {
      "unit": "전자공학부 지능형반도체융합전자전공 (본교)",
      "group": "다",
      "quota": 9
    },
    {
      "unit": "정보보안암호수학과 (본교)",
      "group": "다",
      "quota": 4
    },
    {
      "unit": "정치외교학과 (본교)",
      "group": "나",
      "quota": 11
    },
    {
      "unit": "행정학과 (본교)",
      "group": "나",
      "quota": 10
    }
  ],
  "세종대학교": [
    {
      "unit": "AI로봇학과 (본교)",
      "group": "가",
      "quota": 47
    },
    {
      "unit": "AI융합전자공학과 (본교)",
      "group": "가",
      "quota": 13
    },
    {
      "unit": "IT계열 (본교)",
      "group": "가",
      "quota": 55
    },
    {
      "unit": "건설환경공학과 (본교)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "경상호텔관광계열 (본교)",
      "group": "가",
      "quota": 64
    },
    {
      "unit": "경영학부 (본교)",
      "group": "다",
      "quota": 18
    },
    {
      "unit": "경제학과 (본교)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "공과계열 (본교)",
      "group": "나",
      "quota": 90
    },
    {
      "unit": "국방AI로봇융합공학과 (본교)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "국방AI융합시스템공학과 (본교)",
      "group": "가",
      "quota": 8
    },
    {
      "unit": "국제학부 (본교)",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "기계공학과 (본교)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "나노신소재공학과 (본교)",
      "group": "나",
      "quota": 12
    },
    {
      "unit": "물리천문학과 (본교)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "미디어커뮤니케이션학과 (본교)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "반도체시스템공학과 (본교)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "법학과 (본교)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "사이버국방학과 (본교)",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "생명시스템학부 (본교)",
      "group": "가",
      "quota": 20
    },
    {
      "unit": "스마트생명산업융합학과 (본교)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "양자원자력공학과 (본교)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "양자지능정보학과 (본교)",
      "group": "나",
      "quota": 16
    },
    {
      "unit": "우주항공시스템공학부(우주항공공학전공) (본교)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "우주항공시스템공학부(지능형드론융합전공) (본교)",
      "group": "가",
      "quota": 26
    },
    {
      "unit": "우주항공시스템공학부(항공시스템공학전공) (본교)",
      "group": "가",
      "quota": 2
    },
    {
      "unit": "인공지능데이터사이언스학과 (본교)",
      "group": "나",
      "quota": 34
    },
    {
      "unit": "인문사회계열 (본교)",
      "group": "나",
      "quota": 53
    },
    {
      "unit": "자연생명계열 (본교)",
      "group": "나",
      "quota": 57
    },
    {
      "unit": "자유전공학부 (본교)",
      "group": "다",
      "quota": 40
    },
    {
      "unit": "정보보호학과 (본교)",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "조리서비스경영학과 (본교)",
      "group": "",
      "quota": 5
    },
    {
      "unit": "지능정보융합학과 (본교)",
      "group": "가",
      "quota": 31
    },
    {
      "unit": "창의소프트학부(디자인이노베이션전공) (본교)",
      "group": "다",
      "quota": 10
    },
    {
      "unit": "창의소프트학부(만화애니메이션텍전공) (본교)",
      "group": "다",
      "quota": 10
    },
    {
      "unit": "첨단융합계열 (본교)",
      "group": "다",
      "quota": 99
    },
    {
      "unit": "체육학과 (본교)",
      "group": "나",
      "quota": 24
    },
    {
      "unit": "컴퓨터공학과 (본교)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "콘텐츠소프트웨어학과 (본교)",
      "group": "다",
      "quota": 22
    },
    {
      "unit": "패션디자인학과 (본교)",
      "group": "나",
      "quota": 36
    },
    {
      "unit": "행정학과 (본교)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "호텔관광외식경영학부 (본교)",
      "group": "나",
      "quota": 20
    },
    {
      "unit": "호텔외식관광프랜차이즈경영학과 (본교)",
      "group": "",
      "quota": 5
    },
    {
      "unit": "환경융합공학과 (본교)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "회화과 (본교)",
      "group": "나",
      "quota": 34
    }
  ],
  "건국대학교": [
    {
      "unit": "KU자유전공학부 (서울)",
      "group": "가",
      "quota": 60
    },
    {
      "unit": "건축학부 (서울)",
      "group": "가",
      "quota": 39
    },
    {
      "unit": "경영학과 (서울)",
      "group": "나",
      "quota": 65
    },
    {
      "unit": "경제학과 (서울)",
      "group": "나",
      "quota": 32
    },
    {
      "unit": "공과대학자유전공학부 (서울)",
      "group": "다",
      "quota": 60
    },
    {
      "unit": "교육공학과 (서울)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "국어국문학과 (서울)",
      "group": "나",
      "quota": 1
    },
    {
      "unit": "국제무역학과 (서울)",
      "group": "가",
      "quota": 32
    },
    {
      "unit": "기계·로봇·자동차공학부 (서울)",
      "group": "가",
      "quota": 35
    },
    {
      "unit": "기술경영학과 (서울)",
      "group": "가",
      "quota": 15
    },
    {
      "unit": "동물자원과학과 (서울)",
      "group": "나",
      "quota": 14
    },
    {
      "unit": "리빙디자인학과 (서울)",
      "group": "나",
      "quota": 45
    },
    {
      "unit": "문과대학자유전공학부 (서울)",
      "group": "다",
      "quota": 20
    },
    {
      "unit": "문화콘텐츠학과 (서울)",
      "group": "나",
      "quota": 1
    },
    {
      "unit": "물리학과 (서울)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "미디어커뮤니케이션학과 (서울)",
      "group": "나",
      "quota": 1
    },
    {
      "unit": "부동산학과 (서울)",
      "group": "나",
      "quota": 17
    },
    {
      "unit": "사학과 (서울)",
      "group": "나",
      "quota": 1
    },
    {
      "unit": "사회과학대학융합전공학부 (서울)",
      "group": "다",
      "quota": 68
    },
    {
      "unit": "사회환경공학부 (서울)",
      "group": "가",
      "quota": 42
    },
    {
      "unit": "산업공학과 (서울)",
      "group": "가",
      "quota": 15
    },
    {
      "unit": "산업디자인학과 (서울)",
      "group": "다",
      "quota": 34
    },
    {
      "unit": "생명공학부 (서울)",
      "group": "나",
      "quota": 22
    },
    {
      "unit": "생명과학과 (서울)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "생물공학과 (서울)",
      "group": "가",
      "quota": 15
    },
    {
      "unit": "수의예과 (서울)",
      "group": "가",
      "quota": 31
    },
    {
      "unit": "수학과 (서울)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "수학교육과 (서울)",
      "group": "가",
      "quota": 8
    },
    {
      "unit": "식량자원과학과 (서울)",
      "group": "나",
      "quota": 12
    },
    {
      "unit": "식품융합학부 (서울)",
      "group": "나",
      "quota": 25
    },
    {
      "unit": "영상디자인학과 (서울)",
      "group": "다",
      "quota": 35
    },
    {
      "unit": "영어교육과 (서울)",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "영어영문학과 (서울)",
      "group": "나",
      "quota": 2
    },
    {
      "unit": "융합생명과학대학자유전공학부 (서울)",
      "group": "다",
      "quota": 65
    },
    {
      "unit": "음악교육과 (서울)",
      "group": "나",
      "quota": 20
    },
    {
      "unit": "응용통계학과 (서울)",
      "group": "나",
      "quota": 18
    },
    {
      "unit": "의상디자인학과-예체능계 (서울)",
      "group": "나",
      "quota": 17
    },
    {
      "unit": "의상디자인학과-인문계 (서울)",
      "group": "나",
      "quota": 17
    },
    {
      "unit": "이과대학자유전공학부 (서울)",
      "group": "다",
      "quota": 13
    },
    {
      "unit": "인공지능학과 (서울)",
      "group": "가",
      "quota": 27
    },
    {
      "unit": "재료공학과 (서울)",
      "group": "가",
      "quota": 26
    },
    {
      "unit": "전기전자공학부 (서울)",
      "group": "가",
      "quota": 63
    },
    {
      "unit": "정치외교학과 (서울)",
      "group": "나",
      "quota": 13
    },
    {
      "unit": "중어중문학과 (서울)",
      "group": "나",
      "quota": 1
    },
    {
      "unit": "지리학과 (서울)",
      "group": "나",
      "quota": 1
    },
    {
      "unit": "철학과 (서울)",
      "group": "나",
      "quota": 1
    },
    {
      "unit": "첨단바이오공학부 (서울)",
      "group": "나",
      "quota": 19
    },
    {
      "unit": "체육교육과 (서울)",
      "group": "나",
      "quota": 25
    },
    {
      "unit": "커뮤니케이션디자인학과 (서울)",
      "group": "나",
      "quota": 39
    },
    {
      "unit": "컴퓨터공학과 (서울)",
      "group": "가",
      "quota": 32
    },
    {
      "unit": "항공우주·모빌리티공학과 (서울)",
      "group": "가",
      "quota": 25
    },
    {
      "unit": "행정학과 (서울)",
      "group": "나",
      "quota": 25
    },
    {
      "unit": "현대미술학과 (서울)",
      "group": "가",
      "quota": 32
    },
    {
      "unit": "화공·생명·에너지공학부 (서울)",
      "group": "가",
      "quota": 30
    },
    {
      "unit": "화학과 (서울)",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "환경생태과학부 (서울)",
      "group": "나",
      "quota": 23
    }
  ],
  "홍익대학교": [
    {
      "unit": "AID융합과학기술대학 자율전공 (세종캠퍼스)",
      "group": "다",
      "quota": 16
    },
    {
      "unit": "AI기계융합공학과 (세종캠퍼스)",
      "group": "다",
      "quota": 15
    },
    {
      "unit": "건설환경공학과 (서울캠퍼스)",
      "group": "다",
      "quota": 16
    },
    {
      "unit": "건축공학부 (세종캠퍼스)",
      "group": "다",
      "quota": 17
    },
    {
      "unit": "건축학부 건축학전공(5년제) (서울캠퍼스)",
      "group": "다",
      "quota": 16
    },
    {
      "unit": "건축학부 실내건축학전공 (서울캠퍼스)",
      "group": "다",
      "quota": 7
    },
    {
      "unit": "게임학부 게임그래픽디자인전공(미술계) (세종캠퍼스)",
      "group": "가",
      "quota": 13
    },
    {
      "unit": "게임학부 게임소프트웨어전공(공학계) (세종캠퍼스)",
      "group": "다",
      "quota": 11
    },
    {
      "unit": "경영학부 (서울캠퍼스)",
      "group": "다",
      "quota": 85
    },
    {
      "unit": "경제학부 (서울캠퍼스)",
      "group": "다",
      "quota": 14
    },
    {
      "unit": "공연예술학부 실용음악전공 (서울캠퍼스)",
      "group": "나",
      "quota": 2
    },
    {
      "unit": "공예학부 (서울캠퍼스)",
      "group": "나",
      "quota": 12
    },
    {
      "unit": "광고홍보학부 (세종캠퍼스)",
      "group": "다",
      "quota": 27
    },
    {
      "unit": "교육학과 (서울캠퍼스)",
      "group": "다",
      "quota": 9
    },
    {
      "unit": "국어교육과 (서울캠퍼스)",
      "group": "다",
      "quota": 9
    },
    {
      "unit": "국어국문학과 (서울캠퍼스)",
      "group": "다",
      "quota": 7
    },
    {
      "unit": "기계·시스템디자인공학과 (서울캠퍼스)",
      "group": "다",
      "quota": 50
    },
    {
      "unit": "나노반도체공학과 (세종캠퍼스)",
      "group": "다",
      "quota": 14
    },
    {
      "unit": "도시공학과 (서울캠퍼스)",
      "group": "다",
      "quota": 17
    },
    {
      "unit": "독어독문학과 (서울캠퍼스)",
      "group": "다",
      "quota": 7
    },
    {
      "unit": "디자인·예술경영학부 (서울캠퍼스)",
      "group": "다",
      "quota": 15
    },
    {
      "unit": "디자인학부 (서울캠퍼스)",
      "group": "나",
      "quota": 21
    },
    {
      "unit": "미술대학자율전공 (서울캠퍼스)",
      "group": "나",
      "quota": 16
    },
    {
      "unit": "미술학부 (서울캠퍼스)",
      "group": "나",
      "quota": 24
    },
    {
      "unit": "바이오화학융합공학과 (세종캠퍼스)",
      "group": "다",
      "quota": 14
    },
    {
      "unit": "법학부 (서울캠퍼스)",
      "group": "다",
      "quota": 42
    },
    {
      "unit": "불어불문학과 (서울캠퍼스)",
      "group": "다",
      "quota": 7
    },
    {
      "unit": "산업·데이터공학과 (서울캠퍼스)",
      "group": "다",
      "quota": 24
    },
    {
      "unit": "상경학부 (세종캠퍼스)",
      "group": "다",
      "quota": 51
    },
    {
      "unit": "서울캠퍼스자율전공(인문·예능)",
      "group": "다",
      "quota": 67
    },
    {
      "unit": "서울캠퍼스자율전공(자연·예능)",
      "group": "다",
      "quota": 94
    },
    {
      "unit": "세종캠퍼스자율전공(인문·예능)",
      "group": "다",
      "quota": 58
    },
    {
      "unit": "세종캠퍼스자율전공(자연·예능)",
      "group": "다",
      "quota": 58
    },
    {
      "unit": "소프트웨어융합학과 (세종캠퍼스)",
      "group": "다",
      "quota": 20
    },
    {
      "unit": "수학교육과 (서울캠퍼스)",
      "group": "다",
      "quota": 9
    },
    {
      "unit": "신소재·화공시스템공학부 (서울캠퍼스)",
      "group": "다",
      "quota": 44
    },
    {
      "unit": "역사교육과 (서울캠퍼스)",
      "group": "다",
      "quota": 7
    },
    {
      "unit": "영어교육과 (서울캠퍼스)",
      "group": "다",
      "quota": 9
    },
    {
      "unit": "영어영문학과 (서울캠퍼스)",
      "group": "다",
      "quota": 10
    },
    {
      "unit": "예술학과 (서울캠퍼스)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "전자·전기공학부 (서울캠퍼스)",
      "group": "다",
      "quota": 69
    },
    {
      "unit": "전자전기융합공학과 (세종캠퍼스)",
      "group": "다",
      "quota": 17
    },
    {
      "unit": "조선해양모빌리티공학과 (세종캠퍼스)",
      "group": "다",
      "quota": 11
    },
    {
      "unit": "조형대학 (세종캠퍼스)",
      "group": "가",
      "quota": 67
    },
    {
      "unit": "컴퓨터공학과 (서울캠퍼스)",
      "group": "다",
      "quota": 50
    }
  ],
  "숭실대학교": [
    {
      "unit": "AI소프트웨어학부",
      "group": "가",
      "quota": 78
    },
    {
      "unit": "건축학부(건축학·건축공학전공)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "건축학부(실내건축전공)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "경영학부",
      "group": "가",
      "quota": 41
    },
    {
      "unit": "경제학과",
      "group": "가",
      "quota": 31
    },
    {
      "unit": "국어국문학과",
      "group": "가",
      "quota": 8
    },
    {
      "unit": "국제법무학과",
      "group": "가",
      "quota": 14
    },
    {
      "unit": "글로벌미디어학부",
      "group": "다",
      "quota": 27
    },
    {
      "unit": "글로벌통상학과",
      "group": "가",
      "quota": 22
    },
    {
      "unit": "금융학부",
      "group": "가",
      "quota": 20
    },
    {
      "unit": "기계공학부",
      "group": "다",
      "quota": 31
    },
    {
      "unit": "기독교학과",
      "group": "가",
      "quota": 2
    },
    {
      "unit": "독어독문학과",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "물리학과",
      "group": "다",
      "quota": 12
    },
    {
      "unit": "법학과",
      "group": "가",
      "quota": 21
    },
    {
      "unit": "벤처중소기업학과",
      "group": "가",
      "quota": 25
    },
    {
      "unit": "불어불문학과",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "사학과",
      "group": "가",
      "quota": 9
    },
    {
      "unit": "사회복지학부",
      "group": "다",
      "quota": 14
    },
    {
      "unit": "산업·정보시스템공학과",
      "group": "가",
      "quota": 24
    },
    {
      "unit": "수학과",
      "group": "다",
      "quota": 7
    },
    {
      "unit": "스포츠학부",
      "group": "다",
      "quota": 36
    },
    {
      "unit": "신소재공학과",
      "group": "다",
      "quota": 28
    },
    {
      "unit": "언론홍보학과",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "영어영문학과",
      "group": "나",
      "quota": 19
    },
    {
      "unit": "예술창작학부(문예창작전공)",
      "group": "다",
      "quota": 20
    },
    {
      "unit": "의생명시스템학부",
      "group": "다",
      "quota": 18
    },
    {
      "unit": "일어일문학과",
      "group": "가",
      "quota": 8
    },
    {
      "unit": "자유전공학부(인문)",
      "group": "다",
      "quota": 165
    },
    {
      "unit": "자유전공학부(자연)",
      "group": "나",
      "quota": 191
    },
    {
      "unit": "전기공학부",
      "group": "다",
      "quota": 40
    },
    {
      "unit": "정보보호학과",
      "group": "다",
      "quota": 12
    },
    {
      "unit": "정보사회학과",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "정보통계·보험수리학과",
      "group": "다",
      "quota": 12
    },
    {
      "unit": "정치외교학과",
      "group": "가",
      "quota": 13
    },
    {
      "unit": "중어중문학과",
      "group": "가",
      "quota": 8
    },
    {
      "unit": "지능전자공학부",
      "group": "나",
      "quota": 104
    },
    {
      "unit": "철학과",
      "group": "가",
      "quota": 2
    },
    {
      "unit": "컴퓨터학부",
      "group": "다",
      "quota": 22
    },
    {
      "unit": "평생교육학과",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "행정학부",
      "group": "가",
      "quota": 31
    },
    {
      "unit": "화학공학과",
      "group": "다",
      "quota": 23
    },
    {
      "unit": "화학과",
      "group": "다",
      "quota": 14
    },
    {
      "unit": "회계학과",
      "group": "가",
      "quota": 20
    }
  ],
  "동국대학교": [
    {
      "unit": "가정교육과 (서울)",
      "group": "다",
      "quota": 8
    },
    {
      "unit": "건설환경공학과 (서울)",
      "group": "나",
      "quota": 14
    },
    {
      "unit": "건축공학부 (서울)",
      "group": "가",
      "quota": 16
    },
    {
      "unit": "경영대학(단과대학모집) (서울)",
      "group": "다",
      "quota": 76
    },
    {
      "unit": "경제학과 (서울)",
      "group": "가",
      "quota": 25
    },
    {
      "unit": "경찰행정학부 (서울)",
      "group": "나",
      "quota": 19
    },
    {
      "unit": "광고홍보학과 (서울)",
      "group": "나",
      "quota": 15
    },
    {
      "unit": "교육학과 (서울)",
      "group": "다",
      "quota": 8
    },
    {
      "unit": "국어교육과 (서울)",
      "group": "다",
      "quota": 8
    },
    {
      "unit": "국어국문·문예창작학부 (서울)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "국제통상학과 (서울)",
      "group": "가",
      "quota": 20
    },
    {
      "unit": "기계로봇에너지공학과 (서울)",
      "group": "가",
      "quota": 29
    },
    {
      "unit": "문화유산학과 (서울)",
      "group": "가",
      "quota": 1
    },
    {
      "unit": "물리학과 (서울)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "미디어커뮤니케이션학전공 (서울)",
      "group": "가",
      "quota": 16
    },
    {
      "unit": "바이오시스템대학(단과대학모집) (서울)",
      "group": "다",
      "quota": 12
    },
    {
      "unit": "법학과 (서울)",
      "group": "나",
      "quota": 34
    },
    {
      "unit": "북한학전공 (서울)",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "불교학부 (서울)",
      "group": "나",
      "quota": 12
    },
    {
      "unit": "사학과 (서울)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "사회복지학과 (서울)",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "사회학전공 (서울)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "산업시스템공학과 (서울)",
      "group": "가",
      "quota": 19
    },
    {
      "unit": "생명과학과 (서울)",
      "group": "가",
      "quota": 9
    },
    {
      "unit": "수학과 (서울)",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "수학교육과 (서울)",
      "group": "다",
      "quota": 8
    },
    {
      "unit": "시스템반도체학부 (서울)",
      "group": "나",
      "quota": 17
    },
    {
      "unit": "식품바이오융합공학과 (서울)",
      "group": "나",
      "quota": 12
    },
    {
      "unit": "식품산업관리학과 (서울)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "약학과 (서울)",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "에너지신소재공학과 (서울)",
      "group": "가",
      "quota": 25
    },
    {
      "unit": "역사교육과 (서울)",
      "group": "다",
      "quota": 8
    },
    {
      "unit": "열린전공학부(인문) (서울)",
      "group": "다",
      "quota": 30
    },
    {
      "unit": "열린전공학부(자연) (서울)",
      "group": "다",
      "quota": 30
    },
    {
      "unit": "영어영문학부 (서울)",
      "group": "가",
      "quota": 26
    },
    {
      "unit": "영화영상학과 (서울)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "융합환경과학과 (서울)",
      "group": "가",
      "quota": 14
    },
    {
      "unit": "의료인공지능공학과 (서울)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "의생명공학과 (서울)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "일본학과 (서울)",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "전자전기공학부 (서울)",
      "group": "가",
      "quota": 47
    },
    {
      "unit": "정보통신공학과 (서울)",
      "group": "나",
      "quota": 25
    },
    {
      "unit": "정치외교학전공 (서울)",
      "group": "나",
      "quota": 11
    },
    {
      "unit": "조소전공 (서울)",
      "group": "나",
      "quota": 15
    },
    {
      "unit": "중어중문학과 (서울)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "지능형네트워크융합학과 (서울)",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "지리교육과 (서울)",
      "group": "다",
      "quota": 8
    },
    {
      "unit": "철학과 (서울)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "체육교육과 (서울)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "컴퓨터·AI학부 (서울)",
      "group": "나",
      "quota": 60
    },
    {
      "unit": "통계학과 (서울)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "행정학전공 (서울)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "화공생물공학과 (서울)",
      "group": "나",
      "quota": 19
    },
    {
      "unit": "화학과 (서울)",
      "group": "가",
      "quota": 10
    }
  ],
  "부산대학교": [
    {
      "unit": "IT응용공학과 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "간호학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 15
    },
    {
      "unit": "건축공학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "건축학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "경영학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 70
    },
    {
      "unit": "경제학부 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 28
    },
    {
      "unit": "고고학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 8
    },
    {
      "unit": "고분자공학과 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 14
    },
    {
      "unit": "공공정책학부 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "관광컨벤션학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 8
    },
    {
      "unit": "교육학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "국어교육과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 9
    },
    {
      "unit": "국어국문학과 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "기계공학부 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 70
    },
    {
      "unit": "노어노문학과 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "대기환경과학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "도시공학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "독어독문학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 8
    },
    {
      "unit": "디자인학과 시각디자인전공 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 19
    },
    {
      "unit": "디자인학과 애니메이션전공 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "무역학부 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 28
    },
    {
      "unit": "문헌정보학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "물리교육과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "물리학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 20
    },
    {
      "unit": "미디어커뮤니케이션학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "미래도시건축환경융합전공 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "미생물학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "바이오산업기계공학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "바이오소재과학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "바이오환경에너지학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "분자생물학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "불어불문학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 9
    },
    {
      "unit": "사학과 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "사회기반시스템공학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 26
    },
    {
      "unit": "사회복지학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 13
    },
    {
      "unit": "사회학과 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 13
    },
    {
      "unit": "산업공학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "생명과학과 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 12
    },
    {
      "unit": "생명환경화학과 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "생물교육과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "수학과 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 14
    },
    {
      "unit": "수학교육과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "스마트가전공학과 (부산·양산·밀양캠퍼스)",
      "group": "다",
      "quota": 8
    },
    {
      "unit": "스마트시티전공 (부산·양산·밀양캠퍼스)",
      "group": "다",
      "quota": 9
    },
    {
      "unit": "스포츠과학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "식품공학과 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "식품영양학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "식품자원경제학과 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "실내환경디자인학과 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "심리학과 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "아동가족학과 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "약학부 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "언어정보학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 9
    },
    {
      "unit": "역사교육과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "영어교육과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "영어영문학과 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 16
    },
    {
      "unit": "예술문화영상학과 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "원예생명과학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "유기소재시스템공학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 14
    },
    {
      "unit": "유아교육과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "윤리교육과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "음악학과 성악전공 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "음악학과 작곡전공 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 1
    },
    {
      "unit": "응용생명융합학부 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 20
    },
    {
      "unit": "의류학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "의생명융합공학부 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 29
    },
    {
      "unit": "의예과 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 24
    },
    {
      "unit": "일반사회교육과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "일어일문학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 8
    },
    {
      "unit": "자유전공학부 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 50
    },
    {
      "unit": "재료공학부 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 30
    },
    {
      "unit": "전기전자공학부(반도체공학전공) (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 14
    },
    {
      "unit": "전기전자공학부(전기공학전공) (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 22
    },
    {
      "unit": "전기전자공학부(전자공학전공) (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 27
    },
    {
      "unit": "정보컴퓨터공학부(디자인테크놀로지전공) (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "정보컴퓨터공학부(인공지능전공) (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 19
    },
    {
      "unit": "정보컴퓨터공학부(컴퓨터공학전공) (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 26
    },
    {
      "unit": "정치외교학과 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 11
    },
    {
      "unit": "조경학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "조선·해양공학과 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 25
    },
    {
      "unit": "조형학과 가구목조형전공 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "조형학과 도예전공 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "조형학과 섬유금속전공 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 3
    },
    {
      "unit": "중어중문학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 9
    },
    {
      "unit": "지구과학교육과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "지리교육과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "지질환경과학과 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 13
    },
    {
      "unit": "철학과 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "첨단IT자율전공 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 30
    },
    {
      "unit": "첨단모빌리티자율전공 (부산·양산·밀양캠퍼스)",
      "group": "다",
      "quota": 15
    },
    {
      "unit": "첨단소재자율전공 (부산·양산·밀양캠퍼스)",
      "group": "다",
      "quota": 7
    },
    {
      "unit": "첨단융합학부 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 55
    },
    {
      "unit": "초등교육학부 (연제캠퍼스)",
      "group": "나",
      "quota": 120
    },
    {
      "unit": "치의예과 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 15
    },
    {
      "unit": "통계학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 11
    },
    {
      "unit": "특수교육과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "한문학과 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "한의학전문대학원 학·석사통합과정 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "항공우주공학과 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 15
    },
    {
      "unit": "해양학과 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 11
    },
    {
      "unit": "행정학과 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 13
    },
    {
      "unit": "화공생명공학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 18
    },
    {
      "unit": "화학과 (부산·양산·밀양캠퍼스)",
      "group": "나",
      "quota": 21
    },
    {
      "unit": "화학교육과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "환경공학과 (부산·양산·밀양캠퍼스)",
      "group": "가",
      "quota": 10
    }
  ],
  "경북대학교": [
    {
      "unit": "IT대학자율학부 (대구)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "IT첨단자율학부 (대구)",
      "group": "나",
      "quota": 21
    },
    {
      "unit": "가정교육과 (대구)",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "간호학과 (대구)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "건설방재공학과 (상주)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "건축학부(건축공학전공) (대구)",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "건축학부(건축학전공) (대구)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "경상대학자율학부 (대구)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "경영학부 (대구)",
      "group": "가",
      "quota": 35
    },
    {
      "unit": "경제통상학부 (대구)",
      "group": "나",
      "quota": 27
    },
    {
      "unit": "고고인류학과 (대구)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "고분자공학과 (대구)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "곤충생명과학과 (상주)",
      "group": "나",
      "quota": 3
    },
    {
      "unit": "공과대학자율학부 (대구)",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "공학첨단자율학부 (대구)",
      "group": "가",
      "quota": 15
    },
    {
      "unit": "관광학과 (상주)",
      "group": "가",
      "quota": 3
    },
    {
      "unit": "교육학과 (대구)",
      "group": "가",
      "quota": 3
    },
    {
      "unit": "국어교육과 (대구)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "국어국문학과 (대구)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "금속재료공학과 (대구)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "기계공학부 (대구)",
      "group": "나",
      "quota": 26
    },
    {
      "unit": "나노신소재공학과 (상주)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "노어노문학과 (대구)",
      "group": "가",
      "quota": 3
    },
    {
      "unit": "농업생명과학대학자율학부 (대구)",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "농업토목공학과 (대구)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "독어독문학과 (대구)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "동물생명공학과 (상주)",
      "group": "가",
      "quota": 3
    },
    {
      "unit": "디자인학과 (대구)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "말/특수동물학과 (상주)",
      "group": "나",
      "quota": 3
    },
    {
      "unit": "문헌정보학과 (대구)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "물리교육과 (대구)",
      "group": "가",
      "quota": 3
    },
    {
      "unit": "물리학과 (대구)",
      "group": "나",
      "quota": 12
    },
    {
      "unit": "미디어커뮤니케이션학과 (대구)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "바이오섬유소재학과 (대구)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "불어불문학과 (대구)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "사학과 (대구)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "사회과학대학자율학부 (대구)",
      "group": "가",
      "quota": 3
    },
    {
      "unit": "사회복지학부 (대구)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "사회학과 (대구)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "산림과학·조경학부 (대구)",
      "group": "가",
      "quota": 13
    },
    {
      "unit": "산림생태보호학과 (상주)",
      "group": "가",
      "quota": 3
    },
    {
      "unit": "생명공학부 (대구)",
      "group": "가",
      "quota": 13
    },
    {
      "unit": "생물학과 (대구)",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "섬유시스템공학과 (대구)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "섬유패션디자인학부(섬유공학전공) (상주)",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "소프트웨어학과 (상주)",
      "group": "가",
      "quota": 9
    },
    {
      "unit": "수의예과 (대구)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "수학과 (대구)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "수학교육과 (대구)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "스마트생물산업기계공학과 (대구)",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "스마트플랜트공학과 (상주)",
      "group": "나",
      "quota": 3
    },
    {
      "unit": "식물의학과 (대구)",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "식물자원학과 (상주)",
      "group": "가",
      "quota": 3
    },
    {
      "unit": "식품공학부 (대구)",
      "group": "가",
      "quota": 17
    },
    {
      "unit": "식품영양학과 (대구)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "식품외식산업학과 (상주)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "식품자원경제학과 (대구)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "신소재공학과 (대구)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "심리학과 (대구)",
      "group": "가",
      "quota": 3
    },
    {
      "unit": "아동학부 (대구)",
      "group": "가",
      "quota": 8
    },
    {
      "unit": "약학과 (대구)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "에너지공학부 (대구)",
      "group": "가",
      "quota": 15
    },
    {
      "unit": "에너지화학공학과 (상주)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "역사교육과 (대구)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "영어교육과 (대구)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "영어영문학과 (대구)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "원예과학과 (대구)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "위치정보시스템학과 (상주)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "유럽어교육학부(독어교육전공) (대구)",
      "group": "가",
      "quota": 2
    },
    {
      "unit": "윤리교육과 (대구)",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "음악학과 (대구)",
      "group": "가",
      "quota": 3
    },
    {
      "unit": "응용생명과학부 (대구)",
      "group": "나",
      "quota": 15
    },
    {
      "unit": "응용화학공학부 (대구)",
      "group": "가",
      "quota": 14
    },
    {
      "unit": "의류학과 (대구)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "의예과 (대구)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "일반사회교육과 (대구)",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "일어일문학과 (대구)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "자동차공학과 (상주)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "자연과학대학자율학부 (대구)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "자율미래인재학부 (상주)",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "자율전공학부 (대구)",
      "group": "나",
      "quota": 60
    },
    {
      "unit": "전기공학과 (대구)",
      "group": "나",
      "quota": 12
    },
    {
      "unit": "전자공학부 (대구)",
      "group": "가",
      "quota": 65
    },
    {
      "unit": "전자공학부 모바일공학전공 (대구)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "전자공학부(인공지능전공) (대구)",
      "group": "나",
      "quota": 16
    },
    {
      "unit": "정밀기계공학과 (상주)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "정보·컴퓨터교육과 (대구)",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "정치외교학과 (대구)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "중어중문학과 (대구)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "지구과학교육과 (대구)",
      "group": "나",
      "quota": 2
    },
    {
      "unit": "지구시스템과학부 (대구)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "지리교육과 (대구)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "지리학과 (대구)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "철학과 (대구)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "첨단기술융합대학 자율학부1 (대구)",
      "group": "가",
      "quota": 42
    },
    {
      "unit": "첨단기술융합대학 자율학부2 (대구)",
      "group": "나",
      "quota": 23
    },
    {
      "unit": "체육교육과 (대구)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "체육학부(체육학전공) (상주)",
      "group": "나",
      "quota": 3
    },
    {
      "unit": "축산학과 (상주)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "치위생학과 (상주)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "치의예과 (대구)",
      "group": "나",
      "quota": 12
    },
    {
      "unit": "컴퓨터학부(심화컴퓨팅전공) (대구)",
      "group": "가",
      "quota": 23
    },
    {
      "unit": "컴퓨터학부(인공지능컴퓨팅전공) (대구)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "컴퓨터학부(첨단컴퓨팅연구전공) (대구)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "토목공학과 (대구)",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "통계학과 (대구)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "한문학과 (대구)",
      "group": "나",
      "quota": 3
    },
    {
      "unit": "행정학부 (대구)",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "화학과 (대구)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "화학교육과 (대구)",
      "group": "가",
      "quota": 2
    },
    {
      "unit": "환경공학과 (대구)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "환경안전공학과 (상주)",
      "group": "가",
      "quota": 4
    }
  ],
  "경상국립대학교": [
    {
      "unit": "AI정보공학과",
      "group": "다",
      "quota": 6
    },
    {
      "unit": "간호학과",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "건설시스템공학과",
      "group": "다",
      "quota": 6
    },
    {
      "unit": "건축공학부(건축공학전공/건축시스템공학전공)",
      "group": "나",
      "quota": 3
    },
    {
      "unit": "건축학과",
      "group": "나",
      "quota": 13
    },
    {
      "unit": "경영정보학과",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "경영학부",
      "group": "나",
      "quota": 30
    },
    {
      "unit": "경제학부",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "교육학과",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "국어교육과",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "국어국문학과",
      "group": "나",
      "quota": 3
    },
    {
      "unit": "국제통상학과",
      "group": "나",
      "quota": 25
    },
    {
      "unit": "기계공학부(기계공학전공/기계설계학전공)",
      "group": "나",
      "quota": 43
    },
    {
      "unit": "기계융합공학과",
      "group": "나",
      "quota": 3
    },
    {
      "unit": "농학과",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "도시공학과",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "독어독문학과",
      "group": "나",
      "quota": 3
    },
    {
      "unit": "동물생명융합학부",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "디자인비즈니스학과",
      "group": "다",
      "quota": 3
    },
    {
      "unit": "러시아학과",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "메카트로닉스공학부(메카트로닉스전공/스마트전력공학전공)",
      "group": "다",
      "quota": 10
    },
    {
      "unit": "물리교육과",
      "group": "가",
      "quota": 3
    },
    {
      "unit": "미디어커뮤니케이션학과",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "미래자동차공학과",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "반도체공학과",
      "group": "다",
      "quota": 9
    },
    {
      "unit": "법학부(법학전공/법조법학전공)",
      "group": "가",
      "quota": 20
    },
    {
      "unit": "불어불문학과",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "사학과",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "사회복지학부",
      "group": "가",
      "quota": 9
    },
    {
      "unit": "사회학과",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "산업시스템공학부(산업공학전공/산업정보공학전공)",
      "group": "나",
      "quota": 14
    },
    {
      "unit": "생명과학부",
      "group": "나",
      "quota": 21
    },
    {
      "unit": "생물교육과",
      "group": "나",
      "quota": 2
    },
    {
      "unit": "생물산업기계공학과",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "소프트웨어공학과",
      "group": "다",
      "quota": 5
    },
    {
      "unit": "수의예과",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "수학교육과",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "수학물리학부(수학전공/물리전공)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "스마트농산업학과",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "스마트유통물류학과",
      "group": "나",
      "quota": 2
    },
    {
      "unit": "식물의학과",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "식품공학부",
      "group": "나",
      "quota": 12
    },
    {
      "unit": "식품영양학과",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "식품자원경제학과",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "신소재공학부 고분자공학전공",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "신소재공학부 금속재료공학전공",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "신소재공학부 세라믹공학전공",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "심리학과",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "아동가족학과",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "약학과",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "에너지공학과",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "역사교육과",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "영어교육과",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "영어영문학부 영어영문학전공",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "영어영문학부 영어전공",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "원예과학부",
      "group": "나",
      "quota": 16
    },
    {
      "unit": "유아교육과",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "윤리교육과",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "의류학과",
      "group": "나",
      "quota": 2
    },
    {
      "unit": "의예과",
      "group": "가",
      "quota": 9
    },
    {
      "unit": "인테리어재료공학과",
      "group": "다",
      "quota": 7
    },
    {
      "unit": "일반사회교육과",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "일어교육과",
      "group": "나",
      "quota": 3
    },
    {
      "unit": "전기공학과",
      "group": "다",
      "quota": 11
    },
    {
      "unit": "전자공학부(전자공학전공/융합전자공학전공)",
      "group": "다",
      "quota": 27
    },
    {
      "unit": "정보통계학과",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "정치외교학과",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "제약공학과",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "제어로봇공학과",
      "group": "다",
      "quota": 10
    },
    {
      "unit": "조경학과",
      "group": "다",
      "quota": 8
    },
    {
      "unit": "중어중문학과",
      "group": "나",
      "quota": 9
    },
    {
      "unit": "지리교육과",
      "group": "나",
      "quota": 3
    },
    {
      "unit": "지역시스템공학과",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "지질과학과",
      "group": "나",
      "quota": 3
    },
    {
      "unit": "철학과",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "축산과학부",
      "group": "나",
      "quota": 10
    },
    {
      "unit": "컴퓨터공학부(컴퓨터학전공/ICT융합전공)",
      "group": "다",
      "quota": 27
    },
    {
      "unit": "토목공학과",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "한문학과",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "항공우주공학부(항공우주시스템공학전공/항공우주모빌리티전공)",
      "group": "다",
      "quota": 46
    },
    {
      "unit": "항노화신소재과학과",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "행정학과",
      "group": "가",
      "quota": 12
    },
    {
      "unit": "화학공학과",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "화학교육과",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "환경공학과",
      "group": "다",
      "quota": 8
    },
    {
      "unit": "환경산림과학부(산림환경자원학전공/산림융복합학전공)",
      "group": "나",
      "quota": 20
    },
    {
      "unit": "환경생명화학과",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "환경재료과학과",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "회계세무학부(회계학전공/세무학전공)",
      "group": "나",
      "quota": 25
    }
  ],
  "강원대학교": [
    {
      "unit": "AI융합학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "AI콘텐츠공학과 (원주캠퍼스)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "가정교육과 (춘천캠퍼스)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "간호학과 (삼척캠퍼스)",
      "group": "나",
      "quota": 12
    },
    {
      "unit": "간호학과 (원주캠퍼스)",
      "group": "다",
      "quota": 4
    },
    {
      "unit": "간호학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 16
    },
    {
      "unit": "건설환경공학부[토목환경공학전공/스마트건설전공] (강릉캠퍼스)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "건축공학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "건축학과(5년제) (춘천캠퍼스)",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "경영·회계학부 (춘천캠퍼스)",
      "group": "가",
      "quota": 51
    },
    {
      "unit": "경영대학 자유전공학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "경영학과 (강릉캠퍼스)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "경제·정보통계학부 (춘천캠퍼스)",
      "group": "가",
      "quota": 17
    },
    {
      "unit": "경제금융학과 (삼척캠퍼스)",
      "group": "나",
      "quota": 2
    },
    {
      "unit": "경제학과 (강릉캠퍼스)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "공공행정학과 (삼척캠퍼스)",
      "group": "나",
      "quota": 2
    },
    {
      "unit": "공학대학 자유전공학과 (삼척캠퍼스)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "과학교육학부 (춘천캠퍼스)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "관광경영학과 (강릉캠퍼스)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "관광경영학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "관광학과 (삼척캠퍼스)",
      "group": "나",
      "quota": 2
    },
    {
      "unit": "교육학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "국어교육과 (춘천캠퍼스)",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "국어국문학과 (강릉캠퍼스)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "국어국문학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "국제무역학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 9
    },
    {
      "unit": "국제통상학과 (강릉캠퍼스)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "그린에너지공학과 (삼척캠퍼스)",
      "group": "다",
      "quota": 16
    },
    {
      "unit": "기계공학과 (삼척캠퍼스)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "기계융합공학부 (원주캠퍼스)",
      "group": "다",
      "quota": 5
    },
    {
      "unit": "기계융합공학부 (춘천캠퍼스)",
      "group": "가",
      "quota": 20
    },
    {
      "unit": "농업생명과학대학 자유전공학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "대기환경과학과 (강릉캠퍼스)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "데이터사이언스학과 (강릉캠퍼스)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "도시건축학과(5년제) (삼척캠퍼스)",
      "group": "나",
      "quota": 3
    },
    {
      "unit": "도시계획·부동산학과 (강릉캠퍼스)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "독어독문학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "동물산업융합학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "동물생명과학대학 자유전공학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "동물응용과학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "동물자원과학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 9
    },
    {
      "unit": "디지털밀리터리학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 3
    },
    {
      "unit": "멀티디자인학과 (삼척캠퍼스)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "무역학과 (강릉캠퍼스)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "문화예술·공과대학 자유전공학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "문화인류학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "물리치료학과 (삼척캠퍼스)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "미디어커뮤니케이션학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "미래토목건설공학과 (삼척캠퍼스)",
      "group": "나",
      "quota": 3
    },
    {
      "unit": "미술학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "바이오기능성소재학과 (삼척캠퍼스)",
      "group": "다",
      "quota": 3
    },
    {
      "unit": "반도체물리학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 3
    },
    {
      "unit": "방사선학과 (삼척캠퍼스)",
      "group": "나",
      "quota": 3
    },
    {
      "unit": "배터리융합공학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "부동산학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "분자생명과학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "불어불문학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "사학과 (강릉캠퍼스)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "사학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "사회과학대학 자유전공학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "사회복지학과 (삼척캠퍼스)",
      "group": "다",
      "quota": 4
    },
    {
      "unit": "사회복지학과 (원주캠퍼스)",
      "group": "다",
      "quota": 1
    },
    {
      "unit": "사회학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "산림경영학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "산림바이오소재공학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "산림자원학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "산림환경과학대학 자유전공학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "산림환경보호학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "산업경영공학과 (원주캠퍼스)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "생명·환경융합학부 (춘천캠퍼스)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "생명건강공학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "생명과학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "생물의소재공학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "생물자원과학부 (춘천캠퍼스)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "생태조경디자인학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "생활조형디자인학과 (삼척캠퍼스)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "소방방재학부 (삼척캠퍼스)",
      "group": "다",
      "quota": 6
    },
    {
      "unit": "수산생명의학과 (강릉캠퍼스)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "수의학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "수학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "수학교육과 (춘천캠퍼스)",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "수학물리학부[수학전공/물리·에너지전공] (강릉캠퍼스)",
      "group": "다",
      "quota": 3
    },
    {
      "unit": "스마트산업공학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "스마트팜융합바이오시스템공학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "스포츠과학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "식품생명공학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "식품영양학과 (강릉캠퍼스)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "식품영양학과 (삼척캠퍼스)",
      "group": "나",
      "quota": 2
    },
    {
      "unit": "식품자원경제학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "심리학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "안경광학과 (삼척캠퍼스)",
      "group": "나",
      "quota": 2
    },
    {
      "unit": "약학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 9
    },
    {
      "unit": "에너지자원공학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "역사교육과 (춘천캠퍼스)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "영상문화학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 10
    },
    {
      "unit": "영어과 (삼척캠퍼스)",
      "group": "나",
      "quota": 2
    },
    {
      "unit": "영어교육과 (춘천캠퍼스)",
      "group": "나",
      "quota": 6
    },
    {
      "unit": "영어영문학과 (강릉캠퍼스)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "영어영문학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "원예학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 2
    },
    {
      "unit": "유아교육과 (삼척캠퍼스)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "유아교육과 (원주캠퍼스)",
      "group": "다",
      "quota": 3
    },
    {
      "unit": "윤리교육과 (춘천캠퍼스)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "응급구조학과 (삼척캠퍼스)",
      "group": "나",
      "quota": 3
    },
    {
      "unit": "의생명공학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "의생명과학대학 자유전공학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "의생명시스템과학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 4
    },
    {
      "unit": "의예과 (춘천캠퍼스)",
      "group": "가",
      "quota": 17
    },
    {
      "unit": "인문대학 자유전공학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "인문사회대학 자유전공학과 (삼척캠퍼스)",
      "group": "가",
      "quota": 3
    },
    {
      "unit": "일반사회교육과 (춘천캠퍼스)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "일본학과 (강릉캠퍼스)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "일본학과 (삼척캠퍼스)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "일본학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "자연과학대학 자유전공학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 3
    },
    {
      "unit": "자유전공학부(인문계열) (삼척캠퍼스)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "자유전공학부(인문계열) (춘천캠퍼스)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "자유전공학부(자연계열) (삼척캠퍼스)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "자유전공학부(자연계열) (춘천캠퍼스)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "자치행정학과 (강릉캠퍼스)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "작업치료학과 (삼척캠퍼스)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "전기공학과 (삼척캠퍼스)",
      "group": "다",
      "quota": 3
    },
    {
      "unit": "전기공학과 (원주캠퍼스)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "전기전자공학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 21
    },
    {
      "unit": "전자·반도체공학부[전자공학전공/반도체공학전공] (강릉캠퍼스)",
      "group": "다",
      "quota": 4
    },
    {
      "unit": "전자공학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 8
    },
    {
      "unit": "정보통신공학과 (원주캠퍼스)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "정책학과 (강릉캠퍼스)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "정치외교학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 5
    },
    {
      "unit": "중어중문학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "지리교육과 (춘천캠퍼스)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "지역건설공학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "지질·지구물리학부 (춘천캠퍼스)",
      "group": "나",
      "quota": 7
    },
    {
      "unit": "철학과 (강릉캠퍼스)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "철학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "첨단AI공학과 (삼척캠퍼스)",
      "group": "가",
      "quota": 20
    },
    {
      "unit": "체육교육과 (춘천캠퍼스)",
      "group": "나",
      "quota": 5
    },
    {
      "unit": "치위생학과 (삼척캠퍼스)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "치의예과 (강릉캠퍼스)",
      "group": "다",
      "quota": 16
    },
    {
      "unit": "컴퓨터공학과 (원주캠퍼스)",
      "group": "다",
      "quota": 3
    },
    {
      "unit": "컴퓨터공학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 32
    },
    {
      "unit": "토목공학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "펄프제지공학과 (춘천캠퍼스)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "한문교육과 (춘천캠퍼스)",
      "group": "나",
      "quota": 4
    },
    {
      "unit": "해양융합과학과 (강릉캠퍼스)",
      "group": "다",
      "quota": 5
    },
    {
      "unit": "행정학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 7
    },
    {
      "unit": "화공·생물공학부 (춘천캠퍼스)",
      "group": "가",
      "quota": 13
    },
    {
      "unit": "화학·생화학부 (춘천캠퍼스)",
      "group": "나",
      "quota": 12
    },
    {
      "unit": "환경공학과 (춘천캠퍼스)",
      "group": "가",
      "quota": 6
    },
    {
      "unit": "환경조경학과 (강릉캠퍼스)",
      "group": "다",
      "quota": 2
    },
    {
      "unit": "회계학과 (강릉캠퍼스)",
      "group": "나",
      "quota": 2
    },
    {
      "unit": "휴먼스포츠학과 (삼척캠퍼스)",
      "group": "나",
      "quota": 3
    }
  ]
});

// ---- 모집단위 정리 (원문 대조) ----
// 총점을 계산하는 대학에서 규칙이 없는 캠퍼스·예체능 모집단위를 고르면 다른 식으로 계산되므로 목록에서 뺀다.
const dropUnits = (name, pattern) => { COMPASS_UNITS[name] = COMPASS_UNITS[name].filter((u) => !pattern.test(u.unit)); };
dropUnits('서울대학교', /^(공예과|동양화과|디자인과|서양화과|조소과|미술대학|성악과|작곡과|음악학과|음악대학|체육교육과)/);
dropUnits('연세대학교', /\(미래\)|^(관현악과|교회음악과|성악과|작곡과|피아노과|음악대학|체육교육학과|스포츠응용산업학과|해당 모집단위)/);
dropUnits('세종대학교', /^(창의소프트학부|체육학과|패션디자인학과|회화과|사이버국방학과|국방AI|우주항공시스템공학부\(항공시스템공학전공\))/);
dropUnits('강원대학교', /\((원주|삼척)캠퍼스\)|^(?!치의예과).*\(강릉캠퍼스\)|^(미술학과|체육교육과|디자인학과|무용학과|음악학과|스포츠과학과) /);

// 시행계획 모집단위표의 계열·유형을 자동 선택으로 연결한다. 적지 않은 모집단위는 사용자가 고른다.
const YONSEI_TRACKS = {
  type1: '국어국문학과 중어중문학과 영어영문학과 독어독문학과 불어불문학과 노어노문학과 사학과 철학과 문헌정보학과 심리학과 경영학과 신학과 정치외교학과 행정학과 사회복지학과 사회학과 문화인류학과 언론홍보영상학부 교육학부 진리자유학부(인문)',
  type3: '상경계열 경제학부 응용통계학과 의류환경학과 식품영양학과 실내건축학과 아동·가족학과 통합디자인학과 언더우드학부(인문·사회) 융합인문사회과학부(HASS) 융합과학공학부(ISE) 간호학과',
  'type2-medical': '의예과',
};
for (const u of COMPASS_UNITS['연세대학교']) {
  const name = u.unit.replace(' (서울)', '');
  u.track = Object.keys(YONSEI_TRACKS).find((t) => YONSEI_TRACKS[t].split(' ').includes(name)) || 'type2';
  u.group = u.group.replace('군', '');
}
const SNU_HUMANITIES = /^(경영대학|경제학부|국어교육과|농경제사회학부|사회과학대학|사회교육과|사회학과|소비자아동학부|심리학과|역사교육과|역사학부|영어교육과|인문계열|인문대학|정치외교학부|지리교육과|지리학과)/;
for (const u of COMPASS_UNITS['서울대학교']) {
  if (/^(사범대학|생활과학대학|농업생명과학대학) 전체/.test(u.unit)) continue;
  u.track = SNU_HUMANITIES.test(u.unit) ? 'humanities' : /^(학부대학|자유전공학부|간호대학|식품영양학과|의류학과)/.test(u.unit) ? 'integrated' : 'natural';
}

// 반영비율 방식 12개교 모집단위: '이름@군@모집인원'. 계열은 원문의 반영비율 표와 단과대학 표로 나눴다.
const MORE_UNITS = {
  '아주대학교': {
    'natural': '기계공학과@다@32|산업공학과@다@18|화학공학과@다@7|첨단신소재공학과@다@27|응용화학과@다@8|환경안전공학과@다@10|건설시스템공학과@다@7|교통시스템공학과@다@7|건축학과@다@11|전자공학과@다@31|지능형반도체공학과@다@26|미래모빌리티공학과@다@47|소프트웨어학과@다@20|사이버보안학과@다@7|디지털미디어학과@다@18|수학과@다@5|프런티어과학학부@다@30|첨단바이오융합대학@다@27|자유전공학부(자연)@나@88|간호학과@다@18|약학과@나@10',
    'humanities1': '경영학과@다@23|경영인텔리전스학과@다@11|금융공학과@다@10|간호학과 (일반전형4·교차)@다@8',
    'humanities2': '국어국문학과@다@5|영어영문학과@다@11|불어불문학과@다@3|사학과@다@3|문화콘텐츠학과@다@5|행정학과@다@10|심리학과@다@10|경제정치사회융합학부@다@20|자유전공학부(인문)@나@48',
    'medical': '의학과@나@10',
  },
  '동덕여자대학교': {
    'general': '국어국문학전공@가@4|국사학전공@가@4|문예창작전공@가@4|영어전공@가@4|일어일본학전공@가@4|유러피언스터디즈전공@가@4|중어중국학전공@가@4|문헌정보학전공@가@4|사회복지학전공@가@4|아동학전공@가@4|경영융합학부@가@10|식품영양학전공@가@4|보건관리학전공@가@4|응용화학전공@가@4|화장품학전공@가@4|컴퓨터학전공@가@4|정보통계학전공@가@4|큐레이터학전공@가@12|커뮤니케이션콘텐츠전공@가@4|HCI사이언스전공@가@4|데이터사이언스전공@가@30|문화예술경영전공@가@4|글로벌MICE융합전공@가@4|앙트러프러너십전공@가@5|자율전공학부@가@94|인문사회문화학부@나@125|자연정보융합학부@나@43',
    'pharmacy': '약학과@가@24',
  },
  '경기대학교': {
    'free': '자유전공학부(수원)@나@20|자유전공학부(서울)@나@11',
    'humanities': '인문학부@나@40|국어국문학과@다@16|영어영문학과@다@21|사학과@다@11|문헌정보학과@다@5|글로벌어문학부@다@19|유아교육과@다@5|사회과학부@가@53|법학과@다@14|무역학과@다@26|공공안전학부@다@15|사회복지·청소년학과@다@11|공공인재학부@다@28|경제학부@다@32|미디어영상학과@다@11|관광개발경영학과@다@24|관광문화콘텐츠학과@다@11|호텔외식경영학부@다@21',
    'natural': '소프트웨어경영학부@나@39|경영학부@다@82|산업경영공학과@다@20|AI컴퓨터공학부@다@76|AI컴퓨터공학부 인공지능전공@다@10|AI컴퓨터공학부 SW안전보안전공@다@20|융합과학부@나@18|수학과@다@4|화학과@다@8|바이오융합학부@다@17|창의공학부@가@54|건축학과(5년제)@다@7|사회에너지시스템공학과@다@28|기계시스템공학과@다@12|전자공학부@다@31|신소재화학공학부@다@27|스마트시티공학부@다@13',
  },
  '명지대학교': {
    'humanities': '자율전공학부(인문)@가@160|인문대학 전체 모집단위@나@85|사회과학대학 전체 모집단위@나@88|미디어·휴먼라이프대학 전체 모집단위@나@23',
    'natural': '자율전공학부(자연)@다@80|인공지능·소프트웨어융합대학 전체 모집단위@다@25|스마트시스템공과대학 전체 모집단위@가@105|반도체·ICT대학 전체 모집단위@가@137|화학·생명과학대학 전체 모집단위@나@39|건축대학 전체 모집단위@나@9',
    'business': '경영대학 전체 모집단위@다@57',
  },
  '성신여자대학교': {
    'lang': '국어국문학과@나@5|영어영문학과@나@8|독일어문·문화학과@나@4|프랑스어문·문화학과@나@4|일본어문·문화학과@나@6|중국어문·문화학과@나@6|사학과@나@4|문화예술경영학과@나@4',
    'social': '정치외교학과@나@5|심리학과@나@6|지리학과@나@4|경제학과@나@8|미디어커뮤니케이션학과@나@6|경영학과@나@17|사회복지학과@나@6|법학부@나@15|의류산업학과@나@7|소비자산업학과@나@6',
    'natural': '수리통계데이터사이언스학부(수학/핀테크)@가@8|수리통계데이터사이언스학부(통계학/빅데이터사이언스)@가@8|화학·에너지융합학부@가@5|바이오헬스융합학부@가@7|청정신소재공학과@나@8|바이오식품공학과@나@4|바이오신약의과학부@가@16|컴퓨터공학과@나@8|융합보안공학과@나@12|서비스디자인공학과@나@8|간호학과@가@25|창의융합학부(첨단분야전공)@나@71',
    'ai': 'AI융합학과@가@15|융합AI반도체공학과@가@8',
    'edu': '교육학과@가@6|사회교육과@가@6|윤리교육과@가@6|한문교육과@가@6|유아교육과@가@7',
    'free': '창의융합학부(자유전공)@가@184',
  },
  '상명대학교': {
    'seoul-humanities': '자유전공(인문계열) (서울)@나@76|자유전공(예체능계열) (서울)@나@11|역사콘텐츠전공 (서울)@나@9|지적재산권전공 (서울)@나@9|문헌정보학전공 (서울)@나@8|한일문화콘텐츠전공 (서울)@나@8|공간환경학부 (서울)@나@13|행정학부 (서울)@나@14|가족복지학과 (서울)@나@8|경제금융학부 (서울)@나@19|경영학부 (서울)@나@18|글로벌경영학과 (서울)@나@19|국어교육과 (서울)@나@21|영어교육과 (서울)@나@16|교육학과 (서울)@나@13',
    'seoul-natural': '자유전공(이공계열) (서울)@나@54|수학교육과 (서울)@나@15|휴먼AI공학전공 (서울)@나@35|데이터과학전공 (서울)@나@21|컴퓨터과학전공 (서울)@나@30|전기공학전공 (서울)@나@9|게임전공 (서울)@나@8|생명공학전공 (서울)@나@12|화학에너지공학전공 (서울)@나@11|화공신소재전공 (서울)@나@11|식품영양학전공 (서울)@나@7|의류학과 (서울)@나@7|애니메이션전공 (서울)@나@9',
    'cheonan-humanities': '한국언어문화전공 (천안)@나@8|글로벌지역학부 (천안)@나@46|글로벌금융경영학부 (천안)@나@23|AR·VR미디어디자인전공 (천안)@나@6|영화영상전공 연출·스태프 (천안)@나@5|연극전공 이론 (천안)@나@2|사진영상미디어전공 (천안)@가@6|문화예술경영전공 (천안)@나@7|자유전공(인문사회계열) (천안)@나@12|자유전공(디자인/예술계열) (천안)@나@14',
    'cheonan-natural': '간호학과 (천안)@나@23|식품공학과 (천안)@나@14|그린스마트시티학과 (천안)@나@16|전자공학과 (천안)@나@9|소프트웨어학과 (천안)@나@12|정보통신공학과 (천안)@나@15|경영공학과 (천안)@나@9|그린화학공학과 (천안)@나@14|건설시스템공학과 (천안)@나@9|정보보안공학과 (천안)@나@12|AI반도체공학과 (천안)@나@14|휴먼지능로봇공학과 (천안)@나@14|AI모빌리티공학과 (천안)@나@12|자유전공(공학계열) (천안)@나@51',
  },
  '가톨릭대학교': {
    'type1': '자유전공학부 (일반전형Ⅰ)@다@100|인문사회계열 (일반전형Ⅰ)@가@130|자연공학계열 (일반전형Ⅰ)@나@94|인공지능학과 (일반전형Ⅰ)@가@15|데이터사이언스학과 (일반전형Ⅰ)@가@13|의생명과학과 (일반전형Ⅰ)@가@7|바이오로직스공학부 (일반전형Ⅰ)@가@24|AI의공학과 (일반전형Ⅰ)@가@14|특수교육과 (일반전형Ⅰ)@가@5',
    'type2': '자유전공학부 (일반전형Ⅱ)@다@46|인문사회계열 (일반전형Ⅱ)@가@57|자연공학계열 (일반전형Ⅱ)@나@37',
  },
  '한국기술교육대학교': {
    'natural': '공학융합계열@가@50|ICT융합계열@나@24|자율전공(자연)@다@38|ICT융합자율전공@나@6',
    'humanities': '사회융합계열@나@25|자율전공(인문)@다@6',
  },
  '제주대학교': {
    'humanities': '국어국문학과@다@8|영어영문학과@나@9|독일학과@다@6|일어일문학과@다@8|중어중문학과@나@9|사학과@나@9|사회학과@다@8|철학과@나@7|행정학과@나@14|정치외교학과@다@9|언론홍보학과@다@9|경제학과@나@11|(야)행정학과@다@6|경영학과@다@15|관광경영학과@나@16|회계학과@다@15|무역학과@다@10|관광개발학과@다@10|경영정보학과@나@8|(야)경영학과@나@4|국어교육과@다@3|영어교육과@다@6|사회교육과@다@4|지리교육과@다@3|윤리교육과@나@3|산업응용경제학과@나@7|해양산업경찰학과@나@9|초등교육학부@나@30',
    'natural': '수학교육과@다@5|컴퓨터교육과@다@4|식물자원환경전공@나@6|원예과학전공@다@7|생명공학부@다@17|바이오메디컬정보학과@나@9|해양생명과학과@나@8|지구해양과학과@다@7|수산생명의학과@다@9|환경공학과@나@9|해양시스템공학과@다@7|물리학과@다@6|생물학과@나@8|화학·코스메틱스학과@다@8|식품영양학과@다@9|수학과@나@9|생활환경복지학과@다@9|데이터사이언스학과@나@12|패션의류학과@나@9|식품생명공학과@다@7|기계시스템공학과@나@17|통신공학과@나@9|전기공학과@다@9|원자력공학과@다@8|전자공학과@다@9|화공그린에너지학과@나@6|컴퓨터공학과@다@10|인공지능학과@나@10|건축공학과@다@5|건축학과@나@6|토목공학과@다@9|간호학과@다@19',
    'science': '물리교육전공@다@2|생물교육전공@나@4|의예과@나@11|수의예과@다@11|약학과@다@8',
  },
  '단국대학교': {
    'jukjeon-econ': '퇴계혁신칼리지 (죽전)@다@145|경제학과 (죽전)@나@12|무역학과 (죽전)@나@13|경영학부 (죽전)@나@60|국제경영학과 (죽전)@가@22',
    'jukjeon-humanities': '국어국문학과 (죽전)@나@14|사학과 (죽전)@나@14|철학과 (죽전)@나@8|영미인문학과 (죽전)@가@14|사회계열광역 (죽전)@다@30|법학과 (죽전)@나@24|정치외교학과 (죽전)@나@11|행정학과 (죽전)@나@10|도시계획·부동산학부 (죽전)@나@13|미디어커뮤니케이션학부 (죽전)@가@14|상담학과 (죽전)@가@9|한문교육과 (죽전)@다@12|특수교육과 (죽전)@다@20',
    'jukjeon-natural': '공학계열광역 (죽전)@다@20|모바일시스템공학과 (죽전)@다@16|전자전기공학과 (죽전)@가@21|융합반도체공학과 (죽전)@가@16|고분자공학전공 (죽전)@가@15|융합소재공학전공 (죽전)@가@10|인프라건설공학과 (죽전)@가@20|기계공학과 (죽전)@가@16|화학공학과 (죽전)@가@25|건축공학전공 (죽전)@가@10|소프트웨어학과 (죽전)@나@13|컴퓨터공학과 (죽전)@나@13|통계데이터사이언스학과 (죽전)@나@16|사이버보안학과 (죽전)@나@16|인공지능학과 (죽전)@나@19|AI건축융합학과 (죽전)@나@8|수학교육과 (죽전)@다@10|과학교육과 (죽전)@다@13',
    'jukjeon-arch': '건축학전공(5년제) (죽전)@나@16',
    'jukjeon-film': '영화전공(이론·연출·스탭) (죽전)@가@15',
    'cheonan-free': '율곡혁신칼리지 (천안)@다@73|심리학과 (천안)@가@15|간호학과 (천안)@가@52',
    'cheonan-humanities': '인문사회계열광역 (천안)@다@30|중국학전공 (천안)@나@18|일본학전공 (천안)@나@15|몽골학전공 (천안)@가@15|중동학전공 (천안)@나@15|베트남학전공 (천안)@가@9|독일학전공 (천안)@가@9|프랑스학전공 (천안)@가@9|스페인중남미학전공 (천안)@가@15|러시아학전공 (천안)@가@11|포르투갈브라질학전공 (천안)@가@9|영어과 (천안)@나@15|공공정책학과 (천안)@나@14|공공정책학과(야) (천안)@나@18|사회복지학과 (천안)@나@14|식품자원경제학과 (천안)@가@15|보건행정학과 (천안)@가@15',
    'cheonan-natural': '자연공학계열광역 (천안)@다@34|수학과 (천안)@가@15|물리학과 (천안)@가@15|화학과 (천안)@나@15|식품영양학과 (천안)@나@15|신소재공학과 (천안)@나@15|에너지공학과 (천안)@가@20|경영공학과 (천안)@가@15|제약공학과 (천안)@가@15|식량생명공학전공 (천안)@나@14|동물생명공학전공 (천안)@가@15|환경원예학전공 (천안)@나@15|녹지조경학전공 (천안)@가@14|의생명시스템학전공 (천안)@가@14|생명과학전공 (천안)@가@17|미생물학전공 (천안)@나@14|식품공학과 (천안)@나@15|코스메디컬소재학과 (천안)@가@8|임상병리학과 (천안)@가@21|물리치료학과 (천안)@나@21|치위생학과 (천안)@나@21',
  },
  '이화여자대학교': {
    'general': '통합선발(인문과학대학~인공지능대학) (수능전형)@나@183|전자전기공학전공 (수능전형)@나@20|지능형반도체공학전공 (수능전형)@나@36|의예과 (수능전형)@나@33|약학전공 (수능전형)@가@35|미래산업약학전공 (수능전형)@가@20|뇌·인지과학부 (수능전형)@나@21',
    'record': '통합선발(인문과학대학~인공지능대학) (수능-학생부전형)@나@130|교육학과 (수능-학생부전형)@나@12|유아교육과 (수능-학생부전형)@나@14|초등교육과 (수능-학생부전형)@나@16|교육공학과 (수능-학생부전형)@나@13|특수교육과 (수능-학생부전형)@나@10|영어교육과 (수능-학생부전형)@나@16|사회과교육과 (수능-학생부전형)@나@32|국어교육과 (수능-학생부전형)@나@12|과학교육과 (수능-학생부전형)@나@40|수학교육과 (수능-학생부전형)@나@13|의예과 (수능-학생부전형)@나@20|약학전공 (수능-학생부전형)@가@30',
    'da': '간호학부 (수능전형)@다@30|인공지능데이터사이언스학부 (수능전형)@다@72',
    'international': '국제학부 (수능전형)@다@15',
  },
  '가천대학교': {
    'general': '경영학과@다@38|회계세무학과@나@15|관광경영학과@나@15|의료산업경영학과@다@16|금융·빅데이터학부@가@31|미디어커뮤니케이션학과@다@10|경제학과@가@18|응용통계학과@가@16|사회복지학과@나@13|유아교육학과@다@13|심리학과@나@14|패션산업학과@다@13|AI인문대학@나@61|법과대학@가@42|도시계획·조경학부@가@24|건축학부@다@21|건축공학과@나@13|화공생명배터리공학부@가@60|기계공학부@다@45|스마트팩토리학과@나@17|건설환경공학과@나@15|신소재공학과@다@15|바이오나노학과@다@15|식품생명공학과@다@15|식품영양학과@다@14|생명과학과@가@15|반도체물리학과@가@11|화학과@나@15|반도체대학@나@61|시스템반도체학과@나@17|컴퓨터공학과@가@25|인공지능학과@다@46|인공지능시스템학과@가@17|정보보호학과@나@17|전기공학과@가@21|스마트시티학과@나@15|의공학과@다@15|간호학과@나@70|치위생학과@다@13|응급구조학과@다@10|물리치료학과@다@13|방사선학과@다@13|운동재활학과@다@13|바이오로직스학과@다@25',
  },
};
for (const [university, tracks] of Object.entries(MORE_UNITS)) {
  COMPASS_UNITS[university] = Object.entries(tracks).flatMap(([track, list]) => list.split('|').map((x) => {
    const [unit, group, quota] = x.split('@');
    return { unit, group, quota: Number(quota) || 0, track };
  }));
}
