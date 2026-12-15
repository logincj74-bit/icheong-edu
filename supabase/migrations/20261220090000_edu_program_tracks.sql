-- 입시자료 계열 구분: 의학계열(의예·치의예·한의예·약학·수의예), 교육대학교(교대·초등교육과), 예체능.
-- 새 열 없이 대학명·모집단위·전형명·전형 유형으로 판정한다. 공개 검색에 p_filter.track 조건을 더한다.
-- 되돌리기: supabase/rollback/20261220_program_tracks_rollback.sql (이전 검색 함수 복원, 판정 함수 삭제)
create or replace function public.edu_program_track(p_university text, p_unit text, p_program_name text, p_program_type text)
returns text language sql immutable set search_path = '' as $$
  select case
    when t ~ '(^|[[:space:]·(/,])치의(예|학)' then 'medical_dent'
    when t ~ '(^|[[:space:]·(/,])한의(예|학)' then 'medical_kmd'
    when t ~ '(^|[[:space:]·(/,])수의(예|학)' then 'medical_vet'
    when t ~ '(^|[[:space:]·(/,])의(예|학과|학부|과대학)' then 'medical_md'
    when t ~ '(^|[[:space:]·(/,])(약학|약과학)' then 'medical_pharm'
    when coalesce(p_university, '') ~ '교육대학교$' or t ~ '초등교육' then 'education'
    when p_program_type = 'practical'
      or t ~ '(음악|성악|기악|피아노|작곡|관현악|국악|미술|회화|조소|조형|디자인|공예|체육|스포츠|무용|연극|영화|뮤지컬|연기)' then 'arts'
  end
  from (select coalesce(p_unit, '') || ' ' || coalesce(p_program_name, '') as t) x
$$;

create or replace function public.edu_public_list_programs(p_filter jsonb, p_limit integer, p_offset integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
  f       jsonb := coalesce(p_filter, '{}');
  v_track text;
  v_rows  jsonb;
begin
  if jsonb_typeof(f) <> 'object' then raise exception using errcode = '22023', message = 'invalid_filter'; end if;
  v_track := nullif(btrim(coalesce(f->>'track', '')), '');
  if v_track is not null and v_track not in ('medical', 'medical_md', 'medical_dent', 'medical_kmd', 'medical_pharm', 'medical_vet', 'education', 'arts') then
    raise exception using errcode = '22023', message = 'invalid_filter';
  end if;
  select jsonb_agg(r order by ord) into v_rows from (
    select row_number() over (order by u.name, p.unit, p.program_name, p.id) ord, public.edu_program_record(p, false) r
    from public.edu_admission_programs p join public.edu_universities u on u.id = p.university_id
    where p.state = 'published'
      and (f->>'admission_year' is null or p.admission_year = (f->>'admission_year')::integer)
      and (f->>'university_id' is null or p.university_id = (f->>'university_id')::uuid)
      and (f->>'round' is null or p.round = f->>'round')
      and (f->>'program_type' is null or p.program_type = f->>'program_type')
      and (v_track is null
           or (v_track = 'medical' and public.edu_program_track(u.name, p.unit, p.program_name, p.program_type) like 'medical\_%')
           or public.edu_program_track(u.name, p.unit, p.program_name, p.program_type) = v_track)
      and (nullif(btrim(coalesce(f->>'query', '')), '') is null
           or strpos(lower(u.name || ' ' || p.unit || ' ' || p.program_name || ' ' || coalesce(p.campus, '')),
                     lower(btrim(f->>'query'))) > 0)
    order by u.name, p.unit, p.program_name, p.id
    limit v_limit + 1 offset greatest(coalesce(p_offset, 0), 0)) x;
  return public.edu_page(v_rows, v_limit);
exception when invalid_text_representation or numeric_value_out_of_range then
  raise exception using errcode = '22023', message = 'invalid_filter';
end;
$$;
revoke all on function public.edu_program_track(text, text, text, text) from public;
revoke all on function public.edu_program_track(text, text, text, text) from anon, authenticated;
