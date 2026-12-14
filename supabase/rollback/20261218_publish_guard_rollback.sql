-- 20261218090000_edu_admissions_publish_guard 되돌리기 (원장 승인 후 SQL Editor 에서 실행)
-- 1) 함수 5개를 이전 정의로 되돌리고 게시 차단·재검토 트리거 3개를 없앤다.
-- 2) 새 열은 검토·출처 정보가 하나도 없을 때만 지운다. 하나라도 있으면 열·제약을 그대로 두고 알림만 남긴다
--    (이전 함수는 새 열을 읽거나 덮어쓰지 않으므로 그대로 둬도 동작한다).
-- 기존 마이그레이션은 다시 실행하지 않는다. 운영 데이터(전형·출처 행)는 지우지 않는다.
begin;
drop trigger if exists edu_admission_publish_guard on public.edu_admission_programs;
drop function if exists public.edu_admission_publish_guard();
drop trigger if exists edu_admission_review_reset on public.edu_admission_programs;
drop function if exists public.edu_admission_review_reset();
drop trigger if exists edu_admission_source_review_reset on public.edu_admission_sources;
drop function if exists public.edu_admission_source_review_reset();

create or replace function public.edu_source_record(s public.edu_admission_sources) returns jsonb
language sql stable set search_path = '' as $$
  select case when s.id is null then null else jsonb_build_object(
    'id', s.id, 'university', s.university, 'admission_year', s.admission_year, 'title', s.title,
    'source_url', s.source_url, 'announced_on', s.announced_on, 'verified_at', s.verified_at,
    'publisher', s.publisher, 'doc_kind', s.doc_kind, 'published', s.published,
    'version', s.version, 'updated_at', s.updated_at) end
$$;

create or replace function public.edu_program_record(p public.edu_admission_programs, p_admin boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'university_id', p.university_id,
    'university', (select u.name from public.edu_universities u where u.id = p.university_id),
    'admission_year', p.admission_year, 'campus', p.campus, 'unit', p.unit, 'round', p.round,
    'program_type', p.program_type, 'program_name', p.program_name, 'quota', p.quota, 'method', p.method,
    'csat_minimum', p.csat_minimum, 'essay_date', p.essay_date, 'interview_date', p.interview_date,
    'schedule_note', p.schedule_note, 'doc_stage', p.doc_stage, 'verified_on', p.verified_on,
    'updated_at', p.updated_at, 'published_at', p.published_at,
    'source', (select public.edu_source_record(s) from public.edu_admission_sources s where s.id = p.source_id),
    'changes', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'field', c.field, 'before_value', c.before_value, 'after_value', c.after_value,
        'announced_on', c.announced_on, 'note', c.note, 'version', c.version,
        'source', (select public.edu_source_record(s) from public.edu_admission_sources s where s.id = c.source_id))
        order by c.announced_on desc nulls last, c.created_at desc)
      from public.edu_admission_changes c where c.program_id = p.id), '[]'::jsonb))
  || case when p_admin then jsonb_build_object('state', p.state, 'version', p.version, 'source_id', p.source_id,
                                               'created_at', p.created_at) else '{}'::jsonb end
$$;

