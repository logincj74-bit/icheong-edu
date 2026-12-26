// 합격나침반 입력값을 이 기기에만 남긴다. 서버로 보내지 않고, 계정마다 따로 두며, 로그아웃하면 지운다.
const PREFIX = 'edu-compass:1:';
const fieldsOf = (box) => [...box.querySelectorAll('input,select')];
const isCheck = (i) => i.type === 'checkbox';
export const readFields = (box) => fieldsOf(box).map((i) => (isCheck(i) ? i.checked : i.value));
export function writeFields(box, values) {
  const fields = fieldsOf(box);
  // 화면이 바뀌어 칸 수가 달라졌으면 엉뚱한 칸에 넣지 않고 버린다.
  if (!Array.isArray(values) || values.length !== fields.length) return false;
  fields.forEach((i, n) => { if (isCheck(i)) i.checked = values[n] === true; else i.value = String(values[n] ?? ''); });
  return true;
}
// 로그아웃하면서 화면이 닫힐 때 마지막 칸이 다시 저장되지 않게, 다음에 화면을 만들 때까지 저장을 멈춘다.
let closed = false;
export function clearKept(store = globalThis.localStorage) {
  closed = true;
  try { for (const key of Object.keys(store)) if (key.startsWith(PREFIX)) store.removeItem(key); } catch { /* 저장소를 못 쓰는 브라우저 */ }
}

// read()는 저장할 값, write(값)는 되살리기, reset()은 처음 상태로 되돌리기
export function keepInputs({ user, name, box, read, write, reset, store = globalThis.localStorage }) {
  closed = false;
  const key = `${PREFIX}${user}:${name}`;
  const save = () => { if (!user || closed) return; try { store.setItem(key, JSON.stringify(read())); } catch { /* 저장 공간이 없으면 화면 입력만 쓴다 */ } };
  try {
    const old = user && JSON.parse(store.getItem(key) || 'null');
    if (old) write(old);
  } catch { reset(); }
  box.addEventListener('input', save);
  box.addEventListener('change', save);
  const clear = document.createElement('button');
  clear.type = 'button'; clear.className = 'compass-clear'; clear.textContent = '입력 지우고 새로 쓰기';
  clear.addEventListener('click', () => {
    if (!confirm('넣은 성적을 모두 지울까요?')) return;
    reset();
    try { store.removeItem(key); } catch { /* 지울 것이 없음 */ }
  });
  return { save, clear };
}
