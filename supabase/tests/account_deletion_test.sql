-- 회원 탈퇴(delete_my_account) 검증 (테스트 DB 전용). 실패하면 예외로 멈춘다.
-- 빈 DB + 모든 마이그레이션 적용 후 실행. 가상 계정: A(탈퇴), B(다른 회원), C(기록 없음)
\set ON_ERROR_STOP on
insert into auth.users(id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.invalid'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.invalid'),
  ('33333333-3333-3333-3333-333333333333', 'c@test.invalid');
insert into auth.sessions(id,user_id) values
  ('11111111-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111'),
  ('22222222-0000-0000-0000-000000000001','22222222-2222-2222-2222-222222222222'),
  ('33333333-0000-0000-0000-000000000001','33333333-3333-3333-3333-333333333333');
insert into public.edu_profiles(user_id, display_name) values
  ('11111111-1111-1111-1111-111111111111', '학생A'), ('22222222-2222-2222-2222-222222222222', '학생B');
insert into public.edu_exams(id, user_id, exam_date, provider, title, admission_year) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', '2026-12-03', '전국연합학력평가', '12월 학력평가', 2028),
  ('aaaaaaaa-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', '2026-12-17', '대성 더 프리미엄', '12월 모의고사', 2028),
  ('bbbbbbbb-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', '2026-12-03', '전국연합학력평가', '12월 학력평가', 2028);
insert into public.edu_scores(exam_id, user_id, subject, raw_score, grade, elective) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', '국어', 0, null, null),
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', '탐구 1', 45, 2, '생활과 윤리'),
  ('aaaaaaaa-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', '수학', 88, 1, '미적분'),
  ('bbbbbbbb-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', '탐구 1', 40, 3, '생활과 윤리');
insert into public.edu_favorites(user_id, university, admission_year) values
  ('11111111-1111-1111-1111-111111111111', '가상대학교', 2028),
  ('22222222-2222-2222-2222-222222222222', '가상대학교', 2028);
insert into public.edu_briefings(week_start, title, body, published) values
  ('2026-12-07', '게시 브리핑', '본문', true), ('2026-12-14', '검토 중', '본문', false);
insert into public.edu_admission_sources(university, admission_year, title, source_url, published) values
  ('가상대학교', 2028, '모집요강', 'https://example.invalid/a', true);

-- 비교용 스냅샷과 확인 도우미 (테스트 전용, 관리자 권한으로 실행되는 함수라 RLS와 무관하게 전체를 본다)
create schema test_snap;
create table test_snap.others as
  select 'profiles' t, to_jsonb(p) r from public.edu_profiles p where user_id <> '11111111-1111-1111-1111-111111111111'
  union all select 'exams', to_jsonb(e) from public.edu_exams e where user_id <> '11111111-1111-1111-1111-111111111111'
  union all select 'scores', to_jsonb(s) from public.edu_scores s where user_id <> '11111111-1111-1111-1111-111111111111'
  union all select 'favorites', to_jsonb(f) from public.edu_favorites f where user_id <> '11111111-1111-1111-1111-111111111111'
  union all select 'briefings', to_jsonb(b) from public.edu_briefings b
  union all select 'sources', to_jsonb(s) from public.edu_admission_sources s
  union all select 'users', to_jsonb(u) from auth.users u where id <> '11111111-1111-1111-1111-111111111111';
create view test_snap.others_now as
  select 'profiles' t, to_jsonb(p) r from public.edu_profiles p where user_id <> '11111111-1111-1111-1111-111111111111'
  union all select 'exams', to_jsonb(e) from public.edu_exams e where user_id <> '11111111-1111-1111-1111-111111111111'
  union all select 'scores', to_jsonb(s) from public.edu_scores s where user_id <> '11111111-1111-1111-1111-111111111111'
  union all select 'favorites', to_jsonb(f) from public.edu_favorites f where user_id <> '11111111-1111-1111-1111-111111111111'
  union all select 'briefings', to_jsonb(b) from public.edu_briefings b
  union all select 'sources', to_jsonb(s) from public.edu_admission_sources s
  union all select 'users', to_jsonb(u) from auth.users u where id <> '11111111-1111-1111-1111-111111111111';
create function test_snap.a_rows() returns int language sql security definer as $$
  select ((select count(*) from auth.users where id = '11111111-1111-1111-1111-111111111111')
        + (select count(*) from public.edu_profiles where user_id = '11111111-1111-1111-1111-111111111111')
        + (select count(*) from public.edu_exams where user_id = '11111111-1111-1111-1111-111111111111')
        + (select count(*) from public.edu_scores where user_id = '11111111-1111-1111-1111-111111111111')
        + (select count(*) from public.edu_favorites where user_id = '11111111-1111-1111-1111-111111111111'))::int $$;
create function test_snap.others_same() returns boolean language sql security definer as $$
  select not exists ((select * from test_snap.others except all select * from test_snap.others_now)
                     union all (select * from test_snap.others_now except all select * from test_snap.others)) $$;
