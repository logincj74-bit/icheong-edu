-- 통합형 수능: 직업탐구와 통합사회·통합과학 동시 저장 차단 검증 (테스트 DB 전용). 실패하면 예외로 멈춘다.
\set ON_ERROR_STOP on
insert into auth.users(id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.invalid'),
  ('99999999-9999-9999-9999-999999999999', 'm@test.invalid');
insert into public.edu_admins(user_id) values ('99999999-9999-9999-9999-999999999999');
insert into public.edu_exams(id, user_id, curriculum, exam_date, provider, title, admission_year) values
  ('e0000000-0000-0000-0000-00000000000a', '11111111-1111-1111-1111-111111111111', 'integrated', '2027-03-25', '기관', 'X 사회·과학', 2028),
  ('e0000000-0000-0000-0000-00000000000b', '11111111-1111-1111-1111-111111111111', 'integrated', '2027-04-25', '기관', 'Y 직업', 2028),
  ('e0000000-0000-0000-0000-00000000000c', '11111111-1111-1111-1111-111111111111', 'integrated', '2027-05-25', '기관', 'L 기존 동시 기록', 2028),
  ('e0000000-0000-0000-0000-00000000000d', '11111111-1111-1111-1111-111111111111', 'selective', '2026-11-20', '기관', 'S 선택형', 2028);
-- 기존(규칙 적용 전) 동시 기록 재현: 검사를 잠시 끄고 저장
alter table public.edu_scores disable trigger edu_scores_vocational_check;
insert into public.edu_scores(exam_id, user_id, subject, grade) values
  ('e0000000-0000-0000-0000-00000000000c', '11111111-1111-1111-1111-111111111111', '성공적인 직업생활', 2),
  ('e0000000-0000-0000-0000-00000000000c', '11111111-1111-1111-1111-111111111111', '통합사회', 3);
alter table public.edu_scores enable trigger edu_scores_vocational_check;
insert into public.edu_scores(exam_id, user_id, subject, grade) values
  ('e0000000-0000-0000-0000-00000000000d', '11111111-1111-1111-1111-111111111111', '국어', 2);

set role authenticated;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$
declare x uuid := 'e0000000-0000-0000-0000-00000000000a'; y uuid := 'e0000000-0000-0000-0000-00000000000b';
        l uuid := 'e0000000-0000-0000-0000-00000000000c'; s uuid := 'e0000000-0000-0000-0000-00000000000d';
begin
  -- 1. 사회·과학 중 한 과목부터 입력 허용, 이후 직업 차단
  insert into public.edu_scores(exam_id, user_id, subject, grade) values (x, auth.uid(), '통합사회', 2);
  begin insert into public.edu_scores(exam_id, user_id, subject, grade) values (x, auth.uid(), '성공적인 직업생활', 1);
    raise exception 'FAIL: 통합사회 있는 시험에 직업';
  exception when check_violation then if sqlerrm <> 'vocational_inquiry_conflict' then raise; end if; end;
  insert into public.edu_scores(exam_id, user_id, subject, grade) values (x, auth.uid(), '통합과학', 3);
  -- 2. 직업 먼저 → 통합사회·통합과학 차단, 다른 과목은 허용
  insert into public.edu_scores(exam_id, user_id, subject, grade) values (y, auth.uid(), '성공적인 직업생활', 2);
  begin insert into public.edu_scores(exam_id, user_id, subject, grade) values (y, auth.uid(), '통합사회', 1);
    raise exception 'FAIL: 직업 시험에 통합사회';
  exception when check_violation then null; end;
  begin insert into public.edu_scores(exam_id, user_id, subject, grade) values (y, auth.uid(), '통합과학', 1)
          on conflict (exam_id, subject) do update set grade = excluded.grade;
    raise exception 'FAIL: 직업 시험에 통합과학 upsert';
  exception when check_violation then null; end;
  insert into public.edu_scores(exam_id, user_id, subject, grade) values (y, auth.uid(), '국어', 2), (y, auth.uid(), '영어', 1);
  -- 3. 성적 수정: 점수 수정·upsert 허용, 과목 변경으로 동시 기록 생성은 차단
  update public.edu_scores set grade = 1 where exam_id = x and subject = '통합사회';
  insert into public.edu_scores(exam_id, user_id, subject, grade) values (y, auth.uid(), '성공적인 직업생활', 1)
    on conflict (exam_id, subject) do update set grade = excluded.grade;
  assert (select grade from public.edu_scores where exam_id = y and subject = '성공적인 직업생활') = 1, '직업 upsert 수정';
  begin update public.edu_scores set subject = '성공적인 직업생활' where exam_id = x and subject = '통합과학';
    raise exception 'FAIL: 과목 변경으로 동시 기록';
  exception when check_violation then null; end;
  begin update public.edu_scores set subject = '통합사회' where exam_id = y and subject = '국어';
    raise exception 'FAIL: 직업 시험 과목을 통합사회로';
  exception when check_violation then null; end;
  -- 통합사회 ↔ 통합과학 바꾸기는 허용
  delete from public.edu_scores where exam_id = x and subject = '통합과학';
  update public.edu_scores set subject = '통합과학' where exam_id = x and subject = '통합사회';
  assert (select count(*) from public.edu_scores where exam_id = x) = 1, '사회→과학 변경 허용';

  -- 4. 기존 동시 기록: 삭제 없음, 같은 과목 수정 허용, 새 동시 기록 추가 차단
  assert (select count(*) from public.edu_scores where exam_id = l) = 2, '기존 동시 기록 보존';
  update public.edu_scores set grade = 2 where exam_id = l and subject = '통합사회';
  insert into public.edu_scores(exam_id, user_id, subject, grade) values (l, auth.uid(), '성공적인 직업생활', 1)
    on conflict (exam_id, subject) do update set grade = excluded.grade;
  begin insert into public.edu_scores(exam_id, user_id, subject, grade) values (l, auth.uid(), '통합과학', 1);
    raise exception 'FAIL: 기존 동시 기록 시험에 통합과학 추가';
  exception when check_violation then null; end;
  assert (select count(*) from public.edu_scores where exam_id = l) = 2
     and (select grade from public.edu_scores where exam_id = l and subject = '통합사회') = 2, '기존 기록 수정';

  -- 5. 체제 변경: 선택형 → 통합형 후 직업 입력, 이어서 통합사회 차단
  update public.edu_exams set curriculum = 'integrated' where id = s;
  insert into public.edu_scores(exam_id, user_id, subject, grade) values (s, auth.uid(), '성공적인 직업생활', 3);
  begin insert into public.edu_scores(exam_id, user_id, subject, grade) values (s, auth.uid(), '통합과학', 1);
    raise exception 'FAIL: 체제 변경 후 동시 기록';
  exception when check_violation then null; end;
  -- 기존 동시 기록 시험을 선택형으로 바꾸는 것은 과목 검사로 거부, 기록 그대로
  begin update public.edu_exams set curriculum = 'selective' where id = l;
    raise exception 'FAIL: L 선택형 변경';
  exception when check_violation then null; end;
  assert (select count(*) from public.edu_scores where exam_id = l and curriculum = 'integrated') = 2, 'L 그대로';
  -- 시험 정보 수정은 영향 없음
  update public.edu_exams set title = 'L 기존 동시 기록(수정)' where id = l;
end $$;

-- 6. 관리자: 시험 묶음 복원은 그대로, 개별 성적 복원·수정은 규칙 적용
reset role;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$
declare l uuid := 'e0000000-0000-0000-0000-00000000000c'; y uuid := 'e0000000-0000-0000-0000-00000000000b'; t uuid;
begin
  perform public.edu_admin_record_action('exams', jsonb_build_object('id', l), 'trash');
  select trash_id into t from public.edu_exams_trash where id = l;
  perform public.edu_admin_record_action('exams', jsonb_build_object('trash_id', t), 'restore');
  assert (select count(*) from public.edu_scores where exam_id = l) = 2, '기존 동시 기록 시험 묶음 복원';
  assert current_setting('edu.batch_restore_exam', true) is distinct from l::text, '복원 예외 해제';
  -- 관리자 수정 (점수만) 허용
  perform public.edu_admin_update_record('scores', jsonb_build_object('exam_id', l, 'subject', '통합사회'), '{"grade":4}');
  -- 개별 복원: 직업 성적을 휴지통에 넣은 뒤 학생이 통합사회 입력 → 직업 복원 거부, 휴지통에 남음
  perform public.edu_admin_record_action('scores', jsonb_build_object('exam_id', y, 'subject', '성공적인 직업생활'), 'trash');
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
insert into public.edu_scores(exam_id, user_id, subject, grade) values ('e0000000-0000-0000-0000-00000000000b', auth.uid(), '통합사회', 2);
reset role;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$
declare t uuid := (select trash_id from public.edu_scores_trash where subject = '성공적인 직업생활');
begin
  begin perform public.edu_admin_record_action('scores', jsonb_build_object('trash_id', t), 'restore');
    raise exception 'FAIL: 동시 기록이 되는 개별 복원';
  exception when check_violation then null; end;
  assert exists (select 1 from public.edu_scores_trash where trash_id = t), '복원 거부 시 휴지통 유지';
end $$;
select 'vocational test: PASS';
