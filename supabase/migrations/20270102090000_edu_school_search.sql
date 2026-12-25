-- 학교 먼저 보여 주는 검색: '의대'·'경영'처럼 분야만 찾으면 해당하는 학교 목록을 돌려준다. 공개된 모집 자료만 읽는다.
-- 계열 판정도 바로잡는다: 한국기술교육대학교는 교대가 아니고, 제약학과는 약학 계열이다.
-- 되돌리기: drop function public.edu_public_find_schools(jsonb); 20261220090000의 edu_program_track을 다시 만든다.

begin;

create or replace function public.edu_program_track(p_university text, p_unit text, p_program_name text, p_program_type text)
returns text language sql immutable set search_path = '' as $$
  select case
    when t ~ '(^|[[:space:]·(/,])치의(예|학)' then 'medical_dent'
    when t ~ '(^|[[:space:]·(/,])한의(예|학)' then 'medical_kmd'
    when t ~ '(^|[[:space:]·(/,])수의(예|학)' then 'medical_vet'
    when t ~ '(^|[[:space:]·(/,])의(예|학과|학부|과대학)' then 'medical_md'
    when t ~ '(^|[[:space:]·(/,])(약학|약과학|제약학과)' then 'medical_pharm'
    when (coalesce(p_university, '') ~ '교육대학교$' and p_university !~ '기술교육대학교$') or t ~ '초등교육' then 'education'
    when p_program_type = 'practical'
      or t ~ '(음악|성악|기악|피아노|작곡|관현악|국악|미술|회화|조소|조형|디자인|공예|체육|스포츠|무용|연극|영화|뮤지컬|연기)' then 'arts'
  end
  from (select coalesce(p_unit, '') || ' ' || coalesce(p_program_name, '') as t) x
$$;

-- 조건은 edu_public_list_programs와 같다. 대학·캠퍼스마다 전형 수와 모집단위 이름을 준다.
-- '의예과·간호학과 제외 전체 모집단위'처럼 그 학과를 빼고 뽑는 모집은 세지 않는다.
create function public.edu_public_find_schools(p_filter jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare f jsonb := coalesce(p_filter, '{}'); v_track text; v_query text; v_rows jsonb;
begin
  if jsonb_typeof(f) <> 'object' then raise exception using errcode = '22023', message = 'invalid_filter'; end if;
  v_track := nullif(btrim(coalesce(f->>'track', '')), '');
  v_query := nullif(lower(btrim(coalesce(f->>'query', ''))), '');
  if v_track is not null and v_track not in ('medical', 'medical_md', 'medical_dent', 'medical_kmd', 'medical_pharm', 'medical_vet', 'education', 'arts') then
    raise exception using errcode = '22023', message = 'invalid_filter';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('university_id', g.id, 'university', g.name, 'region', g.region, 'campus', g.campus,
      'programs', g.n, 'units', g.units) order by g.name, g.campus), '[]'::jsonb) into v_rows
  from (select u.id, u.name, u.region, p.campus, count(*) n, jsonb_agg(distinct p.unit) units
    from public.edu_admission_programs p join public.edu_universities u on u.id = p.university_id
    where p.state = 'published' and p.unit !~ '제외'
      and (f->>'admission_year' is null or p.admission_year = (f->>'admission_year')::integer)
      and (f->>'round' is null or p.round = f->>'round')
      and (f->>'program_type' is null or p.program_type = f->>'program_type')
      and (v_query is null or strpos(lower(u.name || ' ' || p.unit || ' ' || p.program_name || ' ' || coalesce(p.campus, '')), v_query) > 0)
      and (v_track is null
           or (v_track = 'medical' and public.edu_program_track(u.name, p.unit, p.program_name, p.program_type) like 'medical\_%')
           or public.edu_program_track(u.name, p.unit, p.program_name, p.program_type) = v_track)
    group by u.id, u.name, u.region, p.campus) g;
  return jsonb_build_object('records', v_rows);
exception when invalid_text_representation or numeric_value_out_of_range then
  raise exception using errcode = '22023', message = 'invalid_filter';
end;
$$;
revoke all on function public.edu_public_find_schools(jsonb) from public;
grant execute on function public.edu_public_find_schools(jsonb) to anon, authenticated;

commit;
