-- 통합 관리자 인증: 중앙 세션 확인 RPC 검증 (테스트 DB 전용)
\set ON_ERROR_STOP on
insert into auth.users(id, email, email_confirmed_at, is_anonymous) values
  ('99999999-9999-9999-9999-999999999999', 'm@test.invalid', now(), false),
  ('11111111-1111-1111-1111-111111111111', 'a@test.invalid', now(), false),
  ('22222222-2222-2222-2222-222222222222', 'u@test.invalid', null, false),
  ('33333333-3333-3333-3333-333333333333', null, null, true);
insert into auth.sessions(id, user_id, not_after) values
  ('99999999-0000-0000-0000-000000000001', '99999999-9999-9999-9999-999999999999', null),
  ('99999999-0000-0000-0000-000000000002', '99999999-9999-9999-9999-999999999999', now() - interval '1 minute'),
  ('11111111-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', null),
  ('22222222-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', null),
  ('33333333-0000-0000-0000-000000000001', '33333333-3333-3333-3333-333333333333', null);
insert into public.edu_admins(user_id) values ('99999999-9999-9999-9999-999999999999');
-- 이청닷컴 저장소의 표 (테스트용 최소 형태: user_id, display_name, active)
create table public.home_admins(user_id uuid primary key, display_name text not null default '원장', active boolean not null default true);
insert into public.home_admins(user_id, display_name) values ('99999999-9999-9999-9999-999999999999', '이청재 원장'), ('11111111-1111-1111-1111-111111111111', '비활성 관리자');
update public.home_admins set active = false where user_id = '11111111-1111-1111-1111-111111111111';

set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","role":"authenticated","session_id":"99999999-0000-0000-0000-000000000001","iat":1797000000}';
do $$
declare r jsonb := public.icheong_central_session();
begin
  assert r = '{"user_id":"99999999-9999-9999-9999-999999999999","session_id":"99999999-0000-0000-0000-000000000001","issued_at":1797000000,"edu_admin":true,"home_admin":true,"one_id_admin":true,"display_name":"이청재 원장"}'::jsonb, '원장 세션';
  assert (public.edu_admin_context()->>'is_admin')::boolean, '살아 있는 세션의 원장';
  perform public.edu_admin_list_records('exams', false, 20, 0);  -- 원장 RPC 허용
  assert not (r ? 'email'), '이메일 미포함';
end $$;
-- 폐기된 세션(행 없음)·만료 세션·다른 사람 세션·session_id 없음
do $$
declare c text;
begin
  foreach c in array array[
    '{"sub":"99999999-9999-9999-9999-999999999999","role":"authenticated","session_id":"99999999-0000-0000-0000-0000000000ff"}',
    '{"sub":"99999999-9999-9999-9999-999999999999","role":"authenticated","session_id":"99999999-0000-0000-0000-000000000002"}',
    '{"sub":"99999999-9999-9999-9999-999999999999","role":"authenticated","session_id":"11111111-0000-0000-0000-000000000001"}',
    '{"sub":"99999999-9999-9999-9999-999999999999","role":"authenticated"}',
    '{"sub":"99999999-9999-9999-9999-999999999999","role":"authenticated","session_id":"not-a-uuid"}'] loop
    perform set_config('request.jwt.claims', c, true);
    begin perform public.icheong_central_session(); raise exception 'FAIL: %', c;
    exception when invalid_authorization_specification then
      if sqlerrm <> 'session_revoked' then raise; end if; end;
  end loop;
end $$;
-- 폐기·만료 세션 토큰으로는 Edu 관리자 RPC 도 거부 (JWT 가 아직 만료 전이어도)
do $$
declare c text;
begin
  foreach c in array array[
    '{"sub":"99999999-9999-9999-9999-999999999999","role":"authenticated","session_id":"99999999-0000-0000-0000-0000000000ff"}',
    '{"sub":"99999999-9999-9999-9999-999999999999","role":"authenticated","session_id":"99999999-0000-0000-0000-000000000002"}',
    '{"sub":"99999999-9999-9999-9999-999999999999","role":"authenticated"}'] loop
    perform set_config('request.jwt.claims', c, true);
    assert not (public.edu_admin_context()->>'is_admin')::boolean, 'edu_admin_context 거부: ' || c;
    begin perform public.edu_admin_list_records('exams', false, 20, 0); raise exception 'FAIL: 관리자 목록 %', c;
    exception when insufficient_privilege then if sqlerrm <> 'admin_required' then raise; end if; end;
  end loop;
end $$;
-- 일반 회원(이청닷컴 관리자 비활성): 통과하지만 관리자 아님
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","session_id":"11111111-0000-0000-0000-000000000001","user_metadata":{"is_admin":true}}';
do $$ begin
  assert public.icheong_central_session() @> '{"edu_admin":false,"home_admin":false,"one_id_admin":false,"display_name":null}', '비활성 관리자·일반 회원 (메타데이터 무시)';
end $$;
-- 이메일 미인증·익명 거부
set request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","session_id":"22222222-0000-0000-0000-000000000001"}';
do $$ begin
  begin perform public.icheong_central_session(); raise exception 'FAIL: 미인증';
  exception when invalid_authorization_specification then null; end;
end $$;
set request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","session_id":"33333333-0000-0000-0000-000000000001"}';
do $$ begin
  begin perform public.icheong_central_session(); raise exception 'FAIL: 익명 회원';
  exception when invalid_authorization_specification then null; end;
end $$;
reset role;
-- 내부 함수 직접 호출 불가
set role authenticated;
do $$ begin
  begin perform public.icheong_session_alive(); raise exception 'FAIL: 내부 함수 직접 호출';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
-- 익명(비로그인) 실행 권한 없음
set role anon;
do $$ begin
  begin perform public.icheong_central_session(); raise exception 'FAIL: anon';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
-- 비밀번호 변경 후 signOut(others) 를 흉내: 다른 세션 행 삭제 → 그 토큰은 거부
delete from auth.sessions where id = '99999999-0000-0000-0000-000000000001';
set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","role":"authenticated","session_id":"99999999-0000-0000-0000-000000000001"}';
do $$ begin
  begin perform public.icheong_central_session(); raise exception 'FAIL: 폐기 후';
  exception when invalid_authorization_specification then null; end;
  begin perform public.edu_admin_list_records('exams', false, 20, 0); raise exception 'FAIL: 폐기 후 관리자 RPC';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select 'central session test: PASS';
