-- 20261220 계열 구분 되돌리기: 공개 검색 함수를 이전 정의로 복원하고 판정 함수를 지운다. 자료는 바뀌지 않는다.
create or replace function public.edu_public_list_programs(p_filter jsonb, p_limit integer, p_offset integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
  f       jsonb := coalesce(p_filter, '{}');
  v_rows  jsonb;
begin
  if jsonb_typeof(f) <> 'object' then raise exception using errcode = '22023', message = 'invalid_filter'; end if;
  select jsonb_agg(r order by ord) into v_rows from (
    select row_number() over (order by u.name, p.unit, p.program_name, p.id) ord, public.edu_program_record(p, false) r
    from public.edu_admission_programs p join public.edu_universities u on u.id = p.university_id
    where p.state = 'published'
      and (f->>'admission_year' is null or p.admission_year = (f->>'admission_year')::integer)
      and (f->>'university_id' is null or p.university_id = (f->>'university_id')::uuid)
      and (f->>'round' is null or p.round = f->>'round')
      and (f->>'program_type' is null or p.program_type = f->>'program_type')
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
drop function if exists public.edu_program_track(text, text, text, text);
