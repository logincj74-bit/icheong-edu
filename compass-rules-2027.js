// 합격나침반 2027학년도 정시 규칙. 2027 수능은 선택과목 체제라 2028 규칙과 섞지 않는다.
// 전북대학교: 정시 가·나군 모집요강과 입학처가 공지한 탐구 변환표준점수표를 그대로 옮겼다.

const SOURCE = {
  title: '전북대학교 2027학년도 정시 가·나군 대학 신입생 모집요강',
  url: 'https://enter.jbnu.ac.kr/file/download.do?sfn=20261030021240145_1.+2027%ed%95%99%eb%85%84%eb%8f%84+%ec%a0%95%ec%8b%9c+%ea%b0%80%c2%b7%eb%82%98%ea%b5%b0+%eb%8c%80%ed%95%99+%ec%8b%a0%ec%9e%85%ec%83%9d+%eb%aa%a8%ec%a7%91%ec%9a%94%ea%b0%95.pdf&ofn=1.+2027%ed%95%99%eb%85%84%eb%8f%84+%ec%a0%95%ec%8b%9c+%ea%b0%80%c2%b7%eb%82%98%ea%b5%b0+%eb%8c%80%ed%95%99+%ec%8b%a0%ec%9e%85%ec%83%9d+%eb%aa%a8%ec%a7%91%ec%9a%94%ea%b0%95.pdf',
  pages: '인쇄 38쪽(반영점수), 40~42쪽(반영비율·영어·한국사·산출식)', checkedOn: '2026-12-25',
};
// 2026-12-16 공지. 배열 순서가 백분위(0~100)다.
const INQUIRY_TABLE = {
  social: [
    30.889, 31.889, 33.000, 33.759, 34.315, 34.750, 35.185, 35.611, 36.019, 36.407,
    36.735, 37.091, 37.404, 37.711, 38.019, 38.317, 38.596, 38.881, 39.161, 39.422,
    39.707, 40.002, 40.281, 40.619, 40.956, 41.330, 41.676, 42.050, 42.369, 42.659,
    42.959, 43.254, 43.554, 43.872, 44.228, 44.574, 44.907, 45.269, 45.602, 45.944,
    46.324, 46.685, 47.093, 47.491, 47.870, 48.259, 48.602, 48.954, 49.306, 49.657,
    50.096, 50.424, 50.752, 51.148, 51.544, 51.993, 52.422, 52.806, 53.157, 53.509,
    53.889, 54.198, 54.535, 54.854, 55.191, 55.546, 55.880, 56.204, 56.519, 56.833,
    57.152, 57.489, 57.830, 58.170, 58.493, 58.765, 59.037, 59.296, 59.574, 59.843,
    60.111, 60.383, 60.637, 60.965, 61.293, 61.602, 61.898, 62.204, 62.509, 62.833,
    63.250, 63.602, 64.046, 64.509, 64.915, 65.376, 65.856, 66.391, 67.037, 67.944,
    68.778,
  ],
  science: [
    32.125, 33.125, 34.063, 34.688, 35.438, 35.906, 36.313, 36.650, 36.935, 37.215,
    37.494, 37.767, 38.035, 38.283, 38.552, 38.815, 39.029, 39.244, 39.479, 39.718,
    39.977, 40.226, 40.465, 40.693, 40.922, 41.150, 41.423, 41.706, 41.990, 42.267,
    42.540, 42.819, 43.098, 43.398, 43.698, 43.998, 44.294, 44.569, 44.844, 45.150,
    45.508, 45.888, 46.225, 46.542, 46.875, 47.198, 47.521, 47.865, 48.240, 48.594,
    48.979, 49.365, 49.823, 50.177, 50.542, 50.906, 51.302, 51.729, 52.281, 52.708,
    53.135, 53.563, 53.990, 54.448, 54.802, 55.177, 55.552, 55.938, 56.323, 56.656,
    57.031, 57.406, 57.781, 58.188, 58.542, 58.885, 59.208, 59.500, 59.802, 60.119,
    60.456, 60.773, 61.090, 61.427, 61.729, 62.063, 62.396, 62.698, 63.052, 63.469,
    63.844, 64.229, 64.698, 65.167, 65.667, 66.115, 66.688, 67.219, 67.875, 69.000,
    69.750,
  ],
};
const TABLE_SOURCE = {
  title: '2027학년도 대입 수능 탐구영역 변환표준점수 공지',
  url: 'https://enter.jbnu.ac.kr/file/download.do?sfn=20261216012501343_1.+2027%ed%95%99%eb%85%84%eb%8f%84+%eb%8c%80%ed%95%99%ec%88%98%ed%95%99%eb%8a%a5%eb%a0%a5%ec%8b%9c%ed%97%98+%ed%83%90%ea%b5%ac%ea%b3%bc%eb%aa%a9+%eb%b3%80%ed%99%98%ed%91%9c%ec%a4%80%ec%a0%90%ec%88%98%ed%91%9c(%ea%b3%b5%ec%a7%80).pdf&ofn=1.+2027%ed%95%99%eb%85%84%eb%8f%84+%eb%8c%80%ed%95%99%ec%88%98%ed%95%99%eb%8a%a5%eb%a0%a5%ec%8b%9c%ed%97%98+%ed%83%90%ea%b5%ac%ea%b3%bc%eb%aa%a9+%eb%b3%80%ed%99%98%ed%91%9c%ec%a4%80%ec%a0%90%ec%88%98%ed%91%9c(%ea%b3%b5%ec%a7%80).pdf',
  pages: '1쪽', checkedOn: '2026-12-25',
};
const ENGLISH = { 1: 30, 2: 27, 3: 24, 4: 18, 5: 12, 6: 9, 7: 6, 8: 3, 9: 0 };
const HISTORY = { 1: 5, 2: 5, 3: 5, 4: 5, 5: 5, 6: 4, 7: 3, 8: 2, 9: 1 };

