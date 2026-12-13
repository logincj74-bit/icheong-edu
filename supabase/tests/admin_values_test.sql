-- 관리자 목록 values 의 체제·과목·지표, 읽기 전용 칸 처리 검증 (테스트 DB 전용)
\set ON_ERROR_STOP on
insert into auth.users(id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.invalid'),
  ('99999999-9999-9999-9999-999999999999', 'm@test.invalid');
insert into public.edu_admins(user_id) values ('99999999-9999-9999-9999-999999999999');
insert into public.edu_exams(id, user_id, curriculum, exam_date, provider, title, admission_year) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'integrated', '2027-03-25', '전국연합학력평가', '3월 학력평가', 2028),
  ('aaaaaaaa-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'selective', '2026-11-20', '전국연합학력평가', '11월 학력평가', 2028);
insert into public.edu_scores(exam_id, user_id, subject, standard_score, percentile, grade, elective) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', '통합사회', 65, 92, 2, null),
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', '영어', null, null, 2, null),
  ('aaaaaaaa-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', '탐구 1', 66, 93.5, 2, '생활과 윤리');
insert into public.edu_score_goals(id, user_id, curriculum, subject, metric, provider, target) values
  ('cccccccc-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'integrated', '통합과학', 'percentile', '', 90),
  ('cccccccc-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'selective', '국어', 'grade', '대성 더 프리미엄', 2);

set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$
declare r jsonb; v jsonb;
begin
  r := public.edu_admin_list_records('scores', false, 20, 0);
  select x->'values' into v from jsonb_array_elements(r->'records') x where x->'key'->>'subject' = '통합사회';
  assert v->>'curriculum' = 'integrated' and v->>'subject' = '통합사회' and (v->>'percentile')::numeric = 92, '성적 values';
  select x->'values' into v from jsonb_array_elements(r->'records') x where x->'key'->>'subject' = '탐구 1';
  assert v->>'curriculum' = 'selective' and v->>'elective' = '생활과 윤리', '선택형 성적 values';
  r := public.edu_admin_list_records('goals', false, 20, 0);
  select x->'values' into v from jsonb_array_elements(r->'records') x where x->'key'->>'id' = 'cccccccc-0000-0000-0000-000000000001';
  assert v = '{"curriculum":"integrated","subject":"통합과학","metric":"percentile","provider":"","target":90}'::jsonb, '목표 values';
  assert jsonb_array_length(public.edu_admin_list_records('exams', false, 20, 0)->'records') = 2, '시험 목록 그대로';

  -- 목록 values 를 그대로(값만 바꿔) 돌려보내면 수정됨
  select x->'values' into v from jsonb_array_elements(public.edu_admin_list_records('scores', false, 20, 0)->'records') x
    where x->'key'->>'subject' = '통합사회';
  r := public.edu_admin_update_record('scores', '{"exam_id":"aaaaaaaa-0000-0000-0000-000000000001","subject":"통합사회"}',
         jsonb_set(v, '{grade}', '1'));
  assert (r->'values'->>'grade')::int = 1 and r->'values'->>'curriculum' = 'integrated', '그대로 돌려보내기';
  -- 읽기 전용 칸을 바꾸면 거부, 데이터 그대로
  begin perform public.edu_admin_update_record('scores', '{"exam_id":"aaaaaaaa-0000-0000-0000-000000000001","subject":"통합사회"}',
          '{"subject":"통합과학","grade":3}');
    raise exception 'FAIL: 과목 변경';
  exception when invalid_parameter_value then if sqlerrm <> 'readonly_field' then raise; end if; end;
  begin perform public.edu_admin_update_record('scores', '{"exam_id":"aaaaaaaa-0000-0000-0000-000000000001","subject":"영어"}',
          '{"curriculum":"selective"}');
    raise exception 'FAIL: 성적 체제 변경';
  exception when invalid_parameter_value then null; end;
  begin perform public.edu_admin_update_record('goals', '{"id":"cccccccc-0000-0000-0000-000000000002"}', '{"metric":"percentile","target":90}');
    raise exception 'FAIL: 지표 변경';
  exception when invalid_parameter_value then null; end;
  begin perform public.edu_admin_update_record('goals', '{"id":"cccccccc-0000-0000-0000-000000000002"}', '{"provider":"","target":1}');
    raise exception 'FAIL: 기관 변경';
  exception when invalid_parameter_value then null; end;
  -- 읽기 전용 칸만 보내도 목표 target 유지
  r := public.edu_admin_update_record('goals', '{"id":"cccccccc-0000-0000-0000-000000000002"}', '{"curriculum":"selective","metric":"grade"}');
  assert (r->'values'->>'target')::numeric = 2, 'target 유지';
  -- 체제별 제한은 그대로 (통합형 영어 백분위)
  begin perform public.edu_admin_update_record('scores', '{"exam_id":"aaaaaaaa-0000-0000-0000-000000000001","subject":"영어"}',
          '{"curriculum":"integrated","subject":"영어","percentile":90}');
    raise exception 'FAIL: 통합형 영어 백분위';
  exception when check_violation then null; end;
  -- 없는 기록
  begin perform public.edu_admin_update_record('scores', '{"exam_id":"aaaaaaaa-0000-0000-0000-000000000001","subject":"수학"}', '{"grade":1}');
    raise exception 'FAIL: 없는 기록';
  exception when no_data_found then null; end;
  -- 시험 체제 수정은 기존대로 허용
  r := public.edu_admin_update_record('exams', '{"id":"aaaaaaaa-0000-0000-0000-000000000002"}', '{"title":"11월 학력평가(수정)"}');
  assert r->'values'->>'curriculum' = 'selective', '시험 수정';
end $$;
-- 일반 회원 차단 유지
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$ begin
  begin perform public.edu_admin_list_records('scores', false, 20, 0); raise exception 'FAIL: 일반 회원';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  assert (select subject from public.edu_scores where exam_id = 'aaaaaaaa-0000-0000-0000-000000000001' and grade = 1) = '통합사회'
     and (select metric from public.edu_score_goals where id = 'cccccccc-0000-0000-0000-000000000002') = 'grade', '데이터 일관';
end $$;
select 'admin values test: PASS';
