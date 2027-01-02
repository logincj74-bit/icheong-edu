// 합격나침반 '대학 찾기' 화면 (원장 전용). 점수는 이 기기에만 남기고 서버에는 저장하지 않으며, 입결은 읽기만 한다.
import { PERCENTILE_YEAR } from './compass-consult.js?v=compass96';
import { COMPASS_RULES_2027 } from './compass-rules-2027.js?v=compass96';
import { UNITS_2027 as ALL_UNITS_2027, quotaShort } from './compass-final-2027.js?v=compass96';
import { scopedUnits } from './compass-scope.js?v=compass96';
import { campusText } from './compass-campus.js?v=compass96';
import { COMPASS_RULES, COMPASS_UNITS as ALL_UNITS } from './compass-rules.js?v=compass96';
import { compareLines, scoreText, toPick } from './compass-combo.js?v=compass96';
import { keepInputs, readFields, writeFields } from './compass-keep.js?v=compass96';
import { admitsText, groupChange } from './compass-outlook.js?v=compass96';
import { REGION_NAMES, findPlaces, findPlacesNext } from './compass-find.js?v=compass96';
const COMPASS_UNITS = scopedUnits(ALL_UNITS); const UNITS_2027 = scopedUnits(ALL_UNITS_2027);
// 올해 뽑지 않는다고 공고한 학과는 추천하지 않는다.
const OPEN_2027 = Object.fromEntries(Object.entries(UNITS_2027).map(([name, list]) => [name, list.filter((u) => !u.closed)]));

const el = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text != null) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};
const signed = (v) => `${v > 0 ? '+' : ''}${v}`;
const short = (name) => name.replace(/대학교/, '대');
const SECTIONS = [
  ['조금 높음', '작년 합격선보다 조금 높아요', 'fit'],
  ['비슷', '작년 합격선과 비슷해요', 'reach'],
  ['여유', '작년 합격선보다 여유가 있어요', 'safe'],
  ['낮음', '작년 합격선보다 낮아요 (차이 8 이내만)', 'high'],
];
const FIRST = 10;
const REACH = -8;

