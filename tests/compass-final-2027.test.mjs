import test from 'node:test';
import assert from 'node:assert/strict';
import { COMPASS_RULES_2027, COMPASS_UNITS_2027 } from '../compass-rules-2027.js';
import { FINAL_2027, UNITS_2027, quotaFull, quotaShort, withFinal, notesWithFinal } from '../compass-final-2027.js';
import { calculateCompass } from '../compass-engine.js';

const U = '원광대학교'; const of = (unit) => UNITS_2027[U].find((u) => u.unit === unit);
test('원광대 최종 인원: 군별 일반전형 합계가 공고의 총계와 같다', () => {
  const sum = (g) => UNITS_2027[U].filter((u) => u.group === g).reduce((n, u) => n + u.quota, 0);
  assert.deepEqual([sum('가'), sum('나'), sum('다')], [62, 215, 115]); assert.ok(UNITS_2027[U].every((u) => u.final && u.quota > 0));
  assert.equal(new Set(UNITS_2027[U].map((u) => u.group + u.unit)).size, UNITS_2027[U].length);
});
test('예수대 간호학부는 17명(이월 전 15명)', () => {
  assert.equal(UNITS_2027.예수대학교.length, 1); assert.equal(quotaFull(UNITS_2027.예수대학교[0]), '올해 17명 모집 (수시 이월 포함, 이월 전 15명). 12월 30일 오후 10시 공고 기준이고 바뀔 수 있어요');
});
test('이월 전 인원은 남고, 다른 대학과 원래 목록은 바뀌지 않는다', () => {
  assert.deepEqual([of('의예과').quota, of('의예과').planned], [10, 8]); assert.equal(COMPASS_UNITS_2027[U].find((u) => u.unit === '의예과').quota, 8); assert.equal(COMPASS_UNITS_2027[U].length, 17);
  for (const name of Object.keys(COMPASS_UNITS_2027)) if (!FINAL_2027[name]) assert.deepEqual(UNITS_2027[name], COMPASS_UNITS_2027[name], name);
});
test('새로 들어온 학과도 요강의 계산 방식으로 계산된다', () => {
  const scores = { korean: { standard: 120, percentile: 80 }, math: { standard: 118, percentile: 78, type: 'probability' }, english: { grade: 3 }, history: { grade: 3 }, inquiry: [{ type: 'social', standard: 60, percentile: 82 }, { type: 'science', standard: 58, percentile: 80 }] };
  for (const u of UNITS_2027[U]) { const rule = COMPASS_RULES_2027.find((r) => r.university === U && r.track === u.track); assert.ok(rule, u.unit); if (u.track === 'general') assert.equal(calculateCompass(scores, rule).status, 'ok', u.unit); }
});
test('보여 주는 글: 이월 포함 여부와 기준 시각을 밝힌다', () => {
  assert.equal(quotaShort(of('간호학과')), '42명(이월 포함)'); assert.equal(quotaShort({ quota: 5 }), '5명'); assert.equal(quotaFull({ quota: 5 }), '올해 5명 모집 (수시 이월 전)'); assert.equal(quotaFull({ quota: null }), '');
  assert.equal(quotaFull(of('간호학과')), '올해 42명 모집 (수시 이월 포함, 이월 전 30명). 12월 30일 오전 11시 20분 공고 기준이고 바뀔 수 있어요');
});
test('학과 이름이 어긋나면 조용히 넘어가지 않는다', () => {
  const units = { 가상대: [{ unit: '가', group: '가', quota: null, carry: true, track: 'x' }] };
  assert.throws(() => withFinal(units, { 가상대: { asOf: 'x', units: [['나', '가', 1]] } })); assert.throws(() => withFinal(units, { 가상대: { asOf: 'x', units: [['가', '가', 1, 'x']] } }));
  assert.deepEqual(withFinal(units, { 가상대: { asOf: 'x', units: [['가', '가', 1]] } }).가상대, [{ unit: '가', group: '가', quota: 1, track: 'x', final: { asOf: 'x', mayChange: false } }]);
});
test('12월 30·31일 공고: 합계가 원문과 같고, 이월 전 인원보다 줄지 않는다', () => {
  const sum = (name, want = () => true) => FINAL_2027[name].units.filter((u) => want(u[0])).reduce((n, u) => n + u[2], 0); const top = (u) => u.includes('교과우수');
  assert.deepEqual([sum('서울대학교'), sum('중앙대학교'), sum('건국대학교'), sum('전주교육대학교')], [1266, 1771 + 159 + 76, 1345, 125]); assert.deepEqual([sum('고려대학교', (u) => !top(u)), sum('고려대학교', top)], [1139, 600]);
  for (const name of ['서울대학교', '고려대학교', '중앙대학교', '건국대학교', '전주교육대학교']) for (const u of UNITS_2027[name]) if (u.planned) assert.ok(u.quota >= u.planned, `${name} ${u.unit}`);
  assert.equal(quotaFull(UNITS_2027.서울대학교.find((u) => u.unit === '의학과 (지역균형)')), '올해 10명 모집 (수시 이월 전)');
});
test('올해 뽑지 않는 학과는 그렇게 적는다', () => {
  const u = UNITS_2027.중앙대학교.find((x) => x.unit === '유럽문화학부 독일어문학'); assert.equal(u.closed, true); assert.equal(u.carry, undefined); assert.equal(quotaShort(u), '올해는 뽑지 않아요'); assert.match(quotaFull(u), /뽑지 않아요\. 12월 30일/);
});
test('우석대 일반학생 45명, 간호학과는 15명에서 17명으로 늘었다', () => {
  assert.equal(UNITS_2027.우석대학교.reduce((n, u) => n + u.quota, 0), 45); const u = UNITS_2027.우석대학교.find((x) => x.unit === '간호학과'); assert.deepEqual([u.quota, u.planned, u.final.mayChange], [17, 15, true]);
});
test('국립군산대 다군 수능 86명, 체육학부 26명', () => {
  const list = UNITS_2027.국립군산대학교; const sum = (g) => list.filter((u) => u.group === g).reduce((n, u) => n + (u.quota || 0), 0); assert.deepEqual([sum('다'), sum('가')], [86, 26]);
  assert.deepEqual(list.filter((u) => u.closed).map((u) => u.unit), ['미술학과', '산업디자인학과']); assert.ok(list.every((u) => u.final)); for (const u of list) if (u.planned) assert.ok(u.quota >= u.planned, u.unit);
});
test('12월 31일 공고 9곳: 군별 합계가 원문 총계와 같고, 이월 전보다 줄지 않는다', () => {
  const by = (name) => ['가', '나', '다'].map((g) => FINAL_2027[name].units.filter((u) => u[1] === g).reduce((n, u) => n + u[2], 0));
  const want = { 한국기술교육대학교: [54, 58, 44], 한국항공대학교: [102, 77, 56], 성균관대학교: [627, 687, 183], 숭실대학교: [445, 329, 417 + 12 + 61], 인하대학교: [434, 559, 319], 홍익대학교: [81, 80 + 2, 790 + 338], 가톨릭대학교: [199 + 64 + 41 + 10 + 14, 152 + 46, 94 + 40], 조선대학교: [162, 40, 0] };
  for (const [name, sums] of Object.entries(want)) assert.deepEqual(by(name), sums, name);
  for (const name of [...Object.keys(want), '이화여자대학교']) for (const u of UNITS_2027[name]) { assert.ok(u.final, name + u.unit); if (u.planned) assert.ok(u.quota >= u.planned, name + u.unit); }
});
test('이화여대는 공고에 실린 8개만 늘고 나머지는 요강 인원 그대로다', () => {
  assert.equal(UNITS_2027.이화여자대학교.filter((u) => u.quota !== u.planned).length, 8);
});
test('인하대에 이월로 열린 학과는 인문 반영 방법으로 계산하고, 0명은 바뀔 수 있다고 적는다', () => {
  const at = (unit) => UNITS_2027.인하대학교.find((u) => u.unit === unit);
  for (const [unit, n] of [['행정학과', 2], ['정치외교학과', 2], ['경제학과', 3]]) assert.deepEqual([at(unit).quota, at(unit).track], [n, 'hum']);
  assert.equal(at('사학과').closed, true); assert.equal(quotaFull(at('사학과')), '올해 정시에서는 뽑지 않아요. 12월 31일 공고 기준이고 바뀔 수 있어요');
});
test('조선대 의예과는 일반 9명과 지역인재 18명의 합계다', () => {
  assert.equal(UNITS_2027.조선대학교.find((u) => u.unit === '의예과').quota, 27);
});
test('홍익대 실용음악전공은 나군이다', () => {
  assert.deepEqual(UNITS_2027.홍익대학교.filter((u) => u.unit.includes('실용음악')).map((u) => u.group), ['나']);
});
test('12월 31일 저녁 공고 4곳: 군별 합계가 원문 총계와 같고, 이월 전보다 줄지 않는다', () => {
  const by = (name) => ['가', '나', '다'].map((g) => FINAL_2027[name].units.filter((u) => u[1] === g).reduce((n, u) => n + u[2], 0));
  const want = { 서울시립대학교: [222, 582, 0], 동국대학교: [444, 430, 310], 한양대학교: [550 + 87, 618 + 9, 50], 한국외국어대학교: [205, 655, 438] };
  for (const [name, sums] of Object.entries(want)) { assert.deepEqual(by(name), sums, name); for (const u of UNITS_2027[name]) { assert.ok(u.final, name + u.unit); assert.ok(u.quota >= u.planned, name + u.unit); } }
});
test('한양대 유기나노공학과는 가군, 관광학부와 수학과는 나군이고 그 군의 방법으로 계산한다', () => {
  const at = (unit) => { const u = UNITS_2027.한양대학교.find((x) => x.unit === unit); return [u.group, u.track]; };
  assert.deepEqual([at('유기나노공학과'), at('관광학부'), at('수학과')], [['가', 'natGa'], ['나', 'humNa'], ['나', 'natNa']]);
});
test('단국대: 캠퍼스별·군별 합계가 원문과 같고, 이월로 열린 세 곳은 요강의 방법으로 계산한다', () => {
  const by = (cheonan) => ['가', '나', '다'].map((g) => UNITS_2027.단국대학교.filter((u) => u.group === g && u.unit.endsWith('(천안)') === cheonan).reduce((n, u) => n + u.quota, 0));
  assert.deepEqual([by(false), by(true)], [[225 + 18, 283 + 12, 298 + 40], [338 + 18, 266 + 35, 195 + 96]]);
  for (const u of UNITS_2027.단국대학교) { assert.ok(u.final, u.unit); if (u.planned) assert.ok(u.quota >= u.planned, u.unit); }
  const at = (unit) => { const u = UNITS_2027.단국대학교.find((x) => x.unit === unit); return [u.group, u.quota, u.track]; };
  assert.deepEqual([at('무용과 발레'), at('율곡혁신칼리지(인문사회계열광역) (천안)'), at('율곡혁신칼리지(자연공학계열광역) (천안)')], [['나', 1, 'jMusic'], ['다', 3, 'cHum'], ['다', 2, 'cNat']]);
});
test('1월 1일 반영 18곳: 군별 합계가 원문 총계와 같고, 이월 전보다 줄지 않는다', () => {
  const by = (name) => ['가', '나', '다'].map((g) => FINAL_2027[name].units.filter((u) => u[1] === g).reduce((n, u) => n + u[2], 0));
  const want = { 경상국립대학교: [175 + 36, 608 - 2, 223], 제주대학교: [0, 299 + 19, 373 - 7], 세종대학교: [311 + 17, 369 + 5 + 70, 231], 성신여자대학교: [420, 279, 36], 동덕여자대학교: [169, 168 + 63, 100], 아주대학교: [0, 121 + 11 + 7, 486 + 12], '건국대학교 글로컬캠퍼스': [0, 0, 170 + 117] };
  for (const [name, sums] of Object.entries(want)) assert.deepEqual(by(name), sums, name);
  assert.equal(by('고려대학교 세종캠퍼스').reduce((a, b) => a + b), 623);
  for (const name of [...Object.keys(want), '전남대학교', '충북대학교', '고려대학교 세종캠퍼스', '덕성여자대학교', '춘천교육대학교', '대구교육대학교', '서울교육대학교', '한림대학교', '울산대학교', '동아대학교', '계명대학교']) for (const u of UNITS_2027[name]) if (u.final && u.planned) assert.ok(u.quota >= u.planned, name + u.unit);
});
test('성신여대와 동덕여대 인원이 서로 바뀌지 않았다', () => {
  const at = (name, unit) => UNITS_2027[name].find((u) => u.unit === unit).quota;
  assert.deepEqual([at('성신여자대학교', '창의융합학부(자유전공)'), at('동덕여자대학교', '약학과'), at('동덕여자대학교', '인문사회문화학부')], [189, 20, 125]);
});
test('전남대 의학과는 일반·지역인재·지역의사의 합계이고, 이월로 열린 학과도 계산한다', () => {
  const at = (unit) => { const u = UNITS_2027.전남대학교.find((x) => x.unit === unit); return [u.quota, u.track]; };
  assert.deepEqual([at('의학과')[0], at('석유화학소재공학과 (여수)'), at('국악학과')], [15 + 10 + 9 + 2, [5, 'nat'], [5, 'art']]);
});
test('세종대에서 이월인원이라고만 적힌 학과는 뽑지 않는다고 단정하지 않는다', () => {
  for (const unit of ['역사학과', '교육학과', '정보보호학과', '양자원자력공학과']) assert.ok(!UNITS_2027.세종대학교.find((u) => u.unit === unit).closed, unit);
});
test('1월 1일 밤 반영 11곳: 군별 합계가 원문 총계와 같고, 이월 전보다 줄지 않는다', () => {
  const by = (name) => ['가', '나', '다'].map((g) => FINAL_2027[name].units.filter((u) => u[1] === g).reduce((n, u) => n + u[2], 0));
  // 전북대는 나군 총계에서 수능을 보지 않는 예술대학 3명을 뺀다. 상명대는 천안캠퍼스만.
  const want = { 전북대학교: [446 + 5 + 1, 551 + 23 + 2 + 36 - 3, 0], 경기대학교: [10 + 105, 15 + 164 + 31, 6 + 653 + 25], 상명대학교: [6, 368 + 131, 0] };
  for (const [name, sums] of Object.entries(want)) assert.deepEqual(by(name), sums, name);
  for (const name of [...Object.keys(want), '순천향대학교', '경성대학교', '영남대학교', '대전대학교', '국립순천대학교', '경인교육대학교', '청주교육대학교', '진주교육대학교']) for (const u of UNITS_2027[name]) if (u.final && u.planned) assert.ok(u.quota >= u.planned, name + u.unit);
});
test('전북대: 의예과와 수의예과가 섞이지 않고, 이월로 열린 인문대 학과는 인문계열 비율로 계산한다', () => {
  const at = (unit) => { const u = UNITS_2027.전북대학교.find((x) => x.unit === unit); return [u.group, u.quota, u.track]; };
  assert.deepEqual([at('의예과'), at('수의예과'), at('치의예과')], [['나', 50, 'medical'], ['나', 14, 'medical'], ['가', 12, 'medical']]);
  assert.deepEqual(['고고문화인류학과', '독일학과', '문헌정보학과', '영어영문학과', '철학과'].map(at), [['가', 1, 'a'], ['가', 2, 'a'], ['가', 1, 'a'], ['가', 1, 'a'], ['가', 1, 'a']]);
});
test('상명대 서울캠퍼스는 공고 전이라 이월 전 인원 그대로다', () => {
  for (const u of UNITS_2027.상명대학교) assert.equal(!!u.final, u.unit.includes('(천안)'), u.unit);
});
test('가천대·서강대: 군별 합계가 공고 총계와 같다', () => {
  const by = (name) => ['가', '나', '다'].map((g) => FINAL_2027[name].units.filter((u) => u[1] === g).reduce((n, u) => n + u[2], 0));
  // 가천대는 수능 계산 방법이 다른 조기취업형 계약학과(나 22+20+3+2)와 회화전공(다 1)을 뺀다.
  assert.deepEqual(by('가천대학교'), [355, 395 - 47, 382 - 1]);
  assert.deepEqual(by('서강대학교'), [0, 523, 110]);
  const at = (name, unit) => UNITS_2027[name].find((u) => u.unit === unit).quota;
  assert.deepEqual([at('서강대학교', '경영학부'), at('서강대학교', '게페르트국제학부'), at('가천대학교', '인공지능학과'), at('가천대학교', '의예과')], [93, 0, 48, 14]);
});
test('연세대 서울: 군별 합계가 요강 총계와 같고 미선발 학부는 닫힌다', () => {
  const by = ['가', '나'].map((g) => FINAL_2027.연세대학교.units.filter((u) => u[1] === g).reduce((n, u) => n + u[2], 0));
  assert.deepEqual(by, [1369 + 41 + 51 + 63, 120]);
  const at = (unit) => UNITS_2027.연세대학교.find((u) => u.unit === unit).quota;
  assert.deepEqual(['의예과', '치의예과', '전기전자공학부', '진리자유학부(인문)', '진리자유학부(자연)', '언더우드학부(생명과학공학)'].map(at), [47, 26, 79, 81, 77, 0]);
});
test('의·약학만 넣는 4곳: 일반전형 인원이 공고와 같다', () => {
  const at = (name, unit) => { const u = UNITS_2027[name].find((x) => x.unit === unit); return [u.group, u.quota, u.planned, !!u.final]; };
  assert.deepEqual(at('차의과학대학교', '약학과'), ['나', 17, 12, true]);
  assert.deepEqual([at('대구가톨릭대학교', '의예과'), at('대구가톨릭대학교', '약학부')], [['다', 10, 10, true], ['나', 10, 10, true]]);
  assert.deepEqual(at('국립목포대학교', '약학과'), ['가', 11, 11, true]);
  assert.deepEqual(at('동신대학교', '한의예과'), ['가', 8, 8, true]);
});
test('전주대·강원대: 군별 합계가 공고 총계와 같다', () => {
  const by = (list) => ['가', '나', '다'].map((g) => list.filter((u) => u[1] === g).reduce((n, u) => n + u[2], 0));
  assert.deepEqual(by(FINAL_2027.전주대학교.units), [207, 89, 228]);
  const all = FINAL_2027.강원대학교.units; const at = (re) => all.filter((u) => re.test(u[0]));
  const sum = (list) => list.reduce((n, u) => n + u[2], 0);
  // 춘천 수능 일반 696 + 지역인재 14 + 미술 실기 6, 삼척 일반 196 + 지역인재 11 + 실기 23.
  assert.equal(sum(all.filter((u) => !/\((삼척·도계|강릉|원주)\)/.test(u[0]))), 696 + 14 + 6);
  assert.equal(sum(at(/삼척/)), 196 + 11 + 23);
  // 강릉·원주 일반 147 + 지역인재 2에서 예술체육대학 4개 학과 6명을 뺀다.
  assert.equal(sum(at(/\((강릉|원주)\)/)), 147 + 2 - 6);
  const q = (unit) => { const u = UNITS_2027.강원대학교.find((x) => x.unit === unit); return [u.group, u.quota, u.track]; };
  assert.deepEqual(['의예과', '약학과', '수의학과', '치의예과 (강릉)', '생명과학과 (강릉)', '정책학과 (강릉)'].map(q), [['가', 22, 'nat2'], ['가', 13, 'nat2'], ['가', 10, 'nat2'], ['다', 17, 'dent'], ['다', 2, 'g3'], ['다', 0, 'g3']]);
});
test('최종 인원이 나온 대학은 계산 설명에 이월 전 기준이라고 적지 않는다', () => {
  const notes = ['간호학과 20명은 일반 17명·지역인재 3명이에요.', '모집인원은 수시 이월 전 기준이에요. 학교폭력 조치사항 감점은 넣지 않았어요.', '“2+★”처럼 적힌 학과는 숫자만 넣었어요.', '모집인원은 수시 이월 전 기준이에요.'];
  const finals = { 가상대학교: {} };
  assert.deepEqual(notesWithFinal(notes, '가상대학교', finals), ['간호학과 20명은 일반 17명·지역인재 3명이에요. (수시 이월 전 요강 기준)', '학교폭력 조치사항 감점은 넣지 않았어요.']);
  assert.deepEqual(notesWithFinal(notes, '다른대학교', finals), notes);
});
test('공주교대·동의대·인제대: 공고에 적힌 인원과 같다', () => {
  const at = (name, unit) => { const u = UNITS_2027[name].find((x) => x.unit === unit); return [u.group, u.planned, u.quota]; };
  assert.deepEqual(at('공주교육대학교', '초등교육과'), ['나', 159, 179]);
  assert.deepEqual([at('동의대학교', '한의예과(미적분/기하)'), at('동의대학교', '한의예과(확률과통계)')], [['나', 11, 12], ['나', 3, 3]]);
  assert.deepEqual([at('인제대학교', '의예과'), at('인제대학교', '약학과')], [['가', 34, 12 + 29], ['가', 12, 7 + 6]]);
  assert.match(notesWithFinal(['더한 수예요(의예 12+22). 수능전형과 지역인재전형'], '인제대학교')[0], /이월 전 요강 기준/);
});
test('호원대·건양대·세명대: 요강과 공고에 적힌 인원과 같다', () => {
  const at = (name, unit) => { const u = UNITS_2027[name].find((x) => x.unit === unit); return [u.group, u.planned, u.quota]; };
  // 정원내 합계 309에서 K-POP 6, 공연미디어 61, 실용음악 100, 스포츠 9를 뺀다.
  assert.equal(FINAL_2027.호원대학교.units.reduce((n, u) => n + u[2], 0), 309 - 6 - 61 - 100 - 9);
  assert.equal(UNITS_2027.호원대학교.every((u) => u.final), true);
  assert.deepEqual([at('호원대학교', '간호학과'), at('호원대학교', '물리치료학과')], [['가', 19, 41], ['가', 3, 8]]);
  assert.deepEqual([at('건양대학교', '의학과'), at('세명대학교', '한의예과')], [['가', 6, 6], ['나', 14, 15]]);
});
test('충남대·서울과학기술대·광주교대·상지대: 공고의 합계와 학과별 인원이 같다', () => {
  const at = (name, unit) => { const u = UNITS_2027[name].find((x) => x.unit === unit); return [u.group, u.planned, u.quota]; };
  const sum = (name, f = () => true) => UNITS_2027[name].filter(f).reduce((n, u) => n + u.quota, 0);
  for (const name of ['충남대학교', '서울과학기술대학교', '광주교육대학교', '상지대학교']) assert.equal(UNITS_2027[name].every((u) => u.final), true, name);
  // 공고 합계행: 가 일반 377 + 지역인재 39 + 국가안보 3, 나 일반 457.
  assert.deepEqual([sum('충남대학교', (u) => u.group === '가'), sum('충남대학교', (u) => u.group === '나')], [377 + 39 + 3, 457]);
  assert.deepEqual([at('충남대학교', '의예과'), at('충남대학교', '수의예과'), at('충남대학교', '약학과')], [['가', 32, 13 + 21], ['가', 20, 12 + 10], ['나', 12, 12]]);
  assert.deepEqual(['가', '나', '다'].map((g) => sum('서울과학기술대학교', (u) => u.group === g)), [350, 293 + 127, 88]);
  assert.deepEqual([at('서울과학기술대학교', '인공지능응용학과'), at('서울과학기술대학교', '시각디자인학과 (실기)')], [['다', 18, 34], ['나', 30, 31]]);
  assert.deepEqual(at('광주교육대학교', '초등교육과'), ['나', 53, 57]);
  assert.deepEqual([at('상지대학교', '한의예과(A형)'), at('상지대학교', '한의예과(B형)')], [['다', 15, 15], ['다', 9, 9]]);
});
