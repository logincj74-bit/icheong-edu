// 상담용 출력물: 표지(청라 로고·학생 이름·학원 연락처)와 본문을 A4 쪽으로 직접 그린다. 인쇄와 PDF가 같은 쪽을 쓴다.
import { jpegPdf } from './release-data.js?v=cmp128';
import { toCanvas } from './susi-chart.js?v=compass90';
import { parseBody, shortTitle, vocabulary } from './mbti-text.js?v=cmp128';

export const ACADEMY = { name: '독학재수학원 청라', address: '전주시 완산구 우전로 334, 2층 (기전여고 사거리)', phones: ['상담 010-8664-2052', '학원 063-255-2052'], instagram: '@cheongla_edu', instagramUrl: 'instagram.com/cheongla_edu' };
const W = 1654; const H = 2339; const mm = W / 210; const pt = mm * 0.3528;
const NAVY = '#142b3b'; const GREEN = '#2d6b5d'; const INK = '#25323a'; const SOFT = '#66757c'; const LINE = '#cfd9d6';
const FONT = '-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Pretendard","Noto Sans KR","Malgun Gothic",sans-serif';
const font = (size, weight = 400) => `${weight} ${(size * pt).toFixed(2)}px ${FONT}`;
const LEFT = 22 * mm; const RIGHT = W - 22 * mm; const TOP = 34 * mm; const BOTTOM = H - 27 * mm;

/** 굵게 쓸 앞말과 나머지를 나눈다: '① 어휘력: 설명' → ['① ', '어휘력:', ' 설명'] */
export function lead(line) {
  const m = line.match(/^((?:[①-⑳]|\d{1,2}[.)]|[·•※-])\s*)?(.*)$/s); const mark = m[1] || ''; const rest = m[2];
  const label = rest.match(/^([^:.,?!]{1,18}:)(\s.*)$/s);
  if (label) return [mark, label[1], label[2]];
  return [mark, '', rest];
}
/** 칸 너비: 가장 긴 글을 기준으로 나누되 좁은 칸도 읽을 만큼 남긴다. */
export function columns(rows, width) {
  const n = Math.max(...rows.map((r) => r.length)); const longest = (i) => Math.max(...rows.map((r) => Math.max(...String(r[i] || '').split('\n').map((x) => x.length))));
  const len = Array.from({ length: n }, (_, i) => Math.min(34, Math.max(6, longest(i)))); const total = len.reduce((a, b) => a + b, 0);
  return len.map((l) => (width * l) / total);
}

