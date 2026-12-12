-- 통합형 수능: 같은 시험에서 직업탐구(성공적인 직업생활)와 통합사회·통합과학 동시 저장 차단
--
-- 전제: main 337c081 (20261213150000 까지 운영 적용). 기존 마이그레이션은 다시 실행하지 않는다.
-- 근거: 교육부 게시물(boardSeq=103113) 첨부 평가원 2028학년도 수능 예시문항 안내 PDF 인쇄 2쪽(PDF 8쪽)
--       "직업탐구 영역만 응시합니다." — 원장 승인. (Claude 는 원문에 접속하지 못해 Work 확인 기준으로 반영)
--
-- 규칙 (curriculum = 'integrated' 시험만, 선택형은 해당 과목이 없어 영향 없음)
-- 1. 같은 시험에 '성공적인 직업생활' 이 있으면 '통합사회'·'통합과학' 저장 불가, 그 반대도 불가.
-- 2. 통합사회·통합과학 중 한 과목만 먼저 입력하는 것은 허용 (둘 다 입력해야 한다는 검사는 하지 않음).
-- 3. 기존 기록은 삭제·변경하지 않는다. 이미 함께 저장된 시험이 있어도
--    - 같은 과목 행의 점수 수정(update, upsert)은 허용 (새로운 동시 기록을 만들지 않으므로)
--    - 새 과목 추가·과목 변경으로 동시 기록이 생기면 거부
--    - 관리자 시험 묶음 복원은 휴지통에 넣기 전 상태를 그대로 복원 (예외)
--    - 관리자 성적 개별 복원은 검사 적용
-- 4. 동시 요청: 검사 전에 시험 행을 잠가(for no key update) 같은 시험의 성적 저장을 줄 세운다.
-- 오류: SQLSTATE 23514, message 'vocational_inquiry_conflict', hint 에 한국어 안내.
--
-- 운영 적용 전 확인 (읽기 전용): 이미 함께 저장된 시험 수. 0 이 아니어도 적용 가능 (기존 기록 보존),
-- 결과를 원장에게 알려 정리 여부를 결정.
--   select count(*) from public.edu_exams e where e.curriculum = 'integrated'
--     and exists (select 1 from public.edu_scores s where s.exam_id = e.id and s.subject = '성공적인 직업생활')
--     and exists (select 1 from public.edu_scores s where s.exam_id = e.id and s.subject in ('통합사회','통합과학'));
-- 되돌리기:
--   drop trigger edu_scores_vocational_check on public.edu_scores;
--   drop function public.edu_scores_vocational_check();
--   이후 20261213090000_edu_curriculum_2028.sql 의 edu_admin_record_action 정의를 다시 실행.

begin;

create function public.edu_scores_vocational_check() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_other text[];
begin
  if new.curriculum <> 'integrated'
     or new.subject not in ('성공적인 직업생활', '통합사회', '통합과학') then
    return new;
  end if;
  -- 과목·시험·체제가 그대로인 수정은 새 동시 기록을 만들지 않으므로 통과 (기존 기록 수정 허용)
  if tg_op = 'UPDATE' and new.exam_id = old.exam_id and new.subject = old.subject
     and new.curriculum = old.curriculum then
    return new;
  end if;
  -- 관리자 시험 묶음 복원 중인 시험
  if current_setting('edu.batch_restore_exam', true) = new.exam_id::text then
    return new;
  end if;
  -- 같은 시험의 성적 저장을 줄 세움 (동시 요청)
  perform 1 from public.edu_exams where id = new.exam_id for no key update;
  -- upsert 로 이미 있는 같은 과목 행을 고치는 경우 (insert 트리거가 먼저 실행됨): 기존 기록 수정으로 보고 통과
  if tg_op = 'INSERT' and exists (select 1 from public.edu_scores where exam_id = new.exam_id and subject = new.subject) then
    return new;
  end if;
  v_other := case when new.subject = '성공적인 직업생활' then array['통합사회', '통합과학']
                  else array['성공적인 직업생활'] end;
  if exists (select 1 from public.edu_scores
             where exam_id = new.exam_id and subject = any (v_other)
               and not (tg_op = 'UPDATE' and exam_id = old.exam_id and subject = old.subject)) then
    raise exception using errcode = '23514', message = 'vocational_inquiry_conflict',
      hint = '직업탐구(성공적인 직업생활) 응시자는 직업탐구 영역만 응시합니다. 같은 시험에 통합사회·통합과학과 함께 저장할 수 없습니다.';
  end if;
  return new;
