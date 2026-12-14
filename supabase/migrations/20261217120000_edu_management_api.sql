-- 학습자료 보관함·회원 관리·운영 통계 서버 API (C4) + 관리자 작업 기록
--
-- 전제: 20261217110000_edu_briefing_ingest 적용 후. 기존 마이그레이션은 다시 실행하지 않는다.
-- 규격: docs/edu-release-api-contract.md 7~9장.
--
-- 설계
-- 1. edu_materials: 학습자료. 분류·제목·본문·공식 출처·첨부(Storage 경로 목록)·공개 범위(public/members)·
--    상태 draft/published/trashed·version. 저장은 항상 초안(게시 중 수정 → 초안), 복원도 초안.
--    edu_material_history: 저장·상태 변경 전후 기록. 영구삭제 시 함께 삭제.
-- 2. 첨부: 비공개 버킷 edu-materials, 경로 materials/<자료 id>/<파일명>.
--    쓰기·삭제는 원장(edu_is_admin)만. 읽기는 게시된 자료에 연결된 파일만, 그 자료의 공개 범위에 맞을 때.
--    파일 받기는 createSignedUrl 로 한다(공개 URL 없음). 영구삭제 응답의 files 를 원장 화면이 Storage 에서 지운다.
-- 3. 회원 관리(원장만): 목록·검색(표시 이름·이메일), 이메일은 가려서 반환, 비밀번호·토큰은 다루지 않는다.
--    계정 관리는 "모든 기기 로그아웃"(auth.sessions 삭제)만. 원장 계정은 대상에서 제외.
--    정지·삭제·이메일 변경은 이 API 범위 밖(필요 시 Supabase 대시보드, 회원 본인 탈퇴는 기존 delete_my_account).
-- 4. 운영 통계(원장만): DB 에서 실제로 셀 수 있는 값만. 셀 수 없는 항목은 unavailable 로 이름만 돌려준다.
-- 5. edu_admin_audit_log: 원장의 회원 관리 작업 기록(누가·무엇을·대상·시각). 클라이언트 직접 접근 없음.
--
-- 오류: 42501 admin_required / 22023 invalid_* / 23514 값 형식 / P0002 not_found / 40001 version_conflict
--
-- 되돌리기 (학습자료·첨부 기록이 사라짐. Storage 파일은 먼저 버킷에서 비운다):
--   drop policy edu_materials_admin_write on storage.objects; drop policy edu_materials_read on storage.objects;
--   drop policy edu_materials_admin_update on storage.objects; drop policy edu_materials_admin_delete on storage.objects;
--   delete from storage.buckets where id = 'edu-materials';
--   drop function public.edu_public_list_materials(text, text, integer, integer), public.edu_public_get_material(uuid),
--     public.edu_admin_list_materials(text, text, integer, integer), public.edu_admin_save_material(uuid, jsonb, bigint),
--     public.edu_admin_material_action(uuid, text, bigint), public.edu_admin_material_history(uuid, integer),
--     public.edu_material_file_readable(text), public.edu_material_record(public.edu_materials, boolean),
--     public.edu_material_check(jsonb, uuid), public.edu_material_admin(), public.edu_admin_list_members(text, integer, integer),
--     public.edu_admin_member_action(uuid, text), public.edu_admin_stats(), public.edu_mask_email(text),
--     public.edu_admin_list_audit(integer, integer);
--   drop table public.edu_material_history, public.edu_materials, public.edu_admin_audit_log;

begin;

-- 1. 학습자료 ---------------------------------------------------------------------
create table public.edu_materials (
  id           uuid        not null default gen_random_uuid(),
  category     text        not null,
  title        text        not null,
  body         text        not null default '',
  source_title text,
  source_url   text,
  attachments  jsonb       not null default '[]',
  audience     text        not null default 'members',
  state        text        not null default 'draft',
  version      bigint      not null default 1,
  created_by   uuid,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  published_at timestamptz,
  trashed_at   timestamptz,
  constraint edu_materials_pkey primary key (id),
  constraint edu_materials_created_by_fkey foreign key (created_by) references auth.users(id) on delete set null,
  constraint edu_materials_category_check check (category in ('admissions', 'study', 'exam', 'mbti', 'parent', 'etc')),
  constraint edu_materials_title_check check (title = btrim(title) and char_length(title) between 1 and 200),
  constraint edu_materials_body_check check (char_length(body) <= 50000),
  constraint edu_materials_source_check check ((source_url is null or (source_url ~ '^https://' and char_length(source_url) <= 2000))
    and (source_title is null or char_length(source_title) between 1 and 200)),
  constraint edu_materials_attachments_check check (jsonb_typeof(attachments) = 'array' and jsonb_array_length(attachments) <= 10),
  constraint edu_materials_audience_check check (audience in ('public', 'members')),
  constraint edu_materials_state_check check (state in ('draft', 'published', 'trashed')),
  constraint edu_materials_version_check check (version >= 1),
  constraint edu_materials_published_at_check check ((state = 'published') = (published_at is not null)),
  constraint edu_materials_trashed_at_check check ((state = 'trashed') = (trashed_at is not null))
);
create index edu_materials_list_idx on public.edu_materials (state, category, updated_at desc);