// full: 수능 반영총점, ratio: [국어, 수학, 탐구] 반영비율(%)
const rule = (track, program, ratio, extra = {}) => {
  const full = extra.full || 500;
  return {
    id: `jbnu-2027-${track}`, university: '전북대학교', admissionYear: 2027, track, program,
    status: 'confirmed', kind: 'standardSum', full, ratio: { korean: ratio[0], math: ratio[1], inquiry: ratio[2] },
    inquiryTable: INQUIRY_TABLE, inquiryTypes: ['social', 'science'], inquiryCount: 2,
    englishGradeTable: ENGLISH, historyGradeTable: HISTORY, gradeFactor: 1,
    roundingDecimals: 2, scale: { base: 0, multiplier: 1, label: `수능 반영총점 ${full}점 기준 (영어·한국사 가산점은 따로 더함)` },
    source: SOURCE, tableSource: TABLE_SOURCE, ...extra,
    notes: [...(extra.notes || []), '모집인원은 수시 이월 전 기준이에요.'],
  };
};
const HARD_MATH = ['calculus', 'geometry'];

export const COMPASS_RULES_2027 = [
  rule('a', '정시 수능 · 국어 40 · 수학 30 · 탐구 30', [40, 30, 30], { notes: ['탐구는 사탐·과탐 상관없이 2과목 평균이에요. 과탐 가산점은 없어요.'] }),
  rule('b', '정시 수능 · 국어 30 · 수학 40 · 탐구 30', [30, 40, 30], { inquiryBonus: { science: 1.1 }, notes: ['탐구는 사탐·과탐 상관없이 2과목 평균이에요. 과탐은 본 과목마다 변환표준점수에 10%를 더해요.'] }),
  rule('math', '정시 수능 · 국어 30 · 수학 50 · 탐구 20', [30, 50, 20], { mathTypes: HARD_MATH, notes: ['수학은 미적분이나 기하를 봐야 해요. 탐구는 사탐·과탐 상관없이 2과목이에요.'] }),
  rule('science', '정시 수능 · 국어 20 · 수학 40 · 탐구 40', [20, 40, 40], { inquiryTypes: ['science'], notes: ['과탐 2과목이 필수예요. 과탐 가산점은 없어요.'] }),
  rule('medical', '정시 수능 · 국어 30 · 수학 40 · 탐구 30', [30, 40, 30], { mathTypes: HARD_MATH, inquiryTypes: ['science'], notes: ['수학은 미적분이나 기하, 탐구는 과탐 2과목이 필수예요. 과탐 가산점은 없어요.', '의예과 45명은 일반학생 24명과 지역인재 2유형 21명, 치의예과 8명은 일반학생 3명과 지역인재 2유형 5명이에요. 지역의사선발전형은 수학 선택 조건이 달라요.'] }),
  rule('pe', '정시 예체능-실기 · 체육교육과 1단계 (수능 1,000점)', [40, 30, 30], { full: 1000, excludedNotes: ['1단계(3배수) 점수예요. 2단계는 1단계 성적 850점과 실기 150점이에요.'] }),
  rule('sports', '정시 예체능-실기 · 스포츠과학과 (수능 800점 + 실기 200점)', [60, 0, 40], { full: 800, gradeFactor: 0.8, excludedNotes: ['실기 200점은 더하지 않았어요. 수학은 반영하지 않아요.'] }),
];