end;
$$;
revoke all on function public.edu_scores_vocational_check() from public, anon, authenticated;
create trigger edu_scores_vocational_check before insert or update of exam_id, subject, curriculum on public.edu_scores
  for each row execute function public.edu_scores_vocational_check();

create or replace function public.edu_admin_record_action(p_kind text, p_key jsonb, p_action text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_admin uuid := public.edu_admin_require();
  v_id    uuid;
  v_trash uuid;
  e       public.edu_exams%rowtype;
  et      public.edu_exams_trash%rowtype;
  s       public.edu_scores%rowtype;
  st      public.edu_scores_trash%rowtype;
  g       public.edu_score_goals%rowtype;
  gt      public.edu_score_goals_trash%rowtype;
begin
  if p_kind is null or p_kind not in ('exams', 'scores', 'goals') then
    raise exception using errcode = '22023', message = 'invalid_kind';
  end if;
  if p_action is null or p_action not in ('trash', 'restore', 'purge') then
    raise exception using errcode = '22023', message = 'invalid_action';
  end if;
  if p_key is null or jsonb_typeof(p_key) <> 'object' then
    raise exception using errcode = '22023', message = 'invalid_key';
  end if;

  -- 휴지통으로 이동 (일반 기록 키)
  if p_action = 'trash' and p_kind = 'exams' then
    v_id := public.edu_admin_key_uuid(p_key, 'id');
    select * into e from public.edu_exams where id = v_id for update;
    if not found then raise exception using errcode = 'P0002', message = 'not_found'; end if;
    insert into public.edu_exams_trash(id, user_id, curriculum, exam_date, provider, title, admission_year, round_no,
                                       created_at, deleted_by)
      values (e.id, e.user_id, e.curriculum, e.exam_date, e.provider, e.title, e.admission_year, e.round_no,
              e.created_at, v_admin)
      returning trash_id into v_trash;
    insert into public.edu_scores_trash(exam_trash_id, exam_id, user_id, subject, raw_score, standard_score,
                                        percentile, grade, elective, deleted_by)
      select v_trash, exam_id, user_id, subject, raw_score, standard_score, percentile, grade, elective, v_admin
      from public.edu_scores where exam_id = e.id;
    delete from public.edu_exams where id = e.id;   -- 연결 성적은 기존 FK cascade 로 함께 삭제

  elsif p_action = 'trash' and p_kind = 'scores' then
    v_id := public.edu_admin_key_uuid(p_key, 'exam_id');
    if p_key ->> 'subject' is null then raise exception using errcode = '22023', message = 'invalid_key'; end if;
    -- 같은 시험의 휴지통 이동(for update)과 겹치지 않도록 시험 행을 먼저 잠금
    perform 1 from public.edu_exams where id = v_id for key share;
    delete from public.edu_scores where exam_id = v_id and subject = p_key ->> 'subject' returning * into s;
    if not found then raise exception using errcode = 'P0002', message = 'not_found'; end if;
    insert into public.edu_scores_trash(exam_id, user_id, subject, raw_score, standard_score, percentile, grade,
                                        elective, deleted_by)
      values (s.exam_id, s.user_id, s.subject, s.raw_score, s.standard_score, s.percentile, s.grade, s.elective,
              v_admin);

  elsif p_action = 'trash' and p_kind = 'goals' then
    v_id := public.edu_admin_key_uuid(p_key, 'id');
    delete from public.edu_score_goals where id = v_id returning * into g;
    if not found then raise exception using errcode = 'P0002', message = 'not_found'; end if;
    insert into public.edu_score_goals_trash(id, user_id, curriculum, subject, metric, provider, target,
                                             created_at, updated_at, deleted_by)
      values (g.id, g.user_id, g.curriculum, g.subject, g.metric, g.provider, g.target, g.created_at, g.updated_at, v_admin);

  -- 복원 (휴지통 키)
  elsif p_action = 'restore' and p_kind = 'exams' then
    v_trash := public.edu_admin_key_uuid(p_key, 'trash_id');
    select * into et from public.edu_exams_trash where trash_id = v_trash for update;
    if not found then raise exception using errcode = 'P0002', message = 'not_found'; end if;
    insert into public.edu_exams(id, user_id, curriculum, exam_date, provider, title, admission_year, round_no,
                                 created_at)
      values (et.id, et.user_id, et.curriculum, et.exam_date, et.provider, et.title, et.admission_year, et.round_no,
              et.created_at);                         -- 같은 조합이 이미 있으면 23505 로 전체 취소
    -- 시험 묶음 복원은 휴지통에 넣기 전 상태를 그대로 되살린다 (직업탐구 동시 기록 검사 예외, 이 트랜잭션 안에서만)
    perform set_config('edu.batch_restore_exam', et.id::text, true);
    insert into public.edu_scores(exam_id, user_id, subject, raw_score, standard_score, percentile, grade, elective)
      select exam_id, user_id, subject, raw_score, standard_score, percentile, grade, elective
      from public.edu_scores_trash where exam_trash_id = et.trash_id;
    perform set_config('edu.batch_restore_exam', '', true);
    delete from public.edu_exams_trash where trash_id = et.trash_id;   -- 묶음 성적은 cascade 로 휴지통에서 제거

  elsif p_action = 'restore' and p_kind = 'scores' then
    v_trash := public.edu_admin_key_uuid(p_key, 'trash_id');
    select * into st from public.edu_scores_trash where trash_id = v_trash for update;
    if not found then raise exception using errcode = 'P0002', message = 'not_found'; end if;
    if st.exam_trash_id is not null
       or not exists (select 1 from public.edu_exams where id = st.exam_id and user_id = st.user_id for key share) then
      raise exception using errcode = 'P0002', message = 'parent_exam_missing',
        hint = '연결된 시험이 휴지통에 있거나 삭제되었습니다. 시험을 먼저 복원해 주세요.';
    end if;
    insert into public.edu_scores(exam_id, user_id, subject, raw_score, standard_score, percentile, grade, elective)
      values (st.exam_id, st.user_id, st.subject, st.raw_score, st.standard_score, st.percentile, st.grade,
              st.elective);                           -- 같은 과목 성적이 이미 있으면 23505
    delete from public.edu_scores_trash where trash_id = st.trash_id;

  elsif p_action = 'restore' and p_kind = 'goals' then
    v_trash := public.edu_admin_key_uuid(p_key, 'trash_id');
    select * into gt from public.edu_score_goals_trash where trash_id = v_trash for update;
    if not found then raise exception using errcode = 'P0002', message = 'not_found'; end if;
    insert into public.edu_score_goals(id, user_id, curriculum, subject, metric, provider, target, created_at,
                                       updated_at)
      values (gt.id, gt.user_id, gt.curriculum, gt.subject, gt.metric, gt.provider, gt.target, gt.created_at, gt.updated_at);
    delete from public.edu_score_goals_trash where trash_id = gt.trash_id;

  -- 영구삭제 (휴지통 키만)
  elsif p_action = 'purge' and p_kind = 'exams' then
    v_trash := public.edu_admin_key_uuid(p_key, 'trash_id');
    delete from public.edu_exams_trash where trash_id = v_trash returning * into et;
    if not found then raise exception using errcode = 'P0002', message = 'not_found'; end if;
    -- 묶음 성적은 cascade. 시험이 없어 복원할 수 없게 된 개별 휴지통 성적도 함께 영구삭제
    delete from public.edu_scores_trash
      where exam_id = et.id and user_id = et.user_id
        and not exists (select 1 from public.edu_exams where id = et.id);

  elsif p_action = 'purge' and p_kind = 'scores' then
    v_trash := public.edu_admin_key_uuid(p_key, 'trash_id');
    delete from public.edu_scores_trash where trash_id = v_trash;
    if not found then raise exception using errcode = 'P0002', message = 'not_found'; end if;

  else -- purge goals
    v_trash := public.edu_admin_key_uuid(p_key, 'trash_id');
    delete from public.edu_score_goals_trash where trash_id = v_trash;
    if not found then raise exception using errcode = 'P0002', message = 'not_found'; end if;
  end if;

  return jsonb_build_object('status', 'ok');
end;
$$;

commit;
