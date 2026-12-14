-- 학습자료·회원 관리·운영 통계 검증 (테스트 DB 전용). 실패하면 예외로 멈춘다.
-- 가상 계정: 원장 M, 회원 A·B(미인증)
\set ON_ERROR_STOP on
insert into auth.users(id, email, email_confirmed_at, created_at) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.test', now(), now() - interval '40 days'),
  ('22222222-2222-2222-2222-222222222222', 'bo@example.test', null, now() - interval '2 days'),
  ('99999999-9999-9999-9999-999999999999', 'principal@example.test', now(), now() - interval '100 days');
insert into public.edu_admins(user_id) values ('99999999-9999-9999-9999-999999999999');
insert into public.edu_profiles(user_id, display_name) values ('11111111-1111-1111-1111-111111111111', '김가상');
insert into auth.sessions(id, user_id) values ('11111111-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111');
create temp table ids(k text primary key, id uuid, v bigint);
grant all on ids to public;

-- 1. 회원·익명 차단 -------------------------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","session_id":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$ begin
  begin perform public.edu_admin_save_material(null, '{"category":"study","title":"x"}', null); raise exception 'FAIL: 회원 자료 저장';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_admin_list_materials(null, null, 10, 0); raise exception 'FAIL: 회원 자료 관리 목록';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_admin_list_members(null, 10, 0); raise exception 'FAIL: 회원 목록';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_admin_member_action('22222222-2222-2222-2222-222222222222', 'sign_out_all'); raise exception 'FAIL: 회원 계정 관리';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_admin_stats(); raise exception 'FAIL: 회원 통계';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_admin_list_audit(10, 0); raise exception 'FAIL: 회원 작업 기록';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.edu_materials; raise exception 'FAIL: 자료 테이블 직접 조회';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.edu_admin_audit_log; raise exception 'FAIL: 기록 테이블 직접 조회';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_mask_email('a@b.c'); raise exception 'FAIL: 내부 함수';
  exception when insufficient_privilege then null; end;
  begin insert into storage.objects(bucket_id, name) values ('edu-materials', 'materials/00000000-0000-0000-0000-000000000000/a.pdf');
    raise exception 'FAIL: 회원 업로드';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
-- 관리자 위조: 이메일·메타데이터가 아닌 edu_admins + 살아 있는 세션이 필요
set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-0000-0000-0000-00000000dead","role":"authenticated","email":"principal@example.test"}';
do $$ begin
  begin perform public.edu_admin_stats(); raise exception 'FAIL: 폐기된 세션으로 관리자';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- 2. 원장: 학습자료 작성·첨부·게시 ------------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$
declare r jsonb; id uuid; v bigint; att jsonb;
begin
  r := public.edu_admin_save_material(null, '{"category":"study","title":" 국어 학습법 ","body":"본문","source_title":"교육부",
    "source_url":"https://moe.test.invalid/a","audience":"public"}', null);
  id := (r->'record'->>'id')::uuid; v := (r->'record'->>'version')::bigint;
  if r->'record'->>'state' <> 'draft' or r->'record'->>'title' <> '국어 학습법' then raise exception 'FAIL: 새 초안 %', r; end if;
  -- 첨부: 새 자료 저장 때는 불가(아직 id 없음), 다른 자료 경로·허용 안 된 형식·모르는 키 거부
  begin perform public.edu_admin_save_material(null, '{"category":"study","title":"y","attachments":[{"path":"materials/x/a.pdf","name":"a","size":1,"mime":"application/pdf"}]}', null);
    raise exception 'FAIL: id 없이 첨부';
  exception when check_violation then null; end;
  begin perform public.edu_admin_save_material(id, '{"attachments":[{"path":"materials/00000000-0000-0000-0000-000000000000/a.pdf","name":"a","size":1,"mime":"application/pdf"}]}', v);
    raise exception 'FAIL: 다른 자료 경로';
  exception when check_violation then null; end;
  begin perform public.edu_admin_save_material(id, format('{"attachments":[{"path":"materials/%s/a.exe","name":"a","size":1,"mime":"application/x-msdownload"}]}', id)::jsonb, v);
    raise exception 'FAIL: 실행 파일';
  exception when check_violation then null; end;
  begin perform public.edu_admin_save_material(id, format('{"attachments":[{"path":"materials/%s/a.pdf","name":"a","size":30000000,"mime":"application/pdf"}]}', id)::jsonb, v);
    raise exception 'FAIL: 20MB 초과';
  exception when check_violation then null; end;
  begin perform public.edu_admin_save_material(id, '{"source_url":"http://a"}', v); raise exception 'FAIL: http 출처';
  exception when check_violation then null; end;
  begin perform public.edu_admin_save_material(id, '{"owner":"x"}', v); raise exception 'FAIL: 모르는 키';
  exception when invalid_parameter_value then null; end;
  att := format('[{"path":"materials/%1$s/guide.pdf","name":"학습법.pdf","size":1200,"mime":"application/pdf"},
                  {"path":"materials/%1$s/sheet.png","name":"표.png","size":800,"mime":"image/png"}]', id)::jsonb;
  insert into storage.objects(bucket_id, name) values ('edu-materials', 'materials/' || id || '/guide.pdf'),
                                                     ('edu-materials', 'materials/' || id || '/sheet.png');
  r := public.edu_admin_save_material(id, jsonb_build_object('attachments', att), v);
  v := (r->'record'->>'version')::bigint;
  if v <> 2 or jsonb_array_length(r->'record'->'attachments') <> 2 then raise exception 'FAIL: 첨부 저장 %', r; end if;
  -- 오래된 version 저장 거부
  begin perform public.edu_admin_save_material(id, '{"title":"z"}', 1); raise exception 'FAIL: 버전 충돌';
  exception when serialization_failure then null; end;
  r := public.edu_admin_material_action(id, 'publish', v); v := (r->'record'->>'version')::bigint;
  if r->'record'->>'state' <> 'published' then raise exception 'FAIL: 게시'; end if;
  insert into ids values ('pub', id, v);
  -- 회원 전용 초안 하나 더 (게시)
  r := public.edu_admin_save_material(null, '{"category":"exam","title":"회원 자료","body":"회원 본문","audience":"members"}', null);
  r := public.edu_admin_material_action((r->'record'->>'id')::uuid, 'publish', 1);
  insert into ids values ('mem', (r->'record'->>'id')::uuid, (r->'record'->>'version')::bigint);
  -- 초안 하나
  r := public.edu_admin_save_material(null, '{"category":"etc","title":"비공개 초안","body":"비밀"}', null);
  insert into ids values ('draft', (r->'record'->>'id')::uuid, 1);
  insert into storage.objects(bucket_id, name) values ('edu-materials', 'materials/' || (r->'record'->>'id') || '/x.pdf');
