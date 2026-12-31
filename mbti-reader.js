// MBTI 학습코칭 화면: 내 유형 고르기 → 볼 내용 고르기 → 항목을 접었다 펴며 읽기.
import { reportPages, reportPdf } from './mbti-report.js?v=cmp110';
import { $, node, field, resultBox, empty, unavailable } from './release-data.js?v=cmp110';
import { TEMPERAMENTS, TOPICS, TYPES, parseBody, sectionsOf, shortTitle, temperamentOf, vocabulary } from './mbti-text.js?v=cmp110';

const KEY = 'edu-mbti:1:';
const NAMES = { 'intro-learning': 'MBTI 학습법 소개', 'intro-letter': '학생에게 전하는 편지', 'parent-overview': '한눈에 보기' };
const choiceName = (row) => NAMES[row.slug] || (row.slug.match(/^temperament-(..)$/) ? `${row.slug.slice(-2)} 기질` : row.slug.match(/^parent-(..)$/) ? `${row.slug.slice(-2).toUpperCase()} 부모님` : row.title);
const button = (text, cls) => { const b = node('button', text, cls); b.type = 'button'; return b; };

export function fill(box, body, words) {
  for (const part of parseBody(body, words)) {
    if (part.type === 'heading') box.append(node('h5', part.text));
    else if (part.type === 'text') box.append(node('p', part.text));
    else {
      const wrap = node('div', undefined, 'mbti-table'); const table = node('table'); const head = node('tr');
      for (const h of part.header) { const th = node('th', h); th.scope = 'col'; head.append(th); }
      const top = node('thead'); top.append(head); const rows = node('tbody');
      for (const r of part.rows) { const tr = node('tr'); for (const c of r) tr.append(node('td', c)); rows.append(tr); }
      table.append(top, rows); wrap.append(table); box.append(wrap);
    }
  }
}

