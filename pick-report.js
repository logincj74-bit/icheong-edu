// 수시 상담과 정시 상담이 함께 쓰는 부분: 볼 대학 고르기, 고른 대학만 출력·PDF 저장.
const el = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
export const shortSchool = (name) => name.replace(/대학교(?=$|\(| )/, '대').replace(/캠퍼스$/, '');

/** 대학 단추. 아무것도 고르지 않으면 전체다. */
export function buildPicker(names, onChange) {
  const picked = new Set(); const box = el('div', null, 'susi-pick'); const chips = el('div', null, 'mbti-topics');
  chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', '볼 대학 고르기');
  box.append(el('h4', '볼 대학 고르기'), el('p', '누른 대학만 보여요. 여러 곳을 골라 비교할 수 있고, 출력과 PDF도 고른 대학만 나와요.', 'source-note'), chips);
  const draw = () => {
    const chip = (text, pressed, act) => {
      const b = el('button', text); b.type = 'button'; b.setAttribute('aria-pressed', String(pressed));
      b.addEventListener('click', () => { act(); const at = chips.scrollTop; draw(); chips.scrollTop = at; onChange(); [...chips.children].find((x) => x.textContent === text)?.focus({ preventScroll: true }); });
      return b;
    };
    chips.replaceChildren(chip('전체', !picked.size, () => picked.clear()), ...names.map((n) => chip(shortSchool(n), picked.has(n), () => { if (!picked.delete(n)) picked.add(n); if (picked.size === names.length) picked.clear(); })));
  };
  draw();
  return { box, picked, on: (name) => !picked.size || picked.has(name) };
}

// 화면에 보이는 상담 결과를 출력물 항목으로 옮긴다. 접어 둔 칸은 넣지 않는다.
export function reportSections(intro, view, memo) {
  const cell = (td) => [...td.childNodes].map((n) => n.textContent.trim()).filter(Boolean).join('\n');
  const bullets = (ul) => ({ type: 'text', text: [...ul.children].map((li) => `· ${li.textContent}`).join('\n'), list: true });
  const tableOf = (t) => { const [head, ...rows] = [...t.querySelectorAll('tr')].map((tr) => [...tr.children].map(cell)); return { type: 'table', header: head, rows }; };
  const plain = (n) => { const out = []; for (const x of n.children) {
    if (x.drawings) { out.push(...x.drawings.map((drawing) => ({ type: 'draw', drawing }))); continue; }
    if (x.matches('.susi-chart-screen')) continue;
    if (x.matches('details,small,button')) { if (x.matches('small')) out.push({ type: 'text', text: x.textContent }); continue; }
    if (x.matches('h4')) out.push({ type: 'heading', text: x.textContent });
    else if (x.matches('ul')) out.push(bullets(x));
    else if (x.querySelector('table')) out.push(tableOf(x.querySelector('table')));
    else if (x.querySelector('ul')) out.push({ type: 'heading', text: x.querySelector('strong').textContent }, bullets(x.querySelector('ul')));
    else if (x.textContent.trim()) out.push({ type: 'text', text: x.textContent });
  } return out; };
  const sections = [{ title: '성적과 조건', parts: plain(intro) }]; const main = { title: '대학별 전형', parts: [] }; const more = []; const notes = { title: '알아 두기', parts: [] };
  for (const x of view.children) {
    if (x.matches('.susi-chart,.susi-compare,.susi-overview')) sections.push({ title: x.querySelector('h4').textContent, parts: plain(x).slice(1) });
    else if (x.matches('.susi-card')) main.parts.push(...plain(x));
    else if (x.matches('details')) { if (x.open) more.push({ title: x.querySelector('summary').textContent.replace(' 보기', ''), parts: [...x.children].flatMap((c) => (c.matches('summary') ? [] : c.matches('p') ? [{ type: 'text', text: c.textContent }] : plain(c))) }); }
    else if (x.matches('p') && !x.matches('.susi-screen')) notes.parts.push({ type: 'text', text: x.textContent });
  }
  if (main.parts.length) sections.push(main);
  sections.push(...more); if (memo) sections.push({ title: '상담 의견', parts: [{ type: 'text', text: memo }] });
  if (notes.parts.length) sections.push(notes);
  return sections;
}

/** '출력 · PDF 저장' 단추. scope()는 지금 고른 대학·학과·파일 이름에 쓸 말을 돌려준다. */
export function reportActions({ result, intro, view, printResult, kind, scope }) {
  const actions = el('div', null, 'susi-actions'); const print = el('button', '출력 · PDF 저장'); print.type = 'button';
  const state = el('p', null, 'source-note susi-screen'); state.setAttribute('role', 'status');
  print.addEventListener('click', () => { state.textContent = ''; printResult(result, async ({ name, memo }) => {
    print.disabled = true; state.textContent = 'PDF를 만드는 중…';
    try {
      const { reportPages, reportPdf } = await import('./mbti-report.js?v=cmp110');
      const { only: list, department, label } = scope(); const only = list.map(shortSchool); const few = only.length <= 3;
      const heading = [few ? only.join('·') : department ? '' : `${only.length}개 대학`, department].filter(Boolean).join(' ');
      const pages = await reportPages({ lead: kind, heading, student: name.replace(/\s+/g, ' ').replace(/\s*학생$/, ''), sections: reportSections(intro, view, memo), closing: '상담용 참고 자료이며 합격을 보장하지 않습니다. 최종 지원은 대학 모집요강을 확인한 뒤 결정하세요.' });
      const url = URL.createObjectURL(reportPdf(pages)); const a = el('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener';
      a.download = `청라-${kind.replace(/ /g, '')}-${[label, name].filter(Boolean).join('-').replace(/[^0-9A-Za-z가-힣-]+/g, '')}.pdf`;
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 120000);
      state.textContent = `${pages.length}쪽 PDF를 만들었어요. 아이폰에서는 공유 메뉴에서 파일에 저장할 수 있어요.`;
    } catch { state.textContent = 'PDF를 만들지 못했어요. 다시 눌러 주세요.'; } finally { print.disabled = false; }
  }); });
  actions.append(print, state); return actions;
}
