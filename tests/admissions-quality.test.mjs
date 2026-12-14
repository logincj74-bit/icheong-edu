// 입시자료 품질 검증 단위 검사 — 합성 자료만 사용(실제 대학 자료 아님)
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {qualityReport, toMarkdown, checkMethod, checkCsat} from '../scripts/admissions-quality-report.mjs';
import {convert} from '../scripts/admissions-csv-to-json.mjs';

const fx = f => readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8');
const H = 'university,admission_year,campus,unit,round,program_type,program_name,quota,quota_kind,method,csat_minimum,doc_stage,source_title,source_url,announced_on,verified_at,review_status,source_page,source_excerpt';
const row = (o = {}) => {
  const d = {university: '합성대학교', admission_year: '2028', campus: '본교', unit: '가학과', round: '수시', program_type: '교과',
    program_name: '교과우수', quota: '10', quota_kind: '정원내', method: '교과 100%', csat_minimum: '없음', doc_stage: '시행계획',
    source_title: '2028학년도 시행계획(합성)', source_url: 'https://ipsi.synth.invalid/p.pdf', announced_on: '2026-04-30',
    verified_at: '2026-05-01T09:00:00+09:00', review_status: '검증 완료', source_page: '3', source_excerpt: '', ...o};
  return H.split(',').map(k => (/[,"]/.test(d[k]) ? `"${d[k].replace(/"/g, '""')}"` : d[k])).join(',');
};
const csv = (...rows) => [H, ...rows].join('\n');

test('합성 픽스처: 보류·참고·확정 구분', () => {
  const r = qualityReport({programs: fx('admissions-quality-programs.csv'), totals: fx('admissions-quality-totals.csv')});
  assert.equal(r.summary.programs, 5);
  assert.equal(r.summary.hold, 3);
  assert.equal(r.summary.sum_mismatch, 0);          // 자료 미완성 합계는 확정 오류가 아님
  assert.equal(r.summary.sum_incomplete, 2);
  const conflict = r.programs.find(p => p.program_name === '미래인재');
  assert.equal(conflict.status, 'hold');
  assert.equal(conflict.review_status, 'source_conflict');
  assert.equal(conflict.source_excerpt, '14쪽: 2개 합 6 / 31쪽: 2개 합 7'); // 원문 표현 보존
  assert.equal(r.payload, null);                    // 오류가 있으면 가져오기 입력을 만들지 않음
  assert.match(toMarkdown(r), /게시 보류 대상/);
});

test('정상 자료는 ok, 검토 정보는 DB 계약 키로만 전달(정원구분·메모는 제외)', () => {
  const r = qualityReport({programs: csv(row())});
  assert.equal(r.summary.normal, 1);
  assert.equal(r.summary.errors, 0);
  const p = r.payload.programs[0];
  for (const k of ['quota_kind', 'review_note']) assert.equal(k in p, false);
  assert.equal(p.review_status, 'verified');
  assert.equal(p.source_page, '3');
  // --legacy: 게시 안전장치 적용 전 DB 용 이전 형식
  const old = qualityReport({programs: csv(row()), legacy: true}).payload.programs[0];
  for (const k of ['review_status', 'source_page', 'source_excerpt', 'doc_version', 'correction_notice']) assert.equal(k in old, false);
});

test('미확인 값은 null 유지·미확인 분류', () => {
  const r = qualityReport({programs: csv(row({quota: '', csat_minimum: '', review_status: ''}))});
  assert.equal(r.payload.programs[0].quota, null);
  assert.equal(r.payload.programs[0].csat_minimum, null);
  assert.equal(r.programs[0].status, 'review');
  assert.equal(r.programs[0].review_status, 'unconfirmed');
});

test('합계: complete=예 이고 빈 값이 없을 때만 확정 불일치', () => {
  const programs = csv(row(), row({unit: '나학과', quota: '7'}));
  const T = 'university,admission_year,scope,quota_kind,declared_quota,complete\n';
  assert.equal(qualityReport({programs, totals: T + '합성대학교,2028,수시,정원내,18,예'}).sums[0].status, 'mismatch');
  assert.equal(qualityReport({programs, totals: T + '합성대학교,2028,수시,정원내,18,아니오'}).sums[0].status, 'incomplete');
  assert.equal(qualityReport({programs, totals: T + '합성대학교,2028,수시,정원내,17,예'}).sums[0].status, 'match');
  const blank = csv(row(), row({unit: '나학과', quota: ''}));
  assert.equal(qualityReport({programs: blank, totals: T + '합성대학교,2028,수시,정원내,18,예'}).sums[0].status, 'incomplete');
  // 정원 외는 정원 내 합계에 섞지 않음
  const mixed = csv(row(), row({unit: '나학과', quota: '3', quota_kind: '정원외'}));
  assert.equal(qualityReport({programs: mixed, totals: T + '합성대학교,2028,전체,정원내,10,예'}).sums[0].status, 'match');
});

test('학년도 혼용·표기만 다른 중복·캠퍼스 누락', () => {
  const r = qualityReport({programs: csv(
    row({source_title: '2027학년도 시행계획(합성)', source_url: 'https://ipsi.synth.invalid/q.pdf'}),
    row({unit: '다학과', program_name: '교과 우수전형'}), row({unit: '다학과', program_name: '교과우수'}),
    row({unit: '라학과', campus: ''}))});
  const msgs = r.findings.map(f => f.category + ':' + f.message).join('\n');
  assert.match(msgs, /year:출처 문서의 학년도\(2027\)/);
  assert.match(msgs, /duplicate:.*표기만 다른 같은 전형/);
  assert.match(msgs, /campus:같은 대학의 다른 행은 캠퍼스가 있는데/);
});

test('원문 불일치는 원문 쪽·표현 없으면 오류, 있으면 보류', () => {
  const bad = qualityReport({programs: csv(row({review_status: '원문 불일치', source_page: ''}))});
  assert.ok(bad.summary.errors >= 1);
  const ok = qualityReport({programs: csv(row({review_status: '원문 불일치', source_excerpt: '3쪽 A / 9쪽 B'}))});
  assert.equal(ok.summary.errors, 0);
  assert.equal(ok.programs[0].status, 'hold');
  assert.ok(ok.payload);   // 가져오기는 초안으로 가능, 게시만 보류
});

test('반영비율·수능최저 표현 검사', () => {
  assert.deepEqual(checkMethod('교과 80%, 서류 20%'), []);
  assert.equal(checkMethod('교과 80%, 서류 30%').length, 1);
  assert.deepEqual(checkMethod('1단계 서류 100%(3배수) 2단계 1단계 70%, 면접 30%'), []);
  assert.deepEqual(checkMethod('교과 100%'), []);
  assert.deepEqual(checkCsat('3개 영역 합 7'), []);
  assert.deepEqual(checkCsat('2개 영역 각 3등급'), []);
  assert.deepEqual(checkCsat('없음'), []);
  assert.ok(checkCsat('2개 합 20').length);
  assert.ok(checkCsat('3개 영역 10등급 이내').length);
  assert.ok(checkCsat('합 이내').length);
});

test('기존 변환기 픽스처와 호환', () => {
  const old = readFileSync(new URL('../supabase/tests/fixtures/admissions-programs.csv', import.meta.url), 'utf8');
  const a = convert({programs: old});
  const b = qualityReport({programs: old});
  assert.deepEqual(b.payload, a.errors.length ? null : a.payload);
});

// ── PR #63 보완 회귀 검사 ──────────────────────────────────────────────
const T2 = 'university,admission_year,doc_stage,scope,scope_value,quota_kind,declared_quota,complete\n';
const blocked = r => { assert.ok(r.summary.errors >= 1); assert.equal(r.summary.importable, false); assert.equal(r.payload, null); };

test('품질 오류: 학년도 불일치 → payload null', () => {
  blocked(qualityReport({programs: csv(row({source_title: '2027학년도 시행계획(합성)'}))}));
});

test('품질 오류: 확정 합계 불일치 → payload null', () => {
  blocked(qualityReport({programs: csv(row()), totals: T2 + '합성대학교,2028,시행계획,수시,,정원내,11,예'}));
});

test('품질 오류: 원문 불일치인데 쪽 번호 또는 원문 표현 누락 → payload null', () => {
  blocked(qualityReport({programs: csv(row({review_status: '원문 불일치', source_page: '', source_excerpt: '3쪽 A'}))}));
  blocked(qualityReport({programs: csv(row({review_status: '원문 불일치', source_excerpt: ''}))}));
});

test('정상 자료는 기존과 같은 payload', () => {
  const programs = csv(row(), row({unit: '나학과'}));
  const r = qualityReport({programs});
  assert.equal(r.summary.importable, true);
  assert.deepEqual(r.payload, convert({programs}).payload);
});

test('보고서 JSON 에 payload 가 남지 않음(CLI)', async () => {
  const {execFileSync} = await import('node:child_process');
  const {mkdtempSync, writeFileSync: w, readFileSync: rd, existsSync} = await import('node:fs');
  const {tmpdir} = await import('node:os');
  const d = mkdtempSync(tmpdir() + '/aq-');
  w(d + '/p.csv', csv(row(), row({unit: '나학과', review_status: '대학 확인 필요', source_excerpt: '5쪽 원문'})));
  const script = new URL('../scripts/admissions-quality-report.mjs', import.meta.url).pathname;
  execFileSync('node', [script, '--programs', d + '/p.csv', '--out-json', d + '/r.json', '--out-payload', d + '/pay.json', '--out-held', d + '/held.json']);
  const rep = JSON.parse(rd(d + '/r.json'));
  assert.equal('payload' in rep, false);
  const pay = JSON.parse(rd(d + '/pay.json'));
  assert.deepEqual(pay.programs.map(p => p.unit), ['가학과']);                 // 보류 행 제외
  assert.deepEqual(JSON.parse(rd(d + '/held.json')).rows.map(x => x.unit), ['나학과']);
  // 오류가 있으면 payload 파일을 만들지 않음
  w(d + '/bad.csv', csv(row({source_title: '2027학년도 시행계획(합성)'})));
  assert.throws(() => execFileSync('node', [script, '--programs', d + '/bad.csv', '--out-json', d + '/r2.json', '--out-payload', d + '/pay2.json'], {stdio: 'pipe'}));
  assert.equal(existsSync(d + '/pay2.json'), false);
  assert.equal(JSON.parse(rd(d + '/r2.json')).summary.importable, false);
});

test('보류 행은 가져오기 입력에서 분리, 변환기 직접 사용은 차단', () => {
  const programs = csv(row(), row({unit: '나학과', review_status: '원문 불일치', source_excerpt: '3쪽 A / 9쪽 B'}));
  const r = qualityReport({programs});
  assert.equal(r.summary.importable, true);
  assert.deepEqual(r.payload.programs.map(p => p.unit), ['가학과']);
  assert.equal(r.held.length, 1);
  assert.equal(r.held[0].source_excerpt, '3쪽 A / 9쪽 B');
  assert.equal(r.summary.held_excluded, 1);
  const direct = convert({programs});
  assert.ok(direct.errors.some(e => /게시 보류 자료/.test(e)));       // 변환기만으로는 못 넘김
  // 보류 전형에 딸린 변경 전후 기록도 함께 제외
  const changes = 'university,admission_year,campus,unit,program_name,doc_stage,field,before_value,after_value,source_url\n'
    + '합성대학교,2028,본교,나학과,교과우수,시행계획,quota,5,6,https://ipsi.synth.invalid/p.pdf\n'
    + '합성대학교,2028,본교,가학과,교과우수,시행계획,quota,9,10,https://ipsi.synth.invalid/p.pdf';
  assert.deepEqual(qualityReport({programs, changes}).payload.changes.map(c => c.unit), ['가학과']);
});

test('합계: 시행계획·모집요강 혼합 방지', () => {
  const programs = csv(row(), row({doc_stage: '모집요강', source_title: '2028학년도 모집요강(합성)', source_url: 'https://ipsi.synth.invalid/g.pdf'}));
  const mixed = qualityReport({programs, totals: T2 + '합성대학교,2028,,수시,,정원내,20,예'});
  assert.equal(mixed.sums[0].status, 'stage_mixed');
  assert.equal(mixed.payload, null);
  const plan = qualityReport({programs, totals: T2 + '합성대학교,2028,시행계획,수시,,정원내,10,예'});
  assert.equal(plan.sums[0].status, 'match');
});

test('합계: 정원 내·외 중복 집계 방지, 정원구분 필수', () => {
  const programs = csv(row(), row({unit: '나학과', quota: '3', quota_kind: '정원외'}));
  const s = t => qualityReport({programs, totals: T2 + t}).sums[0];
  assert.equal(s('합성대학교,2028,시행계획,전체,,정원내,10,예').status, 'match');
  assert.equal(s('합성대학교,2028,시행계획,전체,,정원외,3,예').status, 'match');
  assert.equal(s('합성대학교,2028,시행계획,전체,,전체,13,예').status, 'match');
  assert.equal(s('합성대학교,2028,시행계획,전체,,전체,16,예').status, 'mismatch');
  const noKind = qualityReport({programs, totals: T2 + '합성대학교,2028,시행계획,전체,,,13,예'});
  assert.equal(noKind.sums.length, 0);
  assert.ok(noKind.summary.errors >= 1);
  // 정원구분 없는 행은 어느 합계에도 넣지 않고 미완성
  const unk = csv(row(), row({unit: '나학과', quota: '3', quota_kind: ''}));
  assert.equal(qualityReport({programs: unk, totals: T2 + '합성대학교,2028,시행계획,전체,,전체,13,예'}).sums[0].status, 'incomplete');
});

test('합계: complete=예인데 대상 행 없음 → 확인, 미완성과 확정 오류 구분', () => {
  const r = qualityReport({programs: csv(row()), totals: T2 + '합성대학교,2028,시행계획,정시,,정원내,30,예'});
  assert.equal(r.sums[0].status, 'no_rows');
  assert.equal(r.summary.sum_no_rows, 1);
  assert.ok(r.findings.some(f => f.category === 'sum' && f.severity === 'warning'));
  assert.equal(r.summary.importable, true);       // 확정 오류 아님
  const r2 = qualityReport({programs: csv(row()), totals: T2 + '합성대학교,2028,시행계획,정시,,정원내,30,아니오'});
  assert.ok(r2.findings.some(f => f.category === 'sum' && f.severity === 'info'));
});

test('합계: 모집인원 null 과 0 구분', () => {
  const zero = csv(row(), row({unit: '나학과', quota: '0'}));
  const z = qualityReport({programs: zero, totals: T2 + '합성대학교,2028,시행계획,수시,,정원내,10,예'}).sums[0];
  assert.equal(z.status, 'match'); assert.equal(z.zero_quota, 1); assert.equal(z.missing_quota, 0);
  const nul = csv(row(), row({unit: '나학과', quota: ''}));
  const n = qualityReport({programs: nul, totals: T2 + '합성대학교,2028,시행계획,수시,,정원내,10,예'}).sums[0];
  assert.equal(n.status, 'incomplete'); assert.equal(n.missing_quota, 1); assert.equal(n.zero_quota, 0);
  assert.equal(qualityReport({programs: nul}).payload.programs[1].quota, null);
  assert.equal(qualityReport({programs: zero}).payload.programs[1].quota, 0);
});

// ── 게시 안전장치 연계 ──────────────────────────────────────────────
test('오래된 payload 파일 오사용 방지: 실패한 재검사는 이전 파일을 지움(보고서·변환기 모두)', async () => {
  const {execFileSync} = await import('node:child_process');
  const {mkdtempSync, writeFileSync: w, readFileSync: rd, existsSync} = await import('node:fs');
  const {tmpdir} = await import('node:os');
  const {createHash} = await import('node:crypto');
  const d = mkdtempSync(tmpdir() + '/aq-stale-');
  const rep = new URL('../scripts/admissions-quality-report.mjs', import.meta.url).pathname;
  const conv = new URL('../scripts/admissions-csv-to-json.mjs', import.meta.url).pathname;
  w(d + '/ok.csv', csv(row()));
  w(d + '/bad.csv', csv(row({source_title: '2027학년도 시행계획(합성)'})));
  execFileSync('node', [rep, '--programs', d + '/ok.csv', '--out-json', d + '/r.json', '--out-payload', d + '/pay.json', '--out-held', d + '/held.json']);
  const r1 = JSON.parse(rd(d + '/r.json'));
  assert.equal(createHash('sha256').update(rd(d + '/pay.json', 'utf8')).digest('hex'), r1.summary.payload_sha256);   // 지문 대조
  assert.equal(r1.summary.input_sha256.programs, createHash('sha256').update(rd(d + '/ok.csv', 'utf8')).digest('hex'));
  w(d + '/held.json', '{"stale":true}');
  assert.throws(() => execFileSync('node', [rep, '--programs', d + '/bad.csv', '--out-json', d + '/r.json',
    '--out-payload', d + '/pay.json', '--out-held', d + '/held.json'], {stdio: 'pipe'}));
  assert.equal(existsSync(d + '/pay.json'), false);
  assert.equal(JSON.parse(rd(d + '/held.json')).stale, undefined);        // 이전 보류 묶음이 아니라 이번 결과
  assert.equal(JSON.parse(rd(d + '/r.json')).summary.payload_sha256, null);
  // 입력 파일이 없어 중간에 멈춰도 이전 파일은 남지 않음
  w(d + '/pay.json', '{"stale":true}');
  assert.throws(() => execFileSync('node', [rep, '--programs', d + '/none.csv', '--out-payload', d + '/pay.json'], {stdio: 'pipe'}));
  assert.equal(existsSync(d + '/pay.json'), false);
  // 변환기 직접 사용도 같음
  execFileSync('node', [conv, '--programs', d + '/ok.csv', '--out', d + '/c.json'], {stdio: 'pipe'});
  assert.ok(existsSync(d + '/c.json'));
  assert.throws(() => execFileSync('node', [conv, '--programs', d + '/bad2.csv', '--out', d + '/c.json'], {stdio: 'pipe'}));
  assert.equal(existsSync(d + '/c.json'), false);
});

test('출처 문서 버전 정보 전달·검사', () => {
  const H2 = H + ',doc_version,correction_notice,source_attachment_id,source_file_sha256,source_corrected_on,supersedes_source_url,supersede_relation';
  const ext = (o = {}, e = []) => row(o) + ',' + e.join(',');
  const good = [H2, ext({}, ['정정본', '예', 'fileSeq=2', 'A'.repeat(64), '2026-05-10', 'https://ipsi.synth.invalid/old.pdf', '미확인'])].join('\n');
  const {payload, errors} = convert({programs: good});
  assert.deepEqual(errors, []);
  assert.deepEqual(payload.sources[0], {university: '합성대학교', admission_year: 2028, title: '2028학년도 시행계획(합성)',
    source_url: 'https://ipsi.synth.invalid/p.pdf', announced_on: '2026-04-30', verified_at: '2026-05-01T09:00:00+09:00',
    publisher: null, doc_kind: null, attachment_id: 'fileSeq=2', doc_version: '정정본', file_sha256: 'a'.repeat(64),
    corrected_on: '2026-05-10', supersedes_source_url: 'https://ipsi.synth.invalid/old.pdf', supersede_relation: 'unconfirmed'});
  assert.equal(payload.programs[0].correction_notice, true);
  const bad = [H2, ext({}, ['', '아마', '', 'xyz', '2026/05/10', 'http://x', ''])].join('\n');
  const e = convert({programs: bad}).errors.join('\n');
  for (const m of ['source_file_sha256', 'source_corrected_on', 'supersedes_source_url 는 https', 'correction_notice', '함께 기재'])
    assert.match(e, new RegExp(m));
  // 같은 출처 주소에 다른 파일 지문 → 오류(덮어쓰기 방지)
  const two = [H2, ext({}, ['', '', '', 'a'.repeat(64), '', '', '']), ext({unit: '나학과'}, ['', '', '', 'b'.repeat(64), '', '', ''])].join('\n');
  assert.match(convert({programs: two}).errors.join('\n'), /file_sha256 가 다른 행과 다름/);
});
