// 수시 상담 그래프: 전형마다 대학이 발표한 작년 합격선과 학생 내신을 한 막대에 놓는다.
// 그림을 선·점·글자 목록(ops)으로 만들어 화면·출력은 SVG로, PDF는 캔버스로 똑같이 그린다. 새 숫자를 만들지 않고 합격 확률도 그리지 않는다.
const INK = '#17302e'; const SOFT = '#52606b'; const NAVY = '#142b3b'; const GREEN = '#2d6b5d'; const GRID = '#e1e7e6'; const RULE = '#b9c6c4';
const GOOD = '#cfe6dc'; const BAD = '#f3d9d0'; const SOSO = '#f3ead2'; const GOOD_EDGE = '#3f8f77'; const BAD_EDGE = '#c4664a';
// 글자 너비 어림: 한글은 크기의 0.92배, 나머지는 0.56배
const wide = (t, size) => [...String(t)].reduce((n, c) => n + (/[ㄱ-힣]/.test(c) ? 0.92 : 0.56), 0) * size;
export const cutText = (t, size, room) => { let s = String(t); if (wide(s, size) <= room) return s; while (s.length > 1 && wide(`${s}…`, size) > room) s = s.slice(0, -1); return `${s.trim()}…`; };

/** 눈금: 합격선과 학생 내신이 모두 들어가는 등급 구간 */
export function gradeAxis(groups, grade) {
  const all = groups.flatMap((g) => g.rows.flatMap((r) => r.years.flatMap((y) => y.cuts))).concat(grade.low, grade.high);
  let from = Math.max(1, Math.floor(Math.min(...all))); let to = Math.min(9, Math.ceil(Math.max(...all)));
  while (to - from < 2) { if (to < 9) to += 1; else from -= 1; }
  return { from, to };
}
/** 한 쪽에 들어갈 만큼 대학 단위로 나눈다. 한 대학이 길면 그 안에서 나눈다. */
export function chunkGroups(groups, limit) {
  const out = [[]]; let used = 0;
  for (const g of groups) for (let i = 0; i < g.rows.length; i += limit) {
    const rows = g.rows.slice(i, i + limit); if (used && used + rows.length + 1 > limit) { out.push([]); used = 0; }
    out.at(-1).push({ ...g, rows }); used += rows.length + 1;
  }
  return out;
}

