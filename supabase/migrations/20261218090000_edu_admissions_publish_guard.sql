-- 입시자료 게시 안전장치: 검토 상태·원문 근거·문서 버전 (설계: docs/ADMISSIONS_PUBLISH_GUARD_DESIGN.md)
-- - 기존 행은 바꾸지 않는다: 새 열은 기본값(review_status='unconfirmed', correction_notice=false)·null 로 시작하고,
--   이미 게시된 전형을 내리거나 지우지 않는다.
-- - 원문 불일치(source_conflict)·대학 확인 필요(needs_university) 전형은 게시할 수 없다.
--   RPC(edu_admin_admission_action) 와 테이블 트리거 두 곳에서 막아 다른 경로로도 게시되지 않는다.
-- - 미확인(unconfirmed) 전형은 기존 자료·화면 호환을 위해 게시를 허용한다(응답의 record.review_status 로 경고 표시).
-- - 일괄 등록은 보류 상태 행을 받지 않는다(행 오류 → 기존 규칙대로 전체 취소).
-- - 함수는 같은 서명으로 교체하므로 기존 호출·권한이 그대로 유지된다. 새 키는 모두 선택 사항이다.
-- 되돌리기: supabase/rollback/20261218_publish_guard_rollback.sql (검토·출처 정보가 든 열은 지우지 않음)

begin;

-- 1. 전형 검토 정보 ------------------------------------------------------------------
alter table public.edu_admission_programs
  add column review_status     text    not null default 'unconfirmed',
  add column source_page       text,
  add column source_excerpt    text,
  add column doc_version       text,
  add column correction_notice boolean not null default false,
  add constraint edu_admission_programs_review_status_check check (review_status in
    ('verified', 'unconfirmed', 'source_conflict', 'needs_university', 'correction_confirmed', 'change_applied')),
  add constraint edu_admission_programs_source_page_check check (source_page is null
    or (char_length(source_page) <= 40 and source_page ~ '^[0-9]+(\s*[-~,]\s*[0-9]+)*$')),
  -- 공백(스페이스·탭·줄바꿈·전각 공백 등)만 있는 값은 근거·버전으로 인정하지 않는다
  add constraint edu_admission_programs_source_excerpt_check check (source_excerpt is null
    or (source_excerpt !~ '^[\s\u00a0\u3000]*$' and char_length(source_excerpt) <= 2000)),
  add constraint edu_admission_programs_doc_version_check check (doc_version is null
    or (doc_version !~ '^[\s\u00a0\u3000]*$' and char_length(doc_version) <= 80)),
  add constraint edu_admission_programs_review_evidence_check check (review_status not in ('source_conflict', 'needs_university')
    or (source_page is not null and source_excerpt is not null));

-- 2. 출처 문서 버전 ------------------------------------------------------------------
--   announced_on = 최초 발표일, corrected_on = 정정 발표일, verified_at = 최종 확인일(기존 열)
--   supersedes_source_id: 이 문서가 대체(또는 대체 후보)하는 이전 문서. 관계는 supersede_relation 으로 구분하며,
--   정정본인지 확인되지 않았으면 'unconfirmed' 로 둔다(최신 자료로 단정하지 않음).
alter table public.edu_admission_sources
  add column attachment_id        text,
  add column doc_version          text,
  add column file_sha256          text,
  add column corrected_on         date,
  add column supersedes_source_id uuid,
  add column supersede_relation   text,
  add constraint edu_admission_sources_supersedes_fkey foreign key (supersedes_source_id)
    references public.edu_admission_sources(id) on delete restrict,
  add constraint edu_admission_sources_attachment_check check (attachment_id is null
    or (attachment_id !~ '^[\s\u00a0\u3000]*$' and char_length(attachment_id) <= 200)),
  add constraint edu_admission_sources_doc_version_check check (doc_version is null
    or (doc_version !~ '^[\s\u00a0\u3000]*$' and char_length(doc_version) <= 80)),
  add constraint edu_admission_sources_sha256_check check (file_sha256 is null or file_sha256 ~ '^[0-9a-f]{64}$'),
  add constraint edu_admission_sources_relation_check check (supersede_relation is null
    or supersede_relation in ('unconfirmed', 'correction', 'replacement', 'separate')),
  add constraint edu_admission_sources_supersedes_self_check check (supersedes_source_id is null or supersedes_source_id <> id),
  add constraint edu_admission_sources_relation_pair_check check ((supersedes_source_id is null) = (supersede_relation is null));

