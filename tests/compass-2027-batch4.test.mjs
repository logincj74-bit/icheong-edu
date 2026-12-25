import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCompass } from '../compass-engine.js';
import { subjectGains } from '../compass-consult.js';
import { COMPASS_RULES_2027, COMPASS_UNITS_2027 } from '../compass-rules-2027.js';

const rule = (id) => COMPASS_RULES_2027.find((r) => r.id === id);
const x = (type, percentile) => ({ name: type, type, percentile });
const scores = (korean, math, type, e, h, inquiry) => ({ korean: { standard: korean }, math: { standard: math, type }, english: { grade: e }, history: { grade: h }, inquiry });
const run = (s, id, extra) => calculateCompass(s, { ...rule(id), ...extra });
const total = (s, id, extra) => { const r = run(s, id, extra); assert.equal(r.status, 'ok', `${id} ${r.reasons}`); return Math.round(r.total * 1e6) / 1e6; };
// 요강 예시는 수능 전에 만든 가상의 변환점수를 쓴다. 예시 값을 그대로 넣은 표로 검산한다.
const fake = (a, b) => ({ inquiryTable: Object.assign([], { 99: a, 98: b }) });
const two = (t, u = t) => [x(t, 99), x(u, 98)];

test('동국대: 요강 40~42쪽 계산 예시와 같다', () => {
  const hum = scores(129, 142, 'probability', 1, 2, two('social'));
  assert.equal(total(hum, 'dongguk-2027-hum', fake(68.11, 66.23)), 721.175);
  assert.equal(total(hum, 'dongguk-2027-humDa', fake(68.11, 66.23)), 649.058);
  assert.equal(total(hum, 'dongguk-2027-aiHum', fake(68.11, 66.23)), 732.713);
  const nat = scores(128, 131, 'calculus', 2, 5, two('science'));
  assert.equal(total(nat, 'dongguk-2027-nat1', fake(67.11, 65.71)), 709.403);
  assert.equal(total(nat, 'dongguk-2027-nat2', fake(67.11, 65.71)), 707.506);
  assert.equal(total(nat, 'dongguk-2027-nat2Da', fake(67.11, 65.71)), 636.755);
  assert.equal(total(nat, 'dongguk-2027-nat3', fake(67.11, 65.71)), 714.384);
  assert.equal(total(nat, 'dongguk-2027-nat3Da', fake(67.11, 65.71)), 642.945);
});

test('동국대 조소: 직업탐구는 직업탐구 표를 쓴다', () => {
  const r = run(scores(120, 0, 'probability', 1, 1, [x('vocational', 100), x('social', 100)]), 'dongguk-2027-sculpt');
  assert.equal(r.components.find((c) => c.area === 'inquiry').converted.toFixed(2), (69.17 + 69.24).toFixed(2));
});

test('고려대: 공식 계산 엑셀에 적힌 결과와 같다', () => {
  const s = scores(139, 135, 'geometry', 2, 1, [x('science', 83), x('science', 96)]);
  for (const [id, want] of [['nat', 672.3791], ['nurse', 673.7751], ['hum', 668.3143], ['pe', 467.82], ['natTop', 537.9033], ['nurseTop', 539.0201], ['humTop', 534.6514]]) assert.equal(total(s, `korea-2027-${id}`), want, id);
});

test('연세대: 공식 계산 예시와 같다', () => {
  const s = (e, a, b, h = 3) => scores(131, 128, 'probability', e, h, [a, b]);
  assert.equal(total(s(2, x('social', 93), x('social', 96)), 'yonsei-2027-one'), 658.4712);
  assert.equal(total(s(3, x('social', 96), x('science', 89)), 'yonsei-2027-one'), 645.2489);
  assert.equal(total(s(3, x('social', 93), x('social', 96)), 'yonsei-2027-two'), 640.8331);
  assert.equal(total(s(3, x('social', 93), x('social', 96)), 'yonsei-2027-med'), 607.105);
  assert.equal(total(s(2, x('science', 89), x('science', 95), 4), 'yonsei-2027-two'), 651.3551);
  assert.equal(total(s(2, x('science', 89), x('science', 95), 4), 'yonsei-2027-med'), 617.0733);
  assert.equal(total(s(1, x('social', 93), x('social', 96), 5), 'yonsei-2027-three'), Math.round(((131 + 128 + 100 + 65.535) * 950 / 600 - 0.2) * 1e4) / 1e4);
  assert.equal(total(s(1, x('social', 93), x('social', 96), 5), 'yonsei-2027-music'), 230.8);
});

test('경희대: 요강 43쪽 계산 예시와 같다', () => {
  assert.equal(total(scores(128, 136, 'probability', 2, 4, two('social')), 'kyunghee-2027-hum', fake(65.45, 63.03)), 390.504);
  assert.equal(total(scores(126, 140, 'calculus', 2, 1, two('social')), 'kyunghee-2027-soc', fake(65.45, 64.13)), 395.922);
  const nat = scores(124, 131, 'probability', 3, 5, two('science'));
  assert.equal(total(nat, 'kyunghee-2027-nat', fake(64.15, 65.54)), 390.7745);
  assert.equal(total(nat, 'kyunghee-2027-free', fake(64.15, 65.54)), 382.3745); // 과탐 가산 8×0.35×3 없음
  const art = scores(121, 0, 'probability', 4, 5, [x('social', 99)]);
  assert.equal(total(art, 'kyunghee-2027-art', fake(63.83)), 408.396);
  assert.equal(total(art, 'kyunghee-2027-artPrac', fake(63.83)), 270.264);
  assert.equal(total(art, 'kyunghee-2027-music', fake(63.83)), 201.198);
  assert.equal(total(art, 'kyunghee-2027-taekwon', fake(63.83)), 615.594);
});

