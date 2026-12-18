-- 입시정보센터 현황 카드용 공개 집계 함수 (읽기 전용 · 추가만).
-- 표·자료는 바꾸지 않는다. 공개(published)된 전형만 센다.
-- 되돌리기: drop function public.edu_public_admission_stats(integer);
begin;

create or replace function public.edu_public_admission_stats(p_year integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'universities', (select count(distinct p.university_id) from public.edu_admission_programs p
                     where p.state = 'published' and (p_year is null or p.admission_year = p_year)),
    'programs', (select count(*) from public.edu_admission_programs p
                 where p.state = 'published' and (p_year is null or p.admission_year = p_year)),
    'changes', (select count(*) from public.edu_admission_changes c
                join public.edu_admission_programs p on p.id = c.program_id
                where p.state = 'published' and (p_year is null or p.admission_year = p_year)),
    'last_updated', (select max(greatest(p.updated_at, p.published_at)) from public.edu_admission_programs p
                     where p.state = 'published' and (p_year is null or p.admission_year = p_year)));
$$;

revoke all on function public.edu_public_admission_stats(integer) from public, anon, authenticated;
grant execute on function public.edu_public_admission_stats(integer) to anon, authenticated;

commit;
