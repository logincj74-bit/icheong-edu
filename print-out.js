// 모든 메뉴의 출력·PDF 저장이 함께 쓰는 부분. 첫 장은 청라 표지(로고·학생 이름·학원 연락처)이고,
// 종이와 PDF가 같은 쪽을 쓴다. 쪽을 그림으로 그리므로 브라우저가 넣는 사이트 주소·날짜가 나오지 않는다.
const el = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
export const CONSULT_CLOSING = '상담용 참고 자료이며 합격을 보장하지 않습니다. 최종 지원은 대학 모집요강을 확인한 뒤 결정하세요.';
export const OFFICIAL_CLOSING = '공식 발표를 정리한 자료입니다. 원문에 없는 값은 추정하지 않으며, 지원 전에 대학 모집요강을 확인하세요.';

const clean = (t) => String(t || '').replace(/[^\S\n]+/g, ' ').trim();
export const cleanName = (name) => clean(name).replace(/\s*학생$/, '');
const cellText = (c) => [...c.childNodes].map((x) => (x.nodeType === 3 ? x.data : `\n${x.textContent}`)).join('').replace(/\n+/g, '\n').trim();
const tableOf = (t) => { const [head, ...rows] = [...t.querySelectorAll('tr')].map((r) => [...r.children].map(cellText)); return { type: 'table', header: head || [], rows }; };
const LOOK = ['fill', 'stroke', 'stroke-width', 'font-size', 'font-weight', 'text-anchor', 'opacity'];