test('중앙대: 요강 56쪽 계산 예시와 같다', () => {
  const s = (a, b) => scores(134, 136, 'calculus', 2, 5, two(a, b));
  const f = fake(65.34, 67.24);
  assert.equal(total(s('science'), 'chungang-2027-nat', f), 711.194);
  assert.equal(total(s('social', 'science'), 'chungang-2027-hum', f), 705.449);
  assert.equal(total(s('social', 'science'), 'chungang-2027-socDa', f), 701.523);
  assert.equal(total(s('social'), 'chungang-2027-p60', f), 464.67);
});

test('건국대: 요강 산출식대로 계산하고 높은 쪽을 쓴다', () => {
  const s = scores(130, 120, 'probability', 2, 5, [x('social', 100), x('science', 100)]);
  assert.equal(total(s, 'konkuk-2027-a'), 675.96); // (52+36+19.7+138.46×0.2)×5-1
  assert.equal(total(s, 'konkuk-2027-b'), 670.96);
  assert.equal(total(s, 'konkuk-2027-free'), 675.96);
  assert.equal(total(s, 'konkuk-2027-art'), 446.864); // 탐구 41.538 > 수학 36: (58.5+49.25+41.538)×3-1
});

test('한양대: 공지된 산출식(1.2·0.8, 과탐 가산, 군별 변환표)대로 계산한다', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ${b}`);
  const sci = scores(139, 139, 'calculus', 1, 5, [x('science', 90), x('science', 100)]);
  near(total(sci, 'hanyang-2027-natGa'), 250 + 400 + 100 - 0.1 + ((69.24 * 1.2 + 67.4 * 0.8) * 1.01 * 250) / (69.24 * 2));
  near(total(sci, 'hanyang-2027-nurse'), 250 + 400 + 100 - 0.1 + ((69.24 * 1.2 + 67.4 * 0.8) * 250) / (69.24 * 2));
  near(total(scores(139, 139, 'probability', 1, 3, [x('social', 100), x('social', 100)]), 'hanyang-2027-natNa'), 1000);
  near(total(scores(139, 139, 'probability', 1, 4, [x('social', 100), x('science', 100)]), 'hanyang-2027-humNa'), 999.9);
  near(total(scores(139, 0, 'probability', 1, 8, []), 'hanyang-2027-music'), 1000);
  near(total(scores(139, 139, 'probability', 2, 9, [x('social', 100)]), 'hanyang-2027-sportNa'), 995.9);
  near(total(scores(139, 0, 'probability', 2, 8, [x('science', 100)]), 'hanyang-2027-theater'), 988);
  // 공지의 900점 기준 식(225·360·225)에 영어 90을 더한 값은 1,000점 점수의 90%와 같다.
  const ga = scores(120, 125, 'calculus', 1, 1, [x('social', 90), x('social', 80)]);
  near(total(ga, 'hanyang-2027-natGa') * 0.9, (120 * 225) / 139 + (125 * 360) / 139 + 90 + ((67.4 * 1.2 + 65.22 * 0.8) * 225) / 138.48);
});

test('모집인원 합계가 요강과 같고 규칙·모집단위가 짝이 맞는다', () => {
  const sum = (u, f = () => true) => COMPASS_UNITS_2027[u].filter(f).reduce((n, y) => n + y.quota, 0);
  const g = (u) => ['가', '나', '다'].map((v) => sum(u, (y) => y.group === v));
  assert.deepEqual(g('동국대학교'), [439, 418, 309]);
  assert.deepEqual(g('건국대학교'), [545, 467, 318]);
  assert.equal(sum('고려대학교', (y) => !y.unit.includes('교과우수')), 1030);
  assert.equal(sum('고려대학교', (y) => y.unit.includes('교과우수')), 595);
  assert.deepEqual(g('연세대학교'), [1395, 120, 0]);
  assert.equal(sum('경희대학교'), 1204 + 122 + 768 + 71);
  assert.equal(sum('중앙대학교'), 703 + 916 + 99 + 159 + 76);
  assert.equal(sum('한양대학교'), 541 + 87 + 611 + 8 + 50);
  for (const u of ['동국대학교', '건국대학교', '고려대학교', '연세대학교', '경희대학교', '중앙대학교', '한양대학교']) {
    const rules = COMPASS_RULES_2027.filter((r) => r.university === u);
    for (const y of COMPASS_UNITS_2027[u]) assert.ok(rules.some((r) => r.track === y.track), y.unit);
    for (const r of rules) assert.ok(COMPASS_UNITS_2027[u].some((y) => y.track === r.track), r.id);
    for (const r of rules) for (const t of Array.isArray(r.inquiryTable) ? [r.inquiryTable] : Object.values(r.inquiryTable)) assert.ok(t.length === 101 && t.every((v, i) => !i || v > t[i - 1]), r.id);
  }
});

test('점수를 올리는 순서: 변환표 대학도 과목마다 늘어나는 점수를 보여 준다', () => {
  const s = scores(130, 130, 'calculus', 3, 3, [x('science', 90), x('social', 85)]);
  for (const id of ['dongguk-2027-nat3', 'konkuk-2027-free', 'korea-2027-nat', 'yonsei-2027-two', 'kyunghee-2027-nat', 'chungang-2027-nat', 'hanyang-2027-natNa']) {
    const list = subjectGains(s, rule(id));
    assert.equal(list.length, 5, id);
    assert.ok(list.every((y) => y.gain > 0), id);
  }
});
