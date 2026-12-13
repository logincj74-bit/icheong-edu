-- 목표 대학·관심 대학 (본인 기록)
--
-- 전제: 20261216090000_edu_admissions_briefings 적용 후. 기존 마이그레이션은 다시 실행하지 않는다.
-- 규격: docs/edu-release-api-contract.md 3장.
--
-- 설계
-- - 기존 edu_favorites(대학 이름·학년도)와 edu_score_goals(과목별 목표 점수)는 그대로 둔다.
-- - edu_target_universities: 지원 학년도별 목표 대학(1~3순위)과 관심 대학(priority null),
--   목표 학과·희망 전형·메모. 같은 학년도에서 순위는 하나씩만.
-- - 입시 DB 대학(university_id)과 연결할 수 있으나 선택 사항. 대학이 삭제돼도 이름(university)은 남는다.
-- - 본인 행만 조회·저장·수정·삭제(RLS own_rows). 회원 탈퇴 시 auth.users ON DELETE CASCADE 로 삭제되고,
--   delete_my_account 의 남은 행 검사(user_id 열이 있는 모든 public 테이블)에 자동 포함된다.
-- - 합격 가능성·확률 열은 두지 않는다.
--
-- 운영 적용 전 확인: select count(*) from pg_class where relname = 'edu_target_universities'; -- 0
-- 되돌리기 (목표 대학 기록이 사라짐): drop table public.edu_target_universities; drop function public.edu_target_universities_touch();

begin;

create table public.edu_target_universities (
  id             uuid        not null default gen_random_uuid(),
  user_id        uuid        not null default auth.uid(),
  admission_year integer     not null,
  priority       smallint,
  university     text        not null,
  university_id  uuid,
  department     text,
  program_type   text,
  note           text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint edu_target_universities_pkey primary key (id),
  constraint edu_target_universities_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade,
  constraint edu_target_universities_university_id_fkey foreign key (university_id)
    references public.edu_universities(id) on delete set null,
  constraint edu_target_universities_year_check check (admission_year between 2027 and 2100),
  constraint edu_target_universities_priority_check check (priority is null or priority between 1 and 3),
  constraint edu_target_universities_university_check
    check (university = btrim(university) and char_length(university) between 1 and 80),
  constraint edu_target_universities_department_check
    check (department is null or (department = btrim(department) and char_length(department) between 1 and 80)),
  constraint edu_target_universities_type_check check (program_type is null or program_type in
    ('school_record', 'comprehensive', 'essay', 'practical', 'special', 'csat', 'other')),
  constraint edu_target_universities_note_check check (note is null or char_length(note) <= 500)
);
create unique index edu_target_universities_priority_key on public.edu_target_universities (user_id, admission_year, priority)
  where priority is not null;
create unique index edu_target_universities_entry_key on public.edu_target_universities
  (user_id, admission_year, university, coalesce(department, ''), coalesce(program_type, ''));

comment on table public.edu_target_universities is
  '목표 대학(priority 1~3)과 관심 대학(priority null). 본인만. 합격 확률은 저장하지 않는다.';

create function public.edu_target_universities_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger edu_target_universities_touch before update on public.edu_target_universities
  for each row execute function public.edu_target_universities_touch();

alter table public.edu_target_universities enable row level security;
create policy own_rows on public.edu_target_universities to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.edu_target_universities from public, anon, authenticated;
grant select, insert, update, delete on public.edu_target_universities to authenticated;
grant select, insert, update, delete, truncate, references, trigger on public.edu_target_universities to service_role;

commit;