// 줄마다 막대 하나: 굵은 세로선이 작년 합격선, 초록은 그보다 좋은 성적, 붉은색은 부족한 성적이다. 그 위에 학생 내신을 올려 어느 쪽인지 바로 보인다.
export function verdict(row, grade) {
  if (row.side === 'over') return grade.exact ? ['확인 필요', '합격선이 여러 개예요'] : ['아직 알 수 없음', '석차를 넣으면 알 수 있어요'];
  const good = row.side === 'in'; const words = good ? '합격선보다 좋음' : '합격선에 부족';
  return row.gap ? [row.gap, row.gap === '합격선과 같음' ? '' : words] : [words, good ? '가장 낮게 잡아도 좋아요' : '가장 높게 잡아도 부족해요'];
}
export function drawCuts(groups, grade, width, axis = gradeAxis(groups, grade)) {
  const ops = []; const big = width >= 560; const put = (t, o) => ops.push({ t, ...o });
  const text = (x, y, s, size, o = {}) => put('text', { x, y, text: s, size, weight: 400, color: INK, align: 'left', ...o });
  const left = big ? Math.round(width * 0.27) : 8; const right = big ? width - Math.round(width * 0.26) : width - 8;
  const at = (g) => left + ((g - axis.from) / (axis.to - axis.from)) * (right - left);
  const same = grade.high - grade.low < 0.005; const mine = same ? `학생 ${grade.low}` : `학생 ${grade.low}~${grade.high} 사이`;
  // 막대 위아래에 붙는 글자가 그림 밖으로 나가지 않게 한다.
  const near = (x, y, s, size, o) => { const half = wide(s, size) / 2; text(Math.max(left + half - 6, Math.min(right - half + 6, x)), y, s, size, { ...o, align: 'middle' }); };
  let lx = 0; let ly = 13; const key = (draw, label) => { const w = 18 + wide(label, 11.5) + 16; if (lx && lx + w > width) { lx = 0; ly += 19; } draw(lx + 6, ly - 4); text(lx + 17, ly, label, 11.5, { color: SOFT }); lx += w; };
  const box = (color) => (x, y) => put('rect', { x: x - 6, y: y - 6, w: 13, h: 12, r: 2, color });
  key((x, y) => put('rect', { x: x - 1.5, y: y - 7, w: 3, h: 14, color: INK }), '작년 합격선'); key(box(GOOD), '합격선보다 좋은 성적'); key(box(BAD), '합격선에 부족한 성적');
  key((x, y) => (same ? put('dot', { x, y, r: 5, color: NAVY }) : put('rect', { x: x - 6, y: y - 3, w: 13, h: 6, r: 3, color: NAVY })), '학생 내신');
  let y = ly + 26;
  for (let g = axis.from; g <= axis.to; g += 1) text(at(g), y, `${g}등급`, 11, { color: SOFT, align: g === axis.from ? 'left' : g === axis.to ? 'right' : 'middle' });
  y += 8; const rowH = big ? 66 : 102;
  for (const g of groups) {
    y += big ? 24 : 26; text(0, y, g.name, 13.5, { weight: 700, color: NAVY }); text(wide(g.name, 13.5) + 8, y, g.note || '', 11.5, { color: SOFT }); y += 8;
    put('rect', { x: 0, y, w: width, h: 1, color: RULE });
    for (const r of g.rows) {
      const last = r.years[0]; const lo = Math.min(...last.cuts); const hi = Math.max(...last.cuts); const value = lo === hi ? `${lo}` : `${lo}~${hi}`;
      const [say, more] = verdict(r, grade); const tone = { in: GOOD_EDGE, out: BAD_EDGE }[r.side] || '#9aa5a9'; const sub = [r.quota == null ? '모집 인원 원문 확인' : `${r.quota}명 모집`, r.sub].filter(Boolean).join(' · ');
      const ty = big ? y + 25 : y + 61; const th = 14; const cy = ty + th / 2; const cx = right + 16;
      if (big) {
        text(0, cy - 3, cutText(r.name, 13, left - 20), 13, { weight: 600 }); text(0, cy + 13, cutText(sub, 10.5, left - 20), 10.5, { color: SOFT });
        put('rect', { x: cx, y: cy - 13, w: 10, h: 10, r: 2, color: tone }); text(cx + 15, cy - 3, say, 13, { weight: 700 }); text(cx, cy + 13, more, 10.5, { color: SOFT });
      } else {
        const w = wide(say, 13); put('rect', { x: width - w - 15, y: y + 10, w: 10, h: 10, r: 2, color: tone }); text(width, y + 20, say, 13, { weight: 700, align: 'right' }); text(0, y + 20, cutText(r.name, 13, width - w - 26), 13, { weight: 600 });
        text(0, y + 36, cutText(sub, 11, width), 11, { color: SOFT });
      }
      put('rect', { x: left, y: ty, w: right - left, h: th, color: '#e3e7e8' }); put('rect', { x: left, y: ty, w: at(lo) - left, h: th, color: GOOD }); put('rect', { x: at(hi), y: ty, w: right - at(hi), h: th, color: BAD });
      for (let t = axis.from + 1; t < axis.to; t += 1) put('rect', { x: at(t) - 0.5, y: ty, w: 1, h: th, color: '#ffffff' });
      if (same) put('dot', { x: at(grade.low), y: cy, r: 6, color: NAVY, label: mine }); else put('rect', { x: at(grade.low), y: cy - 3, w: at(grade.high) - at(grade.low), h: 6, r: 3, color: NAVY });
      for (const c of new Set(last.cuts)) put('rect', { x: at(c) - 1.5, y: ty - 5, w: 3, h: th + 10, color: INK });
      const older = r.years.slice(1).map((v) => `${v.year}년 ${[...new Set(v.cuts)].join('·')}`).join(', ');
      near((at(lo) + at(hi)) / 2, ty - 9, `${last.year}년 합격선 ${value}${older ? ` (${older})` : ''}`, 11, { weight: 600 });
      near((at(grade.low) + at(grade.high)) / 2, ty + th + 15, mine, 11, { color: NAVY });
      y += rowH; put('rect', { x: 0, y: y - 0.5, w: width, h: 0.5, color: GRID });
    }
  }
  return { width, height: Math.ceil(y + 6), ops };
}