-- 3. 게시 차단 트리거: RPC 를 거치지 않는 경로(SQL 편집기·service_role 등)에서도 보류 전형은 published 가 될 수 없다.
create function public.edu_admission_publish_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.state = 'published' and new.review_status in ('source_conflict', 'needs_university') then
    raise exception using errcode = '22023', message = 'review_hold', detail = new.review_status,
      hint = '원문 불일치·대학 확인 필요 자료는 게시할 수 없습니다.';
  end if;
  return new;
end;
$$;
revoke all on function public.edu_admission_publish_guard() from public, anon, authenticated;
create trigger edu_admission_publish_guard before insert or update on public.edu_admission_programs
  for each row execute function public.edu_admission_publish_guard();

-- 3-1. 재검토: 검증된 전형(verified·correction_confirmed·change_applied)의 핵심 입시정보가 바뀌면 미확인으로 돌린다.
--   원장이 같은 저장에서 review_status 와 review_confirmed=true 를 함께 보내 재검증을 확인한 경우만 상태를 유지한다
--   (edu_admin_save_admission 이 트랜잭션 설정 edu.review_confirmed 로 알려 준다). 바뀐 것이 없으면 상태 유지.
create function public.edu_admission_review_reset() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.review_status in ('verified', 'correction_confirmed', 'change_applied')
     -- 검증 계열 사이의 상태 변경(verified ↔ correction_confirmed ↔ change_applied)도 같은 재검증 확인을 요구한다.
     -- 보류·미확인으로 바꾸는 것은 그대로 둔다.
     and new.review_status in ('verified', 'correction_confirmed', 'change_applied')
     and coalesce(current_setting('edu.review_confirmed', true), '') <> 'on'
     and (new.university_id, new.admission_year, new.campus, new.unit, new.round, new.program_type, new.program_name,
          new.quota, new.method, new.csat_minimum, new.essay_date, new.interview_date, new.schedule_note, new.doc_stage,
          new.source_id, new.doc_version, new.source_page, new.source_excerpt)
         is distinct from
         (old.university_id, old.admission_year, old.campus, old.unit, old.round, old.program_type, old.program_name,
          old.quota, old.method, old.csat_minimum, old.essay_date, old.interview_date, old.schedule_note, old.doc_stage,
          old.source_id, old.doc_version, old.source_page, old.source_excerpt) then
    new.review_status := 'unconfirmed';
  end if;
  return new;
end;
$$;
revoke all on function public.edu_admission_review_reset() from public, anon, authenticated;
create trigger edu_admission_review_reset before update on public.edu_admission_programs
  for each row execute function public.edu_admission_review_reset();

-- 3-2. 출처 문서가 바뀌면(주소·첨부 식별자·문서 버전·파일 지문) 그 출처를 쓰는 검증된 전형을 미확인으로 돌린다.
--   게시 상태는 바꾸지 않는다(내리지 않음). 처음 지문·버전을 채우는 것(null → 값)은 문서 변경으로 보지 않는다.
create function public.edu_admission_source_review_reset() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.source_url is distinct from old.source_url
     or (old.attachment_id is not null and new.attachment_id is distinct from old.attachment_id)
     or (old.doc_version is not null and new.doc_version is distinct from old.doc_version)
     or (old.file_sha256 is not null and new.file_sha256 is distinct from old.file_sha256) then
    update public.edu_admission_programs set review_status = 'unconfirmed', version = version + 1, updated_at = now()
      where source_id = new.id and review_status in ('verified', 'correction_confirmed', 'change_applied');
  end if;
  return null;
end;
$$;
revoke all on function public.edu_admission_source_review_reset() from public, anon, authenticated;
create trigger edu_admission_source_review_reset after update on public.edu_admission_sources
  for each row execute function public.edu_admission_source_review_reset();

-- 4. 함수 교체 (같은 서명) -------------------------------------------------------------
create or replace function public.edu_source_record(s public.edu_admission_sources) returns jsonb
language sql stable set search_path = '' as $$
  select case when s.id is null then null else jsonb_build_object(
    'id', s.id, 'university', s.university, 'admission_year', s.admission_year, 'title', s.title,
    'source_url', s.source_url, 'announced_on', s.announced_on, 'verified_at', s.verified_at,
    'publisher', s.publisher, 'doc_kind', s.doc_kind, 'published', s.published,
    'version', s.version, 'updated_at', s.updated_at,
    'attachment_id', s.attachment_id, 'doc_version', s.doc_version, 'file_sha256', s.file_sha256,
    'corrected_on', s.corrected_on, 'supersedes_source_id', s.supersedes_source_id, 'supersede_relation', s.supersede_relation) end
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
    'review_status', p.review_status, 'source_page', p.source_page, 'doc_version', p.doc_version,
    'correction_notice', p.correction_notice,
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

