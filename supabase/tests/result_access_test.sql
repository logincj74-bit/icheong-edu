-- 입결 열람(유료 상담 회원·원장 승인·상담 기간) 검증 (테스트 DB 전용)
\set ON_ERROR_STOP on
insert into auth.users(id, email) values ('11111111-1111-1111-1111-111111111111', 'a@test.invalid'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.invalid'), ('99999999-9999-9999-9999-999999999999', 'm@test.invalid');
insert into public.edu_admins(user_id) values ('99999999-9999-9999-9999-999999999999');
insert into public.edu_universities(id, name) values ('a0000000-0000-0000-0000-000000000001', '합성대학교');
insert into public.edu_admission_results(university_id, result_year, unit, round, program_type, program_name, quota, source_title, source_url, review_note, state)
  values ('a0000000-0000-0000-0000-000000000001', 2026, '가학과', 'susi', 'other', '합성 전형', 10, '합성 결과', 'https://synth.invalid/r.xlsx', '내부 메모', 'draft');

set role authenticated;
-- 회원 A: 신청 전·신청 후(미승인)에는 못 본다
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","session_id":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$ declare s jsonb; begin
  s := public.edu_result_access_state();
  assert s->>'status' = 'none' and (s->>'open')::boolean = false, '신청 전 상태';
  begin perform public.edu_member_list_results(null, null); raise exception 'FAIL: 신청 전 열람';
  exception when insufficient_privilege then null; end;
  s := public.edu_request_result_access('학생A', '학부모 연락');
  assert s->>'status' = 'requested', '신청됨';
  begin perform public.edu_member_list_results(null, null); raise exception 'FAIL: 미승인 열람';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_admin_set_result_access('11111111-1111-1111-1111-111111111111', 'approved', 'both'); raise exception 'FAIL: 회원 자가 승인';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_admin_list_result_access(); raise exception 'FAIL: 회원 목록 열람';
  exception when insufficient_privilege then null; end;
end $$;
-- 회원 B: 다른 회원 신청 행은 안 보인다
set request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","session_id":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
do $$ begin
  assert (select count(*) from public.edu_result_access) = 0, '남의 신청 숨김';
end $$;
-- 원장: 승인, 그러나 상담 기간이 없으면 아직 못 본다
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$ declare r jsonb; begin
  r := public.edu_admin_list_result_access();
  assert jsonb_array_length(r->'members') = 1 and r->'members'->0->>'email' = 'a@test.invalid', '원장 신청 목록';
  begin perform public.edu_admin_set_result_access('11111111-1111-1111-1111-111111111111', 'approved'); raise exception 'FAIL: 이용권 없는 승인';
  exception when invalid_parameter_value then null; end;
  begin perform public.edu_admin_set_result_access('11111111-1111-1111-1111-111111111111', 'approved', 'year'); raise exception 'FAIL: 없는 이용권';
  exception when invalid_parameter_value then null; end;
  r := public.edu_admin_set_result_access('11111111-1111-1111-1111-111111111111', 'approved', 'susi');
  assert r->'members'->0->>'status' = 'approved' and r->'members'->0->>'pass' = 'susi', '수시권 승인';
  begin perform public.edu_admin_set_result_window(1::smallint, date '2027-09-10', date '2027-09-01'); raise exception 'FAIL: 거꾸로 된 기간';
  exception when invalid_parameter_value then null; end;
  assert jsonb_array_length(public.edu_member_list_results(null, null)) = 1, '원장은 기간과 상관없이 열람';
end $$;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","session_id":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$ begin
  begin perform public.edu_member_list_results(null, null); raise exception 'FAIL: 기간 밖 열람';
  exception when insufficient_privilege then null; end;
end $$;
-- 원장: 오늘을 포함하는 수시 기간 설정
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
select public.edu_admin_set_result_window(1::smallint, (now() at time zone 'Asia/Seoul')::date - 1, (now() at time zone 'Asia/Seoul')::date + 1) is not null;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","session_id":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$ declare r jsonb; s jsonb; begin
  s := public.edu_result_access_state();
  assert (s->>'open')::boolean and s->>'pass' = 'susi', '기간 안 열림';
  assert jsonb_array_length(public.edu_member_list_results(null, null)) = 0, '회원에게 초안 비공개';
end $$;
reset role;
update public.edu_admission_results set state = 'published', review_status = 'verified', published_at = now();
set role authenticated;
do $$ declare r jsonb; s jsonb; begin
  r := public.edu_member_list_results(null, null);
  assert jsonb_array_length(r) = 1 and not (r->0 ? 'review_note') and r->0->>'university' = '합성대학교', '기간 안 전체 대학 열람, 내부 메모 제외';
  s := public.edu_request_result_access('학생A', null);
  assert s->>'status' = 'approved', '재신청해도 승인 유지';
end $$;
-- 회원 B: 승인 안 받았으니 기간 안이어도 못 본다
set request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","session_id":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
do $$ begin
  begin perform public.edu_member_list_results(null, null); raise exception 'FAIL: 미신청 회원 열람';
  exception when insufficient_privilege then null; end;
end $$;
-- 이용권과 기간의 짝: 지금은 수시 기간만 열려 있다
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
select public.edu_admin_set_result_access('11111111-1111-1111-1111-111111111111', 'approved', 'jeongsi') is not null;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","session_id":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$ begin
  assert not (public.edu_result_access_state()->>'open')::boolean, '정시권은 수시 기간에 닫힘';
  begin perform public.edu_member_list_results(null, null); raise exception 'FAIL: 정시권으로 수시 기간 열람';
  exception when insufficient_privilege then null; end;
end $$;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
select public.edu_admin_set_result_access('11111111-1111-1111-1111-111111111111', 'approved', 'both') is not null;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","session_id":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$ begin assert jsonb_array_length(public.edu_member_list_results(null, null)) = 1, '둘 다: 수시 기간'; end $$;
-- 정시 기간만 열면 반대가 된다
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
select public.edu_admin_set_result_window(1::smallint, null, null) is not null,
  public.edu_admin_set_result_window(2::smallint, (now() at time zone 'Asia/Seoul')::date, (now() at time zone 'Asia/Seoul')::date) is not null;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","session_id":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$ begin assert jsonb_array_length(public.edu_member_list_results(null, null)) = 1, '둘 다: 정시 기간'; end $$;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
select public.edu_admin_set_result_access('11111111-1111-1111-1111-111111111111', 'approved', 'susi') is not null;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","session_id":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$ begin
  begin perform public.edu_member_list_results(null, null); raise exception 'FAIL: 수시권으로 정시 기간 열람';
  exception when insufficient_privilege then null; end;
end $$;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
select public.edu_admin_set_result_access('11111111-1111-1111-1111-111111111111', 'approved', 'jeongsi') is not null;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","session_id":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$ begin assert jsonb_array_length(public.edu_member_list_results(null, null)) = 1, '정시권: 정시 기간'; end $$;
-- 시즌 끝(2월 말) 계산
reset role;
do $$ begin
  assert public.edu_season_end(date '2027-03-01') = date '2028-02-29' and public.edu_season_end(date '2027-12-31') = date '2028-02-29'
    and public.edu_season_end(date '2028-02-29') = date '2028-02-29' and public.edu_season_end(date '2028-03-01') = date '2029-02-28', '시즌 끝';
  assert (select expires_on from public.edu_result_access where user_id = '11111111-1111-1111-1111-111111111111') = public.edu_season_end((now() at time zone 'Asia/Seoul')::date), '승인 때 시즌 끝 저장';
end $$;
-- 마지막 날까지는 회원, 지나면 상담 기간이 열려 있어도 자동으로 감사회원이 되어 못 본다
update public.edu_result_access set expires_on = (now() at time zone 'Asia/Seoul')::date;
set role authenticated;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","session_id":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$ begin assert public.edu_result_access_state()->>'status' = 'approved' and jsonb_array_length(public.edu_member_list_results(null, null)) = 1, '마지막 날'; end $$;
reset role;
update public.edu_result_access set expires_on = (now() at time zone 'Asia/Seoul')::date - 1;
set role authenticated;
do $$ declare s jsonb; begin
  s := public.edu_result_access_state();
  assert s->>'status' = 'alumni' and s->>'pass' is null and not (s->>'open')::boolean, '감사회원 자동 전환';
  begin perform public.edu_member_list_results(null, null); raise exception 'FAIL: 감사회원 열람';
  exception when insufficient_privilege then null; end;
end $$;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$ begin assert public.edu_admin_list_result_access()->'members'->0->>'status' = 'alumni', '원장 목록 감사회원'; end $$;
-- 다시 신청하면 승인 대기, 승인하면 새 시즌 회원
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","session_id":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$ begin assert public.edu_request_result_access('학생A', null)->>'status' = 'requested', '감사회원 재신청'; end $$;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$ declare m jsonb; begin
  m := public.edu_admin_list_result_access()->'members'->0;
  assert m->>'status' = 'requested' and (m->>'returning')::boolean, '재신청 표시';
  perform public.edu_admin_set_result_access('11111111-1111-1111-1111-111111111111', 'approved', 'jeongsi');
end $$;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","session_id":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$ begin assert jsonb_array_length(public.edu_member_list_results(null, null)) = 1, '재승인 뒤 열람'; end $$;
-- 원장: 승인 취소하면 바로 닫힌다
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
select public.edu_admin_set_result_access('11111111-1111-1111-1111-111111111111', 'revoked') is not null;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","session_id":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$ begin
  begin perform public.edu_member_list_results(null, null); raise exception 'FAIL: 취소 후 열람';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
-- 비회원(anon)은 함수 실행 불가
set role anon;
do $$ begin
  begin perform public.edu_member_list_results(null, null); raise exception 'FAIL: anon 열람';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select 'OK: 입결 열람 권한(신청·이용권별 승인·상담 기간·감사회원 전환·취소·비회원 차단)';
