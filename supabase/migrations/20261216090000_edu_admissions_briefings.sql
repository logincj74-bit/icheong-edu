-- 대학입시 정보 DB와 주간 브리핑 관리
--
-- 전제: main 9371b5d (20261215090000 까지). 기존 마이그레이션은 다시 실행하지 않는다.
-- 규격: docs/edu-release-api-contract.md 1·2장.
--
-- 설계
-- 1. edu_universities: 대학 기본 정보. 공개 조회는 RPC 로만.
-- 2. edu_admission_sources(기존): 발행 기관·자료 종류·version·updated_at 열만 추가. 기존 행·공개 정책 유지.
-- 3. edu_admission_programs: 학년도·대학·캠퍼스·모집단위·전형. 공식 출처(source_id) 필수.
--    모집인원·전형방법·수능최저·논술/면접일은 확인된 경우에만 입력하고, 모르면 null(미확인)로 둔다.
--    doc_stage 로 시행계획(plan)·모집요강(guideline)을 구분한다. 상태 draft/published/trashed.
-- 4. edu_admission_changes: 전형의 변경 전후 기록(항목·이전값·변경값·출처·발표일).
-- 5. edu_briefings(기존): 학년도·대학 분류, version, updated_at, trashed_at, origin 열 추가.
--    기존 published 공개 정책과 app.js 의 직접 조회는 그대로 동작한다(휴지통 이동 시 published = false).
-- 6. 외부 자동화 등록 edu_ingest_briefing_draft: service_role 전용, 항상 초안, 원장이 손댄 브리핑은 덮어쓰지 않는다.
-- 7. 쓰기는 모두 edu_admin_require() (edu_admins UUID) 로 원장만. 이메일·메타데이터 미사용.
-- 8. 동시 수정: 행 잠금 후 expected_version 비교, 다르면 40001.
--
-- 오류: 42501 admin_required / 22023 invalid_* / 23505 duplicate / 23514 값 형식 / P0002 not_found / 40001 version_conflict
--
-- 운영 적용 전 확인 (읽기 전용):
--   select count(*) from pg_class where relname in ('edu_universities','edu_admission_programs','edu_admission_changes'); -- 0
--   select count(*) from public.edu_briefings where published and week_start is null;                                      -- 0
-- 되돌리기 (입시 DB 내용이 사라짐. 브리핑 기존 행은 남는다):
--   drop function public.edu_public_list_universities(text,integer,integer), public.edu_public_list_programs(jsonb,integer,integer),
--     public.edu_public_search_briefings(text,integer,text,integer,integer), public.edu_admin_list_admissions(text,jsonb,integer,integer),
--     public.edu_admin_save_admission(text,uuid,jsonb,bigint), public.edu_admin_admission_action(text,uuid,text,bigint),
--     public.edu_admin_list_briefings(text,integer,integer), public.edu_admin_save_briefing(uuid,jsonb,bigint),
--     public.edu_admin_briefing_action(uuid,text,bigint), public.edu_ingest_briefing_draft(jsonb),
--     public.edu_briefing_check(jsonb), public.edu_briefing_record(public.edu_briefings);
--   drop table public.edu_admission_changes, public.edu_admission_programs, public.edu_universities;
--   alter table public.edu_briefings drop constraint edu_briefings_trash_check, drop constraint edu_briefings_admission_year_check,
--     drop constraint edu_briefings_origin_check, drop column admission_year, drop column universities, drop column version,
--     drop column updated_at, drop column trashed_at, drop column origin;
--   alter table public.edu_admission_sources drop constraint edu_admission_sources_publisher_check,
--     drop constraint edu_admission_sources_doc_kind_check, drop column publisher, drop column doc_kind,
--     drop column version, drop column updated_at;

begin;

-- 1. 대학 ---------------------------------------------------------------------
create table public.edu_universities (
  id             uuid        not null default gen_random_uuid(),
  name           text        not null,
  region         text,
  homepage_url   text,
  admission_url  text,
  version        bigint      not null default 1,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint edu_universities_pkey primary key (id),
  constraint edu_universities_name_key unique (name),
  constraint edu_universities_name_check check (name = btrim(name) and char_length(name) between 1 and 80),
  constraint edu_universities_region_check check (region is null or char_length(region) between 1 and 40),
  constraint edu_universities_homepage_check check (homepage_url is null or homepage_url ~ '^https://'),
  constraint edu_universities_admission_url_check check (admission_url is null or admission_url ~ '^https://')
);

