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

test('정상 자료는 ok, 가져오기 입력에 품질 열을 넣지 않음', () => {
  const r = qualityReport({programs: csv(row())});
  assert.equal(r.summary.normal, 1);
  assert.equal(r.summary.errors, 0);
  const p = r.payload.programs[0];
  for (const k of ['quota_kind', 'review_status', 'source_page', 'source_excerpt']) assert.equal(k in p, false);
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
