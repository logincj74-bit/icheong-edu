#!/usr/bin/env bash
# 운영 점검 스크립트(supabase/inspect/production_launch_check.sql) 자체 검증. 테스트 DB 전용.
# management_api_test.sql 실행 뒤의 DB 에서: 정상 상태는 모두 ok, 일부러 망가뜨리면 해당 항목이 false.
set -euo pipefail
db="$1"; root="$(cd "$(dirname "$0")/.." && pwd)"
q() { psql -X -q -v ON_ERROR_STOP=1 -d "$db" -At "$@"; }
# 공개 첨부가 있는 게시 자료 하나 (점검 스크립트의 파일 범위 비교용)
q -c "insert into public.edu_materials(id, category, title, audience, state, published_at, attachments)
      values ('aaaaaaaa-0000-4000-8000-000000000001', 'study', '공개 자료', 'public', 'published', now(),
              '[{\"path\":\"materials/aaaaaaaa-0000-4000-8000-000000000001/a.pdf\",\"name\":\"a\",\"size\":1,\"mime\":\"application/pdf\"}]');
      insert into storage.objects(bucket_id, name) values ('edu-materials', 'materials/aaaaaaaa-0000-4000-8000-000000000001/a.pdf');" >/dev/null
before=$(q -c "select count(*) from storage.objects; select count(*) from public.edu_materials;" | tr '\n' ' ')
res=$(q -F '|' < "$root/inspect/production_launch_check.sql")
bad=$(echo "$res" | awk -F'|' '$3=="f"')
[ -z "$bad" ] || { echo "FAIL: 정상 DB 에서 실패 항목"; echo "$bad"; exit 1; }
total=$(echo "$res" | grep -c '|t|')
after=$(q -c "select count(*) from storage.objects; select count(*) from public.edu_materials;" | tr '\n' ' ')
[ "$before" = "$after" ] || { echo "FAIL: 점검이 데이터를 바꿈 ($before → $after)"; exit 1; }
# 같은 DB 의 이청닷컴 공개 조회 함수(정확한 서명)는 허용, 서명이 다르거나 새 함수는 검출
q -c "create function public.home_image_readable(p text) returns boolean language sql stable set search_path = '' as \$\$ select false \$\$;
      create function public.home_public_read() returns jsonb language sql stable set search_path = '' as \$\$ select '{}'::jsonb \$\$;
      grant execute on function public.home_image_readable(text), public.home_public_read() to anon;" >/dev/null
res=$(q -F '|' < "$root/inspect/production_launch_check.sql")
bad=$(echo "$res" | awk -F'|' '$3=="f"')
[ -z "$bad" ] || { echo "FAIL: 허용된 홈 함수가 실패로 나옴"; echo "$bad"; exit 1; }
q -c "create function public.home_public_read(p integer) returns jsonb language sql stable set search_path = '' as \$\$ select '{}'::jsonb \$\$;
      create function public.home_secret_dump() returns jsonb language sql stable set search_path = '' as \$\$ select '{}'::jsonb \$\$;
      grant execute on function public.home_public_read(integer), public.home_secret_dump() to anon;" >/dev/null
row=$(q -F '|' < "$root/inspect/production_launch_check.sql" | awk -F'|' 'index($2,"anon 실행 가능 함수")==1')
case "$row" in *"|f|"*home_public_read\(integer\)*home_secret_dump\(\)*|*"|f|"*home_secret_dump\(\)*home_public_read\(integer\)*) ;;
  *) echo "FAIL: 미승인 함수 누락: $row"; exit 1;; esac
q -c "drop function public.home_public_read(integer), public.home_secret_dump();" >/dev/null
# 일부러 망가뜨리기: 버킷 공개 + 익명 실행 권한 + 업로드 허용 정책
q -c "update storage.buckets set public = true where id = 'edu-materials';
      grant execute on function public.edu_admin_member_label(uuid) to anon;
      create policy launch_bad on storage.objects for insert to anon with check (true);" >/dev/null
res=$(q -F '|' < "$root/inspect/production_launch_check.sql")
for want in 'Storage 버킷 edu-materials 비공개' 'anon 실행 가능 함수' '익명: 업로드 차단' 'Storage: 익명 쓰기 정책 없음'; do
  echo "$res" | awk -F'|' -v w="$want" 'index($2,w)==1 && $3=="f"{f=1} END{exit !f}' || { echo "FAIL: '$want' 를 잡지 못함"; exit 1; }
done
[ "$(q -c "select count(*) from storage.objects where name like '%00000000-0000-0000-0000-000000000000%'")" = 0 ] || { echo "FAIL: 업로드 시험 행이 남음"; exit 1; }
echo "launch check: PASS (정상 ${total}항목 ok, 홈 공개 함수 2개 허용·다른 서명/새 함수 검출, 망가뜨린 4항목 검출, 데이터 변경 없음)"