-- 2. 출처(기존 테이블에 열 추가) ---------------------------------------------
alter table public.edu_admission_sources
  add column publisher  text,
  add column doc_kind   text,
  add column version    bigint      not null default 1,
  add column updated_at timestamptz not null default now(),
  add constraint edu_admission_sources_publisher_check
    check (publisher is null or publisher in ('university', 'kcue', 'moe', 'adiga', 'kice', 'other')),
  add constraint edu_admission_sources_doc_kind_check
    check (doc_kind is null or doc_kind in ('plan', 'guideline', 'result', 'notice', 'other'));

-- 3. 전형 ---------------------------------------------------------------------
create table public.edu_admission_programs (
  id             uuid        not null default gen_random_uuid(),
  university_id  uuid        not null,
  admission_year integer     not null,
  campus         text,
  unit           text        not null,
  round          text        not null,
  program_type   text        not null,
  program_name   text        not null,
  quota          integer,
  method         text,
  csat_minimum   text,
  essay_date     date,
  interview_date date,
  schedule_note  text,
  doc_stage      text        not null,
  source_id      uuid        not null,
  verified_on    date,
  state          text        not null default 'draft',
  version        bigint      not null default 1,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  published_at   timestamptz,
  constraint edu_admission_programs_pkey primary key (id),
  constraint edu_admission_programs_university_fkey foreign key (university_id) references public.edu_universities(id),
  constraint edu_admission_programs_source_fkey foreign key (source_id) references public.edu_admission_sources(id),
  constraint edu_admission_programs_year_check check (admission_year between 2025 and 2100),
  constraint edu_admission_programs_campus_check check (campus is null or char_length(campus) between 1 and 40),
  constraint edu_admission_programs_unit_check check (unit = btrim(unit) and char_length(unit) between 1 and 80),
  constraint edu_admission_programs_round_check check (round in ('susi', 'jeongsi')),
  constraint edu_admission_programs_type_check check (program_type in
    ('school_record', 'comprehensive', 'essay', 'practical', 'special', 'csat', 'other')),
  constraint edu_admission_programs_name_check check (program_name = btrim(program_name) and char_length(program_name) between 1 and 80),
  constraint edu_admission_programs_quota_check check (quota is null or quota between 0 and 10000),
  constraint edu_admission_programs_method_check check (method is null or char_length(method) between 1 and 4000),
  constraint edu_admission_programs_minimum_check check (csat_minimum is null or char_length(csat_minimum) between 1 and 2000),
  constraint edu_admission_programs_schedule_check check (schedule_note is null or char_length(schedule_note) between 1 and 2000),
  constraint edu_admission_programs_stage_check check (doc_stage in ('plan', 'guideline')),
  constraint edu_admission_programs_state_check check (state in ('draft', 'published', 'trashed')),
  constraint edu_admission_programs_version_check check (version >= 1),
  constraint edu_admission_programs_published_at_check check ((state = 'published') = (published_at is not null))
);
create unique index edu_admission_programs_active_key on public.edu_admission_programs
  (university_id, admission_year, coalesce(campus, ''), unit, program_name, doc_stage) where state <> 'trashed';
create index edu_admission_programs_public_idx on public.edu_admission_programs (admission_year, university_id)
  where state = 'published';

-- 4. 변경 전후 ---------------------------------------------------------------
create table public.edu_admission_changes (
  id            uuid        not null default gen_random_uuid(),
  program_id    uuid        not null,
  field         text        not null,
  before_value  text,
  after_value   text,
  source_id     uuid        not null,
  announced_on  date,
  note          text,
  version       bigint      not null default 1,
  created_at    timestamptz not null default now(),
  constraint edu_admission_changes_pkey primary key (id),
  constraint edu_admission_changes_program_fkey foreign key (program_id) references public.edu_admission_programs(id) on delete cascade,
  constraint edu_admission_changes_source_fkey foreign key (source_id) references public.edu_admission_sources(id),
  constraint edu_admission_changes_field_check check (field = btrim(field) and char_length(field) between 1 and 80),
  constraint edu_admission_changes_values_check check (before_value is not null or after_value is not null),
  constraint edu_admission_changes_before_check check (before_value is null or char_length(before_value) <= 4000),
  constraint edu_admission_changes_after_check check (after_value is null or char_length(after_value) <= 4000),
  constraint edu_admission_changes_note_check check (note is null or char_length(note) <= 2000)
);
create index edu_admission_changes_program_idx on public.edu_admission_changes (program_id);

