// 합격나침반 (군산대·전주대·전북대·원광대·우석대·조선대·전남대·충남대·충북대, 2028 시행계획 기준 환산점수 계산)
// 표시 제한: 원장 계정(서버 edu_admin_context의 is_admin)에서만 계산 화면을 연다.
// 화면 제한은 보안 경계가 아니다. 실제 데이터 권한은 기존 서버 RLS/RPC가 담당한다.
// 점수는 직접 넣은 것만 쓰고 이 기기에만 남긴다(compass-keep.js). 입결은 edu_member_list_results로 읽기만 한다.
import { calculateCompass } from './compass-engine.js?v=compass72';
import { COMPASS_RULES, COMPASS_UNITS } from './compass-rules.js?v=compass72';
import { COMPASS_RULES_2027 } from './compass-rules-2027.js?v=compass72';
import { UNITS_2027, quotaShort } from './compass-final-2027.js?v=compass72';
import { referencePosition } from './compass-reference.js?v=compass72';
import { PERCENTILE_UNIVERSITIES, PERCENTILE_YEAR, compareDepartments, departmentKeywords, myPercentile, publishedPercentile, resultSource, sameDepartment, subjectGains } from './compass-consult.js?v=compass72';
import { clearKept, keepInputs, readFields, writeFields } from './compass-keep.js?v=compass72';
import { admitsText, cutTrend, groupChange, trendText } from './compass-outlook.js?v=compass72';
import { findPlaces, lastYearRow } from './compass-find.js?v=compass72';
import { countUnits, pickPlaces, showPlaces, unitsFor } from './release-jeongsi-pick.js?v=compass72';
import { buildSusiView } from './release-susi.js?v=compass72';
import { buildFindView } from './release-find.js?v=compass72';
import { buildComboView, compareBlock, gaugeOf, scoreText, toPick } from './compass-combo.js?v=compass72';

const BAND_TONES = { 여유: 'safe', '조금 높음': 'fit', 비슷: 'reach', 낮음: 'high' };
const el = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text != null) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};
const fmt = (v) => (Math.round(v * 100) / 100).toLocaleString('ko-KR');

// 장식용 나침반 그림 (고정 문자열, 입력값 없음)
const EMBLEM = '<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="55" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-width="1.5"/><circle cx="60" cy="60" r="43" fill="none" stroke="currentColor" stroke-opacity=".6" stroke-width="1.5" stroke-dasharray="1.5 7"/><path d="M60 17 69 60H51Z" fill="#8fe3c5"/><path d="M60 103 51 60H69Z" fill="#fff" fill-opacity=".55"/><path d="M17 60 60 54v12ZM103 60 60 66V54Z" fill="#fff" fill-opacity=".3"/><circle cx="60" cy="60" r="5" fill="#fff"/></svg>';
function emblem() {
  const box = el('span', null, 'compass-emblem');
  box.innerHTML = EMBLEM;
  return box;
}
function banner(tag, cls) {
  const card = el(tag, null, cls);
  const words = el('span', null, 'compass-words');
  words.append(el('small', 'ICHEONG ADMISSION COMPASS'), el('strong', '합격나침반'), el('span', '성적을 넘어 가능성을 발견하다'));
  card.append(words, emblem());
  return card;
}

export function setupCompass(db, parent, adminPanel) {
  if (!parent || parent.dataset.compassReady) return;
  parent.dataset.compassReady = '1';
  const gate = el('p', '원장 계정 확인 중입니다…', 'source-note');
  parent.append(gate);
  let checkedFor;
  let authSeen = false;

  async function checkGate(userId) {
    if (checkedFor === userId) return;
    checkedFor = userId;
    let allowed = false;
    if (userId && db) {
      try {
        const r = await db.rpc('edu_admin_context');
        allowed = !r.error && r.data?.is_admin === true;
      } catch { allowed = false; }
    }
    if (checkedFor !== userId) return;
    gate.remove();
    parent.querySelector('.compass-body')?.remove();
    adminPanel?.querySelector('.compass-entry')?.remove();
    document.querySelector('.home-compass')?.remove();
    document.querySelector('.edu-nav .compass-tab')?.remove();
    if (!allowed) {
      const box = el('div', null, 'compass-body empty-state');
      box.append(el('p', '합격나침반은 검증 중인 기능이라 원장 계정에서만 열립니다.'));
      parent.append(box);
      return;
    }
    // 원장에게는 홈 맨 위에 합격나침반을 보여 준다. 시험 중이라 학생 화면에는 올리지 않는다.
    const welcome = document.querySelector('#dashboard .welcome');
    if (welcome) {
      const card = banner('a', 'home-compass');
      card.href = '#compass';
      card.querySelector('.compass-words').append(el('b', '내 점수로 확인하기 →'), el('em', `원장 시험 중 · ${Object.keys(COMPASS_UNITS).length}개 대학 (일부는 계산 보류)`));
      welcome.before(card);
    }
    addCompassTab();
    if (adminPanel) {
      const entry = el('p', null, 'compass-entry');
      const link = el('a', '합격나침반 (검토 중 · 원장 전용) →');
      link.href = '#compass';
      entry.append(link);
      adminPanel.append(entry);
    }
    parent.append(buildCompassView(db, userId));
  }

  // 원장 전용 아래 메뉴. 화면 틀은 나침반을 '더보기'로 표시하므로 여기서 바로잡는다.
  function markTab(route) {
    const tab = document.querySelector('.edu-nav .compass-tab');
    if (!tab || route !== 'compass') return;
    for (const a of tab.parentElement.querySelectorAll('a')) a.removeAttribute('aria-current');
    tab.setAttribute('aria-current', 'page');
  }
  function addCompassTab() {
    const nav = document.querySelector('.edu-nav');
    if (!nav) return;
    const tab = el('a', null, 'compass-tab');
    tab.href = '#compass';
    tab.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m16 8-3 5-5 3 3-5zM21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0"/></svg>';
    tab.append(el('span', '나침반'));
    nav.insertBefore(tab, nav.querySelector('a[href="#more"]'));
    markTab(document.body.dataset.route);
  }
  document.addEventListener('edu:screen', (e) => markTab(e.detail));

  // 공용 기기에 학생 성적이 남지 않게 로그아웃할 때 지운다.
  document.getElementById('logout')?.addEventListener('click', () => clearKept(), true);
  document.addEventListener('edu:auth', (e) => { authSeen = true; checkGate(e.detail?.id || null); });
  // 로그인 이벤트가 이 모듈보다 먼저 지나갈 수 있어, 현재 세션을 직접 확인한다.
  Promise.resolve(db?.auth.getSession())
    .then((r) => { if (!authSeen) checkGate(r?.data?.session?.user?.id || null); })
    .catch(() => { if (!authSeen) checkGate(null); });
}

