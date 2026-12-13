-- MBTI 학습코칭 콘텐츠 (일반 학습법만, 학생 개인 기록 없음)
--
-- 전제: 20261216100000_edu_target_universities 적용 후. 기존 마이그레이션은 다시 실행하지 않는다.
-- 규격: docs/edu-release-api-contract.md 4장. 원본 내보내기: supabase/inspect/cheongla_mbti_export.sql
--
-- 설계
-- 1. edu_mbti_contents: kind(introduction 소개글 / group 그룹 학습성향 / type 16유형 학습법 / parent 학부모 자료 /
--    operation 원장 운영 참고), slug, 제목, content(jsonb, 원본 구조 그대로), audience(public/members/admin),
--    상태 draft/published/trashed, version, 출처(source: cheongla/cheongjae/edu, source_ref).
--    type 의 slug 는 MBTI 4글자. operation 은 항상 admin(원장만).
-- 2. edu_mbti_content_history: 저장·상태 변경마다 전후 기록. 영구삭제 시 함께 삭제.
-- 3. 공개 조회: published 이고 audience 가 public(비로그인 포함) 또는 members(로그인 회원)인 것만.
-- 4. 쓰기·가져오기·이력은 edu_admin_require() 로 원장만. 가져오기는 항상 초안, 같은 출처(source, source_ref)는 건너뛴다.
-- 5. 학생별 MBTI(청라 cheongla_mbti_preferences)·학생별 처방(cheongla_mbti_prescriptions)은 이 테이블에 넣지 않는다.
--
-- 오류: 42501 admin_required / 22023 invalid_* / 23505 duplicate / 23514 값 형식 / P0002 not_found / 40001 version_conflict
--
-- 운영 적용 전 확인: select count(*) from pg_class where relname in ('edu_mbti_contents','edu_mbti_content_history'); -- 0
-- 되돌리기 (MBTI 콘텐츠가 사라짐):
--   drop function public.edu_public_list_mbti(text), public.edu_public_get_mbti(text, text),
--     public.edu_admin_list_mbti(text, text, integer, integer), public.edu_admin_save_mbti(uuid, jsonb, bigint),
--     public.edu_admin_mbti_action(uuid, text, bigint), public.edu_admin_mbti_history(uuid, integer),
--     public.edu_admin_import_mbti(jsonb), public.edu_mbti_record(public.edu_mbti_contents, boolean),
--     public.edu_mbti_check(jsonb), public.edu_mbti_can_read(text);
--   drop table public.edu_mbti_content_history, public.edu_mbti_contents;

begin;

create table public.edu_mbti_contents (
  id           uuid        not null default gen_random_uuid(),
  kind         text        not null,
  slug         text        not null,
  title        text        not null,
  content      jsonb       not null,
  audience     text        not null default 'members',
  sort_order   integer     not null default 0,
  state        text        not null default 'draft',
  version      bigint      not null default 1,
  source       text        not null default 'edu',
  source_ref   text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  published_at timestamptz,
  constraint edu_mbti_contents_pkey primary key (id),
  constraint edu_mbti_contents_kind_check check (kind in ('introduction', 'group', 'type', 'parent', 'operation')),
  constraint edu_mbti_contents_slug_check check (slug ~ '^[A-Za-z0-9_-]{1,60}$'),
  constraint edu_mbti_contents_type_slug_check check (kind not in ('type', 'operation') or slug ~ '^[IE][NS][TF][JP]$'),
  constraint edu_mbti_contents_title_check check (title = btrim(title) and char_length(title) between 1 and 200),
  constraint edu_mbti_contents_content_check check (jsonb_typeof(content) = 'object' and octet_length(content::text) <= 300000),
  constraint edu_mbti_contents_audience_check check (audience in ('public', 'members', 'admin')),
  constraint edu_mbti_contents_operation_check check (kind <> 'operation' or audience = 'admin'),
  constraint edu_mbti_contents_sort_check check (sort_order between -100000 and 100000),
  constraint edu_mbti_contents_state_check check (state in ('draft', 'published', 'trashed')),
  constraint edu_mbti_contents_version_check check (version >= 1),
  constraint edu_mbti_contents_source_check check (source in ('cheongla', 'cheongjae', 'edu')),
  constraint edu_mbti_contents_source_ref_check check (source_ref is null or char_length(source_ref) between 1 and 200),
  constraint edu_mbti_contents_published_at_check check ((state = 'published') = (published_at is not null))
);
create unique index edu_mbti_contents_active_key on public.edu_mbti_contents (kind, slug) where state <> 'trashed';
create unique index edu_mbti_contents_source_key on public.edu_mbti_contents (source, source_ref) where source_ref is not null;
create index edu_mbti_contents_public_idx on public.edu_mbti_contents (kind, sort_order, slug) where state = 'published';

