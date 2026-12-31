// 수시 상담 화면 (원장 전용 합격나침반 안). 입력값은 이 기기에만 남긴다(compass-keep.js). 입결은 edu_member_list_results로 읽기만 한다.
import { campusRegion, compareCut, foldRegionDoctor, gradeCut, isSpecial, judgeMinimum, linkResults, regionKind, pastOf, renamedResults, sameUnit, schoolGrade, typeName, unitDetail } from './susi-consult.js?v=compass71';
import { keepInputs, readFields, writeFields } from './compass-keep.js?v=compass71';
import { departmentKeywords, resultSource } from './compass-consult.js?v=compass71';
import { pickSchools } from './school-search.js?v=cmp109';
import { chunkGroups, drawCuts, gradeAxis, toSvg } from './susi-chart.js?v=compass71';
import { familyOf, matchUnit, searchWords, splitPrograms } from './susi-units.js?v=compass71';

const el = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text != null) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};
const REGIONS = ['전북', '서울', '경기', '인천', '강원', '대전', '세종', '충북', '충남', '광주', '전남', '대구', '경북', '부산', '울산', '경남', '제주'];
const NICK = { 의대: '의예과', 치대: '치의예과', 한의대: '한의예과', 수의대: '수의예과', 약대: '약학과', 간호대: '간호학과' };
const quota = (p) => (p.quota == null ? '인원 원문 확인' : `${p.quota}명`);
const year = (r) => `${r.result_year}`;

function minimumCell(judged) {
  const td = el('td');
  if (judged.status === 'none') td.append(el('span', '최저 없음', 'susi-tag none'));
  else if (judged.status === 'check') td.append(el('span', '원문 확인', 'susi-tag check'));
  else {
    td.append(el('span', judged.status === 'met' ? '충족' : '부족', `susi-tag ${judged.status}`));
    if (judged.sum != null) td.append(el('small', `${judged.count}개 합 ${judged.sum} / 기준 ${judged.limit}`));
    if (judged.status === 'met' && judged.margin === 0) td.append(el('small', '여유 없음', 'susi-tight'));
    else if (judged.margin != null) td.append(el('small', judged.margin > 0 ? `${judged.margin}등급 여유` : `${Math.abs(judged.margin)}등급 부족`));
  }
  for (const t of [judged.reason, judged.need]) if (t) td.append(el('small', t));
  return td;
}
// 세부 전공이 한쪽에만 적혀 있으면 작년 학과 이름을 함께 보여 준다.
// 학부 전체를 뽑으면서 전공을 나열한 이름은 작년 학부 이름과 같은 뜻이므로 다시 적지 않는다.
const listed = (unit) => /\([^)]*[,/][^)]*\)/.test(unit);
const pastUnit = (r, p) => (sameUnit(r.unit, p.unit) && (unitDetail(r.unit) === unitDetail(p.unit) || (!unitDetail(r.unit) && listed(p.unit))) ? '' : r.unit);
// 세부 전공을 길게 늘어놓은 이름은 앞부분만 쓴다.
const shortUnit = (unit) => String(unit).replace(/\([^)]{13,}\)/, '');
function cutCell(rows, grade, hasOther, program) {
  const td = el('td');
  const usable = rows.map((r) => ({ r, cut: gradeCut(r) })).filter((x) => x.cut != null);
  if (!usable.length) { td.append(el('small', rows.length ? '등급 비공개' : hasOther ? '아래 작년 전형 참고' : '자료 없음')); return td; }
  usable.forEach(({ r, cut }, i) => {
    td.append(el(i ? 'small' : 'strong', `${year(r)} ${cut}`));
    if (!i) td.append(el('small', compareCut(grade, cut).text, 'susi-gap'));
    if (pastUnit(r, program)) td.append(el('small', `작년 ${r.unit}`));
  });
  return td;
}

const plainName = (p) => p.program_name.replace(/학생부(교과|종합)|전형|위주|수시/g, '').replace(/\(\s*\)/g, '').replace(/^\s*\((.*)\)\s*$/, '$1').trim() || p.program_name;

