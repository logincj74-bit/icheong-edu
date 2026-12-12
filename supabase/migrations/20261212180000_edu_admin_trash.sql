-- 원장 관리자 권한, 휴지통·복원·영구삭제, 관리자 수정 RPC
--
-- 전제: main 5d01ff8 (기준선 + elective + delete_my_account + edu_score_goals).
-- 운영 적용은 Work 통합 검토 후. 적용 전 확인 (읽기 전용, 0 이어야 함):
--   select count(*) from pg_class where relname in
--     ('edu_admins','edu_exams_trash','edu_scores_trash','edu_score_goals_trash');
-- 최초 원장 지정 (Work, 실제 Edu 인증 계정 UUID 확인 후 SQL Editor 에서 1회):
--   insert into public.edu_admins(user_id, note) values ('<원장 UUID>', '최초 원장 지정');
--
-- 설계
-- 1. 권한: edu_admins 에 user_id 가 있는 회원만 관리자. 프로필·user_metadata·이메일은 보지 않는다.
--    edu_admins 는 일반 회원·익명에게 권한이 없어 스스로 추가할 수 없다.
-- 2. 휴지통: 기록을 별도 테이블(edu_*_trash)로 옮긴다. 일반 테이블에는 살아 있는 기록만 남으므로
--    기존 목록·성적 비교·목표 조회와 학생 화면 코드는 바뀌지 않는다. 휴지통 테이블은 관리자 RPC로만 접근.
-- 3. 시험을 휴지통으로 보내면 그때 살아 있던 성적만 같은 묶음(exam_trash_id)으로 함께 옮긴다.
--    시험 복원 시 그 묶음만 살아난다. 그 전에 따로 휴지통에 넣은 성적은 휴지통에 남는다.
-- 4. 충돌: 휴지통에 있는 동안 같은 조합을 다시 등록할 수 있다. 그 뒤 복원하면 기존 UNIQUE 제약 때문에
--    23505 로 거부되고 아무것도 바뀌지 않는다. 자동 덮어쓰기·병합 없음. 목표도 기관 간 이동 없음.
-- 5. 학생 화면의 삭제는 지금처럼 바로 삭제(휴지통 아님). 휴지통은 관리자 trash 동작에만 쓰인다.
-- 6. 회원 탈퇴: 휴지통 테이블도 user_id → auth.users ON DELETE CASCADE. delete_my_account 의
--    남은 행 확인 대상(public 의 user_id 테이블)에도 포함된다.
-- 7. 모든 동작은 함수 하나 = 트랜잭션 하나. 대상 행을 잠근 뒤 처리하므로 동시 요청·재시도 시
--    두 번째 요청은 P0002(대상 없음)로 끝난다.
--
-- 키 (record.key)
--   일반 기록: exams {"id"}, scores {"exam_id","subject"}, goals {"id"}
--   휴지통 기록: {"trash_id"}   ← ADMIN_CONTRACT 의 "key는 실제 PK" 에 대한 변경점
--
-- 오류 (SQLSTATE / message)
--   42501 admin_required   관리자가 아님
--   22023 invalid_kind / invalid_action / invalid_key / invalid_field
--   P0002 not_found        대상이 없거나 이미 처리됨 (재시도 포함)
--   P0002 parent_exam_missing  성적 복원 시 연결 시험이 살아 있지 않음
--   23505 (기존 UNIQUE)    복원·수정 시 같은 기록이 이미 있음
--   23514 (기존 CHECK)     수정 값 범위·형식 위반
--
-- 되돌리기 (휴지통 기록은 사라짐):
--   drop function public.edu_admin_context(), public.edu_admin_list_records(text,boolean,integer,integer),
--     public.edu_admin_record_action(text,jsonb,text), public.edu_admin_update_record(text,jsonb,jsonb),
--     public.edu_is_admin();
--   drop table public.edu_scores_trash, public.edu_exams_trash, public.edu_score_goals_trash, public.edu_admins;

begin;

-- 1. 관리자 ------------------------------------------------------------------
create table public.edu_admins (
  user_id    uuid        not null,
  note       text,
  created_at timestamptz not null default now(),
  constraint edu_admins_pkey primary key (user_id),
  constraint edu_admins_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade
);

