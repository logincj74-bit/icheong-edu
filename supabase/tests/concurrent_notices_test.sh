#!/usr/bin/env bash
# 두 기기가 같은 version 으로 같은 공지를 동시에 저장·게시할 때: 하나만 반영, 다른 하나는 기다렸다가 40001 (테스트 DB 전용)
set -euo pipefail
db="$1"; m='99999999-9999-9999-9999-999999999999'
psql -X -q -d "$db" -c "insert into auth.users(id,email) values ('$m','m@test.invalid') on conflict do nothing;
  insert into public.edu_admins(user_id) values ('$m') on conflict do nothing;" >/dev/null
id="$(psql -X -q -At -d "$db" <<SQL
set role authenticated;
select set_config('request.jwt.claims','{"sub":"$m","session_id":"$m","role":"authenticated"}',false) \gset
select public.edu_admin_save_notice(null, '동시 저장', '처음 본문', false, null)->'record'->>'id';
SQL
)"
call() { # $1 sql, $2 sleep
  psql -X -q -At -d "$db" 2>&1 <<SQL || true
\set ON_ERROR_STOP on
begin;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"$m","session_id":"$m","role":"authenticated"}',true) \gset
select $1->>'status';
select pg_sleep($2);
commit;
SQL
}
o1="$(mktemp)"; o2="$(mktemp)"; trap 'rm -f "$o1" "$o2"' EXIT
call "public.edu_admin_save_notice('$id', '기기 A', '본문 A', false, 1)" 2 > "$o1" & p=$!; sleep 1
start=$(date +%s); call "public.edu_admin_notice_action('$id', 'publish', 1)" 0 > "$o2"; waited=$(( $(date +%s) - start )); wait $p
row="$(psql -X -At -d "$db" -c "select title, state, version from public.edu_notices where id = '$id'")"
echo "A: $(grep -o ok "$o1" | head -1) / B: $(grep -o version_conflict "$o2" | head -1) (대기 ${waited}초) / 결과: $row"
grep -qx ok "$o1" && grep -q version_conflict "$o2" && [ "$waited" -ge 1 ] && [ "$row" = "기기 A|draft|2" ] \
  && echo "concurrent notices test: PASS" || { echo "FAIL: 공지 동시 요청"; cat "$o1" "$o2"; exit 1; }