end $$;
reset role;

-- 3. 공개 조회 범위 -----------------------------------------------------------------
set role anon;
reset request.jwt.claims;
do $$
declare r jsonb;
begin
  r := public.edu_public_list_materials(null, null, 10, 0);
  if jsonb_array_length(r->'records') <> 1 or r->'records'->0->>'title' <> '국어 학습법' or r->'records'->0 ? 'version' then
    raise exception 'FAIL: 익명 목록 %', r; end if;
  begin perform public.edu_public_get_material((select id from ids where k = 'mem')); raise exception 'FAIL: 익명 회원 자료';
  exception when no_data_found then null; end;
  if (select count(*) from storage.objects where bucket_id = 'edu-materials') <> 2 then raise exception 'FAIL: 익명 파일 범위'; end if;
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","session_id":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$
declare r jsonb;
begin
  r := public.edu_public_list_materials(null, null, 10, 0);
  if jsonb_array_length(r->'records') <> 2 then raise exception 'FAIL: 회원 목록 %', r; end if;
  r := public.edu_public_list_materials('exam', '회원', 10, 0);
  if jsonb_array_length(r->'records') <> 1 then raise exception 'FAIL: 분류·검색'; end if;
  begin perform public.edu_public_get_material((select id from ids where k = 'draft')); raise exception 'FAIL: 초안 조회';
  exception when no_data_found then null; end;
  -- 초안 첨부는 보이지 않음, 회원도 파일 삭제 불가
  if exists (select 1 from storage.objects where name like 'materials/' || (select id from ids where k = 'draft') || '/%') then
    raise exception 'FAIL: 초안 첨부 노출'; end if;
  delete from storage.objects where bucket_id = 'edu-materials';
end $$;
reset role;
do $$ begin
  if (select count(*) from storage.objects) <> 3 then raise exception 'FAIL: 회원이 파일을 지움'; end if;
end $$;

