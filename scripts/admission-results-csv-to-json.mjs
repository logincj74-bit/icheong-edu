#!/usr/bin/env node
// 정시 군·입시결과(입결) CSV → 원장 함수 입력 JSON 변환·사전 검사 (네트워크·DB 접속 없음)
//  --groups programs.csv  → edu_admin_set_csat_groups 입력 (정시 행의 csat_group: 가/나/다)
//  --results results.csv  → edu_admin_import_results 입력
//  [--hold-years 2025]    → 그 결과 학년도 행에 review_note '원문 정정본 대조 전 — 게시 보류' 를 붙인다
// 빈 칸은 미확인(null)으로 둔다. 값을 계산하거나 채우지 않는다. 일괄 등록은 검증완료를 받지 않는다(원장 개별 확인).
import {readFileSync, writeFileSync, rmSync} from 'node:fs';
import {records} from './admissions-csv-to-json.mjs';

export const RESULT_COLUMNS = ['university', 'result_year', 'campus', 'unit', 'round', 'program_type', 'program_name', 'csat_group',
  'quota', 'applicants', 'competition_rate', 'first_cut_50', 'first_cut_70', 'final_cut_50', 'final_cut_70', 'score_basis',
  'extra_admits', 'fill_rate', 'source_title', 'source_url', 'source_page', 'verified_on', 'note'];
const GROUP = {가: 'ga', 나: 'na', 다: 'da', ga: 'ga', na: 'na', da: 'da'};
const ROUND = {수시: 'susi', 정시: 'jeongsi', susi: 'susi', jeongsi: 'jeongsi'};
const TYPE = {교과: 'school_record', 학생부교과: 'school_record', 종합: 'comprehensive', 학생부종합: 'comprehensive', 논술: 'essay',
  실기: 'practical', 실기실적: 'practical', 특별: 'special', 수능: 'csat', 정시: 'csat', 기타: 'other'};
const STAGE = {시행계획: 'plan', 모집요강: 'guideline'};
const INT = /^\d+$/, DEC = /^\d+(\.\d+)?$/;
const isDate = v => v == null || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00Z')));

export function groups(text) {
  const errors = [], out = [];
  const cols = (readHead(text));
  for (const r of records(text, cols, 'programs', errors)) {
    const L = `programs ${r.__line}행`;
    const round = ROUND[r.round];
    if (r.csat_group == null) { if (round === 'jeongsi') errors.push(`${L}: 정시 행에 csat_group 없음`); continue; }
    if (!GROUP[r.csat_group]) { errors.push(`${L}: csat_group '${r.csat_group}' 은 가/나/다`); continue; }
    if (round !== 'jeongsi') { errors.push(`${L}: 수시 행에는 csat_group 을 넣지 않음`); continue; }
    out.push({university: r.university, admission_year: Number(r.admission_year), campus: r.campus, unit: r.unit,
      program_name: r.program_name, doc_stage: STAGE[r.doc_stage] ?? r.doc_stage, csat_group: GROUP[r.csat_group],
      review_status: r.review_status});
  }
  return {items: out, errors};
}
const readHead = text => text.replace(/^﻿/, '').split(/\r?\n/, 1)[0].split(',').map(h => h.trim());

export function results(text, {holdYears = []} = {}) {
  const errors = [], out = [], keys = new Set();
  for (const r of records(text, RESULT_COLUMNS, 'results', errors)) {
    const L = `results ${r.__line}행`;
    for (const k of ['university', 'result_year', 'unit', 'round', 'program_type', 'program_name', 'source_title', 'source_url'])
      if (r[k] == null) errors.push(`${L}: ${k} 필수`);
    const year = Number(r.result_year);
    if (!(Number.isInteger(year) && year >= 2015 && year <= 2100)) errors.push(`${L}: result_year 확인`);
    const round = ROUND[r.round], type = TYPE[r.program_type];
    if (!round) errors.push(`${L}: round '${r.round}'`);
    if (!type) errors.push(`${L}: program_type '${r.program_type}'`);
    let group = null;
    if (r.csat_group != null) { group = GROUP[r.csat_group]; if (!group || round !== 'jeongsi') errors.push(`${L}: csat_group 확인`); }
    for (const k of ['quota', 'applicants', 'extra_admits']) if (r[k] != null && !INT.test(r[k])) errors.push(`${L}: ${k} 는 0 이상의 정수 또는 빈 칸`);
    for (const k of ['competition_rate', 'first_cut_50', 'first_cut_70', 'final_cut_50', 'final_cut_70', 'fill_rate'])
      if (r[k] != null && !DEC.test(r[k])) errors.push(`${L}: ${k} 는 숫자 또는 빈 칸`);
    if (r.source_url != null && !/^https:\/\/[^\s]+$/.test(r.source_url)) errors.push(`${L}: source_url 는 https 주소`);
    if (r.source_page != null && !/^[0-9]+(\s*[-~,]\s*[0-9]+)*$/.test(r.source_page)) errors.push(`${L}: source_page 는 쪽 번호`);
    if (!isDate(r.verified_on)) errors.push(`${L}: verified_on 날짜 형식(YYYY-MM-DD)`);
    const k = [r.university, year, r.campus ?? '', r.unit, round, r.program_name, group ?? ''].join('\u0000');
    if (keys.has(k)) errors.push(`${L}: 같은 대학·학년도·캠퍼스·모집단위·모집시기·전형명·군이 이미 있음`);
    keys.add(k);
    const row = {university: r.university, result_year: year, campus: r.campus, unit: r.unit, round, program_type: type,
      program_name: r.program_name, csat_group: group};
    for (const c of ['quota', 'applicants', 'competition_rate', 'first_cut_50', 'first_cut_70', 'final_cut_50', 'final_cut_70',
      'score_basis', 'extra_admits', 'fill_rate', 'source_title', 'source_url', 'source_page', 'verified_on', 'note']) row[c] = r[c];
    row.review_status = 'unconfirmed';
    if (holdYears.includes(year)) row.review_note = '원문 정정본 대조 전 — 게시 보류';
    out.push(row);
  }
  return {rows: out, errors};
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = Object.fromEntries(process.argv.slice(2).reduce((acc, v, i, arr) => (v.startsWith('--') ? acc.concat([[v.slice(2), arr[i + 1]]]) : acc), []));
  const out = a.out || 'admission-extras.json';
  rmSync(out, {force: true});
  if (!a.groups && !a.results) { console.error('사용: [--groups programs.csv] [--results results.csv] [--hold-years 2025,2024] [--out 파일]'); process.exit(2); }
  const doc = {}, errors = [];
  if (a.groups) { const g = groups(readFileSync(a.groups, 'utf8')); doc.groups = g.items; errors.push(...g.errors); }
  if (a.results) {
    const holdYears = (a['hold-years'] ?? '').split(',').filter(Boolean).map(Number);
    const r = results(readFileSync(a.results, 'utf8'), {holdYears}); doc.results = r.rows; errors.push(...r.errors);
  }
  for (const e of errors) console.error('오류: ' + e);
  if (errors.length) process.exit(1);
  writeFileSync(out, JSON.stringify(doc, null, 2));
  console.log(JSON.stringify({groups: doc.groups?.length ?? 0, results: doc.results?.length ?? 0}));
}
