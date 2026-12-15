-- 학과 단위 입시자료 1단계: 정시 군(가·나·다) + 입시결과(입결) 저장소 (서강대 시범 자료)
-- - 기존 행·함수 동작은 바꾸지 않는다. 전형 표에 csat_group 열(null 허용)만 더하고, 전형 기록 응답에 그 값을 추가한다.
-- - 입결(edu_admission_results)은 유료 자료 후보이므로 공개 조회 경로가 없다: RLS 정책 없음, anon·authenticated 표 권한 없음.
--   원장만 edu_admin_ 함수로 등록·조회한다. 공개(유료 회원) 조회는 무료/유료 권한을 만든 뒤 별도 마이그레이션으로 연다.
-- - 입결 게시(state='published')는 원문 대조가 끝난 행(review_status='verified')만 가능하다(트리거로 강제).
-- - 원문에 없는 값은 빈 칸(null)으로 둔다. 서버는 값을 계산하거나 채우지 않는다.
-- 되돌리기: supabase/rollback/20261219_admission_results_rollback.sql (입결 표는 지우지 않고 이름만 바꿔 보존)

begin;

-- 1. 정시 군 ----------------------------------------------------------------------
alter table public.edu_admission_programs
  add column csat_group text,
  add constraint edu_admission_programs_csat_group_check check (csat_group is null
    or (csat_group in ('ga', 'na', 'da') and round = 'jeongsi'));

-- 전형 기록 응답에 csat_group 추가 (서명·나머지 키는 20261218090000 과 동일)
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
    'review_status', p.review_status, 'source_page', p.source_page, 'doc_version', p.doc_version,
    'correction_notice', p.correction_notice, 'csat_group', p.csat_group,
    'source', (select public.edu_source_record(s) from public.edu_admission_sources s where s.id = p.source_id),
    'changes', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'field', c.field, 'before_value', c.before_value, 'after_value', c.after_value,
        'announced_on', c.announced_on, 'note', c.note, 'version', c.version,
        'source', (select public.edu_source_record(s) from public.edu_admission_sources s where s.id = c.source_id))
        order by c.announced_on desc nulls last, c.created_at desc)
      from public.edu_admission_changes c where c.program_id = p.id), '[]'::jsonb))
  || case when p_admin then jsonb_build_object('state', p.state, 'version', p.version, 'source_id', p.source_id,
                                               'created_at', p.created_at, 'source_excerpt', p.source_excerpt) else '{}'::jsonb end
$$;

