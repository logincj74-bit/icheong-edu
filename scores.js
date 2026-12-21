import {scoreSeries,renderScoreChart} from './score-chart.js?v=release1';
import {curricula, curriculumOf, curriculumLabel, subjectsFor, allowsElective, metricsFor} from './curriculum.js?v=2028';
const metrics = [
  ['raw_score', '원점수'],
  ['standard_score', '표준점수'],
  ['percentile', '백분위'],
  ['grade', '등급']
];

const scoreColumns = 'exam_id,subject,raw_score,standard_score,percentile,grade';
const inquiry = subject => subject === '탐구 1' || subject === '탐구 2';
const normalizeElective = value => value.replace(/\s/g, '');

export function trendRows(exams, scores, subject, metric, provider = '', curriculum = 'selective') {
  return exams.filter(exam => curriculumOf(exam) === curriculum && (!provider || exam.provider === provider))
    .slice(0, 3).reverse().map(exam => {
      const score = scores.find(item => item.exam_id === exam.id && item.subject === subject);
      return {...exam, value: score?.[metric] ?? null, elective: score?.elective ?? null};
    });
}

const sampleExams = [26, 19, 12].map((day, index) => ({
  id: String(day), exam_date: '2026-12-' + day, provider: '예시 시행기관',
  title: '윈터 연습 모의고사', curriculum: 'integrated', round_no: 3 - index
}));
const sampleScores = sampleExams.map((exam, i) => ({
  exam_id: exam.id, subject: '국어', raw_score: 82 - i * 7,
  standard_score: 124 - i * 4, percentile: 88 - i * 6, grade: 2 + i
}));