// parts가 있는 항목은 이미 나눈 글이라 제목도 그대로 쓴다(수시 상담).
const nameOf = (s) => (s.parts ? s.title : shortTitle(s.title)) || '내용';
function layout(ctx, sections, words) {
  const pages = [[]]; let y = TOP; const put = (op) => pages.at(-1).push(op); const next = () => { pages.push([]); y = TOP; };
  const need = (h) => { if (y + h > BOTTOM && y > TOP) next(); };
  // 낱말 단위로 줄을 나누고, 한 줄보다 긴 낱말만 글자에서 나눈다. runs = [[글, 굵기]…]
  function wrap(runs, size, width) {
    const lines = []; let line = []; let used = 0; const push = () => { while (line.length && line.at(-1).text === ' ') line.pop(); lines.push(line); line = []; used = 0; };
    for (const [text, weight] of runs) for (const token of String(text).split(/(\s+)/).filter(Boolean)) {
      ctx.font = font(size, weight); let t = /^\s+$/.test(token) ? ' ' : token; if (t === ' ' && !line.length) continue;
      let w = ctx.measureText(t).width; if (used + w > width && line.length) { push(); if (t === ' ') continue; }
      while (w > width) { let k = t.length; while (k > 1 && ctx.measureText(t.slice(0, k)).width > width) k -= 1; line.push({ text: t.slice(0, k), x: 0, weight }); push(); t = t.slice(k); w = ctx.measureText(t).width; }
      line.push({ text: t, x: used, weight }); used += w;
    }
    push(); return lines;
  }
  const drawLine = (line, x, at, size, color) => { for (const r of line) if (r.text !== ' ') put({ t: 'text', text: r.text, x: x + r.x, y: at, font: font(size, r.weight), color }); };
  function paragraph(text, { size = 10.3, color = INK, gap = 2.4, width = RIGHT - LEFT, x = LEFT, list = false } = {}) {
    const lh = size * pt * 1.68; let hang = 0;
    text.split('\n').forEach((raw) => {
      const [mark, label, rest] = lead(raw.trim()); if (!mark && !label && !rest) return;
      ctx.font = font(size, 700); const indent = mark ? ctx.measureText(mark.trim()).width + 1.6 * mm : hang;
      // '1. 제목'만 있는 줄은 소항목 제목으로 굵게 쓴다.
      const title = !list && mark && !label && rest.length <= 30 && text.includes('\n') && !/[.?!]$/.test(rest);
      const lines = wrap(label ? [[label, 700], [rest, 400]] : [[rest, title ? 700 : 400]], size, width - indent);
      if (title) need(lh * 2);
      lines.forEach((line, i) => { if (i === 0 && lines.length > 2) need(lh * 2); need(lh); if (i === 0 && mark) put({ t: 'text', text: mark.trim(), x, y: y + size * pt, font: font(size, 700), color: GREEN }); drawLine(line, x + indent, y + size * pt, size, label || title ? INK : color); y += lh; });
      if (mark) hang = indent;
    });
    y += gap * mm;
  }
  function table(part) {
    const size = 9; const lh = size * pt * 1.5; const pad = 1.9 * mm; const cw = columns([part.header, ...part.rows], RIGHT - LEFT);
    const cells = (row, weight) => cw.map((w, i) => String(row[i] || '').split('\n').flatMap((x) => wrap([[x, weight || (i === 0 ? 600 : 400)]], size, w - 2 * pad)));
    const height = (c) => Math.max(...c.map((x) => x.length)) * lh + 2 * pad - lh * 0.2;
    const row = (c, from, h, head) => {
      if (head) put({ t: 'rect', x: LEFT, y, w: RIGHT - LEFT, h, color: NAVY });
      let x = LEFT; c.forEach((lines, i) => { lines.slice(from.a, from.b).forEach((l, k) => drawLine(l, x + pad, y + pad + size * pt + k * lh, size, head ? '#ffffff' : i === 0 ? NAVY : INK)); x += cw[i]; });
      y += h; if (!head) put({ t: 'rect', x: LEFT, y: y - 1, w: RIGHT - LEFT, h: 1.5, color: LINE });
    };
    const head = cells(part.header, 700); const hh = height(head); const all = { a: 0, b: 1e9 }; const drawHead = () => row(head, all, hh, true);
    const first = part.rows[0] ? height(cells(part.rows[0])) : 0; need(hh + Math.min(first, 60 * mm)); drawHead();
    for (const r of part.rows) {
      const c = cells(r); let h = height(c);
      if (y + h > BOTTOM && h < (BOTTOM - TOP) * 0.6) { next(); drawHead(); }
      let a = 0; const total = Math.max(...c.map((x) => x.length));
      while (y + h > BOTTOM) { const k = Math.floor((BOTTOM - y - 2 * pad) / lh); if (k > 0) { row(c, { a, b: a + k }, k * lh + 2 * pad, false); a += k; } next(); drawHead(); h = (total - a) * lh + 2 * pad; }
      row(c, { a, b: 1e9 }, h, false);
    }
    y += 5 * mm;
  }
  const starts = [];
  sections.forEach((s, i) => {
    if (i) { if (y > TOP) y += 8 * mm; if (y > TOP + (BOTTOM - TOP) * 0.72) next(); }
    starts.push(pages.length + 1);
    put({ t: 'text', text: String(i + 1).padStart(2, '0'), x: LEFT, y: y + 11 * pt, font: font(11, 700), color: GREEN }); y += 7 * mm;
    for (const line of wrap([[nameOf(s), 700]], 18, RIGHT - LEFT)) { drawLine(line, LEFT, y + 18 * pt, 18, NAVY); y += 18 * pt * 1.35; }
    y += 1.5 * mm; put({ t: 'rect', x: LEFT, y, w: RIGHT - LEFT, h: 0.5 * mm, color: NAVY }); y += 6.5 * mm;
    for (const part of s.parts || parseBody(s.body, words)) {
      if (part.type === 'table') table(part);
      else if (part.type === 'draw') { const scale = (RIGHT - LEFT) / part.drawing.width; need(part.drawing.height * scale); put({ t: 'draw', drawing: part.drawing, x: LEFT, y, scale }); y += part.drawing.height * scale + 3 * mm; }
      else if (part.type === 'image') { const w = 112 * mm; const h = (w * part.height) / part.width; need(h); put({ t: 'image', image: part.image, x: LEFT, y, w, h }); y += h + 3 * mm; }
      else if (part.type === 'blank') { const h = part.height * mm; need(h); for (const [x, at, w, k] of [[LEFT, y, RIGHT - LEFT, 2], [LEFT, y + h, RIGHT - LEFT, 2], [LEFT, y, 2, h], [RIGHT - 2, y, 2, h]]) put({ t: 'rect', x, y: at, w, h: k, color: LINE }); y += h + 3 * mm; }
      else if (part.type === 'text') paragraph(part.text, { list: part.list });
      else {
        if (y > TOP) y += 2.5 * mm; need(24 * mm);
        const lines = wrap([[part.text, 700]], 12, RIGHT - LEFT - 4 * mm); put({ t: 'rect', x: LEFT, y: y + 0.6 * mm, w: 1 * mm, h: lines.length * 12 * pt * 1.4 - 0.6 * mm, color: GREEN });
        for (const line of lines) { drawLine(line, LEFT + 4 * mm, y + 12 * pt * 1.02, 12, GREEN); y += 12 * pt * 1.4; } y += 2.6 * mm;
      }
    }
  });
  return { pages, starts };
}