do $$ begin assert test_snap.a_rows() = 8, '준비: A 기록 8행 (계정1+프로필1+시험2+성적3+관심1)'; end $$;
grant usage on schema test_snap to authenticated, anon;
grant execute on all functions in schema test_snap to authenticated, anon;
grant select on all tables in schema test_snap to authenticated, anon;

-- 1. 익명은 실행 권한 없음
set role anon;
do $$ begin
  begin perform public.delete_my_account('탈퇴'); raise exception 'FAIL: 익명이 탈퇴 함수를 실행함';
  exception when insufficient_privilege then null; end;
end $$;

-- 2. 로그인 정보(sub) 없는 authenticated → not_authenticated
set role authenticated;
do $$ begin
  begin perform public.delete_my_account('탈퇴'); raise exception 'FAIL: 로그인 없이 실행됨';
  exception when sqlstate '28000' then null; end;
end $$;

-- 3. A: 확인 문구가 틀리면 거부, 아무것도 안 지워짐
select set_config('request.jwt.claims', jsonb_build_object('sub','11111111-1111-1111-1111-111111111111', 'role','authenticated',
   'session_id','11111111-0000-0000-0000-000000000001', 'amr',jsonb_build_array(jsonb_build_object('method','password',
   'timestamp',floor(extract(epoch from statement_timestamp())))))::text,false);
do $$ begin
  begin perform public.delete_my_account(null); raise exception 'FAIL: 확인 문구 없이 실행됨';
  exception when sqlstate '22023' then null; end;
  begin perform public.delete_my_account('탈퇴 '); raise exception 'FAIL: 틀린 확인 문구 허용';
  exception when sqlstate '22023' then null; end;
  assert test_snap.a_rows() = 8, '확인 문구 거부 후 A 기록 그대로';
end $$;

-- 새 인증 시간만으로는 부족하고, 비밀번호 인증과 같은 회원 세션이 모두 필요하다.
select set_config('request.jwt.claims', jsonb_build_object('sub','11111111-1111-1111-1111-111111111111', 'role','authenticated',
   'session_id','11111111-0000-0000-0000-000000000001', 'amr',jsonb_build_array(jsonb_build_object('method','otp',
   'timestamp',floor(extract(epoch from statement_timestamp())))))::text,false);
do $$ begin
  begin perform public.delete_my_account('탈퇴'); raise exception 'FAIL: fresh password was not required';
  exception when sqlstate '28000' then
    if sqlerrm <> 'recent_password_required' then raise; end if;
  end;
  assert test_snap.a_rows() = 8, '거부 후 A 기록 유지';
end $$;
select set_config('request.jwt.claims', jsonb_build_object('sub','11111111-1111-1111-1111-111111111111', 'role','authenticated',
   'session_id','11111111-0000-0000-0000-000000000001', 'amr',jsonb_build_array(jsonb_build_object('method','password',
   'timestamp',floor(extract(epoch from statement_timestamp() - interval '6 minutes')))))::text,false);
do $$ begin
  begin perform public.delete_my_account('탈퇴'); raise exception 'FAIL: fresh password was not required';
  exception when sqlstate '28000' then
    if sqlerrm <> 'recent_password_required' then raise; end if;
  end;
  assert test_snap.a_rows() = 8, '거부 후 A 기록 유지';
end $$;
select set_config('request.jwt.claims', jsonb_build_object('sub','11111111-1111-1111-1111-111111111111', 'role','authenticated',
   'session_id','22222222-0000-0000-0000-000000000001', 'amr',jsonb_build_array(jsonb_build_object('method','password',
   'timestamp',floor(extract(epoch from statement_timestamp())))))::text,false);
do $$ begin
  begin perform public.delete_my_account('탈퇴'); raise exception 'FAIL: fresh password was not required';
  exception when sqlstate '28000' then
    if sqlerrm <> 'recent_password_required' then raise; end if;
  end;
  assert test_snap.a_rows() = 8, '거부 후 A 기록 유지';
end $$;
reset role;
update auth.sessions set created_at = statement_timestamp() - interval '6 minutes' where id = '11111111-0000-0000-0000-000000000001';
set role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub','11111111-1111-1111-1111-111111111111', 'role','authenticated',
   'session_id','11111111-0000-0000-0000-000000000001', 'amr',jsonb_build_array(jsonb_build_object('method','password',
   'timestamp',floor(extract(epoch from statement_timestamp())))))::text,false);
do $$ begin
  begin perform public.delete_my_account('탈퇴'); raise exception 'FAIL: fresh password was not required';
  exception when sqlstate '28000' then
    if sqlerrm <> 'recent_password_required' then raise; end if;
  end;
  assert test_snap.a_rows() = 8, '거부 후 A 기록 유지';
end $$;
reset role;
update auth.sessions set created_at = statement_timestamp() where id = '11111111-0000-0000-0000-000000000001';
set role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub','11111111-1111-1111-1111-111111111111', 'role','authenticated',
   'session_id','11111111-0000-0000-0000-000000000001', 'amr',jsonb_build_array(jsonb_build_object('method','password',
   'timestamp',floor(extract(epoch from statement_timestamp())))))::text,false);

