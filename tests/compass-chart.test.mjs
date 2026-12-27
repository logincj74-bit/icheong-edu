import test from 'node:test';
import assert from 'node:assert/strict';
import { gaugeSpot, subjectFloor, weakestSubject } from '../compass-chart.js';

// 가상 값만 쓴다. 입결 수치는 넣지 않는다.
test('gaugeSpot: 가운데는 작년 합격선, 벗어나면 끝에 둔다', () => {
  assert.equal(gaugeSpot(0, 12, 336).x, 180);
  assert.equal(gaugeSpot(0, 12, 336).over, 0);
  assert.equal(gaugeSpot(14, 12, 336).over, 1);
  assert.equal(gaugeSpot(-14, 12, 336).over, -1);
  assert.equal(gaugeSpot(14, 12, 336).x, gaugeSpot(10, 12, 336).x);
});

test('subjectFloor: 가장 낮은 값 아래 10 단위에서 시작한다', () => {
  assert.equal(subjectFloor([['국어', 92, 90], ['수학', 71, 80]]), 60);
  assert.equal(subjectFloor([['국어', 99, 98]]), 90);
});

test('weakestSubject: 가장 많이 모자란 과목을 찾고, 모두 넘으면 -1', () => {
  assert.equal(weakestSubject([['국어', 92, 90], ['수학', 71, 80], ['탐구', 85, 84]]), 1);
  assert.equal(weakestSubject([['국어', 92, 90], ['수학', 88, 80]]), -1);
  assert.equal(weakestSubject([['국어', 90, 90]]), -1);
});