export function setupScores(db, el) {
  const msg = text => {el('scoreStatus').textContent = text;};
  const examSelect = el('scoreExam'), subjectSelect = el('scoreSubject');
  const trendSubject = el('trendSubject'), trendMetric = el('trendMetric');
  const providerSelect = el('trendProvider'), form = el('scoreForm');
  const trendCurriculum = el('trendCurriculum');
  const selectedCurriculum = () => curriculumOf(exams.find(e => e.id === examSelect.value));
  const electiveInput = el('scoreElective');
  const electiveField = el('scoreElectiveField');
  const goals = new Map();
  const goalInput = el('goalValue');
  let goalKey, goalAvailable = false, goalWrite;
  const goalForm = el('goalForm'), goalStatus = el('goalStatus');
  const goalSave = el('goalSave');
  let electiveAvailable = false;
  let owner = null, exams = [], scores = [], demo = false, pending = false, revision = 0;

  function options(select, entries, value = select.value) {
    select.replaceChildren(...entries.map(([key, label]) => new Option(label, key)));
    if (entries.some(([key]) => key === value)) select.value = value;
  }

  options(trendCurriculum, curricula);
  options(subjectSelect, subjectsFor('selective').map(name => [name, name]));
  options(trendSubject, subjectsFor('selective').map(name => [name, name]));
  options(trendMetric, metrics.map(([key, label]) => [key, label]), 'percentile');

  function renderGoal(rows, metric) {
    const latest = rows.find(row => row.value !== null);
    const section = el('scoreGoal');
    const result = el('goalResult');
    section.hidden = !latest;
    goalSave.hidden = !goalAvailable;
    goalSave.disabled = !!goalWrite;
    el('goalHint').textContent = goalAvailable ? '비운 뒤 저장하면 목표를 삭제합니다.' : '현재 화면에서만 비교합니다.';
    result.textContent = '';
    if (!latest) return;

    const label = metrics.find(([key]) => key === metric)[1];
    const grade = metric === 'grade';
    const key = JSON.stringify([trendCurriculum.value, trendSubject.value, metric, providerSelect.value]);
    if (key !== goalKey) {
      goalKey = key;
      goalStatus.textContent = '';
      goalInput.value = goals.get(key) ?? '';
    }
    el('goalLabel').textContent = `${trendSubject.value} 목표 ${label}`;
    goalInput.min = grade ? '1' : '0';
    goalInput.step = grade ? '1' : '0.01';
    goalInput.inputMode = grade ? 'numeric' : 'decimal';
    if (grade || metric === 'percentile') goalInput.max = grade ? '9' : '100';
    else goalInput.removeAttribute('max');

    if (!goalInput.validity.valid) {
      result.textContent = `목표 ${label}의 입력 범위를 확인하세요.`;
      return;
    }
    const baseline = `최근 입력 기록 ${latest.exam_date} · ${latest.provider} · ${label} ${latest.value}`;
    if (goalInput.value === '') {
      if (!goalAvailable) goals.delete(key);
      result.textContent = baseline;
      return;
    }

    const target = goalInput.valueAsNumber;
    if (!goalAvailable) goals.set(key, target);
    const gap = Number((grade ? latest.value - target : target - latest.value).toFixed(2));
    const unit = grade ? '등급' : '점';
    result.textContent = `${baseline} · ${gap > 0 ? `${gap}${unit} 향상 필요` : '목표 도달'}`;
  }

  function renderTrend() {
    options(trendSubject, subjectsFor(trendCurriculum.value).map(name => [name, name]));
    const allowed = metricsFor(trendSubject.value, trendCurriculum.value);
    options(trendMetric, metrics.filter(([key]) => allowed.includes(key)));
    const filtered = exams.filter(e => curriculumOf(e) === trendCurriculum.value);
    options(providerSelect, [['', '전체 기관'], ...[...new Set(filtered.map(e => e.provider))].map(name => [name, name])]);
    const metric = trendMetric.value;
    const rows = trendRows(exams, scores, trendSubject.value, metric, providerSelect.value, trendCurriculum.value);
    renderGoal([...rows].reverse(), metric);
    const chart=el('longTermChart');
    if(chart)renderScoreChart(chart,scoreSeries(exams,scores,{curriculum:trendCurriculum.value,subject:trendSubject.value,metric,provider:providerSelect.value}),metric);
    const container = el('trendRows');
    container.replaceChildren();
    if (!rows.length) {
      container.textContent = '시험을 등록하면 최근 3회 비교가 표시됩니다.';
      return;
    }
    const maximum = metric === 'grade' ? 9 : metric === 'percentile' ? 100 :
      Math.max(1, ...rows.map(row => row.value ?? 0));
    for (const row of rows) {
      const item = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = [row.exam_date, row.provider, row.title, row.round_no + '회', curriculumLabel(curriculumOf(row)), row.elective].filter(Boolean).join(' · ');
      const value = document.createElement('strong');
      value.textContent = row.value === null ? '미입력' : String(row.value) + (metric === 'grade' ? '등급' : '');
      item.append(label, value);
      if (row.value !== null) {
        const track = document.createElement('div');
        track.className = 'trend-track';
        track.setAttribute('aria-hidden', 'true');
        const bar = document.createElement('div');
        bar.style.width = (metric === 'grade' ? 10 - row.value : row.value) / maximum * 100 + '%';
        track.append(bar);
        item.append(track);
      }
      container.append(item);
    }
  }

  const vocationalMessage = '직업탐구 응시자는 직업탐구 영역만 응시합니다. 같은 시험에 통합사회·통합과학과 함께 저장할 수 없습니다.';
  function vocationalBlocked(subject = subjectSelect.value) {
    if (selectedCurriculum() !== 'integrated') return false;
    const rows = scores.filter(score => score.exam_id === examSelect.value);
    if (rows.some(score => score.subject === subject)) return false;
    return subject === '성공적인 직업생활'
      ? rows.some(score => ['통합사회', '통합과학'].includes(score.subject))
      : ['통합사회', '통합과학'].includes(subject) && rows.some(score => score.subject === '성공적인 직업생활');
  }

  function fillScore() {
    const curriculum = selectedCurriculum();
    options(subjectSelect, subjectsFor(curriculum).map(name => [name, name]));
    const allowed = metricsFor(subjectSelect.value, curriculum);
    const blocked = vocationalBlocked();
    const row = scores.find(score => score.exam_id === examSelect.value && score.subject === subjectSelect.value);
    for (const [key] of metrics) {
      const input = form.elements[key];
      input.closest('label').hidden = !allowed.includes(key);
      input.disabled = !allowed.includes(key) || blocked;
      input.value = allowed.includes(key) ? row?.[key] ?? '' : '';
    }
    electiveField.hidden = !(demo || electiveAvailable) || !allowsElective(subjectSelect.value, curriculum);
    electiveInput.disabled = electiveField.hidden || blocked;
    electiveInput.value = electiveField.hidden ? '' : row?.elective ?? '';
    el('deleteScore').disabled = !row || pending;
    el('saveScore').disabled = !examSelect.value || pending || blocked;
    const rows = scores.filter(score => score.exam_id === examSelect.value);
    const mixed = rows.some(score => score.subject === '성공적인 직업생활') && rows.some(score => ['통합사회', '통합과학'].includes(score.subject));
    el('scoreInquiryHint').textContent = curriculum !== 'integrated' ? '' : mixed
      ? '기존 동시 기록입니다. 저장된 과목의 점수는 수정할 수 있습니다. 원장 확인 후 필요한 기록만 직접 정리해 주세요.'
      : blocked ? vocationalMessage : rows.some(score => ['성공적인 직업생활', '통합사회', '통합과학'].includes(score.subject))
        ? vocationalMessage : '';

  }

  function render() {
    el('scoreForm').hidden = !exams.length || (!owner && !demo);
    el('scoreDemo').hidden = !!owner || demo;
    el('scoreHint').textContent = demo ? '연습용 예시입니다. 입력값은 이 화면에서만 유지됩니다.' :
      owner ? '시험을 선택해 성적표에 표시된 항목만 입력하세요.' : '로그인하면 내 기록을 저장할 수 있습니다.';
    options(examSelect, exams.map(e => [e.id, [e.exam_date, e.provider, e.title, e.round_no + '회', curriculumLabel(curriculumOf(e))].join(' · ')]));
    options(providerSelect, [['', '전체 기관'], ...[...new Set(exams.map(e => e.provider))].map(name => [name, name])]);
    fillScore();
    renderTrend();
  }

  examSelect.onchange = () => {
    fillScore();
    trendCurriculum.value = selectedCurriculum();
    renderTrend();
  };
  subjectSelect.onchange = fillScore;
  trendCurriculum.onchange = () => {goalKey = undefined; renderTrend();};
  trendSubject.onchange = trendMetric.onchange = providerSelect.onchange = renderTrend;
  goalInput.oninput = () => {
    goalStatus.textContent = '';
    renderTrend();
  };
  goalForm.onsubmit = async event => {
    event.preventDefault();
    if (!goalAvailable || !owner || goalWrite || !goalInput.reportValidity()) return;
    const key = goalKey;
    const [curriculum, subject, metric, provider] = JSON.parse(key);
    const target = goalInput.value === '' ? null : goalInput.valueAsNumber;
    const account = owner;
    const write = {};
    goalWrite = write;
    goalSave.disabled = true;
    goalStatus.textContent = '목표를 저장하는 중입니다.';
    try {
      const table = db.from('edu_score_goals');
      const fields = {user_id: account, curriculum, subject, metric, provider};
      const response = target === null ? await table.delete().match(fields) :
        await table.upsert({...fields, target}, {onConflict: 'user_id,curriculum,subject,metric,provider'});
      if (response.error) throw response.error;
      if (goalWrite !== write || owner !== account) return;
      if (target === null) goals.delete(key);
      else goals.set(key, target);
      window.EduDrafts?.saved(goalForm);
      if (goalKey === key) goalStatus.textContent = target === null ?
        '저장한 목표를 삭제했습니다.' : '목표를 저장했습니다.';
    } catch (error) {
      if (goalWrite === write && owner === account && goalKey === key) goalStatus.textContent =
        error.code === '23514' ? '목표의 입력 범위를 확인하세요.' : '목표를 저장하지 못했습니다. 다시 시도하세요.';
    } finally {
      if (goalWrite === write) {
        goalWrite = undefined;
        goalSave.disabled = false;
      }
    }
  };
  el('scoreDemo').onclick = () => {
    demo = true;
    exams = sampleExams;
    trendCurriculum.value = 'integrated';
    scores = sampleScores.map(row => ({...row}));
    render();
  };

  async function save(remove = false) {
    if (pending || (!owner && !demo) || !examSelect.value) return;
    if (!remove && vocationalBlocked()) {msg(vocationalMessage); return;}
    const version = revision;
    const row = {exam_id: examSelect.value, user_id: owner, subject: subjectSelect.value};
    for (const [key] of metrics) {
      const value = form.elements[key].value;
      row[key] = form.elements[key].disabled || value === '' ? null : Number(value);
    }
    if (!remove && metrics.every(([key]) => row[key] === null)) {
      msg('점수나 등급을 하나 이상 입력하세요. 등록한 성적을 지우려면 삭제를 선택하세요.');
      return;
    }
    if (!remove && (demo || electiveAvailable)) {
      row.elective = allowsElective(row.subject, selectedCurriculum()) ? electiveInput.value.trim() || null : null;
      if (row.elective && [...row.elective].length > 40) {
        msg('선택과목명은 40자 이내로 입력하세요.');
        return;
      }
      if (row.elective && inquiry(row.subject) && scores.some(score =>
        score.exam_id === row.exam_id && score.subject !== row.subject && inquiry(score.subject) &&
        score.elective && normalizeElective(score.elective) === normalizeElective(row.elective)
      )) {
        msg('탐구 1과 탐구 2에 같은 과목을 저장할 수 없습니다.');
        return;
      }
    }
    pending = true;
    el('saveScore').disabled = el('deleteScore').disabled = true;
    try {
      if (!demo) {
        const table = db.from('edu_scores');
        const result = remove ? await table.delete().match({
          exam_id: row.exam_id, subject: row.subject, user_id: owner
        }) : await table.upsert(row, {onConflict: 'exam_id,subject'});
        if (result.error) throw result.error;
      }
      if (version !== revision) return;
      scores = scores.filter(score => score.exam_id !== row.exam_id || score.subject !== row.subject);
      if (!remove) scores.push(row);
      window.EduDrafts?.saved(form);
      trendCurriculum.value = selectedCurriculum();
      options(trendSubject, subjectsFor(trendCurriculum.value).map(name => [name, name]));
      trendSubject.value = row.subject;
      msg(remove ? '과목 성적을 삭제했습니다.' : demo ? '연습 성적을 반영했습니다.' : '과목 성적을 저장했습니다.');
      // 저장하면 '다음 과목 입력' 버튼을 보여 한 시험의 성적을 이어서 입력하게 한다.
      if (!remove) {
        const list = [...subjectSelect.options].filter(o => !o.disabled), at = list.findIndex(o => o.value === row.subject);
        let hint = document.getElementById('scoreNext');
        if (!hint) {hint = document.createElement('button'); hint.type = 'button'; hint.id = 'scoreNext'; hint.className = 'score-next'; el('scoreStatus').after(hint);}
        hint.hidden = !(at >= 0 && at < list.length - 1);
        if (!hint.hidden) {const next = list[at + 1]; hint.textContent = '다음 과목 입력 → ' + next.textContent; hint.onclick = () => {subjectSelect.value = next.value; fillScore(); hint.hidden = true; form.querySelector('input:not([disabled])')?.focus();};}
      }
    } catch (error) {
      if (version === revision) {
        if (error.code === '23505' && inquiry(row.subject) && row.elective) {
          msg('탐구 1과 탐구 2에 같은 과목을 저장할 수 없습니다. 과목을 맞바꾸려면 한쪽 과목명을 비워 먼저 저장하세요.');
        } else if (error.code === '23514' && error.message === 'vocational_inquiry_conflict') {
          msg(error.hint || vocationalMessage);
        } else if (error.code === '23514') {
          msg('이 시험 체제의 과목·점수 항목과 입력 범위를 확인하세요.');
        } else {
          msg('성적을 처리하지 못했습니다. 연결 상태를 확인하고 다시 시도하세요.');
        }
        return;
      }
    } finally {
      pending = false;
      el('saveScore').disabled = !examSelect.value || vocationalBlocked();
      el('deleteScore').disabled = !scores.some(score => score.exam_id === examSelect.value && score.subject === subjectSelect.value);
    }
    if (version === revision) render();
  }

  form.onsubmit = event => {event.preventDefault(); return save();};
  el('deleteScore').onclick = () => {
    if (confirm('선택한 시험의 이 과목 성적을 삭제할까요?')) return save(true);
  };

  render();
  return async (user, records = []) => {
    const version = ++revision;
    const nextOwner = user?.id ?? null;
    if (nextOwner !== owner || demo) {
      trendCurriculum.value = 'selective';
      goals.clear();
      goalAvailable = false;
      goalWrite = undefined;
      goalStatus.textContent = '';
      goalKey = undefined;
      goalInput.value = '';
    }
    owner = nextOwner;
    demo = false;
    electiveAvailable = false;
    exams = [];
    scores = [];
    msg('');
    render();
    if (!owner || !records.length) return;
    const account = owner;
    let [result, goalResult] = await Promise.all([
      db.from('edu_scores').select(scoreColumns + ',elective').eq('user_id', account),
      goalAvailable ? Promise.resolve(null) :
        db.from('edu_score_goals').select('curriculum,subject,metric,provider,target').eq('user_id', account)
    ]);
    if (version !== revision) return;
    if (goalResult && !goalResult.error) {
      goals.clear();
      for (const {curriculum = 'selective', subject, metric, provider, target} of goalResult.data) {
        goals.set(JSON.stringify([curriculum, subject, metric, provider]), target);
      }
      goalKey = undefined;
      goalAvailable = true;
    }
    const missingElective = ['42703', 'PGRST204'].includes(result.error?.code) &&
      /\belective\b/i.test(result.error?.message ?? '');
    if (version !== revision) return;
    if (missingElective) {
      result = await db.from('edu_scores').select(scoreColumns).eq('user_id', account);
    }
    if (version !== revision) return;
    if (result.error) {
      exams = [];
      render();
      msg('성적을 불러오지 못했습니다. 새로고침해 다시 시도하세요.');
      return;
    }
    electiveAvailable = !missingElective;
    const hadExams = exams.length > 0;
    exams = records;
    if (!hadExams && !records.some(e => curriculumOf(e) === trendCurriculum.value)) trendCurriculum.value = curriculumOf(records[0]);
    scores = result.data;
    render();
  };
}