// 전형마다 작년 합격선을 한 줄로 모은다. 논술은 내신으로 정해지지 않아 뺀다.
const CHART_ROWS = 40;
function cutChart(cards, grade) {
  const groups = []; let without = 0;
  for (const c of cards) {
    if (!c.results) continue;
    const units = new Set(c.programs.map((p) => p.unit)); const rows = [];
    for (const { program: p, rows: past } of linkResults(c.programs, c.results).linked) {
      const kind = typeName(p); if (kind === '논술' || /논술/.test(p.program_name)) continue;
      const byYear = new Map(); for (const r of past) { const cut = gradeCut(r); if (cut != null) byYear.set(r.result_year, [...(byYear.get(r.result_year) || []), cut]); }
      const years = [...byYear].map(([y, cuts]) => ({ year: y, cuts })).sort((a, b) => b.year - a.year).slice(0, 3);
      if (!years.length) { without += 1; continue; }
      const plain = plainName(p); const sides = new Set(years[0].cuts.map((x) => compareCut(grade, x).side));
      const minimum = { none: '최저 없음', met: '최저 충족', fail: '최저 부족', check: '최저 원문 확인' }[p.judged.status];
      rows.push({ name: `${units.size > 1 ? `${shortUnit(p.unit)} ` : ''}${plain}${kind && !plain.includes(kind) ? ` (${kind})` : ''}`, sub: [minimum, regionKind(p) && `${regionKind(p)} 자격`].filter(Boolean).join(' · '), quota: p.quota == null ? null : Number(p.quota), years, side: sides.size === 1 ? [...sides][0] : 'over', gap: grade.exact && years[0].cuts.length === 1 ? compareCut(grade, years[0].cuts[0]).text : '' });
    }
    if (rows.length) groups.push({ name: c.name, note: `${c.region}${units.size === 1 ? ` · ${[...units][0]}` : ''}`, rows: rows.sort((a, b) => Math.max(...b.years[0].cuts) - Math.max(...a.years[0].cuts)) });
  }
  const total = groups.reduce((n, g) => n + g.rows.length, 0);
  if (!total) return null;
  const box = el('section', null, 'susi-chart'); box.append(el('h4', '내신과 작년 합격선'));
  if (total > CHART_ROWS) { box.append(el('small', `전형이 ${total}개라 그래프로 그리기에는 많아요. 대학을 몇 곳만 고르거나 학과를 함께 적어 주세요.`)); return box; }
  const axis = gradeAxis(groups, grade); const label = `전형 ${total}개의 작년 합격선과 학생 내신 비교. 같은 숫자가 아래 대학별 표에 있어요.`;
  const screen = el('div', null, 'susi-chart-screen'); const paper = el('div', null, 'susi-chart-paper'); let drawn = 0;
  const draw = () => { const w = Math.round(Math.min(940, Math.max(290, screen.clientWidth || Math.min(innerWidth, 1040) - 90))); if (Math.abs(w - drawn) < 12) return; drawn = w; screen.replaceChildren(toSvg(drawCuts(groups, grade, w, axis), label)); };
  draw(); if (globalThis.ResizeObserver) new ResizeObserver(() => { if (screen.clientWidth) draw(); }).observe(screen);
  paper.drawings = chunkGroups(groups, 17).map((g) => drawCuts(g, grade, 640, axis)); paper.append(...paper.drawings.map((d) => toSvg(d, label)));
  box.append(screen, paper, el('small', `점이 학생 내신보다 오른쪽이면 안쪽, 왼쪽이면 바깥쪽이에요. 합격선은 대학이 발표한 70% 컷이고 합격 확률이 아니에요.${without ? ` 비교할 작년 합격선이 없는 전형 ${without}개는 아래 표에만 있어요.` : ''}`));
  return box;
}

