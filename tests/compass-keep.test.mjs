import test from 'node:test';
import assert from 'node:assert/strict';
import { clearKept, keepInputs, readFields, writeFields } from '../compass-keep.js';

const boxOf = (...fields) => ({ fields, on: {}, querySelectorAll() { return this.fields; }, addEventListener(n, f) { this.on[n] = f; } });
const text = (value) => ({ type: 'number', value });
const tick = (checked) => ({ type: 'checkbox', checked });
function storage() {
  const s = {};
  for (const [n, f] of Object.entries({ getItem: (k) => (k in s ? s[k] : null), setItem: (k, v) => { s[k] = v; }, removeItem: (k) => { delete s[k]; } })) Object.defineProperty(s, n, { value: f });
  return s;
}
globalThis.document = { createElement: () => ({ addEventListener(_, f) { this.click = f; } }) };
globalThis.confirm = () => true;
const make = (store, user, box) => keepInputs({ user, name: 'find', box, store, read: () => readFields(box), write: (v) => writeFields(box, v), reset: () => writeFields(box, ['', false]) });

test('입력값이 같은 계정에만 되살아나고 지울 수 있다', () => {
  const store = storage(); const first = boxOf(text(''), tick(false));
  make(store, 'a', first); first.fields[0].value = '100'; first.fields[1].checked = true; first.on.input();
  const again = boxOf(text(''), tick(false)); const kept = make(store, 'a', again);
  assert.deepEqual(readFields(again), ['100', true]);
  const other = boxOf(text(''), tick(false)); make(store, 'b', other);
  assert.deepEqual(readFields(other), ['', false]);
  kept.clear.click();
  assert.deepEqual(readFields(again), ['', false]); assert.equal(Object.keys(store).length, 0);
});
test('칸 수가 달라진 옛 값과 깨진 값은 쓰지 않는다', () => {
  assert.equal(writeFields(boxOf(text('1')), ['2', '3']), false);
  const store = storage(); store.setItem('edu-compass:1:a:find', '{깨짐');
  const box = boxOf(text('5'), tick(true)); make(store, 'a', box);
  assert.deepEqual(readFields(box), ['', false]);
});
test('로그아웃하면 지우고, 그 뒤의 입력도 저장하지 않는다', () => {
  const store = storage(); store.setItem('other', '1'); const box = boxOf(text('7'), tick(false));
  make(store, 'a', box); box.on.input(); clearKept(store); box.on.change();
  assert.deepEqual(Object.keys(store), ['other']);
});