// 작년 정시 결과 표와 참고 위치
function showReference(box, university, unit, found, year) {
  box.replaceChildren(el('h4', '참고 위치 (원장 시험 중)'));
  if (found.status === 'ok') {
    const verdict = el('p', null, 'compass-verdict');
    const tone = BAND_TONES[found.label];
    verdict.append(el('strong', found.label, `compass-badge ${tone}`), el('span', `${unit} (참고)`));
    box.append(verdict);
    if (found.warning) box.append(el('p', `⚠ ${found.warning}`, 'compass-warn'));
    box.append(el('p', `내 백분위 ${fmt(found.mine)} / ${found.latest.result_year}학년도 70% 컷 ${fmt(found.cut)} / 차이 ${found.diff > 0 ? '+' : ''}${fmt(found.diff)}`));
    box.append(el('p', `비교에 쓴 자료 ${found.years}개년. 구간은 임시 기준(여유 +4 이상, 조금 높음 +1 이상, 비슷 −2 이상, 낮음 −2 미만)이며 합격 확률이 아니에요.${year === '2028' ? ' 2028학년도는 수능 체제가 바뀌어 작년과 다를 수 있어요.' : ''}`, 'source-note'));
  } else {
    box.append(el('p', `비교 불가: ${found.reason}`, 'empty-state'));
  }
  if (!found.rows.length) return;
  box.append(el('p', `${university} ${unit}의 지난 정시 결과`, 'source-note'));
  const table = el('table', null, 'data-table');
  const head = el('tr');
  for (const t of ['학년도', '전형', '모집', '경쟁률', '50% 컷', '70% 컷', '충원', '점수 기준']) head.append(el('th', t));
  table.append(head);
  const show = (v) => (v == null || v === '' ? '-' : String(v));
  for (const r of found.rows) {
    const tr = el('tr');
    const program = [r.program_name, r.csat_group && { ga: '가', na: '나', da: '다' }[r.csat_group] + '군', r.campus].filter(Boolean).join(' · ');
    for (const t of [r.result_year, program, show(r.quota), show(r.competition_rate), show(r.final_cut_50), show(r.final_cut_70), show(r.extra_admits), show(r.score_basis)]) tr.append(el('td', String(t)));
    table.append(tr);
  }
  const wrap = el('div', null, 'data-table-wrap');
  wrap.append(table);
  box.append(wrap, el('p', resultSource(found.rows), 'source-note'));
}

// 과목별로 오르는 점수. 큰 순서대로 보여 준다.
function showGains(gains) {
  const box = el('div', null, 'compass-gains');
  box.append(el('h4', '점수를 올리는 순서'));
  const list = el('ol');
  for (const g of gains) {
    const li = el('li');
    li.append(el('span', g.label), el('strong', `+${fmt(g.gain)}점`));
    list.append(li);
  }
  box.append(list, el('p', '다른 과목은 그대로 두고 그 과목만 올렸을 때 이 학과의 환산점수가 오르는 정도예요.', 'source-note'));
  return box;
}

// 같은 학과를 뽑는 대학을 군별로 비교한다.
function showCompare(box, groups, keyword, mine, missed) {
  box.replaceChildren(el('h4', `군별 '${keyword}' 모집 대학 비교`));
  if (!groups.length) { box.append(el('p', '2028학년도 정시에서 같은 이름의 학과를 찾지 못했어요.', 'empty-state')); return; }
  box.append(el('p', `내 백분위 평균 ${fmt(mine)} (국어·수학·탐구 2과목 평균)`));
  const signed = (v) => `${v > 0 ? '+' : ''}${fmt(v)}`;
  const range = (a, b, f) => (a === b ? f(a) : `${f(a)} ~ ${f(b)}`);
  const seats = (r) => (r.regional ? (r.quota ? `${r.quota}명 + 지역 ${r.regional}명` : `지역 ${r.regional}명`) : `${r.quota}명`);
  const name = (r) => r.university.replace(/학교$/, '') + (r.campus ? ` ${r.campus}` : '');
  for (const g of groups) {
    box.append(el('h5', `${g.group}군`));
    if (g.open.length) {
      const table = el('table', null, 'data-table');
      const head = el('tr');
      for (const t of ['대학', '2028 모집', `${PERCENTILE_YEAR} 백분위`, '내 차이']) head.append(el('th', t));
      table.append(head);
      for (const r of g.open) {
        const tr = el('tr');
        for (const t of [name(r), seats(r), range(r.cut.low, r.cut.high, fmt) + (r.cut.kind === '평균' ? ' (평균)' : ''), range(r.diff[0], r.diff[1], signed)]) tr.append(el('td', t));
        table.append(tr);
      }
      const wrap = el('div', null, 'data-table-wrap');
      wrap.append(table);
      box.append(wrap);
    }
    if (g.closed.length) box.append(el('p', `작년 백분위 자료 없음: ${g.closed.map((r) => `${name(r)} ${seats(r)}`).join(', ')}`, 'source-note'));
  }
  if (missed.length) box.append(el('p', `불러오지 못한 대학: ${missed.join(', ')}. 다시 계산해 주세요.`, 'compass-warn'));
  box.append(el('p', "백분위는 최종등록자 또는 입학자의 70% 컷이고, '(평균)'은 대학이 발표한 평균이에요. 지역인재와 기회균형 전형의 작년 성적은 뺐어요. 대학마다 평균 내는 방법이 달라요. 2028학년도는 수능이 바뀌므로 대략적인 위치로만 보세요. 합격 확률이 아니에요.", 'source-note'));
}

