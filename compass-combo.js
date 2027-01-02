// 가·나·다군 지원 조합 담기와 출력.
// 군마다 한 곳만 담는다. 같은 군에 다시 담으면 앞의 것을 바꾼다.
// 담은 조합은 이 기기에만 남긴다(계정별, 로그아웃하면 compass-keep.js의 clearKept가 지운다).
// 합격 확률은 만들지 않는다. 내 점수 비교는 '대학 찾기'에서 계산한 참고 위치를 그때 넣은 성적과 함께 옮겨 적는다.
import { gaugeChart, subjectChart } from './compass-chart.js?v=compass90';
import { quotaFull, quotaShort } from './compass-final-2027.js?v=compass90';

export const COMBO_GROUPS = ['가', '나', '다'];

export const emptyCombo = () => ({ 가: null, 나: null, 다: null });

const cleanPick = (pick) => {
  if (!pick || !COMBO_GROUPS.includes(pick.group)) return null;
  const university = String(pick.university || '').trim();
  const unit = String(pick.unit || '').trim();
  if (!university || !unit) return null;
  const quota = Number(pick.quota);
  return {
    year: String(pick.year || ''),
    university,
    unit,
    group: pick.group,
    quota: Number.isFinite(quota) && quota > 0 ? quota : null,
    compare: cleanCompare(pick.compare),
    why: typeof pick.why === 'string' ? pick.why : '',
  };
};

// 대학 찾기에서 온 비교 결과. 하나라도 빠지면 비교하지 않은 것으로 둔다.
function cleanCompare(c) {
  if (!c || typeof c.band !== 'string' || !Number.isFinite(c.diff) || typeof c.scores !== 'string') return null;
  const p = c.points;
  const points = p && Number.isFinite(p.mine) && Number.isFinite(p.cut) ? { mine: p.mine, cut: p.cut, unit: String(p.unit || '점'), rough: p.rough === true, mean: p.mean === true } : null;
  return { band: c.band, diff: c.diff, scores: c.scores, unsure: c.unsure === true, points, subjects: cleanPairs(c.subjects), lines: (Array.isArray(c.lines) ? c.lines : []).map(String) };
}

// 넣은 성적을 한 줄로 적는다. 그 대학들이 쓰지 않아 비워 둔 표준점수는 적지 않는다.
export function scoreText(s) {
  const area = (label, x, detail) => `${label}${detail ? `(${detail})` : ''} ${x.standard > 0 ? `${x.standard}/${x.percentile}` : `백분위 ${x.percentile}`}`;
  return `넣은 성적 (표준점수/백분위): ${[area('국어', s.korean, s.korean.elective), area('수학', s.math, s.math.elective), ...s.inquiry.map((x) => area(x.name, x)), `영어 ${s.english.grade}등급`, `한국사 ${s.history.grade}등급`].join(', ')}`;
}

// 작년 결과로 본 대략의 위치. 합격 확률이 아니다.
export function verdictText({ band, diff, unsure, points }) {
  const line = points?.mean ? '합격자 평균' : '합격선';
  const text = { 여유: `작년 ${line}보다 넉넉해요. 합격 가능권이에요`, '조금 높음': `작년 ${line}보다 조금 높아요. 합격 가능권이에요`, 비슷: `작년 ${line} 근처예요. 경쟁률과 충원에 따라 달라져요` }[band]
    || (diff < -8 ? `작년 ${line}보다 많이 낮아요. 합격이 어려워요` : `작년 ${line}보다 낮아요. 추가합격을 기대해야 해요`);
  return unsure ? `참고만: ${text}` : text;
}
export function gapText(points) {
  const gap = round2(points.mine - points.cut); const unit = points.unit === '점' ? '점' : '';
  if (!gap) return '작년과 같아요';
  return `${points.unit === '점' ? '' : `${points.unit} `}${Math.abs(gap).toLocaleString('ko-KR')}${unit} ${gap < 0 ? '부족해요' : '높아요'}`;
}
// 발표된 과목별 70% 컷과 내 백분위를 나란히 둔다.
export function subjectPairs(scores, area) {
  if (!area) return null;
  const mean = (list) => round2(list.reduce((a, b) => a + b, 0) / list.length);
  return {
    rows: [['국어', scores.korean.percentile, area.korean], ['수학', scores.math.percentile, area.math], ['탐구', mean(scores.inquiry.map((x) => x.percentile)), mean(area.inquiry.map((x) => x[1]))]],
    english: area.english ? [scores.english.grade, area.english] : null,
  };
}
const cleanPairs = (p) => {
  if (!Array.isArray(p?.rows) || !p.rows.length || !p.rows.every((r) => Array.isArray(r) && r.length === 3 && Number.isFinite(r[1]) && Number.isFinite(r[2]))) return null;
  const e = p.english;
  return { rows: p.rows.map((r) => [String(r[0]), r[1], r[2]]), english: Array.isArray(e) && e.every(Number.isFinite) ? [e[0], e[1]] : null };
};

