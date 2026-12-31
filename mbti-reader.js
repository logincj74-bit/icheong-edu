// MBTI 학습코칭 화면: 내 유형 고르기 → 볼 내용 고르기 → 항목을 접었다 펴며 읽기.
import { $, node, field, resultBox, empty, unavailable, coachingPdf } from './release-data.js?v=cmp105';
import { TEMPERAMENTS, TOPICS, TYPES, parseBody, sectionsOf, shortTitle, temperamentOf, vocabulary } from './mbti-text.js?v=cmp105';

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
  const parent = $('coaching'); let user = null; let token = 0; let adminToken = 0; let record = null; let mine = '';
  parent.append(node('p', '유형은 학습을 돌아보는 참고 자료예요. 능력·성적·진로를 단정하지 않으며, 공식 MBTI 검사를 제공하지 않아요.', 'source-note'));

  // 다른 화면(더보기 메뉴)이 주제를 바꿔 열 때 쓰는 값. 화면에는 아래 단추가 보인다.
  const form = node('form'); form.hidden = true; const kind = field(form, 'coachingCategory', '학습코칭 주제', 'text', TOPICS.map((t) => [t.id, t.label])); parent.append(form);
  const picker = node('div', undefined, 'mbti-picker'); const topics = node('div', undefined, 'mbti-topics'); topics.setAttribute('role', 'group'); topics.setAttribute('aria-label', '볼 내용');
  const choices = node('div'); choices.id = 'coachingChoices'; choices.setAttribute('role', 'group'); choices.setAttribute('aria-label', '이 주제의 자료');
  parent.append(picker, topics, choices);
  const output = resultBox(parent, 'coachingResults');
  const tools = node('div', undefined, 'mbti-tools'); const print = button('인쇄'); const pdf = button('PDF 저장'); const edit = button('원장 · 이 자료 편집'); tools.append(print, pdf, edit);
  const hint = node('p', '펼친 항목만 인쇄·저장돼요. 전부 필요하면 위에서 [모두 펼치기]를 누르세요.', 'source-note'); parent.append(hint, tools);
  const status = resultBox(parent, 'coachingActionStatus');
  const topicOf = () => TOPICS.find((t) => t.id === kind.value) || TOPICS[0];

  function hideActions() { tools.hidden = hint.hidden = true; edit.hidden = true; record = null; adminToken += 1; status.textContent = ''; }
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

  function printable() {
    const box = output.querySelector('article').cloneNode(true);
    box.querySelectorAll('details:not([open]),.mbti-fold,.mbti-count').forEach((x) => x.remove());
    box.append(node('p', `이청 Edu · MBTI 학습코칭 · ${new Date().toLocaleDateString('ko-KR')}`));
    return box;
  }
  const ready = () => { if (output.querySelector('details[open]')) { status.textContent = ''; return true; } status.textContent = '인쇄하거나 저장할 항목을 하나 이상 펼쳐 주세요.'; return false; };
  print.onclick = () => {
    if (!ready()) return;
    const box = printable(); box.id = 'mbtiPrint'; $('mbtiPrint')?.remove(); document.body.append(box); document.body.classList.add('mbti-printing');
    addEventListener('afterprint', () => { document.body.classList.remove('mbti-printing'); box.remove(); }, { once: true }); window.print();
  };
  pdf.onclick = () => {
    if (!ready()) return;
    try {
      const url = URL.createObjectURL(coachingPdf(printable())); const a = node('a'); a.href = url; a.download = `이청Edu-MBTI-${record?.slug || '학습코칭'}.pdf`; a.target = '_blank'; a.rel = 'noopener';
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 120000); status.textContent = 'PDF를 만들었어요. 아이폰에서는 공유 메뉴에서 파일에 저장할 수 있어요.';
    } catch { status.textContent = 'PDF를 만들지 못했어요. 인쇄에서 PDF로 저장을 이용해 주세요.'; }
  };
  edit.onclick = () => { if (record) document.dispatchEvent(new CustomEvent('edu:edit-mbti', { detail: { id: record.id } })); };

  function render(next) {
    const topic = topicOf(); const list = sectionsOf(next, topic);
    if (!list.length) { empty(output, '이 자료에는 해당 내용이 없어요. ‘전체 보기’에서 확인해 주세요.'); return; }
    const article = node('article', undefined, 'mbti-article'); article.append(node('h3', topic.mine ? `${next.slug} · ${topic.id === 'type' ? '학습법' : topic.label}` : next.title));
    const words = vocabulary(Array.isArray(next.content?.sections) ? next.content.sections : list);
    if (list.length > 1) {
      const fold = button('모두 펼치기', 'mbti-fold'); const all = () => [...article.querySelectorAll('details')];
      const label = () => { fold.textContent = all().every((d) => d.open) ? '모두 접기' : '모두 펼치기'; };
      fold.onclick = () => { const open = !all().every((d) => d.open); all().forEach((d) => { d.open = open; }); label(); };
      article.append(fold); article.addEventListener('toggle', label, true);
    }
    list.forEach((s, i) => {
      const d = node('details'); d.open = i === 0; const summary = node('summary'); summary.append(node('h4', shortTitle(s.title) || '내용')); d.append(summary);
      const box = node('div', undefined, 'mbti-body'); fill(box, s.body, words); d.append(box); article.append(d);
    });
    if (next.updated_at) article.append(node('p', `자료 확인: ${next.updated_at.slice(0, 10)}`, 'source-note'));
    output.replaceChildren(article); record = next; tools.hidden = hint.hidden = false; const check = ++adminToken;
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
      token += 1; hideActions(); output.replaceChildren(); choices.replaceChildren();
      try {
        if (!next && user) store.removeItem(KEY + user);
        const kept = next ? store.getItem(KEY + next.id) : ''; mine = TYPES.includes(kept) ? kept : '';
      } catch { mine = ''; }
      user = next?.id || null; drawPicker(); drawTopics();
    },
  };
}
