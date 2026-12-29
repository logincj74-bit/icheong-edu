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
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, `${a} ${b}`);
const fake = (o) => ({ inquiryTable: Object.assign([], o) });
const FULL = ['calculus', 1, 1, [x('science', 100), x('science', 100)]];
const FULL_SOC = ['probability', 1, 1, [x('social', 100), x('social', 100)]];

test('이화여대: 공지 계산 예시와 같다', () => {
  const s = scores(119, 129, 'probability', 2, 2, [x('social', 86), x('science', 92)]);
  assert.equal(total(s, 'ewha-2027-hum'), 924.03742); // 914.03742 + 한국사 10
  assert.equal(total(s, 'ewha-2027-art600'), 557.5957);
  assert.equal(total(s, 'ewha-2027-art400'), 373.39713);
  const nat = scores(119, 129, 'probability', 2, 2, [x('science', 86), x('science', 92)]);
  assert.equal(total(nat, 'ewha-2027-nat'), 939.92848); // 929.92848 + 한국사 10
  assert.equal(total(nat, 'ewha-2027-nurse'), 939.92848);
  assert.ok(total(nat, 'ewha-2027-pharm') < 939.92848); // 미래산업약학은 과탐 가산 없음
});

test('연세대 미래: 안내문 유형별 계산 예시와 같다', () => {
  const s = (e, ...inq) => scores(131, 128, 'calculus', e, 3, inq);
  const sci = [x('science', 95), x('science', 98)], mixed = [x('science', 95), x('social', 92)];
  assert.equal(total(s(3, x('social', 93), x('social', 92)), 'yonsei-mirae-2027-one'), 693.7714);
  assert.equal(total(s(3, ...sci), 'yonsei-mirae-2027-one'), 700.7429);
  assert.equal(total(s(3, ...mixed), 'yonsei-mirae-2027-one'), 696.3429);
  assert.equal(total(s(3, ...sci), 'yonsei-mirae-2027-two'), 694.4);
  assert.equal(total(s(3, ...mixed), 'yonsei-mirae-2027-two'), 690.55);
  assert.equal(total(s(1, ...sci), 'yonsei-mirae-2027-med'), 701.6333);
  assert.equal(total(s(2), 'yonsei-mirae-2027-design'), 226);
  assert.equal(run(s(1, ...mixed), 'yonsei-mirae-2027-med').status, 'hold');
});

test('숭실대: 입학처 계산 예시와 같고 가산점은 1,000점 밖에서 더한다', () => {
  const a = scores(134, 123, 'probability', 1, 2, [x('social', 83), x('social', 88)]);
  assert.equal(total(a, 'soongsil-2027-hum'), 943.268);
  assert.equal(total(a, 'soongsil-2027-biz'), 929.599);
  assert.equal(total(a, 'soongsil-2027-freeHum'), 933.555);
  const b = scores(116, 123, 'calculus', 3, 2, [x('science', 91), x('science', 99)]);
  assert.equal(total(b, 'soongsil-2027-hum'), 904.978);
  assert.equal(total(b, 'soongsil-2027-biz'), 905.259);
  const plus = run(b, 'soongsil-2027-nat1').bonuses.filter((y) => y.label.includes('가산점')).map((y) => Math.round(y.points * 1000) / 1000);
  assert.deepEqual(plus, [8.61, 5.7]);
  near(total(scores(139, 139, ...FULL), 'soongsil-2027-nat2'), 1000 + 139 * 0.05 + 6);
  const track = (u) => COMPASS_UNITS_2027['숭실대학교'].find((y) => y.unit === u).track;
  assert.equal(track('의생명시스템학부'), 'nat1');
  assert.equal(track('산업·정보시스템공학과'), 'nat2');
});