create table public.edu_mbti_content_history (
  id          bigint      generated always as identity,
  content_id  uuid        not null,
  action      text        not null,
  actor_id    uuid,
  before_row  jsonb,
  after_row   jsonb,
  created_at  timestamptz not null default now(),
  constraint edu_mbti_content_history_pkey primary key (id),
  constraint edu_mbti_content_history_content_fkey foreign key (content_id)
    references public.edu_mbti_contents(id) on delete cascade,
  constraint edu_mbti_content_history_action_check
    check (action in ('create', 'save', 'import', 'publish', 'unpublish', 'trash', 'restore'))
);
create index edu_mbti_content_history_content_idx on public.edu_mbti_content_history (content_id, id desc);

alter table public.edu_mbti_contents enable row level security;
alter table public.edu_mbti_content_history enable row level security;
revoke all on public.edu_mbti_contents, public.edu_mbti_content_history from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger
  on public.edu_mbti_contents, public.edu_mbti_content_history to service_role;

-- 레코드 ------------------------------------------------------------------------
create function public.edu_mbti_record(m public.edu_mbti_contents, p_admin boolean) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', m.id, 'kind', m.kind, 'slug', m.slug, 'title', m.title, 'content', m.content,
    'audience', m.audience, 'sort_order', m.sort_order, 'updated_at', m.updated_at, 'published_at', m.published_at)
  || case when p_admin then jsonb_build_object('state', m.state, 'version', m.version, 'source', m.source,
                                               'source_ref', m.source_ref, 'created_at', m.created_at)
     else '{}'::jsonb end
$$;
revoke all on function public.edu_mbti_record(public.edu_mbti_contents, boolean) from public, anon, authenticated;

create function public.edu_mbti_can_read(p_audience text) returns boolean
language sql stable set search_path = '' as $$
  select p_audience = 'public' or (p_audience = 'members' and (select auth.uid()) is not null)
$$;
revoke all on function public.edu_mbti_can_read(text) from public, anon, authenticated;

-- 값 검사: kind, slug, title, content, audience, sort_order 만 허용
create function public.edu_mbti_check(v jsonb) returns void
language plpgsql immutable set search_path = '' as $$
declare k text;
begin
  if v is null or jsonb_typeof(v) <> 'object' then raise exception using errcode = '22023', message = 'invalid_values'; end if;
  for k in select jsonb_object_keys(v) loop
    if k <> all (array['kind', 'slug', 'title', 'content', 'audience', 'sort_order']) then
      raise exception using errcode = '22023', message = 'invalid_field', detail = k;
    end if;
  end loop;
  if jsonb_typeof(v->'content') is distinct from 'object' then
    raise exception using errcode = '23514', message = 'invalid_content', hint = 'content 는 JSON 객체여야 합니다.';
  end if;
  perform (v->>'sort_order')::integer;
exception when invalid_text_representation or numeric_value_out_of_range then
  raise exception using errcode = '22023', message = 'invalid_value';
end;
$$;
revoke all on function public.edu_mbti_check(jsonb) from public, anon, authenticated;

-- 1. 공개 조회 -------------------------------------------------------------------
-- 목록: content 제외(가벼운 목차). p_kind null 이면 전체.
create function public.edu_public_list_mbti(p_kind text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('records', coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'kind', m.kind, 'slug', m.slug,
      'title', m.title, 'audience', m.audience, 'sort_order', m.sort_order, 'updated_at', m.updated_at)
      order by m.kind, m.sort_order, m.slug), '[]'::jsonb))
  from public.edu_mbti_contents m
  where m.state = 'published' and public.edu_mbti_can_read(m.audience) and (p_kind is null or m.kind = p_kind)
$$;

