// 작년 결과에 이름이 다르게 적힌 모집단위. 점수와 합격선은 모두 가상이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COMPASS_RULES_2027, COMPASS_UNITS_2027 } from '../compass-rules-2027.js';
import { findPlaces, lastYearRow } from '../compass-find.js';
import { compareLines, withRo } from '../compass-combo.js';

const row = (university, unit, over = {}) => ({ university, unit, campus: null, program_name: '수능(일반전형)', csat_group: null, result_year: 2026, round: 'jeongsi', state: 'published', final_cut_70: 900, score_basis: '최종등록자 수능 환산점수', note: '백분위 평균 70% 88.5', ...over });
const sci = (subject) => ({ name: subject, subject, type: 'science', percentile: 90, standard: 63, maxStandard: 72 });
const scores = { korean: { percentile: 90, standard: 127, maxStandard: 147 }, math: { type: 'calculus', percentile: 90, standard: 128, maxStandard: 139 }, english: { grade: 2 }, history: { grade: 2 }, inquiry: [sci('생명과학Ⅰ'), sci('지구과학Ⅰ')] };
const unitOf = (u, name) => COMPASS_UNITS_2027[u].find((x) => x.unit === name);

test('통합선발과 괄호 표기만 다른 학과는 작년 결과를 찾는다', () => {
  const ewha = [row('이화여자대학교', '인문계열'), row('이화여자대학교', '자연계열')];
  assert.equal(lastYearRow(ewha, '이화여자대학교', unitOf('이화여자대학교', '계열별 통합선발(인문)')).unit, '인문계열');
  assert.equal(lastYearRow(ewha, '이화여자대학교', unitOf('이화여자대학교', '계열별 통합선발(자연)')).unit, '자연계열');
  const cau = [row('중앙대학교', '경영학부(글로벌금융)', { campus: '서울' }), row('중앙대학교', '경영학부', { campus: '서울' })];
  assert.equal(lastYearRow(cau, '중앙대학교', unitOf('중앙대학교', '경영학부 글로벌금융')).unit, '경영학부(글로벌금융)');
});

const name = '상지대학교'; const all = '백분위 70% 국어 KO 수학 90 탐구1 과탐 90 탐구2 과탐 90 평균백분위 90 한국사등급 2 영어등급 2';
const sangji = (form, korean, cut) => row(name, '한의예과', { program_name: `수능(정시-수능일반, 한의대${form})`, csat_group: 'da', final_cut_70: cut, note: all.replace('KO', korean) });
const units = { [name]: [unitOf(name, '한의예과(A형)'), unitOf(name, '한의예과(B형)')] };
test('상지대 한의예과는 전형 이름의 A·B로 나눈다', () => {
  const rows = [sangji('A', 90, 920), sangji('B', 90, 920)];
  for (const u of units[name]) assert.match(lastYearRow(rows, name, u).program_name, new RegExp(`한의대${u.unit.at(-3)}`));
  const { found } = findPlaces(scores, COMPASS_RULES_2027, units, rows);
  assert.deepEqual(found.map((x) => [x.how, x.diff]), [['area', 0], ['area', 0]]);
});
test('과목 값이 총점과 맞지 않으면 과목 도표 없이 발표 총점과 참고만으로 견준다', () => {
  const [item] = findPlaces(scores, COMPASS_RULES_2027, { [name]: [units[name][0]] }, [sangji('A', 9, 950)]).found;
  assert.equal(item.how, 'score'); assert.equal(item.cut, 950); assert.equal(item.subjects, undefined); assert.ok(item.diff < 0);
});
test('대구교대는 탐구 종류가 적히지 않은 작년 과목별 합격선도 읽고, 재작년으로 대신하지 않는다', () => {
  const dnue = '대구교육대학교'; const note = '수시 이월 1명; 백분위 70% 국어 80 수학 75 탐구1 72 탐구2 71 영어등급 3';
  const now = row(dnue, '초등교육과', { csat_group: 'na', final_cut_70: 800, note });
  const [item] = findPlaces(scores, COMPASS_RULES_2027, { [dnue]: COMPASS_UNITS_2027[dnue] }, [now, { ...now, result_year: 2025 }]).found;
  assert.equal(item.how, 'area'); assert.equal(item.older, undefined); assert.ok(item.diff > 0);
  assert.deepEqual([item.subjects.korean, item.subjects.math, item.subjects.inquiry.map((x) => x[1]), item.subjects.english], [80, 75, [72, 71], 3]);
  const other = row('진주교육대학교', '초등교육과', { csat_group: 'na', note });
  assert.notEqual(findPlaces(scores, COMPASS_RULES_2027, { 진주교육대학교: COMPASS_UNITS_2027.진주교육대학교 }, [other]).found[0]?.how, 'area');
});

