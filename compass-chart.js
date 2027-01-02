// 정시 비교 도표 (SVG). 숫자는 모두 넣은 성적과 발표된 작년 결과에서 온 값이고, 도표에서 새로 만들지 않는다.
// 색을 빼고 인쇄해도 구별되게 모양(원·세로선·무늬)과 글자를 함께 쓴다. 합격 확률은 그리지 않는다.
const NS = 'http://www.w3.org/2000/svg';
const node = (tag, attrs = {}, text) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text != null) n.textContent = text;
  return n;
};
const INK = '#17302e'; const SOFT = '#46545f'; const MINE = '#0f5f50'; const WARN = '#b3261e';
const svg = (w, h, label) => node('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': label, class: 'compass-chart' });

const LIMIT = 10;
// 작년 합격선과의 차이(백분위)를 자 위의 자리로 바꾼다. 자를 벗어나면 끝에 두고 화살표로 알린다.
export function gaugeSpot(diff, left, width) {
  const held = Math.max(-LIMIT, Math.min(LIMIT, diff));
  return { x: left + ((held + LIMIT) / (2 * LIMIT)) * width, over: diff > LIMIT ? 1 : diff < -LIMIT ? -1 : 0 };
}
// 구간마다 색과 무늬를 함께 써서 흑백 인쇄에서도 구별된다. 무늬는 빗금 방향·간격이 다르다.
const ZONES = [
  ['낮음', -LIMIT, -2, '#f3caca', 'zone-low'],
  ['비슷', -2, 1, '#f7e3a1', 'zone-near'],
  ['조금 높음', 1, 4, '#c3dcf5', 'zone-high'],
  ['여유', 4, LIMIT, '#bfe3cf', 'zone-room'],
];
const pattern = (id, deg, color, gap) => {
  const p = node('pattern', { id, width: gap, height: gap, patternUnits: 'userSpaceOnUse', patternTransform: `rotate(${deg})` });
  p.append(node('path', { d: `M0 0v${gap}`, stroke: color, 'stroke-width': 1.6, opacity: 0.55 }));
  return p;
};
let made = 0;
const zoneDefs = (key) => {
  const defs = node('defs');
  defs.append(pattern(`${key}-zone-low`, 45, '#a33b3b', 5), pattern(`${key}-zone-near`, 0, '#9a7b1e', 7),
    pattern(`${key}-zone-high`, -45, '#3b6ea3', 6), pattern(`${key}-zone-room`, 90, '#2e7d5b', 8));
  return defs;
};

// rows: [{ title, value, diff, unsure }] diff가 없으면 점을 그리지 않는다.
export function gaugeChart(rows) {
  const W = 360; const L = 12; const w = W - 2 * L; const top = 40; const each = 62; const H = top + rows.length * each + 34;
  const say = rows.map((r) => `${r.title}: ${r.diff == null ? '견줄 자료 없음' : `${r.unsure ? '참고만, ' : ''}${r.value}`}`).join('. ');
  const g = svg(W, H, `작년 합격선에서 얼마나 떨어져 있는지. 가운데 세로선이 작년 합격선이고 점이 내 위치입니다. ${say}`);
  const key = `chart${made += 1}`; // 무늬 id가 도표마다 달라야 숨은 도표의 무늬를 빌려 쓰지 않는다
  g.append(zoneDefs(key));
  const at = (v) => gaugeSpot(v, L, w).x;
  g.append(node('text', { x: L, y: 15, 'font-size': 12.5, 'font-weight': 700, fill: SOFT }, '● 내 위치   ┃ 작년 합격선'));
  for (const [name, a, b] of ZONES) {
    g.append(node('text', { x: (at(a) + at(b)) / 2, y: 33, 'text-anchor': 'middle', 'font-size': 12.5, 'font-weight': 800, fill: INK }, name));
  }
  rows.forEach((r, i) => {
    const y = top + i * each;
    g.append(node('text', { x: L, y: y + 16, 'font-size': 14.5, 'font-weight': 800, fill: INK }, r.title.length > 18 ? `${r.title.slice(0, 17)}…` : r.title));
    const label = r.diff == null ? '견줄 자료 없음' : `${r.value}${r.unsure ? ' (참고만)' : ''}`;
    g.append(node('text', { x: W - L, y: y + 16, 'text-anchor': 'end', 'font-size': 14, 'font-weight': r.diff == null ? 600 : 800, fill: r.diff == null ? SOFT : INK }, label));
    for (const [, a, b, color, pat] of ZONES) {
      g.append(node('rect', { x: at(a) + 1, y: y + 26, width: at(b) - at(a) - 2, height: 16, rx: 4, fill: color }),
        node('rect', { x: at(a) + 1, y: y + 26, width: at(b) - at(a) - 2, height: 16, rx: 4, fill: `url(#${key}-${pat})` }));
    }
    if (r.diff == null) {
      g.append(node('text', { x: W / 2, y: y + 39, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: SOFT }, '견줄 자료 없음'));
      return;
    }
    const { x, over } = gaugeSpot(r.diff, L, w); const cy = y + 34;
    if (over) g.append(node('path', { d: `M${x + over * 10} ${cy}l${-over * 11} -10v20z`, fill: r.unsure ? '#fff' : MINE, stroke: MINE, 'stroke-width': 2.5, 'stroke-linejoin': 'round' }));
    else g.append(node('circle', { cx: x, cy, r: 11, fill: '#fff' }), node('circle', { cx: x, cy, r: 8, fill: r.unsure ? '#fff' : MINE, stroke: MINE, 'stroke-width': 3 }));
  });
  // 가운데 세로선이 작년 합격선이다. 점 뒤에 깔리도록 앞쪽에 넣는다.
  const mid = at(0); const end = top + rows.length * each - 12;
  const line = node('path', { d: rows.map((_, i) => `M${mid} ${top + i * each + 22}v24`).join(''), stroke: INK, 'stroke-width': 2.5 });
  const firstDot = g.querySelector(':scope > circle, :scope > path');
  if (firstDot) g.insertBefore(line, firstDot); else g.append(line);
  for (const v of [-10, -5, 0, 5, 10]) {
    g.append(node('text', { x: at(v), y: end + 15, 'text-anchor': 'middle', 'font-size': 11, fill: SOFT }, v > 0 ? `+${v}` : `${v}`));
  }
  g.append(node('text', { x: mid, y: end + 30, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 800, fill: INK }, '▲ 작년 합격선 (0)'));
  return g;
}