export function buildFindView({ user, loadRows, resultSource, print, openDetail, combo, onScores }) {
  const view = el('div', null, 'compass-find');
  const intro = el('p', null, 'pilot-note');
  // 2027은 선택과목이 있는 올해 수능, 2028은 현재 고2가 보는 통합형 수능이다.
  const year = el('select'); year.setAttribute('aria-label', '학년도');
  for (const [value, text] of [['2027', '2027학년도 (고3·졸업생)'], ['2028', '2028학년도 (현재 고2)']]) { const o = el('option', text); o.value = value; year.append(o); }
  const yearLabel = el('label', '학년도', 'find-year'); yearLabel.append(year);
  view.append(intro, yearLabel);
  const form = el('form', null, 'find-form');
  const input = (label, min, max, required = true) => {
    const i = el('input'); i.type = 'number'; i.inputMode = 'numeric'; i.min = min; i.max = max; i.step = 1; i.required = required;
    i.setAttribute('aria-label', label); i.placeholder = label.split(' ').pop().replace('표준점수', '점수');
    return i;
  };
  const select = (label, options, blank) => {
    const s = el('select'); s.setAttribute('aria-label', label); s.required = Boolean(blank);
    for (const [value, text] of [...(blank ? [['', blank]] : []), ...options]) { const o = el('option', text); o.value = value; s.append(o); }
    return s;
  };
  const grades = Array.from({ length: 9 }, (_, i) => [String(i + 1), `${i + 1}등급`]);
  const line = (name, ...fields) => { const row = el('div', null, 'find-line'); const title = el('strong', name); row.append(title, ...fields); form.append(row); return title; };
  const TYPES = [['social', '사탐'], ['science', '과탐'], ['vocational', '직탐']];

  const f = {
    kT: select('국어 선택과목', [['', '선택과목'], ['화법과작문', '화법과작문'], ['언어와매체', '언어와매체']]),
    kS: input('국어 표준점수', 0, 200), kP: input('국어 백분위', 0, 100),
    mS: input('수학 표준점수', 0, 200), mP: input('수학 백분위', 0, 100),
    mT: select('수학 선택과목', [['probability', '확률과통계'], ['calculus', '미적분'], ['geometry', '기하']], '선택과목'),
    e: select('영어 등급', grades, '등급'), h: select('한국사 등급', grades, '등급'),
    aT: select('탐구 1 종류', TYPES), aS: input('탐구1 표준점수', 0, 100), aP: input('탐구1 백분위', 0, 100),
    bT: select('탐구 2 종류', TYPES), bS: input('탐구2 표준점수', 0, 100), bP: input('탐구2 백분위', 0, 100),
    aX: input('탐구1 전국최고점', 1, 100, false), bX: input('탐구2 전국최고점', 1, 100, false),
    kX: input('국어 전국최고점', 1, 200, false), mX: input('수학 전국최고점', 1, 200, false),
  };
  const heads = el('div', null, 'find-line find-heads'); const subjectHead = el('span', '과목'); heads.append(el('span'), el('span', '표준점수'), el('span', '백분위'), subjectHead); form.append(heads);
  line('국어', f.kS, f.kP, f.kT);
  line('수학', f.mS, f.mP, f.mT);
  const first = line('탐구 1', f.aS, f.aP, f.aT);
  const second = line('탐구 2', f.bS, f.bP, f.bT);
  line('영어', f.e);
  line('한국사', f.h);

  const regions = el('fieldset', null, 'susi-regions');
  regions.append(el('legend', '지역 (고르지 않으면 전국)'));
  const checks = REGION_NAMES.map((name) => {
    const label = el('label'); const c = el('input'); c.type = 'checkbox'; c.value = name;
    label.append(c, document.createTextNode(name)); regions.append(label);
    return c;
  });
  form.append(regions);
  const extra = el('details', null, 'find-extra');
  const extraTitle = el('summary'); const extraNote = el('p', null, 'source-note'); extra.append(extraTitle, extraNote);
  const maxRow = el('div', null, 'find-line find-max'); maxRow.append(el('strong', '최고점'), f.kX, f.mX, f.aX, f.bX);
  for (const [i, name] of [[f.kX, '국어'], [f.mX, '수학'], [f.aX, '탐구1'], [f.bX, '탐구2']]) i.placeholder = name;
  extra.append(maxRow); form.append(extra);
  const go = el('button', '갈 만한 대학 찾기'); go.className = 'find-go';
  form.append(go);
  const status = el('p', null, 'source-note'); status.setAttribute('role', 'status');
  const out = el('div', null, 'compass-result');
  view.append(form, status, out);

  let turn = 0;
  // 통합형 수능에는 선택과목이 없어 그 칸을 숨긴다.
  function showYear() {
    const next = year.value === '2028';
    turn += 1; out.replaceChildren(); status.textContent = '';
    const count = Object.keys(next ? COMPASS_UNITS : UNITS_2027).length;
    intro.textContent = next
      ? `모의고사 성적표를 넣으면 2028학년도에 뽑는 ${count}개 대학에서 갈 만한 학과를 찾아 줘요. 넣은 점수는 이 기기에만 저장돼요.`
      : `수능 성적표를 그대로 넣으면 ${count}개 대학에서 갈 만한 학과를 찾아 줘요. 넣은 점수는 이 기기에만 저장돼요.`;
    for (const s of [f.kT, f.mT, f.aT, f.bT]) { s.hidden = next; s.disabled = next; }
    subjectHead.hidden = next;
    form.classList.toggle('find-next', next);
    first.textContent = next ? '통합사회' : '탐구 1'; second.textContent = next ? '통합과학' : '탐구 2';
    extraTitle.textContent = next ? '충북대도 찾기 (선택)' : '충북대·전남대·경상국립대·서울과기대, 건국대 글로컬·대구가톨릭대·울산대·한림대 의대, 단국대 천안 의약계열도 찾기 (선택)';
    extraNote.textContent = `${next ? '충북대는' : '이 대학들은'} 과목별 전국 최고 표준점수를 써요. 네 칸을 모두 넣으면 함께 찾아요.`;
  }
  year.addEventListener('change', showYear);
  const blank = readFields(view);
  const kept = keepInputs({ user, name: 'find', box: view, read: () => readFields(view),
    write: (values) => { if (writeFields(view, values) && [f.kX, f.mX, f.aX, f.bX].some((i) => i.value)) extra.open = true; },
    reset: () => { writeFields(view, blank); showYear(); } });
  form.append(kept.clear);
  showYear();

  const n = (i) => Number(i.value);
  function readScores() {
    const name = (s) => s.selectedOptions[0].textContent;
    const next = year.value === '2028';
    return {
      korean: { elective: next ? '' : f.kT.value, standard: n(f.kS), percentile: n(f.kP), maxStandard: n(f.kX) },
      math: { type: next ? 'common' : f.mT.value, elective: next ? '' : name(f.mT), standard: n(f.mS), percentile: n(f.mP), maxStandard: n(f.mX), grade: 0 },
      english: { grade: n(f.e) }, history: { grade: n(f.h) }, secondLanguage: { grade: 0 },
      inquiry: [
        { name: next ? '통합사회' : name(f.aT), subject: '', type: next ? 'social' : f.aT.value, standard: n(f.aS), percentile: n(f.aP), maxStandard: n(f.aX) },
        { name: next ? '통합과학' : name(f.bT), subject: '', type: next ? 'science' : f.bT.value, standard: n(f.bS), percentile: n(f.bP), maxStandard: n(f.bX) },
      ],
    };
  }

  // 대학마다 한 번씩, 여섯 곳씩 읽는다. 실패한 대학은 이름을 알린다.
  async function loadAll(names, now) {
    const rows = []; const missed = []; let done = 0; const queue = [...names];
    await Promise.all(Array.from({ length: 6 }, async () => {
      while (queue.length) {
        const name = queue.shift();
        try { rows.push(...await loadRows(name)); } catch { missed.push(name); }
        done += 1; if (now === turn) status.textContent = `작년 결과를 불러오는 중… ${done}/${names.length}`;
      }
    }));
    return { rows, missed };
  }

  // 담은 곳이 바뀌면 화면에 있는 '담기' 단추를 모두 다시 그린다.
  const marks = [];
  combo.onChange(() => marks.forEach((f) => f()));

  function card(item, scores, y) {
    const li = el('li');
    const open = el('button', null, 'find-item'); open.type = 'button';
    const words = el('span');
    words.append(el('strong', `${short(item.university)} ${item.unit}`), el('small', [`${item.group}군`, item.quota ? quotaShort(item) : item.carry && '수시 이월이 있을 때만 모집', campusText(item.university, item.unit) || item.region].filter(Boolean).join(' · ')));
    const last = item.broad ? '' : admitsText(item.row);
    if (last) words.append(el('small', last));
    const moved = item.broad ? '' : groupChange(item.group, item.row);
    if (moved) words.append(el('small', moved, 'find-unsure'));
    for (const line of compareLines(item)) words.append(el('small', line.text, line.sure ? 'find-same' : 'find-unsure'));
    open.append(words, el('b', signed(item.diff)));
    open.addEventListener('click', () => openDetail(item, scores, y));
    const add = el('button', null, 'find-add'); add.type = 'button';
    const said = el('p', null, 'find-said'); said.setAttribute('role', 'status');
    const mark = () => { const on = combo.has(y, item); add.textContent = on ? '담김' : '담기'; add.setAttribute('aria-pressed', String(on)); add.setAttribute('aria-label', `${short(item.university)} ${item.unit} ${item.group}군에 ${on ? '담김' : '담기'}`); if (!on) said.textContent = ''; };
    add.addEventListener('click', () => { said.textContent = combo.put(toPick(item, y, scoreText(scores), scores)); });
    mark(); marks.push(mark);
    li.append(open, add, said);
    return li;
  }

  function show(found, scores, rows, missed, picked, y) {
    combo.refresh(y, found.found, scoreText(scores), scores);
    onScores?.(scores, y);
    const next = y === '2028';
    let group = '';
    const inRegion = (x) => !picked.length || picked.includes(x.region);
    const list = found.found.filter(inRegion);
    const bar = el('div', null, 'find-groups');
    const sections = el('div');
    const draw = () => {
      marks.length = 0;
      for (const b of bar.children) b.setAttribute('aria-pressed', String(b.value === group));
      sections.replaceChildren();
      const mine = list.filter((x) => !group || x.group === group);
      for (const [band, text, tone] of SECTIONS) {
        const items = mine.filter((x) => x.band === band && x.diff >= REACH);
        if (!items.length) continue;
        // 여유는 합격선에 가까운 학과부터, 나머지는 여유가 큰 학과부터
        if (band === '여유') items.reverse();
        const box = el('section', null, 'find-section');
        const head = el('h4'); head.append(el('span', band, `compass-badge ${tone}`), el('span', ` ${items.length}곳`));
        const ul = el('ul');
        items.slice(0, FIRST).forEach((x) => ul.append(card(x, scores, y)));
        box.append(head, el('p', text, 'source-note'), ul);
        if (items.length > FIRST) {
          const more = el('button', `${items.length - FIRST}곳 더 보기`, 'find-more'); more.type = 'button';
          more.addEventListener('click', () => { items.slice(FIRST).forEach((x) => ul.append(card(x, scores, y))); more.remove(); });
          box.append(more);
        }
        sections.append(box);
      }
      if (!sections.children.length) sections.append(el('p', '이 조건에서 작년 합격선과 가까운 학과를 찾지 못했어요. 지역을 넓혀 보세요.', 'empty-state'));
    };
    for (const [value, text] of [['', '전체'], ['가', '가군'], ['나', '나군'], ['다', '다군']]) {
      const b = el('button', text); b.type = 'button'; b.value = value;
      b.addEventListener('click', () => { group = value; draw(); });
      bar.append(b);
    }
    out.replaceChildren(el('h3', `${y}학년도 내 점수로 갈 만한 대학`), el('p', scoreText(scores), 'source-note'),
      ...(next ? [el('p', '2028학년도부터 수능이 통합형으로 바뀌어 작년 합격선과 바로 견줄 수 없어요. 모든 결과를 참고만 하세요.', 'compass-warn')] : []),
      el('p', '숫자는 작년 합격선(최종등록자 70% 컷, 따로 적은 곳은 80% 컷이나 평균)과의 차이를 백분위로 바꾼 어림값이에요. +면 내가 높아요. 누르면 자세한 점수가 나오고, 담기를 누르면 지원 조합에 들어가요. 모집인원은 수시 이월 전이라 늘어날 수 있어요.', 'source-note'),
      el('p', next ? "'참고만'은 대학이 자기 기준 점수만 공개해서, 내 점수를 그 기준에 가깝게 계산해 견준 학과예요." : "'작년과 같은 계산 방식'은 두 해 모집요강을 대조해 확인한 학과예요. 표준점수는 해마다 시험 난이도에 따라 조금 달라질 수 있어요. '참고만'은 작년 계산 방식이 다르거나 확인하지 못한 학과예요.", 'source-note'), bar, sections);
    draw();
    const noData = found.noData.filter(inRegion); const held = found.held.filter(inRegion);
    const top = held.filter((x) => /전국 최고/.test(x.reason));
    const rest = el('details', null, 'find-extra');
    rest.append(el('summary', '이 목록에 없는 학과'));
    const ul = el('ul');
    const schools = (items) => [...new Set(items.map((x) => short(x.university)))].sort((a, b) => a.localeCompare(b, 'ko')).join(', ');
    if (noData.length) ul.append(el('li', `비교할 작년 자료가 없는 학과 ${noData.length}개: ${schools(noData)}`));
    if (top.length) ul.append(el('li', `전국 최고점을 넣어야 하는 학과 ${top.length}개: ${schools(top)}`));
    if (held.length > top.length) ul.append(el('li', `탐구·수학 과목 조건이 맞지 않거나 추가 입력이 필요한 학과 ${held.length - top.length}개: ${schools(held.filter((x) => !top.includes(x)))}`));
    ul.append(el('li', '예체능 학과와 지역인재·농어촌 등 특별전형은 빼고 찾았어요.'), el('li', '점수 계산을 아직 연결하지 않은 대학은 나오지 않아요.'));
    rest.append(ul);
    out.append(rest);
    if (missed.length) out.append(el('p', `불러오지 못한 대학: ${missed.map(short).join(', ')}. 다시 찾아 주세요.`, 'compass-warn'));
    out.append(el('p', '합격 예측이 아니라 작년 결과와 견준 참고 위치예요. 구분은 임시 기준(여유 +4 이상, 조금 높음 +1 이상, 비슷 −2 이상)이에요. 지원자와 모집인원에 따라 합격선은 해마다 달라져요.', 'compass-warn'));
    const used = new Set(list.map((x) => x.university.split(' ')[0]));
    out.append(el('p', resultSource(rows.filter((r) => used.has(r.university) && r.result_year === PERCENTILE_YEAR)), 'source-note'));
    const printer = el('button', '출력 · PDF 저장'); printer.type = 'button';
    printer.addEventListener('click', () => print(out, y));
    out.append(printer);
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const now = ++turn;
    const y = year.value; const units = y === '2028' ? COMPASS_UNITS : UNITS_2027;
    const scores = readScores();
    const picked = checks.filter((c) => c.checked).map((c) => c.value);
    out.replaceChildren(); go.disabled = true;
    try {
      const names = [...new Set(Object.keys(units).map((u) => u.split(' ')[0]))];
      const { rows, missed } = await loadAll(names, now);
      if (now !== turn) return;
      const now2027 = { rules: COMPASS_RULES_2027, units: UNITS_2027 };
      const found = y === '2028' ? findPlacesNext(scores, { rules: COMPASS_RULES, units: COMPASS_UNITS }, now2027, rows) : findPlaces(scores, COMPASS_RULES_2027, OPEN_2027, rows);
      show(found, scores, rows, missed, picked, y);
      status.textContent = '';
      out.scrollIntoView({ block: 'start' });
    } catch {
      if (now === turn) status.textContent = '결과를 만들지 못했어요. 다시 찾아 주세요.';
    } finally { go.disabled = false; }
  });
  return view;
}
