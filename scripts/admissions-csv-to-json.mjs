#!/usr/bin/env node
// 공식 입시자료 CSV → edu_admin_import_admissions 입력 JSON 변환·사전 검사 (네트워크·DB 접속 없음)
// 사용: node scripts/admissions-csv-to-json.mjs --programs programs.csv [--changes changes.csv] [--out payload.json]
// 서식: docs/templates/admissions-programs.csv, docs/templates/admissions-changes.csv (UTF-8, 첫 줄 머리글)
// 빈 칸은 미확인(null)으로 둔다. 0 은 0 으로 둔다. 추정값을 넣지 않는다.
import {readFileSync, writeFileSync, rmSync} from 'node:fs';

export const PROGRAM_COLUMNS = ['university', 'region', 'homepage_url', 'admission_url', 'admission_year', 'campus', 'unit', 'round',
  'program_type', 'program_name', 'quota', 'method', 'csat_minimum', 'essay_date', 'interview_date', 'schedule_note', 'doc_stage',
  'verified_on', 'source_title', 'source_url', 'announced_on', 'verified_at', 'publisher', 'doc_kind',
  // 품질 검증용 선택 열(DB로 보내지 않음): scripts/admissions-quality-report.mjs
  'quota_kind', 'review_status', 'source_page', 'source_excerpt', 'doc_version', 'correction_notice', 'review_note',
  // 출처 문서 버전(게시 안전장치 마이그레이션 20261218090000 이후 DB 로 전달)
  'source_attachment_id', 'source_file_sha256', 'source_corrected_on', 'supersedes_source_url', 'supersede_relation',
  // 정시 군(가·나·다): 전형 등록과 따로 scripts/admission-results-csv-to-json.mjs --groups 로 보낸다(DB 로 직접 보내지 않음)
  'csat_group'];
// DB 로 보내는 검토·문서 버전 열. CSV 에 이 열이 하나라도 있을 때만 payload 에 넣는다(이전 CSV·이전 DB 호환).
export const REVIEW_COLUMNS = ['review_status', 'source_page', 'source_excerpt', 'doc_version', 'correction_notice',
  'source_attachment_id', 'source_file_sha256', 'source_corrected_on', 'supersedes_source_url', 'supersede_relation'];
export const CHANGE_COLUMNS = ['university', 'admission_year', 'campus', 'unit', 'program_name', 'doc_stage', 'field', 'before_value',
  'after_value', 'source_url', 'announced_on', 'note'];
const ALIASES = {
  round: {수시: 'susi', 정시: 'jeongsi'},
  program_type: {교과: 'school_record', 학생부교과: 'school_record', 종합: 'comprehensive', 학생부종합: 'comprehensive', 논술: 'essay',
    실기: 'practical', 실기실적: 'practical', 특별: 'special', 수능: 'csat', 정시: 'csat', 기타: 'other'},
  doc_stage: {시행계획: 'plan', 모집요강: 'guideline'},
  publisher: {대학: 'university', 입학처: 'university', 대교협: 'kcue', 한국대학교육협의회: 'kcue', 교육부: 'moe', 어디가: 'adiga',
    대입정보포털: 'adiga', 평가원: 'kice', 한국교육과정평가원: 'kice', 기타: 'other'},
  doc_kind: {시행계획: 'plan', 모집요강: 'guideline', 입시결과: 'result', 공지: 'notice', 기타: 'other'},
  review_status: {검증완료: 'verified', 미확인: 'unconfirmed', 원문불일치: 'source_conflict', 대학확인필요: 'needs_university',
    정정발표확인: 'correction_confirmed', 변경자료반영: 'change_applied'},
  supersede_relation: {미확인: 'unconfirmed', 정정: 'correction', 정정본: 'correction', 대체: 'replacement', 별도: 'separate', 별도문서: 'separate'},
};
const CODES = {
  round: ['susi', 'jeongsi'], program_type: ['school_record', 'comprehensive', 'essay', 'practical', 'special', 'csat', 'other'],
  doc_stage: ['plan', 'guideline'], publisher: ['university', 'kcue', 'moe', 'adiga', 'kice', 'other'],
  doc_kind: ['plan', 'guideline', 'result', 'notice', 'other'],
  review_status: ['verified', 'unconfirmed', 'source_conflict', 'needs_university', 'correction_confirmed', 'change_applied'],
  supersede_relation: ['unconfirmed', 'correction', 'replacement', 'separate'],
};