alter table public.edu_universities       enable row level security;
alter table public.edu_admission_programs enable row level security;
alter table public.edu_admission_changes  enable row level security;
revoke all on public.edu_universities, public.edu_admission_programs, public.edu_admission_changes
  from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger
  on public.edu_universities, public.edu_admission_programs, public.edu_admission_changes to service_role;

-- 5. 브리핑(기존 테이블에 열 추가) ------------------------------------------
alter table public.edu_briefings
  add column admission_year integer,
  add column universities   text[]      not null default '{}',
  add column version        bigint      not null default 1,
  add column updated_at     timestamptz not null default now(),
  add column trashed_at     timestamptz,
  add column origin         text        not null default 'admin',
  add constraint edu_briefings_admission_year_check check (admission_year is null or admission_year between 2025 and 2100),
  add constraint edu_briefings_origin_check check (origin in ('admin', 'automation')),
  add constraint edu_briefings_trash_check check (not (published and trashed_at is not null));

-- 공통: 출처 레코드 --------------------------------------------------------------
create function public.edu_source_record(s public.edu_admission_sources) returns jsonb
language sql stable set search_path = '' as $$
  select case when s.id is null then null else jsonb_build_object(
    'id', s.id, 'university', s.university, 'admission_year', s.admission_year, 'title', s.title,
    'source_url', s.source_url, 'announced_on', s.announced_on, 'verified_at', s.verified_at,
    'publisher', s.publisher, 'doc_kind', s.doc_kind, 'published', s.published,
    'version', s.version, 'updated_at', s.updated_at) end
$$;
revoke all on function public.edu_source_record(public.edu_admission_sources) from public, anon, authenticated;

create function public.edu_program_record(p public.edu_admission_programs, p_admin boolean) returns jsonb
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
revoke all on function public.edu_program_record(public.edu_admission_programs, boolean) from public, anon, authenticated;

-- 페이지 공통 처리: 최대 limit + 1 행을 받아 has_more 계산
create function public.edu_page(p_rows jsonb, p_limit integer) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'records', coalesce((select jsonb_agg(v order by n) from jsonb_array_elements(coalesce(p_rows, '[]'))
                         with ordinality a(v, n) where n <= p_limit), '[]'::jsonb),
    'has_more', jsonb_array_length(coalesce(p_rows, '[]')) > p_limit)
$$;
revoke all on function public.edu_page(jsonb, integer) from public, anon, authenticated;

-- 6. 공개 조회 ------------------------------------------------------------------
create function public.edu_public_list_universities(p_query text, p_limit integer, p_offset integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_q     text := nullif(btrim(coalesce(p_query, '')), '');
  v_rows  jsonb;
begin
  select jsonb_agg(r order by ord) into v_rows from (
    select row_number() over (order by u.name) ord,
      jsonb_build_object('id', u.id, 'name', u.name, 'region', u.region, 'homepage_url', u.homepage_url,
                         'admission_url', u.admission_url) r
    from public.edu_universities u
    where exists (select 1 from public.edu_admission_programs p where p.university_id = u.id and p.state = 'published')
      and (v_q is null or strpos(lower(u.name), lower(v_q)) > 0)
    order by u.name
    limit v_limit + 1 offset greatest(coalesce(p_offset, 0), 0)) x;
  return public.edu_page(v_rows, v_limit);
end;
$$;

create function public.edu_public_list_programs(p_filter jsonb, p_limit integer, p_offset integer) returns jsonb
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

create function public.edu_briefing_record(b public.edu_briefings) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', b.id, 'week_start', b.week_start, 'title', b.title, 'body', b.body,
    'source_links', b.source_links, 'admission_year', b.admission_year, 'universities', to_jsonb(b.universities),
    'published', b.published, 'trashed_at', b.trashed_at, 'origin', b.origin, 'version', b.version,
    'created_at', b.created_at, 'updated_at', b.updated_at)
