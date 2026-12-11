-- elective 마이그레이션 검증 (테스트 DB 전용). 실패하면 예외로 멈춘다.
-- 순서: seed_legacy_scores.sql → 20261211120000_edu_scores_elective.sql → 이 파일
\set ON_ERROR_STOP on

-- 1. 기존 성적 보존 (관리자 권한으로 전체 비교)
do $$ begin
  assert (select count(*) from public.edu_scores) = (select count(*) from test_snap.scores_before),
    '보존: 행 수 동일';
  assert not exists (
    (select exam_id, user_id, subject, raw_score, standard_score, percentile, grade from public.edu_scores
     except select exam_id, user_id, subject, raw_score, standard_score, percentile, grade from test_snap.scores_before)
    union all
    (select exam_id, user_id, subject, raw_score, standard_score, percentile, grade from test_snap.scores_before
     except select exam_id, user_id, subject, raw_score, standard_score, percentile, grade from public.edu_scores)),
    '보존: 기존 점수 값 동일';
  assert (select count(*) from public.edu_scores where elective is not null) = 0, '보존: 기존 행 elective = null';
  assert (select raw_score from public.edu_scores where subject = '국어') = 0, '보존: 원점수 0 유지';
  assert (select percentile from public.edu_scores where subject = '탐구 1'
          and user_id = '11111111-1111-1111-1111-111111111111') = 93.5, '보존: 소수 백분위 유지';
end $$;

-- 2. 학생 A: 선택과목 입력과 중복 차단
set role authenticated;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$
declare e1 uuid := 'aaaaaaaa-0000-0000-0000-000000000001'; e2 uuid := 'aaaaaaaa-0000-0000-0000-000000000002';
begin
  update public.edu_scores set elective = '생활과 윤리' where exam_id = e1 and subject = '탐구 1';
  update public.edu_scores set elective = '사회·문화'  where exam_id = e1 and subject = '탐구 2';
  assert (select elective from public.edu_scores where exam_id = e1 and subject = '탐구 1') = '생활과 윤리', 'A: 탐구 1 저장';
  assert (select grade from public.edu_scores where exam_id = e1 and subject = '탐구 1') = 2, 'A: 선택과목 저장 후 점수 유지';

  begin update public.edu_scores set elective = '생활과 윤리' where exam_id = e1 and subject = '탐구 2';
    raise exception 'FAIL: 같은 시험 탐구 1·2 같은 과목 허용';
  exception when unique_violation then null; end;
  begin update public.edu_scores set elective = '생활과윤리' where exam_id = e1 and subject = '탐구 2';
    raise exception 'FAIL: 띄어쓰기만 다른 같은 과목 허용';
  exception when unique_violation then null; end;
  -- 화면 코드와 같은 upsert 방식으로도 차단되는지
  begin insert into public.edu_scores(exam_id, user_id, subject, grade, elective)
          values (e1, auth.uid(), '탐구 2', 3, '생활과 윤리')
          on conflict (exam_id, subject) do update set elective = excluded.elective;
    raise exception 'FAIL: upsert로 중복 과목 허용';
  exception when unique_violation then null; end;
  assert (select elective from public.edu_scores where exam_id = e1 and subject = '탐구 2') = '사회·문화', 'A: 거부 후 기존 값 유지';

  -- 다른 시험에서는 같은 과목 가능
  insert into public.edu_scores(exam_id, user_id, subject, raw_score, elective) values (e2, auth.uid(), '탐구 1', 47, '생활과 윤리');
  -- 탐구 칸이 아닌 제2외국어·한문은 중복 규칙 대상 아님
  insert into public.edu_scores(exam_id, user_id, subject, grade, elective) values (e1, auth.uid(), '제2외국어·한문', 1, '일본어Ⅰ');

  -- 탐구 1·2 맞바꾸기는 한 칸을 먼저 비우는 2단계로 가능
  update public.edu_scores set elective = null where exam_id = e1 and subject = '탐구 2';
  update public.edu_scores set elective = '사회·문화' where exam_id = e1 and subject = '탐구 1';
  update public.edu_scores set elective = '생활과 윤리' where exam_id = e1 and subject = '탐구 2';
  assert (select elective from public.edu_scores where exam_id = e1 and subject = '탐구 2') = '생활과 윤리', 'A: 맞바꾸기';

  -- 형식 검사
  begin update public.edu_scores set elective = '영어' where exam_id = e1 and subject = '영어';
    raise exception 'FAIL: 영어에 선택과목 허용';
  exception when check_violation then null; end;
  begin update public.edu_scores set elective = ' 미적분' where exam_id = e2 and subject = '수학';
    raise exception 'FAIL: 앞 공백 허용';
  exception when check_violation then null; end;
  begin update public.edu_scores set elective = '' where exam_id = e2 and subject = '수학';
    raise exception 'FAIL: 빈 문자열 허용';
  exception when check_violation then null; end;
  begin update public.edu_scores set elective = repeat('가', 41) where exam_id = e2 and subject = '수학';
    raise exception 'FAIL: 41자 허용';
  exception when check_violation then null; end;
  update public.edu_scores set elective = '미적분' where exam_id = e2 and subject = '수학';
end $$;

-- 3. 학생 B: A의 선택과목을 보거나 바꿀 수 없고, 같은 과목명은 자기 시험에 저장 가능
set request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
do $$
declare n int; b1 uuid := 'bbbbbbbb-0000-0000-0000-000000000001';
begin
  assert (select count(*) from public.edu_scores) = 1, 'B: 본인 성적 1행만 보임';
  assert (select count(*) from public.edu_scores where elective = '생활과 윤리') = 0, 'B: A 선택과목 안 보임';
  update public.edu_scores set elective = '해킹' where user_id = '11111111-1111-1111-1111-111111111111';
  get diagnostics n = row_count; assert n = 0, 'B: A 선택과목 수정 불가';
  update public.edu_scores set elective = '생활과 윤리' where exam_id = b1 and subject = '탐구 1';
  get diagnostics n = row_count; assert n = 1, 'B: 본인 시험에는 같은 과목명 저장 (A와 무관)';
  begin insert into public.edu_scores(exam_id, user_id, subject, elective)
          values ('aaaaaaaa-0000-0000-0000-000000000002', auth.uid(), '탐구 2', '물리학Ⅰ');
    raise exception 'FAIL: B가 A 시험에 선택과목 행 추가';
  exception when foreign_key_violation then null; end;
end $$;

-- 4. 익명: 성적·선택과목 접근 불가
reset request.jwt.claims;
set role anon;
do $$ begin
  begin perform elective from public.edu_scores; raise exception 'FAIL: 익명이 선택과목을 읽음';
  exception when insufficient_privilege then null; end;
end $$;

-- 5. B의 시도 후 A 기록 확인
reset role;
do $$ begin
  assert (select elective from public.edu_scores where exam_id = 'aaaaaaaa-0000-0000-0000-000000000001'
          and subject = '탐구 1') = '사회·문화', 'A 선택과목 유지';
  assert (select count(*) from public.edu_scores where elective = '해킹') = 0, '변조 없음';
end $$;
select 'elective tests: PASS' as result;