test('부산대: 요강 29쪽 계산 예시와 같다', () => {
  const a = scores(134, 118, 'probability', 1, 2, [x('social', 91), x('social', 89)]);
  assert.equal(total(a, 'pusan-2027-hum', fake({ 91: 64.346, 89: 63.5676 })), 718.392);
  const b = scores(128, 132, 'calculus', 2, 5, [x('science', 94), x('science', 97)]);
  assert.equal(total(b, 'pusan-2027-city', fake({ 94: 65.6617, 97: 67.3627 })), 733.3366);
  const c = scores(132, 137, 'calculus', 2, 2, [x('science', 96), x('science', 90)]);
  assert.equal(total(c, 'pusan-2027-med', fake({ 96: 66.7647, 90: 63.9715 })), 601.8201);
  const d = scores(127, 129, 'probability', 3, 4, [x('social', 92), x('science', 87)]);
  assert.equal(total(d, 'pusan-2027-natAny', fake({ 92: 64.7352, 87: 62.7941 })), 716.7939);
  assert.equal(run(scores(127, 129, 'probability', 3, 4, [x('social', 92), x('social', 87)]), 'pusan-2027-nat').status, 'hold');
  assert.equal(total(scores(200, 200, ...FULL), 'pusan-2027-nat', fake({ 100: 100 })), 1000);
});

test('만점자는 요강의 만점(+한국사 점수)이 된다', () => {
  const nat = scores(139, 139, ...FULL), soc = scores(139, 139, ...FULL_SOC);
  for (const [id, want] of [['ajou-2027-biz', 1000], ['ajou-2027-hum', 1000], ['ewha-2027-hum', 1010], ['hufs-2027-humA', 1000], ['hufs-2027-humB', 1000], ['hufs-2027-nat', 1000],
    ['korea-sejong-2027-hum', 1000], ['korea-sejong-2027-soc', 1000], ['korea-sejong-2027-sports', 600], ['soongsil-2027-art', 300], ['uos-2027-design', 400], ['uos-2027-sculpture', 300], ['uos-2027-sports', 500], ['uos-2027-music', 300]]) near(total(soc, id), want);
  near(total(nat, 'korea-sejong-2027-nat'), 1000); // 과탐 3%를 더해도 탐구 만점까지
  near(total(nat, 'korea-sejong-2027-pharm'), 1000);
  near(total(nat, 'ajou-2027-nat'), 200 + 350 * 1.03 + 150 + 300 * 1.03);
  near(total(soc, 'uos-2027-hum1'), 1000 + 150 * 0.03);
  near(total(nat, 'uos-2027-nat'), 1000 + 200 * 0.03);
  near(total(scores(139, 139, 'calculus', 1, 1, [x('social', 100), x('science', 100)]), 'uos-2027-nat'), 1000);
});

test('국어·수학 표준점수가 전국 최고점 139점을 넘으면 계산하지 않는다', () => {
  assert.equal(run(scores(140, 130, ...FULL), 'ajou-2027-nat').status, 'hold');
});

test('경북대: 과탐 가산이 입학처 성적 산출기 결과와 같다', () => {
  // 국어 130 · 수학 131 · 영어 2 · 한국사 1 · 탐구 백분위 90/80 (가상 점수)
  const at = (id, a, b) => Math.round(total(scores(130, 131, 'calculus', 2, 1, [x(a, 90), x(b, 80)]), `kyungpook-2027-${id}`) * 100) / 100;
  assert.equal(at('nat', 'science', 'science'), 701.86);
  assert.equal(at('nat', 'social', 'science'), 697.89);
  assert.equal(at('nat', 'social', 'social'), 694.13);
  assert.equal(at('free', 'science', 'science'), 693.81);
  assert.equal(at('hum', 'science', 'science'), 693.5);
  assert.equal(COMPASS_UNITS_2027['경북대학교'].find((y) => y.unit === '자율전공학부').track, 'free');
});

