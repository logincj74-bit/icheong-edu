-- 스키마·권한 지문(읽기 전용). backup_verify.sql 은 데이터만 본다. 이 SQL 은 복원된 DB 에 RLS·정책·함수·권한·트리거가
-- 원본과 같이 돌아왔는지 본다. 운영과 복원 DB 에서 각각 실행해 결과 표를 비교한다. 비밀 값은 출력하지 않는다.
-- 식(제약·정책·기본값)은 괄호를 빼고 비교한다: 복원 때 PostgreSQL 이 같은 식을 다시 읽으며 AND 괄호만 바꾸는 경우가 있어서다(의미는 같음).
-- 대상: public 의 edu_·icheong_·home_ 객체와 storage 정책. 한 항목이 빠지거나 바뀌면 해당 줄의 개수·지문이 달라진다.
with rel as (
  select c.oid, c.relname, c.relrowsecurity, c.relforcerowsecurity from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v')
    and (c.relname like 'edu\_%' or c.relname like 'icheong\_%' or c.relname like 'home\_%')
), fn as (
  select p.oid, p.proname, pg_get_function_identity_arguments(p.oid) args from pg_proc p
  where p.pronamespace = 'public'::regnamespace and (p.proname like 'edu\_%' or p.proname like 'icheong\_%' or p.proname like 'home\_%'
        or p.proname in ('delete_my_account'))
)
select '1 tables(이름·RLS·FORCE)' item, count(*) n,
       md5(coalesce(string_agg(relname || '|' || relrowsecurity || '|' || relforcerowsecurity, E'\n' order by relname), '')) fingerprint from rel
union all
select '2 columns', count(*), md5(coalesce(string_agg(r.relname || '.' || a.attname || '|' || format_type(a.atttypid, a.atttypmod)
       || '|' || a.attnotnull || '|' || translate(coalesce(pg_get_expr(d.adbin, d.adrelid), ''), '()', ''), E'\n' order by r.relname, a.attname), ''))
from rel r join pg_attribute a on a.attrelid = r.oid and a.attnum > 0 and not a.attisdropped
left join pg_attrdef d on d.adrelid = r.oid and d.adnum = a.attnum
union all
select '3 constraints', count(*), md5(coalesce(string_agg(r.relname || '|' || k.conname || '|' || translate(pg_get_constraintdef(k.oid), '()', ''), E'\n' order by r.relname, k.conname), ''))
from rel r join pg_constraint k on k.conrelid = r.oid
union all
select '4 indexes', count(*), md5(coalesce(string_agg(pg_get_indexdef(i.indexrelid), E'\n' order by pg_get_indexdef(i.indexrelid)), ''))
from rel r join pg_index i on i.indrelid = r.oid
union all
select '5 policies(public)', count(*), md5(coalesce(string_agg(tablename || '|' || policyname || '|' || permissive || '|' || roles::text || '|' || cmd
       || '|' || translate(coalesce(qual, '') || '|' || coalesce(with_check, ''), '()', ''), E'\n' order by tablename, policyname), ''))
from pg_policies where schemaname = 'public' and tablename in (select relname from rel)
union all
select '6 policies(storage)', count(*), md5(coalesce(string_agg(tablename || '|' || policyname || '|' || roles::text || '|' || cmd
       || '|' || translate(coalesce(qual, '') || '|' || coalesce(with_check, ''), '()', ''), E'\n' order by tablename, policyname), ''))
from pg_policies where schemaname = 'storage'
union all
select '7 functions(본문·definer·설정)', count(*), md5(coalesce(string_agg(f.proname || '(' || f.args || ')|' || p.prosecdef || '|'
       || coalesce(array_to_string(p.proconfig, ','), '') || '|' || md5(p.prosrc), E'\n' order by f.proname, f.args), ''))
from fn f join pg_proc p on p.oid = f.oid
union all
select '8 function grants', count(*), md5(coalesce(string_agg(f.proname || '(' || f.args || ')|' || coalesce(g.grantee, '?') || '|' || g.privilege_type, E'\n'
       order by f.proname, f.args, g.grantee), ''))
from fn f cross join lateral (
  select case when x.grantee = 0 then 'PUBLIC' else pg_get_userbyid(x.grantee) end grantee, x.privilege_type
  from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x where p.oid = f.oid) g
union all
select '9 table grants', count(*), md5(coalesce(string_agg(table_name || '|' || grantee || '|' || privilege_type, E'\n' order by table_name, grantee, privilege_type), ''))
from information_schema.role_table_grants where table_schema = 'public' and table_name in (select relname from rel)
  and grantee in ('anon', 'authenticated', 'service_role', 'PUBLIC')
union all
select '10 triggers', count(*), md5(coalesce(string_agg(r.relname || '|' || t.tgname || '|' || pg_get_triggerdef(t.oid), E'\n' order by r.relname, t.tgname), ''))
from rel r join pg_trigger t on t.tgrelid = r.oid and not t.tgisinternal
union all
select '11 storage buckets(공개 여부·제한)', count(*), md5(coalesce(string_agg(id || '|' || public || '|' || coalesce(file_size_limit::text, '')
       || '|' || coalesce(allowed_mime_types::text, ''), E'\n' order by id), ''))
from storage.buckets
order by 1;
