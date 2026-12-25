import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCompass } from '../compass-engine.js';
import { COMPASS_RULES_2027, COMPASS_UNITS_2027 } from '../compass-rules-2027.js';
import { subjectGains } from '../compass-consult.js';

const rule = (id) => COMPASS_RULES_2027.find((r) => r.id === id);
const a = (percentile, standard = 100, maxStandard = 150) => ({ percentile, standard, maxStandard });
const x = (type, percentile, standard = 50, maxStandard = 75) => ({ name: type, type, percentile, standard, maxStandard });
const scores = (korean, math, type, e, h, inquiry) => ({ korean, math: { ...math, type }, english: { grade: e }, history: { grade: h }, inquiry });
const run = (s, id) => calculateCompass(s, rule(id));
const total = (s, id) => { const r = run(s, id); assert.equal(r.status, 'ok', `${id} ${r.reasons}`); return Math.round(r.total * 1e6) / 1e6; };

test('한국기술교육대: 요강 6~7쪽 예시와 같고 A·B안 중 높은 점수를 쓴다', () => {
  const s = scores(a(84), a(85), 'calculus', 2, 3, [x('social', 91), x('social', 80)]);
  const r = run(s, 'koreatech-2027-natural');
  assert.equal(r.total, 91.43); // B안. 요강 예시의 A안은 90.73
  assert.match(r.bonuses.at(-1).note, /A안 90\.725점, B안 91\.425점/);
  assert.equal(total(scores(a(87), a(85), 'probability', 3, 3, [x('social', 90.5), x('social', 80)]), 'koreatech-2027-social'), 89.08);
});

test('경기대: 요강 27쪽 산출식과 같다', () => {
  // 요강에 인쇄된 답 가운데 자유전공 2개만 식과 맞는다. 나머지는 인쇄된 식을 그대로 계산한 값이다.
  // (인문학부 83.2·수학과 83.15는 서로 바뀌었고, 호텔외식 80.65·Fine Arts 26.205·경호보안 52.05는 식의 결과와 다르다.)
  const A = scores(a(78), a(79), 'probability', 2, 1, [x('social', 81), x('social', 76)]);
  assert.equal(total(A, 'kyonggi-2027-free'), 79.04);
  assert.equal(total(A, 'kyonggi-2027-b'), 83.15);
  assert.equal(total(A, 'kyonggi-2027-a'), 83.2);
  const B = scores(a(80), a(70), 'calculus', 2, 1, [x('science', 81), x('science', 76)]);
  assert.equal(total(B, 'kyonggi-2027-free'), 77.0925);
  assert.equal(total(B, 'kyonggi-2027-b'), 81.15);
  assert.equal(total(B, 'kyonggi-2027-art'), 25.905);
  assert.equal(total({ ...A, math: a(0) }, 'kyonggi-2027-pe'), 51.39);
});

test('명지대: 요강 61쪽 예시 7개와 같다', () => {
  const s = (t) => scores(a(90), a(80), 'calculus', 3, 3, [x(t, 85), x(t, 75)]);
  assert.equal(total(s('social'), 'myongji-2027-hum'), 879.6);
  assert.equal(total(s('social'), 'myongji-2027-business'), 874.6);
  assert.equal(total(s('social'), 'myongji-2027-natural'), 869.6);
  assert.equal(total(s('science'), 'myongji-2027-natural'), 886.6);
  assert.equal(total(s('science'), 'myongji-2027-art'), 546.2);
  assert.equal(total(s('science'), 'myongji-2027-pe'), 560.6);
  assert.equal(total(s('science'), 'myongji-2027-musical'), 188.6);
});

test('성신여대: 요강 43~45쪽 예시와 같고 간호 인문은 사탐이 있어야 한다', () => {
  assert.equal(total(scores(a(94), a(85), 'probability', 2, 1, [x('science', 85), x('science', 90)]), 'sungshin-2027-natural'), 460.75);
  const s = scores(a(85), a(94), 'calculus', 2, 1, [x('science', 85), x('science', 95)]);
  assert.equal(total(s, 'sungshin-2027-nurseSci'), 460);
  assert.equal(total(s, 'sungshin-2027-ai'), 476.5);
  assert.equal(run(s, 'sungshin-2027-nurseHum').status, 'hold');
  assert.equal(total(scores(a(94), a(90), 'calculus', 2, 1, [x('science', 10), x('science', 10)]), 'sungshin-2027-top60'), 283);
});

test('경상국립대: 요강 35~36쪽 예시와 같다 (과탐Ⅱ 가산점은 부분 계산으로 밝힌다)', () => {
  const hum = scores(a(0, 120, 149), a(0, 123, 147), 'probability', 3, 1, [x('social', 0, 63, 65), x('social', 0, 61, 66)]);
  assert.equal(total(hum, 'gnu-2027-hum'), 879.48);
  const nat = run(scores(a(0, 136, 149), a(0, 121, 147), 'calculus', 2, 2, [x('science', 0, 65, 72), x('science', 0, 62, 69)]), 'gnu-2027-natural');
  assert.equal(Math.round((nat.rawTotal + 11.2583) * 100) / 100, 907.55);
  assert.equal(nat.partial, true);
});

test('홍익대: 요강 83쪽 예시 3개와 같다', () => {
  assert.equal(total(scores(a(0, 133), a(0, 128), 'probability', 1, 4, [x('social', 0, 64), x('social', 0, 64)]), 'hongik-2027-sHum'), 135.2);
  assert.equal(total(scores(a(0, 124), a(0, 123), 'calculus', 3, 5, [x('science', 0, 68), x('science', 0, 66)]), 'hongik-2027-jNat'), 133.748);
  assert.equal(total(scores(a(0, 130), a(0, 92), 'calculus', 2, 2, [x('social', 0, 61), x('social', 0, 62)]), 'hongik-2027-sArt'), 130.2);
});