create table public.edu_material_history (
  id          bigint generated always as identity,
  material_id uuid        not null,
  action      text        not null,
  actor_id    uuid,
  before_row  jsonb,
  after_row   jsonb       not null,
  created_at  timestamptz not null default now(),
  constraint edu_material_history_pkey primary key (id),
  constraint edu_material_history_material_fkey foreign key (material_id) references public.edu_materials(id) on delete cascade,
  constraint edu_material_history_actor_fkey foreign key (actor_id) references auth.users(id) on delete set null,
  constraint edu_material_history_action_check check (action in ('create', 'update', 'publish', 'unpublish', 'trash', 'restore'))
);
create index edu_material_history_material_idx on public.edu_material_history (material_id, id desc);

-- 5. 관리자 작업 기록 ------------------------------------------------------------------
create table public.edu_admin_audit_log (
  id         bigint generated always as identity,
  actor_id   uuid,
  action     text        not null,
  target_id  uuid,
  detail     jsonb       not null default '{}',
  created_at timestamptz not null default now(),
  constraint edu_admin_audit_log_pkey primary key (id),
  constraint edu_admin_audit_log_actor_fkey foreign key (actor_id) references auth.users(id) on delete set null,
  constraint edu_admin_audit_log_target_fkey foreign key (target_id) references auth.users(id) on delete set null,
  constraint edu_admin_audit_log_action_check check (action in ('member_sign_out_all'))
);
create index edu_admin_audit_log_recent_idx on public.edu_admin_audit_log (id desc);

alter table public.edu_materials enable row level security;
alter table public.edu_material_history enable row level security;
alter table public.edu_admin_audit_log enable row level security;
revoke all on public.edu_materials, public.edu_material_history, public.edu_admin_audit_log
  from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger
  on public.edu_materials, public.edu_material_history, public.edu_admin_audit_log to service_role;

-- 값 검사: category, title, body, source_title, source_url, attachments, audience 만 허용
create function public.edu_material_check(v jsonb, p_id uuid) returns void
language plpgsql immutable set search_path = '' as $$
declare a jsonb; v_paths text[] := '{}';
begin
  perform public.edu_require_keys(v, array['category', 'title', 'body', 'source_title', 'source_url', 'attachments', 'audience']);
  if v ? 'attachments' then
    if jsonb_typeof(v->'attachments') <> 'array' or jsonb_array_length(v->'attachments') > 10 then
      raise exception using errcode = '23514', message = 'invalid_attachments', hint = '첨부는 10개까지입니다.';
    end if;
    for a in select value from jsonb_array_elements(v->'attachments') loop
      perform public.edu_require_keys(a, array['path', 'name', 'size', 'mime']);
      if p_id is null
         or coalesce(a->>'path', '') !~ ('^materials/' || p_id::text || '/[A-Za-z0-9][A-Za-z0-9._-]{0,119}$')
         or char_length(btrim(coalesce(a->>'name', ''))) not between 1 and 200
         or jsonb_typeof(a->'size') <> 'number' or (a->>'size')::numeric not between 1 and 20971520
         or coalesce(a->>'mime', '') not in ('application/pdf', 'image/png', 'image/jpeg', 'image/webp',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
              'application/vnd.openxmlformats-officedocument.presentationml.presentation',
              'application/x-hwp', 'application/haansofthwp', 'application/vnd.hancom.hwpx', 'text/plain')
         or (a->>'path') = any(v_paths) then
        raise exception using errcode = '23514', message = 'invalid_attachments',
          hint = '첨부는 저장된 자료의 경로(materials/<자료 id>/파일명), 이름, 크기(20MB 이하), 허용 형식이 필요합니다.';
      end if;
      v_paths := v_paths || (a->>'path');
    end loop;
  end if;
