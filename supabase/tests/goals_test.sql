-- 다음 시험 목표(edu_score_goals) 검증 (테스트 DB 전용). 실패하면 예외로 멈춘다.
-- 빈 DB + 모든 마이그레이션 적용 후 실행. 가상 계정: A, B
\set ON_ERROR_STOP on
insert into auth.users(id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.invalid'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.invalid');
insert into auth.sessions(id, user_id) values
  ('11111111-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111');

-- 1. A: 저장·조회·수정·삭제
set role authenticated;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$
declare r record;
begin
  -- 같은 과목·지표에 전체 기관('')과 특정 기관 목표를 각각 저장
  insert into public.edu_score_goals(user_id, subject, metric, provider, target) values
    (auth.uid(), '국어', 'percentile', '', 90),
    (auth.uid(), '국어', 'percentile', '대성 더 프리미엄', 85),
    (auth.uid(), '영어', 'grade', '', 1),
    (auth.uid(), '수학', 'raw_score', '', 0);
  assert (select count(*) from public.edu_score_goals) = 4, 'A: 목표 4건 저장';
  assert (select target from public.edu_score_goals where subject = '국어' and provider = '') = 90, '전체 기관 목표';
  assert (select target from public.edu_score_goals where subject = '국어' and provider = '대성 더 프리미엄') = 85, '특정 기관 목표';
  -- 0 과 미입력 구분
  assert (select target from public.edu_score_goals where subject = '수학' and metric = 'raw_score') = 0, '목표 0 저장';
  assert not exists (select 1 from public.edu_score_goals where subject = '수학' and metric = 'percentile'), '미입력은 행 없음';

  -- 같은 조합 중복 거부, 화면용 upsert 로 수정
  begin insert into public.edu_score_goals(user_id, subject, metric, provider, target)
          values (auth.uid(), '국어', 'percentile', '', 70);
    raise exception 'FAIL: 같은 조합 중복 저장';
  exception when unique_violation then null; end;
  insert into public.edu_score_goals(user_id, subject, metric, provider, target)
    values (auth.uid(), '국어', 'percentile', '', 95)
    on conflict (user_id, curriculum, subject, metric, provider) do update set target = excluded.target;
  select * into r from public.edu_score_goals where subject = '국어' and provider = '';
  assert r.target = 95, 'upsert 수정';
  -- 수정 시각은 서버가 정한다 (화면이 보낸 값은 무시)
  update public.edu_score_goals set updated_at = '2000-01-01' where subject = '국어' and provider = '';
  assert (select updated_at from public.edu_score_goals where subject = '국어' and provider = '') > '2001-01-01',
    '수정 시각 서버 갱신';
  assert (select target from public.edu_score_goals where subject = '국어' and provider = '대성 더 프리미엄') = 85,
    '전체 기관 수정이 특정 기관 목표에 영향 없음';

  -- 삭제 (목표 지우기 = 미입력)
  delete from public.edu_score_goals where subject = '국어' and provider = '대성 더 프리미엄';
  assert (select count(*) from public.edu_score_goals) = 3, '삭제';

  -- 범위·형식
  begin insert into public.edu_score_goals(user_id, subject, metric, target) values (auth.uid(), '탐구 1', 'percentile', 100.01);
    raise exception 'FAIL: 백분위 100 초과'; exception when check_violation then null; end;
  begin insert into public.edu_score_goals(user_id, subject, metric, target) values (auth.uid(), '탐구 1', 'percentile', -1);
    raise exception 'FAIL: 음수'; exception when check_violation then null; end;
  begin insert into public.edu_score_goals(user_id, subject, metric, target) values (auth.uid(), '탐구 1', 'grade', 0);
    raise exception 'FAIL: 등급 0'; exception when check_violation then null; end;
  begin insert into public.edu_score_goals(user_id, subject, metric, target) values (auth.uid(), '탐구 1', 'grade', 10);
    raise exception 'FAIL: 등급 10'; exception when check_violation then null; end;
  begin insert into public.edu_score_goals(user_id, subject, metric, target) values (auth.uid(), '탐구 1', 'grade', 2.5);
    raise exception 'FAIL: 등급 소수'; exception when check_violation then null; end;
  begin insert into public.edu_score_goals(user_id, subject, metric, target) values (auth.uid(), '탐구 1', 'rank', 1);
    raise exception 'FAIL: 없는 지표'; exception when check_violation then null; end;
  begin insert into public.edu_score_goals(user_id, subject, metric, provider, target) values (auth.uid(), '탐구 1', 'grade', ' 종로학원', 2);
    raise exception 'FAIL: 기관명 앞 공백'; exception when check_violation then null; end;
  begin insert into public.edu_score_goals(user_id, subject, metric, target) values (auth.uid(), '탐구 1', 'grade', null);
    raise exception 'FAIL: 목표 null'; exception when not_null_violation then null; end;
  insert into public.edu_score_goals(user_id, subject, metric, target) values
    (auth.uid(), '탐구 1', 'percentile', 100), (auth.uid(), '탐구 1', 'grade', 9),
    (auth.uid(), '탐구 2', 'grade', 1), (auth.uid(), '탐구 2', 'standard_score', 65.5);
  assert (select count(*) from public.edu_score_goals) = 7, '경계값 저장 (백분위 100, 등급 1·9, 소수 표준점수)';
