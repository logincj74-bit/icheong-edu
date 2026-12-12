-- 2028학년도 통합형 수능 체제: 시험별 '시험 체제'(curriculum) 관리
--
-- 전제: main d71cab7 (기준선 ~ 관리자·휴지통까지 적용된 상태).
-- 근거: 교육부 2028 대입제도 개편 확정안 (2023-12-27 발표). 2028학년도 수능부터 국어·수학·사회·과학·직업탐구
--       선택과목 폐지, 사회·과학탐구는 통합사회·통합과학, 직업탐구는 성공적인 직업생활, 제2외국어·한문은 선택 유지.
--
-- 설계
-- 1. edu_exams.curriculum: 'selective'(선택형, 2027학년도까지) / 'integrated'(통합형, 2028학년도부터).
--    지원 학년도(admission_year)와 따로 저장한다. 예: 2028학년도 지원 학생이 옛 체제 기출 모의고사를 등록 가능.
--    기존 시험은 모두 'selective' (지금까지의 입력 화면 과목이 탐구 1·2 선택형이었음). 기존 성적·선택과목은 그대로.
--    기본값 'selective' 는 아직 curriculum 을 보내지 않는 현재 화면과의 호환용. 새 화면은 반드시 명시해서 보낸다.
-- 2. edu_scores.curriculum: 시험의 체제를 복사해 두는 칸. 화면은 보내지 않아도 된다(서버가 시험에서 채움).
--    FK (exam_id, user_id, curriculum) → edu_exams ON UPDATE CASCADE 로 시험 체제가 바뀌면 성적에도 반영되고,
--    그 결과 아래 검사에 맞지 않는 성적이 있으면 시험 체제 변경 자체가 23514 로 거부된다.
-- 3. 과목 칸 (subject)
--    selective : 국어, 수학, 영어, 한국사, 탐구 1, 탐구 2, 제2외국어·한문 (기존 그대로)
--    integrated: 국어, 수학, 영어, 한국사, 통합사회, 통합과학, 성공적인 직업생활, 제2외국어·한문
--    integrated 의 선택과목명(elective)은 제2외국어·한문에서만 허용.
--    integrated 의 영어·한국사·제2외국어·한문은 등급(필수 아님)과 원점수(선택)만. 표준점수·백분위 입력 불가.
--    selective 는 기존 규칙 그대로 (기존 기록 보존).
--    등급은 기존대로 수능 9등급(1~9). 고교 내신 5등급은 이 테이블에 저장하지 않는다.
-- 4. 목표 (edu_score_goals): curriculum 추가, 기존 목표는 'selective'.
--    UNIQUE 가 (user_id, curriculum, subject, metric, provider) 로 바뀐다 → 화면 upsert onConflict 변경 필요.
--    integrated 의 영어·한국사·제2외국어·한문 목표 지표는 grade·raw_score 만.
-- 5. 휴지통·관리자 RPC: 시험·목표 휴지통에 curriculum 보존, 관리자 목록 values·수정 RPC 에 curriculum 추가.
-- 6. 직업탐구 응시자의 통합사회·통합과학 동시 입력 금지 여부는 공식 원문 확인 전이라 막지 않는다.
--
-- 운영 적용 전 확인 (읽기 전용, 모두 0 이어야 함. 0 이 아니면 적용하지 말고 Claude 에게 결과 전달):
--   select count(*) from public.edu_scores
--     where subject not in ('국어','수학','영어','한국사','탐구 1','탐구 2','제2외국어·한문');
--   select count(*) from public.edu_score_goals
--     where subject not in ('국어','수학','영어','한국사','탐구 1','탐구 2','제2외국어·한문');
--   select count(*) from information_schema.columns where table_schema = 'public' and column_name = 'curriculum';
--
-- 되돌리기 (integrated 기록이 생긴 뒤에는 그 기록을 먼저 정리해야 함):
--   drop trigger edu_scores_fill_curriculum on public.edu_scores;
--   alter table public.edu_scores drop constraint edu_scores_exam_curriculum_fkey, drop column curriculum;
--   alter table public.edu_score_goals drop constraint edu_score_goals_user_curriculum_subject_metric_provider_key,
--     add constraint edu_score_goals_user_subject_metric_provider_key unique (user_id, subject, metric, provider),
--     drop column curriculum;
--   alter table public.edu_exams drop constraint edu_exams_id_user_id_curriculum_key, drop column curriculum;
--   alter table public.edu_exams_trash drop column curriculum; alter table public.edu_score_goals_trash drop column curriculum;
--   이후 20261212180000 의 관리자 함수 3개를 다시 생성, edu_scores_fill_curriculum()·edu_curriculum_label() 삭제.

