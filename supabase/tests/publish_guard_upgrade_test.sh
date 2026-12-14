#!/usr/bin/env bash
# 게시 안전장치 마이그레이션: 기존 게시 자료 보존 · 동시 수정 · 되돌리기 (테스트 DB 전용, 합성 자료)
set -euo pipefail
db="$1"; here="$(cd "$(dirname "$0")" && pwd)"; root="$(dirname "$here")"
guard="$root/migrations/20261218090000_edu_admissions_publish_guard.sql"
q() { psql -X -q -v ON_ERROR_STOP=1 -d "$db" "$@"; }
v() { psql -X -At -v ON_ERROR_STOP=1 -d "$db" -c "$1"; }

pc() { psql -X -At -F'|' -v ON_ERROR_STOP=1 -d "${2:-$db}" -f "$root/inspect/publish_guard_precheck.sql" | grep "^$1 " | cut -d'|' -f2; }
# 0. 적용 전 확인: 미적용·함수 지문 일치 → 적용 가능. 운영 함수가 달라졌으면(drift) 2번이 false
[ "$(pc 1)$(pc 2)$(pc 3)" = "ttt" ] || { echo "FAIL: 적용 전 확인"; psql -X -At -d "$db" -f "$root/inspect/publish_guard_precheck.sql"; exit 1; }
dropdb --if-exists "${db}_drift"; createdb -T "$db" "${db}_drift"
psql -X -q -d "${db}_drift" -c "create or replace function public.edu_source_record(s public.edu_admission_sources) returns jsonb language sql stable as \$\$ select '{}'::jsonb \$\$" >/dev/null
[ "$(pc 2 "${db}_drift")" = f ] || { echo "FAIL: drift 미검출"; exit 1; }
dropdb "${db}_drift"
echo "적용 전 확인(미적용·지문 일치·drift 감지) ok"

# 1. 마이그레이션 전 상태(게시 1, 초안 1)를 만든 뒤 적용 → 행·게시 상태 그대로
q <<'SQL'
insert into public.edu_universities(id, name) values ('aaaaaaaa-0000-0000-0000-000000000001', '합성대학교');
insert into public.edu_admission_sources(id, university, admission_year, title, source_url, published)
  values ('bbbbbbbb-0000-0000-0000-000000000001', '합성대학교', 2028, '2028학년도 시행계획(합성)', 'https://ipsi.synth.invalid/a.pdf', true);
insert into public.edu_admission_programs(id, university_id, admission_year, unit, round, program_type, program_name, quota,
  doc_stage, source_id, state, published_at) values
  ('cccccccc-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 2028, '가학과', 'susi', 'school_record', '교과', 10,
   'plan', 'bbbbbbbb-0000-0000-0000-000000000001', 'published', '2026-12-01'),
  ('cccccccc-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 2028, '나학과', 'susi', 'school_record', '교과', 5,
   'plan', 'bbbbbbbb-0000-0000-0000-000000000001', 'draft', null);
SQL
before=$(v "select md5(string_agg(concat_ws('|', id, university_id, admission_year, campus, unit, round, program_type, program_name, quota,
  method, csat_minimum, doc_stage, source_id, state, version, published_at), ';' order by id)) from public.edu_admission_programs")
src_before=$(v "select md5(string_agg(concat_ws('|', id, university, admission_year, title, source_url, published, version), ';' order by id)) from public.edu_admission_sources")
q -f "$guard" 2>&1 | grep -v NOTICE || true
after=$(v "select md5(string_agg(concat_ws('|', id, university_id, admission_year, campus, unit, round, program_type, program_name, quota,
  method, csat_minimum, doc_stage, source_id, state, version, published_at), ';' order by id)) from public.edu_admission_programs")
src_after=$(v "select md5(string_agg(concat_ws('|', id, university, admission_year, title, source_url, published, version), ';' order by id)) from public.edu_admission_sources")
[ "$before" = "$after" ] && [ "$src_before" = "$src_after" ] || { echo "FAIL: 기존 행이 바뀜"; exit 1; }
[ "$(v "select count(*) from public.edu_admission_programs where state = 'published' and review_status = 'unconfirmed'")" = 1 ] \
  || { echo "FAIL: 기존 게시 자료 보존"; exit 1; }
[ "$(v "select jsonb_array_length(public.edu_public_list_programs('{}', 10, 0)->'records')")" = 1 ] || { echo "FAIL: 공개 조회"; exit 1; }
[ "$(pc 1)" = f ] || { echo "FAIL: 적용 후 재실행 방지 표시"; exit 1; }
echo "기존 게시·초안 자료 보존 ok"