-- 4. A는 다른 회원을 지울 수 없음 (대상 인자 없음, auth.users 직접 삭제 불가)
do $$ begin
  begin delete from auth.users where id = '22222222-2222-2222-2222-222222222222';
    raise exception 'FAIL: 일반 회원이 auth.users를 직접 삭제함';
  exception when insufficient_privilege then null; end;
  begin perform public.delete_my_account('22222222-2222-2222-2222-222222222222');
    raise exception 'FAIL: 다른 회원 ID로 실행됨';
  exception when sqlstate '22023' then null; end;
  assert test_snap.others_same(), '다른 회원 기록 그대로';
end $$;

-- 5. 처리 도중 실패: 관심 대학 삭제 단계에서 강제로 오류 → 전부 취소되는지
reset role;
create function test_snap.fail_on_delete() returns trigger language plpgsql as $$
begin raise exception 'test: forced failure'; end $$;
create trigger test_fail before delete on public.edu_favorites for each row execute function test_snap.fail_on_delete();
set role authenticated;
do $$ begin
  begin perform public.delete_my_account('탈퇴'); raise exception 'FAIL: 강제 오류인데 성공함';
  exception when raise_exception then
    if sqlerrm <> 'test: forced failure' then raise; end if;
  end;
  assert test_snap.a_rows() = 8, '중간 실패 후 A 기록 전부 그대로 (부분 삭제 없음)';
  assert test_snap.others_same(), '중간 실패 후 다른 회원·공개 자료 그대로';
end $$;
reset role;
drop trigger test_fail on public.edu_favorites;

-- 6. A 탈퇴 성공
set role authenticated;
do $$
declare r jsonb;
begin
  r := public.delete_my_account('탈퇴');
  assert r = '{"status":"deleted","deleted":{"profiles":1,"exams":2,"scores":3,"favorites":1}}'::jsonb,
    '성공 응답: ' || r::text;
  assert test_snap.a_rows() = 0, 'A의 계정·프로필·시험·성적·관심 대학 모두 삭제';
  assert test_snap.others_same(), '다른 회원·공개 입시자료·브리핑 그대로';
end $$;

-- 7. 같은 토큰으로 재요청 → already_deleted, 변화 없음. 옛 토큰으로 기록 재생성 불가
do $$
declare r jsonb;
begin
  r := public.delete_my_account('탈퇴');
  assert r = '{"status":"already_deleted"}'::jsonb, '재요청 응답: ' || r::text;
  assert test_snap.others_same(), '재요청 후 다른 기록 그대로';
  begin
    insert into public.edu_exams(user_id, exam_date, provider, title, admission_year)
      values (auth.uid(), '2026-12-20', '기타', '탈퇴 후 등록', 2028);
    raise exception 'FAIL: 탈퇴한 계정 토큰으로 기록이 생성됨';
  exception when foreign_key_violation then null; end;
  assert test_snap.a_rows() = 0, '탈퇴 후 A 기록 0 유지';
end $$;

-- 8. 기록이 없는 회원 C 탈퇴
select set_config('request.jwt.claims', jsonb_build_object('sub','33333333-3333-3333-3333-333333333333', 'role','authenticated',
   'session_id','33333333-0000-0000-0000-000000000001', 'amr',jsonb_build_array(jsonb_build_object('method','password',
   'timestamp',floor(extract(epoch from statement_timestamp())))))::text,false);
do $$
declare r jsonb;
begin
  r := public.delete_my_account('탈퇴');
  assert r = '{"status":"deleted","deleted":{"profiles":0,"exams":0,"scores":0,"favorites":0}}'::jsonb, 'C 응답: ' || r::text;
end $$;

-- 9. 남은 행 확인 장치: cascade 없는 user_id 테이블이 생기면 B 탈퇴 전체 취소
reset role;
create table public.edu_test_extra(user_id uuid not null);
insert into public.edu_test_extra values ('22222222-2222-2222-2222-222222222222');
set role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub','22222222-2222-2222-2222-222222222222', 'role','authenticated',
   'session_id','22222222-0000-0000-0000-000000000001', 'amr',jsonb_build_array(jsonb_build_object('method','password',
   'timestamp',floor(extract(epoch from statement_timestamp())))))::text,false);
do $$ begin
  begin perform public.delete_my_account('탈퇴'); raise exception 'FAIL: 남은 행이 있는데 탈퇴 완료';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'residual_rows' then raise; end if;
  end;
end $$;
reset role;
do $$ begin
  assert (select count(*) from auth.users where id = '22222222-2222-2222-2222-222222222222') = 1, 'B 계정 유지';
  assert (select count(*) from public.edu_scores where user_id = '22222222-2222-2222-2222-222222222222') = 1, 'B 성적 유지';
end $$;
drop table public.edu_test_extra;
select 'account deletion tests: PASS' as result;
