import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCompass } from '../compass-engine.js';
import { COMPASS_RULES_2027, COMPASS_UNITS_2027 } from '../compass-rules-2027.js';

const rule = (id) => COMPASS_RULES_2027.find((r) => r.id === id);
const a = (percentile, standard = 100, maxStandard = 150) => ({ percentile, standard, maxStandard });
const x = (type, percentile, standard = 50, maxStandard = 75) => ({ name: type, type, percentile, standard, maxStandard });
const scores = (korean, math, type, e, h, inquiry) => ({ korean, math: { ...math, type }, english: { grade: e }, history: { grade: h }, inquiry });
const run = (s, id) => calculateCompass(s, rule(id));
const total = (s, id) => { const r = run(s, id); assert.equal(r.status, 'ok', `${id} ${r.reasons}`); return Math.round(r.total * 1e6) / 1e6; };

test('전남대: 요강 40~41쪽 계산 예시 2개와 같다', () => {
  const hum = scores(a(0, 118, 147), a(0, 96, 139), 'probability', 1, 2, [x('social', 0, 65, 71), x('social', 0, 59, 70)]);
  assert.equal(total(hum, 'jnu-2027-hum'), 843.628);
  const med = scores(a(0, 129, 147), a(0, 134, 139), 'calculus', 1, 1, [x('science', 0, 69, 71), x('science', 0, 62, 74)]);
  assert.equal(total(med, 'jnu-2027-natSci'), 946.262);
});

test('전남대: 지정 과목을 보지 않았으면 계산하지 않는다', () => {
  const s = (m, t) => scores(a(0, 120), a(0, 120), m, 2, 2, [x(t, 0), x(t, 0)]);
  assert.equal(run(s('probability', 'science'), 'jnu-2027-natSci').status, 'hold');
  assert.equal(run(s('calculus', 'social'), 'jnu-2027-natEng').status, 'hold');
  assert.equal(run(s('calculus', 'vocational'), 'jnu-2027-natEng').status, 'ok');
  assert.equal(run(s('probability', 'science'), 'jnu-2027-natAi').status, 'ok');
  assert.equal(run(s('probability', 'social'), 'jnu-2027-natMath').status, 'hold');
});

test('단국대: 요강 29·49쪽 산출식대로 계산한다', () => {
  const soc = scores(a(90), a(80), 'probability', 2, 4, [x('social', 85), x('social', 75)]);
  assert.equal(total(soc, 'dankook-2027-jHum'), 875); // (31.5+20+19.6+16)×10+4
  assert.equal(total(soc, 'dankook-2027-cHum'), 887.5); // 탐구 85: (31.5+16+19.6+21.25)×10+4
  const sci = scores(a(90), a(80), 'calculus', 2, 1, [x('science', 85), x('science', 75)]);
  assert.equal(total(sci, 'dankook-2027-jEng'), 885); // (18+29.4+19.6+21)×10+5
  assert.equal(total(sci, 'dankook-2027-cNat'), 887.5); // 천안은 과탐 가산이 없다: (18+29.4+19.6+21.25)×10+5
  assert.equal(total(soc, 'dankook-2027-cArt'), 280.6); // 수학 80보다 탐구 85: (36+39.2+17)×3+4
  assert.equal(total(soc, 'dankook-2027-jMusic'), 192); // (45+49)×2+4
});

test('단국대 천안 의예·치의예·약학: 최고 표준점수, 과탐Ⅱ 가산', () => {
  const med = (first, second, max = 140) => ({ ...scores({ standard: 133, percentile: 90, maxStandard: max }, { standard: 130, percentile: 90, maxStandard: max }, 'calculus', 2, 1, [first, second]) });
  const one = { ...x('science', 80), subject: '화학Ⅰ' }; const two = { ...x('science', 80), subject: '화학Ⅱ' };
  assert.equal(total(med(one, one), 'dankook-2027-cMed'), 902.51); // (95×25 + 92.86×35 + 90×15 + 80×25)÷100×10+5
  assert.equal(total(med(one, two), 'dankook-2027-cMed'), 907.51); // 탐구 (80+84)÷2=82
  assert.equal(run(med(one, one, 0), 'dankook-2027-cMed').status, 'hold');
  assert.equal(run(med(x('social', 80), one), 'dankook-2027-cMed').status, 'hold');
});

test('강원대: 캠퍼스별 산출 방법과 가산점', () => {
  const soc = scores(a(90), a(80), 'probability', 2, 2, [x('social', 90), x('social', 80)]);
  assert.equal(total(soc, 'kangwon-2027-hum'), 455); // 135+80+145.5+85×1.1+1
  assert.equal(run(soc, 'kangwon-2027-nat2').status, 'hold');
  const sci = scores(a(90), a(80), 'calculus', 2, 5, [x('science', 90), x('science', 80)]);
  assert.equal(total(sci, 'kangwon-2027-nat1'), 458.75); // 90+132+97+140.25-0.5
  assert.equal(total(sci, 'kangwon-2027-nat2'), 446); // 과탐 가산 없음: 90+132+97+127.5-0.5
  assert.equal(total(soc, 'kangwon-2027-sHum'), 188); // 영어 97 + 국어 90
  assert.equal(total({ ...soc, math: { ...a(95), type: 'probability' } }, 'kangwon-2027-sNat'), 202.5); // 수학 어느 과목이든 104.5 + 영어 97
  assert.equal(total(soc, 'kangwon-2027-g3'), 278); // 영어 97 + 국어 90 + 탐구 90
  assert.equal(total(sci, 'kangwon-2027-gPlus'), 285.5); // 과탐 99 + 영어 97 + 국어 90
  assert.equal(total({ ...sci, history: { grade: 1 } }, 'kangwon-2027-dent'), 865.5); // 180+280+190+212.5+3
  assert.equal(run(sci, 'kangwon-2027-dent').status, 'hold'); // 한국사 5등급 점수는 요강에 없다
  assert.equal(total(soc, 'kangwon-2027-pe'), 281.5); // 국어 135 + 영어 145.5
});

test('세 대학의 모집인원 합계가 요강과 같고 규칙·모집단위가 짝이 맞는다', () => {
  const sum = (u, f = () => true) => COMPASS_UNITS_2027[u].filter(f).reduce((n, y) => n + y.quota, 0);
  assert.equal(sum('전남대학교'), 916);
  assert.equal(sum('단국대학교', (y) => !y.unit.includes('(천안)')), 797 + 69);
  assert.equal(sum('단국대학교', (y) => y.unit.includes('(천안)')), 763 + 148);
  assert.equal(sum('강원대학교', (y) => !/\((삼척·도계|강릉|원주)\)/.test(y.unit)), 650); // 만학도전형 6 제외
  assert.equal(sum('강원대학교', (y) => y.unit.includes('(삼척·도계)')), 143);
  assert.equal(sum('강원대학교', (y) => /\((강릉|원주)\)/.test(y.unit)), 91);
  for (const u of ['전남대학교', '단국대학교', '강원대학교']) for (const y of COMPASS_UNITS_2027[u]) assert.ok(COMPASS_RULES_2027.some((r) => r.university === u && r.track === y.track), y.unit);
});
