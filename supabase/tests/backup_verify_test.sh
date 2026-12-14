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
  pg_dump -d "$db" --no-owner --no-privileges | q -d "$copy" >/dev/null 2>&1
else
  # CI 러너의 pg_dump 가 서버보다 오래된 경우(예: 클라이언트 16, 서버 17): 템플릿 복사로 지문 일치·변경 검출만 확인
  how="템플릿 복사(pg_dump $client < 서버 $server)"; createdb -T "$db" "$copy"
fi
b=$(q -d "$copy" < "$root/inspect/backup_verify.sql")
[ "$a" = "$b" ] || { echo "FAIL: 복원 후 지문 불일치"; diff <(echo "$a") <(echo "$b") | head; exit 1; }
q -d "$copy" -c "update public.edu_notices set body = body || '.' where id = (select id from public.edu_notices limit 1);
                 update public.edu_scores set grade = coalesce(grade, 1) where false;" >/dev/null
q -d "$copy" -c "insert into public.edu_notices(title, body) values ('변경 감지', 'x');" >/dev/null
c=$(q -d "$copy" < "$root/inspect/backup_verify.sql")
diffs=$(diff <(echo "$a") <(echo "$c") | grep -c '^>' || true)
[ "$diffs" -ge 1 ] || { echo "FAIL: 변경을 감지하지 못함"; exit 1; }
dropdb "$copy"
echo "backup verify: PASS ($(echo "$a" | wc -l)개 지문, $how 후 일치, 변경 감지)"