-- 2. 휴지통 ------------------------------------------------------------------
create table public.edu_exams_trash (
  trash_id       uuid        not null default gen_random_uuid(),
  id             uuid        not null,
  user_id        uuid        not null,
  exam_date      date        not null,
  provider       text        not null,
  title          text        not null,
  admission_year integer     not null,
  round_no       integer     not null,
  created_at     timestamptz not null,
  deleted_at     timestamptz not null default now(),
  deleted_by     uuid,
  constraint edu_exams_trash_pkey primary key (trash_id),
  constraint edu_exams_trash_id_key unique (id),
  constraint edu_exams_trash_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade,
  constraint edu_exams_trash_deleted_by_fkey foreign key (deleted_by) references auth.users(id) on delete set null
);

create table public.edu_scores_trash (
  trash_id       uuid        not null default gen_random_uuid(),
  exam_trash_id  uuid,                      -- 시험과 함께 옮겨졌으면 그 시험의 trash_id, 따로 옮겨졌으면 null
  exam_id        uuid        not null,
  user_id        uuid        not null,
  subject        text        not null,
  raw_score      numeric,
  standard_score numeric,
  percentile     numeric,
  grade          integer,
  elective       text,
  deleted_at     timestamptz not null default now(),
  deleted_by     uuid,
  constraint edu_scores_trash_pkey primary key (trash_id),
  constraint edu_scores_trash_exam_trash_id_fkey foreign key (exam_trash_id)
    references public.edu_exams_trash(trash_id) on delete cascade,
  constraint edu_scores_trash_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade,
  constraint edu_scores_trash_deleted_by_fkey foreign key (deleted_by) references auth.users(id) on delete set null
);
create index edu_scores_trash_exam_idx on public.edu_scores_trash using btree (exam_id);
create index edu_scores_trash_exam_trash_idx on public.edu_scores_trash using btree (exam_trash_id);

create table public.edu_score_goals_trash (
  trash_id   uuid        not null default gen_random_uuid(),
  id         uuid        not null,
  user_id    uuid        not null,
  subject    text        not null,
  metric     text        not null,
  provider   text        not null,
  target     numeric     not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz not null default now(),
  deleted_by uuid,
  constraint edu_score_goals_trash_pkey primary key (trash_id),
  constraint edu_score_goals_trash_id_key unique (id),
  constraint edu_score_goals_trash_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade,
  constraint edu_score_goals_trash_deleted_by_fkey foreign key (deleted_by) references auth.users(id) on delete set null
);

-- 관리자·휴지통 테이블: RLS 켜고 정책 없음 → 일반 회원·익명은 접근 불가. 관리자 RPC(security definer)로만.
alter table public.edu_admins            enable row level security;
alter table public.edu_exams_trash       enable row level security;
alter table public.edu_scores_trash      enable row level security;
alter table public.edu_score_goals_trash enable row level security;
revoke all on public.edu_admins, public.edu_exams_trash, public.edu_scores_trash, public.edu_score_goals_trash
  from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger
  on public.edu_admins, public.edu_exams_trash, public.edu_scores_trash, public.edu_score_goals_trash
  to service_role;

-- 3. 권한 확인 ---------------------------------------------------------------
create function public.edu_is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.edu_admins where user_id = (select auth.uid()))
$$;
revoke all on function public.edu_is_admin() from public, anon, authenticated;

create function public.edu_admin_require() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (select 1 from public.edu_admins where user_id = v_uid) then
    raise exception using errcode = '42501', message = 'admin_required',
      hint = '원장 관리자 계정으로 로그인해 주세요.';
  end if;
  return v_uid;
end;
$$;
revoke all on function public.edu_admin_require() from public, anon, authenticated;

create function public.edu_admin_context() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('is_admin', public.edu_is_admin())
$$;

-- 회원 표시: 표시 이름 또는 UUID 앞 8자리 (이메일 미표시)
create function public.edu_admin_member_label(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select display_name from public.edu_profiles where user_id = p_user),
                  '회원 ' || left(p_user::text, 8))
$$;
revoke all on function public.edu_admin_member_label(uuid) from public, anon, authenticated;

create function public.edu_admin_num(v numeric) returns text
language sql immutable set search_path = '' as $$ select coalesce(v::text, '–') $$;
revoke all on function public.edu_admin_num(numeric) from public, anon, authenticated;

