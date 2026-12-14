-- 이청 Edu 출시 전 운영 보안 점검 (읽기 전용). Supabase SQL Editor(postgres)에서 통째로 실행한다.
--
-- 안전장치
-- - 쓰기를 시도하는 확인(업로드 차단)은 하위 트랜잭션 안에서 하고, 성공하든 실패하든 그 자리에서 되돌린다.
-- - 이 세션의 임시 표(launch_check, launch_base)만 만든다. 마지막 문장이 결과 표다.
-- - 회원·인증 정보를 만들거나 바꾸지 않는다. 역할 흉내는 존재하지 않는 UUID 로만 한다.
-- - 결과는 check / ok / detail 표 한 장. ok = false 인 행이 있으면 운영 적용 담당자가 원인을 확인한다.
-- - 회원 이메일·성적 원문은 출력하지 않는다(건수와 가림 형식만).
-- 원장 권한으로 하는 쓰기 검사(자료 저장·게시·첨부·회원 로그아웃)는 이 스크립트 범위가 아니다.
-- 그 검사는 승인된 합성 계정으로 화면에서 한다: docs/LAUNCH_OPERATIONS.md 2장.

set statement_timeout = '30s';
set client_min_messages = warning;
drop table if exists pg_temp.launch_check, pg_temp.launch_base;
create temp table launch_check(n serial, check_name text, ok boolean, detail text);
grant insert, select on launch_check to anon, authenticated;
grant usage on sequence launch_check_n_seq to anon, authenticated;

-- 1. 스키마: 신규 테이블·RLS·버킷·정책 ------------------------------------------------
insert into launch_check(check_name, ok, detail)
select '테이블 존재·RLS: ' || t, c.oid is not null and c.relrowsecurity, coalesce(case when c.relrowsecurity then 'rls on' else 'rls OFF' end, '없음')
from unnest(array['edu_materials', 'edu_material_history', 'edu_admin_audit_log', 'edu_briefing_ingest_log',
                  'edu_universities', 'edu_admission_programs', 'edu_admission_changes', 'edu_mbti_contents',
                  'edu_target_universities', 'edu_notices', 'edu_admins']) t
left join pg_class c on c.relname = t and c.relnamespace = 'public'::regnamespace;

insert into launch_check(check_name, ok, detail)
select '모든 public 테이블 RLS', count(*) = 0, coalesce(string_agg(relname, ', '), '모두 켜짐')
from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity;

insert into launch_check(check_name, ok, detail)
select 'Storage 버킷 edu-materials 비공개', coalesce(bool_and(not public), false),
       coalesce(max('public=' || public || ', limit=' || file_size_limit), '버킷 없음')
from storage.buckets where id = 'edu-materials';

insert into launch_check(check_name, ok, detail)
select 'Storage 정책 4개', count(*) = 4, coalesce(string_agg(policyname, ', ' order by policyname), '없음')
from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'edu\_materials\_%';

insert into launch_check(check_name, ok, detail)
select '마이그레이션 함수 존재', count(*) = 6, string_agg(proname, ', ' order by proname)
from pg_proc where pronamespace = 'public'::regnamespace and proname in
  ('edu_admin_import_mbti', 'edu_admin_import_admissions', 'edu_ingest_briefing', 'edu_admin_ingest_briefing',
   'edu_admin_save_material', 'edu_admin_stats');

insert into launch_check(check_name, ok, detail)
select 'Storage: 익명 쓰기 정책 없음 (모든 버킷)', count(*) = 0, coalesce(string_agg(policyname || '(' || cmd || ')', ', '), '없음')
from pg_policies where schemaname = 'storage' and tablename = 'objects' and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')
  and (roles && array['anon', 'public']::name[]);

-- 2. 함수 권한 (supabase/tests/security_audit_test.sql 과 같은 기준) ---------------------------
insert into launch_check(check_name, ok, detail)
select 'SECURITY DEFINER search_path 고정', count(*) = 0, coalesce(string_agg(proname, ', '), '모두 고정')
from pg_proc p where pronamespace = 'public'::regnamespace and prosecdef
  and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%');

insert into launch_check(check_name, ok, detail)
-- 허용: Edu 공개 조회(edu_public_*), 첨부 읽기 정책 함수, 같은 DB 를 쓰는 이청닷컴의 공개 조회 2개(정확한 서명만).
-- 이름이 같아도 서명이 다르면(예: home_public_read(integer)) 허용하지 않는다.
select 'anon 실행 가능 함수 = 공개 조회만', count(*) = 0, coalesce(string_agg(p.oid::regprocedure::text, ', '), '정상')
from pg_proc p where pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
  and proname not like 'edu\_public\_%' and prorettype <> 'trigger'::regtype
  and p.oid::regprocedure::text not in ('edu_material_file_readable(text)',
    'home_image_readable(text)', 'home_public_read()');  -- 이청닷컴: 공개 이미지 확인, 게시된 홈 설정 조회