// 정시: 가운데 세로선이 작년 합격선, 점이 내 위치다. 대학마다 만점이 달라 백분위 차이로 맞춘다.
export const gapLimit = (groups) => (Math.max(...groups.flatMap((g) => g.rows.map((r) => Math.abs(r.diff)))) <= 5 ? 5 : 10);
export function drawGaps(groups, width, limit = gapLimit(groups)) {
  const ops = []; const big = width >= 560; const put = (t, o) => ops.push({ t, ...o });
  const text = (x, y, s, size, o = {}) => put('text', { x, y, text: s, size, weight: 400, color: INK, align: 'left', ...o });
  const left = big ? Math.round(width * 0.36) : 10; const right = big ? width - Math.round(width * 0.27) : width - 10;
  const at = (v) => left + ((Math.max(-limit, Math.min(limit, v)) + limit) / (2 * limit)) * (right - left);
  const gapX = right + 16; const barX = right + 80; const barW = width - barX - 36; const most = Math.max(1, ...groups.flatMap((g) => g.rows.map((r) => r.quota || 0)));
  let lx = 0; let ly = 13; const key = (draw, label) => { const w = 18 + wide(label, 11.5) + 16; if (lx && lx + w > width) { lx = 0; ly += 19; } draw(lx + 6, ly - 4); text(lx + 17, ly, label, 11.5, { color: SOFT }); lx += w; };
  key((x, y) => put('dot', { x, y, r: 5, color: NAVY }), '내 위치');
  if (groups.some((g) => g.rows.some((r) => r.unsure))) key((x, y) => put('dot', { x, y, r: 4, color: NAVY, hollow: true }), '참고만');
  key((x, y) => put('rect', { x: x - 1, y: y - 7, w: 2, h: 14, color: INK }), '작년 합격선'); for (const [color, name] of [[GOOD, '합격선보다 높음'], [SOSO, '비슷'], [BAD, '낮음']]) key((x, y) => put('rect', { x: x - 6, y: y - 6, w: 13, h: 12, r: 2, color }), name);
  let y = ly + 26; const marks = [-limit, -limit / 2, 0, limit / 2, limit]; const signed = (v) => (v > 0 ? `+${v}` : `${v}`.replace('-', '−'));
  for (const m of marks) text(at(m), y, m ? signed(m) : '합격선', 11, { color: m ? SOFT : INK, weight: m ? 400 : 700, align: 'middle' });
  if (big) { text(gapX, y, '차이', 11, { color: SOFT }); text(barX, y, '모집 인원', 11, { color: SOFT }); }
  y += 8; const back = ops.length; const areas = []; const rowH = big ? 37 : 69;
  for (const g of groups) {
    y += big ? 24 : 26; text(0, y, g.name, 13.5, { weight: 700, color: NAVY }); text(wide(g.name, 13.5) + 8, y, g.note || '', 11.5, { color: SOFT }); y += 8;
    put('rect', { x: 0, y, w: width, h: 1, color: RULE }); if (big) areas.push([y + 1, y + 1 + g.rows.length * rowH]);
    for (const r of g.rows) {
      const cy = big ? y + rowH / 2 : y + 53; const value = signed(r.diff);
      if (big) {
        text(0, cy - 2, cutText(r.name, 12.5, left - 26), 12.5, { weight: 600 }); text(0, cy + 13, cutText(r.sub, 10.5, left - 26), 10.5, { color: SOFT });
        text(gapX, cy - 1, value, 13, { weight: 700 }); text(gapX, cy + 13, r.band, 10.5, { color: SOFT });
        if (r.quota) { const w = Math.max(3, (r.quota / most) * barW); put('rect', { x: barX, y: cy - 5, w, h: 10, r: 3, color: '#8fb8ab' }); text(barX + w + 5, cy + 4, `${r.quota}명`, 11); } else text(barX, cy + 4, r.closed ? '모집 없음' : '요강 확인', 10.5, { color: SOFT });
      } else {
        text(width, y + 19, value, 14, { weight: 700, align: 'right' }); text(0, y + 19, cutText(r.name, 13, width - wide(value, 14) - 14), 13, { weight: 600 });
        text(width, y + 35, r.band, 11, { color: SOFT, align: 'right' }); text(0, y + 35, cutText([r.quota ? `모집 ${r.quota}명` : r.closed ? '올해 모집 없음' : '', r.sub].filter(Boolean).join(' · '), 11, width - wide(r.band, 11) - 14), 11, { color: SOFT });
        areas.push([cy - 11, cy + 11]);
      }
      put('rect', { x: left, y: cy - 0.5, w: right - left, h: 1, color: RULE });
      const x0 = at(0); const x1 = at(r.diff); const over = Math.abs(r.diff) > limit;
      if (Math.abs(x1 - x0) > 1) put('rect', { x: Math.min(x0, x1), y: cy - 2, w: Math.abs(x1 - x0), h: 4, color: r.diff < 0 ? '#d3a08f' : '#7fb5a3' });
      put('dot', { x: x1, y: cy, r: r.unsure ? 4.5 : 5.5, color: NAVY, hollow: r.unsure, label: `${g.name} ${r.name} ${value}` });
      if (over) text(x1 + (r.diff < 0 ? 9 : -9), cy - 5, r.diff < 0 ? '◀' : '▶', 9, { color: SOFT, align: r.diff < 0 ? 'left' : 'right' });
      y += rowH; put('rect', { x: 0, y: y - 0.5, w: width, h: 0.5, color: GRID });
    }
  }
  const under = [];
  for (const [a, b] of areas) {
    for (const [from, to, color] of [[-limit, -2, BAD], [-2, 1, SOSO], [1, limit, GOOD]]) under.push({ t: 'rect', x: at(from), y: a, w: at(to) - at(from), h: b - a, color });
    for (const m of marks) under.push({ t: 'rect', x: at(m) - (m ? 0.5 : 1), y: a, w: m ? 1 : 2, h: b - a, color: m ? GRID : INK });
  }
  ops.splice(back, 0, ...under);
  return { width, height: Math.ceil(y + 6), ops };
}

