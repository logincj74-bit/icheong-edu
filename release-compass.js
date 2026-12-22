// 합격나침반 (군산대·전주대·조선대·전남대·충남대·충북대, 2028 시행계획 기준 환산점수 계산)
// 표시 제한: 원장 계정(서버 edu_admin_context의 is_admin)에서만 계산 화면을 연다.
// 화면 제한은 보안 경계가 아니다. 실제 데이터 권한은 기존 서버 RLS/RPC가 담당하며,
// 이 화면은 운영 DB를 읽거나 쓰지 않고 수동 입력(가상 기본값)만 계산한다.
import { calculateCompass } from './compass-engine.js?v=compass3';
import { COMPASS_RULES, COMPASS_UNITS } from './compass-rules.js?v=compass3';

const el = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text != null) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};
const fmt = (v) => (Math.round(v * 100) / 100).toLocaleString('ko-KR');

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
    if (!allowed) {
      const box = el('div', null, 'compass-body empty-state');
      box.append(el('p', '합격나침반은 검증 중인 기능이라 원장 계정에서만 열립니다.'));
      parent.append(box);
      return;
    }
    // 원장에게는 홈 맨 위에 합격나침반을 보여 준다. 시험 중이라 학생 화면에는 올리지 않는다.
    const welcome = document.querySelector('#dashboard .welcome');
    if (welcome) {
      const card = el('a', null, 'home-compass');
      card.href = '#compass';
      card.append(el('strong', '합격나침반'), el('span', '수능 점수를 넣고 대학별 환산점수 계산하기 →'), el('small', '원장 시험 중 · 6개 대학 (전남대·충남대는 계산 보류)'));
      welcome.before(card);
    }
    if (adminPanel) {
      const entry = el('p', null, 'compass-entry');
      const link = el('a', '합격나침반 (검토 중 · 원장 전용) →');
      link.href = '#compass';
      entry.append(link);
      adminPanel.append(entry);
    }
    parent.append(buildCompassView());
  }

  document.addEventListener('edu:auth', (e) => { authSeen = true; checkGate(e.detail?.id || null); });
  // 로그인 이벤트가 이 모듈보다 먼저 지나갈 수 있어, 현재 세션을 직접 확인한다.
  Promise.resolve(db?.auth.getSession())
    .then((r) => { if (!authSeen) checkGate(r?.data?.session?.user?.id || null); })
    .catch(() => { if (!authSeen) checkGate(null); });
}