// 출력 전에 학생 이름과 상담 의견을 적는 창. 적은 내용은 저장하거나 보내지 않고, 화면을 닫으면 사라진다.
// 비워 두면 인쇄물에 손으로 적을 빈칸이 나온다.
let note = { name: '', memo: '' };
// savePdf를 주면 같은 창에서 PDF로도 저장한다.
function printResult(result, savePdf) {
  document.querySelector('.print-note')?.remove();
  const dialog = el('dialog', null, 'print-note'); dialog.setAttribute('aria-labelledby', 'printNoteTitle');
  const form = el('form'); form.method = 'dialog';
  const title = el('h3', '출력하기 전에'); title.id = 'printNoteTitle';
  const field = (text, input) => { const l = el('label', text); l.append(input); return l; };
  const name = el('input'); name.type = 'text'; name.maxLength = 30; name.autocomplete = 'off'; name.value = note.name;
  const memo = el('textarea'); memo.rows = 6; memo.maxLength = 1000; memo.value = note.memo;
  const go = el('button', '출력'); go.type = 'submit'; go.className = 'print-note-go';
  const wipe = el('button', '지우기'); wipe.type = 'button';
  const stop = el('button', '취소'); stop.type = 'button';
  const row = el('div', null, 'print-note-actions'); row.append(go);
  if (savePdf) {
    const pdf = el('button', 'PDF 저장'); pdf.type = 'button'; pdf.className = 'print-note-go'; row.append(pdf);
    pdf.addEventListener('click', () => { keep(); dialog.close(); dialog.remove(); savePdf({ name: name.value.trim(), memo: memo.value.trim() }); });
  }
  row.append(wipe, stop);
  form.append(title, field('학생 이름', name), field('상담 의견', memo),
    el('p', '비워 두면 손으로 적을 빈칸이 나와요. 이름과 의견은 저장되지 않아요.', 'source-note'), row);
  dialog.append(form); document.body.append(dialog);
  const keep = () => { note = { name: name.value, memo: memo.value }; };
  form.addEventListener('input', keep);
  wipe.addEventListener('click', () => { name.value = ''; memo.value = ''; keep(); name.focus(); });
  stop.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove());
  form.addEventListener('submit', (e) => { e.preventDefault(); keep(); dialog.close(); dialog.remove(); printSheet(result, { name: name.value.trim(), memo: memo.value.trim() }); });
  dialog.showModal();
}

function printSheet(result, { name, memo }) {
  document.getElementById('compassPrint')?.remove();
  const box = el('div');
  box.id = 'compassPrint';
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) box.className = 'print-ios';
  box.append(el('h2', '이청 Edu 합격나침반 상담 결과'));
  box.append(el('p', `상담일 ${new Date().toLocaleDateString('ko-KR')}    학생 이름: ${name || '________________'}`));
  const copy = result.cloneNode(true);
  // 도표 무늬는 id로 찾는다. 원본은 인쇄 때 숨으므로 복사본의 id를 바꿔 자기 무늬를 쓰게 한다
  for (const p of copy.querySelectorAll('pattern[id]')) p.id = `print-${p.id}`;
  for (const n of copy.querySelectorAll('[fill^="url(#"]')) n.setAttribute('fill', n.getAttribute('fill').replace('url(#', 'url(#print-'));
  copy.querySelectorAll('.find-item').forEach((b) => { const row = el('div'); row.append(...b.childNodes); b.replaceWith(row); });
  copy.querySelectorAll('button').forEach((b) => b.remove());
  const heading = copy.querySelector('.compass-reference h4');
  if (heading) heading.textContent = '참고 위치';
  const opinion = el('section', null, 'print-opinion');
  opinion.append(el('h4', '상담 의견'), el('div', memo || null, 'compass-memo'));
  const foot = el('div', null, 'print-foot');
  foot.append(el('p', '이 자료는 상담용 참고 자료이며 합격을 보장하지 않습니다. 최종 지원은 대학 모집요강을 확인한 뒤 결정하세요.'));
  const contact = el('p', null, 'print-contact');
  contact.append(el('b', 'www.icheong.com'), ' · 010-5042-2052', el('br'), '전주시 완산구 우전로 334 전주 독학재수 청라학원(기전여고사거리)');
  foot.append(contact);
  // 아이폰은 쪽수를 적게 세어 맨 끝을 잘라 버릴 때가 있다. 상담 의견은 언제나 첫 장에 둔다.
  const cards = copy.querySelector('.combo-row');
  if (cards) { cards.remove(); box.append(...copy.childNodes, opinion, foot, cards); } else box.append(opinion, ...copy.childNodes, foot);
  document.body.append(box);
  document.body.classList.add('compass-printing');
  addEventListener('afterprint', () => { document.body.classList.remove('compass-printing'); box.remove(); }, { once: true });
  window.print();
}

// 작년 모집·충원, 모집군 변경, 두 해 합격선. 발표한 값만 보여 주고 예측하지 않는다.
function showOutlook(rows, university, unit) {
  const box = el('ul', null, 'compass-outlook');
  const now = lastYearRow(rows, university, unit);
  if (!now) { box.append(el('li', '작년 같은 학과의 일반전형 결과를 찾지 못했어요')); return box; }
  if (now.broad) box.append(el('li', `작년에는 ${now.broad}로 뽑아 이 학과만의 충원 자료가 없어요`));
  else {
    const moved = groupChange(unit.group, now);
    if (moved) box.append(el('li', moved, 'find-unsure'));
    box.append(el('li', admitsText(now) || '작년 충원 인원은 발표되지 않았어요'));
  }
  box.append(el('li', trendText(cutTrend(now, lastYearRow(rows, university, unit, now.result_year - 1)))));
  return box;
}

