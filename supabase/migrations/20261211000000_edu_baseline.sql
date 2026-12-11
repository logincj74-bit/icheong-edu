-- 이청 Edu 운영 DB 기준선 (baseline)
--
-- 출처: 2026-12-11 Work가 운영 프로젝트(atgduegsperebglquevq, PostgreSQL 17.12)에서
--       supabase/inspect/edu_schema_inspect.sql 을 실행한 결과. 그 결과에 있는 내용만 옮겼다.
--
-- 주의: 운영 DB에는 이 내용이 이미 존재한다. 운영 DB에 다시 실행하지 말 것.
--   - 이미 있는 테이블이면 create table 에서 오류로 멈추도록 if not exists 를 쓰지 않았다.
--   - Supabase CLI를 연결할 경우 운영에는 적용 대신 이력만 기록한다:
--       supabase migration repair --status applied 20261211000000
--   - 새 개발·테스트 DB에서만 처음부터 실행한다.
--
-- 전제: Supabase 기본 환경(auth.users, auth.uid(), anon/authenticated/service_role 역할, pgcrypto).

begin;

-- 1. 프로필 ---------------------------------------------------------------
create table public.edu_profiles (
  user_id      uuid        not null,
  display_name text        not null,
  created_at   timestamptz not null default now(),
  constraint edu_profiles_pkey primary key (user_id),
  constraint edu_profiles_user_id_fkey foreign key (user_id)
    references auth.users(id) on delete cascade,
  constraint edu_profiles_display_name_check
    check ((char_length(display_name) >= 1) and (char_length(display_name) <= 80))
);

-- 2. 모의고사 (시행일·기관·시험명·회차 단위, 같은 달 여러 시험 허용) -------------
create table public.edu_exams (
  id             uuid        not null default gen_random_uuid(),
  user_id        uuid        not null,
  exam_date      date        not null,
  provider       text        not null,
  title          text        not null,
  admission_year integer     not null,
  round_no       integer     not null default 1,
  created_at     timestamptz not null default now(),
  constraint edu_exams_pkey primary key (id),
  constraint edu_exams_user_id_fkey foreign key (user_id)
    references auth.users(id) on delete cascade,
  -- edu_scores 의 (exam_id, user_id) 복합 FK 대상: 성적과 시험의 소유자 일치 보장
  constraint edu_exams_id_user_id_key unique (id, user_id),
  constraint edu_exams_user_id_exam_date_provider_title_round_no_key
    unique (user_id, exam_date, provider, title, round_no),
  constraint edu_exams_admission_year_check
    check ((admission_year >= 2027) and (admission_year <= 2100)),
  constraint edu_exams_round_no_check check (round_no > 0)
);
create index edu_exams_user_idx on public.edu_exams using btree (user_id);

-- 3. 과목별 성적 (시험 1건 × 과목 1행, 점수 항목은 모두 빈값 허용, 0 허용) -------
create table public.edu_scores (
  exam_id        uuid    not null,
  user_id        uuid    not null,
  subject        text    not null,
  raw_score      numeric,
  standard_score numeric,
  percentile     numeric,
  grade          integer,
  constraint edu_scores_pkey primary key (exam_id, subject),
  constraint edu_scores_exam_id_user_id_fkey foreign key (exam_id, user_id)
    references public.edu_exams(id, user_id) on delete cascade,
  constraint edu_scores_raw_score_check check (raw_score >= (0)::numeric),
  constraint edu_scores_standard_score_check check (standard_score >= (0)::numeric),
  constraint edu_scores_percentile_check
    check ((percentile >= (0)::numeric) and (percentile <= (100)::numeric)),
  constraint edu_scores_grade_check check ((grade >= 1) and (grade <= 9))
);
create index edu_scores_user_idx on public.edu_scores using btree (user_id);

-- 4. 관심 대학 ---------------------------------------------------------------
create table public.edu_favorites (
  id             uuid    not null default gen_random_uuid(),
  user_id        uuid    not null,
  university     text    not null,
  admission_year integer not null,
  constraint edu_favorites_pkey primary key (id),
  constraint edu_favorites_user_id_fkey foreign key (user_id)
    references auth.users(id) on delete cascade,
  constraint edu_favorites_user_id_university_admission_year_key
    unique (user_id, university, admission_year)
);

-- 5. 공식 입시자료 출처 (공개는 published = true 만) ---------------------------
create table public.edu_admission_sources (
  id             uuid        not null default gen_random_uuid(),
  university     text,
  admission_year integer     not null,
  title          text        not null,
  source_url     text        not null,
  announced_on   date,
  verified_at    timestamptz,
  published      boolean     not null default false,
  constraint edu_admission_sources_pkey primary key (id),
  constraint edu_admission_sources_source_url_check check (source_url like 'https://%')
);

-- 6. 주간 브리핑 (원장 승인 후 published = true) -------------------------------
create table public.edu_briefings (
  id           uuid        not null default gen_random_uuid(),
  week_start   date        not null,
  title        text        not null,
  body         text        not null,
  source_links jsonb       not null default '[]'::jsonb,
  published    boolean     not null default false,
  created_at   timestamptz not null default now(),
  constraint edu_briefings_pkey primary key (id),
  constraint edu_briefings_week_start_key unique (week_start)
);

-- 7. RLS -------------------------------------------------------------------
alter table public.edu_profiles          enable row level security;
alter table public.edu_exams             enable row level security;
alter table public.edu_scores            enable row level security;
alter table public.edu_favorites         enable row level security;
alter table public.edu_admission_sources enable row level security;
alter table public.edu_briefings         enable row level security;

create policy own_rows on public.edu_profiles as permissive for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy own_rows on public.edu_exams as permissive for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy own_rows on public.edu_scores as permissive for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy own_rows on public.edu_favorites as permissive for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy published_read on public.edu_admission_sources as permissive for select
  to anon, authenticated using (published);
create policy published_read on public.edu_briefings as permissive for select
  to anon, authenticated using (published);

-- 8. 권한 (운영 결과와 같게: Supabase 기본 권한을 먼저 회수한 뒤 필요한 것만 부여) --
revoke all on public.edu_profiles, public.edu_exams, public.edu_scores, public.edu_favorites,
              public.edu_admission_sources, public.edu_briefings
  from public, anon, authenticated;
grant select, insert, update, delete
  on public.edu_profiles, public.edu_exams, public.edu_scores, public.edu_favorites
  to authenticated;
grant select on public.edu_admission_sources, public.edu_briefings to anon, authenticated;
-- PostgreSQL 17의 grant all 은 MAINTAIN 까지 주므로 운영 결과에 있는 7개 권한만 명시한다.
revoke all on public.edu_profiles, public.edu_exams, public.edu_scores, public.edu_favorites,
              public.edu_admission_sources, public.edu_briefings
  from service_role;
grant select, insert, update, delete, truncate, references, trigger
  on public.edu_profiles, public.edu_exams, public.edu_scores, public.edu_favorites,
     public.edu_admission_sources, public.edu_briefings
  to service_role;

commit;
