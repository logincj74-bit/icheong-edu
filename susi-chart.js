// 수시 상담 그래프: 학생 내신이 놓이는 구간 위에 대학이 발표한 작년 합격선을 전형마다 찍는다.
// 그림을 선·점·글자 목록(ops)으로 만들어 화면·출력은 SVG로, PDF는 캔버스로 똑같이 그린다. 새 숫자를 만들지 않고 합격 확률도 그리지 않는다.
const INK = '#17302e'; const SOFT = '#52606b'; const NAVY = '#142b3b'; const GREEN = '#2d6b5d'; const GRID = '#e1e7e6'; const RULE = '#b9c6c4'; const WASH = '#d8ebe3';
const SIDE = { in: '안쪽', over: '걸침', out: '바깥쪽' };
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

export function drawCuts(groups, grade, width, axis = gradeAxis(groups, grade)) {
  const ops = []; const big = width >= 560; const put = (t, o) => ops.push({ t, ...o });
  const text = (x, y, s, size, o = {}) => put('text', { x, y, text: s, size, weight: 400, color: INK, align: 'left', ...o });
  const left = big ? Math.round(width * 0.3) : 6; const right = big ? width - Math.round(width * 0.27) : width - 6;
  const at = (g) => left + ((g - axis.from) / (axis.to - axis.from)) * (right - left);
  const cutX = right + 14; const barX = right + 78; const barW = width - barX - 36; const most = Math.max(1, ...groups.flatMap((g) => g.rows.map((r) => r.quota || 0)));
  // 범례
  const years = [...new Set(groups.flatMap((g) => g.rows.flatMap((r) => r.years.map((y) => y.year))))].sort((a, b) => b - a); const newest = years[0];
  let lx = 0; let ly = 13; const key = (draw, label) => { const w = 18 + wide(label, 11.5) + 16; if (lx && lx + w > width) { lx = 0; ly += 19; } draw(lx + 6, ly - 4); text(lx + 17, ly, label, 11.5, { color: SOFT }); lx += w; };
  key((x, y) => put('dot', { x, y, r: 5, color: NAVY }), `${newest} 합격선`);
  if (years.length > 1) key((x, y) => put('dot', { x, y, r: 4, color: NAVY, hollow: true }), '그 전 해');
  const same = grade.high - grade.low < 0.005; const mine = same ? `${grade.low}` : `${grade.low} ~ ${grade.high}`;
  key((x, y) => (same ? put('rect', { x: x - 1, y: y - 7, w: 2.5, h: 14, color: GREEN }) : put('rect', { x: x - 6, y: y - 6, w: 13, h: 12, r: 2, color: WASH })), `학생 내신 ${mine}`);
  // 눈금
  let y = ly + 26; const top = y + 8;
  for (let g = axis.from; g <= axis.to; g += 1) text(at(g), y, `${g}등급`, 11, { color: SOFT, align: g === axis.from && !big ? 'left' : g === axis.to ? 'right' : 'middle' });
  if (big) { text(cutX, y, '합격선', 11, { color: SOFT }); text(barX, y, '모집 인원', 11, { color: SOFT }); }
  y = top; const back = ops.length; const areas = [];
  const rowH = big ? 37 : 69;
  for (const g of groups) {
    y += big ? 24 : 26; text(0, y, g.name, 13.5, { weight: 700, color: NAVY }); text(wide(g.name, 13.5) + 8, y, g.note || '', 11.5, { color: SOFT }); y += 8;
    put('rect', { x: 0, y, w: width, h: 1, color: RULE }); const start = y + 1; if (big) areas.push([start, start + g.rows.length * rowH]);
    for (const r of g.rows) {
      const cy = big ? y + rowH / 2 : y + 53; const last = r.years[0]; const value = [...new Set([Math.min(...last.cuts), Math.max(...last.cuts)])].join('~'); const side = r.gap || SIDE[r.side] || '';
      if (big) {
        text(0, cy - 2, cutText(r.name, 12.5, left - 26), 12.5, { weight: 600 }); text(0, cy + 13, cutText(r.sub, 10.5, left - 26), 10.5, { color: SOFT });
        text(cutX, cy - 1, value, 13, { weight: 700 }); text(cutX, cy + 13, last.year === newest ? side : `${side} ${last.year}`, 10.5, { color: SOFT });
        if (r.quota != null) { const w = Math.max(3, (r.quota / most) * barW); put('rect', { x: barX, y: cy - 5, w, h: 10, r: 3, color: '#8fb8ab' }); text(barX + w + 5, cy + 4, `${r.quota}명`, 11); } else text(barX, cy + 4, '원문 확인', 10.5, { color: SOFT });
      } else {
        const vw = wide(value, 14); text(width, y + 19, value, 14, { weight: 700, align: 'right' }); text(0, y + 19, cutText(r.name, 13, width - vw - 14), 13, { weight: 600 });
        const tail = `${last.year === newest ? '' : `${last.year}년 `}${side}`; text(width, y + 35, tail, 11, { color: SOFT, align: 'right' });
        text(0, y + 35, cutText([r.quota == null ? '' : `모집 ${r.quota}명`, r.sub].filter(Boolean).join(' · '), 11, width - wide(tail, 11) - 14), 11, { color: SOFT });
      }
      if (!big) areas.push([cy - 11, cy + 11]);
      put('rect', { x: left, y: cy - 0.5, w: right - left, h: 1, color: RULE });
      const old = r.years.slice(1).flatMap((v) => v.cuts.map((c) => ({ c, year: v.year }))); const xs = [...old.map((o) => o.c), ...last.cuts].map(at);
      if (Math.max(...xs) - Math.min(...xs) > 1) put('rect', { x: Math.min(...xs), y: cy - 1.25, w: Math.max(...xs) - Math.min(...xs), h: 2.5, color: '#8296a3' });
      for (const o of old) put('dot', { x: at(o.c), y: cy, r: 4, color: NAVY, hollow: true, label: `${g.name} ${r.name} ${o.year}년 ${o.c}` });
      for (const c of last.cuts) put('dot', { x: at(c), y: cy, r: 5.5, color: NAVY, label: `${g.name} ${r.name} ${last.year}년 ${c}` });
      y += rowH; put('rect', { x: 0, y: y - 0.5, w: width, h: 0.5, color: GRID });
    }
  }
  // 학생 구간과 세로 눈금은 점과 글자 뒤에 깐다.
  const under = [];
  for (const [a, b] of areas) {
    if (!same) under.push({ t: 'rect', x: at(grade.low), y: a, w: at(grade.high) - at(grade.low), h: b - a, color: WASH });
    for (let g = axis.from; g <= axis.to; g += 1) under.push({ t: 'rect', x: at(g) - 0.5, y: a, w: 1, h: b - a, color: GRID });
    if (axis.to - axis.from <= 4) for (let g = axis.from + 0.5; g < axis.to; g += 1) under.push({ t: 'rect', x: at(g) - 0.5, y: a, w: 1, h: b - a, color: '#eef2f1' });
    if (same) under.push({ t: 'rect', x: at(grade.low) - 1.25, y: a, w: 2.5, h: b - a, color: GREEN });
  }
  ops.splice(back, 0, ...under);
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
  key((x, y) => put('rect', { x: x - 1, y: y - 7, w: 2, h: 14, color: INK }), '작년 합격선'); key((x, y) => put('rect', { x: x - 6, y: y - 6, w: 13, h: 12, r: 2, color: WASH }), '비슷한 구간');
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
        if (r.quota) { const w = Math.max(3, (r.quota / most) * barW); put('rect', { x: barX, y: cy - 5, w, h: 10, r: 3, color: '#8fb8ab' }); text(barX + w + 5, cy + 4, `${r.quota}명`, 11); } else text(barX, cy + 4, '요강 확인', 10.5, { color: SOFT });
      } else {
        text(width, y + 19, value, 14, { weight: 700, align: 'right' }); text(0, y + 19, cutText(r.name, 13, width - wide(value, 14) - 14), 13, { weight: 600 });
        text(width, y + 35, r.band, 11, { color: SOFT, align: 'right' }); text(0, y + 35, cutText([r.quota ? `모집 ${r.quota}명` : '', r.sub].filter(Boolean).join(' · '), 11, width - wide(r.band, 11) - 14), 11, { color: SOFT });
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
    under.push({ t: 'rect', x: at(-2), y: a, w: at(1) - at(-2), h: b - a, color: WASH });
    for (const m of marks) under.push({ t: 'rect', x: at(m) - (m ? 0.5 : 1), y: a, w: m ? 1 : 2, h: b - a, color: m ? GRID : INK });
  }
  ops.splice(back, 0, ...under);
  return { width, height: Math.ceil(y + 6), ops };
}

/** 그래프 상자: 화면에서는 너비에 맞춰 다시 그리고, 종이와 PDF에는 쪽으로 나눈 그림을 쓴다. */
export function chartBox(title, { groups, draw, label, note }) {
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
  const box = el('section', null, 'susi-chart'); const screen = el('div', null, 'susi-chart-screen'); const paper = el('div', null, 'susi-chart-paper'); let drawn = 0;
  const fit = () => { const w = Math.round(Math.min(940, Math.max(290, screen.clientWidth || Math.min(innerWidth, 1040) - 90))); if (Math.abs(w - drawn) < 12) return; drawn = w; screen.replaceChildren(toSvg(draw(groups, w), label)); };
  fit(); if (globalThis.ResizeObserver) new ResizeObserver(() => { if (screen.clientWidth) fit(); }).observe(screen);
  paper.drawings = chunkGroups(groups, 17).map((g) => draw(g, 640)); paper.append(...paper.drawings.map((d) => toSvg(d, label)));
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