insert into launch_check(check_name, ok, detail)
select '내부 함수 회원 실행 차단', count(*) = 0, coalesce(string_agg(p.oid::regprocedure::text, ', '), '정상')
from pg_proc p where pronamespace = 'public'::regnamespace and has_function_privilege('authenticated', p.oid, 'execute')
  and proname in ('edu_briefing_ingest_run', 'edu_ingest_briefing', 'edu_ingest_briefing_draft', 'edu_admin_member_label',
                  'edu_material_record', 'edu_mbti_record', 'edu_mask_email', 'edu_page', 'icheong_session_alive');

insert into launch_check(check_name, ok, detail)
select 'edu_ingest_briefing 은 service_role 만', has_function_privilege('service_role', 'public.edu_ingest_briefing(text,jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.edu_ingest_briefing(text,jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.edu_ingest_briefing(text,jsonb)', 'execute'), '';

insert into launch_check(check_name, ok, detail)
select '관리 함수는 모두 원장 확인', count(*) = 0, coalesce(string_agg(proname, ', '), '정상')
from pg_proc p where pronamespace = 'public'::regnamespace and proname like 'edu\_admin\_%'
  and proname not in ('edu_admin_require', 'edu_admin_member_label', 'edu_admin_num', 'edu_admin_context')
  and has_function_privilege('authenticated', p.oid, 'execute') and prosrc not like '%edu_admin_require()%';

insert into launch_check(check_name, ok, detail)
select 'anon 테이블 쓰기 없음', count(*) = 0, coalesce(string_agg(relname, ', '), '정상')
from pg_class c where relnamespace = 'public'::regnamespace and relkind = 'r'
  and (has_table_privilege('anon', c.oid, 'insert') or has_table_privilege('anon', c.oid, 'update') or has_table_privilege('anon', c.oid, 'delete'));

insert into launch_check(check_name, ok, detail)
select '탈퇴 시 개인 테이블 연쇄 삭제', count(*) = 0, coalesce(string_agg(c.relname, ', '), '정상')
from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attname = 'user_id' and not a.attisdropped
where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname <> 'edu_admins'
  and not exists (select 1 from pg_constraint k where k.conrelid = c.oid and k.contype = 'f' and k.confdeltype = 'c'
                  and a.attnum = any(k.conkey)
                  and (k.confrelid = 'auth.users'::regclass or exists (select 1 from pg_attribute ra where ra.attrelid = k.confrelid and ra.attname = 'user_id')));

insert into launch_check(check_name, ok, detail)
select '이메일 가림 형식', public.edu_mask_email('student@example.com') = 'st***@ex***.com', public.edu_mask_email('student@example.com');

-- 기준 값(postgres 로 센 것): 역할별 결과와 비교
create temp table launch_base as
select (select count(*) from public.edu_materials where state = 'published' and audience = 'public') pub_public,
       (select count(*) from public.edu_materials where state = 'published') pub_all,
       (select count(*) from storage.objects o where bucket_id = 'edu-materials' and exists (
          select 1 from public.edu_materials m where m.state = 'published' and m.audience = 'public'
            and m.attachments @> jsonb_build_array(jsonb_build_object('path', o.name)))) files_public,
       (select count(*) from storage.objects o where bucket_id = 'edu-materials' and exists (
          select 1 from public.edu_materials m where m.state = 'published'
            and m.attachments @> jsonb_build_array(jsonb_build_object('path', o.name)))) files_members;
grant select on launch_base to anon, authenticated;