end;
$$;
revoke all on function public.edu_material_check(jsonb, uuid) from public, anon, authenticated;

create function public.edu_material_record(m public.edu_materials, p_admin boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', m.id, 'category', m.category, 'title', m.title, 'body', m.body,
    'source_title', m.source_title, 'source_url', m.source_url, 'attachments', m.attachments, 'audience', m.audience,
    'published_at', m.published_at, 'updated_at', m.updated_at)
  || case when p_admin then jsonb_build_object('state', m.state, 'version', m.version, 'created_at', m.created_at,
       'trashed_at', m.trashed_at) else '{}'::jsonb end
$$;
revoke all on function public.edu_material_record(public.edu_materials, boolean) from public, anon, authenticated;

-- 공개 조회: 게시된 자료 중 public(비로그인 포함) 또는 members(로그인 회원)
create function public.edu_public_list_materials(p_category text, p_query text, p_limit integer, p_offset integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 100);
  v_q     text := nullif(btrim(coalesce(p_query, '')), '');
  v_rows  jsonb;
begin
  if v_q is not null and char_length(v_q) > 100 then raise exception using errcode = '22023', message = 'invalid_query'; end if;
  select jsonb_agg(r order by ord) into v_rows from (
    select row_number() over (order by m.published_at desc, m.id) ord, public.edu_material_record(m, false) r
    from public.edu_materials m
    where m.state = 'published' and public.edu_mbti_can_read(m.audience)
      and (p_category is null or m.category = p_category)
      and (v_q is null or strpos(lower(m.title || ' ' || m.body), lower(v_q)) > 0)
    order by m.published_at desc, m.id
    limit v_limit + 1 offset greatest(coalesce(p_offset, 0), 0)) x;
  return public.edu_page(v_rows, v_limit);
end;
$$;