const round2 = (v) => Math.round(v * 100) / 100;
// 내 점수와 작년 합격선을 어떻게 견줬는지 (대학 찾기 목록과 조합표가 같은 말을 쓴다)
export function compareLines(item) {
  const both = `내 ${round2(item.mine)} / 작년 ${item.cut}`;
  const lines = [];
  if (item.broad) lines.push({ text: `작년에는 ${item.broad}로 뽑음 · 그 합격선과 비교`, sure: false });
  if (item.how === 'score') lines.push({ text: `참고만 · ${both}`, sure: false });
  if (item.how === 'same') lines.push({ text: `${both} · 작년과 같은 계산 방식`, sure: true });
  if (item.how === 'old') lines.push({ text: `${both} · 작년 방식${item.full ? `(${item.full}점 만점)` : ''}으로 계산`, sure: true });
  if (item.how === 'changed') lines.push({ text: '참고만 · 작년과 계산 방식이 다를 수 있음', sure: false });
  if (item.kind === '80% 컷') lines.push({ text: '작년 합격선은 70%가 아니라 80% 컷(대학이 이것만 발표)', sure: true });
  if (item.kind === '평균') lines.push({ text: '작년 합격자 평균과 비교', sure: false });
  return lines;
}

// 환산점수로 견준 곳은 점수를, 백분위로만 견준 곳은 백분위를 적는다.
function pointsOf(item) {
  if (item.points) return item.points;
  if (!Number.isFinite(item.mine) || !Number.isFinite(Number(item.cut))) return null;
  return { mine: item.mine, cut: Number(item.cut), unit: item.how === 'average' ? '백분위' : item.scale || '점', mean: item.kind === '평균' };
}

// scores: 화면에 적을 성적 한 줄, input: 과목별로 견줄 때 쓰는 성적
export const toPick = (item, year, scores, input) => ({
  year, university: item.university, unit: item.unit, group: item.group, quota: item.quota,
  compare: { band: item.band, diff: item.diff, scores, unsure: compareLines(item).some((x) => !x.sure), points: pointsOf(item), subjects: input ? subjectPairs(input, item.subjects) : null, lines: compareLines(item).map((x) => x.text) },
});

export const samePick = (a, b) => Boolean(a && b && a.university === b.university && a.unit === b.unit && a.group === b.group);

// 성적을 바꿔 다시 찾으면 담은 곳의 비교도 새 성적으로 바꾼다. 새로 견주지 못한 곳은 옛 비교를 지운다.
export function refreshCompare(combo, items, year, scores, input, whyOf = () => '') {
  const next = emptyCombo();
  for (const { group, pick } of comboRows(combo)) {
    if (!pick) continue;
    const item = items.find((x) => samePick(x, pick));
    next[group] = item ? cleanPick(toPick(item, year, scores, input)) : { ...pick, compare: null, why: whyOf(pick) };
  }
  return next;
}

// 같은 군에 담으면 교체하고, 무엇을 바꿨는지 알려 준다.
export function putPick(combo, pick) {
  const cleaned = cleanPick(pick);
  if (!cleaned) return { combo, replaced: null, added: null };
  const next = { ...emptyCombo(), ...combo };
  const replaced = next[cleaned.group] || null;
  next[cleaned.group] = cleaned;
  return { combo: next, replaced, added: cleaned };
}

export function removePick(combo, group) {
  const next = { ...emptyCombo(), ...combo };
  if (COMBO_GROUPS.includes(group)) next[group] = null;
  return next;
}

// 출력·표시용으로 가·나·다 순서대로, 빈 군도 함께 돌려준다.
export const comboRows = (combo) => COMBO_GROUPS.map((group) => ({ group, pick: cleanPick(combo?.[group]) }));
export const comboCount = (combo) => comboRows(combo).filter((r) => r.pick).length;

