// 합격나침반 '대학 찾기' 화면 (원장 전용). 점수는 저장하지 않고, 입결은 읽기만 한다.
import { PERCENTILE_YEAR } from './compass-consult.js?v=compass38';
import { COMPASS_RULES_2027, COMPASS_UNITS_2027 } from './compass-rules-2027.js?v=compass38';
import { REGION_NAMES, findPlaces } from './compass-find.js?v=compass38';

const el = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text != null) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};
const signed = (v) => `${v > 0 ? '+' : ''}${v}`;
const short = (name) => name.replace(/대학교/, '대');
const SECTIONS = [
  ['적정', '작년 합격선보다 조금 높아요', 'fit'],
  ['소신', '작년 합격선과 비슷해요', 'reach'],
  ['안정', '작년 합격선보다 여유가 있어요', 'safe'],
  ['상향', '작년 합격선보다 낮아요 (차이 8 이내만)', 'high'],
];
const FIRST = 10;
const REACH = -8;

export function buildFindView({ loadRows, resultSource, print, openDetail }) {
  const view = el('div', null, 'compass-find');
  view.append(el('p', '수능 성적표를 그대로 넣으면 41개 대학에서 갈 만한 학과를 찾아 줘요. 점수는 저장하지 않아요.'.replace('41', Object.keys(COMPASS_UNITS_2027).length), 'pilot-note'));
  const form = el('form', null, 'find-form');
  const input = (label, min, max, required = true) => {
    const i = el('input'); i.type = 'number'; i.inputMode = 'numeric'; i.min = min; i.max = max; i.step = 1; i.required = required;
    i.setAttribute('aria-label', label); i.placeholder = label.split(' ').pop();
    return i;
  };
  const select = (label, options, blank) => {
    const s = el('select'); s.setAttribute('aria-label', label); s.required = Boolean(blank);
    for (const [value, text] of [...(blank ? [['', blank]] : []), ...options]) { const o = el('option', text); o.value = value; s.append(o); }
    return s;
  };
  const grades = Array.from({ length: 9 }, (_, i) => [String(i + 1), `${i + 1}등급`]);
  const line = (name, ...fields) => { const row = el('div', null, 'find-line'); row.append(el('strong', name), ...fields); form.append(row); };
  const TYPES = [['social', '사탐'], ['science', '과탐'], ['vocational', '직탐']];

  const f = {
    kS: input('국어 표준점수', 0, 200), kP: input('국어 백분위', 0, 100),
    mS: input('수학 표준점수', 0, 200), mP: input('수학 백분위', 0, 100),
    mT: select('수학 선택과목', [['probability', '확률과통계'], ['calculus', '미적분'], ['geometry', '기하']], '선택과목'),
    e: select('영어 등급', grades, '등급'), h: select('한국사 등급', grades, '등급'),
    aT: select('탐구 1 종류', TYPES), aS: input('탐구1 표준점수', 0, 100), aP: input('탐구1 백분위', 0, 100),
    bT: select('탐구 2 종류', TYPES), bS: input('탐구2 표준점수', 0, 100), bP: input('탐구2 백분위', 0, 100),
    aX: input('탐구1 전국최고점', 1, 100, false), bX: input('탐구2 전국최고점', 1, 100, false),
    kX: input('국어 전국최고점', 1, 200, false), mX: input('수학 전국최고점', 1, 200, false),
  };
  const heads = el('div', null, 'find-line find-heads'); heads.append(el('span'), el('span', '표준점수'), el('span', '백분위'), el('span', '과목')); form.append(heads);
  line('국어', f.kS, f.kP);
  line('수학', f.mS, f.mP, f.mT);
  line('탐구 1', f.aS, f.aP, f.aT);
  line('탐구 2', f.bS, f.bP, f.bT);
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
  extra.append(el('summary', '충북대·전남대·경상국립대도 찾기 (선택)'), el('p', '이 세 대학은 과목별 전국 최고 표준점수를 써요. 네 칸을 모두 넣으면 함께 찾아요.', 'source-note'));
  const maxRow = el('div', null, 'find-line find-max'); maxRow.append(el('strong', '최고점'), f.kX, f.mX, f.aX, f.bX);
  for (const [i, name] of [[f.kX, '국어'], [f.mX, '수학'], [f.aX, '탐구1'], [f.bX, '탐구2']]) i.placeholder = name;
  extra.append(maxRow); form.append(extra);
  const go = el('button', '갈 만한 대학 찾기'); go.className = 'find-go';
  form.append(go);
  const status = el('p', null, 'source-note'); status.setAttribute('role', 'status');
  const out = el('div', null, 'compass-result');
  view.append(form, status, out);

  const n = (i) => Number(i.value);
  function readScores() {
    const name = (s) => s.selectedOptions[0].textContent;
    return {
      korean: { standard: n(f.kS), percentile: n(f.kP), maxStandard: n(f.kX) },
      math: { type: f.mT.value, standard: n(f.mS), percentile: n(f.mP), maxStandard: n(f.mX), grade: 0 },
      english: { grade: n(f.e) }, history: { grade: n(f.h) }, secondLanguage: { grade: 0 },
      inquiry: [
        { name: name(f.aT), subject: '', type: f.aT.value, standard: n(f.aS), percentile: n(f.aP), maxStandard: n(f.aX) },
        { name: name(f.bT), subject: '', type: f.bT.value, standard: n(f.bS), percentile: n(f.bP), maxStandard: n(f.bX) },
      ],
    };
  }

  // 대학마다 한 번씩, 여섯 곳씩 읽는다. 실패한 대학은 이름을 알린다.
  async function loadAll(names) {
    const rows = []; const missed = []; let done = 0; const queue = [...names];
    await Promise.all(Array.from({ length: 6 }, async () => {
      while (queue.length) {
        const name = queue.shift();
        try { rows.push(...await loadRows(name)); } catch { missed.push(name); }
        done += 1; status.textContent = `작년 결과를 불러오는 중… ${done}/${names.length}`;
      }
    }));
    return { rows, missed };
  }

  function card(item, scores) {
    const li = el('li');
    const open = el('button', null, 'find-item'); open.type = 'button';
    const words = el('span');
    words.append(el('strong', `${short(item.university)} ${item.unit}`), el('small', [`${item.group}군`, item.quota && `${item.quota}명`, item.region].filter(Boolean).join(' · ')));
    if (item.how === 'score') words.append(el('small', `참고만 · 내 ${Math.round(item.mine * 100) / 100} / 작년 ${item.cut}`, 'find-unsure'));
    if (item.how === 'changed') words.append(el('small', '참고만 · 작년과 계산 방식이 다를 수 있음', 'find-unsure'));
    if (item.kind === '평균') words.append(el('small', '작년 합격자 평균과 비교', 'find-unsure'));
    open.append(words, el('b', signed(item.diff)));
    open.addEventListener('click', () => openDetail(item, scores));
    li.append(open);
    return li;
  }

  function show(found, scores, rows, missed, picked) {
    let group = '';
    const inRegion = (x) => !picked.length || picked.includes(x.region);
    const list = found.found.filter(inRegion);
    const bar = el('div', null, 'find-groups');
    const sections = el('div');
    const draw = () => {
      for (const b of bar.children) b.setAttribute('aria-pressed', String(b.value === group));
      sections.replaceChildren();
      const mine = list.filter((x) => !group || x.group === group);
      for (const [band, text, tone] of SECTIONS) {
        const items = mine.filter((x) => x.band === band && x.diff >= REACH);
        if (!items.length) continue;
        // 안정은 합격선에 가까운 학과부터, 나머지는 여유가 큰 학과부터
        if (band === '안정') items.reverse();
        const box = el('section', null, 'find-section');
        const head = el('h4'); head.append(el('span', band, `compass-badge ${tone}`), el('span', ` ${items.length}곳`));
        const ul = el('ul');
        items.slice(0, FIRST).forEach((x) => ul.append(card(x, scores)));
        box.append(head, el('p', text, 'source-note'), ul);
        if (items.length > FIRST) {
          const more = el('button', `${items.length - FIRST}곳 더 보기`, 'find-more'); more.type = 'button';
          more.addEventListener('click', () => { items.slice(FIRST).forEach((x) => ul.append(card(x, scores))); more.remove(); });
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
    out.replaceChildren(el('h3', '내 점수로 갈 만한 대학'),
      el('p', '숫자는 작년 합격선(최종등록자 70% 컷)과의 차이를 백분위로 바꾼 어림값이에요. +면 내가 높아요. 누르면 자세한 점수가 나와요. 모집인원은 수시 이월 전이라 늘어날 수 있어요.', 'source-note'),
      el('p', "'참고만'은 대학이 작년 환산점수만 공개했거나 작년 계산 방식이 올해와 같은지 확인하지 못한 학과예요.", 'source-note'), bar, sections);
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
    ul.append(el('li', '예체능 학과와 지역인재·농어촌 등 특별전형은 빼고 찾았어요.'), el('li', '정시 계산을 연결하지 않은 대학은 나오지 않아요.'));
    rest.append(ul);
    out.append(rest);
    if (missed.length) out.append(el('p', `불러오지 못한 대학: ${missed.map(short).join(', ')}. 다시 찾아 주세요.`, 'compass-warn'));
    out.append(el('p', '합격 예측이 아니라 작년 결과와 견준 참고 위치예요. 구분은 임시 기준(안정 +4 이상, 적정 +1 이상, 소신 −2 이상)이에요. 지원자와 모집인원에 따라 합격선은 해마다 달라져요.', 'compass-warn'));
    const used = new Set(list.map((x) => x.university.split(' ')[0]));
    out.append(el('p', resultSource(rows.filter((r) => used.has(r.university) && r.result_year === PERCENTILE_YEAR)), 'source-note'));
    const printer = el('button', '찾은 결과 출력'); printer.type = 'button';
    printer.addEventListener('click', () => print(out));
    out.append(printer);
  }

  let turn = 0;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const now = ++turn;
    const scores = readScores();
    const picked = checks.filter((c) => c.checked).map((c) => c.value);
    out.replaceChildren(); go.disabled = true;
    try {
      const names = [...new Set(Object.keys(COMPASS_UNITS_2027).map((u) => u.split(' ')[0]))];
      const { rows, missed } = await loadAll(names);
      if (now !== turn) return;
      show(findPlaces(scores, COMPASS_RULES_2027, COMPASS_UNITS_2027, rows), scores, rows, missed, picked);
      status.textContent = '';
      out.scrollIntoView({ block: 'start' });
    } catch {
      status.textContent = '결과를 만들지 못했어요. 다시 찾아 주세요.';
    } finally { go.disabled = false; }
  });
  return view;
}