// 결과 맨 위 요약. 이름이 이어진 작년 합격선이 있는 전형만, 최저를 못 맞추면 뺀다.
function overview(cards, grade) {
  const groups = { in: [], over: [], out: [] };
  const latest = Math.max(...cards.flatMap((c) => (c.results || []).filter((r) => gradeCut(r) != null).map((r) => r.result_year)));
  for (const { name, programs, results } of cards) {
    if (!results) continue;
    const { linked, others } = linkResults(programs, results);
    const many = new Set(programs.map((p) => p.unit)).size > 1;
    const label = (x) => `${name.replace(/대학교$/, '대')} ${many || x.members?.length ? `${shortUnit(x.unit)} ` : ''}`;
    for (const r of renamedResults(linked, others)) {
      if (typeName(r) === '논술' || /논술/.test(r.program_name)) continue;
      const cut = gradeCut(r);
      groups[compareCut(grade, cut).side].push({ cut, related: programs.every((p) => p.same === false), text: `${label(r)}${cut} [작년 이름: ${r.program_name}]${r.result_year < latest ? ` (${r.result_year}년)` : ''}` });
    }
    for (const { program: p, rows } of linked) {
      const newest = rows.find((r) => gradeCut(r) != null);
      for (const row of newest ? rows.filter((r) => r.result_year === newest.result_year && gradeCut(r) != null) : []) {
      const cut = gradeCut(row);
      const found = compareCut(grade, cut);
      if (!found || p.judged.status === 'fail') continue;
      const kind = typeName(p);
      // 논술은 내신이 아니라 논술 시험으로 정해지므로 내신 합격선으로 안쪽·바깥쪽을 말하지 않는다.
      if (kind === '논술' || /논술/.test(p.program_name)) continue;
      const plain = plainName(p);
      groups[found.side].push({ cut, related: p.same === false, text: `${label(p)}${plain}${kind && !plain.includes(kind) ? ` (${kind})` : ''} ${cut}${pastUnit(row, p) ? ` [작년 ${row.unit}]` : ''}${p.same === false ? ' · 관련 학과' : ''}${row.result_year < latest ? ` (${row.result_year}년)` : ''}${p.judged.status === 'check' ? ' · 최저 원문 확인' : ''}` });
      }
    }
  }
  if (!groups.in.length && !groups.over.length && !groups.out.length) return null;
  const box = el('section', null, 'susi-overview');
  box.append(el('h4', '한눈에 보기'));
  for (const [side, title] of [['in', '작년 합격선 안쪽'], ['over', '걸침 (석차를 넣어 확인)'], ['out', '작년 합격선 바깥쪽']]) {
    const list = groups[side].sort((a, b) => a.related - b.related || b.cut - a.cut);
    if (!list.length) continue;
    const row = el('div', null, `susi-over-${side}`);
    row.append(el('strong', `${title} ${list.length}개`));
    const ul = el('ul'); for (const x of list.slice(0, 15)) ul.append(el('li', x.text));
    if (list.length > 15) ul.append(el('li', `그 밖의 ${list.length - 15}개는 아래 대학별 표에 있어요`));
    row.append(ul); box.append(row);
  }
  box.append(el('small', '숫자는 가장 최근 합격선(70% 컷)이에요. [작년 이름]은 2028 전형과 이름이 달라 같은 전형인지 표에서 확인해야 해요. 지역인재는 자격이 되는 학생만 지원할 수 있어요. 수능최저가 부족하거나 작년 자료가 없는 전형, 논술 시험으로 정해지는 논술전형은 빠져 있어요. 합격 확률이 아니에요.'));
  return box;
}

function universityCard(name, region, programs, results, grade, withSpecial) {
  const card = el('article', null, 'susi-card');
  const units = [...new Set(programs.map((p) => p.unit))];
  const title = el('h4', name);
  title.append(el('small', ` ${region}${units.length === 1 ? ` · ${units[0]}` : ''}`));
  card.append(title);
  const table = el('table', null, 'data-table');
  const head = el('tr');
  for (const t of ['2028 전형', '수능최저', '작년 컷']) head.append(el('th', t));
  table.append(head);
  const { linked, others } = results ? linkResults(programs, results) : { linked: programs.map((program) => ({ program, rows: [] })), others: [] };
  const seen = others.filter((r) => withSpecial || !isSpecial(r));
  const named = (r) => (units.length > 1 || unitDetail(r.unit) ? ` · ${r.unit}` : '');
  const other = seen.map((r) => ({ r, cut: gradeCut(r) })).filter((x) => x.cut != null);
  // 등급 기준을 밝히지 않은 자료는 값만 보여 주고 내신과 비교하지 않는다.
  const loose = seen.filter((r) => r.final_cut_70 != null && /미표기/.test(r.score_basis || ''));
  // 작년 합격선이 있는 전형을 먼저, 자격이 필요한 지역의사 전형을 나중에 보여 준다
  const order = ({ program: p, rows }) => (regionKind(p) === '지역의사' ? 2 : rows.some((r) => gradeCut(r) != null) ? 0 : 1);
  for (const { program: p, rows } of linked.sort((a, b) => (a.program.same === false) - (b.program.same === false) || a.program.unit.localeCompare(b.program.unit, 'ko') || order(a) - order(b) || (b.program.quota || 0) - (a.program.quota || 0))) {
    const tr = el('tr');
    const first = el('td', p.program_name);
    const kind = typeName(p);
    const extra = [kind && !p.program_name.includes(kind) && `${kind}전형`, p.same === false && '관련 학과', units.length > 1 && p.unit, p.members?.length && `${p.members.join(', ')} 포함`, p.campus !== '본교' && p.campus, quota(p), regionKind(p) && `${regionKind(p)} 자격 필요`].filter(Boolean).join(' · ');
    first.append(el('small', extra));
    tr.append(first, minimumCell(p.judged), cutCell(rows, grade, other.length + loose.length > 0 && regionKind(p) !== '지역의사', p));
    table.append(tr);
  }
  const wrap = el('div', null, 'data-table-wrap');
  wrap.append(table);
  card.append(wrap);
  if (!results) card.append(el('p', '작년 입결을 불러오지 못했어요. 다시 찾아 주세요.', 'compass-warn'));
  if (other.length) {
    card.append(el('p', '이름이나 세부 전공이 다르거나 교과·종합을 구분할 수 없는 작년 전형', 'susi-other-title'));
    const list = el('ul', null, 'susi-other');
    for (const { r, cut } of other) list.append(el('li', `${year(r)} ${r.program_name}${named(r)}${r.campus ? ` (${r.campus})` : ''}: ${cut} → ${compareCut(grade, cut).text}`));
    card.append(list);
  }
  if (loose.length) {
    card.append(el('p', '등급 기준이 원문에 없어 비교하지 않은 작년 자료 (70% 컷)', 'susi-other-title'));
    const list = el('ul', null, 'susi-other');
    for (const r of loose) list.append(el('li', `${year(r)} ${r.program_name}${named(r)}: ${Number(r.final_cut_70)}`));
    card.append(list);
  }
  const more = el('details');
  more.append(el('summary', '전형방법과 수능최저 원문'));
  for (const p of programs) {
    const item = el('p');
    item.append(el('strong', `${p.program_name} `), document.createTextNode(`전형방법: ${p.method || '미확인'} / 수능최저: ${p.csat_minimum || '미확인'}`));
    more.append(item);
  }
  card.append(more);
  return card;
}