test('세종대: 과탐은 본 과목마다 그 과목 점수의 5%(공학·IT 3%)를 더한다', () => {
  const sj = (id, a, b, math = 'calculus') => run(scores(130, 131, math, 2, 1, [x(a, 90), x(b, 80)]), id);
  const v = rule('sejong-2027-nat5').inquiryTable, [p, q] = [v[90], v[80]];
  const base = 130 + 198 + 10;
  assert.equal(sj('sejong-2027-nat5', 'science', 'science').partial, false);
  near(sj('sejong-2027-nat5', 'science', 'science').total, base + 1.75 * 131 * 1.05 + 1.25 * (p + q) * 1.05);
  near(sj('sejong-2027-nat5', 'science', 'social').total, base + 1.75 * 131 * 1.05 + 1.25 * (p * 1.05 + q));
  near(sj('sejong-2027-nat3', 'science', 'science').total, base + 1.75 * 131 * 1.03 + 1.25 * (p + q) * 1.03);
  near(sj('sejong-2027-nat3', 'social', 'social', 'probability').total, base + 1.75 * 131 + 1.25 * (p + q));
  // 군 계약학과는 사이버국방학과만 가산이 있다(요강 46쪽 안내).
  const of = (n) => COMPASS_UNITS_2027['세종대학교'].find((y) => y.unit.startsWith(n)).track;
  assert.deepEqual([of('사이버국방'), of('국방AI로봇'), of('국방AI융합')], ['cyber', 'army', 'army']);
  near(sj('sejong-2027-cyber', 'science', 'science').total, 0.8 * (130 + 198 + 1.75 * 131 * 1.03 + 1.25 * (p + q) * 1.03));
  near(sj('sejong-2027-army', 'science', 'science').total, 0.8 * (130 + 198 + 1.75 * 131 + 1.25 * (p + q)));
  const t = rule('kyungpook-2027-hum').inquiryTable[90];
  near(total(scores(130, 120, 'probability', 2, 5, [x('social', 90), x('social', 90)]), 'kyungpook-2027-hum'), (195 + 120 + 97 + 2 * t) * 1.25 + 9.8);
  const u = rule('sejong-2027-hum').inquiryTable[90];
  near(total(scores(130, 120, 'probability', 2, 4, [x('social', 90), x('social', 90)]), 'sejong-2027-hum'), 195 + 180 + 195 + 2 * u + 9.8);
  near(total(scores(130, 120, 'calculus', 2, 4, [x('social', 90), x('social', 90)]), 'sejong-2027-nat5'), 130 + 210 * 1.05 + 198 + 2 * u * 1.25 + 9.8);
});

test('모집인원 합계가 요강과 같고 규칙·모집단위가 짝이 맞는다', () => {
  const g = (u) => ['가', '나', '다'].map((v) => COMPASS_UNITS_2027[u].filter((y) => y.group === v).reduce((n, y) => n + y.quota, 0));
  const want = { 아주대학교: [0, 138, 485], 이화여자대학교: [464, 617, 102], 한국외국어대학교: [197, 648, 432], 세종대학교: [310, 436, 214], 부산대학교: [749, 737, 70], 경북대학교: [454, 555, 0],
    '고려대학교 세종캠퍼스': [160, 143, 222], '연세대학교 미래캠퍼스': [150, 166, 0], 서울시립대학교: [219, 566, 0], 숭실대학교: [433, 323, 473] };
  for (const [u, n] of Object.entries(want)) {
    assert.deepEqual(g(u), n, u);
    const rules = COMPASS_RULES_2027.filter((r) => r.university === u);
    assert.equal(new Set(COMPASS_UNITS_2027[u].map((y) => y.unit)).size, COMPASS_UNITS_2027[u].length, u);
    for (const y of COMPASS_UNITS_2027[u]) assert.ok(rules.some((r) => r.track === y.track), y.unit);
    for (const r of rules) assert.ok(COMPASS_UNITS_2027[u].some((y) => y.track === r.track), r.id);
    for (const r of rules.filter((y) => y.id !== 'pusan-2027-elem')) for (const t of Array.isArray(r.inquiryTable) ? [r.inquiryTable] : Object.values(r.inquiryTable)) assert.ok(t.length === 101 && t.every((v, i) => !i || v > t[i - 1]), r.id);
  }
});

test('점수를 올리는 순서: 과목마다 늘어나는 점수를 보여 준다', () => {
  const s = scores(130, 130, 'calculus', 3, 3, [x('science', 90), x('science', 85)]);
  for (const id of ['ajou-2027-nat', 'ewha-2027-nurse', 'hufs-2027-nat', 'sejong-2027-nat5', 'pusan-2027-nat', 'kyungpook-2027-nat', 'korea-sejong-2027-nat', 'uos-2027-nat', 'soongsil-2027-nat1']) {
    const list = subjectGains(s, rule(id));
    assert.equal(list.length, 5, id);
    assert.ok(list.every((y) => y.gain > 0), id);
  }
});
