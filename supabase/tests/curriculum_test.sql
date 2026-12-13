-- 2028학년도 통합형 수능 체제(curriculum) 검증 (테스트 DB 전용). 실패하면 예외로 멈춘다.
-- 빈 DB + 모든 마이그레이션 적용 후 실행. 가상 계정: A, B, 관리자 M
\set ON_ERROR_STOP on
insert into auth.users(id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.invalid'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.invalid'),
  ('99999999-9999-9999-9999-999999999999', 'm@test.invalid');
insert into public.edu_admins(user_id) values ('99999999-9999-9999-9999-999999999999');

-- 1. A: 선택형·통합형 시험 공존 ------------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$
declare s uuid; i uuid; v uuid;
begin
  -- curriculum 을 보내지 않으면 선택형 (현재 화면 호환)
  insert into public.edu_exams(user_id, exam_date, provider, title, admission_year)
    values (auth.uid(), '2026-11-20', '전국연합학력평가', '11월 학력평가', 2028) returning id into s;
  assert (select curriculum from public.edu_exams where id = s) = 'selective', '기본값 선택형';
  -- 같은 2028학년도 지원이라도 통합형 시험을 따로 등록
  insert into public.edu_exams(user_id, curriculum, exam_date, provider, title, admission_year)
    values (auth.uid(), 'integrated', '2027-03-25', '전국연합학력평가', '3월 학력평가', 2028) returning id into i;
  begin insert into public.edu_exams(user_id, curriculum, exam_date, provider, title, admission_year)
          values (auth.uid(), 'mixed', '2027-04-01', '기관', '시험', 2028);
    raise exception 'FAIL: 잘못된 체제';
  exception when check_violation then null; end;

  -- 선택형: 기존 과목·선택과목 그대로
  insert into public.edu_scores(exam_id, user_id, subject, standard_score, percentile, grade, elective) values
    (s, auth.uid(), '국어', 120, 85, 3, '언어와 매체'),
    (s, auth.uid(), '탐구 1', 66, 93.5, 2, '생활과 윤리'),
    (s, auth.uid(), '영어', null, null, 2, null);
  assert (select count(*) from public.edu_scores where exam_id = s and curriculum = 'selective') = 3, '선택형 성적 3';
  begin insert into public.edu_scores(exam_id, user_id, subject, grade) values (s, auth.uid(), '통합사회', 2);
    raise exception 'FAIL: 선택형에 통합사회';
  exception when check_violation then null; end;

  -- 통합형: 서버가 curriculum 을 시험에서 채움
  insert into public.edu_scores(exam_id, user_id, subject, raw_score, standard_score, percentile, grade, elective) values
    (i, auth.uid(), '국어', 0, 118, 80, 3, null),
    (i, auth.uid(), '수학', null, 125, 90, 2, null),
    (i, auth.uid(), '영어', 85, null, null, 2, null),
    (i, auth.uid(), '한국사', null, null, null, 1, null),
    (i, auth.uid(), '통합사회', 45, 65, 92, 2, null),
    (i, auth.uid(), '통합과학', null, 60, 81, 3, null),
    (i, auth.uid(), '제2외국어·한문', null, null, null, 4, '일본어Ⅰ');
  assert (select count(*) from public.edu_scores where exam_id = i and curriculum = 'integrated') = 7, '통합형 성적 7';
  assert (select raw_score from public.edu_scores where exam_id = i and subject = '국어') = 0, '원점수 0 보존';
  assert (select raw_score from public.edu_scores where exam_id = i and subject = '수학') is null, '원점수 미입력 null';
  -- 직업탐구 (같은 시험의 통합사회·통합과학과 동시 저장 불가 → 별도 시험. 차단 검증은 vocational_test.sql)
  insert into public.edu_exams(user_id, curriculum, exam_date, provider, title, admission_year)
    values (auth.uid(), 'integrated', '2027-06-04', '한국교육과정평가원', '6월 모의평가', 2028) returning id into v;
  insert into public.edu_scores(exam_id, user_id, subject, standard_score, percentile, grade)
    values (v, auth.uid(), '성공적인 직업생활', 62, 88, 2);

  -- 통합형 검증
  begin insert into public.edu_scores(exam_id, user_id, subject, grade) values (i, auth.uid(), '탐구 1', 2);
    raise exception 'FAIL: 통합형에 탐구 1';
  exception when check_violation then null; end;
  begin update public.edu_scores set elective = '미적분' where exam_id = i and subject = '수학';
    raise exception 'FAIL: 통합형 수학 선택과목';
  exception when check_violation then null; end;
  begin update public.edu_scores set elective = '화법과 작문' where exam_id = i and subject = '국어';
    raise exception 'FAIL: 통합형 국어 선택과목';
  exception when check_violation then null; end;
  begin update public.edu_scores set elective = '사회문화' where exam_id = i and subject = '통합사회';
    raise exception 'FAIL: 통합사회 선택과목';
  exception when check_violation then null; end;
  begin update public.edu_scores set percentile = 90 where exam_id = i and subject = '영어';
    raise exception 'FAIL: 통합형 영어 백분위';
  exception when check_violation then null; end;
  begin update public.edu_scores set standard_score = 60 where exam_id = i and subject = '제2외국어·한문';
    raise exception 'FAIL: 통합형 제2외국어 표준점수';
  exception when check_violation then null; end;
  begin update public.edu_scores set grade = 10 where exam_id = i and subject = '국어';
    raise exception 'FAIL: 9등급 범위';
  exception when check_violation then null; end;
  -- 화면이 시험과 다른 체제를 보내면 거부
  begin insert into public.edu_scores(exam_id, user_id, curriculum, subject, grade) values (s, auth.uid(), 'integrated', '수학', 2);
    raise exception 'FAIL: 체제 불일치';
  exception when foreign_key_violation then null; end;
  -- 기존 화면 저장 방식 (upsert on exam_id,subject) 그대로 동작
  insert into public.edu_scores(exam_id, user_id, subject, grade) values (i, auth.uid(), '통합과학', 2)
    on conflict (exam_id, subject) do update set grade = excluded.grade;
  assert (select grade from public.edu_scores where exam_id = i and subject = '통합과학') = 2
     and (select percentile from public.edu_scores where exam_id = i and subject = '통합과학') = 81, 'upsert 수정';

  -- 시험 체제 변경: 맞지 않는 성적이 있으면 거부, 아무것도 바뀌지 않음
  begin update public.edu_exams set curriculum = 'integrated' where id = s;
    raise exception 'FAIL: 탐구 1 이 있는 시험을 통합형으로 변경';
  exception when check_violation then null; end;
  assert (select curriculum from public.edu_exams where id = s) = 'selective'
     and (select count(*) from public.edu_scores where exam_id = s and curriculum = 'selective') = 3, '변경 거부 시 그대로';
  -- 맞지 않는 성적을 지우고 변경하면 성적 체제도 함께 바뀜
  delete from public.edu_scores where exam_id = s and subject = '탐구 1';
  update public.edu_scores set elective = null where exam_id = s and subject = '국어';
  update public.edu_exams set curriculum = 'integrated' where id = s;
  assert (select count(*) from public.edu_scores where exam_id = s and curriculum = 'integrated') = 2, '성적 체제 연동';
  update public.edu_exams set curriculum = 'selective' where id = s;
  -- 시험 정보 수정(체제 외)은 성적 유지
  update public.edu_exams set title = '3월 학력평가(수정)' where id = i;
  assert (select count(*) from public.edu_scores where exam_id = i) = 7, '시험 수정 후 성적 유지';
