import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPERAMENTS, TOPICS, TYPES, parseBody, seam, sectionsOf, shortTitle, temperamentOf, vocabulary } from '../mbti-text.js';
import { ACADEMY, columns, lead } from '../mbti-report.js';

test('16유형은 네 기질에 넷씩 들어간다', () => {
  assert.equal(new Set(TYPES).size, 16); for (const t of TEMPERAMENTS) assert.equal(TYPES.filter((x) => temperamentOf(x) === t).length, 4, t);
  assert.deepEqual(['ISTJ', 'ESFP', 'INFJ', 'ENTP', 'XXXX', ''].map(temperamentOf), ['SJ', 'SP', 'NF', 'NT', '', '']);
});
test('소제목과 표와 문단을 나누고 기호를 남기지 않는다', () => {
  const out = parseBody('### 1-2. 가상 제목\n\n첫 줄\n둘째 줄\n\n| 시기 | 할 일 |\n| --- | :---: |\n| 고1 | 국어,<br>수학 |\n| 고2 | 복습 |\n마지막 **강조**');
  assert.deepEqual(out, [{ type: 'heading', text: '가상 제목' }, { type: 'text', text: '첫 줄\n둘째 줄' }, { type: 'table', header: ['시기', '할 일'], rows: [['고1', '국어, 수학'], ['고2', '복습']] }, { type: 'text', text: '마지막 강조' }]);
});
test('표가 아닌 세로줄과 꺾쇠는 글자 그대로 둔다', () => {
  assert.deepEqual(parseBody('| 표가 아님 |\n<script>x</script>'), [{ type: 'text', text: '| 표가 아님 |\n<script>x</script>' }]); assert.deepEqual(parseBody(null), []);
  assert.deepEqual(parseBody('| 가 | 나 |\n|---|---|\n| 하나 |')[0].rows, [['하나', '']]);
});
test('폭 때문에 끊긴 줄은 이어 읽게 하고 글자는 그대로 둔다', () => {
  const words = vocabulary([{ body: '학업 성취도가 높다. 미적분Ⅰ 공부' }]);
  assert.deepEqual([['낮은 학업 성', '취도가 있다'], ['쉽게 상처가 되어 방', '어적 태도'], ['다음 단계', '다.'], ['객관적', '근거를'], ['비교 →', '관련 개념'], ['다시 풀 수', '있습니다']].map(([a, b]) => seam(a, b, words)), ['', '', '', ' ', ' ', ' ']);
  const long = '가상의 긴 설명을 이어서 적어 한 줄의 폭을 가득 채우기 위해 만든 문장이며 학업 성';
  assert.ok(long.length >= 46); assert.deepEqual(parseBody(`${long}\n취도가 낮은 경우입니다.`, words), [{ type: 'text', text: `${long}취도가 낮은 경우입니다.` }]);
  for (const next of ['확률: 표본공간과 사건을 정리합니다.', '2. 다음 항목은 따로 적습니다.', '핵심 질문']) assert.ok(!parseBody(`${long}\n${next}`, words).map((x) => x.text).join('\n').includes(long + next.slice(0, 2)), next);
  assert.equal(parseBody('짧은 줄\n다음 줄')[0].text, '짧은 줄\n다음 줄'); assert.equal(parseBody(`${long}입니다.\n새 문장입니다.`)[0].text, `${long}입니다.\n새 문장입니다.`);
  assert.equal(parseBody('| 가 |\n| --- |\n| 미적<br>분Ⅰ<br>복습 |', words)[0].rows[0][0], '미적분Ⅰ\n복습');
  const squeeze = (t) => t.replace(/\s/g, ''); assert.equal(squeeze(parseBody(`${long}\n취도가 낮은 경우입니다.\n끝`, words)[0].text), squeeze(`${long}취도가 낮은 경우입니다.끝`));
});
test('번호가 붙은 줄은 따로 떨어진다', () => { assert.deepEqual(parseBody('1. 하나\n설명\n2. 둘').map((x) => x.text), ['1. 하나\n설명', '2. 둘']); });
test('주제별로 원문의 항목만 고르고 원장 상담 가이드는 내지 않는다', () => {
  const record = { kind: 'type', content: { sections: Array.from({ length: 12 }, (_, i) => ({ id: String(i + 1), title: `항목${i + 1} (가상)`, body: 'x' })) } };
  const ids = (id) => sectionsOf(record, TOPICS.find((t) => t.id === id)).map((s) => s.id).join();
  assert.deepEqual(['type', 'subjects', 'plan', 'student', 'child'].map(ids), ['1,2,3,4,5,6,7,8,9,10,11', '5,6,7,8,9', '4', '10', '11']);
  assert.equal(sectionsOf({ ...record, kind: 'parent' }).length, 12); assert.equal(shortTitle('항목1 (가상)'), '항목1'); assert.equal(shortTitle('(가상)'), '(가상)');
});
test('원장 화면에서 직접 쓴 형식도 보인다', () => {
  const record = { kind: 'type', content: { body: '본문', overview: [{ title: '개요', body: '가' }], coaching: ['나'], subjects: { 국어: '다' } } };
  assert.deepEqual(sectionsOf(record, TOPICS[0]).map((s) => `${s.title}:${s.body}`), ['내용:본문', '개요:가', '학습코칭:나', '국어:다']); assert.deepEqual(sectionsOf(record, TOPICS[1]).map((s) => s.title), ['국어']);
});
test('출력물: 앞말만 굵게, 칸 너비는 전체를 채운다, 학원 연락처', () => {
  assert.deepEqual(lead('① 가상말: 설명'), ['① ', '가상말:', ' 설명']); assert.deepEqual(lead('1. 제목'), ['1. ', '', '제목']); assert.deepEqual(lead('그냥 문장입니다.'), ['', '', '그냥 문장입니다.']);
  const w = columns([['가', '나'], ['짧다', '아주 긴 설명이 들어가는 칸입니다 아주 길어요'], ['다']], 100); assert.ok(Math.abs(w[0] + w[1] - 100) < 1e-6 && w[1] > w[0] && w[0] > 10);
  assert.equal(ACADEMY.address, '전주시 완산구 우전로 334, 2층 (기전여고 사거리)'); assert.equal(ACADEMY.instagram, '@cheongla_edu');
});
