import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCompass, roundHalfUp } from '../compass-engine.js';
import { COMPASS_RULES, COMPASS_UNITS } from '../compass-rules.js';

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