/** 그래프 상자: 화면에서는 너비에 맞춰 다시 그리고, 종이와 PDF에는 쪽으로 나눈 그림을 쓴다. */
export function chartBox(title, { groups, draw, label, note, perPage = 17 }) {
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
  const box = el('section', null, 'susi-chart'); const screen = el('div', null, 'susi-chart-screen'); const paper = el('div', null, 'susi-chart-paper'); let drawn = 0;
  const fit = () => { const w = Math.round(Math.min(940, Math.max(290, screen.clientWidth || Math.min(innerWidth, 1040) - 90))); if (Math.abs(w - drawn) < 12) return; drawn = w; screen.replaceChildren(toSvg(draw(groups, w), label)); };
  fit(); if (globalThis.ResizeObserver) new ResizeObserver(() => { if (screen.clientWidth) fit(); }).observe(screen);
  paper.drawings = chunkGroups(groups, perPage).map((g) => draw(g, 640)); paper.append(...paper.drawings.map((d) => toSvg(d, label)));
  box.append(el('h4', title), screen, paper, el('small', note)); return box;
}

const NS = 'http://www.w3.org/2000/svg';
export function toSvg({ width, height, ops }, label) {
  const make = (tag, attrs, content) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); if (content != null) n.textContent = content; return n; };
  const svg = make('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': label });
  for (const o of ops) {
    if (o.t === 'rect') svg.append(make('rect', { x: o.x, y: o.y, width: o.w, height: o.h, rx: o.r || 0, fill: o.color }));
    else if (o.t === 'text') svg.append(make('text', { x: o.x, y: o.y, 'font-size': o.size, 'font-weight': o.weight, fill: o.color, 'text-anchor': { left: 'start', right: 'end' }[o.align] || 'middle' }, o.text));
    else { const c = make('circle', { cx: o.x, cy: o.y, r: o.r, fill: o.hollow ? '#fff' : o.color, stroke: o.hollow ? o.color : '#fff', 'stroke-width': 2 }); if (o.label) c.append(make('title', {}, o.label)); svg.append(c); }
  }
  return svg;
}
/** PDF 쪽 캔버스에 같은 그림을 그린다. */
export function toCanvas(ctx, { ops }, x, y, scale, family) {
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  for (const o of ops) {
    ctx.fillStyle = o.color;
    if (o.t === 'rect') ctx.fillRect(o.x, o.y, o.w, o.h);
    else if (o.t === 'text') { ctx.font = `${o.weight} ${o.size}px ${family}`; ctx.textAlign = o.align === 'middle' ? 'center' : o.align; ctx.fillText(o.text, o.x, o.y); }
    else { ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fillStyle = o.hollow ? '#fff' : o.color; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = o.hollow ? o.color : '#fff'; ctx.stroke(); }
  }
  ctx.restore();
}
