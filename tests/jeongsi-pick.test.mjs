import test from 'node:test';
import assert from 'node:assert/strict';
import { UNITS_2027 } from '../compass-final-2027.js';
import { countUnits, pickPlaces, unitsFor } from '../release-jeongsi-pick.js';
import { drawGaps, gapLimit } from '../susi-chart.js';

const names = Object.keys(UNITS_2027);
test('정시: 대학 여러 곳과 학과를 나눠 읽는다', () => {
  const p = pickPlaces(names, '서울대 연세대 경영');
  assert.deepEqual([p.schools, p.field, p.missing], [['서울대학교', '연세대학교'], '경영', []]);
  assert.deepEqual(pickPlaces(names, '없는대 경영').missing, ['없는대']);
});
test('정시: 캠퍼스를 본교와 구분한다', () => {
  assert.deepEqual(pickPlaces(names, '고려대 세종 약대').schools, ['고려대학교 세종캠퍼스']);
  assert.deepEqual(pickPlaces(names, '고려대 세종대 경영').schools, ['고려대학교', '세종대학교']);
  assert.deepEqual(pickPlaces(names, '연세대 미래캠퍼스 의대').schools, ['연세대학교 미래캠퍼스']);
});
test('정시: 지역과 교대를 읽는다', () => {
  const p = pickPlaces(names, '전북 간호'); assert.deepEqual(p.areas, ['전북']);
  const { units } = unitsFor(UNITS_2027, p); assert.ok(units['전북대학교']); assert.ok(!units['충남대학교']);
  const e = pickPlaces(names, '교대'); assert.ok(e.schools.length > 5 && e.schools.every((n) => n.endsWith('교육대학교'))); assert.equal(e.field, '');
  assert.ok(countUnits(unitsFor(UNITS_2027, e).units) >= e.schools.length);
});
test('정시 그래프: 합격선 왼쪽은 낮음, 범위를 넘으면 끝에 화살표', () => {
  const row = (diff) => ({ name: '가상학과', sub: '가군', quota: 10, diff, band: '비슷', unsure: false });
  const groups = [{ name: '가상대', note: '전북', rows: [row(-3), row(0), row(20)] }];
  assert.equal(gapLimit(groups), 10); assert.equal(gapLimit([{ rows: [row(4)] }]), 5);
  for (const width of [320, 800]) {
    const { ops, height } = drawGaps(groups, width); const [a, b, c] = ops.filter((o) => o.t === 'dot' && o.label);
    assert.ok(a.x < b.x && b.x < c.x && c.x <= width); assert.ok(ops.some((o) => o.text === '▶'));
    assert.ok(ops.every((o) => o.y >= 0 && o.y <= height && Number.isFinite(o.x)));
  }
});