const loadLogo = () => new Promise((ok) => { const img = new Image(); img.onload = () => ok(img); img.onerror = () => ok(null); img.src = 'assets/cheongla-print-logo.png?v=1'; });

/** 쪽마다 JPEG 자료 주소를 만든다. onpage로 진행 상황을 알린다. */
export async function reportPages({ heading, lead: big = '', student = '', nameLine = false, sections, words = vocabulary(sections.filter((s) => !s.parts)), closing = '유형은 학습을 돌아보는 참고 자료이며 능력·성적·진로를 단정하지 않습니다.', date = new Date(), onpage = () => {} }) {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; const ctx = canvas.getContext('2d'); const logo = await loadLogo();
  const day = `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일`; const who = student ? `${student} 학생` : '';
  const { pages, starts } = layout(ctx, sections, words); const out = [];
  const text = (t, x, y, size, weight, color, align = 'left') => { ctx.font = font(size, weight); ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(t, x, y); ctx.textAlign = 'left'; };
  const bar = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  const fit = (t, size, weight, width) => { let s = size; for (ctx.font = font(s, weight); ctx.measureText(t).width > width && s > 9; ctx.font = font(s, weight)) s -= 0.5; return s; };
  const done = async () => { out.push(canvas.toDataURL('image/jpeg', 0.92)); onpage(out.length, pages.length + 1); await new Promise((r) => { setTimeout(r); }); };
  const clear = () => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); };

  // 표지
  clear(); bar(0, 0, W, 4 * mm, NAVY); bar(0, 4 * mm, W, 1 * mm, GREEN);
  if (logo) { const w = 33 * mm; ctx.drawImage(logo, LEFT, 22 * mm, w, (w * logo.height) / logo.width); } else text('청라 CHEONGLA', LEFT, 40 * mm, 22, 700, NAVY);
  let y = 104 * mm;
  if (big) { text(big, LEFT - 0.6 * mm, y, 54, 800, NAVY); y += 14 * mm; }
  text(heading, LEFT, y, fit(heading, 24, 700, RIGHT - LEFT), 700, big ? GREEN : NAVY); y += 9 * mm; bar(LEFT, y, 18 * mm, 1 * mm, GREEN); y += 14 * mm;
  if (who) { text(who, LEFT, y, fit(who, 20, 700, RIGHT - LEFT), 700, NAVY); y += 9 * mm; }
  else if (nameLine) { text('학생 이름', LEFT, y, 12, 600, SOFT); bar(LEFT + 24 * mm, y + 1.5 * mm, 60 * mm, 0.3 * mm, NAVY); y += 10 * mm; }
  text(day, LEFT, y, 11, 400, SOFT);
  const listed = sections.slice(0, 11); let ly = H - 58 * mm - listed.length * 6.6 * mm;
  text('담은 내용', LEFT, ly, 10, 700, GREEN); ly += 7 * mm;
  listed.forEach((s, i) => { const name = nameOf(s); text(String(i + 1).padStart(2, '0'), LEFT, ly, 10, 700, SOFT); text(name, LEFT + 9 * mm, ly, fit(name, 10.5, 400, 130 * mm), 400, INK); text(`${starts[i]}쪽`, RIGHT, ly, 10, 400, SOFT, 'right'); ly += 6.6 * mm; });
  const fy = H - 40 * mm; bar(LEFT, fy, RIGHT - LEFT, 0.35 * mm, NAVY);
  text(ACADEMY.name, LEFT, fy + 9 * mm, 13, 700, NAVY); text(ACADEMY.address, LEFT, fy + 15.5 * mm, 10, 400, INK);
  text(ACADEMY.phones.join('   ·   '), LEFT, fy + 21.5 * mm, 10, 600, INK);
  text('Instagram', RIGHT, fy + 9 * mm, 9, 700, GREEN, 'right'); text(ACADEMY.instagram, RIGHT, fy + 15.5 * mm, 11, 700, NAVY, 'right'); text(ACADEMY.instagramUrl, RIGHT, fy + 21.5 * mm, 9.5, 400, SOFT, 'right');
  await done();

  const running = [big, heading].filter(Boolean).join(' ');
  for (let i = 0; i < pages.length; i += 1) {
    clear(); text(running, LEFT, 20 * mm, 9, 600, SOFT); if (who) text(who, RIGHT, 20 * mm, fit(who, 9, 700, 70 * mm), 700, NAVY, 'right'); bar(LEFT, 23.5 * mm, RIGHT - LEFT, 0.25 * mm, LINE);
    for (const op of pages[i]) if (op.t === 'rect') bar(op.x, op.y, op.w, op.h, op.color); else if (op.t === 'image') ctx.drawImage(op.image, op.x, op.y, op.w, op.h); else if (op.t === 'draw') toCanvas(ctx, op.drawing, op.x, op.y, op.scale, FONT); else { ctx.font = op.font; ctx.fillStyle = op.color; ctx.fillText(op.text, op.x, op.y); }
    bar(LEFT, H - 19 * mm, RIGHT - LEFT, 0.25 * mm, LINE); text(`${ACADEMY.name}   063-255-2052   ${ACADEMY.instagram}`, LEFT, H - 13.5 * mm, 8.5, 400, SOFT); text(`${i + 2} / ${pages.length + 1}`, RIGHT, H - 13.5 * mm, 9, 700, NAVY, 'right');
    if (i === pages.length - 1) text(closing, LEFT, H - 21.5 * mm, 8, 400, SOFT);
    await done();
  }
  // 쪽마다 들어 있는 글(화면 읽기 프로그램과 검사에 쓴다)
  out.texts = [[ACADEMY.name, big, heading, who, day].filter(Boolean).join(' '), ...pages.map((p) => p.flatMap((op) => (op.t === 'text' ? [op.text] : op.t === 'draw' ? op.drawing.ops.filter((o) => o.t === 'text').map((o) => o.text) : [])).join(' '))];
  canvas.width = canvas.height = 0; return out;
}

export const reportPdf = (pages) => jpegPdf(pages.map((u) => Uint8Array.from(atob(u.split(',')[1]), (c) => c.charCodeAt(0))), W, H);