create function public.edu_public_get_material(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m public.edu_materials%rowtype;
begin
  select * into m from public.edu_materials where id = p_id and state = 'published' and public.edu_mbti_can_read(audience);
  if not found then raise exception using errcode = 'P0002', message = 'not_found'; end if;
  return public.edu_material_record(m, false);
end;
$$;

-- 첨부 읽기 권한 (storage.objects 정책에서 사용)
create function public.edu_material_file_readable(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.edu_is_admin() or exists (
    select 1 from public.edu_materials m
    where m.state = 'published' and public.edu_mbti_can_read(m.audience)
      and m.id::text = split_part(p_name, '/', 2)
      and m.attachments @> jsonb_build_array(jsonb_build_object('path', p_name)))
$$;

create function public.edu_admin_list_materials(p_state text, p_category text, p_limit integer, p_offset integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 100);
  v_rows  jsonb;
begin
  perform public.edu_admin_require();
  if p_state is not null and p_state not in ('draft', 'published', 'trashed') then
    raise exception using errcode = '22023', message = 'invalid_state';
  end if;
  select jsonb_agg(r order by ord) into v_rows from (
    select row_number() over (order by m.updated_at desc, m.id) ord, public.edu_material_record(m, true) r
    from public.edu_materials m
    where (p_state is null and m.state <> 'trashed' or m.state = p_state)
      and (p_category is null or m.category = p_category)
    order by m.updated_at desc, m.id
    limit v_limit + 1 offset greatest(coalesce(p_offset, 0), 0)) x;
  return public.edu_page(v_rows, v_limit);
end;
$$;

-- 저장: p_id null → 새 초안(첨부는 id 를 받은 뒤 다시 저장). 기존 자료 저장 → 초안(게시 중이면 게시 해제).
create function public.edu_admin_save_material(p_id uuid, p_values jsonb, p_expected_version bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.edu_admin_require();
  m     public.edu_materials%rowtype;
  old   public.edu_materials%rowtype;
begin
  if jsonb_typeof(p_values) is distinct from 'object' then raise exception using errcode = '22023', message = 'invalid_values'; end if;
  if p_id is null then
    perform public.edu_material_check(p_values, null);
    insert into public.edu_materials(category, title, body, source_title, source_url, audience, created_by)
      values (p_values->>'category', btrim(coalesce(p_values->>'title', '')), coalesce(p_values->>'body', ''),
              nullif(btrim(coalesce(p_values->>'source_title', '')), ''), nullif(btrim(coalesce(p_values->>'source_url', '')), ''),
              coalesce(p_values->>'audience', 'members'), v_uid)
      returning * into m;
    insert into public.edu_material_history(material_id, action, actor_id, after_row) values (m.id, 'create', v_uid, to_jsonb(m));
    return jsonb_build_object('status', 'ok', 'record', public.edu_material_record(m, true));
  end if;
  if p_expected_version is null then raise exception using errcode = '22023', message = 'version_required'; end if;
  select * into old from public.edu_materials where id = p_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'not_found'; end if;
  if old.version <> p_expected_version then
    raise exception using errcode = '40001', message = 'version_conflict', hint = '다른 기기에서 바뀌었습니다. 새로고침해 주세요.';
  end if;
  if old.state = 'trashed' then raise exception using errcode = '22023', message = 'invalid_transition', detail = 'trashed'; end if;
  perform public.edu_material_check(p_values, p_id);
  update public.edu_materials set
    category = coalesce(p_values->>'category', category),
    title = case when p_values ? 'title' then btrim(coalesce(p_values->>'title', '')) else title end,
    body = case when p_values ? 'body' then coalesce(p_values->>'body', '') else body end,
    source_title = case when p_values ? 'source_title' then nullif(btrim(coalesce(p_values->>'source_title', '')), '') else source_title end,
    source_url = case when p_values ? 'source_url' then nullif(btrim(coalesce(p_values->>'source_url', '')), '') else source_url end,
    attachments = case when p_values ? 'attachments' then p_values->'attachments' else attachments end,
    audience = coalesce(p_values->>'audience', audience),
    state = 'draft', published_at = null, version = version + 1, updated_at = now()
  where id = p_id returning * into m;
  insert into public.edu_material_history(material_id, action, actor_id, before_row, after_row)
    values (m.id, 'update', v_uid, to_jsonb(old), to_jsonb(m));
  return jsonb_build_object('status', 'ok', 'record', public.edu_material_record(m, true),
    'removed_files', coalesce((select jsonb_agg(o->'path') from jsonb_array_elements(old.attachments) o
                               where not m.attachments @> jsonb_build_array(jsonb_build_object('path', o->>'path'))), '[]'));
end;
$$;

create function public.edu_admin_material_action(p_id uuid, p_action text, p_expected_version bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.edu_admin_require();
  m     public.edu_materials%rowtype;
  old   public.edu_materials%rowtype;
begin
  if p_action is null or p_action not in ('publish', 'unpublish', 'trash', 'restore', 'purge') then
    raise exception using errcode = '22023', message = 'invalid_action';
  end if;
  if p_expected_version is null then raise exception using errcode = '22023', message = 'version_required'; end if;
  select * into old from public.edu_materials where id = p_id for update;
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
    delete from public.edu_materials where id = p_id;
    -- 원장 화면이 이 경로들을 Storage(edu-materials)에서 지운다.
    return jsonb_build_object('status', 'ok', 'purged', true,
      'files', coalesce((select jsonb_agg(a->'path') from jsonb_array_elements(old.attachments) a), '[]'));
  end if;
  update public.edu_materials set
    state = case p_action when 'publish' then 'published' when 'trash' then 'trashed' else 'draft' end,
    published_at = case when p_action = 'publish' then now() end,
    trashed_at = case when p_action = 'trash' then now() end,
    version = version + 1, updated_at = now()
  where id = p_id returning * into m;
  insert into public.edu_material_history(material_id, action, actor_id, before_row, after_row)
    values (m.id, p_action, v_uid, to_jsonb(old), to_jsonb(m));
  return jsonb_build_object('status', 'ok', 'record', public.edu_material_record(m, true));
end;
$$;

create function public.edu_admin_material_history(p_id uuid, p_limit integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.edu_admin_require();
  return jsonb_build_object('records', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'action', h.action,
      'actor', case when h.actor_id is null then null else public.edu_admin_member_label(h.actor_id) end,
      'before', h.before_row, 'after', h.after_row, 'created_at', h.created_at) order by h.id desc)
    from (select * from public.edu_material_history where material_id = p_id order by id desc
          limit least(greatest(coalesce(p_limit, 20), 1), 100)) h), '[]'::jsonb));
end;
$$;

-- 2. 첨부 저장소 ------------------------------------------------------------------
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('edu-materials', 'edu-materials', false, 20971520, array['application/pdf', 'image/png', 'image/jpeg', 'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/x-hwp', 'application/haansofthwp', 'application/vnd.hancom.hwpx', 'text/plain'])
on conflict (id) do nothing;

-- 정책에서 부르는 원장 확인(본인이 원장인지 true/false 만 돌려준다). edu_is_admin 자체는 계속 닫아 둔다.
create function public.edu_material_admin() returns boolean
language sql stable security definer set search_path = '' as $$ select public.edu_is_admin() $$;
revoke all on function public.edu_material_admin() from public, anon, authenticated;
grant execute on function public.edu_material_admin() to authenticated;

create policy edu_materials_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'edu-materials' and public.edu_material_file_readable(name));
create policy edu_materials_admin_write on storage.objects for insert to authenticated
  with check (bucket_id = 'edu-materials' and public.edu_material_admin() and name ~ '^materials/[0-9a-f-]{36}/[A-Za-z0-9][A-Za-z0-9._-]{0,119}$');