$$;
revoke all on function public.edu_briefing_record(public.edu_briefings) from public, anon, authenticated;

create function public.edu_public_search_briefings(p_query text, p_admission_year integer, p_university text,
                                                   p_limit integer, p_offset integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 10), 1), 20);
  v_q     text := nullif(btrim(coalesce(p_query, '')), '');
  v_u     text := nullif(btrim(coalesce(p_university, '')), '');
  v_rows  jsonb;
begin
  select jsonb_agg(r order by ord) into v_rows from (
    select row_number() over (order by b.week_start desc, b.id) ord,
      jsonb_build_object('id', b.id, 'week_start', b.week_start, 'title', b.title, 'body', b.body,
        'source_links', b.source_links, 'admission_year', b.admission_year,
        'universities', to_jsonb(b.universities), 'updated_at', b.updated_at) r
    from public.edu_briefings b
    where b.published
      and (p_admission_year is null or b.admission_year = p_admission_year)
      and (v_u is null or v_u = any (b.universities))
      and (v_q is null or strpos(lower(b.title || ' ' || b.body), lower(v_q)) > 0)
    order by b.week_start desc, b.id
    limit v_limit + 1 offset greatest(coalesce(p_offset, 0), 0)) x;
  return public.edu_page(v_rows, v_limit);
end;
$$;