-- 4. 목록 ------------------------------------------------------------------
create function public.edu_admin_list_records(p_kind text, p_deleted boolean, p_limit integer, p_offset integer)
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
          'summary', format('%s · %s학년도 · 성적 %s과목', public.edu_admin_member_label(e.user_id), e.admission_year,
                            (select count(*) from public.edu_scores s where s.exam_id = e.id)),
          'deleted_at', null,
          'values', jsonb_build_object('exam_date', e.exam_date, 'provider', e.provider, 'title', e.title,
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
          'summary', format('%s · %s학년도 · 함께 옮긴 성적 %s과목', public.edu_admin_member_label(t.user_id),
                            t.admission_year,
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
          'summary', format('%s · 목표 %s', public.edu_admin_member_label(g.user_id), g.target),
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
          'summary', format('%s · 목표 %s', public.edu_admin_member_label(t.user_id), t.target),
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

-- 5. 휴지통 이동·복원·영구삭제 ------------------------------------------------
create function public.edu_admin_key_uuid(p_key jsonb, p_field text) returns uuid
language plpgsql immutable set search_path = '' as $$
begin
  return (p_key ->> p_field)::uuid;
exception when others then
  raise exception using errcode = '22023', message = 'invalid_key';
end;
$$;
revoke all on function public.edu_admin_key_uuid(jsonb, text) from public, anon, authenticated;

create function public.edu_admin_record_action(p_kind text, p_key jsonb, p_action text)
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
    insert into public.edu_exams_trash(id, user_id, exam_date, provider, title, admission_year, round_no,
                                       created_at, deleted_by)
      values (e.id, e.user_id, e.exam_date, e.provider, e.title, e.admission_year, e.round_no, e.created_at, v_admin)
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
    insert into public.edu_score_goals_trash(id, user_id, subject, metric, provider, target, created_at,
                                             updated_at, deleted_by)
      values (g.id, g.user_id, g.subject, g.metric, g.provider, g.target, g.created_at, g.updated_at, v_admin);

  -- 복원 (휴지통 키)
  elsif p_action = 'restore' and p_kind = 'exams' then
    v_trash := public.edu_admin_key_uuid(p_key, 'trash_id');
    select * into et from public.edu_exams_trash where trash_id = v_trash for update;
    if not found then raise exception using errcode = 'P0002', message = 'not_found'; end if;
    insert into public.edu_exams(id, user_id, exam_date, provider, title, admission_year, round_no, created_at)
      values (et.id, et.user_id, et.exam_date, et.provider, et.title, et.admission_year, et.round_no,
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
    insert into public.edu_score_goals(id, user_id, subject, metric, provider, target, created_at, updated_at)
      values (gt.id, gt.user_id, gt.subject, gt.metric, gt.provider, gt.target, gt.created_at, gt.updated_at);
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

-- 6. 관리자 수정 (일반 기록만) --------------------------------------------------
create function public.edu_admin_update_record(p_kind text, p_key jsonb, p_values jsonb)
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
    when 'exams'  then array['exam_date', 'provider', 'title', 'admission_year', 'round_no']
    when 'scores' then array['raw_score', 'standard_score', 'percentile', 'grade', 'elective']
    else array['target'] end;
  select k into v_bad from jsonb_object_keys(p_values) k where k <> all (v_allowed) limit 1;
  if v_bad is not null then
    raise exception using errcode = '22023', message = 'invalid_field', detail = v_bad;
  end if;

  if p_kind = 'exams' then
    v_id := public.edu_admin_key_uuid(p_key, 'id');
    update public.edu_exams set
      exam_date      = case when p_values ? 'exam_date' then (p_values ->> 'exam_date')::date else exam_date end,
      provider       = case when p_values ? 'provider' then btrim(p_values ->> 'provider') else provider end,
      title          = case when p_values ? 'title' then btrim(p_values ->> 'title') else title end,
      admission_year = case when p_values ? 'admission_year' then (p_values ->> 'admission_year')::integer
                            else admission_year end,
      round_no       = case when p_values ? 'round_no' then (p_values ->> 'round_no')::integer else round_no end
    where id = v_id
    returning jsonb_build_object('exam_date', exam_date, 'provider', provider, 'title', title,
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

-- 7. 실행 권한: 로그인 회원만 호출 가능, 관리자 여부는 함수 안에서 확인 ----------------
revoke all on function public.edu_admin_context(), public.edu_admin_list_records(text, boolean, integer, integer),
  public.edu_admin_record_action(text, jsonb, text), public.edu_admin_update_record(text, jsonb, jsonb)
  from public, anon;
grant execute on function public.edu_admin_context(), public.edu_admin_list_records(text, boolean, integer, integer),
  public.edu_admin_record_action(text, jsonb, text), public.edu_admin_update_record(text, jsonb, jsonb)
  to authenticated;

commit;
