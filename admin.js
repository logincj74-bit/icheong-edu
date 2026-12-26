import {curricula, curriculumLabel, allowsElective, metricsFor} from './curriculum.js?v=2028';
const kinds = [['exams', '모의고사'], ['scores', '과목 성적'], ['goals', '시험 목표']];
const scoreFields = [
  ['raw_score', '원점수'], ['standard_score', '표준점수'],
  ['percentile', '백분위'], ['grade', '등급']
];
const fields = {
  exams: [
    ['curriculum', '시험 체제', 'select', true],
    ['exam_date', '시험일', 'date', true],
    ['provider', '시행기관', 'text', true],
    ['title', '시험명', 'text', true],
    ['admission_year', '지원 학년도', 'number', true],
    ['round_no', '회차', 'number', true]
  ],
  scores: [
    ['elective', '선택과목명', 'text', false],
    ...scoreFields.map(([key, label]) => [key, label, 'number', false])
  ],
  goals: [['target', '목표값', 'number', true]]
};

function editableFields(kind, values) {
  if (kind !== 'scores') return fields[kind];
  return fields.scores.filter(([key]) => key === 'elective'
    ? allowsElective(values.subject, values.curriculum)
    : metricsFor(values.subject, values.curriculum).includes(key));
}
const metricLabels = {raw_score:'원점수', standard_score:'표준점수', percentile:'백분위', grade:'등급'};