// 과목별 백분위 눈금은 가장 낮은 값보다 조금 아래(10 단위)에서 시작해 100에서 끝난다.
export const subjectFloor = (rows) => Math.max(0, Math.floor((Math.min(...rows.flatMap((r) => [r[1], r[2]])) - 5) / 10) * 10);

// 작년 합격선보다 가장 많이 모자란 과목의 자리. 모두 넘었으면 -1.
export function weakestSubject(rows) {
  let at = -1; let gap = 0;
  rows.forEach(([, mine, cut], i) => { if (mine - cut < gap) { gap = mine - cut; at = i; } });
  return at;
}

// rows: [[과목, 내 백분위, 작년 70% 합격선 백분위], …]
export function subjectChart(rows) {
  const W = 360; const L = 52; const w = 190; const each = 42; const top = 30; const H = top + rows.length * each + 22;
  const low = subjectFloor(rows); const at = (v) => L + ((v - low) / (100 - low)) * w;
  const weak = weakestSubject(rows);
  const say = rows.map(([n, a, b], i) => `${n} 나 ${a}, 작년 합격선 ${b}${i === weak ? ', 가장 모자란 과목' : ''}`).join('. ');
  const g = svg(W, H, `과목별 백분위, 나와 작년 합격선. ${say}`);
  g.append(node('circle', { cx: L + 6, cy: 11, r: 6, fill: MINE }), node('text', { x: L + 17, y: 15, 'font-size': 12.5, 'font-weight': 700, fill: INK }, '나'),
    node('path', { d: `M${L + 52} 3v16`, stroke: INK, 'stroke-width': 3.5 }), node('text', { x: L + 60, y: 15, 'font-size': 12.5, 'font-weight': 700, fill: INK }, '작년 합격선'),
    node('text', { x: W - 2, y: 15, 'text-anchor': 'end', 'font-size': 11.5, fill: SOFT }, '괄호는 차이'));
  rows.forEach(([name, mine, cut], i) => {
    const cy = top + i * each + 16; const isWeak = i === weak; const gap = mine - cut;
    if (isWeak) g.append(node('rect', { x: 0, y: cy - 19, width: W, height: 38, rx: 8, fill: '#fdf0ef', stroke: WARN, 'stroke-width': 1.5, 'stroke-dasharray': '5 3' }));
    g.append(node('text', { x: 4, y: isWeak ? cy : cy + 5, 'font-size': 14.5, 'font-weight': 800, fill: isWeak ? WARN : INK }, name),
      node('path', { d: `M${L} ${cy}h${w}`, stroke: '#dbe3e1', 'stroke-width': 2.5 }),
      node('path', { d: `M${at(mine)} ${cy}H${at(cut)}`, stroke: isWeak ? WARN : '#8fa39f', 'stroke-width': isWeak ? 7 : 4.5, 'stroke-linecap': 'round' }),
      node('path', { d: `M${at(cut)} ${cy - 10}v20`, stroke: INK, 'stroke-width': 3.5 }),
      node('circle', { cx: at(mine), cy, r: 9, fill: '#fff' }), node('circle', { cx: at(mine), cy, r: 7, fill: isWeak ? WARN : MINE }));
    const v = node('text', { x: W - 2, y: cy + 5, 'text-anchor': 'end', 'font-size': 14, fill: SOFT });
    v.append(node('tspan', { 'font-weight': 800, fill: INK }, mine), node('tspan', {}, ` / ${cut}`),
      node('tspan', { 'font-weight': 800, fill: gap < 0 ? WARN : MINE }, ` (${gap > 0 ? '+' : ''}${Math.round(gap * 10) / 10})`));
    g.append(v);
    if (isWeak) g.append(node('text', { x: 4, y: cy + 15, 'font-size': 10.5, 'font-weight': 800, fill: WARN }, '▼ 가장 모자람'));
  });
  g.append(node('text', { x: L, y: H - 4, 'text-anchor': 'middle', 'font-size': 11, fill: SOFT }, low),
    node('text', { x: L + w, y: H - 4, 'text-anchor': 'middle', 'font-size': 11, fill: SOFT }, 100));
  return g;
}

