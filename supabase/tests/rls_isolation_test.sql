-- 기준선 적용 후 계정 간 격리 검증 (테스트 DB 전용). 실패하면 예외로 멈춘다.
-- 가상 사용자: A = 1111..., B = 2222...
\set ON_ERROR_STOP on
insert into auth.users(id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.invalid'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.invalid');
insert into public.edu_briefings(week_start, title, body, published) values
  ('2026-12-07', '게시된 브리핑', '본문', true),
  ('2026-12-14', '검토 중 브리핑', '본문', false);

create temp table t_ids(name text primary key, id uuid);
grant all on t_ids to authenticated, anon;

-- [A] 본인 기록 저장: 프로필, 같은 달 시험 2건, 원점수 0, 영어 등급만
set role authenticated;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
insert into public.edu_profiles(user_id, display_name) values (auth.uid(), '학생A');
with x as (insert into public.edu_exams(user_id, exam_date, provider, title, admission_year, round_no)
  values (auth.uid(), '2026-12-03', '전국연합학력평가', '12월 학력평가', 2028, 1) returning id)
insert into t_ids select 'a_exam1', id from x;
with x as (insert into public.edu_exams(user_id, exam_date, provider, title, admission_year, round_no)
  values (auth.uid(), '2026-12-17', '대성 더 프리미엄', '12월 모의고사', 2028, 1) returning id)
insert into t_ids select 'a_exam2', id from x;
insert into public.edu_scores(exam_id, user_id, subject, raw_score)
  select id, auth.uid(), '국어', 0 from t_ids where name = 'a_exam1';
insert into public.edu_scores(exam_id, user_id, subject, grade)
  select id, auth.uid(), '영어', 2 from t_ids where name = 'a_exam1';
do $$ begin
  assert (select count(*) from public.edu_exams) = 2, 'A: 같은 달 시험 2건 저장';
  assert (select raw_score from public.edu_scores where subject = '국어') = 0, 'A: 원점수 0 보존';
  assert (select standard_score is null and percentile is null and grade is null
          from public.edu_scores where subject = '국어'), 'A: 미입력 항목은 null';
  assert (select raw_score is null and grade = 2 from public.edu_scores where subject = '영어'), 'A: 영어 등급만 저장';
  assert (select count(*) from public.edu_briefings) = 1, 'A: 게시된 브리핑만 조회';
end $$;

-- [B] A의 기록 조회·수정·삭제·대리 삽입 차단
set request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
do $$
declare n int; a_exam uuid := (select id from t_ids where name = 'a_exam1');
begin
  assert (select count(*) from public.edu_profiles) = 0, 'B: A 프로필 안 보임';
  assert (select count(*) from public.edu_exams) = 0, 'B: A 시험 안 보임';
  assert (select count(*) from public.edu_scores) = 0, 'B: A 성적 안 보임';
  update public.edu_scores set raw_score = 99; get diagnostics n = row_count; assert n = 0, 'B: A 성적 수정 불가';
  update public.edu_exams set title = 'x';    get diagnostics n = row_count; assert n = 0, 'B: A 시험 수정 불가';
  delete from public.edu_scores;               get diagnostics n = row_count; assert n = 0, 'B: A 성적 삭제 불가';
  delete from public.edu_exams;                get diagnostics n = row_count; assert n = 0, 'B: A 시험 삭제 불가';
  begin
    insert into public.edu_exams(user_id, exam_date, provider, title, admission_year)
      values ('11111111-1111-1111-1111-111111111111', '2026-12-20', '기타', '대리 등록', 2028);
    raise exception 'FAIL: B가 A 명의로 시험을 등록함';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.edu_scores(exam_id, user_id, subject, raw_score) values (a_exam, auth.uid(), '수학', 50);
    raise exception 'FAIL: B가 A의 시험에 성적을 연결함';
  exception when foreign_key_violation then null; end;
  begin
    insert into public.edu_briefings(week_start, title, body, published) values ('2026-12-21', 't', 'b', true);
    raise exception 'FAIL: 일반 회원이 브리핑을 게시함';
  exception when insufficient_privilege then null; end;
end $$;

-- [익명] 개인 기록 접근 불가, 게시된 공개 자료만 조회
reset request.jwt.claims;
set role anon;
do $$ begin
  begin perform 1 from public.edu_scores; raise exception 'FAIL: 익명이 성적 테이블을 읽음';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.edu_exams; raise exception 'FAIL: 익명이 시험 테이블을 읽음';
  exception when insufficient_privilege then null; end;
  assert (select count(*) from public.edu_briefings) = 1, '익명: 게시된 브리핑만 조회';
end $$;

-- [A 다시] B의 시도 후에도 A 기록이 그대로인지
set role authenticated;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$ begin
  assert (select count(*) from public.edu_exams) = 2, 'A: 시험 2건 유지';
  assert (select raw_score from public.edu_scores where subject = '국어') = 0, 'A: 성적 변경 없음';
end $$;
reset role;
select 'RLS isolation tests: PASS' as result;