export function setupAdmin(db, el, refreshRecords) {
  const panel = el('adminPanel'), list = el('adminRecords');
  const status = el('adminStatus'), kind = el('adminKind');
  const deleted = el('adminDeleted'), next = el('adminNext');
  const editor = el('adminEditForm'), editFields = el('adminEditFields');
  let owner = null, version = 0, offset = 0, activeEdit = null, operation = null;

  kind.replaceChildren(...kinds.map(([value, label]) => new Option(label, value)));

  function closeEditor() {
    activeEdit = null;
    editor.hidden = true;
    editFields.replaceChildren();
    el('adminEditStatus').textContent = '';
  }

  function setBusy(value) {
    panel.querySelectorAll('button,select,input').forEach(control => {control.disabled = value;});
  }

  function errorMessage(error) {
    const messages = {
      '23505': '같은 기록이 이미 있습니다. 입력값을 확인하세요.',
      '23514': '입력 범위와 시험 체제를 확인하세요. 체제를 바꿀 때는 기존 성적도 새 체제 규칙에 맞아야 합니다.',
      '22023': '입력 형식을 확인하세요.',
      '42501': '관리 권한을 확인해 주세요.',
      'P0002': '기록을 찾을 수 없습니다. 목록을 다시 조회해 주세요.'
    };
    if (error.code === '23514' && error.message === 'vocational_inquiry_conflict') return error.hint || '직업탐구 응시자는 같은 시험에 통합사회·통합과학을 함께 저장할 수 없습니다.';
    if (error.code === '22023' && error.message === 'readonly_field') return '체제·과목·지표·기관은 수정할 수 없습니다.';
    if (error.code === 'P0002' && error.message === 'parent_exam_missing') return '성적을 복원하려면 시험을 먼저 복원해 주세요.';
    return messages[error.code] ?? '처리하지 못했습니다. 목록을 다시 조회한 뒤 시도해 주세요.';
  }

  function openEditor(record, recordKind) {
    if (operation) return;
    closeEditor();
    activeEdit = {record, recordKind, account: owner};
    el('adminEditTitle').textContent = record.label + ' 수정';
    if (recordKind !== 'exams') {
      const context = document.createElement('p');
      const values = record.values;
      context.textContent = [curriculumLabel(values.curriculum), values.subject,
        recordKind === 'goals' ? metricLabels[values.metric] : '',
        recordKind === 'goals' ? values.provider || '전체 기관' : ''].filter(Boolean).join(' · ') + ' (읽기 전용)';
      editFields.append(context);
    }
    for (const [key, labelText, type, required] of editableFields(recordKind, record.values)) {
      const label = document.createElement('label');
      label.textContent = labelText;
      const input = document.createElement(type === 'select' ? 'select' : 'input');
      if (type === 'select') input.replaceChildren(...curricula.map(([value, text]) => new Option(text, value)));
      else input.type = type;
      input.name = key;
      input.required = required;
      input.value = record.values[key] ?? (key === 'curriculum' ? 'selective' : '');
      if (type === 'number') {
        input.min = key === 'admission_year' ? '2027' : ['round_no', 'grade'].includes(key) ? '1' : '0';
        input.step = ['admission_year', 'round_no', 'grade'].includes(key) ? '1' : '0.01';
        if (key === 'admission_year') input.max = '2100';
        if (key === 'percentile') input.max = '100';
        if (key === 'grade') input.max = '9';
        if (key === 'target' && record.values.metric === 'grade') {
          input.min = '1'; input.max = '9'; input.step = '1';
        }
        if (key === 'target' && record.values.metric === 'percentile') input.max = '100';
      }
      label.append(input);
      editFields.append(label);
    }
    editor.hidden = false;
    el('adminEditTitle').focus();
  }

  async function perform(recordKind, record, action, patch = {}) {
    const account = owner, current = version, token = {};
    operation = token;
    setBusy(true);
    const output = action === 'update' ? el('adminEditStatus') : status;
    output.textContent = '처리 중입니다.';
    try {
      const response = action === 'update'
        ? await db.rpc('edu_admin_update_record', {p_kind: recordKind, p_key: record.key, p_values: patch})
        : await db.rpc('edu_admin_record_action', {p_kind: recordKind, p_key: record.key, p_action: action});
      if (response.error) throw response.error;
      if (operation !== token || account !== owner || current !== version) return;
      window.EduDrafts?.saved(editor);
      closeEditor();
      await refreshRecords();
      if (operation !== token || account !== owner || current !== version) return;
      const loaded = await load();
      if (loaded) status.textContent = {
        update: '수정했습니다.', trash: '휴지통으로 이동했습니다.',
        restore: '복원했습니다.', purge: '영구삭제했습니다.'
      }[action];
    } catch (error) {
      if (operation === token && account === owner) output.textContent = errorMessage(error);
    } finally {
      if (operation === token) {
        operation = null;
        setBusy(false);
      }
    }
  }

  async function load() {
    const current = ++version, account = owner;
    closeEditor();
    list.replaceChildren();
    next.hidden = true;
    el('adminPrevious').hidden = true;
    status.textContent = '관리 기록을 불러오는 중입니다.';
    try {
      const response = await db.rpc('edu_admin_list_records', {
        p_kind: kind.value, p_deleted: deleted.checked, p_limit: 20, p_offset: offset
      });
      if (current !== version || account !== owner) return false;
      if (response.error) throw response.error;
      const recordKind = kind.value;
      for (const record of response.data.records) {
        const item = document.createElement('li');
        const title = document.createElement('strong'), summary = document.createElement('p');
        title.textContent = record.label;
        summary.textContent = record.summary;
        item.append(title, summary);
        if (!deleted.checked && record.values) {
          const edit = document.createElement('button');
          edit.type = 'button';
          edit.textContent = '수정';
          edit.onclick = () => {
            if (current === version) openEditor(record, recordKind);
          };
          item.append(edit);
        }
        const actions = deleted.checked ?
          [['restore', '복원'], ['purge', '영구삭제']] : [['trash', '휴지통으로 이동']];
        for (const [action, label] of actions) {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = label;
          button.onclick = () => {
            if (operation || current !== version || !owner) return;
            const prompt = action === 'purge' ?
              '이 기록을 영구삭제할까요? 영구삭제한 기록은 복구할 수 없습니다.' :
              action === 'restore' ? '이 기록을 복원할까요?' : '이 기록을 휴지통으로 이동할까요?';
            if (confirm(prompt)) return perform(recordKind, record, action);
          };
          item.append(button);
        }
        list.append(item);
      }
      next.hidden = !response.data.has_more;
      el('adminPrevious').hidden = offset === 0;
      status.textContent = response.data.records.length ? '' : '표시할 기록이 없습니다.';
      return true;
    } catch (error) {
      if (current === version) status.textContent = errorMessage(error);
      return false;
    }
  }

  editor.onsubmit = event => {
    event.preventDefault();
    if (operation || !activeEdit || activeEdit.account !== owner || !editor.reportValidity()) return;
    const {record, recordKind} = activeEdit, patch = {};
    for (const [key, , type, required] of editableFields(recordKind, record.values)) {
      const value = editor.elements[key].value.trim();
      if (required && !value) {
        el('adminEditStatus').textContent = '필수 항목을 입력하세요.';
        return;
      }
      patch[key] = value === '' ? null : type === 'number' ? Number(value) : value;
    }
    return perform(recordKind, record, 'update', patch);
  };
  el('adminEditCancel').onclick = () => {if (!operation) closeEditor();};
  el('adminReload').onclick = () => {if (!operation) {offset = 0; return load();}};
  kind.onchange = deleted.onchange = () => {if (!operation) {offset = 0; return load();}};
  next.onclick = () => {if (!operation) {offset += 20; return load();}};
  el('adminPrevious').onclick = () => {if (!operation) {offset = Math.max(0, offset - 20); return load();}};

  return async user => {
    const account = user?.id ?? null;
    if (account === owner) return;
    owner = account;
    const current = ++version;
    operation = null;
    setBusy(false);
    closeEditor();
    panel.hidden = true;
    list.replaceChildren();
    el('oneIdAccount')?.replaceChildren();
    status.textContent = '';
    offset = 0;
    if (!account || typeof db.rpc !== 'function') return;
    try {
      const response = await db.rpc('edu_admin_context');
      if (current !== version || owner !== account || response.error || response.data?.is_admin !== true) return;
      panel.hidden = false;
      // ICHEONG ONE ID 계정 설정: 중앙 서버가 통합 관리자로 확인한 경우에만 표시 (실패해도 관리 화면은 그대로)
      if (window.IcheongOneId && el('oneIdAccount')) {
        window.IcheongOneId.mountAccount(el('oneIdAccount'), {
          central: db, service: 'edu', redirectTo: location.origin + location.pathname,
          onLogout: async () => el('logout')?.click(),
          onLogoutAll: async () => { localStorage.removeItem('icheong-sso-edu'); for (const k of Object.keys(localStorage)) if (k.startsWith('edu-compass:')) localStorage.removeItem(k); await window.IcheongSso?.logoutAll(db); location.reload(); },
        }).then(box => { if (box && owner !== account) box.remove(); }).catch(() => {});
      }
      await load();
    } catch {
      if (current === version) panel.hidden = true;
    }
  };
}