-- 7. 원장: 입시 DB ----------------------------------------------------------------
create function public.edu_admin_list_admissions(p_kind text, p_filter jsonb, p_limit integer, p_offset integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_limit  integer := least(greatest(coalesce(p_limit, 20), 1), 100);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  f        jsonb := coalesce(p_filter, '{}');
  v_rows   jsonb;
begin
  perform public.edu_admin_require();
  if jsonb_typeof(f) <> 'object' then raise exception using errcode = '22023', message = 'invalid_filter'; end if;
  if p_kind = 'university' then
    select jsonb_agg(r order by ord) into v_rows from (
      select row_number() over (order by u.name) ord, jsonb_build_object('id', u.id, 'name', u.name, 'region', u.region,
        'homepage_url', u.homepage_url, 'admission_url', u.admission_url, 'version', u.version, 'updated_at', u.updated_at,
        'program_count', (select count(*) from public.edu_admission_programs p where p.university_id = u.id)) r
      from public.edu_universities u
      where f->>'query' is null or strpos(lower(u.name), lower(f->>'query')) > 0
      order by u.name limit v_limit + 1 offset v_offset) x;
  elsif p_kind = 'source' then
    select jsonb_agg(r order by ord) into v_rows from (
      select row_number() over (order by s.updated_at desc, s.id) ord, public.edu_source_record(s) r
      from public.edu_admission_sources s
      where (f->>'admission_year' is null or s.admission_year = (f->>'admission_year')::integer)
      order by s.updated_at desc, s.id limit v_limit + 1 offset v_offset) x;
  elsif p_kind = 'program' then
    if coalesce(f->>'state', '') not in ('draft', 'published', 'trashed') then
      raise exception using errcode = '22023', message = 'invalid_state';
    end if;
    select jsonb_agg(r order by ord) into v_rows from (
      select row_number() over (order by p.updated_at desc, p.id) ord, public.edu_program_record(p, true) r
      from public.edu_admission_programs p
      where p.state = f->>'state'
        and (f->>'admission_year' is null or p.admission_year = (f->>'admission_year')::integer)
        and (f->>'university_id' is null or p.university_id = (f->>'university_id')::uuid)
      order by p.updated_at desc, p.id limit v_limit + 1 offset v_offset) x;
  else
    raise exception using errcode = '22023', message = 'invalid_kind';
  end if;
  return public.edu_page(v_rows, v_limit);
exception when invalid_text_representation or numeric_value_out_of_range then
  raise exception using errcode = '22023', message = 'invalid_filter';
end;
$$;

-- 허용되지 않은 키가 있으면 22023
create function public.edu_require_keys(p_values jsonb, p_allowed text[]) returns void
language plpgsql immutable set search_path = '' as $$
declare k text;
begin
  if p_values is null or jsonb_typeof(p_values) <> 'object' then
    raise exception using errcode = '22023', message = 'invalid_values';
  end if;
  for k in select jsonb_object_keys(p_values) loop
    if k <> all (p_allowed) then raise exception using errcode = '22023', message = 'invalid_field', detail = k; end if;
  end loop;
end;
$$;
revoke all on function public.edu_require_keys(jsonb, text[]) from public, anon, authenticated;

-- 저장: p_id 가 null 이면 새로 만들고(p_expected_version 은 null), 아니면 전체 값으로 교체(빠진 키는 null).
-- 전형은 저장하면 항상 초안이 된다.
create function public.edu_admin_save_admission(p_kind text, p_id uuid, p_values jsonb, p_expected_version bigint) returns jsonb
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

-- 상태 전환·삭제
--   program: publish(draft→published) / unpublish(published→draft) / trash(→trashed) / restore(trashed→draft)
--   source:  publish / unpublish (공개 출처 목록 노출 여부; 전형 공개 시 출처는 전형과 함께 표시된다)
--   change:  delete (변경 기록 삭제)
--   university: delete (연결된 전형이 없을 때만)
create function public.edu_admin_admission_action(p_kind text, p_id uuid, p_action text, p_expected_version bigint) returns jsonb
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

-- 8. 원장: 브리핑 ------------------------------------------------------------------
-- 값 검사 (공통): week_start 월요일, 제목 1~120, 본문 1~20000, 출처 배열 [{title,url(https)}] 최대 30,
-- 학년도 2025~2100 또는 null, 대학 이름 배열 최대 30개(각 1~80자)
create function public.edu_briefing_check(v jsonb) returns void
language plpgsql immutable set search_path = '' as $$
declare l jsonb; u jsonb;
begin
  perform public.edu_require_keys(v, array['week_start', 'title', 'body', 'source_links', 'admission_year', 'universities']);
  if v->>'week_start' is null or extract(isodow from (v->>'week_start')::date) <> 1 then
    raise exception using errcode = '23514', message = 'week_start_monday', hint = '주간 브리핑 날짜는 월요일이어야 합니다.';
  end if;
  if char_length(btrim(coalesce(v->>'title', ''))) not between 1 and 120 then
    raise exception using errcode = '23514', message = 'title_length';
  end if;
  if coalesce(v->>'body', '') !~ '\S' or char_length(v->>'body') > 20000 then
    raise exception using errcode = '23514', message = 'body_length';
  end if;
  if v ? 'source_links' then
    if jsonb_typeof(v->'source_links') <> 'array' or jsonb_array_length(v->'source_links') > 30 then
      raise exception using errcode = '23514', message = 'invalid_source_links';
    end if;
    for l in select value from jsonb_array_elements(v->'source_links') loop
      if jsonb_typeof(l) <> 'object' or coalesce(l->>'url', '') !~ '^https://' or char_length(l->>'url') > 2000
         or char_length(btrim(coalesce(l->>'title', ''))) not between 1 and 200 then
        raise exception using errcode = '23514', message = 'invalid_source_links', hint = '출처는 제목과 https 주소가 필요합니다.';
      end if;
    end loop;
  end if;
  perform (v->>'admission_year')::integer;
  if v ? 'universities' and v->'universities' <> 'null'::jsonb then
    if jsonb_typeof(v->'universities') <> 'array' or jsonb_array_length(v->'universities') > 30 then
      raise exception using errcode = '23514', message = 'invalid_universities';
    end if;
    for u in select value from jsonb_array_elements(v->'universities') loop
      if jsonb_typeof(u) <> 'string' or char_length(btrim(u #>> '{}')) not between 1 and 80 then
        raise exception using errcode = '23514', message = 'invalid_universities';
      end if;
    end loop;
  end if;
exception when invalid_datetime_format or datetime_field_overflow or invalid_text_representation then
  raise exception using errcode = '22023', message = 'invalid_value';
end;
$$;
revoke all on function public.edu_briefing_check(jsonb) from public, anon, authenticated;

create function public.edu_admin_list_briefings(p_state text, p_limit integer, p_offset integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_rows  jsonb;
begin
  perform public.edu_admin_require();
  if p_state is null or p_state not in ('draft', 'published', 'trashed') then
    raise exception using errcode = '22023', message = 'invalid_state';
  end if;
  select jsonb_agg(r order by ord) into v_rows from (
    select row_number() over (order by b.week_start desc, b.id) ord, public.edu_briefing_record(b) r
    from public.edu_briefings b
    where case p_state when 'published' then b.published
                       when 'trashed' then b.trashed_at is not null
                       else not b.published and b.trashed_at is null end
    order by b.week_start desc, b.id
    limit v_limit + 1 offset greatest(coalesce(p_offset, 0), 0)) x;
  return public.edu_page(v_rows, v_limit);
end;
$$;

-- 저장은 항상 초안(published = false). 같은 week_start 가 이미 있으면 23505.
create function public.edu_admin_save_briefing(p_id uuid, p_values jsonb, p_expected_version bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  b public.edu_briefings%rowtype;
begin
  perform public.edu_admin_require();
  perform public.edu_briefing_check(p_values);
  if p_id is null then
    if p_expected_version is not null then raise exception using errcode = '22023', message = 'version_not_allowed'; end if;
    begin
      insert into public.edu_briefings(week_start, title, body, source_links, admission_year, universities, published, origin)
        values ((p_values->>'week_start')::date, btrim(p_values->>'title'), p_values->>'body',
                coalesce(p_values->'source_links', '[]'), (p_values->>'admission_year')::integer,
                coalesce((select array_agg(btrim(x)) from jsonb_array_elements_text(
                  case when jsonb_typeof(p_values->'universities') = 'array' then p_values->'universities' else '[]' end) x), '{}'),
                false, 'admin')
        returning * into b;
    exception when unique_violation then
      raise exception using errcode = '23505', message = 'duplicate_week', hint = '같은 주의 브리핑이 이미 있습니다.';
    end;
  else
    if p_expected_version is null then raise exception using errcode = '22023', message = 'version_required'; end if;
    select * into b from public.edu_briefings where id = p_id for update;
    if not found then raise exception using errcode = 'P0002', message = 'not_found'; end if;
    if b.version <> p_expected_version then
      raise exception using errcode = '40001', message = 'version_conflict', hint = '목록을 새로고침해 주세요.';
    end if;
    if b.trashed_at is not null then
      raise exception using errcode = '22023', message = 'record_trashed', hint = '휴지통의 브리핑은 복원한 뒤 수정해 주세요.';
    end if;
    begin
      update public.edu_briefings set week_start = (p_values->>'week_start')::date, title = btrim(p_values->>'title'),
        body = p_values->>'body', source_links = coalesce(p_values->'source_links', '[]'),
        admission_year = (p_values->>'admission_year')::integer,
        universities = coalesce((select array_agg(btrim(x)) from jsonb_array_elements_text(
          case when jsonb_typeof(p_values->'universities') = 'array' then p_values->'universities' else '[]' end) x), '{}'),
        published = false, origin = 'admin', version = version + 1, updated_at = now()
      where id = p_id returning * into b;
    exception when unique_violation then
      raise exception using errcode = '23505', message = 'duplicate_week', hint = '같은 주의 브리핑이 이미 있습니다.';
    end;
  end if;
  return jsonb_build_object('status', 'ok', 'record', public.edu_briefing_record(b));
end;
$$;

-- publish(초안→게시) / unpublish(게시→초안) / trash(→휴지통, 비공개) / restore(휴지통→초안)
create function public.edu_admin_briefing_action(p_id uuid, p_action text, p_expected_version bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  b  public.edu_briefings%rowtype;
  st text;
begin
  perform public.edu_admin_require();
  if p_action not in ('publish', 'unpublish', 'trash', 'restore') then
    raise exception using errcode = '22023', message = 'invalid_action';
  end if;
  if p_expected_version is null then raise exception using errcode = '22023', message = 'version_required'; end if;
  select * into b from public.edu_briefings where id = p_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'not_found'; end if;
  if b.version <> p_expected_version then
    raise exception using errcode = '40001', message = 'version_conflict', hint = '목록을 새로고침해 주세요.';
  end if;
  st := case when b.trashed_at is not null then 'trashed' when b.published then 'published' else 'draft' end;
  if not ((p_action = 'publish' and st = 'draft') or (p_action = 'unpublish' and st = 'published')
       or (p_action = 'trash' and st in ('draft', 'published')) or (p_action = 'restore' and st = 'trashed')) then
    raise exception using errcode = '22023', message = 'invalid_transition', detail = st || ' -> ' || p_action;
  end if;
  update public.edu_briefings set
    published  = (p_action = 'publish'),
    trashed_at = case when p_action = 'trash' then now() else null end,
    version = version + 1, updated_at = now()
  where id = p_id returning * into b;
  return jsonb_build_object('status', 'ok', 'record', public.edu_briefing_record(b));
end;
$$;

-- 9. 외부 자동화 등록 (service_role 전용) -------------------------------------
-- 매주 월요일 브리핑 자동화가 서버(Edge Function 등, 비밀 키는 서버에만)에서 호출한다.
-- 결과는 항상 초안. 같은 week_start 의 기존 행이
--   없으면 created / 자동화가 만든 초안이면 내용 갱신(updated) 또는 그대로(unchanged)
--   원장이 저장·게시·휴지통 처리한 행이면 locked (덮어쓰지 않음)
create function public.edu_ingest_briefing_draft(p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  b   public.edu_briefings%rowtype;
  v_u text[];
begin
  perform public.edu_briefing_check(p_payload);
  v_u := coalesce((select array_agg(btrim(x)) from jsonb_array_elements_text(
           case when jsonb_typeof(p_payload->'universities') = 'array' then p_payload->'universities' else '[]' end) x), '{}');
  perform pg_advisory_xact_lock(hashtext('edu_briefings'), hashtext(p_payload->>'week_start'));
  select * into b from public.edu_briefings where week_start = (p_payload->>'week_start')::date for update;
  if not found then
    insert into public.edu_briefings(week_start, title, body, source_links, admission_year, universities, published, origin)
      values ((p_payload->>'week_start')::date, btrim(p_payload->>'title'), p_payload->>'body',
              coalesce(p_payload->'source_links', '[]'), (p_payload->>'admission_year')::integer, v_u, false, 'automation')
      returning * into b;
    return jsonb_build_object('status', 'created', 'id', b.id, 'version', b.version);
  end if;
  if b.origin <> 'automation' or b.published or b.trashed_at is not null then
    return jsonb_build_object('status', 'locked', 'id', b.id, 'version', b.version);
  end if;
  if b.title = btrim(p_payload->>'title') and b.body = p_payload->>'body'
     and b.source_links = coalesce(p_payload->'source_links', '[]')
     and b.admission_year is not distinct from (p_payload->>'admission_year')::integer and b.universities = v_u then
    return jsonb_build_object('status', 'unchanged', 'id', b.id, 'version', b.version);
  end if;
  update public.edu_briefings set title = btrim(p_payload->>'title'), body = p_payload->>'body',
    source_links = coalesce(p_payload->'source_links', '[]'), admission_year = (p_payload->>'admission_year')::integer,
    universities = v_u, version = version + 1, updated_at = now()
  where id = b.id returning * into b;
  return jsonb_build_object('status', 'updated', 'id', b.id, 'version', b.version);
end;
$$;

-- 실행 권한 ----------------------------------------------------------------------
revoke all on function public.edu_public_list_universities(text, integer, integer),
  public.edu_public_list_programs(jsonb, integer, integer),
  public.edu_public_search_briefings(text, integer, text, integer, integer),
  public.edu_admin_list_admissions(text, jsonb, integer, integer),
  public.edu_admin_save_admission(text, uuid, jsonb, bigint),
  public.edu_admin_admission_action(text, uuid, text, bigint),
  public.edu_admin_list_briefings(text, integer, integer),
  public.edu_admin_save_briefing(uuid, jsonb, bigint),
  public.edu_admin_briefing_action(uuid, text, bigint),
  public.edu_ingest_briefing_draft(jsonb)
  from public, anon, authenticated;
grant execute on function public.edu_public_list_universities(text, integer, integer),
  public.edu_public_list_programs(jsonb, integer, integer),
  public.edu_public_search_briefings(text, integer, text, integer, integer) to anon, authenticated;
grant execute on function public.edu_admin_list_admissions(text, jsonb, integer, integer),
  public.edu_admin_save_admission(text, uuid, jsonb, bigint),
  public.edu_admin_admission_action(text, uuid, text, bigint),
  public.edu_admin_list_briefings(text, integer, integer),
  public.edu_admin_save_briefing(uuid, jsonb, bigint),
  public.edu_admin_briefing_action(uuid, text, bigint) to authenticated;
grant execute on function public.edu_ingest_briefing_draft(jsonb) to service_role;

commit;
