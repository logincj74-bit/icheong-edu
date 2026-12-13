-- 원장 관리자 권한·휴지통·복원·영구삭제 검증 (테스트 DB 전용). 실패하면 예외로 멈춘다.
-- 빈 DB + 모든 마이그레이션 적용 후 실행. 가상 계정: 관리자 M, 학생 A, 학생 B
\set ON_ERROR_STOP on
insert into auth.users(id, email) values
  ('99999999-9999-9999-9999-999999999999', 'm@test.invalid'),
  ('11111111-1111-1111-1111-111111111111', 'a@test.invalid'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.invalid');
insert into auth.sessions(id, user_id) values
  ('11111111-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111');
-- 최초 원장 지정 (운영에서는 Work 가 SQL Editor 에서 UUID 로 1회)
insert into public.edu_admins(user_id, note) values ('99999999-9999-9999-9999-999999999999', 'test');

-- 테스트 데이터: A 시험 2건(성적 4과목·2과목), 목표 2건. B 시험 1건.
insert into public.edu_profiles(user_id, display_name) values ('11111111-1111-1111-1111-111111111111', '학생A');
insert into public.edu_exams(id, user_id, exam_date, provider, title, admission_year, round_no) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', '2026-11-20', '전국연합학력평가', '11월 학력평가', 2028, 1),
  ('aaaaaaaa-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', '2026-12-03', '대성 더 프리미엄', '12월 모의고사', 2028, 1),
  ('bbbbbbbb-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', '2026-12-03', '전국연합학력평가', '12월 학력평가', 2028, 1);
insert into public.edu_scores(exam_id, user_id, subject, raw_score, standard_score, percentile, grade, elective) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', '국어', 0, null, null, 5, null),
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', '영어', null, null, null, 2, null),
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', '탐구 1', 45, 66, 93.5, 2, '생활과 윤리'),
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', '탐구 2', 40, 60, 80, 3, '사회·문화'),
  ('aaaaaaaa-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', '국어', 80, 120, 85, 3, null),
  ('aaaaaaaa-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', '수학', 70, 115, 80, 3, null),
  ('bbbbbbbb-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', '국어', 90, 130, 95, 1, null);
insert into public.edu_score_goals(id, user_id, subject, metric, provider, target) values
  ('cccccccc-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', '국어', 'percentile', '', 90),
  ('cccccccc-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', '국어', 'percentile', '대성 더 프리미엄', 85);

-- 1. 익명·일반 회원 차단 ---------------------------------------------------------
set role anon;
set request.jwt.claims = '{"role":"anon"}';
do $$ begin
  begin perform public.edu_admin_context(); raise exception 'FAIL: 익명 context';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_admin_list_records('exams', false, 20, 0); raise exception 'FAIL: 익명 list';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_admin_record_action('exams', '{"id":"aaaaaaaa-0000-0000-0000-000000000001"}', 'trash');
    raise exception 'FAIL: 익명 action';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.edu_admins; raise exception 'FAIL: 익명 edu_admins';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set role authenticated;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","user_metadata":{"role":"admin","is_admin":true},"app_metadata":{"role":"admin"}}';
do $$ begin
  assert public.edu_admin_context() = '{"is_admin": false}'::jsonb, '일반 회원 context = false (메타데이터 무시)';
  begin perform public.edu_admin_list_records('exams', false, 20, 0); raise exception 'FAIL: 일반 회원 list';
  exception when insufficient_privilege then
    if sqlerrm <> 'admin_required' then raise; end if; end;
  begin perform public.edu_admin_record_action('exams', '{"id":"bbbbbbbb-0000-0000-0000-000000000001"}', 'trash');
    raise exception 'FAIL: 일반 회원 action';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_admin_update_record('goals', '{"id":"cccccccc-0000-0000-0000-000000000001"}', '{"target":1}');
    raise exception 'FAIL: 일반 회원 update';
  exception when insufficient_privilege then null; end;
  -- 스스로 관리자 등록·휴지통 직접 접근 불가
  begin insert into public.edu_admins(user_id) values (auth.uid()); raise exception 'FAIL: 자기 관리자 등록';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.edu_exams_trash; raise exception 'FAIL: 휴지통 직접 조회';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.edu_scores_trash; raise exception 'FAIL: 성적 휴지통 직접 조회';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.edu_score_goals_trash; raise exception 'FAIL: 목표 휴지통 직접 조회';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_is_admin(); raise exception 'FAIL: 내부 함수 직접 호출';
  exception when insufficient_privilege then null; end;
  -- 데이터는 그대로
  assert (select count(*) from public.edu_exams) = 2, 'A 본인 시험 2건 그대로';
end $$;
reset role;

-- 2. 관리자: context, 목록, 페이지 -------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$
declare r jsonb;
begin
  assert public.edu_admin_context() = '{"is_admin": true}'::jsonb, '관리자 context = true';
  -- 관리자도 일반 테이블 직접 조회는 RLS 로 본인 것만 (SELECT 범위를 넓히지 않음)
  assert (select count(*) from public.edu_exams) = 0, '관리자 직접 조회는 본인 행만';

  r := public.edu_admin_list_records('exams', false, 20, 0);
  assert jsonb_array_length(r->'records') = 3 and (r->>'has_more')::boolean = false, '시험 목록 3건';
  assert r->'records'->0->'key' ? 'id' and r->'records'->0->>'deleted_at' is null, '일반 기록 key/deleted_at';
  assert r->'records'->0->'values' ? 'admission_year', '수정용 values 포함';
  assert position('test.invalid' in r::text) = 0, '이메일 미노출';
  r := public.edu_admin_list_records('exams', false, 2, 0);
  assert jsonb_array_length(r->'records') = 2 and (r->>'has_more')::boolean, '페이지 1';
  r := public.edu_admin_list_records('exams', false, 2, 2);
  assert jsonb_array_length(r->'records') = 1 and not (r->>'has_more')::boolean, '페이지 2';
  r := public.edu_admin_list_records('scores', false, 500, -5);
  assert jsonb_array_length(r->'records') = 7, 'limit 20 이하로 제한, offset 음수 → 0';
  r := public.edu_admin_list_records('scores', false, 3, 0);
  assert jsonb_array_length(r->'records') = 3 and (r->>'has_more')::boolean, '성적 페이지';
  assert jsonb_array_length(public.edu_admin_list_records('goals', false, 20, 0)->'records') = 2, '목표 2건';
  assert jsonb_array_length(public.edu_admin_list_records('exams', true, 20, 0)->'records') = 0, '휴지통 비어 있음';
  begin perform public.edu_admin_list_records('users', false, 20, 0); raise exception 'FAIL: 잘못된 kind';
  exception when invalid_parameter_value then null; end;
  begin perform public.edu_admin_record_action('exams', '{"id":"aaaaaaaa-0000-0000-0000-000000000001"}', 'erase');
    raise exception 'FAIL: 잘못된 action';
  exception when invalid_parameter_value then null; end;
  begin perform public.edu_admin_record_action('exams', '{"id":"not-a-uuid"}', 'trash');
    raise exception 'FAIL: 잘못된 key';
  exception when invalid_parameter_value then null; end;
end $$;

-- 이후 관리자 단계는 휴지통 내부 상태를 확인하려고 테스트 소유자 권한으로 실행 (RPC 는 claims 의 sub 로 관리자 확인)
reset role;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';

-- 3. 개별 성적 휴지통 → 시험 휴지통 → 시험 복원 시 개별 성적은 살아나지 않음 -------------
do $$
declare r jsonb; t_exam uuid; t_score uuid;
begin
  -- 탐구 2 를 먼저 개별 휴지통으로
  assert public.edu_admin_record_action('scores', '{"exam_id":"aaaaaaaa-0000-0000-0000-000000000001","subject":"탐구 2"}', 'trash')
    = '{"status":"ok"}'::jsonb, '성적 휴지통';
  assert not exists (select 1 from public.edu_scores where exam_id = 'aaaaaaaa-0000-0000-0000-000000000001' and subject = '탐구 2'),
    '휴지통 성적은 일반 테이블에서 제외';
  -- 같은 성적 다시 휴지통 → P0002 (재시도)
  begin perform public.edu_admin_record_action('scores', '{"exam_id":"aaaaaaaa-0000-0000-0000-000000000001","subject":"탐구 2"}', 'trash');
    raise exception 'FAIL: 재시도';
  exception when no_data_found then null; end;
  -- 일반 목표 키로 영구삭제 → P0002 (휴지통 키만)
  begin perform public.edu_admin_record_action('exams', '{"trash_id":"aaaaaaaa-0000-0000-0000-000000000001"}', 'purge');
    raise exception 'FAIL: 일반 기록 영구삭제';
  exception when no_data_found then null; end;

  -- 시험 1 휴지통 → 남은 성적 3과목이 묶음으로 이동
  perform public.edu_admin_record_action('exams', '{"id":"aaaaaaaa-0000-0000-0000-000000000001"}', 'trash');
  assert not exists (select 1 from public.edu_exams where id = 'aaaaaaaa-0000-0000-0000-000000000001'), '시험 제외';
  assert not exists (select 1 from public.edu_scores where exam_id = 'aaaaaaaa-0000-0000-0000-000000000001'), '연결 성적 제외';
  select trash_id into t_exam from public.edu_exams_trash where id = 'aaaaaaaa-0000-0000-0000-000000000001';
  assert (select count(*) from public.edu_scores_trash where exam_trash_id = t_exam) = 3, '묶음 성적 3';
  assert (select count(*) from public.edu_scores_trash where exam_id = 'aaaaaaaa-0000-0000-0000-000000000001'
          and exam_trash_id is null) = 1, '개별 성적 1';
  assert (select deleted_by from public.edu_exams_trash where trash_id = t_exam) = auth.uid(), '삭제자 기록';

  r := public.edu_admin_list_records('exams', true, 20, 0);
  assert jsonb_array_length(r->'records') = 1 and r->'records'->0->'key' = jsonb_build_object('trash_id', t_exam)
     and r->'records'->0->>'deleted_at' is not null, '휴지통 목록 key = trash_id';
  assert jsonb_array_length(public.edu_admin_list_records('exams', false, 20, 0)->'records') = 2, '일반 목록에서 제외';
  assert jsonb_array_length(public.edu_admin_list_records('scores', true, 20, 0)->'records') = 4, '성적 휴지통 4';

  -- 개별 성적은 시험이 휴지통에 있는 동안 복원 불가
  select trash_id into t_score from public.edu_scores_trash where exam_trash_id is null;
  begin perform public.edu_admin_record_action('scores', jsonb_build_object('trash_id', t_score), 'restore');
    raise exception 'FAIL: 부모 없는 성적 복원';
  exception when no_data_found then
    if sqlerrm <> 'parent_exam_missing' then raise; end if; end;

  -- 시험 복원 → 묶음 3과목만 살아남, 0점과 elective 보존, 탐구 2는 휴지통에 남음
  perform public.edu_admin_record_action('exams', jsonb_build_object('trash_id', t_exam), 'restore');
  assert (select count(*) from public.edu_scores where exam_id = 'aaaaaaaa-0000-0000-0000-000000000001') = 3, '묶음만 복원';
  assert (select raw_score from public.edu_scores where exam_id = 'aaaaaaaa-0000-0000-0000-000000000001' and subject = '국어') = 0,
    '0점 보존';
  assert (select elective from public.edu_scores where exam_id = 'aaaaaaaa-0000-0000-0000-000000000001' and subject = '탐구 1')
    = '생활과 윤리', 'elective 보존';
  assert (select percentile from public.edu_scores where exam_id = 'aaaaaaaa-0000-0000-0000-000000000001' and subject = '탐구 1')
    = 93.5, '백분위 보존';
  assert not exists (select 1 from public.edu_exams_trash), '시험 휴지통 비움';
  assert (select count(*) from public.edu_scores_trash) = 1 and exists (select 1 from public.edu_scores_trash where trash_id = t_score),
    '개별 휴지통 성적은 그대로';
  -- 같은 휴지통 키로 다시 복원 → P0002
  begin perform public.edu_admin_record_action('exams', jsonb_build_object('trash_id', t_exam), 'restore');
    raise exception 'FAIL: 복원 재시도';
  exception when no_data_found then null; end;

  -- 이제 개별 성적 복원 가능
  perform public.edu_admin_record_action('scores', jsonb_build_object('trash_id', t_score), 'restore');
  assert (select count(*) from public.edu_scores where exam_id = 'aaaaaaaa-0000-0000-0000-000000000001') = 4, '개별 복원';
end $$;

-- 4. 충돌: 휴지통 중 같은 조합 재등록 → 복원 23505, 데이터 변화 없음 -------------------
do $$
declare t uuid; t2 uuid; tg uuid;
begin
  perform public.edu_admin_record_action('exams', '{"id":"aaaaaaaa-0000-0000-0000-000000000002"}', 'trash');
  select trash_id into t from public.edu_exams_trash where id = 'aaaaaaaa-0000-0000-0000-000000000002';
end $$;
-- 학생 A 가 같은 시행일·기관·시험명·회차를 다시 등록 (허용)
set role authenticated;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
insert into public.edu_exams(user_id, exam_date, provider, title, admission_year, round_no)
  values (auth.uid(), '2026-12-03', '대성 더 프리미엄', '12월 모의고사', 2028, 1);
reset role;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$
declare t uuid;
begin
  select trash_id into t from public.edu_exams_trash where id = 'aaaaaaaa-0000-0000-0000-000000000002';
  begin perform public.edu_admin_record_action('exams', jsonb_build_object('trash_id', t), 'restore');
    raise exception 'FAIL: 중복 조합 복원';
  exception when unique_violation then null; end;
  assert exists (select 1 from public.edu_exams_trash where trash_id = t), '충돌 시 휴지통 그대로';
  assert (select count(*) from public.edu_scores_trash where exam_trash_id = t) = 2, '충돌 시 묶음 성적 그대로';
  assert not exists (select 1 from public.edu_exams where id = 'aaaaaaaa-0000-0000-0000-000000000002'), '부분 복원 없음';

  -- 성적 복원 충돌: 개별 휴지통 후 같은 과목 재입력 → 23505
  perform public.edu_admin_record_action('scores', '{"exam_id":"aaaaaaaa-0000-0000-0000-000000000001","subject":"영어"}', 'trash');
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
insert into public.edu_scores(exam_id, user_id, subject, grade) values ('aaaaaaaa-0000-0000-0000-000000000001', auth.uid(), '영어', 1);
-- 목표 충돌: 휴지통 후 같은 조합 재저장
reset role;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
select public.edu_admin_record_action('goals', '{"id":"cccccccc-0000-0000-0000-000000000002"}', 'trash');
set role authenticated;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
insert into public.edu_score_goals(user_id, subject, metric, provider, target) values (auth.uid(), '국어', 'percentile', '대성 더 프리미엄', 70);
-- 학생 화면: 휴지통 기록은 보이지 않고 재등록한 것만 보임
do $$ begin
  assert (select count(*) from public.edu_score_goals) = 2, '학생 목표: 휴지통 제외';
  assert (select grade from public.edu_scores where subject = '영어') = 1, '학생 성적: 재입력값만';
end $$;
reset role;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$
declare t uuid;
begin
  select trash_id into t from public.edu_scores_trash where subject = '영어';
  begin perform public.edu_admin_record_action('scores', jsonb_build_object('trash_id', t), 'restore');
    raise exception 'FAIL: 성적 중복 복원';
  exception when unique_violation then null; end;
  assert (select grade from public.edu_scores where exam_id = 'aaaaaaaa-0000-0000-0000-000000000001' and subject = '영어') = 1,
    '자동 덮어쓰기 없음';
  select trash_id into t from public.edu_score_goals_trash;
  begin perform public.edu_admin_record_action('goals', jsonb_build_object('trash_id', t), 'restore');
    raise exception 'FAIL: 목표 중복 복원';
  exception when unique_violation then null; end;
  assert (select target from public.edu_score_goals where provider = '대성 더 프리미엄') = 70, '목표 자동 덮어쓰기 없음';
  -- 다른 기관 목표로 옮기지 않음
  assert (select count(*) from public.edu_score_goals) = 2, '목표 이동 없음';
  -- 휴지통 목표 영구삭제
  perform public.edu_admin_record_action('goals', jsonb_build_object('trash_id', t), 'purge');
  assert not exists (select 1 from public.edu_score_goals_trash), '목표 영구삭제';
  begin perform public.edu_admin_record_action('goals', jsonb_build_object('trash_id', t), 'purge');
    raise exception 'FAIL: 영구삭제 재시도';
  exception when no_data_found then null; end;
end $$;

-- 5. 영구삭제: 시험 영구삭제 시 묶음 성적과 복원 불가능해진 개별 성적도 삭제 ------------------
do $$
declare t uuid;
begin
  select trash_id into t from public.edu_exams_trash where id = 'aaaaaaaa-0000-0000-0000-000000000002';
  perform public.edu_admin_record_action('exams', jsonb_build_object('trash_id', t), 'purge');
  assert not exists (select 1 from public.edu_exams_trash), '시험 영구삭제';
  assert not exists (select 1 from public.edu_scores_trash where exam_id = 'aaaaaaaa-0000-0000-0000-000000000002'), '묶음 성적 삭제';
  assert (select count(*) from public.edu_scores_trash) = 1, '다른 시험의 개별 휴지통 성적(영어)은 유지';
end $$;

-- 6. 관리자 수정: exam_id 유지, 성적 유지, 범위·중복 오류 ---------------------------------
do $$
declare r jsonb;
begin
  r := public.edu_admin_update_record('exams', '{"id":"aaaaaaaa-0000-0000-0000-000000000001"}',
         '{"exam_date":"2026-11-21","provider":"  전국연합학력평가 ","title":"11월 학력평가(수정)","round_no":2}');
  assert r->>'status' = 'ok' and r->'values'->>'provider' = '전국연합학력평가', '수정 + trim';
  assert (select count(*) from public.edu_scores where exam_id = 'aaaaaaaa-0000-0000-0000-000000000001') = 4, '수정 후 성적 유지';
  assert (select admission_year from public.edu_exams where id = 'aaaaaaaa-0000-0000-0000-000000000001') = 2028, '보내지 않은 칸 유지';
  -- 중복 조합 (A 가 재등록한 12월 시험과 같게)
  begin perform public.edu_admin_update_record('exams', '{"id":"aaaaaaaa-0000-0000-0000-000000000001"}',
          '{"exam_date":"2026-12-03","provider":"대성 더 프리미엄","title":"12월 모의고사","round_no":1}');
    raise exception 'FAIL: 수정 중복';
  exception when unique_violation then null; end;
  begin perform public.edu_admin_update_record('exams', '{"id":"aaaaaaaa-0000-0000-0000-000000000001"}', '{"admission_year":2020}');
    raise exception 'FAIL: 학년도 범위';
  exception when check_violation then null; end;
  begin perform public.edu_admin_update_record('exams', '{"id":"aaaaaaaa-0000-0000-0000-000000000001"}', '{"user_id":"22222222-2222-2222-2222-222222222222"}');
    raise exception 'FAIL: 소유자 변경';
  exception when invalid_parameter_value then null; end;
  begin perform public.edu_admin_update_record('exams', '{"id":"aaaaaaaa-0000-0000-0000-000000000001"}', '{"exam_date":"내일"}');
    raise exception 'FAIL: 날짜 형식';
  exception when invalid_parameter_value then null; end;
  -- 성적: 0 과 빈값 구분, elective 빈 문자열 → null
  r := public.edu_admin_update_record('scores', '{"exam_id":"aaaaaaaa-0000-0000-0000-000000000001","subject":"탐구 1"}',
         '{"raw_score":0,"standard_score":null,"elective":"윤리와 사상"}');
  assert (select raw_score from public.edu_scores where exam_id = 'aaaaaaaa-0000-0000-0000-000000000001' and subject = '탐구 1') = 0
     and (select standard_score from public.edu_scores where exam_id = 'aaaaaaaa-0000-0000-0000-000000000001' and subject = '탐구 1') is null
     and (select percentile from public.edu_scores where exam_id = 'aaaaaaaa-0000-0000-0000-000000000001' and subject = '탐구 1') = 93.5,
    '성적 수정: 0 저장, null 지정, 보내지 않은 칸 유지';
  begin perform public.edu_admin_update_record('scores', '{"exam_id":"aaaaaaaa-0000-0000-0000-000000000001","subject":"탐구 2"}',
          '{"elective":"윤리와 사상"}');
    raise exception 'FAIL: 탐구 1·2 중복';
  exception when unique_violation then null; end;
  begin perform public.edu_admin_update_record('scores', '{"exam_id":"aaaaaaaa-0000-0000-0000-000000000001","subject":"국어"}', '{"grade":10}');
    raise exception 'FAIL: 등급 범위';
  exception when check_violation then null; end;
  begin perform public.edu_admin_update_record('goals', '{"id":"cccccccc-0000-0000-0000-000000000001"}', '{"target":101}');
    raise exception 'FAIL: 백분위 목표 범위';
  exception when check_violation then null; end;
  r := public.edu_admin_update_record('goals', '{"id":"cccccccc-0000-0000-0000-000000000001"}', '{"target":0}');
  assert (r->'values'->>'target')::numeric = 0, '목표 0 저장';
  begin perform public.edu_admin_update_record('goals', '{"id":"cccccccc-0000-0000-0000-999999999999"}', '{"target":1}');
    raise exception 'FAIL: 없는 기록 수정';
  exception when no_data_found then null; end;
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.edu_exams where user_id = '22222222-2222-2222-2222-222222222222') = 1
     and (select raw_score from public.edu_scores where exam_id = 'bbbbbbbb-0000-0000-0000-000000000001') = 90, 'B 기록 그대로';
