#!/usr/bin/env bash
# 관리자 동시 요청: 같은 시험을 두 번 동시에 휴지통으로 보내면 하나는 ok, 다른 하나는 기다렸다가 P0002.
# 같은 시험의 성적 휴지통과 시험 휴지통이 동시에 들어와도 성적이 휴지통에 두 번 들어가지 않음.
# 로컬 테스트 DB 전용. 사용법: concurrent_admin_test.sh <db>
set -euo pipefail
db="$1"; m='99999999-9999-9999-9999-999999999999'; u='55555555-5555-5555-5555-555555555555'
e1='eeeeeeee-0000-0000-0000-000000000001'; e2='eeeeeeee-0000-0000-0000-000000000002'
psql -X -q -v ON_ERROR_STOP=1 -d "$db" <<SQL
insert into auth.users(id, email) values ('$m','m@test.invalid'),('$u','e@test.invalid') on conflict do nothing;
insert into public.edu_admins(user_id) values ('$m') on conflict do nothing;
insert into public.edu_exams(id,user_id,exam_date,provider,title,admission_year) values
  ('$e1','$u','2026-12-01','기관','시험1',2028), ('$e2','$u','2026-12-02','기관','시험2',2028);
insert into public.edu_scores(exam_id,user_id,subject,grade) values
  ('$e1','$u','국어',1),('$e1','$u','수학',2),('$e2','$u','국어',1),('$e2','$u','수학',2);
SQL
call() { # $1 kind, $2 key json, $3 sleep
  psql -X -q -At -d "$db" 2>&1 <<SQL || true
\set ON_ERROR_STOP on
begin;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"$m","session_id":"$m","role":"authenticated"}',true) \gset
select public.edu_admin_record_action('$1', '$2', 'trash')->>'status';
select pg_sleep($3);
commit;
SQL
}
o1="$(mktemp)"; o2="$(mktemp)"; trap 'rm -f "$o1" "$o2"' EXIT
# A) 같은 시험 이중 휴지통
call exams "{\"id\":\"$e1\"}" 2 > "$o1" & p=$!; sleep 1
call exams "{\"id\":\"$e1\"}" 0 > "$o2"; wait $p
grep -qx ok "$o1" && grep -q not_found "$o2" || { echo "FAIL A"; cat "$o1" "$o2"; exit 1; }
# B) 성적 휴지통 먼저 + 시험 휴지통 동시
call scores "{\"exam_id\":\"$e2\",\"subject\":\"국어\"}" 2 > "$o1" & p=$!; sleep 1
call exams "{\"id\":\"$e2\"}" 0 > "$o2"; wait $p
grep -qx ok "$o1" && grep -qx ok "$o2" || { echo "FAIL B"; cat "$o1" "$o2"; exit 1; }
res="$(psql -X -At -d "$db" -c "select (select count(*) from public.edu_exams_trash where id in ('$e1','$e2')),
  (select count(*) from public.edu_scores_trash where exam_id='$e1'),
  (select count(*) from public.edu_scores_trash where exam_id='$e2' and subject='국어'),
  (select count(*) from public.edu_scores_trash where exam_id='$e2'),
  (select count(*) from public.edu_scores where exam_id in ('$e1','$e2'))")"
echo "결과: $res"
[ "$res" = "2|2|1|2|0" ] && echo "concurrent admin test: PASS" || { echo "FAIL: 동시 요청 결과"; exit 1; }