begin;

-- 1. 시험 ---------------------------------------------------------------------
alter table public.edu_exams
  add column curriculum text not null default 'selective',
  add constraint edu_exams_curriculum_check check (curriculum in ('selective', 'integrated')),
  add constraint edu_exams_id_user_id_curriculum_key unique (id, user_id, curriculum);

-- 2. 성적 ---------------------------------------------------------------------
alter table public.edu_scores add column curriculum text;
update public.edu_scores s set curriculum = e.curriculum from public.edu_exams e where e.id = s.exam_id;
alter table public.edu_scores
  alter column curriculum set not null,
  add constraint edu_scores_exam_curriculum_fkey foreign key (exam_id, user_id, curriculum)
    references public.edu_exams(id, user_id, curriculum) on update cascade on delete cascade,
  add constraint edu_scores_curriculum_subject_check check (
    (curriculum = 'selective'  and subject in ('국어','수학','영어','한국사','탐구 1','탐구 2','제2외국어·한문'))
 or (curriculum = 'integrated' and subject in ('국어','수학','영어','한국사','통합사회','통합과학','성공적인 직업생활','제2외국어·한문'))),
  add constraint edu_scores_integrated_elective_check check (
    curriculum <> 'integrated' or elective is null or subject = '제2외국어·한문'),
  add constraint edu_scores_integrated_grade_only_check check (
    curriculum <> 'integrated' or subject not in ('영어','한국사','제2외국어·한문')
    or (standard_score is null and percentile is null));

-- 화면이 curriculum 을 보내지 않으면 시험의 체제로 채운다 (보낸 값이 시험과 다르면 FK 23503)
create function public.edu_scores_fill_curriculum() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.curriculum is null then
    select curriculum into new.curriculum from public.edu_exams where id = new.exam_id and user_id = new.user_id;
    if new.curriculum is null then   -- 본인 시험이 아니거나 없는 시험: 기존과 같은 외래 키 오류로 거부
      raise exception using errcode = '23503', message = 'exam_not_found_for_user',
        hint = '본인이 등록한 시험에만 성적을 저장할 수 있습니다.';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.edu_scores_fill_curriculum() from public, anon, authenticated;
create trigger edu_scores_fill_curriculum before insert or update of exam_id on public.edu_scores
  for each row execute function public.edu_scores_fill_curriculum();

-- 3. 목표 ---------------------------------------------------------------------
alter table public.edu_score_goals
  add column curriculum text not null default 'selective',
  add constraint edu_score_goals_curriculum_check check (curriculum in ('selective', 'integrated')),
  add constraint edu_score_goals_curriculum_subject_check check (
    (curriculum = 'selective'  and subject in ('국어','수학','영어','한국사','탐구 1','탐구 2','제2외국어·한문'))
 or (curriculum = 'integrated' and subject in ('국어','수학','영어','한국사','통합사회','통합과학','성공적인 직업생활','제2외국어·한문'))),
  add constraint edu_score_goals_integrated_metric_check check (
    curriculum <> 'integrated' or subject not in ('영어','한국사','제2외국어·한문') or metric in ('grade', 'raw_score')),
  drop constraint edu_score_goals_user_subject_metric_provider_key,
  add constraint edu_score_goals_user_curriculum_subject_metric_provider_key
    unique (user_id, curriculum, subject, metric, provider);