export function buildCompassView() {
  const body = el('div', null, 'compass-body');
  body.append(el('p', '2028학년도 시행계획의 공식 환산 규칙으로 계산합니다. 모집요강에서 바뀔 수 있으며, 합격 확률은 제공하지 않습니다.', 'pilot-note'));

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

  const univSelect = el('select');
  for (const name of Object.keys(COMPASS_UNITS)) { const o = el('option', name); o.value = name; univSelect.append(o); }
  field('대학', univSelect);
  const unitSearch = el('input'); unitSearch.type = 'search'; unitSearch.placeholder = '모집단위 검색 (예: 간호)';
  field('모집단위 검색', unitSearch);
  const unitSelect = el('select');
  field('모집단위 (2028 시행계획, 수능위주)', unitSelect);
  const trackSelect = el('select');
  const trackField = field('계열 (모집단위별 계열표 미확인 대학은 직접 선택)', trackSelect);
  function fillTracks() {
    const rules = COMPASS_RULES.filter((r) => r.university === univSelect.value && r.trackLabel);
    trackSelect.replaceChildren(...[['', '계열을 선택하세요'], ...rules.map((r) => [r.track, r.trackLabel])].map(([v, t]) => {
      const o = el('option', t); o.value = v; return o;
    }));
    trackField.parentElement.hidden = rules.length === 0;
  }

  const korean = field('국어 백분위 (가상 입력)', number(80, 0, 100));
  const math = field('수학 백분위 (가상 입력)', number(75, 0, 100));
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
  const inq1 = field('탐구 1 백분위', number(80, 0, 100));
  const inq2Type = field('탐구 2 영역', inquiryType('science'));
  const inq2 = field('탐구 2 백분위', number(75, 0, 100));
  const koreanStd = field('국어 표준점수 (전남·충남·충북용 가상 입력)', number(120, 0, 300));
  const mathStd = field('수학 표준점수 (전남·충남·충북용 가상 입력)', number(115, 0, 300));
  const inq1Std = field('탐구 1 표준점수', number(65, 0, 300));
  const inq2Std = field('탐구 2 표준점수', number(60, 0, 300));
  const koreanMax = field('국어 최고 표준점수 (충북대 산출식 분모)', number(150, 1, 300));
  const mathMax = field('수학 최고 표준점수 (충북대 산출식 분모)', number(150, 1, 300));
  const inqMax = field('탐구 최고 표준점수 (충북대 산출식 분모)', number(75, 1, 300));
  const submit = el('button', '환산점수 계산');
  form.append(submit);
  body.append(form);

  const result = el('div', null, 'compass-result');
  result.setAttribute('role', 'status');
  body.append(result);

  function fillUnits() {
    const q = unitSearch.value.trim();
    const units = COMPASS_UNITS[univSelect.value].filter((u) => !q || u.unit.includes(q));
    unitSelect.replaceChildren(...units.map((u) => {
      const o = el('option', `${u.unit} (${u.group}군${u.quota ? ` · ${u.quota}명` : ''})`);
      o.value = u.unit;
      return o;
    }));
    fillTracks();
    syncTrack();
  }
  function selectedUnit() {
    return COMPASS_UNITS[univSelect.value].find((u) => u.unit === unitSelect.value);
  }
  function syncTrack() {
    trackSelect.value = '';
    if (univSelect.value === '국립군산대학교' && unitSelect.value === '자율전공학부') trackSelect.value = 'autonomous';
    if (univSelect.value === '국립군산대학교' && unitSelect.value === '해양경찰학부') trackSelect.value = 'humanities';
    if (univSelect.value === '조선대학교' && unitSelect.value === '의예과') trackSelect.value = 'medical';
  }
  function currentRule() {
    const unit = selectedUnit();
    if (univSelect.value === '전주대학교') {
      return COMPASS_RULES.find((r) => r.id === (unit?.mathRequired ? 'jeonju-2028-math-required' : 'jeonju-2028-general'));
    }
    return COMPASS_RULES.find((r) => r.university === univSelect.value && r.track === trackSelect.value);
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const rule = currentRule();
    if (!selectedUnit() || !rule) {
      result.replaceChildren(el('p', !selectedUnit() ? '모집단위를 먼저 선택해 주세요.' : '계산 보류: 계열을 선택해 주세요. (시행계획에 모집단위별 계열표가 없어요)', 'empty-state'));
      return;
    }
    const scores = {
      korean: { percentile: Number(korean.value), standard: Number(koreanStd.value), maxStandard: Number(koreanMax.value) },
      math: { percentile: Number(math.value), standard: Number(mathStd.value), maxStandard: Number(mathMax.value) },
      english: { grade: Number(english.value) },
      history: { grade: Number(history.value) },
      inquiry: [
        { name: inq1Type.selectedOptions[0].textContent, type: inq1Type.value, percentile: Number(inq1.value), standard: Number(inq1Std.value), maxStandard: Number(inqMax.value) },
        { name: inq2Type.selectedOptions[0].textContent, type: inq2Type.value, percentile: Number(inq2.value), standard: Number(inq2Std.value), maxStandard: Number(inqMax.value) },
      ],
    };
    const r = calculateCompass(scores, rule);
    result.replaceChildren();
    result.append(el('h3', `${rule.university} ${unitSelect.value || ''}`));
    result.append(el('p', rule.program, 'source-note'));
    if (r.status !== 'ok') {
      result.append(el('p', '계산 보류: ' + r.reasons.join(' '), 'empty-state'));
    }
    if (r.status === 'ok' || r.components.length) {
      if (r.status === 'ok') result.append(el('p', `${r.partial ? '부분 환산 결과' : '환산 결과'} ${fmt(r.total)}점 — ${r.scaleLabel}`));
      const table = el('table', null, 'data-table');
      const head = el('tr');
      for (const t of ['영역', '입력', '환산값', '반영비율', '반영점수']) head.append(el('th', t));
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
    result.append(el('p', '과거 입결 비교: 비교 불가 — 검증 완료된 동일 척도 입결 자료가 아직 없습니다. (자료 검증 중)', 'empty-state'));
    for (const note of rule.notes || []) result.append(el('p', '· ' + note, 'source-note'));
    const src = el('p', null, 'source-note');
    src.append(document.createTextNode(`근거: ${rule.source.title} ${rule.source.pages} (확인일 ${rule.source.checkedOn}) `));
    const a = el('a', '공식 원문 보기');
    a.href = rule.source.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    src.append(a);
    result.append(src);
  });

  univSelect.addEventListener('change', fillUnits);
  unitSearch.addEventListener('input', fillUnits);
  unitSelect.addEventListener('change', syncTrack);
  fillUnits();
  return body;
}