// 고른 대학을 한 표에서 견준다. 인원은 표에 나온 전형을 더한 값이다.
function compareTable(cards) {
  const table = el('table', null, 'data-table'); const head = el('tr');
  for (const t of ['대학', '전형·인원', '수능최저', '작년 컷']) head.append(el('th', t));
  table.append(head);
  for (const c of cards) {
    const { linked } = c.results ? linkResults(c.programs, c.results) : { linked: [] };
    const cuts = linked.filter(({ program: p }) => !/논술/.test(`${typeName(p)}${p.program_name}`)).map(({ rows }) => rows.map(gradeCut).find((x) => x != null)).filter((x) => x != null).sort((a, b) => a - b);
    const known = c.programs.filter((p) => p.quota != null); const count = (s) => c.programs.filter((p) => p.judged.status === s).length;
    const tr = el('tr'); const cell = (main, small) => { const td = el('td', main); if (small) td.append(el('small', small)); tr.append(td); };
    cell(c.name.replace(/대학교$/, '대'), c.region);
    cell(`${c.programs.length}개`, known.length ? `${known.reduce((n, p) => n + p.quota, 0)}명${known.length < c.programs.length ? ' + 인원 미정' : ''}` : '인원 원문 확인');
    cell([['met', '충족'], ['none', '최저 없음'], ['fail', '부족'], ['check', '원문 확인']].filter(([k]) => count(k)).map(([k, t]) => `${t} ${count(k)}`).join(', '));
    cell(!cuts.length ? '자료 없음' : cuts[0] === cuts.at(-1) ? `${cuts[0]}` : `${cuts[0]} ~ ${cuts.at(-1)}`);
    table.append(tr);
  }
  const box = el('section', null, 'susi-compare'); const wrap = el('div', null, 'data-table-wrap'); wrap.append(table);
  box.append(el('h4', '대학 비교'), wrap); return box;
}