// 과목별 합격선을 발표하지 않은 대학: 총점은 작년 합격선과 견주고, 과목은 내가 얻은 점수만 그린다.
// parts: [[과목, 내 점수, 만점], …]
// mean: 총점 대신 평균 백분위를 견준다.
export function scoreChart({ mine, cut, full, parts, mean = false, line = '작년 합격선' }) {
  const whole = mean ? '평균' : '총점'; const unit = mean ? '' : '점'; const step = mean ? 10 : 100;
  const W = 360; const L = 52; const w = 190; const wide = 160; const each = 36; const first = 116; const H = first + parts.length * each;
  const r1 = (v) => Math.round(v * 10) / 10; const gap = r1(mine - cut); const short = gap < 0;
  const low = Math.max(0, Math.floor((Math.min(mine, cut) - full * 0.1) / step) * step); const at = (v) => L + ((v - low) / (full - low)) * wide;
  const lost = parts.map(([, got, max]) => max - got); const most = short ? lost.indexOf(Math.max(...lost)) : -1;
  const g = svg(W, H, `${whole} 나 ${r1(mine)}, ${line} ${cut}, ${full}${unit} 만점. 과목별 내 ${mean ? '백분위' : '점수'}: ${parts.map(([n, got, max], i) => `${n} ${max}${unit} 중 ${r1(got)}${i === most ? ', 가장 많이 잃은 과목' : ''}`).join('. ')}`);
  const text = (x, y, size, t, more = {}) => node('text', { x, y, 'font-size': size, 'font-weight': 700, fill: INK, ...more }, t);
  g.append(node('circle', { cx: L + 6, cy: 11, r: 6, fill: MINE }), text(L + 17, 15, 12.5, '나'), node('path', { d: `M${L + 52} 3v16`, stroke: INK, 'stroke-width': 3.5 }), text(L + 60, 15, 12.5, line),
    text(W - 2, 15, 11.5, '괄호는 차이', { 'text-anchor': 'end', 'font-weight': 400, fill: SOFT }));
  const color = short ? WARN : MINE;
  g.append(text(4, 49, 14.5, whole, { 'font-weight': 800 }), node('path', { d: `M${L} 44h${wide}`, stroke: '#dbe3e1', 'stroke-width': 2.5 }),
    node('path', { d: `M${at(mine)} 44H${at(cut)}`, stroke: color, 'stroke-width': 7, 'stroke-linecap': 'round' }), node('path', { d: `M${at(cut)} 34v20`, stroke: INK, 'stroke-width': 3.5 }),
    node('circle', { cx: at(mine), cy: 44, r: 9, fill: '#fff' }), node('circle', { cx: at(mine), cy: 44, r: 7, fill: color }),
    text(L, 72, 11, low, { 'text-anchor': 'middle', 'font-weight': 400, fill: SOFT }), text(L + wide, 72, 11, `${full}${unit}`, { 'text-anchor': 'middle', 'font-weight': 400, fill: SOFT }));
  const v = text(W - 2, 49, 13.5, null, { 'text-anchor': 'end', 'font-weight': 400, fill: SOFT });
  v.append(node('tspan', { 'font-weight': 800, fill: INK }, r1(mine)), node('tspan', {}, ` / ${cut}`), node('tspan', { 'font-weight': 800, fill: color }, ` (${gap > 0 ? '+' : ''}${gap})`));
  g.append(v, text(4, 100, 12.5, `과목별 내 ${mean ? '백분위' : '점수'}`, { fill: SOFT }));
  parts.forEach(([name, got, max], i) => {
    const cy = first + i * each + 8; const weak = i === most;
    if (weak) g.append(node('rect', { x: 0, y: cy - 16, width: W, height: 33, rx: 8, fill: '#fdf0ef', stroke: WARN, 'stroke-width': 1.5, 'stroke-dasharray': '5 3' }));
    g.append(text(4, weak ? cy : cy + 5, 14.5, name, { 'font-weight': 800, fill: weak ? WARN : INK }), node('rect', { x: L, y: cy - 6, width: w, height: 12, rx: 4, fill: '#e3eae8' }),
      node('rect', { x: L, y: cy - 6, width: Math.max(0, Math.min(1, got / max)) * w, height: 12, rx: 4, fill: weak ? WARN : MINE }));
    const t = text(W - 2, cy + 5, 13.5, null, { 'text-anchor': 'end', 'font-weight': 400, fill: SOFT });
    t.append(node('tspan', { 'font-weight': 800, fill: INK }, r1(got)), node('tspan', {}, ` / ${max}${unit}`)); g.append(t);
    if (weak) g.append(text(4, cy + 13, 10, '▼ 최저', { 'font-weight': 800, fill: WARN }));
  });
  return g;
}
