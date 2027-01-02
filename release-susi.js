// 수시 상담 화면 (원장 전용 합격나침반 안). 입력값은 이 기기에만 남긴다(compass-keep.js). 입결은 edu_member_list_results로 읽기만 한다.
import { basisNote, campusRegion, cutsOf, foldRegionDoctor, gradeCut, isSpecial, judgeCuts, judgeMinimum, linkResults, regionKind, pastOf, renamedResults, sameUnit, schoolGrade, typeName, unitDetail, yearsOf } from './susi-consult.js?v=compass94';
import { keepInputs, readFields, writeFields } from './compass-keep.js?v=compass94';
import { departmentKeywords, resultSource } from './compass-consult.js?v=compass94';
import { buildPicker, reportActions, shortSchool } from './pick-report.js?v=compass94';
import { pickSchools } from './school-search.js?v=cmp132';
import { chartBox, drawCuts, gradeAxis } from './susi-chart.js?v=compass94';
import { inScope, programInScope } from './compass-scope.js?v=compass94';
import { campusOfProgram } from './compass-campus.js?v=compass94';
import { NICK, familyOf, matchUnit, searchWords, splitPrograms } from './susi-units.js?v=compass94';

const el = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text != null) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};
const REGIONS = ['전북', '서울', '경기', '인천', '강원', '대전', '세종', '충북', '충남', '광주', '전남', '대구', '경북', '부산', '울산', '경남', '제주'];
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
  const found = judgeCuts(grade, yearsOf(rows));
  usable.forEach(({ r, cut }, i) => {
    td.append(el(i ? 'small' : 'strong', `${year(r)} ${cut}`));
    if (!i) td.append(el('small', `${found.say} (${found.more})`, 'susi-gap'));
    if (cutsOf(r).length > 1) td.append(el('small', `50% 컷은 ${Number(r.final_cut_50)} (성적 순서와 달라요)`));
    if (!i && basisNote(r)) td.append(el('small', basisNote(r)));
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
      const years = yearsOf(past);
      if (!years.length) { without += 1; continue; }
      const plain = plainName(p);
      const minimum = { none: '최저 없음', met: '최저 충족', fail: '최저 부족', check: '최저 원문 확인' }[p.judged.status];
      rows.push({ name: `${units.size > 1 ? `${shortUnit(p.unit)} ` : ''}${plain}${kind && !plain.includes(kind) ? ` (${kind})` : ''}`, sub: [minimum, regionKind(p) && `${regionKind(p)} 자격`].filter(Boolean).join(' · '), quota: p.quota == null ? null : Number(p.quota), years, ...judgeCuts(grade, years) });
    }
    if (rows.length) groups.push({ name: c.name, note: `${c.region}${units.size === 1 ? ` · ${[...units][0]}` : ''}`, rows: rows.sort((a, b) => Math.max(...b.years[0].cuts) - Math.max(...a.years[0].cuts)) });
  }
  const total = groups.reduce((n, g) => n + g.rows.length, 0);
  if (!total) return null;
  if (total > CHART_ROWS) {
    const box = el('section', null, 'susi-chart'); box.append(el('h4', '내신과 작년 합격선'));
    box.append(el('small', `전형이 ${total}개라 그래프로 그리기에는 많아요. 대학을 몇 곳만 고르거나 학과를 함께 적어 주세요.`)); return box; }
  const axis = gradeAxis(groups, grade); const label = `전형 ${total}개의 작년 합격선과 학생 내신 비교. 같은 숫자가 아래 대학별 표에 있어요.`;
  return chartBox('내신과 작년 합격선', { groups, label, perPage: 11, draw: (g, w) => drawCuts(g, grade, w, axis), note: `학생 내신이 초록에 있으면 작년 합격선보다 좋고, 붉은색에 있으면 부족해요.${grade.high - grade.low < 0.005 ? ' 노란색은 해마다 바뀌는 폭 안이라 단정할 수 없어요.' : ' 두 색에 걸치면 아직 알 수 없으니 석차를 넣어 주세요.'} 합격선은 작년 등록자 100명 가운데 70등쯤의 내신(70% 컷)이고, 올해 합격을 보장하지 않아요.${without ? ` 비교할 작년 합격선이 없는 전형 ${without}개는 아래 표에만 있어요.` : ''}` });
}