create policy edu_materials_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'edu-materials' and public.edu_material_admin())
  with check (bucket_id = 'edu-materials' and public.edu_material_admin() and name ~ '^materials/[0-9a-f-]{36}/[A-Za-z0-9][A-Za-z0-9._-]{0,119}$');
create policy edu_materials_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'edu-materials' and public.edu_material_admin());

-- 3. 회원 관리 ---------------------------------------------------------------------
-- ab***@ex***.com 처럼 가린다. 이메일이 없으면 null.
create function public.edu_mask_email(p_email text) returns text
language sql immutable set search_path = '' as $$
  select case when p_email is null or position('@' in p_email) = 0 then null else
    left(split_part(p_email, '@', 1), least(2, greatest(char_length(split_part(p_email, '@', 1)) - 1, 1))) || '***@'
    || left(split_part(p_email, '@', 2), 2) || '***'
    || coalesce(substring(split_part(p_email, '@', 2) from '(\.[^.]+)$'), '') end
$$;
revoke all on function public.edu_mask_email(text) from public, anon, authenticated;

-- p_query: 표시 이름 일부 또는 이메일 일부. 결과의 이메일은 가려진다. 성적·목표 내용은 돌려주지 않고 건수만.
create function public.edu_admin_list_members(p_query text, p_limit integer, p_offset integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 100);
  v_q     text := lower(nullif(btrim(coalesce(p_query, '')), ''));
  v_rows  jsonb;
begin
  perform public.edu_admin_require();
  if v_q is not null and char_length(v_q) > 100 then raise exception using errcode = '22023', message = 'invalid_query'; end if;
  select jsonb_agg(r order by ord) into v_rows from (
    select row_number() over (order by u.created_at desc, u.id) ord, jsonb_build_object(
      'user_id', u.id, 'email_masked', public.edu_mask_email(u.email), 'display_name', p.display_name,
      'joined_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at,
      'status', case when u.banned_until is not null and u.banned_until > now() then 'suspended'
                     when u.email_confirmed_at is null then 'unverified' else 'active' end,
      'is_admin', exists (select 1 from public.edu_admins a where a.user_id = u.id),
      'active_sessions', (select count(*) from auth.sessions s where s.user_id = u.id),
      'exam_count', (select count(*) from public.edu_exams e where e.user_id = u.id),
      'target_count', (select count(*) from public.edu_target_universities t where t.user_id = u.id)) r
    from auth.users u left join public.edu_profiles p on p.user_id = u.id
    where u.deleted_at is null and not coalesce(u.is_anonymous, false)
      and (v_q is null or strpos(lower(coalesce(p.display_name, '')), v_q) > 0 or strpos(lower(coalesce(u.email, '')), v_q) > 0)
    order by u.created_at desc, u.id
    limit v_limit + 1 offset greatest(coalesce(p_offset, 0), 0)) x;
  return public.edu_page(v_rows, v_limit);
end;
$$;