end $$;

-- 2. B: A의 목표 조회·수정·삭제·대리 저장 불가, 자기 목표는 독립
set request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
do $$
declare n int;
begin
  assert (select count(*) from public.edu_score_goals) = 0, 'B: A 목표 안 보임';
  update public.edu_score_goals set target = 1; get diagnostics n = row_count; assert n = 0, 'B: A 목표 수정 불가';
  delete from public.edu_score_goals;           get diagnostics n = row_count; assert n = 0, 'B: A 목표 삭제 불가';
  begin insert into public.edu_score_goals(user_id, subject, metric, target)
          values ('11111111-1111-1111-1111-111111111111', '국어', 'grade', 1);
    raise exception 'FAIL: B가 A 명의로 목표 저장';
  exception when insufficient_privilege then null; end;
  -- 같은 조합이어도 계정이 다르면 따로 저장
  insert into public.edu_score_goals(user_id, subject, metric, provider, target) values (auth.uid(), '국어', 'percentile', '', 50);
  begin update public.edu_score_goals set user_id = '11111111-1111-1111-1111-111111111111';
    raise exception 'FAIL: B가 목표 소유자를 A로 변경';
  exception when insufficient_privilege then null; end;
end $$;

-- 3. 익명: 접근 불가
reset request.jwt.claims;
set role anon;
do $$ begin
  begin perform 1 from public.edu_score_goals; raise exception 'FAIL: 익명이 목표를 읽음';
  exception when insufficient_privilege then null; end;
end $$;

reset role;
do $$ begin
  assert (select count(*) from public.edu_score_goals where user_id = '11111111-1111-1111-1111-111111111111') = 7, 'A 목표 7건 유지';
  assert (select target from public.edu_score_goals where user_id = '11111111-1111-1111-1111-111111111111'
          and subject = '국어' and provider = '') = 95, 'A 목표 값 변조 없음';
end $$;

-- 4. 회원 탈퇴: A 목표 삭제, B 목표 유지
set role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub','11111111-1111-1111-1111-111111111111', 'role','authenticated',
   'session_id','11111111-0000-0000-0000-000000000001', 'amr',jsonb_build_array(jsonb_build_object('method','password',
   'timestamp',floor(extract(epoch from statement_timestamp())))))::text, false);
do $$
declare r jsonb;
begin
  r := public.delete_my_account('탈퇴');
  assert r->>'status' = 'deleted', '탈퇴 응답: ' || r::text;
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.edu_score_goals where user_id = '11111111-1111-1111-1111-111111111111') = 0, '탈퇴: A 목표 삭제';
  assert (select count(*) from public.edu_score_goals where user_id = '22222222-2222-2222-2222-222222222222') = 1, '탈퇴: B 목표 유지';
end $$;
select 'score goals tests: PASS' as result;