const unitsOf = (school) => ({ [school]: COMPASS_UNITS_2027[school] });
const placed = (school, name, rows) => findPlaces(scores, COMPASS_RULES_2027, unitsOf(school), rows).found.find((x) => x.unit === name);

test('이름만 바뀐 학과는 작년 이름의 결과와 그대로 견준다', () => {
  const item = placed('건국대학교', '생명과학과', [row('건국대학교', '생명과학특성학과', { final_cut_70: 600 })]);
  assert.equal(item.row.unit, '생명과학특성학과'); assert.equal(item.broad, undefined); assert.equal(item.how, 'same');
});

test('나뉜 학과는 작년 모집단위 이름을 밝히고 참고만 견준다', () => {
  const item = placed('건국대학교', '동물자원과학과', [row('건국대학교', '동물자원·식품과학·유통학부', { final_cut_70: 600 })]);
  assert.equal(item.broad, '동물자원·식품과학·유통학부');
  const [line] = compareLines(item); assert.match(line.text, /유통학부로 뽑음/); assert.equal(line.sure, false);
});

test('합쳐진 학과는 작년 합격선이 가장 높은 곳과 견주고, 하나라도 없으면 견주지 않는다', () => {
  const low = row('건국대학교', '시스템생명공학과', { final_cut_70: 590 }); const high = row('건국대학교', '융합생명공학과', { final_cut_70: 610 });
  const item = placed('건국대학교', '생명공학부', [low, high]);
  assert.equal(Number(item.cut), 610); assert.equal(item.joined.length, 2);
  const [line] = compareLines(item); assert.match(line.text, /^참고만 · 작년 2개 모집단위에서 이어짐 · 그중 합격선이 가장 높은 융합생명공학과와 비교$/); assert.equal(line.sure, false);
  assert.equal(placed('건국대학교', '생명공학부', [low]), undefined);
  assert.equal(placed('건국대학교', '생명공학부', [low, { ...high, final_cut_70: null }]), undefined);
});

test('조사는 받침에 맞춘다', () => {
  assert.deepEqual(['공학계열', '첨단에너지대학', '공학부', '학과(야간)'].map((x) => withRo(x)), ['공학계열로', '첨단에너지대학으로', '공학부로', '학과(야간)으로']);
});

test('적어 둔 이름은 모두 2027 모집단위에 실제로 있다', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../compass-find.js', import.meta.url), 'utf8');
  for (const block of ['BROAD', 'JOINED']) {
    const map = new Function(`return ${source.match(new RegExp(`const ${block} = (\\{[\\s\\S]*?\\n\\});`))[1]}`)();
    for (const [school, list] of Object.entries(map)) {
      const names = new Set((COMPASS_UNITS_2027[school] || []).map((u) => u.unit));
      for (const name of block === 'BROAD' ? Object.values(list).flat() : Object.keys(list)) assert.ok(names.has(name), `${school} ${name}`);
    }
  }
});

test('합격자가 적어 평균만 발표한 학과는 그 평균과 참고만 견준다', () => {
  const chungbuk = row('충북대학교', '약학과', { final_cut_70: null, score_basis: '수능 환산점수 평균(최종등록자, 1000점 만점)', note: '충원 칸 = 예비순위(대학 발표값); 수능 환산점수(최종등록자) 평균 970.5' });
  const item = placed('충북대학교', '약학과', [chungbuk]);
  assert.equal(item.cut, 970.5); assert.equal(item.kind, '평균'); assert.equal(item.lowest, undefined);
  assert.ok(compareLines(item).some((x) => !x.sure && /3명 이하라 작년 평균과 비교/.test(x.text)));
  const gnu = row('경상국립대학교', '일어교육과', { final_cut_70: null, score_basis: null, note: '원문 지표: 수능 환산점수 평균 800.5 · 수능등급 평균 3.5' });
  const other = placed('경상국립대학교', '일어교육과', [gnu]);
  assert.equal(other.how, 'score'); assert.equal(other.cut, 800.5);
  // 다른 대학이나 성적이 없는 줄에는 쓰지 않는다
  assert.equal(placed('충북대학교', '약학과', [{ ...chungbuk, score_basis: null }]), undefined);
  assert.equal(placed('경상국립대학교', '일어교육과', [{ ...gnu, note: '성적 미공개' }]), undefined);
});
