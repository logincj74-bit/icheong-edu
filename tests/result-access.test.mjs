import test from 'node:test';
import assert from 'node:assert/strict';
import { PASSES, windowsText } from '../release-access.js';

test('이용권마다 볼 수 있는 상담 기간이 정해져 있다', () => {
  assert.deepEqual(PASSES.map((p) => [p[0], p[2]]), [['susi', [1]], ['jeongsi', [2]], ['both', [1, 2]]]);
});
test('날짜가 정해진 상담 기간만 적는다', () => {
  assert.equal(windowsText([{ label: '수시', starts_on: '2027-07-01', ends_on: '2027-09-10' }, { label: '정시', starts_on: null, ends_on: null }]), '수시 2027. 7. 1.~2027. 9. 10.');
});
