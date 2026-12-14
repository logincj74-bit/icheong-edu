-- 백업 검증용 지문(읽기 전용). 운영 DB 와 백업을 복원한 DB 에서 각각 실행하고 두 결과 표가 같은지 비교한다.
-- 출력: 테이블별 행 수와 내용 지문(md5). 회원 이메일·성적 원문은 출력하지 않는다(지문만).
-- 지문은 행 전체를 기본키 순서로 정렬해 만든다. 같은 값이면 같은 지문, 한 칸만 달라도 다른 지문.
-- auth.users 는 id·email_confirmed_at·created_at 만(비밀번호 해시·토큰 제외). storage 는 파일 목록(이름·크기)만 — 파일 내용은 따로 비교.
set statement_timeout = '120s';
with t as (
  select c.oid, c.relname from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and (c.relname like 'edu\_%' or c.relname like 'icheong\_%')
)
select 'public.' || relname as source,
       (xpath('/row/n/text()', query_to_xml(format('select count(*) n from public.%I', relname), false, true, '')))[1]::text::bigint as rows,
       (xpath('/row/h/text()', query_to_xml(format(
          'select md5(coalesce(string_agg(x::text, %L order by x::text), %L)) h from public.%I x', E'\n', '', relname),
          false, true, '')))[1]::text as fingerprint
from t
union all
select 'auth.users(id·확인·가입일)', count(*),
       md5(coalesce(string_agg(id::text || '|' || coalesce(email_confirmed_at::text, '') || '|' || created_at::text, E'\n' order by id), ''))
from auth.users
union all
select 'storage.objects(' || bucket_id || ')', count(*),
       md5(coalesce(string_agg(name || '|' || coalesce(metadata->>'size', ''), E'\n' order by name), ''))
from storage.objects where bucket_id in ('edu-materials')
group by bucket_id
order by 1;
reset statement_timeout;