export function parseCsv(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some(c => c !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (quoted) throw new Error('닫히지 않은 따옴표가 있습니다');
  row.push(cell); if (row.some(c => c !== '')) rows.push(row);
  return rows;
}

export function records(text, columns, label, errors) {
  const [head, ...body] = parseCsv(text);
  if (!head) { errors.push(`${label}: 비어 있음`); return []; }
  const names = head.map(h => h.trim());
  for (const c of names) if (!columns.includes(c)) errors.push(`${label}: 알 수 없는 열 ${c}`);
  return body.map((cells, i) => {
    if (cells.length > names.length) errors.push(`${label} ${i + 2}행: 열 수가 머리글보다 많음`);
    const r = {};
    names.forEach((n, j) => { const v = (cells[j] ?? '').trim(); r[n] = v === '' ? null : v; });
    r.__line = i + 2;
    return r;
  });
}

const isDate = v => v == null || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00Z')));
const isHttps = v => v == null || /^https:\/\/[^\s]+$/.test(v);

function code(r, key, label, errors, required) {
  if (r[key] == null) { if (required) errors.push(`${label}: ${key} 필수`); return null; }
  const v = ALIASES[key]?.[r[key]] ?? r[key];
  if (!CODES[key].includes(v)) errors.push(`${label}: ${key} 값 '${r[key]}' 확인`);
  return v;
}

// 게시 보류 검토 상태(원문 불일치·대학 확인 필요)가 적힌 행은 가져오기 입력에 넣지 않는다.
// 품질 보고서(admissions-quality-report.mjs)가 보류 행을 따로 떼어 낸 뒤 나머지만 넘긴다.
const HELD = /^(원문\s*불일치|대학\s*확인\s*필요|source_conflict|needs_university)$/;
export function convert({programs, changes = '', allowHeld = false, legacy = false}) {
  const errors = [], warnings = [];
  const head = (parseCsv(programs)[0] ?? []).map(h => h.trim());
  const withReview = !legacy && REVIEW_COLUMNS.some(c => head.includes(c));
  const universities = new Map(), sources = new Map(), out = [], keys = new Set();
  for (const r of records(programs, PROGRAM_COLUMNS, 'programs', errors)) {
    const L = `programs ${r.__line}행`;
    for (const k of ['university', 'admission_year', 'unit', 'program_name', 'source_url', 'source_title'])
      if (r[k] == null) errors.push(`${L}: ${k} 필수`);
    const year = Number(r.admission_year);
    if (r.admission_year != null && !(Number.isInteger(year) && year >= 2025 && year <= 2100)) errors.push(`${L}: admission_year 확인`);
    if (r.quota != null && !/^\d+$/.test(r.quota)) errors.push(`${L}: quota 는 0 이상의 정수 또는 빈 칸`);
    for (const k of ['essay_date', 'interview_date', 'verified_on', 'announced_on']) if (!isDate(r[k])) errors.push(`${L}: ${k} 날짜 형식(YYYY-MM-DD)`);
    if (r.verified_at != null && Number.isNaN(Date.parse(r.verified_at))) errors.push(`${L}: verified_at 날짜·시각 형식`);
    for (const k of ['homepage_url', 'admission_url', 'source_url']) if (!isHttps(r[k])) errors.push(`${L}: ${k} 는 https 주소`);
    const round = code(r, 'round', L, errors, true), type = code(r, 'program_type', L, errors, true);
    const stage = code(r, 'doc_stage', L, errors, true), publisher = code(r, 'publisher', L, errors, false);
    const kind = code(r, 'doc_kind', L, errors, false);
    if (r.review_status != null) r.review_status = r.review_status.replace(/\s/g, '');
    const review = code(r, 'review_status', L, errors, false);
    if (r.supersede_relation != null) r.supersede_relation = r.supersede_relation.replace(/\s/g, '');
    const relation = code(r, 'supersede_relation', L, errors, false);
    if (r.source_file_sha256 != null && !/^[0-9a-fA-F]{64}$/.test(r.source_file_sha256)) errors.push(`${L}: source_file_sha256 는 64자리 16진수`);
    if (!isDate(r.source_corrected_on)) errors.push(`${L}: source_corrected_on 날짜 형식(YYYY-MM-DD)`);
    if (!isHttps(r.supersedes_source_url)) errors.push(`${L}: supersedes_source_url 는 https 주소`);
    if ((r.supersedes_source_url == null) !== (relation == null)) errors.push(`${L}: supersedes_source_url·supersede_relation 은 함께 기재`);
    if (r.correction_notice != null && !/^(예|아니오|y|n|yes|no|true|false|1|0)$/i.test(r.correction_notice)) errors.push(`${L}: correction_notice 는 예/아니오`);
    if (!allowHeld && r.review_status != null && HELD.test(r.review_status.trim()))
      errors.push(`${L}: 게시 보류 자료(${r.review_status})는 가져올 수 없음 — admissions-quality-report.mjs --out-payload 로 분리`);

    if (r.university) {
      const u = {name: r.university, region: r.region, homepage_url: r.homepage_url, admission_url: r.admission_url};
      const prev = universities.get(r.university);
      if (!prev) universities.set(r.university, u);
      else for (const k of ['region', 'homepage_url', 'admission_url'])
        if (u[k] != null && prev[k] != null && u[k] !== prev[k]) errors.push(`${L}: 같은 대학의 ${k} 가 다른 행과 다름`);
        else if (prev[k] == null && u[k] != null) prev[k] = u[k];
    }
    if (r.source_url && r.admission_year) {
      const key = r.source_url + '\u0000' + year;
      const s = {university: r.university, admission_year: year, title: r.source_title, source_url: r.source_url,
                 announced_on: r.announced_on, verified_at: r.verified_at, publisher, doc_kind: kind};
      if (withReview) Object.assign(s, {attachment_id: r.source_attachment_id, doc_version: r.doc_version,
        file_sha256: r.source_file_sha256?.toLowerCase() ?? null, corrected_on: r.source_corrected_on,
        supersedes_source_url: r.supersedes_source_url, supersede_relation: relation});
      const prev = sources.get(key);
      if (!prev) sources.set(key, s);
      else for (const k of ['title', 'announced_on', 'verified_at', 'publisher', 'doc_kind', 'attachment_id', 'doc_version',
                            'file_sha256', 'corrected_on', 'supersedes_source_url', 'supersede_relation'])
        if (s[k] != null && prev[k] != null && s[k] !== prev[k]) errors.push(`${L}: 같은 출처(${r.source_url})의 ${k} 가 다른 행과 다름`);
    }
    const pk = [r.university, year, r.campus ?? '', r.unit, r.program_name, stage].join('\u0000');
    if (keys.has(pk)) errors.push(`${L}: 같은 대학·학년도·캠퍼스·모집단위·전형명·단계가 이미 있음`);
    keys.add(pk);
    if (r.quota == null || r.csat_minimum == null) warnings.push(`${L}: 미확인 칸 ${['quota', 'csat_minimum', 'method'].filter(k => r[k] == null).join(', ')}`);
    out.push({university: r.university, admission_year: year, campus: r.campus, unit: r.unit, round, program_type: type,
      program_name: r.program_name, quota: r.quota == null ? null : Number(r.quota), method: r.method, csat_minimum: r.csat_minimum,
      essay_date: r.essay_date, interview_date: r.interview_date, schedule_note: r.schedule_note, doc_stage: stage,
      verified_on: r.verified_on, source_url: r.source_url,
      ...(withReview ? {review_status: review ?? 'unconfirmed', source_page: r.source_page, source_excerpt: r.source_excerpt,
        doc_version: r.doc_version, correction_notice: r.correction_notice == null ? false : /^(예|y|yes|true|1)$/i.test(r.correction_notice)} : {})});
  }
  const changeRows = [];
  if (changes) for (const r of records(changes, CHANGE_COLUMNS, 'changes', errors)) {
    const L = `changes ${r.__line}행`;
    for (const k of ['university', 'admission_year', 'unit', 'program_name', 'doc_stage', 'field', 'source_url'])
      if (r[k] == null) errors.push(`${L}: ${k} 필수`);
    if (r.before_value == null && r.after_value == null) errors.push(`${L}: before_value·after_value 중 하나 필요`);
    if (!isDate(r.announced_on)) errors.push(`${L}: announced_on 날짜 형식`);
    if (!isHttps(r.source_url)) errors.push(`${L}: source_url 는 https 주소`);
    const stage = code(r, 'doc_stage', L, errors, true);
    changeRows.push({university: r.university, admission_year: Number(r.admission_year), campus: r.campus, unit: r.unit,
      program_name: r.program_name, doc_stage: stage, field: r.field, before_value: r.before_value, after_value: r.after_value,
      source_url: r.source_url, announced_on: r.announced_on, note: r.note});
  }
  return {payload: {universities: [...universities.values()], sources: [...sources.values()], programs: out, changes: changeRows},
          errors, warnings};
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = Object.fromEntries(process.argv.slice(2).reduce((acc, v, i, arr) => (v.startsWith('--') ? acc.concat([[v.slice(2), arr[i + 1]]]) : acc), []));
  const out = a.out || 'admissions-payload.json';
  // 이전 실행에서 남은 파일을 먼저 지운다: 이번 검사가 실패하면 가져오기 파일이 남지 않는다.
  rmSync(out, {force: true});
  if (!a.programs) { console.error('사용: --programs 전형.csv [--changes 변경.csv] [--out payload.json] [--legacy 1]'); process.exit(2); }
  const {payload, errors, warnings} = convert({programs: readFileSync(a.programs, 'utf8'),
    changes: a.changes ? readFileSync(a.changes, 'utf8') : '', legacy: Boolean(a.legacy)});
  for (const w of warnings) console.error('참고: ' + w);
  for (const e of errors) console.error('오류: ' + e);
  if (errors.length) process.exit(1);
  writeFileSync(out, JSON.stringify(payload, null, 2));
  console.log(JSON.stringify({universities: payload.universities.length, sources: payload.sources.length,
    programs: payload.programs.length, changes: payload.changes.length}));
}