-- 3. 익명 역할 -------------------------------------------------------------------------
set role anon;
set request.jwt.claims = '{"role":"anon"}';
do $$
declare b record; r jsonb; denied text := ''; f text;
begin
  select * into b from launch_base;
  foreach f in array array['select public.edu_admin_stats()', 'select public.edu_admin_list_members(null,1,0)',
    'select public.edu_admin_list_materials(null,null,1,0)', 'select public.edu_ingest_briefing(''launch-check-1'',''{}'')',
    'select 1 from public.edu_materials', 'select 1 from public.edu_exams', 'select 1 from public.edu_admin_audit_log'] loop
    begin execute f; denied := denied || ' 허용됨:' || f;
    exception when insufficient_privilege then null; end;
  end loop;
  insert into launch_check(check_name, ok, detail) values ('익명: 관리 함수·개인 테이블 차단', denied = '', coalesce(nullif(denied, ''), '모두 차단'));
  r := public.edu_public_list_materials(null, null, 100, 0);
  insert into launch_check(check_name, ok, detail) values ('익명: 공개 자료만 조회',
    jsonb_array_length(r->'records') = least(b.pub_public, 100) and not exists (select 1 from jsonb_array_elements(r->'records') x where x->>'audience' <> 'public'),
    jsonb_array_length(r->'records') || ' / 기준 ' || b.pub_public);
  insert into launch_check(check_name, ok, detail) select '익명: 첨부는 공개 자료 것만', count(*) = b.files_public, count(*) || ' / 기준 ' || b.files_public
    from storage.objects where bucket_id = 'edu-materials';
  begin
    begin insert into storage.objects(bucket_id, name) values ('edu-materials', 'materials/00000000-0000-0000-0000-000000000000/x.pdf');
      raise exception using errcode = 'P0001', message = 'launch_probe_written';   -- 들어갔으면 즉시 되돌린다
    end;
  exception
    when insufficient_privilege or check_violation then
      insert into launch_check(check_name, ok, detail) values ('익명: 업로드 차단', true, '차단');
    when raise_exception then
      insert into launch_check(check_name, ok, detail) values ('익명: 업로드 차단', false, '업로드가 허용됨(되돌림)');
  end;
end $$;
reset role;

-- 4. 일반 회원 역할 (존재하지 않는 UUID — 다른 회원 데이터가 0건이어야 한다) -----------------------
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000c0de","session_id":"00000000-0000-4000-8000-00000000c0de","role":"authenticated","email":"principal-spoof@example.invalid"}';
do $$
declare b record; r jsonb; denied text := ''; f text; leaked text := ''; t text; n bigint;
begin
  select * into b from launch_base;
  foreach f in array array['select public.edu_admin_stats()', 'select public.edu_admin_list_members(null,1,0)',
    'select public.edu_admin_member_action(''00000000-0000-4000-8000-00000000c0de'',''sign_out_all'')',
    'select public.edu_admin_list_materials(null,null,1,0)', 'select public.edu_admin_list_audit(1,0)',
    'select public.edu_admin_list_ingest_log(1,0)', 'select public.edu_admin_ingest_briefing(''launch-check-2'',''{}'')',
    'select public.edu_admin_import_admissions(''{}'', true)', 'select public.edu_admin_import_mbti(''[]'')',
    'select 1 from public.edu_materials', 'select 1 from public.edu_admin_audit_log', 'select 1 from public.edu_briefing_ingest_log'] loop
    begin execute f; denied := denied || ' 허용됨:' || f;
    exception when insufficient_privilege then null; end;
  end loop;
  insert into launch_check(check_name, ok, detail) values ('회원: 관리 함수·관리 테이블 차단 (이메일 위조 포함)', denied = '', coalesce(nullif(denied, ''), '모두 차단'));
  -- 본인 행만 보이는 테이블: 존재하지 않는 회원에게는 0건
  foreach t in array array['edu_profiles', 'edu_exams', 'edu_scores', 'edu_favorites', 'edu_score_goals', 'edu_target_universities'] loop
    begin
      execute format('select count(*) from public.%I', t) into n;
      if n > 0 then leaked := leaked || ' ' || t || '=' || n; end if;
    exception when insufficient_privilege or undefined_table then null; end;
  end loop;
  insert into launch_check(check_name, ok, detail) values ('회원: 다른 회원 성적·목표·프로필 0건', leaked = '', coalesce(nullif(leaked, ''), '0건'));
  r := public.edu_public_list_materials(null, null, 100, 0);
  insert into launch_check(check_name, ok, detail) values ('회원: 게시 자료만 조회', jsonb_array_length(r->'records') = least(b.pub_all, 100),
    jsonb_array_length(r->'records') || ' / 기준 ' || b.pub_all);
  insert into launch_check(check_name, ok, detail) select '회원: 첨부는 게시 자료 것만', count(*) = b.files_members, count(*) || ' / 기준 ' || b.files_members
    from storage.objects where bucket_id = 'edu-materials';
  begin
    begin insert into storage.objects(bucket_id, name) values ('edu-materials', 'materials/00000000-0000-0000-0000-000000000000/x.pdf');
      raise exception using errcode = 'P0001', message = 'launch_probe_written';   -- 들어갔으면 즉시 되돌린다
    end;
  exception
    when insufficient_privilege or check_violation then
      insert into launch_check(check_name, ok, detail) values ('회원: 업로드 차단', true, '차단');
    when raise_exception then
      insert into launch_check(check_name, ok, detail) values ('회원: 업로드 차단', false, '업로드가 허용됨(되돌림)');
  end;
end $$;
reset role;

reset request.jwt.claims;
reset statement_timeout;
reset client_min_messages;
select n, check_name, ok, detail from launch_check order by ok, n;
