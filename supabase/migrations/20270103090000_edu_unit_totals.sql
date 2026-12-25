-- 학과(모집단위)별 총 모집인원: 공개된 전형의 모집인원을 수시·정시로 더해 돌려준다. 자료는 바꾸지 않는다.
-- 정원 외로 표시된 전형은 따로 더하고, 정원 안팎 표시가 없는 특별전형 인원과 인원이 정해지지 않은 전형 수도 함께 준다.
-- 되돌리기: drop function public.edu_public_unit_totals(integer, uuid);

begin;

create function public.edu_public_unit_totals(p_year integer, p_university_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('records', coalesce(jsonb_agg(to_jsonb(g) order by g.unit, g.campus), '[]'::jsonb))
  from (
    select c.campus, c.unit,
      coalesce(sum(c.quota) filter (where c.round = 'susi' and not c.extra), 0) as susi,
      coalesce(sum(c.quota) filter (where c.round = 'jeongsi' and not c.extra), 0) as jeongsi,
      coalesce(sum(c.quota) filter (where c.extra), 0) as extra,
      coalesce(sum(c.quota) filter (where not c.extra and not c.inside and c.special), 0) as unmarked,
      count(*) filter (where c.quota is null) as open,
      count(*) filter (where c.round = 'susi') as susi_programs,
      count(*) filter (where c.round = 'jeongsi') as jeongsi_programs
    from (
      select p.campus, p.unit, p.round, p.quota,
        t.x ~ '정원 ?외' as extra,
        t.x ~ '정원 ?내' as inside,
        p.program_name ~ '농어촌|기초생활|차상위|특성화고|재직자|장애|특수교육|재외|북한|서해|외국|계약|기회균[형등]'
          and p.program_name !~ '지역인재' as special
      from public.edu_admission_programs p
      -- '정시 기회균형전형(정원 외) 지원 가능'은 다른 전형을 안내하는 말이라 뺀다.
      cross join lateral (select regexp_replace(p.program_name || ' ' || coalesce(p.schedule_note, ''),
        '기회균형전형\(정원 외\) 지원 (가능|불가)', '', 'g') as x) t
      where p.state = 'published' and p.admission_year = p_year and p.university_id = p_university_id
    ) c
    group by c.campus, c.unit
  ) g
$$;
revoke all on function public.edu_public_unit_totals(integer, uuid) from public;
grant execute on function public.edu_public_unit_totals(integer, uuid) to anon, authenticated;

commit;