-- 정시 군 일괄 지정: 전형 자연 키(대학·학년도·캠퍼스·모집단위·전형명·단계)로 찾아 csat_group 만 바꾼다.
-- 다른 칸·상태·버전은 건드리지 않는다. 오류가 한 행이라도 있거나 미리보기면 전체 취소.
create function public.edu_admin_set_csat_groups(p_items jsonb, p_dry_run boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  it jsonb; n integer; v_id uuid; v_round text; v_cur text; v_group text;
  v_errors jsonb := '[]'; v_set integer := 0; v_same integer := 0; v_status text;
begin
  perform public.edu_admin_require();
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 3000 then
    raise exception using errcode = '22023', message = 'invalid_payload', hint = '배열, 3000행 이하';
  end if;
  begin
    for it, n in select value, ordinality from jsonb_array_elements(p_items) with ordinality loop
      begin
        v_group := nullif(btrim(it->>'csat_group'), '');
        if v_group is not null and v_group not in ('ga', 'na', 'da') then
          raise exception using errcode = '22023', message = 'invalid_csat_group', detail = v_group;
        end if;
        select pr.id, pr.round, pr.csat_group into v_id, v_round, v_cur
          from public.edu_admission_programs pr join public.edu_universities u on u.id = pr.university_id
          where u.name = btrim(it->>'university') and pr.admission_year = (it->>'admission_year')::integer
            and coalesce(pr.campus, '') = coalesce(nullif(btrim(it->>'campus'), ''), '') and pr.unit = btrim(it->>'unit')
            and pr.program_name = btrim(it->>'program_name') and pr.doc_stage = it->>'doc_stage' and pr.state <> 'trashed';
        if v_id is null then raise exception using errcode = '23503', message = 'program_not_found'; end if;
        if v_group is not null and v_round <> 'jeongsi' then
          raise exception using errcode = '22023', message = 'csat_group_requires_jeongsi';
        end if;
        if v_cur is not distinct from v_group then v_same := v_same + 1;
        else update public.edu_admission_programs set csat_group = v_group where id = v_id; v_set := v_set + 1; end if;
      exception when others then
        v_errors := v_errors || jsonb_build_object('row', n, 'code', sqlstate, 'message', sqlerrm);
      end;
      v_id := null;
    end loop;
    if jsonb_array_length(v_errors) > 0 or coalesce(p_dry_run, true) then
      raise exception using errcode = 'P0001', message = 'edu_import_rollback';
    end if;
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'edu_import_rollback' then raise; end if;
  end;
  v_status := case when jsonb_array_length(v_errors) > 0 then 'invalid' when coalesce(p_dry_run, true) then 'dry_run' else 'ok' end;
  return jsonb_build_object('status', v_status, 'applied', v_status = 'ok',
    'counts', jsonb_build_object('set', v_set, 'unchanged', v_same), 'errors', v_errors);
end;
$$;
revoke all on function public.edu_admin_set_csat_groups(jsonb, boolean) from public, anon;
grant execute on function public.edu_admin_set_csat_groups(jsonb, boolean) to authenticated;

-- 2. 입시결과(입결) ---------------------------------------------------------------
create table public.edu_admission_results (
  id               uuid primary key default gen_random_uuid(),
  university_id    uuid not null references public.edu_universities(id) on delete restrict,
  result_year      integer not null check (result_year between 2015 and 2100),
  campus           text check (campus is null or char_length(campus) <= 80),
  unit             text not null check (btrim(unit) <> '' and char_length(unit) <= 200),
  round            text not null check (round in ('susi', 'jeongsi')),
  program_type     text not null check (program_type in ('school_record', 'comprehensive', 'essay', 'practical', 'special', 'csat', 'other')),
  program_name     text not null check (btrim(program_name) <> '' and char_length(program_name) <= 200),
  csat_group       text check (csat_group is null or (csat_group in ('ga', 'na', 'da') and round = 'jeongsi')),
  quota            integer check (quota >= 0),
  applicants       integer check (applicants >= 0),
  competition_rate numeric(8, 2) check (competition_rate >= 0),
  first_cut_50     numeric(8, 2) check (first_cut_50 >= 0),
  first_cut_70     numeric(8, 2) check (first_cut_70 >= 0),
  final_cut_50     numeric(8, 2) check (final_cut_50 >= 0),
  final_cut_70     numeric(8, 2) check (final_cut_70 >= 0),
  score_basis      text check (score_basis is null or char_length(score_basis) <= 200),
  extra_admits     integer check (extra_admits >= 0),
  fill_rate        numeric(7, 1) check (fill_rate >= 0),
  source_title     text not null check (btrim(source_title) <> '' and char_length(source_title) <= 300),
  source_url       text not null check (source_url ~ '^https://[^\s]+$' and char_length(source_url) <= 1000),
  source_page      text check (source_page is null or (char_length(source_page) <= 40 and source_page ~ '^[0-9]+(\s*[-~,]\s*[0-9]+)*$')),
  verified_on      date,
  note             text check (note is null or char_length(note) <= 2000),
  review_status    text not null default 'unconfirmed'
                   check (review_status in ('verified', 'unconfirmed', 'source_conflict', 'needs_university')),
  review_note      text check (review_note is null or char_length(review_note) <= 2000),
  state            text not null default 'draft' check (state in ('draft', 'published', 'trashed')),
  version          bigint not null default 1,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  published_at     timestamptz
);
create unique index edu_admission_results_key on public.edu_admission_results
  (university_id, result_year, coalesce(campus, ''), unit, round, program_name, coalesce(csat_group, ''))
  where state <> 'trashed';
create index edu_admission_results_university_year on public.edu_admission_results (university_id, result_year);
alter table public.edu_admission_results enable row level security;
-- 정책 없음 + 표 권한 회수: 원장 함수(security definer) 외에는 읽기·쓰기 불가
revoke all on table public.edu_admission_results from public, anon, authenticated;

-- 원문 대조가 끝난(verified) 입결만 게시할 수 있다. 어떤 경로(SQL 편집기·service_role)로도 우회되지 않는다.
create function public.edu_admission_result_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.state = 'published' and new.review_status <> 'verified' then
    raise exception using errcode = '22023', message = 'result_not_verified', detail = new.review_status,
      hint = '원문 대조가 끝난(검증완료) 입결만 게시할 수 있습니다.';
  end if;
  return new;
end;
$$;
revoke all on function public.edu_admission_result_guard() from public, anon, authenticated;
create trigger edu_admission_result_guard before insert or update on public.edu_admission_results
  for each row execute function public.edu_admission_result_guard();

create function public.edu_admission_result_record(r public.edu_admission_results) returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(r) - 'university_id'
    || jsonb_build_object('university', (select u.name from public.edu_universities u where u.id = r.university_id))
$$;
revoke all on function public.edu_admission_result_record(public.edu_admission_results) from public, anon, authenticated;

-- 입결 일괄 등록: 새 행은 항상 draft. 같은 키가 있으면 값이 같을 때 unchanged, 다르면 conflict(덮어쓰지 않음).
-- 한 행이라도 오류면 전체 취소. 미리보기(p_dry_run)는 결과만 돌려주고 취소.
create function public.edu_admin_import_results(p_rows jsonb, p_dry_run boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  it jsonb; n integer; k text; v_uid uuid; v_status text;
  cur public.edu_admission_results%rowtype; neu public.edu_admission_results%rowtype;
  v_errors jsonb := '[]'; v_conflicts jsonb := '[]'; v_created integer := 0; v_same integer := 0;
  v_allowed text[] := array['university', 'result_year', 'campus', 'unit', 'round', 'program_type', 'program_name', 'csat_group',
    'quota', 'applicants', 'competition_rate', 'first_cut_50', 'first_cut_70', 'final_cut_50', 'final_cut_70', 'score_basis',
    'extra_admits', 'fill_rate', 'source_title', 'source_url', 'source_page', 'verified_on', 'note', 'review_status', 'review_note'];
begin
  perform public.edu_admin_require();
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 3000 then
    raise exception using errcode = '22023', message = 'invalid_payload', hint = '배열, 3000행 이하';
  end if;
  perform pg_advisory_xact_lock(hashtext('edu_admission_results_import'));
  begin
    for it, n in select value, ordinality from jsonb_array_elements(p_rows) with ordinality loop
      begin
        if jsonb_typeof(it) <> 'object' then raise exception using errcode = '22023', message = 'invalid_row'; end if;
        for k in select jsonb_object_keys(it) loop
          if k <> all (v_allowed) then raise exception using errcode = '22023', message = 'invalid_field', detail = k; end if;
        end loop;
        select id into v_uid from public.edu_universities where name = btrim(it->>'university');
        if v_uid is null then
          raise exception using errcode = '23503', message = 'university_not_found', detail = coalesce(it->>'university', '');
        end if;
        neu := jsonb_populate_record(null::public.edu_admission_results, it - 'university');
        neu.university_id := v_uid;
        neu.campus := nullif(btrim(neu.campus), ''); neu.unit := btrim(neu.unit); neu.program_name := btrim(neu.program_name);
        neu.csat_group := nullif(btrim(neu.csat_group), '');
        neu.review_status := coalesce(nullif(neu.review_status, ''), 'unconfirmed');
        if neu.review_status in ('verified') then
          -- 일괄 등록으로는 검증완료를 받지 않는다: 원장이 원문 대조 후 개별로 바꾼다.
          raise exception using errcode = '22023', message = 'verified_not_importable';
        end if;
        select * into cur from public.edu_admission_results r
          where r.university_id = v_uid and r.result_year = neu.result_year and coalesce(r.campus, '') = coalesce(neu.campus, '')
            and r.unit = neu.unit and r.round = neu.round and r.program_name = neu.program_name
            and coalesce(r.csat_group, '') = coalesce(neu.csat_group, '') and r.state <> 'trashed';
        if found then
          if (cur.program_type, cur.quota, cur.applicants, cur.competition_rate, cur.first_cut_50, cur.first_cut_70, cur.final_cut_50,
              cur.final_cut_70, cur.score_basis, cur.extra_admits, cur.fill_rate, cur.source_url, cur.source_page)
             is not distinct from
             (neu.program_type, neu.quota, neu.applicants, neu.competition_rate, neu.first_cut_50, neu.first_cut_70, neu.final_cut_50,
              neu.final_cut_70, neu.score_basis, neu.extra_admits, neu.fill_rate, neu.source_url, neu.source_page) then
            v_same := v_same + 1;
          else
            v_conflicts := v_conflicts || jsonb_build_object('row', n, 'id', cur.id,
              'key', concat_ws(' / ', it->>'university', neu.result_year, neu.unit, neu.program_name, neu.csat_group));
          end if;
        else
          insert into public.edu_admission_results(university_id, result_year, campus, unit, round, program_type, program_name,
            csat_group, quota, applicants, competition_rate, first_cut_50, first_cut_70, final_cut_50, final_cut_70, score_basis,
            extra_admits, fill_rate, source_title, source_url, source_page, verified_on, note, review_status, review_note)
          values (neu.university_id, neu.result_year, neu.campus, neu.unit, neu.round, neu.program_type, neu.program_name,
            neu.csat_group, neu.quota, neu.applicants, neu.competition_rate, neu.first_cut_50, neu.first_cut_70, neu.final_cut_50,
            neu.final_cut_70, nullif(btrim(neu.score_basis), ''), neu.extra_admits, neu.fill_rate, btrim(neu.source_title),
            btrim(neu.source_url), nullif(btrim(neu.source_page), ''), neu.verified_on, nullif(btrim(neu.note), ''),
            neu.review_status, nullif(btrim(neu.review_note), ''));
          v_created := v_created + 1;
        end if;
      exception when others then
        v_errors := v_errors || jsonb_build_object('row', n, 'code', sqlstate, 'message', sqlerrm);
      end;
      v_uid := null;
    end loop;
    if jsonb_array_length(v_errors) > 0 or coalesce(p_dry_run, true) then
      raise exception using errcode = 'P0001', message = 'edu_import_rollback';
    end if;
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'edu_import_rollback' then raise; end if;
  end;
  v_status := case when jsonb_array_length(v_errors) > 0 then 'invalid' when coalesce(p_dry_run, true) then 'dry_run' else 'ok' end;
  return jsonb_build_object('status', v_status, 'applied', v_status = 'ok',
    'counts', jsonb_build_object('created', v_created, 'unchanged', v_same, 'conflict', jsonb_array_length(v_conflicts)),
    'errors', v_errors, 'conflicts', v_conflicts);
end;
$$;
revoke all on function public.edu_admin_import_results(jsonb, boolean) from public, anon;
grant execute on function public.edu_admin_import_results(jsonb, boolean) to authenticated;

-- 원장 조회: 대학·결과 학년도로 거른 입결 목록 (휴지통 제외)
create function public.edu_admin_list_results(p_university text, p_year integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.edu_admin_require();
  return coalesce((select jsonb_agg(public.edu_admission_result_record(r)
      order by r.result_year desc, r.round, r.program_name, r.unit)
    from public.edu_admission_results r join public.edu_universities u on u.id = r.university_id
    where r.state <> 'trashed' and (p_university is null or u.name = p_university)
      and (p_year is null or r.result_year = p_year)), '[]'::jsonb);
end;
$$;
revoke all on function public.edu_admin_list_results(text, integer) from public, anon;
grant execute on function public.edu_admin_list_results(text, integer) to authenticated;

commit;
