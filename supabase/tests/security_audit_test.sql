-- 최종 DB 권한 점검 (C6). 모든 마이그레이션 적용 후 실행. 실패하면 예외로 멈춘다.
\set ON_ERROR_STOP on
do $$
declare r record; bad text := '';
begin
  -- 1. public 의 모든 테이블은 RLS 가 켜져 있다
  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity loop
    bad := bad || ' rls:' || r.relname;
  end loop;
  -- 2. SECURITY DEFINER 함수는 search_path 를 고정한다
  for r in select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prosecdef
             and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%') loop
    bad := bad || ' search_path:' || r.proname;
  end loop;
  -- 3. anon 이 실행할 수 있는 public 함수는 공개 조회용 허용 목록뿐이다
  for r in select p.oid::regprocedure::text f, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
             and p.proname not like 'edu\_public\_%' and p.proname not in ('edu_material_file_readable')
             and p.prorettype <> 'trigger'::regtype loop
    bad := bad || ' anon_exec:' || r.f;
  end loop;
  -- 4. authenticated 가 실행할 수 있는 SECURITY DEFINER 함수는 공개 조회·관리자(edu_admin_ 은 내부에서 원장 확인)·
  --    본인 기록 함수뿐이다. 내부 도우미가 열려 있으면 실패.
  for r in select p.oid::regprocedure::text f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prosecdef and has_function_privilege('authenticated', p.oid, 'execute')
             and p.proname in ('edu_briefing_ingest_run', 'edu_ingest_briefing', 'edu_ingest_briefing_draft', 'edu_admin_member_label',
                               'edu_material_record', 'edu_mbti_record', 'edu_mask_email', 'edu_page', 'icheong_session_alive') loop
    bad := bad || ' internal_exec:' || r.f;
  end loop;
  -- 5. 관리자 전용 함수는 모두 edu_admin_require 또는 edu_is_admin 을 부른다
  for r in select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'edu\_admin\_%' and p.proname not in ('edu_admin_require', 'edu_admin_member_label', 'edu_admin_num',
               'edu_admin_context')  -- edu_admin_context: 본인이 원장인지만 알려 준다(관리 데이터 없음)
             and has_function_privilege('authenticated', p.oid, 'execute')
             and p.prosrc not like '%edu_admin_require()%' loop
    bad := bad || ' admin_gate:' || r.proname;
  end loop;
  -- 6. anon 은 어떤 public 테이블에도 쓰기 권한이 없다
  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r'
             and (has_table_privilege('anon', c.oid, 'insert') or has_table_privilege('anon', c.oid, 'update')
                  or has_table_privilege('anon', c.oid, 'delete')) loop
    bad := bad || ' anon_write:' || r.relname;
  end loop;
  -- 7. 회원 개인 테이블(user_id 열)은 auth.users 삭제 시 함께 지워진다
  --    (직접 auth.users 를 참조하거나, user_id 를 포함한 연쇄 삭제 외래 키로 다른 개인 테이블을 참조. 예: edu_scores → edu_exams)
  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           join pg_attribute a on a.attrelid = c.oid and a.attname = 'user_id' and not a.attisdropped
           where n.nspname = 'public' and c.relkind = 'r' and c.relname not in ('edu_admins')
             and not exists (select 1 from pg_constraint k where k.conrelid = c.oid and k.contype = 'f'
                             and k.confdeltype = 'c' and a.attnum = any(k.conkey)
                             and (k.confrelid = 'auth.users'::regclass or exists (select 1 from pg_attribute ra
                                  where ra.attrelid = k.confrelid and ra.attname = 'user_id'))) loop
    bad := bad || ' cascade:' || r.relname;
  end loop;
  if bad <> '' then raise exception 'FAIL: 보안 점검 %', bad; end if;
end $$;
\echo 'OK: 보안 점검 (RLS·search_path·anon 실행·내부 함수·관리자 확인·anon 쓰기·탈퇴 연쇄 삭제)'
