import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HIDDEN_UNIVERSITIES, MEDICAL_ONLY, inScope, programInScope, scopedUnits } from '../compass-scope.js';
import { UNITS_2027 } from '../compass-final-2027.js';
import { COMPASS_UNITS } from '../compass-rules.js';

test('원장 대상이 아닌 5곳만 숨기고 자료는 그대로 둔다', () => {
  assert.deepEqual(HIDDEN_UNIVERSITIES, ['상명대학교', '명지대학교', '광운대학교', '경기대학교', '성신여자대학교']);
  for (const all of [UNITS_2027, COMPASS_UNITS]) {
    const shown = scopedUnits(all); const gone = Object.keys(all).filter((n) => !shown[n]);
    assert.deepEqual(gone.filter((n) => !HIDDEN_UNIVERSITIES.includes(n)), []);
    for (const name of HIDDEN_UNIVERSITIES) assert.equal(shown[name], undefined);
    for (const name of Object.keys(shown)) if (!MEDICAL_ONLY[name]) assert.equal(shown[name], all[name]);
  }
  for (const name of HIDDEN_UNIVERSITIES) assert.ok(UNITS_2027[name].length, name);
  assert.equal(Object.keys(scopedUnits(UNITS_2027)).length, Object.keys(UNITS_2027).length - 5);
});
test('원장이 남기기로 한 3곳은 보인다', () => {
  for (const name of ['서울과학기술대학교', '한국항공대학교', '한국기술교육대학교']) { assert.ok(inScope(name)); assert.ok(scopedUnits(UNITS_2027)[name].length); }
});
test('화면은 숨김을 거친 목록만 쓴다', () => {
  for (const file of ['release-compass.js', 'release-find.js']) {
    const code = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.match(code, /const COMPASS_UNITS = scopedUnits\(ALL_UNITS\); const UNITS_2027 = scopedUnits\(ALL_UNITS_2027\);/);
    assert.equal((code.match(/ALL_UNITS\b/g) || []).length, 2); assert.equal((code.match(/ALL_UNITS_2027\b/g) || []).length, 2);
  }
});
test('6곳은 의대·약대·한의대·수의대만 보이고 나머지 자료는 남아 있다', () => {
  const shown = scopedUnits(UNITS_2027); const names = (k) => shown[k].map((u) => u.unit);
  assert.deepEqual(names('연세대학교 미래캠퍼스'), ['의예과']);
  assert.deepEqual(names('동국대학교(WISE)'), ['한의예과(유형Ⅰ)', '한의예과(유형Ⅱ)', '의예과']);
  assert.deepEqual(names('제주대학교'), ['의예과', '수의예과', '약학과']);
  assert.deepEqual(names('고려대학교 세종캠퍼스'), ['약학과']);
  assert.deepEqual(names('건국대학교 글로컬캠퍼스'), ['의예과']);
  assert.deepEqual(names('동덕여자대학교'), ['약학과']);
  for (const name of Object.keys(MEDICAL_ONLY)) assert.ok(UNITS_2027[name].length > 15, name);
  const next = scopedUnits(COMPASS_UNITS);
  assert.deepEqual(next.제주대학교.map((u) => u.unit), ['의예과', '수의예과', '약학과']); assert.deepEqual(next.동덕여자대학교.map((u) => u.unit), ['약학과']);
});
test('수시 전형도 캠퍼스를 보고 가린다', () => {
  const ok = (university, campus, unit) => programInScope({ university, campus, unit });
  assert.deepEqual([ok('연세대학교', '미래', '간호학과'), ok('연세대학교', '미래', '의예과'), ok('연세대학교', '서울', '간호학과')], [false, true, true]);
  assert.deepEqual([ok('고려대학교', '세종', '첨단융합신약학과'), ok('고려대학교', '세종', '약학과'), ok('고려대학교', '서울', '경영대학'), ok('고려대학교', null, '경영대학')], [false, true, true, true]);
  assert.deepEqual([ok('건국대학교', '글로컬', '의예과'), ok('건국대학교', '서울', '경영학과')], [true, true]);
  assert.deepEqual([ok('제주대학교', null, '경영학과'), ok('제주대학교', '본교', '수의예과'), ok('동국대학교', '서울', '경영학과'), ok('상명대학교', '', '간호학과')], [false, true, true, false]);
});
