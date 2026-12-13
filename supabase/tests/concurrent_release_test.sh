#!/usr/bin/env bash
# 동시 요청 (테스트 DB 전용)
#  1) 자동화가 같은 주 브리핑을 동시에 두 번 등록 → 한 행만 생기고 둘 다 오류 없음
#  2) 원장 두 기기가 같은 MBTI 가져오기를 동시에 실행 → 한쪽 imported, 다른 쪽 skipped (중복 행 없음)
#  3) 두 기기가 같은 version 으로 같은 MBTI 콘텐츠를 동시에 저장 → 하나만 반영, 다른 하나는 40001
set -euo pipefail
db="$1"; m='99999999-9999-9999-9999-999999999999'
psql -X -q -d "$db" -c "insert into auth.users(id,email) values ('$m','m@test.invalid') on conflict do nothing;
  insert into public.edu_admins(user_id) values ('$m') on conflict do nothing;" >/dev/null
run() { # $1 role, $2 sql, $3 sleep
  psql -X -q -At -d "$db" 2>&1 <<SQL || true
\set ON_ERROR_STOP on
begin;
set local role $1;
select set_config('request.jwt.claims','{"sub":"$m","session_id":"$m","role":"authenticated"}',true) \gset
select $2;
select pg_sleep($3);
commit;
SQL
}
o1="$(mktemp)"; o2="$(mktemp)"; trap 'rm -f "$o1" "$o2"' EXIT
fail() { echo "FAIL: $1"; cat "$o1" "$o2"; exit 1; }

ing="public.edu_ingest_briefing_draft('{\"week_start\":\"2027-02-01\",\"title\":\"동시\",\"body\":\"본문\"}')->>'status'"
run service_role "$ing" 2 > "$o1" & p=$!; sleep 1; run service_role "$ing" 0 > "$o2"; wait $p
n="$(psql -X -At -d "$db" -c "select count(*) from public.edu_briefings where week_start='2027-02-01'")"
grep -qx created "$o1" && grep -qx unchanged "$o2" && [ "$n" = 1 ] || fail "브리핑 동시 등록"
echo "1) 브리핑 동시 등록: created / unchanged, 행 $n"

imp="public.edu_admin_import_mbti('[{\"kind\":\"type\",\"slug\":\"ESTP\",\"title\":\"ESTP\",\"content\":{},\"source\":\"cheongla\",\"source_ref\":\"cc:ESTP\"}]')->>'imported'"
run authenticated "$imp" 2 > "$o1" & p=$!; sleep 1; run authenticated "$imp" 0 > "$o2"; wait $p
n="$(psql -X -At -d "$db" -c "select count(*) from public.edu_mbti_contents where slug='ESTP'")"
grep -qx 1 "$o1" && grep -qx 0 "$o2" && [ "$n" = 1 ] || fail "MBTI 동시 가져오기"
echo "2) MBTI 동시 가져오기: imported 1 / 0, 행 $n"

id="$(psql -X -At -d "$db" -c "select id from public.edu_mbti_contents where slug='ESTP'")"
sv() { echo "public.edu_admin_save_mbti('$id', '{\"kind\":\"type\",\"slug\":\"ESTP\",\"title\":\"$1\",\"content\":{}}', 1)->>'status'"; }
run authenticated "$(sv 기기A)" 2 > "$o1" & p=$!; sleep 1; run authenticated "$(sv 기기B)" 0 > "$o2"; wait $p
row="$(psql -X -At -d "$db" -c "select title, version from public.edu_mbti_contents where id='$id'")"
grep -qx ok "$o1" && grep -q version_conflict "$o2" && [ "$row" = "기기A|2" ] || fail "MBTI 동시 저장"
echo "3) MBTI 동시 저장: ok / version_conflict, 결과 $row"
echo "concurrent release test: PASS"