end $$;

-- 7. 원자성: 휴지통 이동 도중 실패하면 아무것도 바뀌지 않음 -------------------------------
create function pg_temp.fail_trash() returns trigger language plpgsql as $$
begin raise exception 'forced failure'; end $$;
create trigger t_fail after insert on public.edu_scores_trash for each statement execute function pg_temp.fail_trash();
set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$ begin
  begin perform public.edu_admin_record_action('exams', '{"id":"aaaaaaaa-0000-0000-0000-000000000001"}', 'trash');
    raise exception 'FAIL: 강제 실패가 일어나지 않음';
  exception when raise_exception then
    if sqlerrm <> 'forced failure' then raise; end if; end;
end $$;
reset role;
drop trigger t_fail on public.edu_scores_trash;
do $$ begin
  assert exists (select 1 from public.edu_exams where id = 'aaaaaaaa-0000-0000-0000-000000000001'), '실패 시 시험 유지';
  assert (select count(*) from public.edu_scores where exam_id = 'aaaaaaaa-0000-0000-0000-000000000001') = 4, '실패 시 성적 유지';
  assert not exists (select 1 from public.edu_exams_trash), '실패 시 휴지통에 남지 않음';
end $$;

-- 8. 회원 탈퇴: 휴지통 포함 개인 기록 삭제, B 와 다른 회원 휴지통 유지 ---------------------
set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
select public.edu_admin_record_action('exams', '{"id":"aaaaaaaa-0000-0000-0000-000000000001"}', 'trash');
select public.edu_admin_record_action('goals', '{"id":"cccccccc-0000-0000-0000-000000000001"}', 'trash');
select public.edu_admin_record_action('exams', '{"id":"bbbbbbbb-0000-0000-0000-000000000001"}', 'trash');
reset role;
do $$ begin
  assert (select count(*) from public.edu_exams_trash) = 2 and (select count(*) from public.edu_scores_trash) = 6
     and (select count(*) from public.edu_score_goals_trash) = 1, '탈퇴 전 휴지통';
