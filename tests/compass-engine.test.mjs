import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCompass, roundHalfUp } from '../compass-engine.js';
import { COMPASS_RULES, COMPASS_UNITS } from '../compass-rules.js';
import { referencePosition, normalizeUnit } from '../compass-reference.js';

const rule = (id) => COMPASS_RULES.find((r) => r.id === id);
const base = {
  korean: { percentile: 80 }, math: { percentile: 75 }, english: { grade: 4 },
  history: { grade: 1 },
  inquiry: [
    { name: '통합사회', type: 'social', percentile: 80 },
    { name: '통합과학', type: 'science', percentile: 75 },
  ],
};

test('전주대 시행계획 산출 예시와 일치한다 (963.2점)', () => {
  // 원문 예시: 국어 80, 수학 75, 영어 4등급(91), 탐구 80/75, 한국사 1등급
  const r = calculateCompass(base, rule('jeonju-2028-general'));
  assert.equal(r.status, 'ok');
  assert.equal(r.total, 963.2);
  assert.deepEqual(r.components.map((c) => c.area), ['english', 'korean', 'inquiry']);
});

test('전주대 수학교육과·과학교육과는 수학이 필수 반영된다', () => {
  const scores = { ...base, korean: { percentile: 95 }, math: { percentile: 50 }, english: { grade: 1 } };
  const general = calculateCompass(scores, rule('jeonju-2028-general'));
  const mathReq = calculateCompass(scores, rule('jeonju-2028-math-required'));
  assert.ok(!general.components.some((c) => c.area === 'math'));
  assert.ok(mathReq.components.some((c) => c.area === 'math'));
  assert.ok(mathReq.total < general.total);
});

test('전주대 한국사 가산점 경계 (5등급 10점, 6등급 9점, 9등급 6점)', () => {
  for (const [grade, points] of [[5, 10], [6, 9], [9, 6]]) {
    const r = calculateCompass({ ...base, history: { grade } }, rule('jeonju-2028-general'));
    assert.equal(r.bonuses.find((b) => b.label.includes('한국사')).points, points);
  }
});

test('군산대 인문·사회 가중 백분위와 한국사 가산점', () => {
  // 국80*.3 + 수75*.2 + 영(4등급=85)*.3 + 탐구평균77.5*.2 = 24+15+25.5+15.5=80, +한국사 5
  const r = calculateCompass(base, rule('kunsan-2028-humanities'));
  assert.equal(r.status, 'ok');
  assert.equal(r.weightedPercentile, 80);
  assert.equal(r.total, 85);
});

test('군산대 자연·공학/자율전공 반영비율이 다르다', () => {
  const natural = calculateCompass(base, rule('kunsan-2028-natural'));
  const autonomous = calculateCompass(base, rule('kunsan-2028-autonomous'));
  assert.equal(natural.weightedPercentile, 16 + 22.5 + 25.5 + 15.5);
  assert.equal(autonomous.weightedPercentile, 20 + 18.75 + 25.5 + 15.5);
});

test('군산대는 직업탐구를 반영하지 않고, 탐구 2과목이 없으면 보류한다', () => {
  const vocationalOnly = { ...base, inquiry: [{ name: '직업탐구', type: 'vocational', percentile: 90 }] };
  const r = calculateCompass(vocationalOnly, rule('kunsan-2028-humanities'));
  assert.equal(r.status, 'hold');
  assert.equal(r.total, null);
  const oneOnly = { ...base, inquiry: [{ name: '통합사회', type: 'social', percentile: 90 }] };
  assert.equal(calculateCompass(oneOnly, rule('kunsan-2028-humanities')).status, 'hold');
  // 전주대는 직업탐구도 반영 대상이다
  assert.equal(calculateCompass(vocationalOnly, rule('jeonju-2028-general')).status, 'ok');
});

