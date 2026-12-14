#!/usr/bin/env bash
# 백업·복원 절차 검증 (테스트 DB 전용): pg_dump → 새 DB 복원 → backup_verify.sql 지문 일치, 한 칸 바꾸면 불일치.
set -euo pipefail
db="$1"; root="$(cd "$(dirname "$0")/.." && pwd)"; copy="${db}_restore"
q() { psql -X -q -v ON_ERROR_STOP=1 -At "$@"; }
q -d "$db" -c "update storage.objects set metadata = '{\"size\":1}' where metadata is null;" >/dev/null
a=$(q -d "$db" < "$root/inspect/backup_verify.sql")
[ "$(echo "$a" | wc -l)" -ge 20 ] || { echo "FAIL: 지문 행 부족"; echo "$a"; exit 1; }
echo "$a" | grep -q '@' && { echo "FAIL: 이메일 출력"; exit 1; }
dropdb --if-exists "$copy"
client=$(pg_dump --version | grep -o '[0-9]\+' | head -1); server=$(q -d "$db" -c "show server_version_num" | cut -c1-2)
if [ "$client" -ge "$server" ]; then
  how="pg_dump 복원"; createdb "$copy"
  pg_dump -d "$db" --no-owner | q -d "$copy" >/dev/null 2>&1
else
  # CI 러너의 pg_dump 가 서버보다 오래된 경우(예: 클라이언트 16, 서버 17): 템플릿 복사로 지문 일치·변경 검출만 확인
  how="템플릿 복사(pg_dump $client < 서버 $server)"; createdb -T "$db" "$copy"
fi
b=$(q -d "$copy" < "$root/inspect/backup_verify.sql")
[ "$a" = "$b" ] || { echo "FAIL: 복원 후 지문 불일치"; diff <(echo "$a") <(echo "$b") | head; exit 1; }
# 스키마·권한 지문: RLS·정책·함수·권한·트리거·버킷이 그대로 복원됐는지
sa=$(q -d "$db" < "$root/inspect/schema_fingerprint.sql"); sb=$(q -d "$copy" < "$root/inspect/schema_fingerprint.sql")
[ "$(echo "$sa" | wc -l)" -eq 11 ] || { echo "FAIL: 스키마 지문 항목 수"; echo "$sa"; exit 1; }
[ "$sa" = "$sb" ] || { echo "FAIL: 복원 후 스키마 지문 불일치"; diff <(echo "$sa") <(echo "$sb"); exit 1; }
echo "$sa" | awk -F'|' '$2 == 0 && $1 !~ /storage/ {print; bad=1} END {exit bad}' || { echo "FAIL: 빈 스키마 항목"; exit 1; }
# 부분 복원·권한 누락 감지: 다른 복사본에서 정책 1개·함수 실행 권한 1개·RLS 1개·테이블 1개를 빼 본다
part="${db}_partial"; dropdb --if-exists "$part"; createdb -T "$copy" "$part"
pol=$(q -d "$part" -c "select format('%I on public.%I', policyname, tablename) from pg_policies where schemaname='public' and tablename like 'edu\_%' limit 1")
q -d "$part" -c "drop policy $pol; revoke execute on function public.delete_my_account(text) from authenticated;
  alter table public.edu_notices disable row level security; drop table public.edu_favorites cascade;" >/dev/null
sp=$(q -d "$part" < "$root/inspect/schema_fingerprint.sql"); dp=$(q -d "$part" < "$root/inspect/backup_verify.sql")
for item in '1 tables' '5 policies(public)' '8 function grants'; do
  [ "$(echo "$sa" | grep "^$item")" != "$(echo "$sp" | grep "^$item")" ] || { echo "FAIL: $item 누락 미검출"; exit 1; }
done
echo "$dp" | grep -q '^public.edu_favorites|' && { echo "FAIL: 빠진 테이블 미검출"; exit 1; }
dropdb "$part"
q -d "$copy" -c "update public.edu_notices set body = body || '.' where id = (select id from public.edu_notices limit 1);
                 update public.edu_scores set grade = coalesce(grade, 1) where false;" >/dev/null
q -d "$copy" -c "insert into public.edu_notices(title, body) values ('변경 감지', 'x');" >/dev/null
c=$(q -d "$copy" < "$root/inspect/backup_verify.sql")
diffs=$(diff <(echo "$a") <(echo "$c") | grep -c '^>' || true)
[ "$diffs" -ge 1 ] || { echo "FAIL: 변경을 감지하지 못함"; exit 1; }
dropdb "$copy"
echo "backup verify: PASS ($(echo "$a" | wc -l)개 데이터 지문 + 스키마·권한 11항목, $how 후 일치, 데이터 변경·부분 복원·정책/권한/RLS 누락 감지)"