end $$;
set role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub','11111111-1111-1111-1111-111111111111','role','authenticated',
  'session_id','11111111-0000-0000-0000-000000000001','amr',jsonb_build_array(jsonb_build_object('method','password',
  'timestamp',floor(extract(epoch from statement_timestamp())))))::text,false);
do $$ begin
  assert public.delete_my_account('탈퇴')->>'status' = 'deleted', 'A 탈퇴';
end $$;
reset role;
do $$ begin
  assert not exists (select 1 from public.edu_exams_trash where user_id = '11111111-1111-1111-1111-111111111111')
     and not exists (select 1 from public.edu_scores_trash where user_id = '11111111-1111-1111-1111-111111111111')
     and not exists (select 1 from public.edu_score_goals_trash where user_id = '11111111-1111-1111-1111-111111111111'),
    'A 휴지통 기록 삭제';
  assert (select count(*) from public.edu_exams_trash) = 1 and (select count(*) from public.edu_scores_trash) = 1,
    'B 휴지통 기록 유지';
  assert exists (select 1 from public.edu_admins), '관리자 지정 유지';
end $$;

-- 9. 관리자 계정 탈퇴 시 관리자 지정도 삭제, deleted_by 는 null 로 -------------------------
delete from auth.users where id = '99999999-9999-9999-9999-999999999999';
do $$ begin
  assert not exists (select 1 from public.edu_admins), '관리자 탈퇴 시 지정 해제';
  assert (select deleted_by from public.edu_exams_trash) is null, '삭제자 기록 null';
end $$;

select 'admin trash test: PASS';
