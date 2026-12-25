import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCompass } from '../compass-engine.js';
import { subjectGains } from '../compass-consult.js';
import { COMPASS_RULES_2027, COMPASS_UNITS_2027 } from '../compass-rules-2027.js';

const rule = (id) => COMPASS_RULES_2027.find((r) => r.id === id);
const run = (s, id) => calculateCompass(s, rule(id));
const total = (s, id) => { const r = run(s, id); assert.equal(r.status, 'ok', `${id} ${r.reasons}`); return Math.round(r.total * 1e6) / 1e6; };
const held = (s, id, text) => { const r = run(s, id); assert.equal(r.status, 'hold', id); assert.match(r.reasons.join(' '), text); };

const p = (type, percentile) => ({ name: type, type, percentile });
const smu = (k, m, mathType, e, h, ...inquiry) => ({ korean: { percentile: k }, math: { percentile: m, type: mathType }, english: { grade: e }, history: { grade: h }, inquiry });

test('상명대: 요강 계산 예시와 같다', () => {
  const s = smu(88, 90, 'calculus', 1, 1, p('science', 86), p('science', 50));
  assert.equal(total(s, 'sangmyung-2027-nat'), 957.1);
  assert.equal(total(s, 'sangmyung-2027-cNat'), 957.1);
  assert.equal(total(s, 'sangmyung-2027-anime'), 917);
});

test('상명대 천안 인문: 국·수·영 중 높은 2개만 반영하고 실기전형은 수능 400점', () => {
  const s = smu(80, 60, 'calculus', 2, 5, p('social', 70), p('science', 69));
  assert.equal(total(s, 'sangmyung-2027-cHum'), 861.8); // 80·98 각 40% + 70의 20% = 852, 한국사 9.8
  const art = run(s, 'sangmyung-2027-cPractical');
  assert.equal(Math.round(art.total * 1e3) / 1e3, 350.6); // 852 × 0.4 + 9.8
  assert.equal(art.partial, true);
  // 천안은 백분위가 높은 과목을 고른 뒤 가산, 서울은 가산한 점수로 고른다.
  const mix = smu(80, 60, 'probability', 2, 1, p('social', 88), p('science', 86));
  assert.equal(total(mix, 'sangmyung-2027-cNat'), 792);
  assert.equal(total(mix, 'sangmyung-2027-nat'), 796.6);
});

const t = (type, standard, subject) => ({ name: subject || type, type, standard, percentile: 90, subject });
const snu = (o, ...inquiry) => ({ korean: { standard: 130 }, math: { standard: 135, type: o.math || 'calculus', grade: o.mathGrade }, english: { grade: o.e || 1 }, history: { grade: o.h || 1 }, secondLanguage: { grade: o.lang ?? 0 }, inquiry });
const BASE = 130 + 135 * 1.2 + (65 + 60) * 0.8; // 392

test('서울대: 과탐 조합에 따라 조정점수 0·3·5점', () => {
  const calc = (a, b) => total(snu({}, t('science', 65, a), t('science', 60, b)), 'snu-2027-b2');
  assert.equal(calc('화학Ⅰ', '생명과학Ⅰ'), BASE);
  assert.equal(calc('화학Ⅰ', '생명과학Ⅱ'), BASE + 3);
  assert.equal(calc('화학Ⅱ', '생명과학Ⅱ'), BASE + 5);
  assert.equal(total(snu({}, t('science', 65, '물리학Ⅰ'), t('science', 60, '물리학Ⅱ')), 'snu-2027-b1'), BASE + 3);
});

test('서울대: 응시 기준에 맞지 않으면 계산하지 않고 이유를 알린다', () => {
  held(snu({}, t('science', 65, '물리학Ⅰ'), t('science', 60, '물리학Ⅱ')), 'snu-2027-b2', /서로 다른 분야/);
  held(snu({}, t('science', 65, '생명과학Ⅰ'), t('science', 60, '지구과학Ⅱ')), 'snu-2027-b1', /물리학이나 화학/);
  held(snu({}, t('science', 65, '화학Ⅰ'), t('science', 60, '화학Ⅰ')), 'snu-2027-b2', /서로 다른 과목/);
  held(snu({}, t('science', 65, ''), t('science', 60, '화학Ⅰ')), 'snu-2027-b2', /과학 과목을 골라/);
  held(snu({ math: 'probability' }, t('science', 65, '화학Ⅰ'), t('science', 60, '생명과학Ⅰ')), 'snu-2027-b2', /미적분이나 기하/);
  held(snu({}, t('social', 65), t('science', 60, '화학Ⅰ')), 'snu-2027-b2', /과학탐구/);
  held(snu({}, t('social', 65), t('social', 60)), 'snu-2027-a', /제2외국어/);
});

