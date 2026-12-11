-- 이청 Edu 운영 스키마 확인용 조회 (읽기 전용, 변경 없음)
-- 대상: public.edu_profiles, edu_exams, edu_scores, edu_favorites, edu_admission_sources, edu_briefings
-- Supabase SQL Editor에서 실행하면 결과 1행(jsonb)이 나온다. 결과 전체를 그대로 전달하면 된다.
with t as (
  select c.oid, c.relname
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r'
    and c.relname in ('edu_profiles','edu_exams','edu_scores','edu_favorites',
                      'edu_admission_sources','edu_briefings')
)
select jsonb_pretty(jsonb_build_object(
  'server_version', current_setting('server_version'),
  'tables', (select jsonb_object_agg(t.relname, jsonb_build_object(
    'rls_enabled', c.relrowsecurity,
    'rls_forced',  c.relforcerowsecurity,
    'owner', pg_get_userbyid(c.relowner),
    'columns', (select jsonb_agg(jsonb_build_object(
        'name', a.attname,
        'type', format_type(a.atttypid, a.atttypmod),
        'not_null', a.attnotnull,
        'default', pg_get_expr(d.adbin, d.adrelid),
        'identity', nullif(a.attidentity, ''),
        'generated', nullif(a.attgenerated, '')) order by a.attnum)
      from pg_attribute a
      left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
      where a.attrelid = t.oid and a.attnum > 0 and not a.attisdropped),
    'constraints', (select jsonb_agg(jsonb_build_object(
        'name', k.conname, 'type', k.contype,
        'def', pg_get_constraintdef(k.oid)) order by k.conname)
      from pg_constraint k where k.conrelid = t.oid),
    'indexes', (select jsonb_agg(jsonb_build_object(
        'name', i.indexname, 'def', i.indexdef) order by i.indexname)
      from pg_indexes i where i.schemaname = 'public' and i.tablename = t.relname),
    'policies', (select jsonb_agg(jsonb_build_object(
        'name', p.policyname, 'cmd', p.cmd, 'permissive', p.permissive,
        'roles', p.roles, 'using', p.qual, 'with_check', p.with_check)
        order by p.policyname)
      from pg_policies p where p.schemaname = 'public' and p.tablename = t.relname),
    'grants', (select jsonb_object_agg(g.grantee, g.privs)
      from (select grantee, jsonb_agg(privilege_type order by privilege_type) privs
            from information_schema.role_table_grants
            where table_schema = 'public' and table_name = t.relname
              and grantee in ('anon','authenticated','service_role','PUBLIC')
            group by grantee) g),
    'column_grants', (select jsonb_agg(jsonb_build_object(
        'grantee', cg.grantee, 'column', cg.column_name, 'priv', cg.privilege_type))
      from information_schema.column_privileges cg
      where cg.table_schema = 'public' and cg.table_name = t.relname
        and cg.grantee in ('anon','authenticated')
        and not exists (select 1 from information_schema.role_table_grants rg
                        where rg.table_schema = 'public' and rg.table_name = t.relname
                          and rg.grantee = cg.grantee and rg.privilege_type = cg.privilege_type)),
    'triggers', (select jsonb_agg(jsonb_build_object(
        'name', tg.tgname, 'def', pg_get_triggerdef(tg.oid)) order by tg.tgname)
      from pg_trigger tg where tg.tgrelid = t.oid and not tg.tgisinternal)
  )) from t join pg_class c on c.oid = t.oid),
  'missing_tables', (select jsonb_agg(x) from unnest(array['edu_profiles','edu_exams','edu_scores',
      'edu_favorites','edu_admission_sources','edu_briefings']) x
      where x not in (select relname from t)),
  -- 정책·기본값·트리거가 참조하는 public 함수와 사용자 정의 타입
  'functions', (select jsonb_agg(jsonb_build_object(
        'name', p.proname, 'security_definer', p.prosecdef,
        'config', p.proconfig, 'def', pg_get_functiondef(p.oid)) order by p.proname)
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prokind = 'f'),
  'types', (select jsonb_agg(jsonb_build_object(
        'name', ty.typname, 'kind', ty.typtype,
        'labels', (select jsonb_agg(e.enumlabel order by e.enumsortorder)
                   from pg_enum e where e.enumtypid = ty.oid)))
      from pg_type ty join pg_namespace n on n.oid = ty.typnamespace
      where n.nspname = 'public' and ty.typtype in ('e','d')),
  'extensions', (select jsonb_agg(extname || ' ' || extversion order by extname) from pg_extension)
)) as edu_schema;
