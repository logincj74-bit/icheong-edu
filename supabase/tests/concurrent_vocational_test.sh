#!/usr/bin/env bash
# 같은 통합형 시험에 '성공적인 직업생활' 과 '통합사회' 가 동시에 저장될 때 하나만 저장되는지 확인 (테스트 DB 전용)
set -euo pipefail
db="$1"; u='66666666-6666-6666-6666-666666666666'; e='e6666666-0000-0000-0000-000000000001'
psql -X -q -v ON_ERROR_STOP=1 -d "$db" <<SQL
insert into auth.users(id, email) values ('$u', 'v@test.invalid');
insert into public.edu_exams(id, user_id, curriculum, exam_date, provider, title, admission_year)
  values ('$e', '$u', 'integrated', '2027-03-25', '기관', '동시', 2028);
SQL
call() { # $1 subject, $2 sleep
  psql -X -q -At -d "$db" 2>&1 <<SQL || true
\set ON_ERROR_STOP on
begin;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"$u","role":"authenticated"}',true) \gset
insert into public.edu_scores(exam_id, user_id, subject, grade) values ('$e', '$u', '$1', 2);
select 'saved';
select pg_sleep($2);
commit;
SQL
}
o1="$(mktemp)"; o2="$(mktemp)"; trap 'rm -f "$o1" "$o2"' EXIT
call '성공적인 직업생활' 2 > "$o1" & p=$!; sleep 1
call '통합사회' 0 > "$o2"; wait $p
n="$(psql -X -At -d "$db" -c "select string_agg(subject, ',') from public.edu_scores where exam_id = '$e'")"
echo "첫 요청: $(grep -c saved "$o1") 저장 / 둘째 요청: $(grep -o vocational_inquiry_conflict "$o2" | head -1) / 남은 과목: $n"
grep -q saved "$o1" && grep -q vocational_inquiry_conflict "$o2" && [ "$n" = '성공적인 직업생활' ] \
  && echo "concurrent vocational test: PASS" || { echo "FAIL: 동시 저장"; cat "$o1" "$o2"; exit 1; }
