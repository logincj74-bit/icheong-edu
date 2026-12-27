import assert from 'node:assert/strict';
import { calculateCompass } from '../compass-engine.js';
import { COMPASS_RULES_2027, COMPASS_UNITS_2027, LAST_YEAR_RULES } from '../compass-rules-2027.js';
import { compareUnit } from '../compass-find.js';

// 가상 데이터만 사용한다.
const scores = {
  korean: { percentile: 90, standard: 130, maxStandard: 140 },
  math: { percentile: 92, standard: 135, maxStandard: 145, type: 'calculus' },
  english: { grade: 1 }, history: { grade: 1 },
  inquiry: [
    { type: 'science', subject: '물리학Ⅱ', percentile: 90, standard: 68 },
    { type: 'science', subject: '화학Ⅰ', percentile: 88, standard: 66 },
  ],
};
const rule = (u, t) => COMPASS_RULES_2027.find((r) => r.university === u && r.track === t);

// 홍익대: 2026·2027 같은 방식이라 작년 환산점수와 견줄 수 있다.
const hongik = rule('홍익대학교', 'sNat');
const hongikCalc = calculateCompass(scores, hongik);
assert.equal(hongikCalc.status, 'ok');
const hongikRow = { unit: '컴퓨터공학과', final_cut_70: hongikCalc.rawTotal - 2, note: '' };
assert.equal(compareUnit(scores, hongik, hongikCalc, hongikRow)?.how, 'same');

// 국민대: 작년 방식으로 다시 계산해 작년 합격선과 견준다.
const kookmin = rule('국민대학교', 'hum');
const kookminCalc = calculateCompass(scores, kookmin);
const past = calculateCompass(scores, LAST_YEAR_RULES['국민대학교'].hum);
assert.equal(past.status, 'ok');
assert.notEqual(Math.round(past.rawTotal), Math.round(kookminCalc.rawTotal));
const kookminRow = { unit: '법학부', final_cut_70: past.rawTotal - 5, note: '' };
assert.equal(compareUnit(scores, kookmin, kookminCalc, kookminRow)?.how, 'old');
assert.equal(calculateCompass(scores, LAST_YEAR_RULES['국민대학교'].natural).status, 'ok');

// 단국대 천안 의약계열: 모집단위가 있고, 최고 표준점수를 넣으면 계산된다.
const medUnits = COMPASS_UNITS_2027['단국대학교'].filter((u) => u.track === 'cMed');
assert.deepEqual(medUnits.map((u) => u.unit), ['의예과 (천안)', '치의예과 (천안)', '약학과 (천안)']);
const med = calculateCompass(scores, rule('단국대학교', 'cMed'));
assert.equal(med.status, 'ok');
const noMax = structuredClone(scores); delete noMax.korean.maxStandard;
assert.equal(calculateCompass(noMax, rule('단국대학교', 'cMed')).status, 'hold');

console.log('compass-connect-fix: 4 checks passed');
