// 정시 비교 도표 (SVG). 숫자는 모두 넣은 성적과 발표된 작년 결과에서 온 값이고, 도표에서 새로 만들지 않는다.
// 색을 빼고 인쇄해도 구별되게 모양(원·세로선)과 글자를 함께 쓴다.
const NS = 'http://www.w3.org/2000/svg';
const node = (tag, attrs = {}, text) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text != null) n.textContent = text;
  return n;
};
const INK = '#17302e'; const SOFT = '#52606b'; const MINE = '#17695c';
const svg = (w, h, label) => node('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': label, class: 'compass-chart' });

const LIMIT = 10;
// 작년 합격선과의 차이(백분위)를 자 위의 자리로 바꾼다. 자를 벗어나면 끝에 두고 화살표로 알린다.
export function gaugeSpot(diff, left, width) {
  const held = Math.max(-LIMIT, Math.min(LIMIT, diff));
  return { x: left + ((held + LIMIT) / (2 * LIMIT)) * width, over: diff > LIMIT ? 1 : diff < -LIMIT ? -1 : 0 };
}
const ZONES = [['낮음', -LIMIT, -2, '#f7d5d5'], ['비슷', -2, 1, '#fbe7b2'], ['조금 높음', 1, 4, '#cfe3f8'], ['여유', 4, LIMIT, '#cdead8']];

// rows: [{ title, value, diff, unsure }] diff가 없으면 점을 그리지 않는다.
export function gaugeChart(rows) {
  const W = 360; const L = 12; const w = W - 2 * L; const top = 22; const each = 52; const H = top + rows.length * each + 20;
  const say = rows.map((r) => `${r.title}: ${r.diff == null ? '견줄 자료 없음' : `${r.unsure ? '참고만, ' : ''}${r.value}`}`).join('. ');
  const g = svg(W, H, `작년 합격선에서 얼마나 떨어져 있는지. ${say}`);
  const at = (v) => gaugeSpot(v, L, w).x;
  for (const [name, a, b] of ZONES) g.append(node('text', { x: (at(a) + at(b)) / 2, y: 13, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: SOFT }, name));
  rows.forEach((r, i) => {
    const y = top + i * each;
    g.append(node('text', { x: L, y: y + 14, 'font-size': 13, 'font-weight': 700, fill: INK }, r.title.length > 20 ? `${r.title.slice(0, 19)}…` : r.title));
    g.append(node('text', { x: W - L, y: y + 14, 'text-anchor': 'end', 'font-size': 13, 'font-weight': r.diff == null ? 400 : 800, fill: r.diff == null ? SOFT : INK }, r.diff == null ? '견줄 자료 없음' : r.value));
    for (const [, a, b, color] of ZONES) g.append(node('rect', { x: at(a) + 1, y: y + 24, width: at(b) - at(a) - 2, height: 12, rx: 3, fill: color }));
    if (r.diff == null) return;
    const { x, over } = gaugeSpot(r.diff, L, w); const cy = y + 30;
    if (over) g.append(node('path', { d: `M${x + over * 11} ${cy}l${-over * 9} -8v16z`, fill: r.unsure ? '#fff' : MINE, stroke: MINE, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    else g.append(node('circle', { cx: x, cy, r: 9, fill: '#fff' }), node('circle', { cx: x, cy, r: 6.5, fill: r.unsure ? '#fff' : MINE, stroke: MINE, 'stroke-width': 2.5 }));
  });
  // 가운데 세로선이 작년 합격선이다. 점 뒤에 깔리도록 앞쪽에 넣는다.
  const mid = at(0); const end = top + rows.length * each - 10;
  const line = node('path', { d: rows.map((_, i) => `M${mid} ${top + i * each + 20}v20`).join(''), stroke: INK, 'stroke-width': 2 });
  const firstDot = g.querySelector('circle, path');
  if (firstDot) g.insertBefore(line, firstDot); else g.append(line);
  g.append(node('text', { x: mid, y: end + 16, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: INK }, '▲ 작년 합격선'));
  return g;
}

// 과목별 백분위 눈금은 가장 낮은 값보다 조금 아래(10 단위)에서 시작해 100에서 끝난다.
export const subjectFloor = (rows) => Math.max(0, Math.floor((Math.min(...rows.flatMap((r) => [r[1], r[2]])) - 5) / 10) * 10);

// rows: [[과목, 내 백분위, 작년 70% 합격선 백분위], …]
export function subjectChart(rows) {
  const W = 260; const L = 42; const w = 128; const each = 30; const top = 22; const H = top + rows.length * each + 16;
  const low = subjectFloor(rows); const at = (v) => L + ((v - low) / (100 - low)) * w;
  const g = svg(W, H, `과목별 백분위, 나와 작년 합격선. ${rows.map(([n, a, b]) => `${n} ${a}, 작년 ${b}`).join('. ')}`);
  g.append(node('circle', { cx: L + 5, cy: 9, r: 5, fill: MINE }), node('text', { x: L + 14, y: 13, 'font-size': 11, fill: SOFT }, '나'),
    node('path', { d: `M${L + 40} 3v12`, stroke: INK, 'stroke-width': 3 }), node('text', { x: L + 47, y: 13, 'font-size': 11, fill: SOFT }, '작년 합격선'));
  rows.forEach(([name, mine, cut], i) => {
    const cy = top + i * each + 15;
    g.append(node('text', { x: 0, y: cy + 4, 'font-size': 13, 'font-weight': 700, fill: INK }, name),
      node('path', { d: `M${L} ${cy}h${w}`, stroke: '#dbe3e1', 'stroke-width': 2 }),
      node('path', { d: `M${at(mine)} ${cy}H${at(cut)}`, stroke: '#8fa39f', 'stroke-width': 4 }),
      node('path', { d: `M${at(cut)} ${cy - 8}v16`, stroke: INK, 'stroke-width': 3 }),
      node('circle', { cx: at(mine), cy, r: 7.5, fill: '#fff' }), node('circle', { cx: at(mine), cy, r: 6, fill: MINE }));
    const v = node('text', { x: W, y: cy + 4, 'text-anchor': 'end', 'font-size': 13, fill: SOFT });
    v.append(node('tspan', { 'font-weight': 800, fill: INK }, mine), node('tspan', {}, ` / ${cut}`));
    g.append(v);
  });
  g.append(node('text', { x: L, y: H - 3, 'text-anchor': 'middle', 'font-size': 10, fill: SOFT }, low), node('text', { x: L + w, y: H - 3, 'text-anchor': 'middle', 'font-size': 10, fill: SOFT }, 100));
  return g;
}
