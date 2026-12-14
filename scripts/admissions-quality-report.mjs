#!/usr/bin/env node
// 공식 입시자료 CSV 품질 검증 보고서 (네트워크·DB 접속 없음, 자료를 고치지 않음)
// 사용: node scripts/admissions-quality-report.mjs --programs 전형.csv [--changes 변경.csv] [--totals 합계.csv]
//        [--out-json report.json] [--out-md report.md]
// 기존 변환기(admissions-csv-to-json.mjs)의 오류·참고를 그대로 포함하고, 합계·정원 내외·학년도 혼용·캠퍼스·
// 반영비율·수능최저 표현·출처·검토 상태를 추가로 검사한다. 미확인 값은 null 그대로 두고 추정해 채우지 않는다.
import {readFileSync, writeFileSync, rmSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {convert, records, PROGRAM_COLUMNS} from './admissions-csv-to-json.mjs';

export const TOTAL_COLUMNS = ['university', 'admission_year', 'campus', 'doc_stage', 'scope', 'scope_value', 'quota_kind',
  'declared_quota', 'complete', 'source_url', 'source_page', 'note'];

// 검토 상태: 원문 대조 결과. 원문 불일치·대학 확인 필요는 게시 보류.
export const REVIEW = {
  verified: '검증 완료', unconfirmed: '미확인', source_conflict: '원문 불일치', needs_university: '대학 확인 필요',
  correction_confirmed: '정정 발표 확인', change_applied: '변경 자료 반영',
};
const REVIEW_ALIAS = Object.fromEntries(Object.entries(REVIEW).flatMap(([k, v]) => [[k, k], [v, k], [v.replace(/\s/g, ''), k]]));
export const HOLD_REVIEW = ['source_conflict', 'needs_university'];
const QUOTA_KIND = {정원내: 'in', 정원외: 'out', in: 'in', out: 'out'};
// 합계 CSV 의 정원 구분: 정원내·정원외·전체(정원내+정원외). 비우면 어느 쪽을 더했는지 모호하므로 받지 않는다.
const TOTAL_KIND = {...QUOTA_KIND, 전체: 'all', 정원내외: 'all', all: 'all'};
const SCOPE = {전체: 'all', 대학: 'all', all: 'all', 수시: 'susi', 정시: 'jeongsi', susi: 'susi', jeongsi: 'jeongsi',
  전형: 'program', program: 'program', 모집단위: 'unit', unit: 'unit'};
const ROUND = {수시: 'susi', 정시: 'jeongsi', susi: 'susi', jeongsi: 'jeongsi'};
const STAGE = {시행계획: 'plan', 모집요강: 'guideline', plan: 'plan', guideline: 'guideline'};
const YES = v => v != null && /^(예|y|yes|true|1|o)$/i.test(v);
const norm = s => (s ?? '').replace(/\s+/g, '').replace(/캠퍼스$/, '').toLowerCase();
const normProgram = s => (s ?? '').replace(/[\s()·\-_]/g, '').replace(/전형$/, '').toLowerCase();

// 전형방법 반영비율: 단계(1단계·2단계)별로 % 합이 100인지 본다. % 가 하나뿐이거나 없으면 판단하지 않는다.
export function checkMethod(method) {
  if (method == null) return [];
  const issues = [];
  const parts = method.split(/(?=\d\s*단계)/).map(s => s.trim()).filter(Boolean);
  for (const part of parts) {
    const nums = [...part.matchAll(/(\d+(?:\.\d+)?)\s*%/g)].map(m => Number(m[1]));
    if (nums.some(n => n > 100)) issues.push(`100%를 넘는 비율(${part})`);
    if (/일괄|이내|내외|가산|감산|배수/.test(part)) continue; // 비율이 아닌 % 표현은 판단 보류
    if (nums.length >= 2) {
      const sum = Math.round(nums.reduce((a, b) => a + b, 0) * 100) / 100;
      if (sum !== 100) issues.push(`반영비율 합 ${sum}% (${part})`);
    }
  }
  return issues;
}

// 수능최저 표현: 형식만 본다(내용의 옳고 그름은 원문 대조로만 판단).
export function checkCsat(text) {
  if (text == null) return [];
  const t = text.trim(), issues = [];
  if (/^(없음|미적용|해당\s*없음|-)$/.test(t)) return [];
  const grades = [...t.matchAll(/(\d+)\s*등급/g)].map(m => Number(m[1]));
  if (grades.some(g => g < 1 || g > 9)) issues.push('수능 등급은 1~9');
  const sums = [...t.matchAll(/합\s*(\d+)/g)].map(m => Number(m[1]));
  const counts = [...t.matchAll(/(\d+)\s*개/g)].map(m => Number(m[1]));
  if (/합/.test(t) && !sums.length) issues.push('“합” 뒤 숫자 없음');
  if (sums.length && !counts.length) issues.push('합산 영역 수(N개) 없음');
  if (counts.some(c => c < 1 || c > 6)) issues.push('영역 수는 1~6개');
  sums.forEach((s, i) => { const c = counts[i] ?? counts[0]; if (c && (s < c || s > c * 9)) issues.push(`${c}개 합 ${s} 은 범위 밖`); });
  if (!/\d/.test(t) && !/확인|별도|참고/.test(t)) issues.push('숫자 없는 기준');
  if (/(.)\1{3,}/.test(t)) issues.push('반복 문자');
  return issues;
}

export function qualityReport({programs, changes = '', totals = '', legacy = false}) {
  const base = convert({programs, changes, allowHeld: true, legacy});
  const parseErrors = [];
  const rows = records(programs, PROGRAM_COLUMNS, 'programs', parseErrors);
  const findings = []; // {line, university, program, category, severity, message}
  const add = (r, category, severity, message) => findings.push({line: r?.__line ?? null, university: r?.university ?? null,
    program: r ? [r.campus, r.unit, r.program_name].filter(Boolean).join(' / ') : null, category, severity, message});

  // 행 단위 검사
  const campusByUniv = new Map(), progNorm = new Map(), srcYears = new Map();
  for (const r of rows) {
    const year = Number(r.admission_year);
    r.__round = ROUND[r.round] ?? null; r.__stage = STAGE[r.doc_stage] ?? null;
    r.__kind = r.quota_kind == null ? null : QUOTA_KIND[r.quota_kind.replace(/\s/g, '')];
    if (r.quota_kind != null && !r.__kind) add(r, 'quota_kind', 'error', 'quota_kind 는 정원내·정원외');
    if (r.quota_kind == null) add(r, 'quota_kind', 'info', '정원 내·외 미표시(합계는 정원 내로 계산하지 않고 별도 집계)');
    r.__review = r.review_status == null ? 'unconfirmed' : REVIEW_ALIAS[r.review_status.replace(/\s/g, '')] ?? REVIEW_ALIAS[r.review_status];
    if (r.review_status != null && !r.__review) { add(r, 'review', 'error', `검토 상태 값 확인: ${r.review_status}`); r.__review = 'unconfirmed'; }
    if (r.review_status == null) add(r, 'review', 'info', '검토 상태 미기재 → 미확인으로 분류');
    if (HOLD_REVIEW.includes(r.__review)) {
      add(r, 'review', 'hold', `${REVIEW[r.__review]}: 원문 대조 후 게시${r.review_note ? ` (${r.review_note})` : ''}`);
      if (r.source_page == null || r.source_excerpt == null) add(r, 'review', 'error', '원문 불일치·대학 확인 필요 자료는 source_page·source_excerpt(원문 표현) 필수');
    }
    if (r.source_page != null && !/^\d+(\s*[-~,]\s*\d+)*$/.test(r.source_page)) add(r, 'source', 'error', 'source_page 는 숫자(예: 12, 12-13, 12,15)');
    if (YES(r.correction_notice) && r.__review !== 'correction_confirmed' && r.__review !== 'change_applied')
      add(r, 'review', 'warning', '정정 공지 자료인데 검토 상태가 정정 발표 확인·변경 자료 반영이 아님');
    if (r.__review === 'correction_confirmed' && !YES(r.correction_notice)) add(r, 'review', 'warning', '정정 발표 확인 상태인데 correction_notice 미표시');
    // 출처
    if (r.source_url == null || r.source_title == null) add(r, 'source', 'error', '공식 출처(source_url·source_title) 누락');
    if (r.announced_on == null) add(r, 'source', 'warning', '발표일(announced_on) 누락');
    if (r.verified_at == null && r.verified_on == null) add(r, 'source', 'warning', '확인일(verified_at·verified_on) 누락');
    if (r.source_page == null) add(r, 'source', 'info', 'PDF 페이지 번호 미기재');
    // 학년도 혼용: 출처 제목·문서 버전의 학년도, 같은 출처의 다른 학년도
    const yrs = [...`${r.source_title ?? ''} ${r.doc_version ?? ''}`.matchAll(/(20\d{2})\s*학년도/g)].map(m => Number(m[1]));
    if (yrs.some(y => y !== year)) add(r, 'year', 'error', `출처 문서의 학년도(${yrs.join(',')})와 admission_year(${r.admission_year}) 불일치`);
    if (r.source_url) { const s = srcYears.get(r.source_url) ?? new Set(); s.add(r.admission_year); srcYears.set(r.source_url, s); }
    // 캠퍼스
    if (r.university) { const m = campusByUniv.get(r.university) ?? []; m.push(r); campusByUniv.set(r.university, m); }
    // 같은 전형 표기 차이(공백·괄호·“전형” 접미사)
    const pk = [r.university, year, norm(r.campus), r.unit?.replace(/\s/g, ''), normProgram(r.program_name), r.__stage, r.__kind].join('\u0000');
    const prev = progNorm.get(pk);
    if (prev && prev.program_name !== r.program_name)
      add(r, 'duplicate', 'warning', `${prev.__line}행 “${prev.program_name}”과 표기만 다른 같은 전형으로 보임`);
    else if (prev && prev.campus !== r.campus)
      add(r, 'duplicate', 'warning', `${prev.__line}행과 캠퍼스 표기만 다른 같은 전형으로 보임`);
    if (!prev) progNorm.set(pk, r);
    for (const m of checkMethod(r.method)) add(r, 'method', 'warning', `전형방법 ${m}`);
    for (const m of checkCsat(r.csat_minimum)) add(r, 'csat', 'warning', `수능최저 표현: ${m}`);
  }
  for (const [url, ys] of srcYears) if (ys.size > 1) add(null, 'year', 'error', `같은 출처 ${url} 가 여러 학년도(${[...ys].join(',')})에 쓰임`);
  for (const [u, list] of campusByUniv) {
    const withCampus = list.filter(r => r.campus != null);
    if (withCampus.length && withCampus.length < list.length)
      for (const r of list.filter(x => x.campus == null)) add(r, 'campus', 'warning', `같은 대학의 다른 행은 캠퍼스가 있는데 이 행은 비어 있음`);
    const byNorm = new Map();
    for (const r of withCampus) { const k = norm(r.campus); const s = byNorm.get(k) ?? new Set(); s.add(r.campus); byNorm.set(k, s); }
    for (const s of byNorm.values()) if (s.size > 1) add(null, 'campus', 'warning', `${u}: 캠퍼스 표기 중복(${[...s].join(' / ')})`);
  }

  // 합계: 행에서 계산한 값과 원문이 밝힌 합계(--totals) 비교. complete=예 이고 빈 모집인원이 없을 때만 확정 불일치.
  const sums = [];
  if (totals) for (const t of records(totals, TOTAL_COLUMNS, 'totals', parseErrors)) {
    const scope = SCOPE[t.scope], kind = t.quota_kind == null ? null : TOTAL_KIND[t.quota_kind.replace(/\s/g, '')];
    const stage = t.doc_stage == null ? null : STAGE[t.doc_stage];
    if (!scope || !kind || (t.doc_stage != null && !stage) || !/^\d+$/.test(t.declared_quota ?? '')
        || t.university == null || t.admission_year == null) {
      parseErrors.push(`totals ${t.__line}행: university·admission_year·scope·quota_kind(정원내|정원외|전체)·doc_stage·declared_quota 확인`); continue;
    }
    if ((scope === 'program' || scope === 'unit') && t.scope_value == null) { parseErrors.push(`totals ${t.__line}행: scope_value 필요`); continue; }
    const match = rows.filter(r => r.university === t.university && String(r.admission_year) === String(t.admission_year)
      && (t.campus == null || norm(r.campus) === norm(t.campus)) && (stage == null || r.__stage === stage)
      && (scope === 'all' || (scope === 'susi' || scope === 'jeongsi' ? r.__round === scope
        : scope === 'program' ? normProgram(r.program_name) === normProgram(t.scope_value) : r.unit === t.scope_value)));
    // 정원 내·외: 각 행은 한쪽에만 더한다. 정원구분이 없는 행은 어느 합계에도 넣지 않고 미완성으로 본다.
    const scoped = kind === 'all' ? match.filter(r => r.__kind != null) : match.filter(r => r.__kind === kind);
    const unknownKind = match.filter(r => r.__kind == null).length;
    const missing = scoped.filter(r => r.quota == null).length;   // null(미확인)과 0(모집 없음)은 다르게 센다
    const zero = scoped.filter(r => r.quota != null && Number(r.quota) === 0).length;
    const stages = new Set(match.map(r => r.__stage));
    const computed = scoped.reduce((a, r) => a + (r.quota == null ? 0 : Number(r.quota)), 0);
    const declared = Number(t.declared_quota);
    let status;
    if (stage == null && stages.size > 1) status = 'stage_mixed';    // 시행계획·모집요강을 섞어 더하지 않는다
    else if (!scoped.length) status = 'no_rows';
    else if (computed === declared && !missing && !unknownKind) status = 'match';
    else if (!YES(t.complete) || missing || unknownKind) status = 'incomplete';
    else status = 'mismatch';
    const s = {line: t.__line, university: t.university, admission_year: Number(t.admission_year), campus: t.campus, doc_stage: stage,
      scope, scope_value: t.scope_value, quota_kind: kind, declared, computed, rows: scoped.length, missing_quota: missing, zero_quota: zero,
      unknown_quota_kind: unknownKind, complete: YES(t.complete), status, source_url: t.source_url, source_page: t.source_page};
    sums.push(s);
    const label = `${t.university} ${t.admission_year} ${t.scope}${t.scope_value ? `(${t.scope_value})` : ''}${t.quota_kind ? ` ${t.quota_kind}` : ''}`;
    if (status === 'mismatch') add(null, 'sum', 'error', `합계 불일치: ${label} 원문 ${declared} ≠ 행 합 ${computed}`);
    else if (status === 'incomplete' && computed !== declared)
      add(null, 'sum', 'info', `합계 참고(자료 미완성): ${label} 원문 ${declared}, 현재 행 합 ${computed}, 빈 모집인원 ${missing}, 정원구분 미표시 ${unknownKind}`);
    else if (status === 'stage_mixed') add(null, 'sum', 'error', `합계 계산 불가: ${label} 에 시행계획·모집요강 행이 섞여 있음(doc_stage 지정 필요)`);
    else if (status === 'no_rows') add(null, 'sum', YES(t.complete) ? 'warning' : 'info',
      `합계 확인: ${label} 원문 ${declared}명인데 해당 행이 없음${YES(t.complete) ? '(complete=예 → 누락 여부 확인)' : ''}`);
  }

  // 변환기 결과 반영
  const convErrors = [...base.errors, ...parseErrors.filter(e => !base.errors.includes(e))];
  for (const e of convErrors) {
    const m = /^programs (\d+)행/.exec(e); const r = m ? rows.find(x => x.__line === Number(m[1])) : null;
    add(r, /이미 있음/.test(e) ? 'duplicate' : /출처/.test(e) && /다름/.test(e) ? 'conflict' : /같은 대학/.test(e) ? 'conflict' : 'format', 'error', e);
  }

  // 행 분류
  const byLine = new Map();
  for (const f of findings) if (f.line != null) { const a = byLine.get(f.line) ?? []; a.push(f); byLine.set(f.line, a); }
  const classify = r => {
    const fs = byLine.get(r.__line) ?? [];
    const hold = fs.some(f => f.severity === 'error' || f.severity === 'hold');
    const quotaMissing = r.quota == null || r.csat_minimum == null || r.method == null;
    return {line: r.__line, university: r.university, admission_year: r.admission_year, campus: r.campus, unit: r.unit,
      program_name: r.program_name, doc_stage: r.__stage, quota_kind: r.__kind, review_status: r.__review,
      source_page: r.source_page, source_excerpt: r.source_excerpt,
      status: hold ? 'hold' : r.__review === 'unconfirmed' || quotaMissing || fs.some(f => f.severity === 'warning') ? 'review' : 'ok',
      findings: fs.map(f => `${f.severity}: ${f.message}`)};
  };
  const list = rows.map(classify);
  const cat = c => findings.filter(f => f.category === c && f.severity !== 'info').length;
  const summary = {
    universities: new Set(rows.map(r => r.university).filter(Boolean)).size,
    programs: rows.length,
    normal: list.filter(x => x.status === 'ok').length,
    unconfirmed: list.filter(x => x.review_status === 'unconfirmed').length,
    needs_review: list.filter(x => x.status === 'review').length,
    duplicates: cat('duplicate'),
    conflicts: cat('conflict') + cat('year') + cat('campus'),
    sum_mismatch: sums.filter(s => s.status === 'mismatch').length,
    sum_incomplete: sums.filter(s => s.status === 'incomplete').length,
    sum_no_rows: sums.filter(s => s.status === 'no_rows').length,
    sum_stage_mixed: sums.filter(s => s.status === 'stage_mixed').length,
    source_missing: findings.filter(f => f.category === 'source' && f.severity !== 'info').length,
    hold: list.filter(x => x.status === 'hold').length,
    errors: findings.filter(f => f.severity === 'error').length,
  };
  // 가져오기: 오류가 하나라도 있으면 payload 를 만들지 않는다(변환기 오류 + 품질 검사 오류 전체).
  // 오류가 없으면 게시 보류(원문 불일치·대학 확인 필요) 행을 빼고 만들며, 보류 행은 held 묶음으로만 따로 남긴다.
  summary.importable = summary.errors === 0;
  const heldLines = new Set(list.filter(x => x.status === 'hold').map(x => x.line));
  const payload = summary.importable ? withoutHeld(base.payload, rows, heldLines) : null;
  summary.payload_programs = payload ? payload.programs.length : 0;
  summary.held_excluded = payload ? heldLines.size : 0;
  const held = list.filter(x => x.status === 'hold');
  return {summary, programs: list, sums, findings, payload, held};
}

const progKey = p => [p.university, Number(p.admission_year), p.campus ?? '', p.unit, p.program_name, p.doc_stage].join('\u0000');
function withoutHeld(payload, rows, heldLines) {
  // convert() 는 CSV 행 순서대로 programs 를 하나씩 만든다.
  const programs = payload.programs.filter((_, i) => !heldLines.has(rows[i].__line));
  const heldKeys = new Set(payload.programs.filter((_, i) => heldLines.has(rows[i].__line)).map(progKey));
  const changes = payload.changes.filter(c => !heldKeys.has(progKey(c)));
  const urls = new Set([...programs, ...changes].map(x => x.source_url));
  const names = new Set([...programs, ...changes].map(x => x.university));
  return {universities: payload.universities.filter(u => names.has(u.name)),
    sources: payload.sources.filter(x => urls.has(x.source_url)), programs, changes};
}

export function toMarkdown(rep, title = '입시자료 품질 검증 보고서') {
  const s = rep.summary, L = [];
  L.push(`# ${title}`, '', '> 자료를 고치지 않는 검사 결과입니다. 빈 값은 미확인으로 두며, 합계는 원문이 “전체 자료(complete=예)”라고 밝힌 경우에만 확정 불일치로 봅니다.', '');
  L.push('| 항목 | 값 |', '|---|---|');
  for (const [k, v] of [['전체 대학 수', s.universities], ['전체 전형 수', s.programs], ['정상 자료', s.normal], ['미확인 자료', s.unconfirmed],
    ['확인 필요', s.needs_review], ['중복 의심', s.duplicates], ['충돌(학년도·캠퍼스·출처)', s.conflicts], ['합계 불일치(확정)', s.sum_mismatch],
    ['합계 참고(자료 미완성)', s.sum_incomplete], ['합계 대상 행 없음', s.sum_no_rows], ['합계 단계 혼합', s.sum_stage_mixed], ['출처·발표일·확인일 누락', s.source_missing], ['게시 보류 대상', s.hold],
    ['가져오기(dry-run) 입력 생성', s.importable ? `가능(${s.payload_programs}행, 보류 ${s.held_excluded}행 제외)` : '불가(오류 수정 필요)']]) L.push(`| ${k} | ${v} |`);
  const hold = rep.programs.filter(p => p.status === 'hold');
  if (hold.length) {
    L.push('', '## 게시 보류 대상', '', '| 행 | 대학 | 전형 | 검토 상태 | 원문 쪽 | 사유 |', '|---|---|---|---|---|---|');
    for (const p of hold) L.push(`| ${p.line} | ${p.university ?? ''} | ${[p.campus, p.unit, p.program_name].filter(Boolean).join(' / ')} | ${REVIEW[p.review_status]} | ${p.source_page ?? ''} | ${p.findings.filter(f => /^(error|hold)/.test(f)).join('<br>').replace(/\|/g, '\\|')} |`);
  }
  if (rep.sums.length) {
    L.push('', '## 모집인원 합계', '', '| 대학 | 범위 | 정원 | 원문 | 행 합 | 빈 모집인원 | 판정 |', '|---|---|---|---|---|---|---|');
    const SCOPE_KO = {all: '전체', susi: '수시', jeongsi: '정시', program: '전형', unit: '모집단위'};
    const ST = {match: '일치', mismatch: '불일치(확정)', incomplete: '참고(미완성)', no_rows: '행 없음', stage_mixed: '단계 혼합(계산 불가)'};
    for (const x of rep.sums) L.push(`| ${x.university} ${x.admission_year} | ${SCOPE_KO[x.scope]}${x.scope_value ? ` ${x.scope_value}` : ''} | ${{in: '정원내', out: '정원외', all: '전체'}[x.quota_kind]} | ${x.declared} | ${x.computed} | ${x.missing_quota} | ${ST[x.status]} |`);
  }
  const other = rep.findings.filter(f => f.severity === 'error' || f.severity === 'warning');
  if (other.length) {
    L.push('', '## 확인할 항목', '', '| 행 | 구분 | 등급 | 내용 |', '|---|---|---|---|');
    for (const f of other) L.push(`| ${f.line ?? '-'} | ${f.category} | ${f.severity === 'error' ? '오류' : '확인'} | ${f.message.replace(/\|/g, '\\|')} |`);
  }
  return L.join('\n') + '\n';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = Object.fromEntries(process.argv.slice(2).reduce((acc, v, i, arr) => (v.startsWith('--') ? acc.concat([[v.slice(2), arr[i + 1]]]) : acc), []));
  // 이전 실행에서 남은 출력은 먼저 지운다: 이번 검사가 실패하거나 중간에 멈춰도 오래된 가져오기 파일을 쓸 수 없다.
  for (const k of ['out-payload', 'out-held', 'out-json', 'out-md']) if (a[k]) rmSync(a[k], {force: true});
  if (!a.programs) { console.error('사용: --programs 전형.csv [--changes 변경.csv] [--totals 합계.csv] [--out-json r.json] [--out-md r.md] [--out-payload p.json] [--out-held h.json] [--legacy 1]'); process.exit(2); }
  const rd = f => (f ? readFileSync(f, 'utf8') : '');
  const sha = t => createHash('sha256').update(t).digest('hex');
  const inputs = {programs: rd(a.programs), changes: rd(a.changes), totals: rd(a.totals)};
  const rep = qualityReport({...inputs, legacy: Boolean(a.legacy)});
  // 보고서에 입력 파일·가져오기 파일 지문을 남긴다: 가져오기 직전에 payload 파일의 sha256 과 대조한다.
  rep.summary.generated_at = new Date().toISOString();
  rep.summary.input_sha256 = Object.fromEntries(Object.entries(inputs).filter(([, t]) => t).map(([k, t]) => [k, sha(t)]));
  const payloadText = rep.payload ? JSON.stringify(rep.payload, null, 2) : null;
  rep.summary.payload_sha256 = payloadText ? sha(payloadText) : null;
  // 보고서 JSON 에는 가져오기 입력을 넣지 않는다. 가져오기 입력은 --out-payload 로만, 오류 0일 때만 쓴다.
  const {payload, ...report} = rep;
  if (a['out-json']) writeFileSync(a['out-json'], JSON.stringify(report, null, 2));
  if (a['out-payload']) {
    if (payload) writeFileSync(a['out-payload'], payloadText);
    else console.error('가져오기 입력을 만들지 않았습니다: 오류를 먼저 고치세요');
  }
  if (a['out-held'] && rep.held.length) writeFileSync(a['out-held'], JSON.stringify({note: '게시 보류 묶음 — 가져오기 입력 아님. 원문 재대조 후 review_status 를 고쳐 다시 검사', rows: rep.held}, null, 2));
  if (a['out-md']) writeFileSync(a['out-md'], toMarkdown(rep));
  console.log(JSON.stringify(rep.summary));
  process.exit(rep.summary.errors ? 1 : 0);
}
