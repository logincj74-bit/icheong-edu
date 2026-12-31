// 전형 카드에 쓰는 글. 원문 내용은 바꾸지 않고, 쪽 번호 메모처럼 뜻이 없는 꼬리표만 떼고 줄을 나눈다.
const NONE = /^(없음|미적용|해당 없음)(\((\d+쪽 표기 외 전형|\d+쪽 표|[가-힣]+캠퍼스, \d+쪽|정시|수능최저학력기준 미적용)\))?$/;
const pageNote = (t) => t.replace(/\s*\((원문 )?\d+쪽\)$/, '');
// 괄호 안의 ';'에서는 나누지 않는다.
export function splitLines(text) {
  const out = []; let depth = 0, line = '';
  for (const ch of String(text || '')) {
    if (ch === '(' || ch === '[') depth += 1;
    if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    if (ch === ';' && !depth) { out.push(line); line = ''; } else line += ch;
  }
  return [...out, line].map((x) => x.trim()).filter(Boolean);
}
export function minimumLines(text) {
  const t = String(text ?? '').trim();
  if (!t) return ['미확인'];
  return NONE.test(t) ? ['없음'] : splitLines(t).map(pageNote);
}
// 정시는 수능으로 뽑아 대부분 수능최저가 없다. 비었거나 없다고 적힌 정시는 줄을 만들지 않고, 조건을 실제로 거는 정시만 보여 준다.
export function showsMinimum(row) {
  if (row.round !== 'jeongsi') return true;
  const t = String(row.csat_minimum ?? '').trim();
  return Boolean(t) && !NONE.test(t) && !/^(없음|미적용|해당 ?없음|수능 ?최저학력 ?기준을 적용하지 않음)(?!.*등급)/.test(t);
}
export function methodLines(text) {
  const t = String(text ?? '').trim();
  if (!t) return ['미확인'];
  const single = t.indexOf('[') === t.lastIndexOf('[') ? t.replace(/^\[(일괄합산|일괄선발|일괄사정|일괄|단계별)\]\s*/, '') : t;
  return splitLines(single || t);
}