end $$;

-- 2. 목표: 체제별 분리 --------------------------------------------------------------
do $$ begin
  insert into public.edu_score_goals(user_id, subject, metric, provider, target)
    values (auth.uid(), '국어', 'percentile', '', 90);
  insert into public.edu_score_goals(user_id, curriculum, subject, metric, provider, target) values
    (auth.uid(), 'integrated', '국어', 'percentile', '', 95),
    (auth.uid(), 'integrated', '통합사회', 'grade', '', 1),
    (auth.uid(), 'integrated', '영어', 'grade', '', 1);
  assert (select target from public.edu_score_goals where curriculum = 'selective' and subject = '국어') = 90
     and (select target from public.edu_score_goals where curriculum = 'integrated' and subject = '국어') = 95,
    '같은 과목·지표 목표를 체제별로 따로 저장';
  insert into public.edu_score_goals(user_id, curriculum, subject, metric, provider, target)
    values (auth.uid(), 'integrated', '국어', 'percentile', '', 97)
    on conflict (user_id, curriculum, subject, metric, provider) do update set target = excluded.target;
  assert (select target from public.edu_score_goals where curriculum = 'integrated' and subject = '국어') = 97
     and (select target from public.edu_score_goals where curriculum = 'selective' and subject = '국어') = 90, '체제별 upsert';
  begin insert into public.edu_score_goals(user_id, curriculum, subject, metric, provider, target)
          values (auth.uid(), 'integrated', '영어', 'percentile', '', 90);
    raise exception 'FAIL: 통합형 영어 백분위 목표';
  exception when check_violation then null; end;
  begin insert into public.edu_score_goals(user_id, curriculum, subject, metric, provider, target)
          values (auth.uid(), 'integrated', '탐구 1', 'grade', '', 1);
    raise exception 'FAIL: 통합형 탐구 1 목표';
  exception when check_violation then null; end;
  begin insert into public.edu_score_goals(user_id, subject, metric, provider, target)
          values (auth.uid(), '통합과학', 'grade', '', 1);
    raise exception 'FAIL: 선택형 통합과학 목표';
  exception when check_violation then null; end;