test('가톨릭대: 요강 29~31쪽 예시와 같고 의약계는 올해 변환표를 쓴다', () => {
  const s = scores(a(93), a(41), 'probability', 4, 2, [x('social', 98), x('social', 50)]);
  assert.equal(total(s, 'catholic-2027-one'), 794);
  assert.equal(total(s, 'catholic-2027-two'), 921);
  assert.equal(total(s, 'catholic-2027-music'), 267);
  // 예시는 2026학년도 변환값(69.18)이라 그 값을 넣어 식만 검산한다.
  const m = scores(a(0, 138), a(0, 133), 'calculus', 2, 1, [x('science', 99), x('science', 99)]);
  const old = (id) => calculateCompass(m, { ...rule(id), inquiryTable: { 99: 69.18 } }).total;
  assert.equal(old('catholic-2027-pharmacy'), 685.766);
  assert.equal(old('catholic-2027-nursing'), 679.54);
  assert.equal(old('catholic-2027-medical'), 651.478);
  const table = rule('catholic-2027-medical').inquiryTable;
  assert.deepEqual([table.length, table[0], table[50], table[99], table[100]], [101, 30.53, 49.57, 68.44, 69.24]);
  assert.ok(table.every((v, i) => !i || v > table[i - 1]));
});

test('예시가 없는 대학: 산출식대로 따로 계산한 값과 같다', () => {
  const s = (t, m = 'calculus') => scores(a(80, 120), a(90, 130), m, 2, 5, [x(t, 70, 60), x(t, 60, 55)]);
  // 가천: 수학 90×40 + 국어 80×30 + 영어 95×20 + 탐구 70×10
  assert.equal(total(s('social'), 'gachon-2027-general'), 36 + 24 + 19 + 7);
  assert.equal(total(s('science'), 'gachon-2027-medical'), 20 + 27 + 19 + 16.25);
  assert.equal(run(s('science', 'probability'), 'gachon-2027-medical').status, 'hold');
  // 동덕: 한국사 1~4등급은 모두 3점, 5등급은 2.5점
  assert.equal(total(s('social'), 'dongduk-2027-general'), 315 + 200 + 198 + 140 + 2.5);
  assert.equal(total({ ...s('social'), history: { grade: 4 } }, 'dongduk-2027-general'), 315 + 200 + 198 + 140 + 3);
  // 제주: 과탐 2과목일 때만 탐구 가산
  assert.equal(total(s('science'), 'jeju-2027-natural'), Math.round((160 + 297 + 190 + 214.5 + 9.8) * 10) / 10);
  assert.equal(total(s('science'), 'jeju-2027-eng'), 160 + 310.5 + 190 + 214.5 + 9.8);
  assert.equal(total({ ...s('science'), inquiry: [x('science', 70), x('social', 60)] }, 'jeju-2027-natural'), 160 + 297 + 190 + 195 + 9.8);
  assert.equal(total(s('science'), 'jeju-2027-medical'), 160 + 270 + 190 + 195 + 9.8);
  // 국민: (120×400 + 130×300 + 98×2×100 + 115×200) ÷ 200 − 0.2
  assert.equal(total(s('science'), 'kookmin-2027-hum'), 240 + 195 + 98 + 115 - 0.2);
  assert.equal(total(s('science'), 'kookmin-2027-natural'), 180 + 273 + 98 + 120.75 - 0.2);
  assert.equal(total(s('science'), 'kookmin-2027-music'), 30 + 49 - 0.2);
});

test('인원 합이 모집요강과 같고 모든 모집단위에 규칙이 있다', () => {
  const official = { 한국기술교육대학교: [50, 56, 44], 가천대학교: [353, 346, 378], 동덕여자대학교: [160, 223, 93], 경기대학교: [114, 210, 653], 명지대학교: [390, 287, 202], 성신여자대학교: [411, 274, 36], 경상국립대학교: [191, 539, 185], 홍익대학교: [81, 80, 1090], 국민대학교: [510, 481, 184], 제주대학교: [undefined, 298, 343], 가톨릭대학교: [305, 198, 131] };
  for (const [name, [ga, na, da]] of Object.entries(official)) {
    const sum = {}; const units = COMPASS_UNITS_2027[name];
    for (const u of units) {
      assert.ok(COMPASS_RULES_2027.some((r) => r.university === name && r.track === u.track), `${name} ${u.unit}`);
      sum[u.group] = (sum[u.group] || 0) + u.quota;
    }
    assert.deepEqual([sum.가, sum.나, sum.다], [ga, na, da], name);
    assert.equal(new Set(units.map((u) => u.unit)).size, units.length, name);
  }
  assert.equal(new Set(COMPASS_RULES_2027.map((r) => r.id)).size, COMPASS_RULES_2027.length);
});

test('가톨릭 의약계의 오르는 점수는 국어·수학은 표준점수, 탐구는 백분위로 보여 준다', () => {
  const labels = subjectGains(scores(a(90, 130), a(90, 130), 'calculus', 2, 1, [x('science', 90), x('science', 80)]), rule('catholic-2027-medical')).map((g) => g.label);
  assert.ok(labels.includes('국어 표준점수 1점') && labels.includes('science 백분위 1'));
});
