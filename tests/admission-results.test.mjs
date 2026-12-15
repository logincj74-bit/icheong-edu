import test from 'node:test';
import assert from 'node:assert/strict';
import {groups, results} from '../scripts/admission-results-csv-to-json.mjs';

const H = 'university,result_year,campus,unit,round,program_type,program_name,csat_group,quota,applicants,competition_rate,first_cut_50,first_cut_70,final_cut_50,final_cut_70,score_basis,extra_admits,fill_rate,source_title,source_url,source_page,verified_on,note\n';

test('입결: 빈 칸은 null 그대로, 검증완료로 올리지 않음, 보류 학년도 표시', () => {
  const {rows, errors} = results(H +
    '합성대,2026,본교,가학과,수시,논술,논술(일반),,5,250,50.00,,,,,,,20.0,결과,https://x.invalid/a.pdf,3,2026-12-15,최초합 비공개\n' +
    '합성대,2025,본교,가학과,정시,수능,수능(일반),나,10,,,,,95.5,94.1,백분위,,,가이드북,https://x.invalid/b.pdf,,,\n', {holdYears: [2025]});
  assert.deepEqual(errors, []);
  assert.equal(rows[0].final_cut_50, null);
  assert.equal(rows[0].first_cut_50, null);
  assert.equal(rows[0].review_status, 'unconfirmed');
  assert.equal(rows[0].review_note, undefined);
  assert.equal(rows[1].csat_group, 'na');
  assert.equal(rows[1].round, 'jeongsi');
  assert.match(rows[1].review_note, /게시 보류/);
});

test('입결: 형식 오류·수시 군·중복 키를 거부', () => {
  const {errors} = results(H +
    '합성대,2026,,가학과,수시,논술,논술(일반),나,5.5,abc,,,,,,,,,결과,http://x.invalid/a.pdf,3쪽,,\n' +
    '합성대,2026,,가학과,수시,논술,논술(일반),,5,,,,,,,,,,결과,https://x.invalid/a.pdf,,,\n' +
    '합성대,2026,,가학과,수시,논술,논술(일반),,5,,,,,,,,,,결과,https://x.invalid/a.pdf,,,\n');
  for (const re of [/csat_group/, /quota/, /applicants/, /https/, /source_page/, /이미 있음/])
    assert.ok(errors.some(e => re.test(e)), re.source);
});

test('정시 군: 정시 행만, 가/나/다만', () => {
  const head = 'university,admission_year,campus,unit,round,program_type,program_name,csat_group,doc_stage\n';
  const ok = groups(head + '합성대,2028,,가학과,정시,수능,수능(일반),다,시행계획\n합성대,2028,,가학과,수시,논술,논술(일반),,시행계획\n');
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.items.length, 1);
  assert.equal(ok.items[0].csat_group, 'da');
  assert.equal(ok.items[0].doc_stage, 'plan');
  const bad = groups(head + '합성대,2028,,가학과,정시,수능,수능(일반),라,시행계획\n합성대,2028,,가학과,수시,논술,논술(일반),가,시행계획\n합성대,2028,,나학과,정시,수능,수능(일반),,시행계획\n');
  assert.equal(bad.errors.length, 3);
});