end $$;

-- 3. 계정 간 격리 ---------------------------------------------------------------------
set request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
do $$
declare a_exam uuid := (select id from public.edu_exams limit 1);
begin
  assert a_exam is null, 'B 는 A 시험을 볼 수 없음';
  assert (select count(*) from public.edu_scores) = 0 and (select count(*) from public.edu_score_goals) = 0, 'B 조회 0';
  begin
    insert into public.edu_scores(exam_id, user_id, subject, grade)
      values ((select '00000000-0000-0000-0000-000000000000'::uuid), auth.uid(), '국어', 1);
    raise exception 'FAIL: 없는 시험에 성적';
  exception when foreign_key_violation then null; end;
  update public.edu_exams set curriculum = 'integrated';
  update public.edu_score_goals set target = 1;
  delete from public.edu_scores;
end $$;
reset role;
do $$
declare v_exam uuid := (select id from public.edu_exams where curriculum = 'integrated' and title like '3월%');
begin
  -- B 가 A 시험 id 로 성적 대리 저장 시도
  set local role authenticated;
  perform set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
  begin insert into public.edu_scores(exam_id, user_id, subject, grade) values (v_exam, auth.uid(), '통합사회', 1);
    raise exception 'FAIL: B 가 A 시험에 성적';
  exception when foreign_key_violation then null; end;
  begin insert into public.edu_scores(exam_id, user_id, subject, grade)
          values (v_exam, '11111111-1111-1111-1111-111111111111', '통합사회', 1);
    raise exception 'FAIL: B 가 A 이름으로 성적';
  exception when insufficient_privilege then null; end;
  reset role;
end $$;
do $$ begin
  assert (select count(*) from public.edu_scores) = 10 and (select count(*) from public.edu_score_goals) = 4
     and (select count(*) from public.edu_exams where curriculum = 'integrated') = 2, 'A 기록 그대로';
end $$;

-- 4. 관리자: 휴지통·복원 시 체제 보존, 수정 RPC -----------------------------------------
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$
declare i uuid := (select id from public.edu_exams where curriculum = 'integrated' and title like '3월%');
        s uuid := (select id from public.edu_exams where curriculum = 'selective');
        g uuid := (select id from public.edu_score_goals where curriculum = 'integrated' and subject = '통합사회');
        t uuid; r jsonb;
begin
  r := public.edu_admin_list_records('exams', false, 20, 0);
  assert (select count(*) from jsonb_array_elements(r->'records') x where x->'values'->>'curriculum' = 'integrated') = 2,
    '목록 values 에 curriculum';
  perform public.edu_admin_record_action('exams', jsonb_build_object('id', i), 'trash');
  select trash_id into t from public.edu_exams_trash where id = i;
  assert (select curriculum from public.edu_exams_trash where trash_id = t) = 'integrated', '휴지통 체제 보존';
  perform public.edu_admin_record_action('exams', jsonb_build_object('trash_id', t), 'restore');
  assert (select curriculum from public.edu_exams where id = i) = 'integrated'
     and (select count(*) from public.edu_scores where exam_id = i and curriculum = 'integrated') = 7, '복원 후 체제·성적';
  perform public.edu_admin_record_action('goals', jsonb_build_object('id', g), 'trash');
  select trash_id into t from public.edu_score_goals_trash;
  perform public.edu_admin_record_action('goals', jsonb_build_object('trash_id', t), 'restore');
  assert (select curriculum from public.edu_score_goals where id = g) = 'integrated', '목표 복원 체제';
  -- 관리자 체제 변경: 맞지 않으면 23514, 맞으면 변경
  begin perform public.edu_admin_update_record('exams', jsonb_build_object('id', i), '{"curriculum":"selective"}');
    raise exception 'FAIL: 통합사회 있는 시험을 선택형으로';
  exception when check_violation then null; end;
  r := public.edu_admin_update_record('exams', jsonb_build_object('id', s), '{"curriculum":"integrated"}');
  assert r->'values'->>'curriculum' = 'integrated', '관리자 체제 변경';
  begin perform public.edu_admin_update_record('scores', jsonb_build_object('exam_id', i, 'subject', '영어'), '{"percentile":90}');
    raise exception 'FAIL: 관리자 통합형 영어 백분위';
  exception when check_violation then null; end;
end $$;

-- 5. 탈퇴: 체제와 관계없이 모두 삭제 -----------------------------------------------------
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
do $$ begin
  assert not exists (select 1 from public.edu_exams) and not exists (select 1 from public.edu_scores)
     and not exists (select 1 from public.edu_score_goals), '탈퇴 시 삭제';
end $$;

select 'curriculum test: PASS';