create or replace function public.edu_admin_save_admission(p_kind text, p_id uuid, p_values jsonb, p_expected_version bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v    jsonb := p_values;
  cur  bigint;
  st   text;
  rid  uuid;
  rec  jsonb;
  u    public.edu_universities%rowtype;
  s    public.edu_admission_sources%rowtype;
  p    public.edu_admission_programs%rowtype;
  c    public.edu_admission_changes%rowtype;
begin
  perform public.edu_admin_require();
  if p_kind not in ('university', 'source', 'program', 'change') then
    raise exception using errcode = '22023', message = 'invalid_kind';
  end if;
  if p_id is null and p_expected_version is not null then
    raise exception using errcode = '22023', message = 'version_not_allowed';
  end if;
  if p_id is not null and p_expected_version is null then
    raise exception using errcode = '22023', message = 'version_required';
  end if;

  if p_id is not null then
    case p_kind
      when 'university' then select version into cur from public.edu_universities where id = p_id for update;
      when 'source'     then select version into cur from public.edu_admission_sources where id = p_id for update;
      when 'program'    then select version, state into cur, st from public.edu_admission_programs where id = p_id for update;
      when 'change'     then select version into cur from public.edu_admission_changes where id = p_id for update;
    end case;
    if cur is null then raise exception using errcode = 'P0002', message = 'not_found'; end if;
    if cur <> p_expected_version then
      raise exception using errcode = '40001', message = 'version_conflict',
        hint = '다른 기기에서 먼저 수정되었습니다. 목록을 새로고침해 주세요.';
    end if;
    if st = 'trashed' then
      raise exception using errcode = '22023', message = 'record_trashed', hint = '휴지통의 전형은 복원한 뒤 수정해 주세요.';
    end if;
  end if;

  begin
    if p_kind = 'university' then
      perform public.edu_require_keys(v, array['name', 'region', 'homepage_url', 'admission_url']);
      if p_id is null then
        insert into public.edu_universities(name, region, homepage_url, admission_url)
          values (btrim(v->>'name'), nullif(btrim(v->>'region'), ''), nullif(btrim(v->>'homepage_url'), ''),
                  nullif(btrim(v->>'admission_url'), ''))
          returning * into u;
      else
        update public.edu_universities set name = btrim(v->>'name'), region = nullif(btrim(v->>'region'), ''),
          homepage_url = nullif(btrim(v->>'homepage_url'), ''), admission_url = nullif(btrim(v->>'admission_url'), ''),
          version = version + 1, updated_at = now()
        where id = p_id returning * into u;
      end if;
      rid := u.id;
      rec := jsonb_build_object('id', u.id, 'name', u.name, 'region', u.region, 'homepage_url', u.homepage_url,
                                'admission_url', u.admission_url, 'version', u.version, 'updated_at', u.updated_at);

    elsif p_kind = 'source' then
      perform public.edu_require_keys(v, array['university', 'admission_year', 'title', 'source_url', 'announced_on',
                                                'verified_at', 'publisher', 'doc_kind']);
      if p_id is null then
        insert into public.edu_admission_sources(university, admission_year, title, source_url, announced_on, verified_at,
                                                 publisher, doc_kind, published)
          values (nullif(btrim(v->>'university'), ''), (v->>'admission_year')::integer, btrim(v->>'title'),
                  btrim(v->>'source_url'), (v->>'announced_on')::date, (v->>'verified_at')::timestamptz,
                  v->>'publisher', v->>'doc_kind', false)
          returning * into s;
      else
        update public.edu_admission_sources set university = nullif(btrim(v->>'university'), ''),
          admission_year = (v->>'admission_year')::integer, title = btrim(v->>'title'), source_url = btrim(v->>'source_url'),
          announced_on = (v->>'announced_on')::date, verified_at = (v->>'verified_at')::timestamptz,
          publisher = v->>'publisher', doc_kind = v->>'doc_kind', version = version + 1, updated_at = now()
        where id = p_id returning * into s;
      end if;
      if s.title is null or s.title = '' then raise exception using errcode = '23514', message = 'title_required'; end if;
      rid := s.id; rec := public.edu_source_record(s);

    elsif p_kind = 'program' then
      perform public.edu_require_keys(v, array['university_id', 'admission_year', 'campus', 'unit', 'round', 'program_type',
        'program_name', 'quota', 'method', 'csat_minimum', 'essay_date', 'interview_date', 'schedule_note', 'doc_stage',
        'source_id', 'verified_on']);
      if p_id is null then
        insert into public.edu_admission_programs(university_id, admission_year, campus, unit, round, program_type,
          program_name, quota, method, csat_minimum, essay_date, interview_date, schedule_note, doc_stage, source_id, verified_on)
        values ((v->>'university_id')::uuid, (v->>'admission_year')::integer, nullif(btrim(v->>'campus'), ''),
          btrim(v->>'unit'), v->>'round', v->>'program_type', btrim(v->>'program_name'), (v->>'quota')::integer,
          nullif(btrim(v->>'method'), ''), nullif(btrim(v->>'csat_minimum'), ''), (v->>'essay_date')::date,
          (v->>'interview_date')::date, nullif(btrim(v->>'schedule_note'), ''), v->>'doc_stage',
          (v->>'source_id')::uuid, (v->>'verified_on')::date)
        returning * into p;
      else
        update public.edu_admission_programs set university_id = (v->>'university_id')::uuid,
          admission_year = (v->>'admission_year')::integer, campus = nullif(btrim(v->>'campus'), ''), unit = btrim(v->>'unit'),
          round = v->>'round', program_type = v->>'program_type', program_name = btrim(v->>'program_name'),
          quota = (v->>'quota')::integer, method = nullif(btrim(v->>'method'), ''),
          csat_minimum = nullif(btrim(v->>'csat_minimum'), ''), essay_date = (v->>'essay_date')::date,
          interview_date = (v->>'interview_date')::date, schedule_note = nullif(btrim(v->>'schedule_note'), ''),
          doc_stage = v->>'doc_stage', source_id = (v->>'source_id')::uuid, verified_on = (v->>'verified_on')::date,
          state = 'draft', published_at = null, version = version + 1, updated_at = now()
        where id = p_id returning * into p;
      end if;
      rid := p.id; rec := public.edu_program_record(p, true);

    else -- change
      perform public.edu_require_keys(v, array['program_id', 'field', 'before_value', 'after_value', 'source_id',
                                                'announced_on', 'note']);
      if p_id is null then
        insert into public.edu_admission_changes(program_id, field, before_value, after_value, source_id, announced_on, note)
          values ((v->>'program_id')::uuid, btrim(v->>'field'), nullif(v->>'before_value', ''), nullif(v->>'after_value', ''),
                  (v->>'source_id')::uuid, (v->>'announced_on')::date, nullif(btrim(v->>'note'), ''))
          returning * into c;
      else
        update public.edu_admission_changes set program_id = (v->>'program_id')::uuid, field = btrim(v->>'field'),
          before_value = nullif(v->>'before_value', ''), after_value = nullif(v->>'after_value', ''),
          source_id = (v->>'source_id')::uuid, announced_on = (v->>'announced_on')::date,
          note = nullif(btrim(v->>'note'), ''), version = version + 1
        where id = p_id returning * into c;
      end if;
      rid := c.id;
      rec := jsonb_build_object('id', c.id, 'program_id', c.program_id, 'field', c.field, 'before_value', c.before_value,
        'after_value', c.after_value, 'source_id', c.source_id, 'announced_on', c.announced_on, 'note', c.note,
        'version', c.version);
    end if;
  exception
    when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or numeric_value_out_of_range then
      raise exception using errcode = '22023', message = 'invalid_value';
    when not_null_violation then
      raise exception using errcode = '23514', message = 'required_value', detail = sqlerrm;
    when foreign_key_violation then
      raise exception using errcode = '23503', message = 'reference_not_found', hint = '대학·출처·전형을 먼저 등록해 주세요.';
  end;
  return jsonb_build_object('status', 'ok', 'id', rid, 'record', rec);
end;
$$;

create or replace function public.edu_admin_admission_action(p_kind text, p_id uuid, p_action text, p_expected_version bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  cur bigint;
  st  text;
  p   public.edu_admission_programs%rowtype;
begin
  perform public.edu_admin_require();
  if p_expected_version is null then raise exception using errcode = '22023', message = 'version_required'; end if;
  case p_kind
    when 'program'    then select version, state into cur, st from public.edu_admission_programs where id = p_id for update;
    when 'source'     then select version, case when published then 'published' else 'draft' end into cur, st
                           from public.edu_admission_sources where id = p_id for update;
    when 'change'     then select version into cur from public.edu_admission_changes where id = p_id for update;
    when 'university' then select version into cur from public.edu_universities where id = p_id for update;
    else raise exception using errcode = '22023', message = 'invalid_kind';
  end case;
  if cur is null then raise exception using errcode = 'P0002', message = 'not_found'; end if;
  if cur <> p_expected_version then
    raise exception using errcode = '40001', message = 'version_conflict', hint = '목록을 새로고침해 주세요.';
  end if;

  if p_kind = 'program' then
    if not ((p_action = 'publish' and st = 'draft') or (p_action = 'unpublish' and st = 'published')
         or (p_action = 'trash' and st in ('draft', 'published')) or (p_action = 'restore' and st = 'trashed')) then
      raise exception using errcode = '22023', message = case when p_action in ('publish', 'unpublish', 'trash', 'restore')
        then 'invalid_transition' else 'invalid_action' end;
    end if;
    begin
      update public.edu_admission_programs set
        state = case p_action when 'publish' then 'published' when 'trash' then 'trashed' else 'draft' end,
        published_at = case when p_action = 'publish' then now() else null end,
        version = version + 1, updated_at = now()
      where id = p_id returning * into p;
    exception when unique_violation then
      raise exception using errcode = '23505', message = 'duplicate',
        hint = '같은 대학·학년도·모집단위·전형이 이미 있습니다. 기존 전형을 정리한 뒤 복원해 주세요.';
    end;
    return jsonb_build_object('status', 'ok', 'record', public.edu_program_record(p, true));
  elsif p_kind = 'source' then
    if p_action not in ('publish', 'unpublish') then raise exception using errcode = '22023', message = 'invalid_action'; end if;
    update public.edu_admission_sources set published = (p_action = 'publish'), version = version + 1, updated_at = now()
      where id = p_id;
  elsif p_kind = 'change' then
    if p_action <> 'delete' then raise exception using errcode = '22023', message = 'invalid_action'; end if;
    delete from public.edu_admission_changes where id = p_id;
  else
    if p_action <> 'delete' then raise exception using errcode = '22023', message = 'invalid_action'; end if;
    if exists (select 1 from public.edu_admission_programs where university_id = p_id) then
      raise exception using errcode = '23503', message = 'university_in_use', hint = '연결된 전형이 있어 삭제할 수 없습니다.';
    end if;
    delete from public.edu_universities where id = p_id;
  end if;
  return jsonb_build_object('status', 'ok');
end;
$$;

create or replace function public.edu_admin_import_admissions(p_payload jsonb, p_dry_run boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_errors    jsonb := '[]';
  v_conflicts jsonb := '[]';
  v_counts    jsonb := jsonb_build_object(
    'universities', jsonb_build_object('created', 0, 'existing', 0),
    'sources',      jsonb_build_object('created', 0, 'existing', 0),
    'programs',     jsonb_build_object('created', 0, 'unchanged', 0, 'conflict', 0),
    'changes',      jsonb_build_object('created', 0, 'skipped', 0));
  it      jsonb;
  n       integer;
  v_id    uuid;
  v_uid   uuid;
  v_sid   uuid;
  v_pid   uuid;
  p       public.edu_admission_programs%rowtype;
  v_diff  text[];
  k       text;
  v_status text;
begin
  perform public.edu_admin_require();
  if jsonb_typeof(p_payload) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'invalid_payload';
  end if;
  for k in select jsonb_object_keys(p_payload) loop
    if k <> all (array['universities', 'sources', 'programs', 'changes']) then
      raise exception using errcode = '22023', message = 'invalid_field', detail = k;
    end if;
  end loop;
  if coalesce(jsonb_typeof(p_payload->'universities'), 'array') <> 'array' or coalesce(jsonb_typeof(p_payload->'sources'), 'array') <> 'array'
     or coalesce(jsonb_typeof(p_payload->'programs'), 'array') <> 'array' or coalesce(jsonb_typeof(p_payload->'changes'), 'array') <> 'array'
     or jsonb_array_length(coalesce(p_payload->'universities', '[]')) > 500 or jsonb_array_length(coalesce(p_payload->'sources', '[]')) > 500
     or jsonb_array_length(coalesce(p_payload->'programs', '[]')) > 3000 or jsonb_array_length(coalesce(p_payload->'changes', '[]')) > 3000 then
    raise exception using errcode = '22023', message = 'invalid_payload', hint = '각 목록은 배열이며 대학·출처 500, 전형·변경 3000행 이하입니다.';
  end if;
  perform pg_advisory_xact_lock(hashtext('edu_admissions_import'));

  begin  -- 이 블록 안의 변경은 오류나 미리보기면 통째로 되돌린다.
    -- 1. 대학
    for it, n in select value, ordinality from jsonb_array_elements(coalesce(p_payload->'universities', '[]')) with ordinality loop
      begin
        it := public.edu_import_row(it);
        select id into v_id from public.edu_universities where name = btrim(it->>'name');
        if found then
          v_counts := jsonb_set(v_counts, '{universities,existing}', to_jsonb((v_counts#>>'{universities,existing}')::int + 1));
        else
          perform public.edu_admin_save_admission('university', null, it, null);
          v_counts := jsonb_set(v_counts, '{universities,created}', to_jsonb((v_counts#>>'{universities,created}')::int + 1));
        end if;
      exception when others then
        v_errors := v_errors || jsonb_build_object('section', 'universities', 'row', n, 'code', sqlstate, 'message', sqlerrm);
      end;
    end loop;

    -- 2. 출처
    for it, n in select value, ordinality from jsonb_array_elements(coalesce(p_payload->'sources', '[]')) with ordinality loop
      begin
        it := public.edu_import_row(it);
        select id into v_id from public.edu_admission_sources
          where source_url = btrim(it->>'source_url') and admission_year = (it->>'admission_year')::integer;
        if found then
          v_counts := jsonb_set(v_counts, '{sources,existing}', to_jsonb((v_counts#>>'{sources,existing}')::int + 1));
        else
          perform public.edu_admin_save_admission('source', null, it, null);
          v_counts := jsonb_set(v_counts, '{sources,created}', to_jsonb((v_counts#>>'{sources,created}')::int + 1));
        end if;
      exception when others then
        v_errors := v_errors || jsonb_build_object('section', 'sources', 'row', n, 'code', sqlstate, 'message', sqlerrm);
      end;
    end loop;

    -- 3. 전형: university(이름)·source_url 로 연결
    for it, n in select value, ordinality from jsonb_array_elements(coalesce(p_payload->'programs', '[]')) with ordinality loop
      begin
        it := public.edu_import_row(it);
        select id into v_uid from public.edu_universities where name = btrim(it->>'university');
        if v_uid is null then
          raise exception using errcode = '23503', message = 'university_not_found', detail = coalesce(it->>'university', '');
        end if;
        select id into v_sid from public.edu_admission_sources
          where source_url = btrim(it->>'source_url') and admission_year = (it->>'admission_year')::integer;
        if v_sid is null then
          raise exception using errcode = '23503', message = 'source_not_found', detail = coalesce(it->>'source_url', '');
        end if;
        select * into p from public.edu_admission_programs
          where university_id = v_uid and admission_year = (it->>'admission_year')::integer
            and coalesce(campus, '') = coalesce(nullif(btrim(it->>'campus'), ''), '') and unit = btrim(it->>'unit')
            and program_name = btrim(it->>'program_name') and doc_stage = it->>'doc_stage' and state <> 'trashed';
        if found then
          -- 값 비교 (빈 문자열 = null)
          v_diff := array[]::text[];
          if p.round is distinct from it->>'round' then v_diff := array_append(v_diff, 'round'); end if;
          if p.program_type is distinct from it->>'program_type' then v_diff := array_append(v_diff, 'program_type'); end if;
          if p.quota is distinct from (nullif(btrim(it->>'quota'), ''))::integer then v_diff := array_append(v_diff, 'quota'); end if;
          if p.method is distinct from nullif(btrim(it->>'method'), '') then v_diff := array_append(v_diff, 'method'); end if;
          if p.csat_minimum is distinct from nullif(btrim(it->>'csat_minimum'), '') then v_diff := array_append(v_diff, 'csat_minimum'); end if;
          if p.essay_date is distinct from (nullif(btrim(it->>'essay_date'), ''))::date then v_diff := array_append(v_diff, 'essay_date'); end if;
          if p.interview_date is distinct from (nullif(btrim(it->>'interview_date'), ''))::date then v_diff := array_append(v_diff, 'interview_date'); end if;
          if p.schedule_note is distinct from nullif(btrim(it->>'schedule_note'), '') then v_diff := array_append(v_diff, 'schedule_note'); end if;
          if p.source_id is distinct from v_sid then v_diff := array_append(v_diff, 'source_url'); end if;
          if p.verified_on is distinct from (nullif(btrim(it->>'verified_on'), ''))::date then v_diff := array_append(v_diff, 'verified_on'); end if;
          if cardinality(v_diff) = 0 then
            v_counts := jsonb_set(v_counts, '{programs,unchanged}', to_jsonb((v_counts#>>'{programs,unchanged}')::int + 1));
          else
            v_counts := jsonb_set(v_counts, '{programs,conflict}', to_jsonb((v_counts#>>'{programs,conflict}')::int + 1));
            v_conflicts := v_conflicts || jsonb_build_object('section', 'programs', 'row', n, 'id', p.id, 'state', p.state,
              'key', concat_ws(' / ', it->>'university', it->>'admission_year', it->>'campus', it->>'unit', it->>'program_name', it->>'doc_stage'),
              'fields', to_jsonb(v_diff));
          end if;
        else
          perform public.edu_admin_save_admission('program', null,
            (it - 'university' - 'source_url') || jsonb_build_object('university_id', v_uid, 'source_id', v_sid), null);
          v_counts := jsonb_set(v_counts, '{programs,created}', to_jsonb((v_counts#>>'{programs,created}')::int + 1));
        end if;
      exception when others then
        v_errors := v_errors || jsonb_build_object('section', 'programs', 'row', n, 'code', sqlstate, 'message', sqlerrm);
      end;
      v_uid := null; v_sid := null;
    end loop;

    -- 4. 변경 전후: 전형의 자연 키로 연결
    for it, n in select value, ordinality from jsonb_array_elements(coalesce(p_payload->'changes', '[]')) with ordinality loop
      begin
        it := public.edu_import_row(it);
        select pr.id into v_pid from public.edu_admission_programs pr join public.edu_universities u on u.id = pr.university_id
          where u.name = btrim(it->>'university') and pr.admission_year = (it->>'admission_year')::integer
            and coalesce(pr.campus, '') = coalesce(nullif(btrim(it->>'campus'), ''), '') and pr.unit = btrim(it->>'unit')
            and pr.program_name = btrim(it->>'program_name') and pr.doc_stage = it->>'doc_stage' and pr.state <> 'trashed';
        if v_pid is null then raise exception using errcode = '23503', message = 'program_not_found'; end if;
        select id into v_sid from public.edu_admission_sources
          where source_url = btrim(it->>'source_url') and admission_year = (it->>'admission_year')::integer;
        if v_sid is null then raise exception using errcode = '23503', message = 'source_not_found'; end if;
        if exists (select 1 from public.edu_admission_changes c where c.program_id = v_pid and c.field = btrim(it->>'field')
                   and c.before_value is not distinct from nullif(it->>'before_value', '')
                   and c.after_value is not distinct from nullif(it->>'after_value', '') and c.source_id = v_sid) then
          v_counts := jsonb_set(v_counts, '{changes,skipped}', to_jsonb((v_counts#>>'{changes,skipped}')::int + 1));
        else
          perform public.edu_admin_save_admission('change', null, jsonb_build_object('program_id', v_pid, 'field', it->>'field',
            'before_value', it->>'before_value', 'after_value', it->>'after_value', 'source_id', v_sid,
            'announced_on', nullif(it->>'announced_on', ''), 'note', it->>'note'), null);
          v_counts := jsonb_set(v_counts, '{changes,created}', to_jsonb((v_counts#>>'{changes,created}')::int + 1));
        end if;
      exception when others then
        v_errors := v_errors || jsonb_build_object('section', 'changes', 'row', n, 'code', sqlstate, 'message', sqlerrm);
      end;
      v_pid := null; v_sid := null;
    end loop;

    if jsonb_array_length(v_errors) > 0 or coalesce(p_dry_run, true) then
      raise exception using errcode = 'P0001', message = 'edu_import_rollback';
    end if;
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'edu_import_rollback' then raise; end if;
  end;

  v_status := case when jsonb_array_length(v_errors) > 0 then 'invalid' when coalesce(p_dry_run, true) then 'dry_run' else 'ok' end;
  return jsonb_build_object('status', v_status, 'applied', v_status = 'ok', 'counts', v_counts,
                            'errors', v_errors, 'conflicts', v_conflicts);
end;
$$;

do $$
declare v_prog boolean; v_src boolean;
begin
  select exists (select 1 from public.edu_admission_programs where review_status <> 'unconfirmed' or source_page is not null
                  or source_excerpt is not null or doc_version is not null or correction_notice) into v_prog;
  select exists (select 1 from public.edu_admission_sources where attachment_id is not null or doc_version is not null
                  or file_sha256 is not null or corrected_on is not null or supersedes_source_id is not null
                  or supersede_relation is not null) into v_src;
  if v_prog then
    raise notice '전형 검토 정보가 있어 열을 유지합니다 (edu_admission_programs.review_status 등)';
  else
    alter table public.edu_admission_programs drop constraint edu_admission_programs_review_evidence_check,
      drop column review_status, drop column source_page, drop column source_excerpt, drop column doc_version,
      drop column correction_notice;
  end if;
  if v_src then
    raise notice '출처 문서 버전 정보가 있어 열을 유지합니다 (edu_admission_sources.attachment_id 등)';
  else
    alter table public.edu_admission_sources drop column supersedes_source_id, drop column supersede_relation,
      drop column attachment_id, drop column doc_version, drop column file_sha256, drop column corrected_on;
  end if;
end $$;
commit;