create function public.edu_public_get_mbti(p_kind text, p_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m public.edu_mbti_contents%rowtype;
begin
  select * into m from public.edu_mbti_contents
    where kind = p_kind and slug = p_slug and state = 'published' and public.edu_mbti_can_read(audience);
  if not found then raise exception using errcode = 'P0002', message = 'not_found'; end if;
  return jsonb_build_object('record', public.edu_mbti_record(m, false));
end;
$$;

-- 2. 원장 -----------------------------------------------------------------------
create function public.edu_admin_list_mbti(p_state text, p_kind text, p_limit integer, p_offset integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_rows  jsonb;
begin
  perform public.edu_admin_require();
  if p_state is null or p_state not in ('draft', 'published', 'trashed') then
    raise exception using errcode = '22023', message = 'invalid_state';
  end if;
  select jsonb_agg(r order by ord) into v_rows from (
    select row_number() over (order by m.kind, m.sort_order, m.slug, m.id) ord, public.edu_mbti_record(m, true) r
    from public.edu_mbti_contents m
    where m.state = p_state and (p_kind is null or m.kind = p_kind)
    order by m.kind, m.sort_order, m.slug, m.id
    limit v_limit + 1 offset greatest(coalesce(p_offset, 0), 0)) x;
  return public.edu_page(v_rows, v_limit);
end;
$$;

-- 저장은 항상 초안. 새 글은 p_id null + p_expected_version null.
create function public.edu_admin_save_mbti(p_id uuid, p_values jsonb, p_expected_version bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.edu_admin_require();
  m     public.edu_mbti_contents%rowtype;
  old   public.edu_mbti_contents%rowtype;
  v_aud text;
begin
  perform public.edu_mbti_check(p_values);
  v_aud := case when p_values->>'kind' = 'operation' then 'admin' else coalesce(p_values->>'audience', 'members') end;
  begin
    if p_id is null then
      if p_expected_version is not null then raise exception using errcode = '22023', message = 'version_not_allowed'; end if;
      insert into public.edu_mbti_contents(kind, slug, title, content, audience, sort_order, source)
        values (p_values->>'kind', btrim(p_values->>'slug'), btrim(p_values->>'title'), p_values->'content', v_aud,
                coalesce((p_values->>'sort_order')::integer, 0), 'edu')
        returning * into m;
      insert into public.edu_mbti_content_history(content_id, action, actor_id, after_row)
        values (m.id, 'create', v_uid, to_jsonb(m));
    else
      if p_expected_version is null then raise exception using errcode = '22023', message = 'version_required'; end if;
      select * into old from public.edu_mbti_contents where id = p_id for update;
      if not found then raise exception using errcode = 'P0002', message = 'not_found'; end if;
      if old.version <> p_expected_version then
        raise exception using errcode = '40001', message = 'version_conflict',
          hint = '다른 기기에서 먼저 수정되었습니다. 작성한 내용을 복사해 둔 뒤 새로고침해 주세요.';
      end if;
      if old.state = 'trashed' then
        raise exception using errcode = '22023', message = 'record_trashed', hint = '휴지통의 콘텐츠는 복원한 뒤 수정해 주세요.';
      end if;
      update public.edu_mbti_contents set kind = p_values->>'kind', slug = btrim(p_values->>'slug'),
        title = btrim(p_values->>'title'), content = p_values->'content', audience = v_aud,
        sort_order = coalesce((p_values->>'sort_order')::integer, 0),
        state = 'draft', published_at = null, version = version + 1, updated_at = now()
      where id = p_id returning * into m;
      insert into public.edu_mbti_content_history(content_id, action, actor_id, before_row, after_row)
        values (m.id, 'save', v_uid, to_jsonb(old), to_jsonb(m));
    end if;
  exception
    when unique_violation then
      raise exception using errcode = '23505', message = 'duplicate', hint = '같은 종류·주소(slug)의 콘텐츠가 이미 있습니다.';
    when not_null_violation then
      raise exception using errcode = '23514', message = 'required_value', detail = sqlerrm;
  end;
  return jsonb_build_object('status', 'ok', 'record', public.edu_mbti_record(m, true));
end;
$$;

-- publish / unpublish / trash / restore / purge(휴지통에서만 영구삭제, 이력 포함)
create function public.edu_admin_mbti_action(p_id uuid, p_action text, p_expected_version bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.edu_admin_require();
  m     public.edu_mbti_contents%rowtype;
  old   public.edu_mbti_contents%rowtype;
begin
  if p_action not in ('publish', 'unpublish', 'trash', 'restore', 'purge') then
    raise exception using errcode = '22023', message = 'invalid_action';
  end if;
  if p_expected_version is null then raise exception using errcode = '22023', message = 'version_required'; end if;
  select * into old from public.edu_mbti_contents where id = p_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'not_found'; end if;
  if old.version <> p_expected_version then
    raise exception using errcode = '40001', message = 'version_conflict', hint = '목록을 새로고침해 주세요.';
  end if;
  if not ((p_action = 'publish' and old.state = 'draft') or (p_action = 'unpublish' and old.state = 'published')
       or (p_action = 'trash' and old.state in ('draft', 'published'))
       or (p_action in ('restore', 'purge') and old.state = 'trashed')) then
    raise exception using errcode = '22023', message = 'invalid_transition', detail = old.state || ' -> ' || p_action;
  end if;
  if p_action = 'purge' then
    delete from public.edu_mbti_contents where id = p_id;
    return jsonb_build_object('status', 'ok', 'purged', true);
  end if;
  begin
    update public.edu_mbti_contents set
      state = case p_action when 'publish' then 'published' when 'trash' then 'trashed' else 'draft' end,
      published_at = case when p_action = 'publish' then now() else null end,
      version = version + 1, updated_at = now()
    where id = p_id returning * into m;
  exception when unique_violation then
    raise exception using errcode = '23505', message = 'duplicate',
      hint = '같은 종류·주소(slug)의 콘텐츠가 이미 있습니다. 기존 콘텐츠를 정리한 뒤 복원해 주세요.';
  end;
  insert into public.edu_mbti_content_history(content_id, action, actor_id, before_row, after_row)
    values (m.id, p_action, v_uid, to_jsonb(old), to_jsonb(m));
  return jsonb_build_object('status', 'ok', 'record', public.edu_mbti_record(m, true));
end;
$$;

create function public.edu_admin_mbti_history(p_id uuid, p_limit integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.edu_admin_require();
  return jsonb_build_object('records', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'action', h.action,
      'actor', public.edu_admin_member_label(h.actor_id), 'before', h.before_row, 'after', h.after_row,
      'created_at', h.created_at) order by h.id desc)
    from (select * from public.edu_mbti_content_history where content_id = p_id order by id desc
          limit least(greatest(coalesce(p_limit, 20), 1), 100)) h), '[]'::jsonb));
end;
$$;

-- 가져오기: p_items = [{kind, slug, title, content, audience?, sort_order?, source, source_ref}] (최대 300)
-- 항목마다 imported / skipped(같은 출처 이미 있음) / conflict(같은 kind·slug 가 이미 있음, 덮어쓰지 않음).
-- 전부 초안으로 들어간다. 원장이 확인 후 게시한다.
create function public.edu_admin_import_mbti(p_items jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid  uuid := public.edu_admin_require();
  it     jsonb;
  m      public.edu_mbti_contents%rowtype;
  res    jsonb := '[]';
  st     text;
  v_aud  text;
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 300 then
    raise exception using errcode = '22023', message = 'invalid_items';
  end if;
  perform pg_advisory_xact_lock(hashtext('edu_mbti_import'));
  for it in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(it) <> 'object' or coalesce(it->>'source', '') not in ('cheongla', 'cheongjae')
       or char_length(coalesce(it->>'source_ref', '')) not between 1 and 200 then
      raise exception using errcode = '22023', message = 'invalid_item', detail = coalesce(it->>'source_ref', '?');
    end if;
    perform public.edu_mbti_check(it - 'source' - 'source_ref');
    v_aud := case when it->>'kind' = 'operation' then 'admin' else coalesce(it->>'audience', 'members') end;
    if exists (select 1 from public.edu_mbti_contents where source = it->>'source' and source_ref = it->>'source_ref') then
      st := 'skipped';
    elsif exists (select 1 from public.edu_mbti_contents where kind = it->>'kind' and slug = btrim(it->>'slug')
                  and state <> 'trashed') then
      st := 'conflict';
    else
      insert into public.edu_mbti_contents(kind, slug, title, content, audience, sort_order, source, source_ref)
        values (it->>'kind', btrim(it->>'slug'), btrim(it->>'title'), it->'content', v_aud,
                coalesce((it->>'sort_order')::integer, 0), it->>'source', it->>'source_ref')
        returning * into m;
      insert into public.edu_mbti_content_history(content_id, action, actor_id, after_row)
        values (m.id, 'import', v_uid, to_jsonb(m));
      st := 'imported';
    end if;
    res := res || jsonb_build_array(jsonb_build_object('source', it->>'source', 'source_ref', it->>'source_ref',
                                                       'kind', it->>'kind', 'slug', it->>'slug', 'status', st));
  end loop;
  return jsonb_build_object('status', 'ok',
    'imported', (select count(*) from jsonb_array_elements(res) r where r->>'status' = 'imported'),
    'skipped',  (select count(*) from jsonb_array_elements(res) r where r->>'status' = 'skipped'),
    'conflict', (select count(*) from jsonb_array_elements(res) r where r->>'status' = 'conflict'),
    'items', res);
exception when check_violation then
  raise exception using errcode = '23514', message = 'invalid_item', detail = sqlerrm;
end;
$$;

revoke all on function public.edu_public_list_mbti(text), public.edu_public_get_mbti(text, text),
  public.edu_admin_list_mbti(text, text, integer, integer), public.edu_admin_save_mbti(uuid, jsonb, bigint),
  public.edu_admin_mbti_action(uuid, text, bigint), public.edu_admin_mbti_history(uuid, integer),
  public.edu_admin_import_mbti(jsonb) from public, anon, authenticated;
grant execute on function public.edu_public_list_mbti(text), public.edu_public_get_mbti(text, text) to anon, authenticated;
grant execute on function public.edu_admin_list_mbti(text, text, integer, integer), public.edu_admin_save_mbti(uuid, jsonb, bigint),
  public.edu_admin_mbti_action(uuid, text, bigint), public.edu_admin_mbti_history(uuid, integer),
  public.edu_admin_import_mbti(jsonb) to authenticated;

commit;
