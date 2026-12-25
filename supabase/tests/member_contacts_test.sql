-- 회원 연락처 검증 (테스트 DB 전용)
\set ON_ERROR_STOP on
insert into auth.users(id, email) values ('11111111-1111-1111-1111-111111111111', 'a@test.invalid'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.invalid'), ('99999999-9999-9999-9999-999999999999', 'm@test.invalid');
insert into public.edu_admins(user_id) values ('99999999-9999-9999-9999-999999999999');
set role anon;
do $$ begin
  begin perform public.edu_save_my_contact('01012345678', false); raise exception 'FAIL: 비로그인 저장';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.edu_member_contacts; raise exception 'FAIL: 비로그인 조회';
  exception when insufficient_privilege then null; end;
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","session_id":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$ begin
  begin perform public.edu_save_my_contact('02-123-4567', false); raise exception 'FAIL: 잘못된 번호';
  exception when invalid_parameter_value then null; end;
  assert public.edu_save_my_contact('010-0000-1234', true)->>'phone' = '01000001234', '하이픈 제거';
  assert (select news_ok from public.edu_member_contacts), '본인 조회';
  begin insert into public.edu_member_contacts(user_id, phone) values ('22222222-2222-2222-2222-222222222222', '01000000000'); raise exception 'FAIL: 직접 쓰기';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_admin_list_members(null, 20, 0); raise exception 'FAIL: 회원이 목록 조회';
  exception when insufficient_privilege then null; end;
  perform public.edu_request_result_access('학생A', null);
end $$;
set request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","session_id":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
do $$ begin assert (select count(*) from public.edu_member_contacts) = 0, '남의 연락처 숨김'; end $$;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$ declare r jsonb; begin
  r := public.edu_admin_list_members('0000-1234', 20, 0);
  assert jsonb_array_length(r->'records') = 1 and r->'records'->0->>'phone' = '01000001234', '번호로 회원 찾기';
  assert r->'records'->0->>'access' = 'requested' and not (r->'records'->0 ? 'email'), '회원 목록 상담 상태';
  assert jsonb_array_length(public.edu_admin_list_members(null, 20, 0)->'records') = 3, '전체 회원';
  assert public.edu_admin_list_result_access()->'members'->0->>'phone' = '01000001234', '상담 신청 연락처';
end $$;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","session_id":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select public.edu_save_my_contact('', false);
do $$ begin assert (select count(*) from public.edu_member_contacts) = 0, '본인 삭제'; end $$;
select public.edu_save_my_contact('01000001234', false);
reset role;
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
do $$ begin assert (select count(*) from public.edu_member_contacts) = 0, '탈퇴 시 함께 삭제'; end $$;
select 'OK: 회원 연락처' as result;
