#!/usr/bin/env node
// 공식 입시자료 CSV → edu_admin_import_admissions 입력 JSON 변환·사전 검사 (네트워크·DB 접속 없음)
// 사용: node scripts/admissions-csv-to-json.mjs --programs programs.csv [--changes changes.csv] [--out payload.json]
// 서식: docs/templates/admissions-programs.csv, docs/templates/admissions-changes.csv (UTF-8, 첫 줄 머리글)
// 빈 칸은 미확인(null)으로 둔다. 0 은 0 으로 둔다. 추정값을 넣지 않는다.
import {readFileSync, writeFileSync, rmSync} from 'node:fs';
export * from '../admissions-csv.js';
import {convert} from '../admissions-csv.js';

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
