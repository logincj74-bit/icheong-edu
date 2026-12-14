#!/usr/bin/env bash
# 출시 마이그레이션 되돌리기 검증 (테스트 DB 전용).
#  1) 기존 데이터(회원·성적·목표·목표 대학·공지·브리핑·입시자료·MBTI)를 만든다
#  2) 새 기능 데이터가 있으면 되돌리기가 거부되고 아무것도 바뀌지 않는다
#  3) 새 기능 데이터를 비우면 되돌리기가 성공하고 기존 데이터는 그대로다
#  4) 마이그레이션 4개를 다시 적용할 수 있다
set -euo pipefail
db="$1"; root="$(cd "$(dirname "$0")/.." && pwd)"
q() { psql -X -q -v ON_ERROR_STOP=1 -d "$db" -At "$@"; }
q >/dev/null <<'SQL'
insert into auth.users(id, email) values ('11111111-1111-1111-1111-111111111111', 'a@test.invalid'),
  ('99999999-9999-9999-9999-999999999999', 'm@test.invalid');
insert into public.edu_admins(user_id) values ('99999999-9999-9999-9999-999999999999');
insert into public.edu_profiles(user_id, display_name) values ('11111111-1111-1111-1111-111111111111', '가상');
insert into public.edu_exams(id, user_id, exam_date, provider, title, admission_year, round_no)
  values ('e0000000-0000-4000-8000-000000000001', '11111111-1111-1111-1111-111111111111', '2026-11-19', '평가원', '수능', 2027, 1);
insert into public.edu_scores(exam_id, user_id, subject, grade) values ('e0000000-0000-4000-8000-000000000001', '11111111-1111-1111-1111-111111111111', '영어', 2);
insert into public.edu_target_universities(user_id, admission_year, priority, university)
  values ('11111111-1111-1111-1111-111111111111', 2028, 1, '합성대학교');
insert into public.edu_notices(title, body) values ('공지', '본문');
insert into public.edu_briefings(week_start, title, body, published) values ('2026-12-07', '브리핑', '본문', true);
insert into public.edu_universities(name) values ('합성대학교');
insert into public.edu_mbti_contents(kind, slug, title, content) values ('type', 'INTJ', 'INTJ', '{}');
-- 새 기능 데이터
insert into public.edu_materials(category, title) values ('study', '자료');
insert into public.edu_mbti_contents(kind, slug, title, content, audience) values ('operation', 'NF', 'NF 운영', '{}', 'admin');
SQL
snap() { q -c "select (select count(*) from auth.users), (select count(*) from public.edu_profiles), (select count(*) from public.edu_exams),
  (select count(*) from public.edu_scores), (select count(*) from public.edu_target_universities), (select count(*) from public.edu_notices),
  (select count(*) from public.edu_briefings), (select count(*) from public.edu_universities), (select count(*) from public.edu_mbti_contents where kind='type')"; }
base=$(snap)
if q < "$root/rollback/20261217_launch_rollback.sql" >/dev/null 2>"$db.err"; then echo "FAIL: 데이터가 있는데 되돌리기 성공"; exit 1; fi
grep -q "rollback_blocked_data_present" "$db.err" || { cat "$db.err"; echo "FAIL: 거부 사유"; exit 1; }
[ "$(q -c "select count(*) from pg_class where relname='edu_materials'")" = 1 ] || { echo "FAIL: 거부됐는데 바뀜"; exit 1; }
q -c "delete from public.edu_materials; delete from public.edu_mbti_contents where kind='operation';" >/dev/null
q < "$root/rollback/20261217_launch_rollback.sql" >/dev/null
[ "$(q -c "select count(*) from pg_class where relname in ('edu_materials','edu_briefing_ingest_log','edu_admin_audit_log')")" = 0 ] || { echo "FAIL: 테이블 남음"; exit 1; }
[ "$(q -c "select count(*) from pg_proc where proname in ('edu_admin_import_admissions','edu_ingest_briefing','edu_admin_stats')")" = 0 ] || { echo "FAIL: 함수 남음"; exit 1; }
[ "$(q -c "select count(*) from storage.buckets where id='edu-materials'")" = 0 ] || { echo "FAIL: 버킷 남음"; exit 1; }
[ "$(snap)" = "$base" ] || { echo "FAIL: 기존 데이터 변화 $base → $(snap)"; exit 1; }
# 되돌린 뒤에도 기존 브리핑 저장 규칙 동작
q -c "select public.edu_briefing_check('{\"week_start\":\"2027-01-04\",\"title\":\"t\",\"body\":\"b\"}')" >/dev/null
for m in $(find "$root/migrations" -name '2026121709*.sql' -o -name '2026121710*.sql' -o -name '2026121711*.sql' -o -name '2026121712*.sql' | sort); do q < "$m" >/dev/null; done
[ "$(q -c "select count(*) from pg_class where relname in ('edu_materials','edu_briefing_ingest_log','edu_admin_audit_log')")" = 3 ] || { echo "FAIL: 다시 적용"; exit 1; }
[ "$(snap)" = "$base" ] || { echo "FAIL: 다시 적용 후 기존 데이터 변화"; exit 1; }
rm -f "$db.err"
echo "rollback test: PASS (데이터 있으면 거부, 비우면 되돌림, 기존 데이터 9종 보존, 다시 적용)"
