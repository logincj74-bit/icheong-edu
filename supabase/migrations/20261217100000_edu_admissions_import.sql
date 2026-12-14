-- 공식 대학입시 자료 일괄 등록·검증: edu_admin_import_admissions(p_payload jsonb, p_dry_run boolean)
--
-- 전제: 20261217090000_edu_mbti_operation_slugs 적용 후. 기존 마이그레이션은 다시 실행하지 않는다.
-- 규격: docs/ADMISSIONS_IMPORT.md, 변환 도구 scripts/admissions-csv-to-json.mjs
--
-- 설계
-- - 기존 대학·출처·전형·변경 테이블과 edu_admin_save_admission 의 검사를 그대로 재사용한다(새 테이블 없음).
-- - 자연 키로 기존 자료를 찾는다.
--     대학: name / 출처: (source_url, admission_year) / 전형: (대학, 학년도, 캠퍼스, 모집단위, 전형명, doc_stage) 휴지통 제외
--     변경: (전형, 항목, 이전값, 변경값, 출처)
-- - 없으면 새로 만든다(전형은 초안, 출처는 비공개). 있으면 덮어쓰지 않는다.
--     값이 같으면 unchanged, 다르면 conflict(다른 칸 이름 보고). 원장이 화면에서 확인해 수정한다.
-- - 빈 값·null 은 미확인으로 null 저장. 0 은 0.
-- - 한 행이라도 오류가 있거나 p_dry_run = true 이면 전체를 되돌리고 보고서만 돌려준다(원자적).
-- - 원장만(edu_admin_require). 최대 대학 500 / 출처 500 / 전형 3000 / 변경 3000 행.
--
-- 응답: {status: 'ok'|'dry_run'|'invalid', applied: boolean,
--        counts: {universities|sources|programs|changes: {created, existing|unchanged, conflict, skipped}},
--        errors: [{section, row, code, message}], conflicts: [{section, row, key, fields}]}
--
-- 되돌리기: drop function public.edu_admin_import_admissions(jsonb, boolean), public.edu_import_row(jsonb);

begin;

-- 행 정리: 객체가 아니면 22023, 빈 문자열("")은 null(미확인)
create function public.edu_import_row(p_row jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(p_row) is distinct from 'object' then raise exception using errcode = '22023', message = 'invalid_row'; end if;
  return (select coalesce(jsonb_object_agg(e.key, case when e.value = '""'::jsonb then 'null'::jsonb else e.value end), '{}')
          from jsonb_each(p_row) e);
end;
$$;
revoke all on function public.edu_import_row(jsonb) from public, anon, authenticated;

create function public.edu_admin_import_admissions(p_payload jsonb, p_dry_run boolean) returns jsonb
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

revoke all on function public.edu_admin_import_admissions(jsonb, boolean) from public, anon, authenticated;
grant execute on function public.edu_admin_import_admissions(jsonb, boolean) to authenticated;

commit;