-- 4. 원장: 수정 → 초안, 휴지통·복원·영구삭제, 이력 ------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$
declare r jsonb; mid uuid := (select ids.id from ids where k = 'pub'); v bigint := (select ids.v from ids where k = 'pub');
begin
  r := public.edu_admin_save_material(mid, format('{"attachments":[{"path":"materials/%s/guide.pdf","name":"학습법.pdf","size":1200,"mime":"application/pdf"}]}', mid)::jsonb, v);
  if r->'record'->>'state' <> 'draft' or r->'removed_files' <> format('["materials/%s/sheet.png"]', mid)::jsonb then
    raise exception 'FAIL: 게시 중 수정 → 초안, 빠진 파일 %', r; end if;
  v := (r->'record'->>'version')::bigint;
  r := public.edu_admin_material_action(mid, 'trash', v); v := (r->'record'->>'version')::bigint;
  begin perform public.edu_admin_save_material(mid, '{"title":"x"}', v); raise exception 'FAIL: 휴지통 수정';
  exception when invalid_parameter_value then null; end;
  begin perform public.edu_admin_material_action(mid, 'publish', v); raise exception 'FAIL: 휴지통 게시';
  exception when invalid_parameter_value then null; end;
  r := public.edu_admin_material_action(mid, 'restore', v); v := (r->'record'->>'version')::bigint;
  if r->'record'->>'state' <> 'draft' then raise exception 'FAIL: 복원은 초안'; end if;
  r := public.edu_admin_material_history(mid, 20);
  if jsonb_array_length(r->'records') <> 6 then raise exception 'FAIL: 이력 수 %', jsonb_array_length(r->'records'); end if;
  r := public.edu_admin_material_action(mid, 'trash', v); v := (r->'record'->>'version')::bigint;
  r := public.edu_admin_material_action(mid, 'purge', v);
  if r->'files' <> format('["materials/%s/guide.pdf"]', mid)::jsonb then raise exception 'FAIL: 영구삭제 파일 목록 %', r; end if;
  insert into ids values ('purged', mid, 0);
  -- 원장은 파일을 지울 수 있다
  delete from storage.objects where name like 'materials/' || mid || '/%';
  r := public.edu_admin_list_materials('trashed', null, 10, 0);
  if jsonb_array_length(r->'records') <> 0 then raise exception 'FAIL: 휴지통 목록'; end if;
end $$;
reset role;

do $$ begin
  if exists (select 1 from public.edu_material_history where material_id = (select id from ids where k = 'purged')) then
    raise exception 'FAIL: 이력 남음'; end if;
end $$;

-- 5. 회원 관리·작업 기록·통계 -------------------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$
declare r jsonb; m jsonb;
begin
  r := public.edu_admin_list_members(null, 10, 0);
  if jsonb_array_length(r->'records') <> 3 then raise exception 'FAIL: 회원 수 %', r; end if;
  if r::text like '%alice@example.test%' or r::text like '%principal@example.test%' then raise exception 'FAIL: 이메일 노출'; end if;
  if r::text ~* 'password|encrypted|token' then raise exception 'FAIL: 비밀 정보 키'; end if;
  r := public.edu_admin_list_members('김가', 10, 0);
  m := r->'records'->0;
  if jsonb_array_length(r->'records') <> 1 or m->>'email_masked' <> 'al***@ex***.test' or m->>'status' <> 'active'
     or (m->>'active_sessions')::int <> 2 then raise exception 'FAIL: 이름 검색 %', m; end if;
  r := public.edu_admin_list_members('bo@', 10, 0);
  if r->'records'->0->>'status' <> 'unverified' then raise exception 'FAIL: 이메일 검색·미인증 %', r; end if;
  begin perform public.edu_admin_member_action('99999999-9999-9999-9999-999999999999', 'sign_out_all'); raise exception 'FAIL: 원장 대상';
  exception when invalid_parameter_value then null; end;
  begin perform public.edu_admin_member_action('11111111-1111-1111-1111-111111111111', 'delete'); raise exception 'FAIL: 허용 안 된 작업';
  exception when invalid_parameter_value then null; end;
  r := public.edu_admin_member_action('11111111-1111-1111-1111-111111111111', 'sign_out_all');
  if (r->>'sessions_ended')::int <> 2 then raise exception 'FAIL: 세션 종료 %', r; end if;
  r := public.edu_admin_list_audit(10, 0);
  if r->'records'->0->>'action' <> 'member_sign_out_all' or r->'records'->0->>'target' <> '김가상' then raise exception 'FAIL: 작업 기록 %', r; end if;
  r := public.edu_admin_stats();
  if (r->'members'->>'total')::int <> 3 or (r->'members'->>'verified')::int <> 2 or (r->'members'->>'new_7d')::int <> 1
     or (r->'members'->>'new_30d')::int <> 1 or (r->'materials'->>'published')::int <> 1 or (r->'materials'->>'drafts')::int <> 1
     or not (r->'unavailable' ? 'visitors') then raise exception 'FAIL: 통계 %', r; end if;
end $$;
reset role;
do $$ begin
  if exists (select 1 from auth.sessions where user_id = '11111111-1111-1111-1111-111111111111') then raise exception 'FAIL: 세션 남음'; end if;
  if not exists (select 1 from auth.sessions where user_id = '99999999-9999-9999-9999-999999999999') then raise exception 'FAIL: 원장 세션 종료됨'; end if;
end $$;

-- 6. 회원 탈퇴: 작업 기록 대상은 비워지고, 탈퇴는 막히지 않는다 ----------------------------------
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
do $$ begin
  if (select target_id from public.edu_admin_audit_log limit 1) is not null then raise exception 'FAIL: 탈퇴 회원 식별자 남음'; end if;
end $$;
\echo 'OK: 학습자료·첨부 권한·회원 관리·작업 기록·통계'