# 2. 동시 수정: 같은 초안에 '원문 불일치 저장'과 '게시'가 동시에 들어와도 게시+보류 상태는 생기지 않는다
q <<'SQL'
insert into auth.users(id, email) values ('99999999-9999-9999-9999-999999999999', 'm@test.invalid');
insert into public.edu_admins(user_id) values ('99999999-9999-9999-9999-999999999999');
SQL
claims='{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}'
for i in $(seq 1 8); do
  ver=$(v "select version from public.edu_admission_programs where id = 'cccccccc-0000-0000-0000-000000000002'")
  st=$(v "select state from public.edu_admission_programs where id = 'cccccccc-0000-0000-0000-000000000002'")
  if [ "$st" = published ]; then
    v "update public.edu_admission_programs set state = 'draft', published_at = null, review_status = 'unconfirmed', version = version + 1 where id = 'cccccccc-0000-0000-0000-000000000002'" >/dev/null
    ver=$((ver + 1))
  fi
  (psql -X -q -d "$db" -c "set role authenticated; set request.jwt.claims = '$claims';
     select public.edu_admin_save_admission('program', 'cccccccc-0000-0000-0000-000000000002', jsonb_build_object(
       'university_id', 'aaaaaaaa-0000-0000-0000-000000000001', 'admission_year', 2028, 'unit', '나학과', 'round', 'susi',
       'program_type', 'school_record', 'program_name', '교과', 'doc_stage', 'plan', 'source_id', 'bbbbbbbb-0000-0000-0000-000000000001',
       'quota', 5, 'review_status', 'source_conflict', 'source_page', '3', 'source_excerpt', '3쪽 원문'), $ver);" >/dev/null 2>&1 || true) &
  (psql -X -q -d "$db" -c "set role authenticated; set request.jwt.claims = '$claims';
     select public.edu_admin_admission_action('program', 'cccccccc-0000-0000-0000-000000000002', 'publish', $ver);" >/dev/null 2>&1 || true) &
  wait
  bad=$(v "select count(*) from public.edu_admission_programs where state = 'published' and review_status in ('source_conflict', 'needs_university')")
  [ "$bad" = 0 ] || { echo "FAIL: 동시 요청 후 보류 자료가 게시됨"; exit 1; }
  ver2=$(v "select version from public.edu_admission_programs where id = 'cccccccc-0000-0000-0000-000000000002'")
  [ "$ver2" = $((ver + 1)) ] || { echo "FAIL: 두 요청 중 하나만 반영돼야 함 ($ver → $ver2)"; exit 1; }
done
echo "동시 수정·게시 경합 8회 ok"

# 4. 검토 정보가 없을 때는 열까지 지운다 (복제 DB에서)
q -c "update public.edu_admission_programs set review_status = 'unconfirmed', source_page = null, source_excerpt = null, doc_version = null, correction_notice = false"
pub=$(v "select count(*) from public.edu_admission_programs where state = 'published'")
dropdb --if-exists "${db}_rb"; createdb -T "$db" "${db}_rb"
psql -X -q -v ON_ERROR_STOP=1 -d "${db}_rb" -f "$root/rollback/20261218_publish_guard_rollback.sql" 2>&1 | grep -v NOTICE || true
cols=$(psql -X -At -d "${db}_rb" -c "select count(*) from information_schema.columns where table_schema = 'public'
  and ((table_name = 'edu_admission_programs' and column_name in ('review_status','source_page','source_excerpt','doc_version','correction_notice'))
    or (table_name = 'edu_admission_sources' and column_name in ('attachment_id','doc_version','file_sha256','corrected_on','supersedes_source_id','supersede_relation')))")
[ "$cols" = 0 ] || { echo "FAIL: 빈 열 삭제 ($cols)"; exit 1; }
[ "$(pc 1 "${db}_rb")$(pc 2 "${db}_rb")" = "tt" ] || { echo "FAIL: 되돌린 뒤 적용 전 상태와 같아야 함(함수 지문)"; exit 1; }
[ "$(psql -X -At -d "${db}_rb" -c "select count(*) from public.edu_admission_programs where state = 'published'")" = "$pub" ] || { echo "FAIL: 게시 자료 유지"; exit 1; }
dropdb "${db}_rb"
echo "되돌리기(빈 열 삭제) ok"

# 3. 되돌리기: 검토 정보가 있으면 열 유지, 함수·트리거는 이전으로
v "update public.edu_admission_programs set state = 'draft', published_at = null, review_status = 'source_conflict', source_page = '3', source_excerpt = '3쪽 원문' where id = 'cccccccc-0000-0000-0000-000000000002'" >/dev/null
q -f "$root/rollback/20261218_publish_guard_rollback.sql" 2>&1 | grep -v "^NOTICE\|^psql.*NOTICE" || true
[ "$(v "select count(*) from pg_trigger where tgname in ('edu_admission_publish_guard','edu_admission_review_reset','edu_admission_source_review_reset')")" = 0 ] || { echo "FAIL: 트리거 남음"; exit 1; }
[ "$(v "select review_status || source_excerpt from public.edu_admission_programs where id = 'cccccccc-0000-0000-0000-000000000002'")" = "source_conflict3쪽 원문" ] \
  || { echo "FAIL: 검토 정보 열이 지워짐"; exit 1; }
[ "$(v "select count(*) from public.edu_admission_programs")" = 2 ] || { echo "FAIL: 행 수"; exit 1; }
v "select pg_get_functiondef('public.edu_admin_admission_action(text,uuid,text,bigint)'::regprocedure)" | grep -q review_hold \
  && { echo "FAIL: 함수가 되돌아가지 않음"; exit 1; }
[ "$(pc 2)" = t ] || { echo "FAIL: 되돌린 함수 5개가 적용 전 지문과 다름"; exit 1; }
# 이전 화면 형식 저장이 되돌린 뒤에도 동작
psql -X -q -v ON_ERROR_STOP=1 -d "$db" -c "set role authenticated; set request.jwt.claims = '$claims';
  select public.edu_admin_save_admission('program', null, jsonb_build_object('university_id', 'aaaaaaaa-0000-0000-0000-000000000001',
   'admission_year', 2028, 'unit', '다학과', 'round', 'susi', 'program_type', 'school_record', 'program_name', '교과', 'doc_stage', 'plan',
   'source_id', 'bbbbbbbb-0000-0000-0000-000000000001'), null);" >/dev/null
echo "되돌리기(데이터 있는 열 유지) ok"
echo "publish_guard_upgrade_test ok"

