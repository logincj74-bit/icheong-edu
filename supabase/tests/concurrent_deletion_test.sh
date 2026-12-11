#!/usr/bin/env bash
# 같은 회원의 탈퇴 요청 두 개가 동시에 들어올 때: 하나는 deleted, 다른 하나는 기다렸다가 already_deleted.
# 로컬 테스트 DB 전용. 사용법: concurrent_deletion_test.sh <db>
set -euo pipefail
db="$1"; uid='44444444-4444-4444-4444-444444444444'; sid='44444444-0000-0000-0000-000000000001'
psql -X -q -v ON_ERROR_STOP=1 -d "$db" <<SQL
insert into auth.users(id, email) values ('$uid', 'd@test.invalid');
insert into auth.sessions(id,user_id) values ('$sid','$uid');
insert into public.edu_profiles(user_id, display_name) values ('$uid', '학생D');
insert into public.edu_exams(user_id, exam_date, provider, title, admission_year)
  values ('$uid', '2026-12-03', '전국연합학력평가', '12월 학력평가', 2028);
SQL
call() { # $1 = 커밋 전 대기 초
  psql -X -q -At -v ON_ERROR_STOP=1 -d "$db" <<SQL
begin;
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub','$uid','role','authenticated',
  'session_id','$sid', 'amr',jsonb_build_array(jsonb_build_object('method','password',
  'timestamp',floor(extract(epoch from statement_timestamp())))))::text,true) as claims \gset
select public.delete_my_account('탈퇴')->>'status';
select pg_sleep($1);
commit;
SQL
}
out1="$(mktemp)"; out2="$(mktemp)"; trap 'rm -f "$out1" "$out2"' EXIT
call 3 > "$out1" & p1=$!
sleep 1
start=$(date +%s); call 0 > "$out2"; waited=$(( $(date +%s) - start ))
wait $p1
r1="$(grep -v '^$' "$out1" | head -1)"; r2="$(grep -v '^$' "$out2" | head -1)"
left="$(psql -X -At -d "$db" -c "select (select count(*) from auth.users where id='$uid')+(select count(*) from public.edu_profiles where user_id='$uid')+(select count(*) from public.edu_exams where user_id='$uid')")"
echo "첫 요청: $r1 / 둘째 요청: $r2 (대기 ${waited}초) / 남은 행: $left"
[ "$r1" = deleted ] && [ "$r2" = already_deleted ] && [ "$waited" -ge 1 ] && [ "$left" = 0 ] \
  && echo "concurrent deletion test: PASS" || { echo "FAIL: 동시 요청 처리"; exit 1; }