-- 4. 휴지통 -------------------------------------------------------------------
alter table public.edu_exams_trash add column curriculum text not null default 'selective';
alter table public.edu_score_goals_trash add column curriculum text not null default 'selective';

-- 5. 관리자 RPC: curriculum 보존·표시·수정 -------------------------------------
create function public.edu_curriculum_label(p text) returns text
language sql immutable set search_path = '' as $$
  select case p when 'integrated' then '통합형 수능' when 'selective' then '선택형 수능' else p end
$$;
revoke all on function public.edu_curriculum_label(text) from public, anon, authenticated;

create or replace function public.edu_admin_list_records(p_kind text, p_deleted boolean, p_limit integer, p_offset integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_limit  integer := least(greatest(coalesce(p_limit, 20), 1), 20);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_rows   jsonb;
begin
  perform public.edu_admin_require();
  if p_kind is null or p_kind not in ('exams', 'scores', 'goals') then
    raise exception using errcode = '22023', message = 'invalid_kind';
  end if;

  if p_kind = 'exams' and not coalesce(p_deleted, false) then
    select coalesce(jsonb_agg(r order by ord), '[]') into v_rows from (
      select row_number() over (order by e.exam_date desc, e.created_at desc, e.id) ord,
        jsonb_build_object(
          'key', jsonb_build_object('id', e.id),
          'label', format('%s · %s · %s %s회', e.exam_date, e.provider, e.title, e.round_no),
          'summary', format('%s · %s학년도 · %s · 성적 %s과목', public.edu_admin_member_label(e.user_id), e.admission_year,
                            public.edu_curriculum_label(e.curriculum),
                            (select count(*) from public.edu_scores s where s.exam_id = e.id)),
          'deleted_at', null,
          'values', jsonb_build_object('curriculum', e.curriculum, 'exam_date', e.exam_date, 'provider', e.provider, 'title', e.title,
                                       'admission_year', e.admission_year, 'round_no', e.round_no)) r
      from public.edu_exams e
      order by e.exam_date desc, e.created_at desc, e.id
      limit v_limit + 1 offset v_offset) x;
  elsif p_kind = 'exams' then
    select coalesce(jsonb_agg(r order by ord), '[]') into v_rows from (
      select row_number() over (order by t.deleted_at desc, t.trash_id) ord,
        jsonb_build_object(
          'key', jsonb_build_object('trash_id', t.trash_id),
          'label', format('%s · %s · %s %s회', t.exam_date, t.provider, t.title, t.round_no),
          'summary', format('%s · %s학년도 · %s · 함께 옮긴 성적 %s과목', public.edu_admin_member_label(t.user_id),
                            t.admission_year, public.edu_curriculum_label(t.curriculum),
                            (select count(*) from public.edu_scores_trash s where s.exam_trash_id = t.trash_id)),
          'deleted_at', t.deleted_at) r
      from public.edu_exams_trash t
      order by t.deleted_at desc, t.trash_id
      limit v_limit + 1 offset v_offset) x;
  elsif p_kind = 'scores' and not coalesce(p_deleted, false) then
    select coalesce(jsonb_agg(r order by ord), '[]') into v_rows from (
      select row_number() over (order by e.exam_date desc, e.id, s.subject) ord,
        jsonb_build_object(
          'key', jsonb_build_object('exam_id', s.exam_id, 'subject', s.subject),
          'label', format('%s%s · %s %s %s', s.subject, coalesce(' (' || s.elective || ')', ''),
                          e.exam_date, e.provider, e.title),
          'summary', format('%s · 원점수 %s · 표준점수 %s · 백분위 %s · 등급 %s',
                            public.edu_admin_member_label(s.user_id), public.edu_admin_num(s.raw_score),
                            public.edu_admin_num(s.standard_score), public.edu_admin_num(s.percentile),
                            public.edu_admin_num(s.grade)),
          'deleted_at', null,
          'values', jsonb_build_object('raw_score', s.raw_score, 'standard_score', s.standard_score,
                                       'percentile', s.percentile, 'grade', s.grade, 'elective', s.elective)) r
      from public.edu_scores s join public.edu_exams e on e.id = s.exam_id
      order by e.exam_date desc, e.id, s.subject
      limit v_limit + 1 offset v_offset) x;
  elsif p_kind = 'scores' then
    select coalesce(jsonb_agg(r order by ord), '[]') into v_rows from (
      select row_number() over (order by s.deleted_at desc, s.trash_id) ord,
        jsonb_build_object(
          'key', jsonb_build_object('trash_id', s.trash_id),
          'label', format('%s%s · %s', s.subject, coalesce(' (' || s.elective || ')', ''),
                          coalesce(format('%s %s %s', e.exam_date, e.provider, e.title),
                                   format('%s %s %s', et.exam_date, et.provider, et.title),
                                   '시험 정보 없음')),
          'summary', format('%s · 원점수 %s · 표준점수 %s · 백분위 %s · 등급 %s · %s',
                            public.edu_admin_member_label(s.user_id), public.edu_admin_num(s.raw_score),
                            public.edu_admin_num(s.standard_score), public.edu_admin_num(s.percentile),
                            public.edu_admin_num(s.grade),
                            case when s.exam_trash_id is not null then '시험과 함께 이동 (시험 복원 시 함께 복원)'
                                 when e.id is null then '연결 시험 없음 (시험 복원 후 복원 가능)'
                                 else '개별 이동' end),
          'deleted_at', s.deleted_at) r
      from public.edu_scores_trash s
      left join public.edu_exams e on e.id = s.exam_id
      left join public.edu_exams_trash et on et.id = s.exam_id
      order by s.deleted_at desc, s.trash_id
      limit v_limit + 1 offset v_offset) x;
  elsif p_kind = 'goals' and not coalesce(p_deleted, false) then
    select coalesce(jsonb_agg(r order by ord), '[]') into v_rows from (
      select row_number() over (order by g.updated_at desc, g.id) ord,
        jsonb_build_object(
          'key', jsonb_build_object('id', g.id),
          'label', format('%s %s · %s', g.subject, g.metric, coalesce(nullif(g.provider, ''), '전체 기관')),
          'summary', format('%s · %s · 목표 %s', public.edu_admin_member_label(g.user_id), public.edu_curriculum_label(g.curriculum), g.target),
          'deleted_at', null,
          'values', jsonb_build_object('target', g.target)) r
      from public.edu_score_goals g
      order by g.updated_at desc, g.id
      limit v_limit + 1 offset v_offset) x;
  else
    select coalesce(jsonb_agg(r order by ord), '[]') into v_rows from (
      select row_number() over (order by t.deleted_at desc, t.trash_id) ord,
        jsonb_build_object(
          'key', jsonb_build_object('trash_id', t.trash_id),
          'label', format('%s %s · %s', t.subject, t.metric, coalesce(nullif(t.provider, ''), '전체 기관')),
          'summary', format('%s · %s · 목표 %s', public.edu_admin_member_label(t.user_id), public.edu_curriculum_label(t.curriculum), t.target),
          'deleted_at', t.deleted_at) r
      from public.edu_score_goals_trash t
      order by t.deleted_at desc, t.trash_id
      limit v_limit + 1 offset v_offset) x;
  end if;

  return jsonb_build_object(
    'records', coalesce((select jsonb_agg(v) from jsonb_array_elements(v_rows) with ordinality a(v, n)
                         where n <= v_limit), '[]'::jsonb),
    'has_more', jsonb_array_length(v_rows) > v_limit);
end;
$$;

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
    insert into public.edu_scores(exam_id, user_id, subject, raw_score, standard_score, percentile, grade, elective)
      select exam_id, user_id, subject, raw_score, standard_score, percentile, grade, elective
      from public.edu_scores_trash where exam_trash_id = et.trash_id;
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

create or replace function public.edu_admin_update_record(p_kind text, p_key jsonb, p_values jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_admin   uuid := public.edu_admin_require();
  v_id      uuid;
  v_allowed text[];
  v_bad     text;
  v_rec     jsonb;
begin
  if p_kind is null or p_kind not in ('exams', 'scores', 'goals') then
    raise exception using errcode = '22023', message = 'invalid_kind';
  end if;
  if p_key is null or jsonb_typeof(p_key) <> 'object' or p_values is null or jsonb_typeof(p_values) <> 'object'
     or p_values = '{}'::jsonb then
    raise exception using errcode = '22023', message = 'invalid_key';
  end if;
  v_allowed := case p_kind
    when 'exams'  then array['curriculum', 'exam_date', 'provider', 'title', 'admission_year', 'round_no']
    when 'scores' then array['raw_score', 'standard_score', 'percentile', 'grade', 'elective']
    else array['target'] end;
  select k into v_bad from jsonb_object_keys(p_values) k where k <> all (v_allowed) limit 1;
  if v_bad is not null then
    raise exception using errcode = '22023', message = 'invalid_field', detail = v_bad;
  end if;

  if p_kind = 'exams' then
    v_id := public.edu_admin_key_uuid(p_key, 'id');
    update public.edu_exams set
      curriculum     = case when p_values ? 'curriculum' then p_values ->> 'curriculum' else curriculum end,
      exam_date      = case when p_values ? 'exam_date' then (p_values ->> 'exam_date')::date else exam_date end,
      provider       = case when p_values ? 'provider' then btrim(p_values ->> 'provider') else provider end,
      title          = case when p_values ? 'title' then btrim(p_values ->> 'title') else title end,
      admission_year = case when p_values ? 'admission_year' then (p_values ->> 'admission_year')::integer
                            else admission_year end,
      round_no       = case when p_values ? 'round_no' then (p_values ->> 'round_no')::integer else round_no end
    where id = v_id
    returning jsonb_build_object('curriculum', curriculum, 'exam_date', exam_date, 'provider', provider, 'title', title,
                                 'admission_year', admission_year, 'round_no', round_no) into v_rec;
  elsif p_kind = 'scores' then
    v_id := public.edu_admin_key_uuid(p_key, 'exam_id');
    update public.edu_scores set
      raw_score      = case when p_values ? 'raw_score' then (p_values ->> 'raw_score')::numeric else raw_score end,
      standard_score = case when p_values ? 'standard_score' then (p_values ->> 'standard_score')::numeric
                            else standard_score end,
      percentile     = case when p_values ? 'percentile' then (p_values ->> 'percentile')::numeric else percentile end,
      grade          = case when p_values ? 'grade' then (p_values ->> 'grade')::integer else grade end,
      elective       = case when p_values ? 'elective' then nullif(btrim(p_values ->> 'elective'), '') else elective end
    where exam_id = v_id and subject = p_key ->> 'subject'
    returning jsonb_build_object('raw_score', raw_score, 'standard_score', standard_score, 'percentile', percentile,
                                 'grade', grade, 'elective', elective) into v_rec;
  else
    v_id := public.edu_admin_key_uuid(p_key, 'id');
    update public.edu_score_goals set target = (p_values ->> 'target')::numeric
    where id = v_id
    returning jsonb_build_object('target', target) into v_rec;
  end if;

  if v_rec is null then raise exception using errcode = 'P0002', message = 'not_found'; end if;
  return jsonb_build_object('status', 'ok', 'values', v_rec);
exception
  when invalid_text_representation or invalid_datetime_format or datetime_field_overflow
       or numeric_value_out_of_range then
    raise exception using errcode = '22023', message = 'invalid_value', detail = sqlerrm;
end;
$$;

commit;
