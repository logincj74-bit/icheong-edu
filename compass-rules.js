// 합격나침반 구조화 환산 규칙 (MVP 1차: 국립군산대학교·전주대학교, 2028학년도 시행계획)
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
    program: '정시 다군 일반전형(수능위주) · 인문·사회계열/해양경찰학부',
    weights: { korean: 0.30, math: 0.20, english: 0.30, inquiry: 0.20 },
    notes: [
      '탐구는 사회/과학 평균 반영, 직업탐구 미반영 (2028 변경).',
      '자연·공학계열 과학탐구 가산점은 2028부터 미반영으로 변경됐다.',
      '1,000점 만점 환산식과 반올림 규칙은 시행계획에 명시되지 않아 미확인이다. 모집요강 확인 전에는 가중 백분위 기준으로만 표시한다.',
      '모집단위별 계열(인문·사회/자연·공학) 구분표는 시행계획에 없어, 계열은 사용자가 선택한다. 자율전공학부·해양경찰학부만 원문에 명시돼 있다.',
    ] },
  { ...KUNSAN_COMMON, id: 'kunsan-2028-natural', track: 'natural',
    program: '정시 다군 일반전형(수능위주) · 자연과학·공학계열(해양경찰학부 제외)',
    weights: { korean: 0.20, math: 0.30, english: 0.30, inquiry: 0.20 },
    notes: [
      '탐구는 사회/과학 평균 반영, 직업탐구 미반영 (2028 변경).',
      '과학탐구 가산점은 2028부터 미반영으로 변경됐다.',
      '1,000점 만점 환산식과 반올림 규칙은 시행계획에 명시되지 않아 미확인이다.',
    ] },
  { ...KUNSAN_COMMON, id: 'kunsan-2028-autonomous', track: 'autonomous',
    program: '정시 다군 일반전형(수능위주) · 자율전공학부',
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
};
