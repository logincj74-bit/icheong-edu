-- 원장 회원 삭제 검증 (테스트 DB 전용, 가상 회원)
\set ON_ERROR_STOP on
reset role;
insert into auth.users(id, email) values ('31111111-1111-1111-1111-111111111111', 'del-a@test.invalid'),
  ('32222222-2222-2222-2222-222222222222', 'del-b@test.invalid'), ('39999999-9999-9999-9999-999999999999', 'del-m@test.invalid'),
  ('38888888-8888-8888-8888-888888888888', 'del-m2@test.invalid');
insert into public.edu_admins(user_id) values ('39999999-9999-9999-9999-999999999999'), ('38888888-8888-8888-8888-888888888888');
insert into public.edu_member_contacts(user_id, phone) values ('31111111-1111-1111-1111-111111111111', '01000001234'), ('32222222-2222-2222-2222-222222222222', '01000005678');
insert into public.edu_target_universities(user_id, admission_year, university) values ('31111111-1111-1111-1111-111111111111', 2028, '가상대학교');
set role anon;
do $$ begin
  begin perform public.edu_admin_delete_member('31111111-1111-1111-1111-111111111111', '삭제'); raise exception 'FAIL: 비로그인 삭제';
  exception when insufficient_privilege then null; end;
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"32222222-2222-2222-2222-222222222222","session_id":"32222222-2222-2222-2222-222222222222","role":"authenticated"}';
do $$ begin
  begin perform public.edu_admin_delete_member('31111111-1111-1111-1111-111111111111', '삭제'); raise exception 'FAIL: 회원이 남을 삭제';
  exception when insufficient_privilege then null; end;
end $$;
set request.jwt.claims = '{"sub":"39999999-9999-9999-9999-999999999999","session_id":"39999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$ begin
  begin perform public.edu_admin_delete_member('31111111-1111-1111-1111-111111111111', null); raise exception 'FAIL: 확인 없이 삭제';
  exception when invalid_parameter_value then null; end;
  begin perform public.edu_admin_delete_member('39999999-9999-9999-9999-999999999999', '삭제'); raise exception 'FAIL: 본인 삭제';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_admin_delete_member('38888888-8888-8888-8888-888888888888', '삭제'); raise exception 'FAIL: 다른 원장 삭제';
  exception when insufficient_privilege then null; end;
  assert public.edu_admin_delete_member('31111111-1111-1111-1111-111111111111', '삭제')->>'status' = 'deleted', '삭제';
  assert public.edu_admin_delete_member('31111111-1111-1111-1111-111111111111', '삭제')->>'status' = 'already_deleted', '재요청';
end $$;
reset role;
do $$ begin
  assert not exists (select 1 from auth.users where id = '31111111-1111-1111-1111-111111111111'), '계정 삭제';
  assert not exists (select 1 from public.edu_member_contacts where user_id = '31111111-1111-1111-1111-111111111111'), '연락처 삭제';
  assert not exists (select 1 from public.edu_target_universities where user_id = '31111111-1111-1111-1111-111111111111'), '목표 대학 삭제';
  assert exists (select 1 from public.edu_member_contacts where user_id = '32222222-2222-2222-2222-222222222222'), '다른 회원은 그대로';
  assert (select count(*) from auth.users where id::text like '3%') = 3, '한 명만 삭제';
  assert (select count(*) from public.edu_admin_audit_log where action = 'member_deleted' and not (detail ? 'email')) = 1, '관리 기록';
end $$;
select 'OK: 원장 회원 삭제' as result;