test('결측·범위 밖 입력은 계산을 보류한다', () => {
  assert.equal(calculateCompass({ ...base, korean: {} }, rule('jeonju-2028-general')).status, 'hold');
  assert.equal(calculateCompass({ ...base, english: { grade: 10 } }, rule('jeonju-2028-general')).status, 'hold');
  assert.equal(calculateCompass({ ...base, math: { percentile: 101 } }, rule('kunsan-2028-natural')).status, 'hold');
  assert.equal(calculateCompass(base, null).status, 'hold');
  assert.equal(calculateCompass(base, { status: 'unconfirmed' }).status, 'hold');
});

test('영어 등급 환산 경계 (1등급/9등급, 대학별 표 차이)', () => {
  const top = calculateCompass({ ...base, english: { grade: 1 } }, rule('kunsan-2028-humanities'));
  const bottom = calculateCompass({ ...base, english: { grade: 9 } }, rule('kunsan-2028-humanities'));
  assert.equal(top.components.find((c) => c.area === 'english').converted, 100);
  assert.equal(bottom.components.find((c) => c.area === 'english').converted, 60);
  const jeonjuBottom = calculateCompass({ ...base, english: { grade: 9 }, korean: { percentile: 10 }, math: { percentile: 10 } }, rule('jeonju-2028-general'));
  assert.equal(jeonjuBottom.components.find((c) => c.area === 'english').converted, 76);
});

test('반올림 규칙이 있는 경우에만 반올림한다', () => {
  assert.equal(roundHalfUp(963.25, 1), 963.3);
  assert.equal(roundHalfUp(963.25, null), 963.25);
  const rounded = calculateCompass(base, { ...rule('jeonju-2028-general'), roundingDecimals: 0 });
  assert.equal(rounded.total, 963);
});