// 저장해 둔 값을 되살릴 때 모양이 깨진 칸은 버린다.
export function sanitizeCombo(raw) {
  const combo = emptyCombo();
  if (!raw || typeof raw !== 'object') return combo;
  for (const group of COMBO_GROUPS) {
    const pick = cleanPick(raw[group]);
    if (pick && pick.group === group) combo[group] = pick;
  }
  return combo;
}

const el = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text != null) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};

const signed = (v) => `${v > 0 ? '+' : ''}${v}`;
const nameOf = (pick) => `${pick.university.replace(/학교(?=$| )/, '')} ${pick.unit}`;

// years: { 2027: COMPASS_UNITS_2027, 2028: COMPASS_UNITS } (대학명 → [{unit, group, quota}])
// print(box): 상담 결과 출력, outlook(대학, 모집단위): 작년 충원과 두 해 합격선 상자(Promise)
// 학년도마다 조합을 따로 둔다. 돌려주는 put·has·refresh·onChange는 '대학 찾기'가 쓴다.
// 한 학과의 판정·부족한 점수·과목별 도표. 지원 조합과 정시 상담이 같이 쓴다.
export function compareBlock(compare, tones = {}) {
  const box = el('div', null, 'compare-block'); const { points, subjects } = compare;
  const verdict = el('p', null, 'compass-verdict');
  verdict.append(el('span', compare.band, `compass-badge ${tones[compare.band] || ''}`), el('b', valueText(compare)));
  box.append(verdict, el('p', verdictText(compare), 'combo-say'));
  if (points) box.append(el('p', `내 ${points.unit === '점' ? '점수' : '백분위'} ${round2(points.mine).toLocaleString('ko-KR')} · 작년 ${points.mean ? '평균' : '합격선'} ${points.rough ? '약 ' : ''}${round2(points.cut).toLocaleString('ko-KR')}`));
  if (subjects) {
    box.append(el('p', '과목별 백분위', 'chart-title'), subjectChart(subjects.rows));
    if (subjects.english) box.append(el('p', `영어 나 ${subjects.english[0]}등급 · 작년 ${subjects.english[1]}등급`, 'source-note'));
  }
  // 점수를 위에 적었으면 같은 숫자를 되풀이하지 않는다.
  box.append(...compare.lines.map((t) => (points ? t.replace(/내 \S+ \/ 작년 \S+/, '').replace(/^ · | · $/g, '') : t)).filter((t) => t && t !== '참고만').map((t) => el('p', t, 'source-note')));
  return box;
}
const valueText = (c) => (c.points ? gapText(c.points) : `백분위 ${signed(c.diff)}`);
export const gaugeOf = (list) => gaugeChart(list.map(({ title, compare: c }) => (c ? { title, value: valueText(c), diff: c.diff, unsure: c.unsure } : { title, diff: null })));

