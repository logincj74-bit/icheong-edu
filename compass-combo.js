// 가·나·다군 지원 조합 담기와 출력.
// 군마다 한 곳만 담는다. 같은 군에 다시 담으면 앞의 것을 바꾼다.
// 담은 조합은 이 기기에만 남긴다(계정별, 로그아웃하면 compass-keep.js의 clearKept가 지운다).
// 합격 확률·안정/적정 구간은 만들지 않는다. 모집인원은 담은 시점의 자료이며 최종 모집인원은 모집요강으로 확인한다.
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
    campus: String(pick.campus || '').trim(),
  };
};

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

// years: { 2027: COMPASS_UNITS_2027, 2028: COMPASS_UNITS } (대학명 → [{unit, group, quota, campus?}])
// print(box): 기존 상담 결과 출력(printResult)을 그대로 쓴다.
export function buildComboView({ user, years, print, store = globalThis.localStorage }) {
  const body = el('div', null, 'compass-combo');
  const key = `edu-compass:1:${user}:combo`;
  let combo = emptyCombo();
  try { combo = sanitizeCombo(JSON.parse(store.getItem(key) || 'null')); } catch { combo = emptyCombo(); }
  const save = () => { if (!user) return; try { store.setItem(key, JSON.stringify(combo)); } catch { /* 저장 공간이 없으면 화면에서만 쓴다 */ } };

  body.append(el('p', '가군·나군·다군에 한 곳씩 담아 지원 조합을 만들어요. 같은 군에 다시 담으면 앞의 것이 바뀌어요. 담은 조합은 이 기기에만 남습니다.', 'source-note'));

  const form = el('form', null, 'filters combo-form');
  const field = (label, input) => { const wrap = el('label', label); wrap.append(input); form.append(wrap); return input; };
  const yearSelect = el('select');
  for (const year of Object.keys(years).sort()) { const o = el('option', `${year}학년도`); o.value = year; yearSelect.append(o); }
  field('학년도', yearSelect);
  const univSelect = el('select');
  field('대학', univSelect);
  const unitSearch = el('input'); unitSearch.type = 'search'; unitSearch.placeholder = '모집단위 검색 (예: 간호)';
  field('모집단위 검색', unitSearch);
  const unitSelect = el('select');
  field('모집단위 (수능위주)', unitSelect);
  const add = el('button', '조합에 담기');
  form.append(add);
  body.append(form);

  const notice = el('p', null, 'source-note');
  notice.setAttribute('role', 'status');
  const sheet = el('div', null, 'combo-sheet');
  const actions = el('div', null, 'combo-actions');
  const printer = el('button', '조합 출력');
  printer.type = 'button';
  const clear = el('button', '조합 비우기', 'compass-clear');
  clear.type = 'button';
  actions.append(printer, clear);
  body.append(notice, sheet, actions);

  const unitsOf = () => years[yearSelect.value]?.[univSelect.value] || [];
  function fillUnits() {
    const q = unitSearch.value.trim();
    const units = unitsOf().filter((u) => !q || u.unit.includes(q));
    unitSelect.replaceChildren(...units.map((u, i) => {
      const o = el('option', `${u.unit} (${u.group}군${u.quota ? ` · ${u.quota}명` : ''})`);
      o.value = String(unitsOf().indexOf(u));
      return o;
    }));
  }
  function fillYear() {
    const before = univSelect.value;
    const names = Object.keys(years[yearSelect.value] || {}).sort((a, b) => a.localeCompare(b, 'ko'));
    univSelect.replaceChildren(...names.map((name) => { const o = el('option', name); o.value = name; return o; }));
    if (names.includes(before)) univSelect.value = before;
    fillUnits();
  }

  function draw() {
    sheet.replaceChildren(el('h3', '지원 조합'));
    const table = el('table', null, 'data-table');
    const head = el('tr');
    for (const t of ['모집군', '대학', '모집단위', '모집인원', '']) head.append(el('th', t));
    table.append(head);
    for (const { group, pick } of comboRows(combo)) {
      const tr = el('tr');
      if (!pick) {
        for (const t of [`${group}군`, '아직 담지 않았어요', '', '', '']) tr.append(el('td', t));
      } else {
        const name = pick.university + (pick.campus ? ` ${pick.campus}` : '');
        for (const t of [`${group}군`, name, pick.unit, pick.quota ? `${pick.quota}명` : '확인 필요']) tr.append(el('td', t));
        const cell = el('td');
        const out = el('button', '빼기', 'combo-remove');
        out.type = 'button';
        out.addEventListener('click', () => { combo = removePick(combo, group); save(); notice.textContent = `${group}군을 비웠어요.`; draw(); });
        cell.append(out);
        tr.append(cell);
      }
      table.append(tr);
    }
    const wrap = el('div', null, 'data-table-wrap');
    wrap.append(table);
    sheet.append(wrap);
    sheet.append(el('p', `담은 곳 ${comboCount(combo)}/3. 모집인원은 담은 자료 기준이라 수시 이월 뒤 최종 모집인원과 다를 수 있어요. 원서접수 전에 대학 모집요강으로 확인하세요. 합격 확률은 제공하지 않습니다.`, 'source-note'));
    printer.disabled = comboCount(combo) === 0;
    clear.disabled = comboCount(combo) === 0;
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const unit = unitsOf()[Number(unitSelect.value)];
    if (!unit) { notice.textContent = '모집단위를 먼저 선택해 주세요.'; return; }
    const { combo: next, replaced, added } = putPick(combo, {
      year: yearSelect.value, university: univSelect.value, unit: unit.unit,
      group: unit.group, quota: unit.quota, campus: unit.campus,
    });
    if (!added) { notice.textContent = '모집군을 확인할 수 없어 담지 못했어요.'; return; }
    combo = next;
    save();
    notice.textContent = replaced
      ? `${added.group}군을 ${replaced.university} ${replaced.unit}에서 ${added.university} ${added.unit}(으)로 바꿨어요.`
      : `${added.group}군에 ${added.university} ${added.unit}을(를) 담았어요.`;
    draw();
  });
  printer.addEventListener('click', () => print(sheet));
  clear.addEventListener('click', () => {
    if (!confirm('담은 조합을 모두 비울까요?')) return;
    combo = emptyCombo();
    save();
    notice.textContent = '조합을 비웠어요.';
    draw();
  });
  yearSelect.addEventListener('change', fillYear);
  univSelect.addEventListener('change', fillUnits);
  unitSearch.addEventListener('input', fillUnits);
  fillYear();
  draw();
  return body;
}