create or replace function public.edu_admin_save_admission(p_kind text, p_id uuid, p_values jsonb, p_expected_version bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  prev_review text;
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
                                                'verified_at', 'publisher', 'doc_kind', 'attachment_id', 'doc_version',
                                                'file_sha256', 'corrected_on', 'supersedes_source_id', 'supersede_relation']);
      if p_id is null then
        insert into public.edu_admission_sources(university, admission_year, title, source_url, announced_on, verified_at,
                                                 publisher, doc_kind, published, attachment_id, doc_version, file_sha256,
                                                 corrected_on, supersedes_source_id, supersede_relation)
          values (nullif(btrim(v->>'university'), ''), (v->>'admission_year')::integer, btrim(v->>'title'),
                  btrim(v->>'source_url'), (v->>'announced_on')::date, (v->>'verified_at')::timestamptz,
                  v->>'publisher', v->>'doc_kind', false, (case when v->>'attachment_id' ~ '^[\s\u00a0\u3000]*$' then null else btrim(v->>'attachment_id') end),
                  (case when v->>'doc_version' ~ '^[\s\u00a0\u3000]*$' then null else btrim(v->>'doc_version') end), lower(nullif(btrim(v->>'file_sha256'), '')),
                  (v->>'corrected_on')::date, (v->>'supersedes_source_id')::uuid, v->>'supersede_relation')
          returning * into s;
      else
        update public.edu_admission_sources set university = nullif(btrim(v->>'university'), ''),
          admission_year = (v->>'admission_year')::integer, title = btrim(v->>'title'), source_url = btrim(v->>'source_url'),
          announced_on = (v->>'announced_on')::date, verified_at = (v->>'verified_at')::timestamptz,
          publisher = v->>'publisher', doc_kind = v->>'doc_kind',
          -- 문서 버전 정보: 키가 없으면 기존 값 유지(이전 화면 호환)
          attachment_id = case when v ? 'attachment_id' then (case when v->>'attachment_id' ~ '^[\s\u00a0\u3000]*$' then null else btrim(v->>'attachment_id') end) else attachment_id end,
          doc_version = case when v ? 'doc_version' then (case when v->>'doc_version' ~ '^[\s\u00a0\u3000]*$' then null else btrim(v->>'doc_version') end) else doc_version end,
          file_sha256 = case when v ? 'file_sha256' then lower(nullif(btrim(v->>'file_sha256'), '')) else file_sha256 end,
          corrected_on = case when v ? 'corrected_on' then (v->>'corrected_on')::date else corrected_on end,
          supersedes_source_id = case when v ? 'supersedes_source_id' then (v->>'supersedes_source_id')::uuid else supersedes_source_id end,
          supersede_relation = case when v ? 'supersede_relation' then v->>'supersede_relation' else supersede_relation end,
          version = version + 1, updated_at = now()
        where id = p_id returning * into s;
      end if;
      if s.title is null or s.title = '' then raise exception using errcode = '23514', message = 'title_required'; end if;
      rid := s.id; rec := public.edu_source_record(s);

    elsif p_kind = 'program' then
      perform public.edu_require_keys(v, array['university_id', 'admission_year', 'campus', 'unit', 'round', 'program_type',
        'program_name', 'quota', 'method', 'csat_minimum', 'essay_date', 'interview_date', 'schedule_note', 'doc_stage',
        'source_id', 'verified_on', 'review_status', 'source_page', 'source_excerpt', 'doc_version', 'correction_notice',
        'review_confirmed']);
      if v ? 'review_confirmed' and jsonb_typeof(v->'review_confirmed') <> 'boolean' then
        raise exception using errcode = '22023', message = 'invalid_value', detail = 'review_confirmed';
      end if;
      if p_id is null then
        insert into public.edu_admission_programs(university_id, admission_year, campus, unit, round, program_type,
          program_name, quota, method, csat_minimum, essay_date, interview_date, schedule_note, doc_stage, source_id, verified_on,
          review_status, source_page, source_excerpt, doc_version, correction_notice)
        values ((v->>'university_id')::uuid, (v->>'admission_year')::integer, nullif(btrim(v->>'campus'), ''),
          btrim(v->>'unit'), v->>'round', v->>'program_type', btrim(v->>'program_name'), (v->>'quota')::integer,
          nullif(btrim(v->>'method'), ''), nullif(btrim(v->>'csat_minimum'), ''), (v->>'essay_date')::date,
          (v->>'interview_date')::date, nullif(btrim(v->>'schedule_note'), ''), v->>'doc_stage',
          (v->>'source_id')::uuid, (v->>'verified_on')::date,
          coalesce(nullif(v->>'review_status', ''), 'unconfirmed'), (case when v->>'source_page' ~ '^[\s\u00a0\u3000]*$' then null else btrim(v->>'source_page') end),
          (case when v->>'source_excerpt' ~ '^[\s\u00a0\u3000]*$' then null else btrim(v->>'source_excerpt') end), (case when v->>'doc_version' ~ '^[\s\u00a0\u3000]*$' then null else btrim(v->>'doc_version') end),
          coalesce((v->>'correction_notice')::boolean, false))
        returning * into p;
      else
        select review_status into prev_review from public.edu_admission_programs where id = p_id;
        -- 재검증 확인: review_status 와 review_confirmed=true 를 함께 보낸 저장만(트랜잭션 안에서만 유효)
        perform set_config('edu.review_confirmed',
          case when v ? 'review_status' and coalesce((v->>'review_confirmed')::boolean, false) then 'on' else '' end, true);
        update public.edu_admission_programs set university_id = (v->>'university_id')::uuid,
          admission_year = (v->>'admission_year')::integer, campus = nullif(btrim(v->>'campus'), ''), unit = btrim(v->>'unit'),
          round = v->>'round', program_type = v->>'program_type', program_name = btrim(v->>'program_name'),
          quota = (v->>'quota')::integer, method = nullif(btrim(v->>'method'), ''),
          csat_minimum = nullif(btrim(v->>'csat_minimum'), ''), essay_date = (v->>'essay_date')::date,
          interview_date = (v->>'interview_date')::date, schedule_note = nullif(btrim(v->>'schedule_note'), ''),
          doc_stage = v->>'doc_stage', source_id = (v->>'source_id')::uuid, verified_on = (v->>'verified_on')::date,
          -- 검토 정보: 키가 없으면 기존 값 유지(이전 화면 호환). 수정하면 기존 규칙대로 초안으로 돌아간다.
          review_status = case when v ? 'review_status' then coalesce(nullif(v->>'review_status', ''), 'unconfirmed') else review_status end,
          source_page = case when v ? 'source_page' then (case when v->>'source_page' ~ '^[\s\u00a0\u3000]*$' then null else btrim(v->>'source_page') end) else source_page end,
          source_excerpt = case when v ? 'source_excerpt' then (case when v->>'source_excerpt' ~ '^[\s\u00a0\u3000]*$' then null else btrim(v->>'source_excerpt') end) else source_excerpt end,
          doc_version = case when v ? 'doc_version' then (case when v->>'doc_version' ~ '^[\s\u00a0\u3000]*$' then null else btrim(v->>'doc_version') end) else doc_version end,
          correction_notice = case when v ? 'correction_notice' then coalesce((v->>'correction_notice')::boolean, false) else correction_notice end,
          state = 'draft', published_at = null, version = version + 1, updated_at = now()
        where id = p_id returning * into p;
        perform set_config('edu.review_confirmed', '', true);
      end if;
      rid := p.id; rec := public.edu_program_record(p, true);
      -- 핵심 정보 변경으로 검증 상태가 미확인으로 돌아갔으면 알린다
      if prev_review in ('verified', 'correction_confirmed', 'change_applied') and p.review_status = 'unconfirmed'
         and not (v ? 'review_status' and v->>'review_status' = 'unconfirmed') then
        rec := rec || jsonb_build_object('review_reset', true, 'previous_review_status', prev_review);
      end if;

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
    when check_violation then
      if sqlerrm like '%review_evidence%' then
        raise exception using errcode = '23514', message = 'review_evidence_required', detail = sqlerrm,
          hint = '원문 불일치·대학 확인 필요 자료는 원문 쪽 번호와 원문 표현을 함께 입력해 주세요.';
      end if;
      raise;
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
    if p_action = 'publish' then
      select * into p from public.edu_admission_programs where id = p_id;
      if p.review_status in ('source_conflict', 'needs_university') then
        raise exception using errcode = '22023', message = 'review_hold', detail = p.review_status,
          hint = '원문 불일치·대학 확인 필요 자료는 게시할 수 없습니다. 원문을 다시 대조해 검토 상태를 바꾼 뒤 게시해 주세요.';
      end if;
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
  v_hash  text;
  v_detail text;
  v_blocked text[] := array[]::text[];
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
        -- 이전 문서 연결: supersedes_source_url(같은 학년도) → supersedes_source_id
        if it ? 'supersedes_source_url' then
          if it->>'supersedes_source_url' is not null then
            select id into v_id from public.edu_admission_sources
              where source_url = btrim(it->>'supersedes_source_url') and admission_year = (it->>'admission_year')::integer;
            if v_id is null then raise exception using errcode = '23503', message = 'supersedes_source_not_found',
              detail = it->>'supersedes_source_url'; end if;
            it := it || jsonb_build_object('supersedes_source_id', v_id);
          end if;
          it := it - 'supersedes_source_url';
          v_id := null;
        end if;
        select id, file_sha256 into v_id, v_hash from public.edu_admission_sources
          where source_url = btrim(it->>'source_url') and admission_year = (it->>'admission_year')::integer;
        if v_id is not null then
          -- 같은 주소인데 파일 지문이 다르면 다른 문서다. 기존(확인된) 출처로 오인해 새 전형·변경 기록이 연결되지 않도록
          -- 행 오류로 처리한다 → 기존 규칙대로 묶음 전체 취소(미리보기도 같은 결과). 기존 출처·전형은 그대로 둔다.
          if it->>'file_sha256' is not null and v_hash is not null and v_hash <> lower(it->>'file_sha256') then
            raise exception using errcode = '22023', message = 'source_file_changed',
              detail = jsonb_build_object('source_id', v_id, 'source_url', it->>'source_url',
                                          'stored_sha256', v_hash, 'input_sha256', lower(it->>'file_sha256'))::text;
          end if;
          v_counts := jsonb_set(v_counts, '{sources,existing}', to_jsonb((v_counts#>>'{sources,existing}')::int + 1));
        else
          perform public.edu_admin_save_admission('source', null, it, null);
          v_counts := jsonb_set(v_counts, '{sources,created}', to_jsonb((v_counts#>>'{sources,created}')::int + 1));
        end if;
      exception when others then
        get stacked diagnostics v_detail = pg_exception_detail;
        v_errors := v_errors || (jsonb_build_object('section', 'sources', 'row', n, 'code', sqlstate, 'message', sqlerrm)
          || case when sqlerrm = 'source_file_changed' then jsonb_build_object('detail', v_detail::jsonb) else '{}'::jsonb end);
        if sqlerrm = 'source_file_changed' then v_blocked := v_blocked || btrim(it->>'source_url'); end if;
      end;
    end loop;

    -- 3. 전형: university(이름)·source_url 로 연결
    for it, n in select value, ordinality from jsonb_array_elements(coalesce(p_payload->'programs', '[]')) with ordinality loop
      begin
        it := public.edu_import_row(it);
        -- 게시 보류 자료는 일괄 등록에 섞지 않는다(품질 보고서의 보류 묶음으로 따로 검토 → 원장 개별 저장).
        if it->>'review_status' in ('source_conflict', 'needs_university') then
          raise exception using errcode = '22023', message = 'review_hold_not_importable', detail = it->>'review_status';
        end if;
        -- 파일 지문이 충돌한 출처에는 새 전형을 연결하지 않는다
        if btrim(it->>'source_url') = any (v_blocked) then
          raise exception using errcode = '22023', message = 'source_file_changed', detail = it->>'source_url';
        end if;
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
          -- 검토 정보는 입력에 키가 있을 때만 비교(이전 형식 payload 호환)
          if it ? 'review_status' and p.review_status is distinct from coalesce(nullif(it->>'review_status', ''), 'unconfirmed') then v_diff := array_append(v_diff, 'review_status'); end if;
          if it ? 'source_page' and p.source_page is distinct from nullif(btrim(it->>'source_page'), '') then v_diff := array_append(v_diff, 'source_page'); end if;
          if it ? 'source_excerpt' and p.source_excerpt is distinct from nullif(btrim(it->>'source_excerpt'), '') then v_diff := array_append(v_diff, 'source_excerpt'); end if;
          if it ? 'doc_version' and p.doc_version is distinct from nullif(btrim(it->>'doc_version'), '') then v_diff := array_append(v_diff, 'doc_version'); end if;
          if it ? 'correction_notice' and p.correction_notice is distinct from coalesce((it->>'correction_notice')::boolean, false) then v_diff := array_append(v_diff, 'correction_notice'); end if;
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
        if btrim(it->>'source_url') = any (v_blocked) then
          raise exception using errcode = '22023', message = 'source_file_changed', detail = it->>'source_url';
        end if;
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

commit;