export function buildComboView({ user, years, print, outlook, tones = {}, store = globalThis.localStorage }) {
  const view = el('div', null, 'compass-combo');
  const key = `edu-compass:1:${user}:combo`;
  const combos = Object.fromEntries(Object.keys(years).map((y) => [y, emptyCombo()]));
  try {
    const old = JSON.parse((user && store.getItem(key)) || 'null');
    for (const y of Object.keys(combos)) combos[y] = sanitizeCombo(old?.[y]);
  } catch { /* 읽지 못하면 빈 조합으로 시작한다 */ }
  const listeners = [];
  const changed = () => {
    if (user) try { store.setItem(key, JSON.stringify(combos)); } catch { /* 저장 공간이 없으면 화면에서만 쓴다 */ }
    draw(); listeners.forEach((f) => f());
  };

  const select = (label, box) => { const wrap = el('label', label); const s = el('select'); wrap.append(s); box.append(wrap); return s; };
  const top = el('div', null, 'filters');
  const yearSelect = select('학년도', top);
  for (const year of Object.keys(years).sort()) { const o = el('option', `${year}학년도`); o.value = year; yearSelect.append(o); }
  const notice = el('p', null, 'source-note'); notice.setAttribute('role', 'status');
  const sheet = el('div', null, 'combo-sheet');
  const actions = el('div', null, 'combo-actions');
  const button = (text, cls) => { const b = el('button', text, cls); b.type = 'button'; return b; };
  const printer = button('출력 · PDF 저장'); const clear = button('조합 비우기', 'compass-clear');
  actions.append(printer, clear);

  const direct = el('details', null, 'find-extra'); direct.append(el('summary', '학과를 직접 골라 담기'));
  const form = el('form', null, 'filters combo-form');
  const univSelect = select('대학', form);
  const searchWrap = el('label', '모집단위 검색'); const unitSearch = el('input'); unitSearch.type = 'search'; unitSearch.placeholder = '예: 간호';
  searchWrap.append(unitSearch); form.append(searchWrap);
  const unitSelect = select('모집단위 (수능위주)', form);
  form.append(el('button', '조합에 담기'));
  direct.append(el('p', '직접 고르면 내 점수 비교는 나오지 않아요. 정시 상담에서 성적을 넣으면 비교가 채워져요.', 'source-note'), form);
  view.append(el('p', "'대학 찾기' 결과에서 담기를 누르면 가·나·다군에 한 곳씩 들어가요. 같은 군에 다시 담으면 바뀌어요. 이 기기에만 남고 로그아웃하면 지워져요.", 'source-note'), top, notice, sheet, actions, direct);

  const unitsOf = () => years[yearSelect.value]?.[univSelect.value] || [];
  function fillUnits() {
    const q = unitSearch.value.trim(); const all = unitsOf();
    unitSelect.replaceChildren(...all.map((u, i) => [u, i]).filter(([u]) => COMBO_GROUPS.includes(u.group) && (!q || u.unit.includes(q))).map(([u, i]) => {
      const o = el('option', `${u.unit} (${u.group}군${u.quota || u.closed ? ` · ${quotaShort(u)}` : u.carry ? ' · 수시 이월 때만' : ''})`); o.value = String(i); return o;
    }));
  }
  function fillUniversities() {
    const before = univSelect.value;
    const names = Object.keys(years[yearSelect.value] || {}).sort((a, b) => a.localeCompare(b, 'ko'));
    univSelect.replaceChildren(...names.map((name) => { const o = el('option', name); o.value = name; return o; }));
    if (names.includes(before)) univSelect.value = before;
    fillUnits();
  }

  // 모집인원은 저장값이 아니라 지금 앱에 있는 자료를 쓴다(수시 이월 반영 뒤 옛 숫자가 남지 않게).
  const unitOf = (year, pick) => years[year]?.[pick.university]?.find((u) => samePick({ ...u, university: pick.university }, pick));
  let turn = 0;
  function draw() {
    const now = ++turn; const year = yearSelect.value; const rows = comboRows(combos[year]); const count = comboCount(combos[year]);
    sheet.replaceChildren(el('h3', `${year}학년도 정시 지원 조합 (${count}/3)`));
    const lines = [...new Set(rows.map((r) => r.pick?.compare?.scores).filter(Boolean))];
    lines.forEach((text) => sheet.append(el('p', text, 'source-note')));
    if (rows.some((r) => r.pick?.compare)) {
      const figure = el('div', null, 'combo-gauge');
      figure.append(el('p', '작년 합격선에서 얼마나 떨어져 있나', 'chart-title'), gaugeOf(rows.filter((r) => r.pick).map(({ group, pick }) => ({ title: `${group}군 ${nameOf(pick)}`, compare: pick.compare }))));
      const loose = rows.some((r) => r.pick?.compare?.unsure);
      figure.append(el('p', `오른쪽일수록 넉넉해요. 대학마다 만점이 달라 백분위 차이로 맞춰 그렸어요.${loose ? ' 속이 빈 점은 참고만 하세요.' : ''}`, 'source-note'));
      sheet.append(figure);
    }
    const waits = []; const cards = el('div', null, 'combo-row');
    for (const { group, pick } of rows) {
      const box = el('section', null, 'combo-card');
      box.append(el('h4', `${group}군`));
      if (!pick) box.append(el('p', '아직 담지 않았어요', 'source-note'));
      else {
        const listed = unitOf(year, pick); const quota = listed?.quota;
        box.append(el('strong', nameOf(pick)), el('p', quota || listed?.closed ? quotaFull(listed) : listed?.carry ? '수시 이월 인원이 있을 때만 뽑아요. 1월 초 입학처 공고를 확인하세요' : '올해 모집인원은 모집요강에서 확인하세요'));
        if (pick.compare) {
          box.append(compareBlock(pick.compare, tones));
        } else box.append(el('p', pick.why || '내 점수 비교 없음. 정시 상담에서 성적을 넣으면 채워져요.', 'source-note'));
        if (outlook) {
          const slot = el('div'); slot.append(el('p', '작년 결과를 불러오는 중…', 'source-note')); box.append(slot);
          waits.push(Promise.resolve().then(() => outlook(pick.university, pick)).then((x) => slot.replaceChildren(x),
            () => slot.replaceChildren(el('p', '작년 결과를 불러오지 못했어요. 학년도를 다시 고르면 다시 불러와요.', 'compass-warn'))));
        }
        const out = button('빼기', 'combo-remove'); out.setAttribute('aria-label', `${group}군 ${nameOf(pick)} 빼기`);
        out.addEventListener('click', () => { combos[year] = removePick(combos[year], group); notice.textContent = `${group}군을 비웠어요.`; changed(); });
        box.append(out);
      }
      cards.append(box);
    }
    sheet.append(cards);
    if (rows.some((r) => r.pick?.compare)) sheet.append(el('p', '작년 최종등록자의 70% 합격선(80%라고 적은 곳은 80%)과 견준 대략의 위치예요. 올해 합격을 보장하지 않아요. ‘약’이 붙은 합격선은 발표된 과목별 백분위를 올해 계산 방식에 넣은 어림값이에요.', 'source-note'));
    if (year === '2028' && count) sheet.append(el('p', '2028학년도부터 수능이 통합형으로 바뀌어 작년 합격선과 바로 견줄 수 없어요. 참고만 하세요.', 'compass-warn'));
    sheet.append(el('p', '‘수시 이월 전’이라고 적힌 인원은 늘어날 수 있어요. 원서를 내기 전에 대학 입학처에서 최종 인원을 확인하세요.', 'source-note'));
    clear.disabled = !count; printer.disabled = !count || waits.length > 0;
    if (waits.length) Promise.all(waits).then(() => { if (now === turn) printer.disabled = false; });
  }

  function put(pick) {
    const year = String(pick.year);
    if (!combos[year]) return '이 학년도는 담을 수 없어요.';
    const { combo, replaced, added } = putPick(combos[year], pick);
    if (!added) return '모집군을 확인할 수 없어 담지 못했어요.';
    combos[year] = combo;
    if (yearSelect.value !== year) { yearSelect.value = year; fillUniversities(); }
    const text = replaced && !samePick(replaced, added) ? `${added.group}군을 ${nameOf(replaced)}에서 ${nameOf(added)}(으)로 바꿨어요.` : `${added.group}군에 담았어요: ${nameOf(added)}`;
    notice.textContent = text;
    changed();
    return text;
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const unit = unitSelect.value === '' ? null : unitsOf()[Number(unitSelect.value)];
    if (!unit) { notice.textContent = '모집단위를 먼저 선택해 주세요.'; return; }
    put({ year: yearSelect.value, university: univSelect.value, unit: unit.unit, group: unit.group, quota: unit.quota });
  });
  printer.addEventListener('click', () => print(sheet, yearSelect.value));
  clear.addEventListener('click', () => {
    if (!confirm('담은 조합을 모두 비울까요?')) return;
    combos[yearSelect.value] = emptyCombo(); notice.textContent = '조합을 비웠어요.'; changed();
  });
  yearSelect.addEventListener('change', () => { notice.textContent = ''; fillUniversities(); draw(); listeners.forEach((f) => f()); });
  univSelect.addEventListener('change', fillUnits);
  unitSearch.addEventListener('input', fillUnits);
  fillUniversities();
  draw();
  return {
    view, put,
    has: (year, item) => samePick(combos[year]?.[item.group], item),
    count: () => comboCount(combos[yearSelect.value]),
    picks: (year) => comboRows(combos[year] || {}).map((r) => r.pick).filter(Boolean),
    open: (year) => { yearSelect.value = year; notice.textContent = ''; fillUniversities(); draw(); listeners.forEach((f) => f()); },
    refresh: (year, items, scores, input, whyOf) => { if (comboCount(combos[year] || {})) { combos[year] = refreshCompare(combos[year], items, year, scores, input, whyOf); changed(); } },
    onChange: (f) => { listeners.push(f); f(); },
  };
}