// 화면에 보이는 상담 결과를 출력물 항목으로 옮긴다. 접어 둔 칸은 넣지 않는다.
function reportSections(intro, view, memo) {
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

export function buildSusiView(db, printResult, user) {
  const body = el('div', null, 'susi-body');
  body.append(el('p', '내신과 모의고사 등급으로 2028학년도 수시 전형의 수능최저와 작년 합격선을 함께 봅니다. 입력한 성적은 이 기기에만 저장되고, 합격 확률은 제공하지 않습니다.', 'pilot-note'));
  const form = el('form', null, 'filters');
  const field = (label, input, parent = form) => { const w = el('label', label); w.append(input); parent.append(w); return input; };
  const select = (options, value) => {
    const s = el('select');
    for (const [v, t] of options) { const o = el('option', t); o.value = v; s.append(o); }
    s.value = value;
    return s;
  };
  const number = (placeholder, min, max, step = 'any') => {
    const i = el('input'); i.type = 'number'; i.min = min; if (max) i.max = max; i.step = step; i.placeholder = placeholder; i.inputMode = 'decimal';
    return i;
  };
  const grades = Array.from({ length: 9 }, (_, i) => [String(i + 1), `${i + 1}등급`]);
  const system = field('내신 등급제', select([['5', '5등급제 (현재 고1·고2)'], ['9', '9등급제 (고3·졸업생)']], '5'));
  const average = field('내신 평균 등급', number('예: 1.3', 1, 9)); average.required = true;
  const unit = field('희망 학과 (대학 이름을 함께 적으면 그 대학만)', el('input')); unit.type = 'search'; unit.placeholder = '예: 간호학과, 서울대 연세대 경영'; unit.required = true;

  const rank = el('details', null, 'susi-rank');
  rank.append(el('summary', '석차를 아는 과목 넣기 (선택)'), el('p', '석차와 수강자 수를 넣으면 5등급제 내신의 범위가 좁아져요. 동점자는 고려하지 않아요.', 'source-note'));
  const credits = field('내신 평균에 들어간 전체 학점', number('예: 80', 1), rank);
  const rows = el('div');
  const addRow = () => {
    const row = el('div', null, 'susi-rank-row');
    for (const [label, hint] of [['학점', '4'], ['석차', '8'], ['수강자 수', '200']]) { const i = field(label, number(hint, 1), row); i.dataset.rank = label; }
    rows.append(row);
  };
  addRow();
  const add = el('button', '과목 추가', 'ghost'); add.type = 'button'; add.addEventListener('click', addRow);
  rank.append(rows, add);
  form.append(rank);
  const syncRank = () => { rank.hidden = system.value !== '5'; average.max = system.value; };
  system.addEventListener('change', syncRank); syncRank();

  const exam = {};
  const mockBox = el('fieldset', null, 'susi-mock');
  mockBox.append(el('legend', '모의고사 등급'));
  form.append(mockBox);
  for (const [key, label] of [['korean', '국어'], ['math', '수학'], ['english', '영어'], ['social', '사회탐구'], ['science', '과학탐구']]) exam[key] = field(label, select(grades, '3'), mockBox);
  exam.history = field('한국사', select([['', '모름'], ...grades], ''), mockBox);

  const regionBox = el('fieldset', null, 'susi-regions');
  regionBox.append(el('legend', '희망 지역'));
  for (const name of REGIONS) {
    const label = el('label'); const box = el('input'); box.type = 'checkbox'; box.value = name; box.checked = name === '전북';
    label.append(box, document.createTextNode(name)); regionBox.append(label);
  }
  form.append(regionBox);
  const check = (text) => { const label = el('label', null, 'susi-check'); const box = el('input'); box.type = 'checkbox'; label.append(box, document.createTextNode(text)); form.append(label); return box; };
  const onlyMet = check('수능최저가 부족한 전형은 빼기');
  const special = check('농어촌·기회균형 같은 특별전형도 보기');
  const submit = el('button', '수시 전형 찾기');
  form.append(submit);
  let run = 0;
  const result = el('div', null, 'compass-result');
  result.setAttribute('role', 'status');
  body.append(form, result);
  const setRows = (count) => { rows.replaceChildren(); for (let i = 0; i < Math.min(Math.max(count, 1), 30); i++) addRow(); };
  const blank = readFields(form);
  const kept = keepInputs({ user, name: 'susi', box: form, read: () => ({ rows: rows.children.length, values: readFields(form) }),
    write: (old) => {
      setRows(old.rows);
      if (!writeFields(form, old.values)) setRows(1);
      rank.open = [...rank.querySelectorAll('input')].some((i) => i.value);
      syncRank();
    },
    reset: () => { run += 1; submit.disabled = false; setRows(1); writeFields(form, blank); syncRank(); result.replaceChildren(); } });
  form.append(kept.clear);

  const cache = new Map();
  const once = (key, load) => {
    if (!cache.has(key)) cache.set(key, load().catch((error) => { cache.delete(key); throw error; }));
    return cache.get(key);
  };
  async function pages(name, args, limit) {
    const all = [];
    for (let offset = 0; offset < 3000; offset += limit) {
      const res = await db.rpc(name, { ...args, p_limit: limit, p_offset: offset });
      if (res.error) throw res.error;
      all.push(...(res.data?.records || []));
      if (!res.data?.has_more) return all;
    }
    throw new Error('too_many');
  }
  const universities = () => once('universities', () => pages('edu_public_list_universities', { p_query: '' }, 50));
  const programsOf = (word) => once(`p:${word}`, () => pages('edu_public_list_programs', { p_filter: { admission_year: 2028, round: 'susi', query: word } }, 50));
  const programsAt = (id) => once(`u:${id}`, () => pages('edu_public_list_programs', { p_filter: { admission_year: 2028, round: 'susi', university_id: id } }, 50));
  const resultsOf = (name) => once(`r:${name}`, async () => {
    const res = await db.rpc('edu_member_list_results', { p_university: name, p_year: null });
    if (res.error) throw res.error;
    return (res.data || []).filter((r) => r.state === 'published' && r.round === 'susi');
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const mine = ++run;
    const say = (text) => result.replaceChildren(el('p', text, 'empty-state'));
    const ranked = system.value === '5' ? [...rows.children].map((row) => {
      const [credit, place, total] = [...row.querySelectorAll('input')].map((i) => i.value.trim());
      return { credit, place, total };
    }).filter((r) => r.credit || r.place || r.total).map((r) => ({ credit: Number(r.credit), rank: Number(r.place), total: Number(r.total) })) : [];
    const grade = schoolGrade({ system: Number(system.value), average: Number(average.value), ranked, credits: Number(credits.value) });
    if (grade.error) { say(grade.error); return; }
    let chosen = [...regionBox.querySelectorAll('input:checked')].map((i) => i.value);
    const wanted = unit.value.trim();
    if (!wanted) { say('희망 학과나 대학을 적어 주세요.'); return; }
    const mock = Object.fromEntries(Object.entries(exam).map(([k, s]) => [k, s.value ? Number(s.value) : null]));
    submit.disabled = true;
    result.replaceChildren(el('p', '전형과 작년 입결을 찾는 중…', 'source-note'));
    try {
      const list = await universities();
      const { schools, field: department, missing, areas } = pickSchools(list, wanted);
      // '전북 간호'처럼 지역을 적으면 그 지역만 본다.
      if (areas.length) chosen = areas;
      if (mine !== run) return;
      if (missing.length) { say(`'${missing.join(', ')}'를 대학 목록에서 찾지 못했어요. 대학 이름을 확인해 주세요. (예: 서울대 경영)`); return; }
      if (!schools.length && !department) { say('희망 학과나 대학을 적어 주세요.'); return; }
      if (!schools.length && !chosen.length) { say('희망 지역을 하나 이상 고르거나 대학 이름을 함께 적어 주세요.'); return; }
      const keywords = departmentKeywords(NICK[department] || department);
      const family = familyOf(department);
      const found = await Promise.all(schools.length ? schools.map((u) => programsAt(u.id)) : searchWords(keywords, family).map(programsOf));
      const home = new Map(list.map((u) => [u.name, u.region]));
      const all = [...new Map(found.flat().map((p) => [p.id, p])).values()]
        .map((p) => ({ ...p, region: campusRegion(p, home.get(p.university)), ...(department ? matchUnit(p.university, p.unit, keywords, family) : { same: true, members: [] }) }))
        .filter((p) => (schools.length || chosen.includes(p.region)) && !/제외/.test(p.unit) && p.same != null);
      const shown = all.filter((p) => special.checked || !isSpecial(p)).map((p) => ({ ...p, judged: judgeMinimum(p.csat_minimum, mock) }));
      const kept = shown.filter((p) => !onlyMet.checked || p.judged.status !== 'fail');
      const cards = [...new Map(kept.map((p) => [`${p.region}|${p.university}`, { name: p.university, region: p.region }])).values()]
        .sort((a, b) => (schools.length ? schools.findIndex((u) => u.name === a.name) - schools.findIndex((u) => u.name === b.name) : chosen.indexOf(a.region) - chosen.indexOf(b.region)) || a.name.localeCompare(b.name, 'ko'));
      const names = [...new Set(cards.map((c) => c.name))];
      const loaded = new Map();
      const queue = [...names];
      await Promise.all(Array.from({ length: 5 }, async () => {
        for (let name = queue.shift(); name; name = queue.shift()) loaded.set(name, await resultsOf(name).catch(() => null));
      }));
      if (mine !== run) return;
      const intro = el('div', null, 'susi-intro'); const view = el('div', null, 'susi-view');
      const title = el('h3', `${wanted} 수시 상담`); const scope = el('span', schools.length ? `대학 ${schools.map((u) => u.name).join('·')}` : `지역 ${chosen.join('·')}`);
      result.replaceChildren(title, intro);
      const first = el('p'); intro.append(first); first.append(scope, document.createTextNode(` / 모의고사 국${mock.korean} 수${mock.math} 영${mock.english} 사${mock.social} 과${mock.science}${mock.history ? ` 한국사${mock.history}` : ''}`));
      if (grade.exact) intro.append(el('p', `내신 ${average.value} (9등급제). 작년 합격선과 같은 등급제로 비교했어요. 2028학년도에는 졸업생이므로 졸업연도 제한과 내신 환산 방법을 모집요강에서 확인하세요.`));
      else intro.append(el('p', `내신 ${average.value} (5등급제) → 9등급제로는 ${grade.low === grade.high ? grade.low : `${grade.low} ~ ${grade.high}`} ${grade.low === grade.high ? '' : '사이'}`, 'compass-total'),
        el('p', '작년 합격선은 모두 9등급제예요. 5등급제 내신은 정확한 한 값으로 바꿀 수 없어서 가능한 범위로만 비교해요. 석차를 넣으면 범위가 좁아져요.', 'compass-warn'));
      if (!names.length) { result.append(el('p', all.length ? '조건에 맞는 전형이 없어요. 아래 선택 칸을 바꿔 보세요.' : `${schools.length ? '이 대학' : '이 지역'}에서 그 학과의 수시 전형을 찾지 못했어요. 학과 이름을 짧게 적어 보세요. (예: 간호)`, 'empty-state')); return; }
      // 볼 대학을 고르면 표와 비교, 출력, PDF가 모두 그 대학만 보여 준다.
      const picked = new Set(); const on = (name) => !picked.size || picked.has(name);
      const picker = el('div', null, 'susi-pick'); const chips = el('div', null, 'mbti-topics'); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', '볼 대학 고르기');
      picker.append(el('h4', '볼 대학 고르기'), el('p', '누른 대학만 보여요. 여러 곳을 골라 비교할 수 있고, 출력과 PDF도 고른 대학만 나와요.', 'source-note'), chips);
      const drawChips = () => {
        const chip = (text, pressed, act) => { const b = el('button', text); b.type = 'button'; b.setAttribute('aria-pressed', String(pressed)); b.addEventListener('click', () => { act(); const at = chips.scrollTop; drawChips(); chips.scrollTop = at; draw(); [...chips.children].find((x) => x.textContent === text)?.focus({ preventScroll: true }); }); return b; };
        chips.replaceChildren(chip('전체', !picked.size, () => picked.clear()), ...names.map((n) => chip(n.replace(/대학교(?=$|\()/, '대'), picked.has(n), () => { if (!picked.delete(n)) picked.add(n); if (picked.size === names.length) picked.clear(); })));
      };
      const draw = () => {
        const using = kept.filter((p) => on(p.university));
        view.replaceChildren();
        // 학생에게 주는 출력물에 고르지 않은 대학이 남지 않게 제목과 조건도 바꾼다.
        const only = names.filter(on);
        title.textContent = picked.size ? `${only.length <= 3 ? only.map((n) => n.replace(/대학교(?=$|\()/, '대')).join('·') : `${only.length}개 대학`}${department ? ` ${department}` : ''} 수시 상담` : `${wanted} 수시 상담`;
        scope.textContent = picked.size || schools.length ? `대학 ${only.join('·')}` : `지역 ${chosen.join('·')}`;
        view.append(el('p', `${new Set(using.map((p) => p.university)).size}개 대학, 전형 ${using.length}개${!picked.size && all.length > shown.length ? ` (특별전형 ${all.length - shown.length}개는 숨김)` : ''}`, 'source-note'));
        const cardsOf = (programs) => cards.map((c) => ({ ...c, results: loaded.get(c.name), programs: foldRegionDoctor(programs.filter((p) => p.university === c.name && p.region === c.region)) })).filter((c) => c.programs.length);
        const show = (box, list) => {
          const chart = list.length <= 8 ? cutChart(list, grade) : null; if (chart) box.append(chart);
        if (list.length > 1 && list.length <= 8) box.append(compareTable(list));
          const top = overview(list, grade);
          if (top) box.append(top);
          for (const c of list) box.append(universityCard(c.name, c.region, c.programs, c.results, grade, special.checked));
        };
        const parts = splitPrograms(using);
        if (using.some((p) => p.members.length)) view.append(el('p', "계열이나 단과대학으로 묶어 뽑는 곳은 인원이 여러 학과를 합친 수예요. 합격선도 계열 전체의 값이고, 작년에 학과를 따로 뽑은 곳만 '작년 학과 이름'의 값이에요.", 'source-note'));
        if (parts.main.length) show(view, cardsOf(parts.main));
        else view.append(el('p', `${schools.length || picked.size ? '이 대학' : '이 지역의 4년제 대학'}에서는 '${department}'라는 이름의 전형을 찾지 못했어요. 아래에서 비슷한 학과나 전문대를 확인하세요.`, 'empty-state'));
        let folded = false;
        for (const [programs, title, note] of [
          [parts.related, '관련 학과', '이름이 다른 비슷한 학과예요. 배우는 내용은 대학마다 달라요.'],
          [parts.college, '전문대', '전문대의 희망 학과와 관련 학과예요. 합격선 자료가 없는 곳이 많아요.'],
        ]) {
          if (!programs.length) continue;
          const list = cardsOf(programs);
          const box = el('details', null, 'susi-more');
          box.open = !parts.main.length && !folded;
          folded = true;
          box.append(el('summary', `${title} 보기 (${list.length}개 대학, 전형 ${programs.length}개)`), el('p', note, 'source-note'));
          show(box, list);
          view.append(box);
        }
        for (const t of ['작년 컷은 대학이 발표한 70% 컷이에요. 최종등록자 가운데 위에서 70% 지점 학생의 내신이에요. 숫자가 작을수록 좋은 성적이고, 대학마다 내신 계산 방법이 달라요.', '종합전형은 내신보다 학생부 내용이 중요해요. 합격선만으로 판단하지 마세요.', "'원문 확인'은 수능최저 문장을 자동으로 판정하지 않은 전형이에요. 충족 여부는 원문을 읽고 판단하세요."]) view.append(el('p', `· ${t}`, 'source-note'));
        const used = cards.filter((c) => on(c.name)).flatMap((c) => (c.results || []).filter((r) => r.state === 'published' && r.round === 'susi' && using.some((p) => p.university === c.name && pastOf(p, r))));
        if (used.length) view.append(el('p', resultSource(used), 'source-note'));
        if (folded) view.append(el('p', '관련 학과와 전문대는 펼쳐 둔 것만 출력돼요.', 'source-note'));
      };
      if (names.length > 1) { drawChips(); result.append(picker); }
      result.append(view); draw();
      const actions = el('div', null, 'susi-actions'); const print = el('button', '출력 · PDF 저장'); print.type = 'button';
      const state = el('p', null, 'source-note susi-screen'); state.setAttribute('role', 'status');
      print.addEventListener('click', () => { state.textContent = ''; printResult(result, async ({ name, memo }) => {
        print.disabled = true; state.textContent = 'PDF를 만드는 중…';
        try {
          const { reportPages, reportPdf } = await import('./mbti-report.js?v=cmp109');
          const only = names.filter(on).map((n) => n.replace(/대학교(?=$|\()/, '대')); const heading = department || (only.length <= 3 ? only.join('·') : `${only.length}개 대학`);
          const pages = await reportPages({ lead: '수시 상담', heading: `${department && only.length <= 3 ? `${only.join('·')} ` : ''}${heading}`, student: name.replace(/\s+/g, ' ').replace(/\s*학생$/, ''), sections: reportSections(intro, view, memo), closing: '상담용 참고 자료이며 합격을 보장하지 않습니다. 최종 지원은 대학 모집요강을 확인한 뒤 결정하세요.' });
          const url = URL.createObjectURL(reportPdf(pages)); const a = el('a'); a.href = url; a.download = `청라-수시상담-${[picked.size ? title.textContent.replace(/ 수시 상담$/, '') : wanted, name].filter(Boolean).join('-').replace(/[^0-9A-Za-z가-힣-]+/g, '')}.pdf`; a.target = '_blank'; a.rel = 'noopener';
          document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 120000);
          state.textContent = `${pages.length}쪽 PDF를 만들었어요. 아이폰에서는 공유 메뉴에서 파일에 저장할 수 있어요.`;
        } catch { state.textContent = 'PDF를 만들지 못했어요. 다시 눌러 주세요.'; } finally { print.disabled = false; }
      }); });
      actions.append(print, state); result.append(actions);
    } catch {
      if (mine === run) say('자료를 불러오지 못했어요. 인터넷을 확인하고 다시 찾아 주세요.');
    } finally { if (mine === run) submit.disabled = false; }
  });
  return body;
}