export const COMPASS_UNITS_2027 = {
  전북대학교: [
    { unit: '경상계열', group: '가', quota: 70, track: 'a' },
    { unit: '교육학과', group: '가', quota: 3, track: 'a' },
    { unit: '국어교육과', group: '가', quota: 5, track: 'a' },
    { unit: '독어교육과', group: '가', quota: 2, track: 'a' },
    { unit: '영어교육과', group: '가', quota: 5, track: 'a' },
    { unit: '사회과교육계열', group: '가', quota: 9, track: 'a' },
    { unit: '인문계열', group: '가', quota: 91, track: 'a' },
    { unit: '생활과학계열', group: '가', quota: 24, track: 'a' },
    { unit: '농업생명과학계열', group: '가', quota: 92, track: 'b' },
    { unit: '스마트팜학과', group: '가', quota: 7, track: 'b' },
    { unit: '자연과학계열1', group: '가', quota: 41, track: 'b' },
    { unit: '자연과학계열2', group: '가', quota: 37, track: 'b' },
    { unit: '수학교육과', group: '가', quota: 5, track: 'math' },
    { unit: '과학교육학부', group: '가', quota: 13, track: 'science' },
    { unit: '치의예과', group: '가', quota: 8, track: 'medical' },
    { unit: '사회과학계열', group: '나', quota: 49, track: 'a' },
    { unit: '환경생명자원계열', group: '나', quota: 19, track: 'a' },
    { unit: '융합자율전공학부1', group: '나', quota: 26, track: 'a' },
    { unit: '융합자율전공학부2', group: '나', quota: 6, track: 'a' },
    { unit: '간호학과', group: '나', quota: 29, track: 'b' },
    { unit: '공학계열1', group: '나', quota: 198, track: 'b' },
    { unit: '공학계열2', group: '나', quota: 111, track: 'b' },
    { unit: '이차전지공학과', group: '나', quota: 6, track: 'b' },
    { unit: '첨단방위산업학과', group: '나', quota: 4, track: 'b' },
    { unit: '수의예과', group: '나', quota: 13, track: 'medical' },
    { unit: '약학과', group: '나', quota: 7, track: 'medical' },
    { unit: '의예과', group: '나', quota: 45, track: 'medical' },
    { unit: '체육교육과', group: '나', quota: 20, track: 'pe' },
    { unit: '스포츠과학과', group: '나', quota: 13, track: 'sports' },
  ],
};
