-- 학교 단위 입시 변경사항: 관리자 등록·수정·공개 전환 RPC.
-- 표 구조는 바꾸지 않는다. 삭제 함수는 두지 않는다(비공개 전환으로 되돌림).
-- 되돌리기:
--   drop function if exists public.edu_admin_list_university_changes(integer, uuid);
--   drop function if exists public.edu_admin_save_university_change(uuid, jsonb);
--   drop function if exists public.edu_admin_set_university_change_state(uuid, text);
begin;

create function public.edu_admin_list_university_changes(p_year integer, p_university_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.edu_admin_require();
  return jsonb_build_object(
    'records', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'university_id', c.university_id, 'university', u.name, 'admission_year', c.admission_year,
        'category', c.category, 'field', c.field, 'scope', c.scope,
        'before_value', c.before_value, 'after_value', c.after_value,
        'source_id', c.source_id, 'source_title', s.title, 'source_url', s.source_url,
        'source_page', c.source_page, 'announced_on', c.announced_on, 'note', c.note,
        'state', c.state, 'sort_order', c.sort_order, 'updated_at', c.updated_at
      ) order by u.name, c.sort_order, c.created_at)
      from public.edu_university_changes c
      join public.edu_universities u on u.id = c.university_id
      join public.edu_admission_sources s on s.id = c.source_id
      where c.admission_year = p_year and (p_university_id is null or c.university_id = p_university_id)
    ), '[]'::jsonb),
    'sources', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'university', s.university, 'title', s.title,
        'source_url', s.source_url, 'announced_on', s.announced_on) order by s.university, s.announced_on desc nulls last)
      from public.edu_admission_sources s
      where s.admission_year = p_year
        and (p_university_id is null or s.university = (select name from public.edu_universities where id = p_university_id))
    ), '[]'::jsonb)
  );
end $$;

-- p_id 가 null 이면 새로 등록, 아니면 수정. 출처는 같은 학년도·같은 대학의 공식 출처만 허용.
create function public.edu_admin_save_university_change(p_id uuid, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_univ uuid; v_year integer; v_src uuid; v_src_univ text; v_src_year integer; v_name text; v_id uuid;
  v_state text;
begin
  perform public.edu_admin_require();
  if jsonb_typeof(p_payload) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'invalid_payload';
  end if;
  v_univ := (p_payload->>'university_id')::uuid;
  v_year := (p_payload->>'admission_year')::integer;
  v_src := (p_payload->>'source_id')::uuid;
  v_state := coalesce(nullif(p_payload->>'state', ''), 'draft');
  select name into v_name from public.edu_universities where id = v_univ;
  if v_name is null then raise exception using errcode = '23503', message = 'university_not_found'; end if;
  select university, admission_year into v_src_univ, v_src_year from public.edu_admission_sources where id = v_src;
  if v_src_univ is null then raise exception using errcode = '23503', message = 'source_not_found'; end if;
  if v_src_univ <> v_name or v_src_year <> v_year then
    raise exception using errcode = '22023', message = 'source_mismatch', hint = '같은 대학·학년도의 출처만 연결';
  end if;
  if p_id is null then
    insert into public.edu_university_changes (university_id, admission_year, category, field, scope,
      before_value, after_value, source_id, source_page, announced_on, note, state, sort_order)
    values (v_univ, v_year, btrim(p_payload->>'category'), btrim(p_payload->>'field'),
      nullif(btrim(p_payload->>'scope'), ''), nullif(btrim(p_payload->>'before_value'), ''),
      nullif(btrim(p_payload->>'after_value'), ''), v_src, nullif(btrim(p_payload->>'source_page'), ''),
      nullif(p_payload->>'announced_on', '')::date, nullif(btrim(p_payload->>'note'), ''), v_state,
      coalesce((p_payload->>'sort_order')::integer,
        (select coalesce(max(sort_order), 0) + 1 from public.edu_university_changes where university_id = v_univ and admission_year = v_year)))
    returning id into v_id;
  else
    update public.edu_university_changes set
      university_id = v_univ, admission_year = v_year, category = btrim(p_payload->>'category'),
      field = btrim(p_payload->>'field'), scope = nullif(btrim(p_payload->>'scope'), ''),
      before_value = nullif(btrim(p_payload->>'before_value'), ''), after_value = nullif(btrim(p_payload->>'after_value'), ''),
      source_id = v_src, source_page = nullif(btrim(p_payload->>'source_page'), ''),
      announced_on = nullif(p_payload->>'announced_on', '')::date, note = nullif(btrim(p_payload->>'note'), ''),
      state = v_state, sort_order = coalesce((p_payload->>'sort_order')::integer, sort_order), updated_at = now()
    where id = p_id returning id into v_id;
    if v_id is null then raise exception using errcode = '23503', message = 'change_not_found'; end if;
  end if;
  return jsonb_build_object('id', v_id, 'state', v_state);
end $$;

-- 공개(published) ↔ 비공개(draft) 전환. 삭제 대신 이것으로 되돌린다.
create function public.edu_admin_set_university_change_state(p_id uuid, p_state text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform public.edu_admin_require();
  if p_state not in ('draft', 'published') then
    raise exception using errcode = '22023', message = 'invalid_state';
  end if;
  update public.edu_university_changes set state = p_state, updated_at = now() where id = p_id returning id into v_id;
  if v_id is null then raise exception using errcode = '23503', message = 'change_not_found'; end if;
  return jsonb_build_object('id', v_id, 'state', p_state);
end $$;

revoke all on function public.edu_admin_list_university_changes(integer, uuid) from public, anon;
revoke all on function public.edu_admin_save_university_change(uuid, jsonb) from public, anon;
revoke all on function public.edu_admin_set_university_change_state(uuid, text) from public, anon;
grant execute on function public.edu_admin_list_university_changes(integer, uuid) to authenticated;
grant execute on function public.edu_admin_save_university_change(uuid, jsonb) to authenticated;
grant execute on function public.edu_admin_set_university_change_state(uuid, text) to authenticated;

commit;
