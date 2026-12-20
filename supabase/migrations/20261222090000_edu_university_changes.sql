-- 학교 단위 입시 변경사항 (2026-12-20, 원장 승인: A안)
-- 시행계획의 "주요 변경사항" 표처럼 특정 전형 한 줄이 아니라 학교 전체·전형군에 걸친 변경을 담는다.
-- 기존 edu_admission_changes(전형 단위) 표와 함수는 바꾸지 않는다. 새 표·새 공개 함수를 더하고,
-- 통계 함수에는 'university_changes' 키만 덧붙인다(기존 키·값은 그대로).
--
-- 되돌리기(롤백):
--   drop function if exists public.edu_public_list_university_changes(integer, uuid);
--   drop table if exists public.edu_university_changes;
--   그리고 edu_public_admission_stats 를 20261221090000_edu_public_admission_stats.sql 의 정의로 다시 만든다.
begin;

create table if not exists public.edu_university_changes (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references public.edu_universities(id),
  admission_year integer not null check (admission_year between 2020 and 2100),
  category text not null check (category = btrim(category) and char_length(category) between 1 and 80),
  field text not null check (field = btrim(field) and char_length(field) between 1 and 80),
  scope text check (scope is null or char_length(scope) <= 300),
  before_value text check (before_value is null or char_length(before_value) <= 4000),
  after_value text check (after_value is null or char_length(after_value) <= 4000),
  source_id uuid not null references public.edu_admission_sources(id),
  source_page text check (source_page is null or char_length(source_page) <= 40),
  announced_on date,
  note text check (note is null or char_length(note) <= 2000),
  state text not null default 'published' check (state in ('draft', 'published')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint edu_university_changes_values_check check (before_value is not null or after_value is not null)
);
create index if not exists edu_university_changes_univ_idx on public.edu_university_changes (university_id, admission_year, sort_order);

-- 직접 접근 없음: 공개 조회는 아래 security definer 함수로만, 쓰기는 관리자(서버)만.
alter table public.edu_university_changes enable row level security;
revoke all on public.edu_university_changes from anon, authenticated;

create or replace function public.edu_public_list_university_changes(p_year integer, p_university_id uuid default null)
returns jsonb
language sql
stable security definer
set search_path to ''
as $$
  select jsonb_build_object('records', coalesce(jsonb_agg(r order by r->>'university', (r->>'sort_order')::int), '[]'::jsonb))
  from (
    select jsonb_build_object(
      'id', c.id, 'university_id', u.id, 'university', u.name, 'region', u.region,
      'admission_year', c.admission_year, 'category', c.category, 'field', c.field, 'scope', c.scope,
      'before_value', c.before_value, 'after_value', c.after_value, 'source_page', c.source_page,
      'announced_on', coalesce(c.announced_on, s.announced_on), 'note', c.note, 'sort_order', c.sort_order,
      'source', jsonb_build_object('source_url', s.source_url, 'announced_on', s.announced_on)) r
    from public.edu_university_changes c
    join public.edu_universities u on u.id = c.university_id
    join public.edu_admission_sources s on s.id = c.source_id
    where c.state = 'published'
      and (p_year is null or c.admission_year = p_year)
      and (p_university_id is null or c.university_id = p_university_id)
  ) x;
$$;
revoke all on function public.edu_public_list_university_changes(integer, uuid) from public;
grant execute on function public.edu_public_list_university_changes(integer, uuid) to anon, authenticated;

create or replace function public.edu_public_admission_stats(p_year integer)
 returns jsonb
 language sql
 stable security definer
 set search_path to ''
as $function$
  select jsonb_build_object(
    'universities', (select count(distinct p.university_id) from public.edu_admission_programs p
                     where p.state = 'published' and (p_year is null or p.admission_year = p_year)),
    'programs', (select count(*) from public.edu_admission_programs p
                 where p.state = 'published' and (p_year is null or p.admission_year = p_year)),
    'changes', (select count(*) from public.edu_admission_changes c
                join public.edu_admission_programs p on p.id = c.program_id
                where p.state = 'published' and (p_year is null or p.admission_year = p_year)),
    'university_changes', (select count(*) from public.edu_university_changes c
                where c.state = 'published' and (p_year is null or c.admission_year = p_year)),
    'last_updated', (select max(greatest(p.updated_at, p.published_at)) from public.edu_admission_programs p
                     where p.state = 'published' and (p_year is null or p.admission_year = p_year)));
$function$;

commit;