/** 화면의 SVG 도표를 그림으로 바꾼다. 화면에서 보이는 색과 글자 크기를 그대로 옮긴다. */
async function picture(svg) {
  const [, , w, h] = svg.getAttribute('viewBox').split(/\s+/).map(Number); const copy = svg.cloneNode(true); const from = [svg, ...svg.querySelectorAll('*')];
  [copy, ...copy.querySelectorAll('*')].forEach((n, i) => { if (!n.closest('defs')) { const s = getComputedStyle(from[i]); for (const k of LOOK) if (!/url\(/.test(n.getAttribute(k) || '')) n.style.setProperty(k, s.getPropertyValue(k)); } });
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); copy.setAttribute('width', w * 4); copy.setAttribute('height', h * 4);
  copy.style.fontFamily = '-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Pretendard","Noto Sans KR","Malgun Gothic",sans-serif';
  const img = new Image(); img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`; await img.decode();
  return { type: 'image', image: img, width: w, height: h };
}

/** 화면에 보이는 내용을 출력물 항목으로 옮긴다. split에 맞는 제목마다 새 항목이 되고, 접어 둔 칸과 단추는 뺀다. */
export async function sectionsFrom(root, { first = '내용', split = 'h3,h4', skip = '', tail = false } = {}) {
  // tail: 맨 끝에 따로 적힌 안내문을 '알아 두기'로 모은다.
  const notes = { title: '알아 두기', parts: [] };
  const out = [{ title: first, parts: [] }]; const add = (part) => out.at(-1).parts.push(part);
  const hidden = `button,select,input,textarea,label,[hidden],[role=status],.susi-screen,.susi-pick${skip ? `,${skip}` : ''}`;
  const walk = async (box) => {
    for (const x of box.children) {
      if (x.matches(hidden) && !x.matches('.find-item')) continue;
      if (x.drawings) { for (const drawing of x.drawings) add({ type: 'draw', drawing }); continue; }
      if (x.matches('.susi-chart-screen')) continue;
      if (x.matches('svg')) { add(await picture(x)); continue; }
      if (x.matches('details')) { if (x.open) await walk(x); continue; }
      if (x.matches(split)) { out.push({ title: clean(x.textContent).replace(' (원장 시험 중)', ''), parts: [] }); continue; }
      if (x.matches('h1,h2,h3,h4,h5,h6,summary,.chart-title')) { add({ type: 'heading', text: clean(x.textContent) }); continue; }
      if (x.matches('table')) { add(tableOf(x)); continue; }
      if (x.matches('ul,ol')) {
        const items = [...x.children]; const places = items.map((li) => li.querySelector('.find-item')).filter(Boolean);
        // 대학 찾기 목록은 표로 옮긴다.
        if (places.length) add({ type: 'table', header: ['대학 · 학과', '모집과 비교', '차이'], rows: places.map((b) => [clean(b.querySelector('strong').textContent), [...b.querySelectorAll('small')].map((s) => clean(s.textContent)).join('\n'), clean(b.querySelector('b').textContent)]) });
        else add({ type: 'text', list: true, text: items.map((li, i) => `${x.matches('ol') ? `${i + 1}.` : '·'} ${clean([...li.childNodes].map((c) => c.textContent).join(' '))}`).join('\n') });
        continue;
      }
      if (x.matches('.compass-verdict,.compass-total,.combo-card>strong')) { add({ type: 'heading', text: [...x.childNodes].map((c) => clean(c.textContent)).filter(Boolean).join(' · ') }); continue; }
      if (x.matches('p,small,strong,b,span,a')) {
        // 종이에서는 누를 수 없는 링크와 화면 사용법은 뺀다.
        const t = clean([...x.childNodes].filter((c) => c.nodeName !== 'A').map((c) => c.textContent).join(' ')).replace(/ 누르면 자세한 점수가 나오고, 담기를 누르면 지원 조합에 들어가요\./, '').replace(/[\s·]+$/, '');
        if (t) { if (tail && box === root && out.length > 1) notes.parts.push({ type: 'text', text: t }); else add({ type: 'text', text: t }); }
        continue;
      }
      if (x.children.length) await walk(x); else if (clean(x.textContent)) add({ type: 'text', text: clean(x.textContent) });
    }
  };
  await walk(root);
  return [...out, notes].filter((s) => s.parts.length);
}

export function closePrint() { document.body.classList.remove('mbti-printing'); document.getElementById('mbtiPrint')?.remove(); }
/** 쪽 그림을 종이로 보낸다. */
export async function printPages(pages) {
  closePrint(); const box = el('div'); box.id = 'mbtiPrint';
  const images = pages.map((src, i) => { const img = new Image(); img.alt = pages.texts?.[i] || `${i + 1}쪽`; img.src = src; box.append(img); return img; });
  await Promise.all(images.map((img) => img.decode().catch(() => {}))); document.body.append(box); document.body.classList.add('mbti-printing');
  addEventListener('afterprint', closePrint, { once: true }); window.print();
}
/** 쪽 그림을 PDF 파일로 저장한다. */
export function savePages(blob, name) {
  const url = URL.createObjectURL(blob); const a = el('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener';
  a.download = `${name.filter(Boolean).join('-').replace(/[^0-9A-Za-z가-힣-]+/g, '')}.pdf`;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 120000);
}

// 적은 이름과 의견은 앱이 열려 있는 동안만 기억하고 어디에도 저장하지 않는다. 계정이 바뀌면 지운다.
let note = { name: '', memo: '' }; let owner = null;
globalThis.document?.addEventListener('edu:auth', (e) => { const id = e.detail?.id || null; if (id !== owner) { note = { name: '', memo: '' }; document.querySelector('.print-note')?.close(); } owner = id; });

/** '출력 · PDF 저장'을 누르면 여는 창. make()는 { lead, heading, file, sections, closing }을 돌려준다. memo가 참이면 상담 의견 칸이 있다. */
export function openPrintOut(make, { memo: withMemo = false } = {}) {
  document.querySelector('.print-note')?.remove();
  const dialog = el('dialog', null, 'print-note'); dialog.setAttribute('aria-labelledby', 'printNoteTitle');
  const form = el('form'); form.method = 'dialog'; const title = el('h3', '출력 · PDF 저장'); title.id = 'printNoteTitle';
  const field = (text, input) => { const l = el('label', text); l.append(input); return l; };
  const name = el('input'); name.type = 'text'; name.maxLength = 30; name.autocomplete = 'off'; name.value = note.name;
  const memo = el('textarea'); memo.rows = 6; memo.maxLength = 1000; memo.value = note.memo;
  const button = (text, cls) => { const b = el('button', text, cls); b.type = 'button'; return b; };
  const go = button('출력', 'print-note-go'); go.type = 'submit'; const pdf = button('PDF 저장', 'print-note-go'); const wipe = button('지우기'); const stop = button('닫기');
  const row = el('div', null, 'print-note-actions'); row.append(go, pdf, wipe, stop);
  const state = el('p', null, 'source-note'); state.setAttribute('role', 'status');
  form.append(title, field('학생 이름', name)); if (withMemo) form.append(field('상담 의견', memo));
  form.append(el('p', `첫 장에 청라 로고와 학생 이름, 학원 연락처가 나와요. ${withMemo ? '출력할 때 비워 두면 손으로 적을 빈칸이 나와요. 이름과 의견은' : '이름은 비워 두어도 되고'} 저장되지 않아요.`, 'source-note'), row, state);
  dialog.append(form); document.body.append(dialog);
  const keep = () => { note = { name: name.value, memo: withMemo ? memo.value : note.memo }; };
  form.addEventListener('input', keep);
  wipe.addEventListener('click', () => { name.value = ''; memo.value = ''; keep(); name.focus(); });
  stop.addEventListener('click', () => dialog.close()); dialog.addEventListener('close', () => dialog.remove());
  const run = async (paper) => {
    keep(); const busy = (on) => { for (const b of [go, pdf, wipe]) b.disabled = on; }; busy(true); state.textContent = '문서를 만들고 있어요.';
    try {
      const [doc, { reportPages, reportPdf }] = await Promise.all([make((t) => { state.textContent = t; }), import('./mbti-report.js?v=cmp112')]);
      const said = memo.value.trim(); const opinion = !withMemo ? null : said ? { title: '상담 의견', parts: [{ type: 'text', text: said }] } : paper ? { title: '상담 의견', parts: [{ type: 'blank', height: 46 }] } : null;
      const pages = await reportPages({ lead: doc.lead, heading: doc.heading, student: cleanName(name.value), nameLine: paper && withMemo, sections: [...(opinion ? [opinion] : []), ...doc.sections], closing: doc.closing || CONSULT_CLOSING, onpage: (n, all) => { state.textContent = `문서를 만들고 있어요. ${n}/${all}쪽`; } });
      if (!dialog.isConnected) return;
      if (paper) { dialog.close(); await printPages(pages); } else { savePages(reportPdf(pages), ['청라', ...doc.file, cleanName(name.value)]); state.textContent = `${pages.length}쪽 PDF를 만들었어요. 아이폰에서는 공유 메뉴에서 파일에 저장할 수 있어요.`; }
    } catch { state.textContent = '문서를 만들지 못했어요. 다시 눌러 주세요.'; } finally { busy(false); }
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); run(true); }); pdf.addEventListener('click', () => run(false));
  dialog.showModal();
}