// 결과 맨 위 요약. 이름이 이어진 작년 합격선이 있는 전형만, 최저를 못 맞추면 뺀다.
function overview(cards, grade, rankButton) {
  const groups = { in: [], near: [], over: [], out: [] };
  const latest = Math.max(...cards.flatMap((c) => (c.results || []).filter((r) => gradeCut(r) != null).map((r) => r.result_year)));
  for (const { name, programs, results } of cards) {
    if (!results) continue;
    const { linked, others } = linkResults(programs, results);
    const many = new Set(programs.map((p) => p.unit)).size > 1;
    const label = (x) => `${name.replace(/대학교$/, '대')} ${many || x.members?.length ? `${shortUnit(x.unit)} ` : ''}`;
    for (const r of renamedResults(linked, others)) {
      if (typeName(r) === '논술' || /논술/.test(r.program_name)) continue;
      const cut = gradeCut(r);
      groups[judgeCuts(grade, yearsOf([r])).side].push({ cut, related: programs.every((p) => p.same === false), text: `${label(r)}${cut} [작년 이름: ${r.program_name}]${r.result_year < latest ? ` (${r.result_year}년)` : ''}` });
    }
    for (const { program: p, rows } of linked) {
      const newest = rows.find((r) => gradeCut(r) != null);
      for (const row of newest ? rows.filter((r) => r.result_year === newest.result_year && gradeCut(r) != null) : []) {
      const cut = gradeCut(row);
      const found = judgeCuts(grade, [{ year: row.result_year, cuts: cutsOf(row) }, ...yearsOf(rows.filter((r) => r.result_year < row.result_year))]);
      if (!found || p.judged.status === 'fail') continue;
      const kind = typeName(p);
      // 논술은 내신이 아니라 논술 시험으로 정해지므로 내신 합격선과 견주지 않는다.
      if (kind === '논술' || /논술/.test(p.program_name)) continue;
      const plain = plainName(p);
      groups[found.side].push({ cut, related: p.same === false, text: `${label(p)}${plain}${kind && !plain.includes(kind) ? ` (${kind})` : ''} ${cut}${found.side === 'near' ? ` · ${found.say}` : ''}${pastUnit(row, p) ? ` [작년 ${row.unit}]` : ''}${p.same === false ? ' · 관련 학과' : ''}${row.result_year < latest ? ` (${row.result_year}년)` : ''}${p.judged.status === 'check' ? ' · 최저 원문 확인' : ''}` });
      }
    }
  }
  if (!Object.values(groups).some((g) => g.length)) return null;
  const box = el('section', null, 'susi-overview');
  box.append(el('h4', '한눈에 보기'));
  for (const [side, title] of [['in', '작년 합격선보다 좋아요'], ['near', '작년 합격선과 비슷하거나 해마다 달라요'], ['over', '아직 알 수 없어요'], ['out', '작년 합격선에 부족해요']]) {
    const list = groups[side].sort((a, b) => a.related - b.related || b.cut - a.cut);
    if (!list.length) continue;
    const row = el('div', null, `susi-over-${side}`);
    row.append(el('strong', `${title} ${list.length}개`));
    const ul = el('ul'); for (const x of list.slice(0, 15)) ul.append(el('li', x.text));
    if (list.length > 15) ul.append(el('li', `그 밖의 ${list.length - 15}개는 아래 대학별 표에 있어요`));
    row.append(ul); if (side === 'over') row.append(rankButton()); box.append(row);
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
    const extra = [kind && !p.program_name.includes(kind) && `${kind}전형`, p.same === false && '관련 학과', units.length > 1 && p.unit, p.members?.length && `${p.members.join(', ')} 포함`, campusOfProgram(p), quota(p), regionKind(p) && `${regionKind(p)} 자격 필요`].filter(Boolean).join(' · ');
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
    for (const { r, cut } of other) list.append(el('li', `${year(r)} ${r.program_name}${named(r)}${r.campus ? ` (${r.campus})` : ''}: ${cut} → ${judgeCuts(grade, yearsOf([r])).say}`));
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

export function buildSusiView(db, user) {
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
  const average = field('내신 평균 등급', number('예: 1.3', 1, 9)); 
  const unit = field('희망 학과 (대학 이름을 함께 적으면 그 대학만)', el('input')); unit.type = 'search'; unit.placeholder = '예: 간호학과, 서울대 연세대 경영'; unit.required = true;

  // 석차를 넣는 곳. 접어 두지 않고, 넣는 대로 9등급제로 몇 등급인지 바로 보여 준다.
  const rank = el('section', null, 'susi-rank');
  rank.append(el('h4', '과목별 석차 넣기'), el('p', '작년 합격선은 9등급제라서 석차가 있어야 정확히 견줄 수 있어요. 학생부나 성적표에 있는 학점, 석차, 수강자 수를 옮겨 적어 주세요. 같은 석차가 여럿이면 나를 포함한 인원을 동점자 칸에 적어요.', 'source-note'));
  const rows = el('div', null, 'susi-rank-rows');
  const START = 3; const MOST = 80;
  const addRow = () => {
    if (rows.children.length >= MOST) return;
    const row = el('div', null, 'susi-rank-row');
    const name = field('과목', el('input'), row); name.placeholder = `과목 ${rows.children.length + 1}`; name.maxLength = 20; name.dataset.rank = 'name';
    for (const [key, label, hint] of [['credit', '학점', '4'], ['rank', '석차', '8'], ['ties', '동점자', '1'], ['total', '수강자', '200']]) { const i = field(label, number(hint, 1), row); i.dataset.rank = key; }
    rows.append(row);
  };
  for (let i = 0; i < START; i++) addRow();
  const add = el('button', '과목 추가', 'ghost'); add.type = 'button'; add.addEventListener('click', addRow);
  const credits = field('전체 학점 (석차를 안 넣은 과목이 있을 때만)', number('예: 80', 1), rank);
  const live = el('p', null, 'susi-rank-live'); live.setAttribute('aria-live', 'polite');
  const again = el('button', '이 석차로 다시 계산'); again.type = 'submit';
  const tools = el('div', null, 'susi-rank-tools'); tools.append(add, again);
  rank.append(rows, credits.closest('label'), live, tools);
  const cells = (row) => Object.fromEntries([...row.querySelectorAll('input')].map((i) => [i.dataset.rank, i.value.trim()]));
  const rankedRows = () => (system.value !== '5' ? [] : [...rows.children].map(cells).filter((r) => r.credit || r.rank || r.total)
    .map((r) => ({ name: r.name, credit: Number(r.credit), rank: Number(r.rank), total: Number(r.total), ties: r.ties ? Number(r.ties) : 1 })));
  const currentGrade = () => schoolGrade({ system: Number(system.value), average: Number(average.value), ranked: rankedRows(), credits: Number(credits.value) });
  const span = (g) => (g.high - g.low < 0.005 ? `${g.low}등급` : `${g.low}~${g.high} 사이`);
  const showLive = () => {
    const list = rankedRows(); const whole = list.filter((r) => r.credit && r.rank && r.total);
    if (!whole.length) { live.textContent = ''; return; }
    if (whole.length < list.length) { live.textContent = `과목 ${whole.length}개를 넣었어요. 학점·석차·수강자를 모두 적은 과목만 계산해요.`; live.dataset.state = 'wait'; return; }
    const g = currentGrade(); live.dataset.state = g.error ? 'warn' : 'ok';
    live.textContent = g.error || `과목 ${list.length}개, ${g.known}학점${g.credits > g.known ? ` / 전체 ${g.credits}학점` : ''} → 9등급제로 ${span(g)}${average.value ? '' : ` (5등급제 평균 ${g.five[0] === g.five[1] ? g.five[0] : g.five.join('~')})`}`;
  };
  rows.addEventListener('input', () => { if ([...rows.lastElementChild.querySelectorAll('input')].some((i) => i.value)) addRow(); });
  // 결과에서 누르면 석차 칸으로 데려간다. 출력물에는 나오지 않는다.
  const rankButton = () => { const b = el('button', '석차 넣으러 가기', 'susi-rank-go'); b.type = 'button'; b.addEventListener('click', () => { rank.scrollIntoView({ block: 'start', behavior: 'smooth' }); [...rows.querySelectorAll('input')].find((i) => !i.value && i.dataset.rank === 'credit')?.focus({ preventScroll: true }); }); return b; };
  form.append(rank);
  const syncRank = () => { rank.hidden = system.value !== '5'; average.max = system.value; average.required = rank.hidden; showLive(); };
  system.addEventListener('change', syncRank); syncRank(); form.addEventListener('input', showLive);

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
  const setRows = (count) => { rows.replaceChildren(); for (let i = 0; i < Math.min(Math.max(count, START), MOST); i++) addRow(); };
  const blank = readFields(form);
  const kept = keepInputs({ user, name: 'susi', box: form, read: () => ({ rows: rows.children.length, values: readFields(form) }),
    write: (old) => {
      setRows(old.rows);
      if (!writeFields(form, old.values)) setRows(START);
      syncRank();
    },
    reset: () => { run += 1; submit.disabled = false; setRows(START); writeFields(form, blank); syncRank(); result.replaceChildren(); } });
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
    const ranked = rankedRows(); const grade = currentGrade();
    if (grade.error) { say(grade.error); return; }
    let chosen = [...regionBox.querySelectorAll('input:checked')].map((i) => i.value);
    const wanted = unit.value.trim();
    if (!wanted) { say('희망 학과나 대학을 적어 주세요.'); return; }
    const mock = Object.fromEntries(Object.entries(exam).map(([k, s]) => [k, s.value ? Number(s.value) : null]));
    submit.disabled = true;
    result.replaceChildren(el('p', '전형과 작년 입결을 찾는 중…', 'source-note'));
    try {
      const list = (await universities()).filter((u) => inScope(u.name));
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
        .filter((p) => programInScope(p) && (schools.length || chosen.includes(p.region)) && !/제외/.test(p.unit) && p.same != null);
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
      else {
        const mean = average.value || (grade.five[0] === grade.five[1] ? grade.five[0] : grade.five.join('~'));
        intro.append(el('p', `내신 ${mean} (5등급제) → 9등급제로는 ${span(grade)}`, 'compass-total'));
        const from = ranked.length ? `석차를 넣은 과목 ${ranked.length}개, ${grade.known}학점${grade.all ? '으로 모두 계산했어요.' : ` / 전체 ${grade.credits}학점. 나머지 과목은 가능한 범위로 잡았어요.`}` : '작년 합격선은 모두 9등급제예요. 5등급제 내신은 정확한 한 값으로 바꿀 수 없어서 가능한 범위로만 비교해요. 석차를 넣으면 범위가 좁아져요.';
        intro.append(el('p', from, grade.all ? 'source-note' : 'compass-warn')); if (!grade.all) intro.append(rankButton());
      }
      if (!names.length) { result.append(el('p', all.length ? '조건에 맞는 전형이 없어요. 아래 선택 칸을 바꿔 보세요.' : `${schools.length ? '이 대학' : '이 지역'}에서 그 학과의 수시 전형을 찾지 못했어요. 학과 이름을 짧게 적어 보세요. (예: 간호)`, 'empty-state')); return; }
      // 볼 대학을 고르면 표와 비교, 출력, PDF가 모두 그 대학만 보여 준다.
      const { box: picker, picked, on } = buildPicker(names, () => draw());
      const draw = () => {
        const using = kept.filter((p) => on(p.university));
        view.replaceChildren();
        // 학생에게 주는 출력물에 고르지 않은 대학이 남지 않게 제목과 조건도 바꾼다.
        const only = names.filter(on);
        title.textContent = picked.size ? `${only.length <= 3 ? only.map(shortSchool).join('·') : `${only.length}개 대학`}${department ? ` ${department}` : ''} 수시 상담` : `${wanted} 수시 상담`;
        scope.textContent = picked.size || schools.length ? `대학 ${only.join('·')}` : `지역 ${chosen.join('·')}`;
        view.append(el('p', `${new Set(using.map((p) => p.university)).size}개 대학, 전형 ${using.length}개${!picked.size && all.length > shown.length ? ` (특별전형 ${all.length - shown.length}개는 숨김)` : ''}`, 'source-note'));
        const cardsOf = (programs) => cards.map((c) => ({ ...c, results: loaded.get(c.name), programs: foldRegionDoctor(programs.filter((p) => p.university === c.name && p.region === c.region)) })).filter((c) => c.programs.length);
        const show = (box, list) => {
          const chart = list.length <= 8 ? cutChart(list, grade) : null; if (chart) box.append(chart);
        if (list.length > 1 && list.length <= 8) box.append(compareTable(list));
          const top = overview(list, grade, rankButton);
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
      if (names.length > 1) result.append(picker);
      result.append(view); draw();
      result.append(reportActions({ intro, view, kind: '수시 상담', scope: () => ({ only: names.filter(on), department, label: picked.size ? title.textContent.replace(/ 수시 상담$/, '') : wanted }) }));
    } catch {
      if (mine === run) say('자료를 불러오지 못했어요. 인터넷을 확인하고 다시 찾아 주세요.');
    } finally { if (mine === run) submit.disabled = false; }
  });
  return body;
}