test('서울대: 영어·한국사·제2외국어 감점', () => {
  assert.equal(total(snu({ e: 3, h: 4, lang: 3, math: 'probability' }, t('social', 65), t('social', 60)), 'snu-2027-a'), 389.1);
  assert.equal(total(snu({ e: 9, h: 9, lang: 9 }, t('social', 65), t('social', 60)), 'snu-2027-a'), 372.1);
  assert.equal(total(snu({ e: 2 }, t('social', 65), t('social', 60)), 'snu-2027-c'), 391.5);
});

test('서울대 간호·식품영양·의류: 과탐 조건을 채우면 조정점수, 아니면 제2외국어 기준', () => {
  assert.equal(total(snu({ lang: 5 }, t('science', 65, '화학Ⅰ'), t('science', 60, '생명과학Ⅱ')), 'snu-2027-dual'), BASE + 3);
  assert.equal(total(snu({ lang: 5 }, t('social', 65), t('science', 60, '생명과학Ⅱ')), 'snu-2027-dual'), BASE - 1.5);
  assert.equal(total(snu({ lang: 1 }, t('science', 65, '화학Ⅰ'), t('science', 60, '화학Ⅱ')), 'snu-2027-dual'), BASE);
  held(snu({}, t('social', 65), t('social', 60)), 'snu-2027-dual', /제2외국어/);
  held(snu({}, t('science', 65, ''), t('science', 60, '')), 'snu-2027-dual', /과학 과목/);
});

test('서울대 예체능: 수학은 등급 감점, 디자인은 수학 표준점수', () => {
  const s = snu({ mathGrade: 5, e: 5, h: 5 }, t('social', 65), t('social', 60));
  assert.equal(total(s, 'snu-2027-art'), 255 - 6 - 6 - 0.8);
  assert.equal(total(s, 'snu-2027-vocal'), 255 - 0.4 - 0.5 - 0.4);
  assert.equal(total(s, 'snu-2027-compose'), 249);
  assert.equal(total(s, 'snu-2027-musicology'), 242.2);
  assert.equal(total(s, 'snu-2027-design'), 390 - 6 - 0.8);
  held(snu({}, t('social', 65), t('social', 60)), 'snu-2027-art', /수학 등급/);
});

test('점수를 올리는 순서에 제2외국어 등급이 들어간다', () => {
  const gains = subjectGains(snu({ lang: 4 }, t('social', 65), t('social', 60)), rule('snu-2027-a'));
  assert.ok(gains.some((g) => g.label === '제2외국어/한문 4등급 → 3등급' && g.gain === 0.5));
  assert.ok(gains.some((g) => g.label.startsWith('수학') && g.gain === 1.2));
});

test('모집인원 합계가 요강과 같고 모든 학과에 규칙이 있다', () => {
  const sum = (u, f) => COMPASS_UNITS_2027[u].filter(f).reduce((n, x) => n + x.quota, 0);
  const region = (x) => x.unit.endsWith('(지역균형)');
  assert.equal(sum('서울대학교', region), 153);
  assert.equal(sum('서울대학교', (x) => !region(x)), 1221);
  const cheonan = (x) => x.unit.endsWith('(천안)');
  assert.equal(sum('상명대학교', (x) => !cheonan(x)), 489);
  assert.equal(sum('상명대학교', (x) => cheonan(x) && x.group === '가'), 6);
  assert.equal(sum('상명대학교', (x) => x.track === 'cPractical'), 130);
  assert.equal(sum('상명대학교', (x) => cheonan(x) && x.group === '나' && x.track !== 'cPractical'), 354);
  for (const u of ['서울대학교', '상명대학교']) for (const x of COMPASS_UNITS_2027[u]) assert.ok(COMPASS_RULES_2027.some((r) => r.university === u && r.track === x.track), `${u} ${x.unit}`);
  assert.equal(Object.keys(COMPASS_UNITS_2027).length, 41);
});