export function setupCoaching(db, store = globalThis.localStorage) {
  const parent = $('coaching'); let user = null; let token = 0; let adminToken = 0; let record = null; let mine = ''; let shown = [];
  parent.append(node('p', '유형은 학습을 돌아보는 참고 자료예요. 능력·성적·진로를 단정하지 않으며, 공식 MBTI 검사를 제공하지 않아요.', 'source-note'));

  // 다른 화면(더보기 메뉴)이 주제를 바꿔 열 때 쓰는 값. 화면에는 아래 단추가 보인다.
  const form = node('form'); form.hidden = true; const kind = field(form, 'coachingCategory', '학습코칭 주제', 'text', TOPICS.map((t) => [t.id, t.label])); parent.append(form);
  const picker = node('div', undefined, 'mbti-picker'); const topics = node('div', undefined, 'mbti-topics'); topics.setAttribute('role', 'group'); topics.setAttribute('aria-label', '볼 내용');
  const choices = node('div'); choices.id = 'coachingChoices'; choices.setAttribute('role', 'group'); choices.setAttribute('aria-label', '이 주제의 자료');
  parent.append(picker, topics, choices);
  const output = resultBox(parent, 'coachingResults');
  const tools = node('div', undefined, 'mbti-tools'); const print = button('인쇄'); const pdf = button('PDF 저장'); const edit = button('원장 · 이 자료 편집'); tools.append(print, pdf, edit);
  const panel = node('section', undefined, 'mbti-panel'); const picks = node('div', undefined, 'mbti-topics'); picks.setAttribute('role', 'group'); picks.setAttribute('aria-label', '출력할 내용'); let picked = new Set();
  const nameForm = node('form', undefined, 'mbti-name'); nameForm.onsubmit = (e) => e.preventDefault(); const student = field(nameForm, 'coachingStudent', '출력물에 적을 학생 이름 (비워도 돼요)', 'text'); student.maxLength = 20; student.autocomplete = 'off'; student.placeholder = '예: 홍길동';
  panel.append(node('h3', '출력하기'), node('p', '전체를 한 번에 뽑거나, 필요한 항목만 골라 뽑을 수 있어요. 여러 개를 골라도 돼요.', 'source-note'), picks, nameForm, tools, node('p', '학생 이름은 저장하지 않고 출력물에만 적어요.', 'source-note')); parent.append(panel);
  function drawPicks() {
    const chip = (text, on, act) => { const b = button(text); b.setAttribute('aria-pressed', String(on)); b.onclick = () => { act(); status.textContent = ''; drawPicks(); }; return b; };
    picks.hidden = shown.length < 2;
    picks.replaceChildren(chip('전체', !picked.size, () => picked.clear()), ...shown.map((s, i) => chip(shortTitle(s.title) || '내용', picked.has(i), () => { if (!picked.delete(i)) picked.add(i); if (picked.size === shown.length) picked.clear(); })));
  }
  const status = resultBox(parent, 'coachingActionStatus');
  const topicOf = () => TOPICS.find((t) => t.id === kind.value) || TOPICS[0];

  function hideActions() { panel.hidden = true; edit.hidden = true; record = null; adminToken += 1; status.textContent = ''; }
  const remember = () => { if (!user) return; try { store.setItem(KEY + user, mine); } catch { /* 저장소를 못 쓰면 이번 화면에서만 쓴다 */ } };

  function drawPicker(open = !mine) {
    picker.replaceChildren();
    if (!open) {
      const line = node('p', undefined, 'mbti-mine'); line.append('고른 유형 ', node('strong', mine)); const change = button('바꾸기'); change.onclick = () => drawPicker(true); line.append(change); picker.append(line); return;
    }
    picker.append(node('h3', '유형을 골라 주세요'));
    const grid = node('div', undefined, 'mbti-grid');
    for (const t of TEMPERAMENTS) {
      const row = node('div', undefined, 'mbti-row'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', `${t} 기질`); row.append(node('span', t));
      for (const type of TYPES.filter((x) => temperamentOf(x) === t)) {
        const b = button(type); b.setAttribute('aria-pressed', String(type === mine));
        b.onclick = () => { mine = type; remember(); drawPicker(false); if (!topicOf().mine && topicOf().kind !== 'group') kind.value = 'type'; load(); };
        row.append(b);
      }
      grid.append(row);
    }
    picker.append(grid, node('p', '유형을 모르면 아래 ‘MBTI 학습법 소개’부터 읽어 보세요. 고른 유형은 이 기기에만 기억하고 로그아웃하면 지워요.', 'source-note'));
  }
  function drawTopics() {
    topics.replaceChildren(...TOPICS.map((t) => { const b = button(t.label); b.dataset.topic = t.id; b.setAttribute('aria-pressed', String(t.id === kind.value)); b.onclick = () => { kind.value = t.id; load(); }; return b; }));
  }

  async function build() {
    const sections = picked.size ? shown.filter((_, i) => picked.has(i)) : shown; if (!sections.length) return null;
    const topic = topicOf(); const now = record; print.disabled = pdf.disabled = true; status.textContent = '문서를 만들고 있어요.';
    try {
      const pages = await reportPages({ ...(topic.mine ? { lead: now.slug, heading: topic.id === 'type' ? '학습코칭 리포트' : `${topic.label} 안내` } : { heading: now.title }), student: student.value.replace(/\s+/g, ' ').trim().replace(/\s*학생$/, ''), sections, words: vocabulary(shown), onpage: (n, all) => { status.textContent = `문서를 만들고 있어요. ${n}/${all}쪽`; } });
      return record === now ? pages : null;
    } catch { status.textContent = '문서를 만들지 못했어요. 항목을 줄여 다시 눌러 주세요.'; return null; } finally { print.disabled = pdf.disabled = false; }
  }
  const closePrint = () => { document.body.classList.remove('mbti-printing'); $('mbtiPrint')?.remove(); };
  print.onclick = async () => {
    const pages = await build(); if (!pages) return;
    closePrint(); const box = node('div'); box.id = 'mbtiPrint'; const images = pages.map((src, i) => { const img = new Image(); img.alt = `${i + 1}쪽`; img.src = src; box.append(img); return img; });
    await Promise.all(images.map((img) => img.decode().catch(() => {}))); document.body.append(box); document.body.classList.add('mbti-printing');
    addEventListener('afterprint', closePrint, { once: true }); status.textContent = `${pages.length}쪽 문서를 만들었어요.`; window.print();
  };
  pdf.onclick = async () => {
    const pages = await build(); if (!pages) return;
    const url = URL.createObjectURL(reportPdf(pages)); const a = node('a'); a.href = url; a.download = `청라-MBTI-${[record?.slug, student.value.trim()].filter(Boolean).join('-').replace(/[^0-9A-Za-z가-힣-]+/g, '')}.pdf`; a.target = '_blank'; a.rel = 'noopener';
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 120000); status.textContent = `${pages.length}쪽 PDF를 만들었어요. 아이폰에서는 공유 메뉴에서 파일에 저장할 수 있어요.`;
  };
  edit.onclick = () => { if (record) document.dispatchEvent(new CustomEvent('edu:edit-mbti', { detail: { id: record.id } })); };

  function render(next) {
    const topic = topicOf(); const list = sectionsOf(next, topic);
    if (!list.length) { empty(output, '이 자료에는 해당 내용이 없어요. ‘전체 보기’에서 확인해 주세요.'); return; }
    const article = node('article', undefined, 'mbti-article'); article.append(node('h3', topic.mine ? `${next.slug} · ${topic.id === 'type' ? '학습법' : topic.label}` : next.title));
    const words = vocabulary(Array.isArray(next.content?.sections) ? next.content.sections : list);
    if (list.length > 1) {
      const jump = button('인쇄 · PDF', 'mbti-jump'); jump.onclick = () => panel.scrollIntoView({ behavior: 'smooth', block: 'start' }); article.append(jump);
      // 한 항목을 펼치면 나머지는 접는다. 위가 접히며 제목이 화면 밖으로 밀리면 다시 보이게 한다.
      article.addEventListener('toggle', (e) => {
        if (!e.target.open) return; const others = [...article.querySelectorAll('details[open]')].filter((d) => d !== e.target); if (!others.length) return;
        others.forEach((d) => { d.open = false; }); if (e.target.getBoundingClientRect().top < 80) e.target.scrollIntoView({ block: 'start' });
      }, true);
    }
    list.forEach((s, i) => {
      const d = node('details'); d.open = i === 0; const summary = node('summary'); summary.append(node('h4', shortTitle(s.title) || '내용')); d.append(summary);
      const box = node('div', undefined, 'mbti-body'); fill(box, s.body, words); d.append(box); article.append(d);
    });
    if (next.updated_at) article.append(node('p', `자료 확인: ${next.updated_at.slice(0, 10)}`, 'source-note'));
    output.replaceChildren(article); record = next; panel.hidden = false; shown = list; picked = new Set(); drawPicks(); const check = ++adminToken;
    db.rpc('edu_admin_context').then((r) => { if (check === adminToken && record === next && r.data?.is_admin === true) edit.hidden = false; }).catch(() => {});
  }
  async function open(row, current) {
    hideActions(); empty(output, '자료를 불러오고 있어요.');
    try {
      const r = await db.rpc('edu_public_get_mbti', { p_kind: row.kind, p_slug: row.slug }); if (current !== token) return;
      if (r.error || !r.data?.record) throw r.error || Error('response'); render({ ...r.data.record, kind: row.kind, slug: row.slug });
    } catch { if (current === token) empty(output, '자료를 열지 못했어요. 로그인 상태를 확인하고 다시 눌러 주세요.'); }
  }
  function loginPrompt() {
    const box = node('div', undefined, 'login-prompt'); box.append(node('p', 'MBTI 학습코칭 자료는 회원 전용이에요. 로그인하면 바로 볼 수 있어요.'));
    const go = button('로그인하기'); go.onclick = () => window.EduShell.go('my-page'); box.append(go); output.replaceChildren(box);
  }
  async function load() {
    const current = ++token; const topic = topicOf(); hideActions(); choices.replaceChildren(); drawTopics();
    if (topic.mine && !mine) { drawPicker(true); empty(output, '위에서 유형을 고르면 바로 보여 드려요.'); return; }
    empty(output, '자료를 불러오고 있어요.');
    try {
      const r = await db.rpc('edu_public_list_mbti', { p_kind: topic.kind }); if (current !== token) return;
      if (unavailable(r.error)) { empty(output, '서버에서 자료를 준비하고 있어요. 잠시 뒤 다시 열어 주세요.'); return; }
      if (r.error) throw r.error;
      const all = r.data?.records; if (!Array.isArray(all)) throw Error('response');
      const order = (x) => { const i = ['overview', ...TEMPERAMENTS.map((t) => t.toLowerCase())].indexOf(x.slug.split('-').at(-1).toLowerCase()); return i < 0 ? 9 : i; };
      const rows = topic.mine ? all.filter((x) => x.slug === mine) : [...all].sort((a, b) => order(a) - order(b));
      if (!rows.length) {
        const signedIn = await db.auth.getSession().then((x) => !!x.data?.session).catch(() => false); if (current !== token) return;
        if (signedIn) empty(output, '아직 올라온 자료가 없어요.'); else loginPrompt(); return;
      }
      let first = rows[0];
      if (rows.length > 1) {
        if (topic.kind === 'group' && mine) first = rows.find((x) => x.slug === `temperament-${temperamentOf(mine)}`) || first;
        const tabs = rows.map((row) => { const b = button(choiceName(row)); b.setAttribute('aria-pressed', String(row === first)); b.onclick = () => { tabs.forEach((t) => t.setAttribute('aria-pressed', String(t === b))); open(row, ++token); }; return b; });
        choices.append(...tabs);
      }
      await open(first, current);
    } catch { if (current === token) empty(output, '자료를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.'); }
  }
  kind.onchange = () => load(); hideActions(); drawPicker(); drawTopics();
  return {
    load,
    setUser(next) {
      token += 1; student.value = ''; shown = []; hideActions(); output.replaceChildren(); choices.replaceChildren();
      try {
        if (!next && user) store.removeItem(KEY + user);
        const kept = next ? store.getItem(KEY + next.id) : ''; mine = TYPES.includes(kept) ? kept : '';
      } catch { mine = ''; }
      user = next?.id || null; drawPicker(); drawTopics();
    },
  };
}