-- 계정 관리: sign_out_all = 그 회원의 모든 로그인 세션 종료. 원장 계정은 대상이 아니다(ICHEONG ONE ID 계정 설정 사용).
create function public.edu_admin_member_action(p_user_id uuid, p_action text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.edu_admin_require();
  v_n   integer;
begin
  if p_action is distinct from 'sign_out_all' then raise exception using errcode = '22023', message = 'invalid_action'; end if;
  if not exists (select 1 from auth.users where id = p_user_id and deleted_at is null) then
    raise exception using errcode = 'P0002', message = 'not_found';
  end if;
  if exists (select 1 from public.edu_admins where user_id = p_user_id) then
    raise exception using errcode = '22023', message = 'admin_target', hint = '원장 계정은 ICHEONG ONE ID 계정 설정에서 관리합니다.';
  end if;
  delete from auth.sessions where user_id = p_user_id;
  get diagnostics v_n = row_count;
  insert into public.edu_admin_audit_log(actor_id, action, target_id, detail)
    values (v_uid, 'member_sign_out_all', p_user_id, jsonb_build_object('sessions', v_n));
  return jsonb_build_object('status', 'ok', 'sessions_ended', v_n);
end;
$$;

create function public.edu_admin_list_audit(p_limit integer, p_offset integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 100);
  v_rows  jsonb;
begin
  perform public.edu_admin_require();
  select jsonb_agg(r order by ord) into v_rows from (
    select row_number() over (order by g.id desc) ord, jsonb_build_object('id', g.id, 'action', g.action,
      'actor', case when g.actor_id is null then null else public.edu_admin_member_label(g.actor_id) end,
      'target', case when g.target_id is null then '탈퇴한 회원' else public.edu_admin_member_label(g.target_id) end,
      'detail', g.detail, 'created_at', g.created_at) r
    from public.edu_admin_audit_log g order by g.id desc
    limit v_limit + 1 offset greatest(coalesce(p_offset, 0), 0)) x;
  return public.edu_page(v_rows, v_limit);
end;
$$;

-- 4. 운영 통계 ---------------------------------------------------------------------
create function public.edu_admin_stats() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.edu_admin_require();
  return jsonb_build_object(
    'generated_at', now(),
    'members', (select jsonb_build_object(
        'total', count(*),
        'verified', count(*) filter (where email_confirmed_at is not null),
        'new_7d', count(*) filter (where created_at >= now() - interval '7 days'),
        'new_30d', count(*) filter (where created_at >= now() - interval '30 days'))
      from auth.users where deleted_at is null and not coalesce(is_anonymous, false)),
    'admissions', jsonb_build_object(
        'universities', (select count(*) from public.edu_universities),
        'programs', (select count(*) from public.edu_admission_programs where state = 'published'),
        'sources', (select count(*) from public.edu_admission_sources where published),
        'drafts', (select count(*) from public.edu_admission_programs where state = 'draft')),
    'briefings', (select jsonb_build_object('published', count(*) filter (where published and trashed_at is null),
        'drafts', count(*) filter (where not published and trashed_at is null)) from public.edu_briefings),
    'materials', (select jsonb_build_object('published', count(*) filter (where state = 'published'),
        'public', count(*) filter (where state = 'published' and audience = 'public'),
        'drafts', count(*) filter (where state = 'draft')) from public.edu_materials),
    'mbti', (select jsonb_build_object('published', count(*) filter (where state = 'published'),
        'drafts', count(*) filter (where state = 'draft')) from public.edu_mbti_contents),
    'notices', (select jsonb_build_object('published', count(*) filter (where state = 'published')) from public.edu_notices),
    'records', jsonb_build_object('exams', (select count(*) from public.edu_exams),
        'members_with_exams', (select count(distinct user_id) from public.edu_exams)),
    'briefing_ingest', (select jsonb_build_object('last_status', g.status, 'last_at', g.updated_at)
        from public.edu_briefing_ingest_log g order by g.updated_at desc limit 1),
    -- DB 로 셀 수 없어 제공하지 않는 항목: 화면은 '미연동'으로 표시한다.
    'unavailable', jsonb_build_array('visitors', 'service_uptime', 'app_version', 'error_rate'));
end;
$$;

-- 실행 권한 ----------------------------------------------------------------------
revoke all on function public.edu_public_list_materials(text, text, integer, integer), public.edu_public_get_material(uuid),
  public.edu_material_file_readable(text), public.edu_admin_list_materials(text, text, integer, integer),
  public.edu_admin_save_material(uuid, jsonb, bigint), public.edu_admin_material_action(uuid, text, bigint),
  public.edu_admin_material_history(uuid, integer), public.edu_admin_list_members(text, integer, integer),
  public.edu_admin_member_action(uuid, text), public.edu_admin_list_audit(integer, integer), public.edu_admin_stats()
  from public, anon, authenticated;
grant execute on function public.edu_public_list_materials(text, text, integer, integer), public.edu_public_get_material(uuid),
  public.edu_material_file_readable(text) to anon, authenticated;
grant execute on function public.edu_admin_list_materials(text, text, integer, integer),
  public.edu_admin_save_material(uuid, jsonb, bigint), public.edu_admin_material_action(uuid, text, bigint),
  public.edu_admin_material_history(uuid, integer), public.edu_admin_list_members(text, integer, integer),
  public.edu_admin_member_action(uuid, text), public.edu_admin_list_audit(integer, integer), public.edu_admin_stats()
  to authenticated;

commit;