export function buildCompassView(db, user) {
  const body = el('div', null, 'compass-body');
  body.append(banner('div', 'compass-hero'));
  const tabs = el('div', null, 'compass-tabs');
  const pane = el('div', null, 'compass-jeongsi');
  note = { name: '', memo: '' }; // 계정이 바뀌면 앞사람이 적은 내용을 남기지 않는다
  const susi = buildSusiView(db, printResult, user);
  // 대학 이름 뒤의 캠퍼스는 입결 조회 이름에 없다.
const outlook = async (university, unit) => {
    const rows = (await loadResults(university.split(' ')[0])).filter((r) => r.round === 'jeongsi');
    const box = el('div'); box.append(showOutlook(rows, university, unit));
    const last = lastYearRow(rows, university, unit);
    if (last) box.append(el('p', resultSource([last]), 'source-note'));
    return box;
  };
  const combo = buildComboView({ user, years: { 2027: UNITS_2027, 2028: COMPASS_UNITS }, print: printResult, outlook, tones: BAND_TONES });
  const find = buildFindView({ user, combo, loadRows: (u) => loadPercentiles(u), resultSource, print: printResult, openDetail: (item, scores, year) => openDetail(item, scores, year), onScores: (scores, year) => { if (yearSelect.value === year) { fillScores(scores); kept.save(); } } });
  const show = (view) => {
    pane.hidden = view !== pane; susi.hidden = view !== susi; find.hidden = view !== find; combo.view.hidden = view !== combo.view;
    for (const [button, target] of [[toFind, find], [toJeongsi, pane], [toCombo, combo.view], [toSusi, susi]]) button.setAttribute('aria-pressed', String(target === view));
  };
  const tabButton = (text, view) => { const b = el('button', text); b.type = 'button'; b.addEventListener('click', () => { if (view === pane) setMode(yearSelect.value === '2027' && combo.picks('2027').length > 0 ? 'combo' : mode === 'one' ? 'one' : 'pick'); show(view); }); tabs.append(b); return b; };
  const toFind = tabButton('대학 찾기', find);
  const toJeongsi = tabButton('정시 상담', pane);
  const toCombo = tabButton('지원 조합', combo.view);
  combo.onChange(() => { const n = combo.count(); toCombo.textContent = n ? `지원 조합 ${n}` : '지원 조합'; });
  const toSusi = tabButton('수시 상담', susi);
  show(find);
  body.append(tabs, find, pane, combo.view, susi);
  const yearNote = el('p', null, 'pilot-note');
  // 지원 조합을 담아 두었으면 성적 한 번으로 모두 견준다. 한 학과만 자세히 볼 수도 있다.
  const modes = el('div', null, 'find-groups compass-modes');
  const modeButton = (text, name) => { const b = el('button', text); b.type = 'button'; b.addEventListener('click', () => { result.replaceChildren(); setMode(name); }); modes.append(b); return b; };
  const toPicked = modeButton('대학 골라 비교', 'pick'); const toAll = modeButton('지원 조합 비교', 'combo'); const toOne = modeButton('한 학과 자세히', 'one');
  const wantedLabel = el('label', '대학과 학과', 'compass-wanted'); const wanted = el('input'); wanted.type = 'search'; wanted.placeholder = '예: 서울대 연세대 경영'; wanted.maxLength = 80; wanted.enterKeyHint = 'search';
  wantedLabel.append(wanted, el('small', '대학은 여러 곳 적어도 돼요. \'전북 간호\'처럼 지역을 적거나 학과만 적어도 돼요.', 'source-note'));
  const chosen = el('p', null, 'compass-chosen');
  pane.append(yearNote, modes, chosen, wantedLabel);

  const form = el('form', null, 'filters');
  const field = (label, input) => {
    const wrap = el('label', label);
    wrap.append(input);
    form.append(wrap);
    return input;
  };
  const number = (value, min, max, step = 'any') => {
    const i = el('input'); i.type = 'number'; i.value = value; i.min = min; i.max = max; i.step = step; i.required = true;
    return i;
  };
  const gradeSelect = (value) => {
    const s = el('select');
    for (let g = 1; g <= 9; g++) { const o = el('option', `${g}등급`); o.value = g; s.append(o); }
    s.value = value;
    return s;
  };

  // 2027은 올해 수능(선택과목), 2028은 통합형 수능이라 규칙과 입력 칸이 다르다.
  const YEARS = {
    2027: { rules: COMPASS_RULES_2027, units: UNITS_2027, note: `2027학년도 정시 모집요강의 공식 산출식으로 계산해요. ${Object.keys(UNITS_2027).length}개 대학을 넣었고, 합격 확률은 제공하지 않습니다.` },
    2028: { rules: COMPASS_RULES, units: COMPASS_UNITS, note: '2028학년도 시행계획의 공식 환산 규칙으로 계산합니다. 모집요강에서 바뀔 수 있으며, 합격 확률은 제공하지 않습니다.' },
  };
  const yearSelect = el('select');
  for (const [value, text] of [['2027', '2027학년도 (올해 수능)'], ['2028', '2028학년도 (내년 수능)']]) { const o = el('option', text); o.value = value; yearSelect.append(o); }
  field('학년도', yearSelect);
  const yearData = () => YEARS[yearSelect.value];

  const univSelect = el('select');
  field('대학', univSelect);
  const unitSearch = el('input'); unitSearch.type = 'search'; unitSearch.placeholder = '모집단위 검색 (예: 간호)';
  field('모집단위 검색', unitSearch);
  const unitSelect = el('select');
  field('모집단위 (수능위주)', unitSelect);
  const trackSelect = el('select');
  const trackField = field('계열 (모집단위별 계열표 미확인 대학은 직접 선택)', trackSelect);
  function fillTracks() {
    const rules = yearData().rules.filter((r) => r.university === univSelect.value && r.trackLabel);
    trackSelect.replaceChildren(...[['', '계열을 선택하세요'], ...rules.map((r) => [r.track, r.trackLabel])].map(([v, t]) => {
      const o = el('option', t); o.value = v; return o;
    }));
    trackField.parentElement.hidden = rules.length === 0;
  }

  const korean = field('국어 백분위', number('', 0, 100));
  const koreanStd = field('국어 표준점수', number('', 0, 300));
  // 확인한 요강에는 국어 선택과목에 따른 가산점이나 지원 제한이 없다. 상담 기록과 출력에만 쓴다.
  const koreanType = el('select');
  for (const [value, text] of [['', '선택 안 함'], ['화법과작문', '화법과작문'], ['언어와매체', '언어와매체']]) { const o = el('option', text); o.value = value; koreanType.append(o); }
  field('국어 선택과목', koreanType);
  const math = field('수학 백분위', number('', 0, 100));
  const mathStd = field('수학 표준점수', number('', 0, 300));
  const mathType = el('select');
  for (const [value, text] of [['probability', '확률과 통계'], ['calculus', '미적분'], ['geometry', '기하']]) { const o = el('option', text); o.value = value; mathType.append(o); }
  field('수학 선택과목', mathType);
  const english = field('영어 등급', gradeSelect(4));
  const history = field('한국사 등급', gradeSelect(1));
  const inquiryType = (value) => {
    const s = el('select');
    for (const [v, t] of [['social', '사회/통합사회'], ['science', '과학/통합과학'], ['vocational', '직업탐구']]) {
      const o = el('option', t); o.value = v; s.append(o);
    }
    s.value = value;
    return s;
  };
  const inq1Type = field('탐구 1 영역', inquiryType('social'));
  const inq1 = field('탐구 1 백분위', number('', 0, 100));
  const inq2Type = field('탐구 2 영역', inquiryType('science'));
  const inq2 = field('탐구 2 백분위', number('', 0, 100));
  // 아래 칸들은 과탐 과목 조합이나 제2외국어·수학 등급을 쓰는 학과(서울대), 등급만 쓰는 대학(호원대)을 고를 때만 보인다.
  const scienceSubject = () => {
    const select = el('select');
    for (const name of ['', '물리학Ⅰ', '화학Ⅰ', '생명과학Ⅰ', '지구과학Ⅰ', '물리학Ⅱ', '화학Ⅱ', '생명과학Ⅱ', '지구과학Ⅱ']) { const o = el('option', name || '과목 선택'); o.value = name; select.append(o); }
    return select;
  };
  const optionalGrade = (text) => {
    const select = gradeSelect(1);
    const none = el('option', text); none.value = '';
    select.prepend(none); select.value = '';
    return select;
  };
  const inq1Subject = field('탐구 1 과학 과목', scienceSubject());
  const inq2Subject = field('탐구 2 과학 과목', scienceSubject());
  const secondLanguage = field('제2외국어/한문 등급', optionalGrade('보지 않음'));
  const koreanGrade = field('국어 등급', optionalGrade('등급 선택'));
  const mathGrade = field('수학 등급', optionalGrade('등급 선택'));
  const inq1Grade = field('탐구 1 등급', optionalGrade('등급 선택'));
  const inq2Grade = field('탐구 2 등급', optionalGrade('등급 선택'));
  const inq1Std = field('탐구 1 표준점수', number('', 0, 300));
  const inq2Std = field('탐구 2 표준점수', number('', 0, 300));
  const koreanMax = field('국어 최고 표준점수 (전국 최고점)', number(150, 1, 300));
  const mathMax = field('수학 최고 표준점수 (전국 최고점)', number(150, 1, 300));
  const inqMax = field('탐구 1 최고 표준점수 (전국 최고점)', number(75, 1, 300));
  const inq2Max = field('탐구 2 최고 표준점수 (전국 최고점)', number(75, 1, 300));
  const submit = el('button', '환산점수 계산');
  form.append(submit);
  pane.append(form);

  const result = el('div', null, 'compass-result');
  result.setAttribute('role', 'status');
  pane.append(result);

  // 대학별 입결은 한 번만 읽는다. 실패하면 다음 계산 때 다시 읽는다.
  const resultCache = new Map();
  function loadResults(university) {
    if (!resultCache.has(university)) {
      resultCache.set(university, Promise.resolve(db.rpc('edu_member_list_results', { p_university: university, p_year: null }))
        .then((res) => { if (res.error) throw res.error; return res.data || []; })
        .catch((error) => { resultCache.delete(university); throw error; }));
    }
    return resultCache.get(university);
  }

  const programCache = new Map();
  function loadPrograms(keyword) {
    if (!programCache.has(keyword)) {
      programCache.set(keyword, (async () => {
        const all = [];
        for (let offset = 0; offset < 500; offset += 50) {
          const res = await db.rpc('edu_public_list_programs', { p_filter: { admission_year: 2028, round: 'jeongsi', query: keyword }, p_limit: 50, p_offset: offset });
          if (res.error) throw res.error;
          all.push(...(res.data?.records || []));
          if (!res.data?.has_more) break;
        }
        return all;
      })().catch((error) => { programCache.delete(keyword); throw error; }));
    }
    return programCache.get(keyword);
  }
  const percentileCache = new Map();
  function loadPercentiles(university) {
    if (!percentileCache.has(university)) {
      percentileCache.set(university, Promise.resolve(db.rpc('edu_member_list_results', { p_university: university, p_year: PERCENTILE_YEAR }))
        .then((res) => { if (res.error) throw res.error; return (res.data || []).filter((r) => r.round === 'jeongsi'); })
        .catch((error) => { percentileCache.delete(university); throw error; }));
    }
    return percentileCache.get(university);
  }
  async function compare(box, unit, scores) {
    const keywords = departmentKeywords(unit);
    const label = keywords.join('·');
    const mine = myPercentile(scores);
    box.replaceChildren(el('p', '같은 학과의 다른 대학을 불러오는 중…', 'source-note'));
    try {
      const found = (await Promise.all(keywords.map(loadPrograms))).flat();
      const programs = [...new Map(found.map((p) => [p.id, p])).values()];
      const wanted = PERCENTILE_UNIVERSITIES.filter((u) => programs.some((p) => p.university === u));
      const settled = await Promise.allSettled(wanted.map(loadPercentiles));
      const missed = wanted.filter((_, i) => settled[i].status === 'rejected');
      const rows = settled.flatMap((x) => x.value || []);
      showCompare(box, compareDepartments(programs, rows, keywords, mine), label, mine, missed);
      const used = rows.filter((r) => r.state === 'published' && sameDepartment(r.unit, keywords) && publishedPercentile(r));
      if (used.length) box.append(el('p', resultSource(used), 'source-note'));
    } catch { box.replaceChildren(el('p', '다른 대학 자료를 불러오지 못했어요. 다시 계산해 주세요.', 'empty-state')); }
  }

  function fillUnits() {
    const q = unitSearch.value.trim();
    const units = yearData().units[univSelect.value].filter((u) => !q || u.unit.includes(q));
    unitSelect.replaceChildren(...units.map((u) => {
      const o = el('option', `${u.unit} (${u.group}군${u.quota ? ` · ${quotaShort(u)}` : u.carry ? ' · 수시 이월 때만' : ''})`);
      o.value = u.unit;
      return o;
    }));
    fillTracks();
    syncTrack();
  }
  function selectedUnit() {
    return yearData().units[univSelect.value].find((u) => u.unit === unitSelect.value);
  }
  function syncTrack() {
    trackSelect.value = selectedUnit()?.track || '';
    if (univSelect.value === '국립군산대학교' && unitSelect.value === '자율전공학부') trackSelect.value = 'autonomous';
    if (univSelect.value === '국립군산대학교' && unitSelect.value === '해양경찰학부') trackSelect.value = 'humanities';
    if (univSelect.value === '조선대학교' && unitSelect.value === '의예과') trackSelect.value = 'medical';
    showUnitInputs();
  }
  function currentRule() {
    const unit = selectedUnit();
    if (yearSelect.value === '2027') return COMPASS_RULES_2027.find((r) => r.university === univSelect.value && r.track === unit?.track);
    if (univSelect.value === '전주대학교') {
      return COMPASS_RULES.find((r) => r.id === (unit?.mathRequired ? 'jeonju-2028-math-required' : 'jeonju-2028-general'));
    }
    return COMPASS_RULES.find((r) => r.university === univSelect.value && r.track === trackSelect.value);
  }

  const subjectOf = (type, subject) => (type.value === 'science' && !subject.disabled ? subject.value : '');
  function showUnitInputs() {
    const rule = currentRule();
    const toggle = (input, on) => { input.closest('label').hidden = !on; input.disabled = !on; };
    const combo = Boolean(rule?.scienceCombo || rule?.scienceFirst || rule?.scienceTwoBonus || rule?.scienceTwoAdd || rule?.bothScienceBy || rule?.scienceNeed || rule?.subjectBonus);
    toggle(inq1Subject, combo && inq1Type.value === 'science');
    toggle(inq2Subject, combo && inq2Type.value === 'science');
    toggle(secondLanguage, Boolean(rule?.secondLanguageTable));
    const byGrade = rule?.kind === 'gradeTop';
    toggle(mathGrade, Boolean(rule?.mathGradeTable) || byGrade);
    for (const input of [koreanGrade, inq1Grade, inq2Grade]) toggle(input, byGrade);
    // 대학 전체가 아니라 일부 학과만 국어·수학 전국 최고점을 쓰는 곳(단국대 천안 의약계열)
    if (yearSelect.value === '2027' && !COMPASS_RULES_2027.some((r) => r.university === univSelect.value && r.needs?.includes('maxStandard'))) {
      for (const input of [koreanMax, mathMax]) toggle(input, Boolean(rule?.needs?.includes('koreanMathMax')));
    }
  }
  for (const select of [inq1Type, inq2Type]) select.addEventListener('change', () => (mode === 'one' ? showUnitInputs() : showNeeded()));

  // 지원 조합 비교: 담은 대학들이 쓰는 칸만 보인다. 전국 최고점은 비워 두면 그 대학만 계산을 미룬다.
  // 대학 골라 비교: 적은 대학들이 쓰는 칸만 보인다.
  let mode = 'pick';
  yearSelect.closest('label').classList.add('combo-hide');
  for (const input of [univSelect, unitSearch, unitSelect, trackSelect]) input.closest('label').classList.add('one-only');
  const comboRules = () => combo.picks('2027').map((p) => {
    const unit = UNITS_2027[p.university]?.find((u) => u.unit === p.unit && u.group === p.group);
    return COMPASS_RULES_2027.find((r) => r.university === p.university && r.track === unit?.track);
  }).filter(Boolean);
  const wantedPlan = () => { const units = yearData().units; const place = pickPlaces(Object.keys(units), wanted.value.trim()); return { place, plan: unitsFor(units, place) }; };
  const pickRules = () => {
    const { units } = wantedPlan().plan; const now = yearSelect.value === '2027';
    return Object.entries(units).flatMap(([name, list]) => { const tracks = new Set(list.map((u) => u.track)); return yearData().rules.filter((r) => r.university === name && (!now || tracks.has(r.track))); });
  };
  const showNeeded = () => showTogether(mode === 'combo' ? comboRules() : pickRules());
  function showTogether(rules) {
    const now = yearSelect.value === '2027'; const any = (f) => rules.some(f);
    const toggle = (input, on) => { input.closest('label').hidden = !on; input.disabled = !on; };
    const needs = (name) => !now || any((r) => COMPASS_RULES_2027.some((x) => x.university === r.university && x.needs?.includes(name)));
    const science = any((r) => r.scienceCombo || r.scienceFirst || r.scienceTwoBonus || r.scienceTwoAdd || r.bothScienceBy || r.scienceNeed || r.subjectBonus);
    toggle(koreanType, now); toggle(mathType, now);
    toggle(inq1Subject, science && inq1Type.value === 'science'); toggle(inq2Subject, science && inq2Type.value === 'science');
    toggle(secondLanguage, any((r) => r.secondLanguageTable));
    const byGrade = any((r) => r.kind === 'gradeTop');
    toggle(mathGrade, byGrade || any((r) => r.mathGradeTable)); for (const input of [koreanGrade, inq1Grade, inq2Grade]) toggle(input, byGrade);
    for (const input of [inq1Std, inq2Std]) toggle(input, needs('inquiryStandard'));
    for (const input of [koreanMax, mathMax]) toggle(input, needs('maxStandard') || any((r) => r.needs?.includes('koreanMathMax')));
    for (const input of [inqMax, inq2Max]) toggle(input, needs('maxStandard') || needs('inquiryMax'));
  }
  function setMode(name) {
    const picks = combo.picks('2027'); const before = mode;
    mode = name === 'combo' && !picks.length ? 'pick' : name;
    if (mode === 'combo' && yearSelect.value !== '2027') { yearSelect.value = '2027'; fillYear(); }
    toAll.hidden = !picks.length; toAll.textContent = `지원 조합 ${picks.length}곳`;
    for (const [b, m] of [[toPicked, 'pick'], [toAll, 'combo'], [toOne, 'one']]) b.setAttribute('aria-pressed', String(mode === m));
    chosen.hidden = mode !== 'combo'; wantedLabel.hidden = mode !== 'pick';
    chosen.textContent = picks.map((p) => `${p.group}군 ${p.university.replace(/학교(?=$| )/, '')} ${p.unit}`).join(' · ');
    form.classList.toggle('is-combo', mode !== 'one'); form.classList.toggle('is-picks', mode === 'combo');
    submit.textContent = { combo: '지원 조합과 비교하기', pick: '정시 비교하기', one: '환산점수 계산' }[mode];
    for (const input of [koreanMax, mathMax, inqMax, inq2Max]) input.required = mode === 'one' && yearSelect.value === '2027';
    if (mode !== 'one') { if (before !== mode) result.replaceChildren(); showNeeded(); } else if (before !== 'one') { showInputs(); showUnitInputs(); }
  }
  combo.onChange(() => setMode(mode));
  wanted.addEventListener('input', () => { if (mode === 'pick') showNeeded(); });
  wanted.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });

  let turn = 0;
  async function comparePicked() {
    const say = (text) => result.replaceChildren(el('p', text, 'empty-state')); const text = wanted.value.trim(); const now = ++turn;
    if (!text) { say('비교할 대학이나 학과를 적어 주세요. (예: 서울대 연세대 경영)'); wanted.focus(); return; }
    const { place, plan } = wantedPlan(); const year = yearSelect.value;
    if (place.missing.length) { say(`'${place.missing.join(', ')}'는 ${year}학년도 정시 계산에 아직 없는 대학이에요. 대학 이름을 확인해 주세요. (예: 서울대 경영)`); return; }
    if (!countUnits(plan.units)) { say(`${place.schools.length ? '이 대학' : '이 조건'}에서 그 학과의 정시 모집단위를 찾지 못했어요. 학과 이름을 짧게 적어 보세요. (예: 간호)`); return; }
    const scores = readScores(); submit.disabled = true; result.replaceChildren(el('p', '작년 결과를 불러오는 중…', 'source-note'));
    try {
      const rows = []; const missed = []; const queue = [...new Set(Object.keys(plan.units).map((u) => u.split(' ')[0]))];
      await Promise.all(Array.from({ length: 6 }, async () => { for (let name = queue.shift(); name; name = queue.shift()) try { rows.push(...await loadPercentiles(name)); } catch { missed.push(name); } }));
      if (now !== turn || mode !== 'pick') return;
      showPlaces(result, { year, wanted: text, place, plan, scores, rules: COMPASS_RULES_2027, next: { rules: COMPASS_RULES, now: { rules: COMPASS_RULES_2027, units: UNITS_2027 } }, rows, missed, printResult });
      result.scrollIntoView({ block: 'start' });
    } catch { if (now === turn) say('결과를 만들지 못했어요. 다시 눌러 주세요.'); } finally { submit.disabled = false; }
  }

  async function compareTogether() {
    const scores = readScores(); const picks = combo.picks('2027');
    submit.disabled = true; result.replaceChildren(el('p', '작년 결과를 불러오는 중…', 'source-note'));
    const rows = []; const missed = [];
    await Promise.all([...new Set(picks.map((p) => p.university.split(' ')[0]))].map((name) => loadPercentiles(name).then((r) => rows.push(...r), () => missed.push(name))));
    const units = {};
    for (const p of picks) (units[p.university] ||= []).push(...(UNITS_2027[p.university] || []).filter((u) => u.unit === p.unit && u.group === p.group));
    const found = findPlaces(scores, COMPASS_RULES_2027, units, rows);
    const same = (p) => (x) => x.university === p.university && x.unit === p.unit && x.group === p.group;
    combo.refresh('2027', found.found, scoreText(scores), scores, (p) => {
      if (missed.includes(p.university.split(' ')[0])) return '작년 결과를 불러오지 못했어요. 다시 비교해 주세요.';
      const held = found.held.find(same(p));
      if (held) return `계산 보류: ${held.reason}`;
      const none = found.noData.find(same(p));
      return none ? `내 환산점수 ${fmt(none.total)}점 · 견줄 수 있는 작년 합격선이 없어요` : '실기가 있는 학과라 수능 점수만으로 견주지 않아요';
    });
    submit.disabled = false; result.replaceChildren();
    combo.open('2027'); show(combo.view); combo.view.querySelector('.combo-sheet').scrollIntoView({ block: 'start' });
  }

  function readScores() {
    return {
      korean: { elective: koreanType.disabled ? '' : koreanType.value, grade: Number(koreanGrade.value), percentile: Number(korean.value), standard: Number(koreanStd.value), maxStandard: Number(koreanMax.value) },
      math: { type: mathType.value, elective: mathType.disabled ? '' : mathType.selectedOptions[0].textContent, percentile: Number(math.value), standard: Number(mathStd.value), maxStandard: Number(mathMax.value), grade: Number(mathGrade.value) },
      english: { grade: Number(english.value) },
      history: { grade: Number(history.value) },
      secondLanguage: { grade: Number(secondLanguage.value) },
      inquiry: [
        { name: subjectOf(inq1Type, inq1Subject) || inq1Type.selectedOptions[0].textContent, subject: subjectOf(inq1Type, inq1Subject), type: inq1Type.value, grade: Number(inq1Grade.value), percentile: Number(inq1.value), standard: Number(inq1Std.value), maxStandard: Number(inqMax.value) },
        { name: subjectOf(inq2Type, inq2Subject) || inq2Type.selectedOptions[0].textContent, subject: subjectOf(inq2Type, inq2Subject), type: inq2Type.value, grade: Number(inq2Grade.value), percentile: Number(inq2.value), standard: Number(inq2Std.value), maxStandard: Number(inq2Max.value) },
      ],
    };
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (mode === 'combo') { compareTogether(); return; }
    if (mode === 'pick') { comparePicked(); return; }
    const rule = currentRule();
    if (!selectedUnit() || !rule) {
      result.replaceChildren(el('p', !selectedUnit() ? '모집단위를 먼저 선택해 주세요.' : '계산 보류: 계열을 선택해 주세요. (시행계획에 모집단위별 계열표가 없어요)', 'empty-state'));
      return;
    }
    const scores = readScores();
    const r = calculateCompass(scores, rule);
    result.replaceChildren();
    result.append(el('h3', `${yearSelect.value}학년도 ${rule.university} ${unitSelect.value || ''}`));
    result.append(el('p', rule.program, 'source-note'));
    const electives = [['국어', scores.korean.elective], ['수학', scores.math.elective]].filter(([, name]) => name).map((x) => x.join(' '));
    if (electives.length) result.append(el('p', `선택과목: ${electives.join(' · ')}`, 'compass-electives'));
    if (r.status !== 'ok') {
      result.append(el('p', '계산 보류: ' + r.reasons.join(' '), 'empty-state'));
    }
    if (r.status === 'ok' || r.components.length) {
      if (r.status === 'ok') {
        result.append(el('p', `${r.partial ? '부분 환산 결과' : '환산 결과'} ${fmt(r.total)}점`, 'compass-total'), el('p', r.scaleLabel, 'source-note'));
        const base = rule.scale?.base || 0;
        if (base > 0) result.append(el('p', `모두에게 주는 기본점수 ${fmt(base)}점을 빼면 ${fmt(r.total - base)}점이에요.`));
      }
      const table = el('table', null, 'data-table');
      const head = el('tr');
      for (const t of ['영역', '입력', '환산', '비율', '점수']) head.append(el('th', t));
      table.append(head);
      for (const c of r.components) {
        const tr = el('tr');
        for (const t of [c.label, c.input, c.converted == null ? '미확인' : fmt(c.converted), `${Math.round(c.weight * 1000) / 10}%`, c.points == null ? '미확인' : fmt(c.points)]) tr.append(el('td', t));
        table.append(tr);
      }
      for (const b of r.bonuses) {
        const tr = el('tr');
        for (const t of [b.label, b.note || '', '', '', fmt(b.points)]) tr.append(el('td', t));
        table.append(tr);
      }
      const wrap = el('div', null, 'data-table-wrap');
      wrap.append(table);
      result.append(wrap);
    }
    const gains = subjectGains(scores, rule);
    if (gains.length) result.append(showGains(gains));
    const reference = el('div', null, 'compass-reference');
    reference.append(el('p', '지난 입결을 불러오는 중…', 'source-note'));
    const compareBox = el('div', null, 'compass-reference compass-compare');
    result.append(reference, compareBox);
    const university = rule.university;
    const unit = unitSelect.value;
    const year = yearSelect.value;
    const print = el('button', '상담 결과 출력');
    print.type = 'button';
    print.disabled = true;
    print.addEventListener('click', () => printResult(result));
    const compared = compare(compareBox, unit, scores);
    const referred = loadResults(university)
      .then((rows) => {
        showReference(reference, university, unit, referencePosition(rows, university, unit, r), year);
        const picked = yearData().units[university]?.find((x) => x.unit === unit);
        if (picked) reference.querySelector('h4').after(showOutlook(rows, university, picked));
        // 올해 수능은 지원 조합과 같은 도표로 보여 준다. 따로 확인한 참고 위치가 있으면 그것을 그대로 쓴다.
        const place = year === '2027' && picked && !reference.querySelector('.compass-verdict')
          && findPlaces(scores, COMPASS_RULES_2027, { [university]: [picked] }, rows.filter((x) => x.round === 'jeongsi' && x.result_year === PERCENTILE_YEAR)).found[0];
        if (place) {
          const { compare: mine } = toPick(place, year, '', scores);
          reference.querySelectorAll(':scope > .empty-state').forEach((x) => x.remove());
          reference.querySelector('h4').after(gaugeOf([{ title: unit, compare: mine }]), compareBlock(mine, BAND_TONES));
        }
      })
      .catch(() => reference.replaceChildren(el('p', '지난 입결을 불러오지 못했어요. 다시 계산해 주세요.', 'empty-state')));
    Promise.allSettled([referred, compared]).then(() => { print.disabled = false; });
    for (const note of new Set(rule.notes || [])) result.append(el('p', '· ' + note, 'source-note'));
    const src = el('p', null, 'source-note');
    src.append(document.createTextNode(`근거: ${rule.source.title} ${rule.source.pages} (확인일 ${rule.source.checkedOn}) `));
    const a = el('a', '공식 원문 보기');
    a.href = rule.source.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    src.append(a);
    if (rule.tableSource) {
      const t = el('a', '탐구 변환표준점수표 보기');
      t.href = rule.tableSource.url; t.target = '_blank'; t.rel = 'noopener noreferrer';
      src.append(' · ', t);
    }
    result.append(src, print);
  });

  // 고른 대학이 쓰지 않는 칸은 숨긴다. 숨긴 칸은 제출 검사에도 걸리지 않게 끈다.
  function showInputs() {
    const is2027 = yearSelect.value === '2027';
    const toggle = (input, on) => { input.closest('label').hidden = !on; input.disabled = !on; };
    const needs = (name) => !is2027 || COMPASS_RULES_2027.some((r) => r.university === univSelect.value && r.needs?.includes(name));
    toggle(koreanType, is2027); toggle(mathType, is2027);
    for (const input of [inq1Std, inq2Std]) toggle(input, needs('inquiryStandard'));
    for (const input of [koreanMax, mathMax]) toggle(input, needs('maxStandard'));
    for (const input of [inqMax, inq2Max]) toggle(input, needs('maxStandard') || needs('inquiryMax'));
  }
  function fillYear() {
    const is2027 = yearSelect.value === '2027';
    const before = univSelect.value;
    const names = Object.keys(yearData().units).sort((a, b) => a.localeCompare(b, 'ko'));
    univSelect.replaceChildren(...names.map((name) => { const o = el('option', name); o.value = name; return o; }));
    if (names.includes(before)) univSelect.value = before;
    yearNote.textContent = yearData().note;
    // 2027의 전국 최고점은 과목마다 달라 예시 값을 두지 않고 직접 넣게 한다.
    for (const [input, value] of [[koreanMax, 150], [mathMax, 150], [inqMax, 75], [inq2Max, 75]]) { input.value = is2027 ? '' : value; input.required = is2027; }
    for (const select of [inq1Type, inq2Type]) {
      for (const [value, now, next] of [['social', '사회탐구', '사회/통합사회'], ['science', '과학탐구', '과학/통합과학']]) select.querySelector(`option[value="${value}"]`).textContent = is2027 ? now : next;
    }
    result.replaceChildren();
    showInputs();
    fillUnits();
  }
  yearSelect.addEventListener('change', () => { fillYear(); setMode(mode); });
  univSelect.addEventListener('change', () => { showInputs(); fillUnits(); });
  unitSearch.addEventListener('input', fillUnits);
  unitSelect.addEventListener('change', syncTrack);
  fillYear();

  // 학년도 → 대학 → 모집단위 순서로 목록이 바뀌므로 차례대로 되살린다.
  const picks = () => [yearSelect.value, univSelect.value, unitSelect.value, trackSelect.value];
  function restore({ picks: [year, university, unit, track], values, wanted: text = '' }) {
    wanted.value = String(text).slice(0, 80);
    yearSelect.value = year; fillYear();
    univSelect.value = university; unitSearch.value = ''; showInputs(); fillUnits();
    unitSelect.value = unit; syncTrack();
    if (!writeFields(form, values)) throw new Error('changed');
    unitSearch.value = ''; trackSelect.value = track;
    showUnitInputs(); if (mode !== 'one') setMode(mode);
  }
  const read = () => ({ picks: picks(), values: readFields(form), wanted: wanted.value });
  const blank = read();
  const kept = keepInputs({ user, name: 'jeongsi', box: form, read, write: restore, reset: () => { restore(blank); result.replaceChildren(); } });
  form.append(kept.clear);
  wanted.addEventListener('input', () => kept.save());
  setMode('pick');

  // '대학 찾기'에서 고른 학과를 같은 점수로 자세히 계산한다.
  function fillScores(scores) {
    const [a, b] = scores.inquiry;
    for (const [input, value] of [[korean, scores.korean.percentile], [koreanStd, scores.korean.standard], [math, scores.math.percentile], [mathStd, scores.math.standard],
      ...(yearSelect.value === '2027' ? [[koreanType, scores.korean.elective || ''], [mathType, scores.math.type]] : []), [english, scores.english.grade], [history, scores.history.grade], [inq1Type, a.type], [inq1, a.percentile], [inq1Std, a.standard],
      [inq2Type, b.type], [inq2, b.percentile], [inq2Std, b.standard], [koreanMax, scores.korean.maxStandard || ''], [mathMax, scores.math.maxStandard || ''], [inqMax, a.maxStandard || ''], [inq2Max, b.maxStandard || '']]) input.value = value;
  }
  function openDetail(item, scores, year) {
    setMode('one');
    yearSelect.value = year; fillYear();
    univSelect.value = item.university; unitSearch.value = ''; showInputs(); fillUnits();
    unitSelect.value = item.unit;
    fillScores(scores);
    syncTrack();
    kept.save();
    show(pane);
    // 계열표가 없는 2028 대학은 계열을 직접 고른 뒤 계산한다.
    form.requestSubmit();
    result.scrollIntoView({ block: 'start' });
  }
  return body;
}
