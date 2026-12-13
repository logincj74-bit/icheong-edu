#!/usr/bin/env bash
# 같은 SSO 코드를 두 요청이 동시에 교환할 때: 하나만 성공, 다른 하나는 기다렸다가 used (테스트 DB 전용)
set -euo pipefail
db="$1"; m='88888888-8888-8888-8888-888888888888'; s='88888888-0000-0000-0000-0000000000d1'
v='verifier-cccccccccccccccccccccccccccccccccccccccc'; u='https://edu.icheong.com/sso.html'
psql -X -q -d "$db" -c "insert into auth.users(id,email,email_confirmed_at) values ('$m','m@test.invalid',now()) on conflict do nothing;
  insert into auth.sessions(id,user_id) values ('$s','$m') on conflict do nothing;
  insert into public.edu_admins(user_id) values ('$m') on conflict do nothing;" >/dev/null
code="$(psql -X -q -At -d "$db" <<SQL
set role authenticated;
select set_config('request.jwt.claims','{"sub":"$m","session_id":"$s","role":"authenticated"}',false) \gset
select public.icheong_sso_issue('edu', '$u', rtrim(translate(encode(sha256(convert_to('$v','UTF8')),'base64'),'+/','-_'),'='))->>'code';
SQL
)"
call() { # $1 sleep
  psql -X -q -At -d "$db" 2>&1 <<SQL || true
\set ON_ERROR_STOP on
begin;
set local role service_role;
select coalesce(r->>'reason', 'ok') from public.icheong_sso_redeem_service('{"code":"$code","client":"edu","redirect_uri":"$u","code_verifier":"$v"}') r;
select pg_sleep($1);
commit;
SQL
}
o1="$(mktemp)"; o2="$(mktemp)"; trap 'rm -f "$o1" "$o2"' EXIT
call 2 > "$o1" & p=$!; sleep 1
start=$(date +%s); call 0 > "$o2"; waited=$(( $(date +%s) - start )); wait $p
echo "첫 요청: $(head -1 "$o1") / 둘째 요청: $(head -1 "$o2") (대기 ${waited}초)"
[ "$(head -1 "$o1")" = ok ] && [ "$(head -1 "$o2")" = used ] && [ "$waited" -ge 1 ] \
  && echo "concurrent sso test: PASS" || { echo "FAIL: SSO 동시 교환"; cat "$o1" "$o2"; exit 1; }