test('규칙·모집단위 데이터 무결성 (출처 URL, 가중치 합)', () => {
  for (const r of COMPASS_RULES) {
    assert.match(r.source.url, /^https:\/\//);
    assert.ok(r.source.pages && r.source.checkedOn);
    if (r.kind === 'weighted') {
      const sum = Object.values(r.weights).reduce((a, b) => a + b, 0);
      assert.ok(Math.abs(sum - 1) < 1e-9, r.id);
    }
  }
  assert.equal(COMPASS_UNITS['국립군산대학교'].length, 42);
  assert.equal(COMPASS_UNITS['전주대학교'].length, 30);
  assert.equal(COMPASS_UNITS['전주대학교'].filter((u) => u.mathRequired).length, 2);
});

const stdBase = {
  korean: { percentile: 80, standard: 120, maxStandard: 150 },
  math: { percentile: 75, standard: 115, maxStandard: 150 },
  english: { grade: 4 }, history: { grade: 1 },
  inquiry: [
    { name: '통합사회', type: 'social', percentile: 80, standard: 65, maxStandard: 75 },
    { name: '통합과학', type: 'science', percentile: 75, standard: 60, maxStandard: 75 },
  ],
};

test('조선대 인문계 배점 계산과 한국사 가산점 (원문 20쪽 1~3등급 10점)', () => {
  // 국240*.8=192, 수200*.75=150, 영4등급185, 탐160*.8=128 → 655 + 한국사 1등급 10 = 665
  const r = calculateCompass(stdBase, rule('chosun-2028-humanities'));
  assert.equal(r.status, 'ok');
  assert.equal(r.total, 665);
  assert.equal(r.partial, false);
  assert.equal(r.bonuses.find((b) => b.label.includes('한국사')).points, 10);
});

test('한국사 가산/감점 등급 구간 경계 (조선 20쪽·전남 24쪽·충남 33쪽)', () => {
  const at = (id, grade) => calculateCompass({ ...stdBase, history: { grade } }, rule(id))
    .bonuses.find((b) => b.label.includes('한국사'))?.points;
  // 조선: 1~3등급 10, 4~6등급 9, 7~9등급 8
  assert.deepEqual([3, 4, 6, 7, 9].map((g) => at('chosun-2028-humanities', g)), [10, 9, 9, 8, 8]);
  // 전남: 1~5등급 10, 6등급 9, 7등급 8, 8등급 7, 9등급 0 (총점 보류 중에도 가산점 표시)
  assert.deepEqual([5, 6, 7, 8, 9].map((g) => at('chonnam-2028-humanities', g)), [10, 9, 8, 7, 0]);
  // 충남: 1~3등급 0, 4~6등급 -1, 7~9등급 -2
  assert.deepEqual([3, 4, 6, 7, 9].map((g) => at('chungnam-2028-humanities', g)), [0, -1, -1, -2, -2]);
});

test('조선대 의예·치의예·약학은 통합과학만 반영한다', () => {
  const r = calculateCompass(stdBase, rule('chosun-2028-medical'));
  assert.equal(r.status, 'ok');
  // 국200*.8=160, 수280*.75=210, 영185, 탐120*.75(통합과학)=90 → 645 + 한국사 10 = 655
  assert.equal(r.total, 655);
  const socialOnly = { ...stdBase, inquiry: [stdBase.inquiry[0]] };
  assert.equal(calculateCompass(socialOnly, rule('chosun-2028-medical')).status, 'hold');
});

test('전남대·충남대는 표준점수 세부 산출식이 원문에 없음 확정이라 총점을 보류한다', () => {
  for (const id of ['chonnam-2028-humanities', 'chonnam-2028-medical', 'chungnam-2028-natural', 'chungnam-2028-arts']) {
    const r = calculateCompass(stdBase, rule(id));
    assert.equal(r.status, 'hold', id);
    assert.equal(r.total, null, id);
    assert.ok(r.reasons.some((x) => x.includes('원문에 없음')), id);
    assert.ok(r.components.length > 0, id);
  }
  // 전남대 영어 등급점수는 확인된 값으로 표시된다
  const jnu = calculateCompass(stdBase, rule('chonnam-2028-humanities'));
  assert.equal(jnu.components.find((c) => c.area === 'english').points, 185);
  // 충남대 영어 감점
  const cnu = calculateCompass(stdBase, rule('chungnam-2028-humanities'));
  assert.equal(cnu.components.find((c) => c.area === 'english').points, -8);
});

test('충북대 인문계 기본점수+실질반영 산출식과 반올림', () => {
  const r = calculateCompass(stdBase, rule('chungbuk-2028-humanities'));
  assert.equal(r.status, 'ok');
  // 국240+120/150*60=288, 수160+115/150*40=190.666.., 영160+8*40/10=192,
  // 사탐160+65/75*40=194.666.., 과탐80+60/75*20=96 → 961.333.. → 961.33
  assert.equal(r.total, 961.33);
  assert.equal(r.partial, false);
});

test('충북대는 최고 표준점수가 없으면 보류한다', () => {
  const noMax = { ...stdBase, korean: { standard: 120 } };
  const r = calculateCompass(noMax, rule('chungbuk-2028-natural'));
  assert.equal(r.status, 'hold');
  assert.ok(r.reasons.some((x) => x.includes('최고 표준점수')));
});

test('4개교 규칙·모집단위 무결성 (배점 합, 출처)', () => {
  const expectedMax = {
    'chosun-2028-humanities': 800, 'chosun-2028-medical': 800,
    'chonnam-2028-humanities': 1000, 'chonnam-2028-arts-theory': 1000,
    'chungnam-2028-humanities': 300, 'chungnam-2028-arts': 100,
    'chungbuk-2028-humanities': 1000, 'chungbuk-2028-natural': 1000, 'chungbuk-2028-arts': 500,
  };
  for (const [id, max] of Object.entries(expectedMax)) {
    const r = rule(id);
    assert.ok(r, id);
    assert.equal(r.pointAreas.reduce((s, a) => s + a.maxPoints, 0), max, id);
    assert.match(r.source.url, /^https:\/\//);
  }
  assert.equal(COMPASS_UNITS['조선대학교'].length, 5);
  assert.equal(COMPASS_UNITS['전남대학교'].length, 84);
  assert.equal(COMPASS_UNITS['충남대학교'].length, 78);
  assert.equal(COMPASS_UNITS['충북대학교'].length, 83);
  // 미확인 요소가 있는 규칙은 부분 계산으로 표시된다
  for (const id of ['chosun-2028-arts', 'chungbuk-2028-arts']) {
    assert.ok(rule(id).excludedNotes.length > 0, id);
  }
});

// 아래 입결 수치는 모두 가상 값이다.
const past = (over) => ({
  state: 'published', round: 'jeongsi', university: '전주대학교', unit: '의과학대학', result_year: 2026,
  program_name: '수능(일반학생전형)', score_basis: '최종등록자 수능 백분위', final_cut_70: 60, ...over,
});
const calc = { status: 'ok', weightedPercentile: 62 };
const unit = '의과학대학 통합선발(식품영양학과·재활학과·운동처방학과)';

test('참고 위치: 통합선발 이름을 맞추고 최신 게시 컷과 비교한다', () => {
  assert.equal(normalizeUnit(unit), '의과학대학');
  const r = referencePosition([past({ result_year: 2025, final_cut_70: 90 }), past({})], '전주대학교', unit, calc);
  assert.deepEqual([r.status, r.label, r.diff, r.years], ['ok', '조금 높음', 2, 2]);
  const bands = [[58, '여유'], [61, '조금 높음'], [62, '비슷'], [64, '비슷'], [64.01, '낮음']]
    .map(([cut]) => referencePosition([past({ final_cut_70: cut })], '전주대학교', unit, calc).label);
  assert.deepEqual(bands, ['여유', '조금 높음', '비슷', '비슷', '낮음']);
});

test('참고 위치: 초안·다른 기준·다른 대학·계산 보류는 비교 불가', () => {
  const none = (rows, university = '전주대학교', c = calc) => referencePosition(rows, university, unit, c).status;
  assert.equal(none([past({ state: 'draft' })]), 'none');
  assert.equal(none([past({ score_basis: '최종등록자 수능 환산점수' })]), 'none');
  assert.equal(none([past({ final_cut_70: null })]), 'none');
  assert.equal(none([past({ university: '전북대학교' })], '전북대학교'), 'none');
  assert.equal(none([past({})], '전주대학교', { status: 'hold' }), 'none');
});

test('전북대: 변환점수×반영비율, 탐구 분리, 한국사 감점', () => {
  const scores = { korean: { percentile: 92 }, math: { percentile: 96 }, english: { grade: 2 }, history: { grade: 3 },
    inquiry: [{ type: 'social', percentile: 88 }, { type: 'science', percentile: 94 }] };
  assert.equal(calculateCompass(scores, rule('jbnu-2028-d')).total, 965.5);
  const humanities = { korean: { percentile: 88 }, math: { percentile: 76 }, english: { grade: 3 }, history: { grade: 6 },
    inquiry: [{ type: 'social', percentile: 90 }, { type: 'science', percentile: 70 }] };
  assert.equal(calculateCompass(humanities, rule('jbnu-2028-a')).total, 907);
  assert.equal(calculateCompass({ ...humanities, inquiry: [humanities.inquiry[0]] }, rule('jbnu-2028-a')).status, 'hold');
});

test('원광대: 수능 부분만 계산하고 학생부 미반영을 밝힌다', () => {
  const scores = { korean: { percentile: 92 }, math: { percentile: 96 }, english: { grade: 2 }, history: { grade: 3 },
    inquiry: [{ type: 'social', percentile: 88 }, { type: 'science', percentile: 94 }] };
  const r = calculateCompass(scores, rule('wku-2028-general'));
  assert.equal(r.total, 381);
  assert.equal(r.partial, true);
  assert.equal(calculateCompass(scores, rule('wku-2028-pe')).total, 235);
});

test('우석대: 약학 가중 백분위와 간호 상위 2개 영역', () => {
  const scores = { korean: { percentile: 80 }, math: { percentile: 75 }, english: { grade: 4 }, history: { grade: 1 },
    inquiry: [{ type: 'social', percentile: 80 }, { type: 'science', percentile: 75 }] };
  assert.equal(calculateCompass(scores, rule('wsu-2028-medical')).total, 78.75);
  assert.equal(calculateCompass(scores, rule('wsu-2028-nursing')).total, 81.75);
});

test('전북 3개교: 모든 모집단위에 계열 규칙이 있고 반영비율 합이 맞다', () => {
  for (const name of ['전북대학교', '원광대학교', '우석대학교']) {
    for (const unit of COMPASS_UNITS[name]) {
      const found = COMPASS_RULES.filter((r) => r.university === name && r.track === unit.track);
      assert.equal(found.length, 1, `${name} ${unit.unit}`);
    }
    const units = COMPASS_UNITS[name].map((u) => u.unit);
    assert.equal(new Set(units).size, units.length);
  }
  for (const r of COMPASS_RULES.filter((x) => x.university === '전북대학교')) {
    const full = r.track === 'pe' ? 400 : r.track === 'sports' ? 350 : 500;
    assert.equal(r.pointAreas.reduce((sum, a) => sum + a.maxPoints, 0), full, r.id);
  }
});


test('5순위: 서울대 백분위 60점 부분 계산과 영어 감점', () => {
  const scores = { korean: { percentile: 100 }, math: { percentile: 100 }, english: { grade: 2 }, history: { grade: 1 },
    inquiry: [{ type: 'social', percentile: 100 }, { type: 'science', percentile: 100 }] };
  const r = calculateCompass(scores, rule('snu-2028-natural'));
  assert.equal(r.status, 'ok');
  assert.ok(Math.abs(r.total - 59.9) < 1e-9); // (300-0.5)×60/300
  assert.equal(r.partial, true);
});

test('5순위: 연세대 유형Ⅰ 표준점수 직접 반영', () => {
  const scores = { korean: { standard: 200 }, math: { standard: 200 }, english: { grade: 1 }, history: { grade: 1 },
    inquiry: [{ type: 'social', standard: 100 }, { type: 'science', standard: 100 }] };
  const r = calculateCompass(scores, rule('yonsei-2028-type1'));
  assert.equal(r.status, 'ok');
  assert.equal(r.total, 900); // 300+200+100+200+100
});

test('5순위: 서강대 2유형 가중합과 반올림', () => {
  const scores = { korean: { percentile: 100 }, math: { percentile: 100 }, english: { grade: 1 }, history: { grade: 1 },
    inquiry: [{ type: 'social', percentile: 100 }, { type: 'science', percentile: 100 }] };
  assert.equal(calculateCompass(scores, rule('sogang-2028-type2-a')).total, 400); // 120+140+40+50+50
  assert.equal(calculateCompass(scores, rule('sogang-2028-type1')).status, 'hold');
});

test('5순위: 세종대 산출식(표준점수÷200, 탐구÷100, 영어÷200)', () => {
  const scores = { korean: { standard: 200 }, math: { standard: 200 }, english: { grade: 1 }, history: { grade: 1 },
    inquiry: [{ type: 'social', standard: 100 }, { type: 'science', standard: 100 }] };
  assert.equal(calculateCompass(scores, rule('sejong-2028-exam-humanities')).total, 1010); // 1000+한국사 10
  const fusion = calculateCompass(scores, rule('sejong-2028-fusion-natural'));
  assert.equal(fusion.total, 910);
  assert.equal(fusion.partial, true);
});

test('5순위: 강원대 춘천 백분위와 한국사 가감점', () => {
  const scores = { korean: { percentile: 100 }, math: { percentile: 100 }, english: { grade: 1 }, history: { grade: 9 },
    inquiry: [{ type: 'social', percentile: 100 }, { type: 'science', percentile: 100 }] };
  assert.equal(calculateCompass(scores, rule('kangwon-2028-chuncheon-humanities')).total, 497.5); // 500-2.5
});

test('5순위: 산출식 미확인 대학은 총점을 보류한다', () => {
  const scores = { korean: { percentile: 90, standard: 140, maxStandard: 150 }, math: { percentile: 90, standard: 140, maxStandard: 150 },
    english: { grade: 1 }, history: { grade: 1 },
    inquiry: [{ type: 'social', percentile: 90, standard: 70, maxStandard: 75 }, { type: 'science', percentile: 90, standard: 70, maxStandard: 75 }] };
  for (const id of ['korea-2028-natural', 'skku-2028-medical', 'hanyang-2028-seoul-a', 'chungang-2028-natural-a',
    'kyunghee-2028-natural', 'hufs-2028-a', 'uos-2028-natural', 'kookmin-2028-natural', 'konkuk-2028-a',
    'hongik-2028-natural', 'soongsil-2028-natural', 'dongguk-2028-natural',
    'kyungpook-2028-natural']) {
    const r = calculateCompass(scores, rule(id));
    assert.equal(r.status, 'hold', id);
    assert.equal(r.total, null, id);
  }
});

test('5순위: 20개 대학 규칙과 모집단위가 모두 있다', () => {
  const names = ['서울대학교', '연세대학교', '고려대학교', '성균관대학교', '한양대학교', '서강대학교', '중앙대학교',
    '경희대학교', '한국외국어대학교', '서울시립대학교', '국민대학교', '세종대학교', '건국대학교', '홍익대학교',
    '숭실대학교', '동국대학교', '부산대학교', '경북대학교', '경상국립대학교', '강원대학교'];
  for (const name of names) {
    assert.ok(COMPASS_RULES.some((r) => r.university === name), name);
    assert.ok(COMPASS_UNITS[name]?.length > 0, name);
    for (const r of COMPASS_RULES.filter((x) => x.university === name)) {
      assert.ok(r.source?.url?.startsWith('http'), r.id);
      assert.ok(r.source?.pages, r.id);
    }
  }
});

test('5순위: 연세대 한국사 감점·의예과 환산·유형Ⅲ 환산', () => {
  const scores = { korean: { standard: 200 }, math: { standard: 200 }, english: { grade: 1 }, history: { grade: 5 },
    inquiry: [{ type: 'social', standard: 100 }, { type: 'science', standard: 100 }] };
  const near = (id, v) => assert.ok(Math.abs(calculateCompass(scores, rule(id)).total - v) < 1e-9, id);
  near('yonsei-2028-type2', 899.8);
  near('yonsei-2028-type2-medical', 849.8);
  near('yonsei-2028-type3', 899.8);
});

test('5순위: 서강대 2유형은 원문 33쪽 산출 예시와 같다', () => {
  const scores = { korean: { percentile: 94 }, math: { percentile: 96 }, english: { grade: 3 }, history: { grade: 5 },
    inquiry: [{ type: 'social', percentile: 93 }, { type: 'science', percentile: 98 }] };
  assert.equal(calculateCompass(scores, rule('sogang-2028-type2-a')).total, 383.4);
  assert.equal(calculateCompass(scores, rule('sogang-2028-type2-b')).total, 383);
});

test('5순위: 규칙이 없는 캠퍼스·예체능은 고를 수 없고 자동 계열은 실제 규칙이다', () => {
  assert.ok(!COMPASS_UNITS['연세대학교'].some((u) => /미래|작곡과|체육/.test(u.unit)));
  assert.ok(!COMPASS_UNITS['강원대학교'].some((u) => /삼척|원주/.test(u.unit)));
  for (const name of ['서울대학교', '연세대학교']) for (const u of COMPASS_UNITS[name]) {
    assert.match(u.group, /^[가나다]?$/);
    if (u.track) assert.ok(COMPASS_RULES.some((r) => r.university === name && r.track === u.track), u.unit);
  }
  const track = (name, unit) => COMPASS_UNITS[name].find((u) => u.unit.startsWith(unit)).track;
  assert.equal(track('연세대학교', '의예과'), 'type2-medical');
  assert.equal(track('연세대학교', '경제학부'), 'type3');
  assert.equal(track('서울대학교', '간호대학'), 'integrated');
});

const pctScores = (k, m, e, h, social, science) => ({ korean: { percentile: k }, math: { percentile: m }, english: { grade: e }, history: { grade: h },
  inquiry: [{ type: 'social', percentile: social }, { type: 'science', percentile: science }] });
const near = (actual, expected, id) => assert.ok(Math.abs(actual - expected) < 1e-6, `${id}: ${actual} != ${expected}`);

test('상명대: 원문 계산 예시와 같은 점수가 나온다', () => {
  // 서울 인문: 국90 수88 영1 사86(5% 가산) 한국사1 → 929.300
  near(calculateCompass(pctScores(90, 88, 1, 1, 86, 10), rule('sangmyung-2028-seoul-humanities')).total, 929.3, '서울 인문');
  // 천안 인문: 국75 영4등급(94) 수75 탐85 한국사3 → 855.600
  near(calculateCompass(pctScores(75, 75, 4, 3, 85, 10), rule('sangmyung-2028-cheonan-humanities')).total, 855.6, '천안 인문');
});

test('우수한 영역 순 비율: 높은 영역에 큰 비율을 준다', () => {
  // 가천: 100·95(영어2)·80·60 → (500+380+240+120)/14
  near(calculateCompass(pctScores(100, 40, 2, 1, 80, 60), rule('gachon-2028-general')).total, 1240 / 14, '가천');
  // 가톨릭Ⅱ: 국·수 중 높은 쪽 50% + 영어 20% + 탐구 30%
  near(calculateCompass(pctScores(60, 90, 1, 1, 80, 70), rule('catholic-2028-type2')).total, 45 + 20 + 24, '가톨릭Ⅱ');
  // 동덕: 수100×35% + 국80×25% + 영어 20 + 탐구 90×20%
  near(calculateCompass(pctScores(80, 100, 1, 1, 90, 10), rule('dongduk-2028-general')).total, 933, '동덕');
});

test('최고점 비율식: 아주·이화·경상국립', () => {
  const s = { korean: { standard: 120, maxStandard: 150 }, math: { standard: 135, maxStandard: 150 }, english: { grade: 2 }, history: { grade: 5 },
    inquiry: [{ type: 'social', standard: 60, maxStandard: 75 }, { type: 'science', standard: 75, maxStandard: 75 }] };
  near(calculateCompass(s, rule('ajou-2028-natural')).total, 160 + 360 + 98 + 40 + 250 - 5, '아주');
  near(calculateCompass(s, rule('ewha-2028-general')).total, 240 + 270 + 96 + 200 + 80 + 9.8, '이화');
  near(calculateCompass(s, rule('gnu-2028-natural')).total, 160 + 270 + 196 + 80 + 200, '경상국립');
  const missing = structuredClone(s); delete missing.korean.maxStandard;
  assert.equal(calculateCompass(missing, rule('ajou-2028-natural')).status, 'hold');
});

test('부산대: 탐구는 과목별 표준점수 ÷ 100 × 배점', () => {
  const s = { korean: { standard: 100 }, math: { standard: 100 }, english: { grade: 1 }, history: { grade: 1 },
    inquiry: [{ type: 'social', standard: 50 }, { type: 'science', standard: 60 }] };
  const r = calculateCompass(s, rule('pusan-2028-humanities'));
  assert.equal(r.total, 120 + 100 + 160 + 75 + 30 + 10);
  assert.equal(r.partial, true);
});

test('반영비율 방식: 필요한 탐구가 없으면 보류하고 비율 합은 1이다', () => {
  const s = pctScores(90, 90, 1, 1, 90, 90); s.inquiry = [s.inquiry[0]];
  assert.equal(calculateCompass(s, rule('koreatech-2028-natural')).status, 'hold');
  const ranked = COMPASS_RULES.filter((r) => r.kind === 'ranked');
  assert.equal(new Set(ranked.map((r) => r.university)).size, 12);
  for (const r of ranked) {
    const sum = [...Object.values(r.fixed || {}), ...(r.ranked || []).flatMap((g) => g.weights)].reduce((a, b) => a + b, 0);
    near(sum, 1, r.id);
    assert.ok(COMPASS_UNITS[r.university].some((u) => u.track === r.track), r.id);
  }
  for (const name of new Set(ranked.map((r) => r.university))) {
    for (const u of COMPASS_UNITS[name]) assert.ok(ranked.some((r) => r.university === name && r.track === u.track), `${name} ${u.unit}`);
  }
});
