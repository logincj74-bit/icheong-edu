-- 원장 공지 게시: edu_notices 테이블과 공개 조회·원장 관리 RPC 4개
--
-- 전제: main 457824b (20261213210000 까지 운영 적용). 기존 마이그레이션은 다시 실행하지 않는다.
-- 규격: docs/NOTICE_CONTRACT.md (Work, feature/edu-notices). 함수명·인자·응답은 규격 그대로.
-- 기존 edu_briefings 와 주간 브리핑 자동화는 변경하지 않는다.
--
-- 설계
-- 1. edu_notices(id, title, body, is_pinned, state, version, created_at, updated_at, published_at)
--    회원 식별자·학생 기록 없음. RLS 켜고 정책 없음, 클라이언트(anon·authenticated) 권한 없음.
-- 2. 공개 조회 edu_public_list_notices: published 만, anon·authenticated 호출 가능, state·version 미포함.
-- 3. 관리 RPC 3개: 기존 edu_admin_require() 로 원장만 (edu_admins 의 UUID 기준, 이메일·메타데이터 미사용).
-- 4. 상태: 저장은 항상 draft. 게시 중 공지를 저장하면 draft 로 전환(published_at = null).
--    publish draft→published / unpublish published→draft / trash draft·published→trashed / restore trashed→draft.
--    자동 재게시·자동 삭제·영구삭제 없음.
-- 5. 동시 수정: 대상 행을 잠근(for update) 뒤 version 을 비교. 다르면 40001, 같으면 처리 후 version + 1.
--    version·created_at·updated_at·published_at 은 서버가 정한다.
-- 6. 제목은 서버에서 앞뒤 공백을 제거한 뒤 1~120자. 본문은 1~10000자이고 공백만으로는 불가. 일반 텍스트로 저장만 한다.
--
-- 오류: 42501 admin_required / 22023 invalid_state·invalid_action·invalid_transition·version_required·
--       version_not_allowed·notice_trashed / 23514 제목·본문 길이·형식 / P0002 not_found / 40001 version_conflict
--
-- 운영 적용 전 확인 (읽기 전용, 0 이어야 함):
--   select count(*) from pg_class where relname = 'edu_notices';
-- 되돌리기 (공지 내용이 사라짐):
--   drop function public.edu_public_list_notices(integer, integer), public.edu_admin_list_notices(text, integer, integer),
--     public.edu_admin_save_notice(uuid, text, text, boolean, bigint), public.edu_admin_notice_action(uuid, text, bigint),
--     public.edu_notice_admin_record(public.edu_notices);
--   drop table public.edu_notices;

begin;

create table public.edu_notices (
  id           uuid        not null default gen_random_uuid(),
  title        text        not null,
  body         text        not null,
  is_pinned    boolean     not null default false,
  state        text        not null default 'draft',
  version      bigint      not null default 1,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  published_at timestamptz,
  constraint edu_notices_pkey primary key (id),
  constraint edu_notices_title_check check (title = btrim(title) and char_length(title) between 1 and 120),
  constraint edu_notices_body_check check (char_length(body) between 1 and 10000 and body ~ '\S'),
  constraint edu_notices_state_check check (state in ('draft', 'published', 'trashed')),
  constraint edu_notices_version_check check (version >= 1),
  constraint edu_notices_published_at_check check ((state = 'published') = (published_at is not null))
);
create index edu_notices_public_idx on public.edu_notices using btree (is_pinned desc, published_at desc, id)
  where state = 'published';
create index edu_notices_admin_idx on public.edu_notices using btree (state, updated_at desc, id);

alter table public.edu_notices enable row level security;
revoke all on public.edu_notices from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on public.edu_notices to service_role;

-- 관리자 응답 레코드
create function public.edu_notice_admin_record(n public.edu_notices) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', n.id, 'title', n.title, 'body', n.body, 'is_pinned', n.is_pinned, 'state', n.state,
                            'version', n.version, 'created_at', n.created_at, 'updated_at', n.updated_at,
                            'published_at', n.published_at)
$$;
revoke all on function public.edu_notice_admin_record(public.edu_notices) from public, anon, authenticated;

-- 1. 공개 조회 -----------------------------------------------------------------
create function public.edu_public_list_notices(p_limit integer, p_offset integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_limit  integer := least(greatest(coalesce(p_limit, 20), 1), 20);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_rows   jsonb;
begin
  select coalesce(jsonb_agg(r order by ord), '[]') into v_rows from (
    select row_number() over (order by n.is_pinned desc, n.published_at desc, n.id) ord,
      jsonb_build_object('id', n.id, 'title', n.title, 'body', n.body, 'is_pinned', n.is_pinned,
                         'published_at', n.published_at, 'updated_at', n.updated_at) r
    from public.edu_notices n
    where n.state = 'published'
    order by n.is_pinned desc, n.published_at desc, n.id
    limit v_limit + 1 offset v_offset) x;
  return jsonb_build_object(
    'records', coalesce((select jsonb_agg(v order by n) from jsonb_array_elements(v_rows) with ordinality a(v, n)
                         where n <= v_limit), '[]'::jsonb),
    'has_more', jsonb_array_length(v_rows) > v_limit);
end;
$$;

-- 2. 원장 목록 -----------------------------------------------------------------
create function public.edu_admin_list_notices(p_state text, p_limit integer, p_offset integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_limit  integer := least(greatest(coalesce(p_limit, 20), 1), 20);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_rows   jsonb;
begin
  perform public.edu_admin_require();
  if p_state is null or p_state not in ('draft', 'published', 'trashed') then
    raise exception using errcode = '22023', message = 'invalid_state';
  end if;
  select coalesce(jsonb_agg(r order by ord), '[]') into v_rows from (
    select row_number() over (order by n.updated_at desc, n.id) ord, public.edu_notice_admin_record(n) r
    from public.edu_notices n
    where n.state = p_state
    order by n.updated_at desc, n.id
    limit v_limit + 1 offset v_offset) x;
  return jsonb_build_object(
    'records', coalesce((select jsonb_agg(v order by n) from jsonb_array_elements(v_rows) with ordinality a(v, n)
                         where n <= v_limit), '[]'::jsonb),
    'has_more', jsonb_array_length(v_rows) > v_limit);
end;
$$;

-- 3. 저장 (항상 초안) -------------------------------------------------------------
create function public.edu_admin_save_notice(p_id uuid, p_title text, p_body text, p_is_pinned boolean,
                                             p_expected_version bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_title text := btrim(p_title);
  n       public.edu_notices%rowtype;
begin
  perform public.edu_admin_require();
  if v_title is null or p_body is null then
    raise exception using errcode = '23514', message = 'title_body_required', hint = '제목과 본문을 입력해 주세요.';
  end if;

  if p_id is null then
    if p_expected_version is not null then
      raise exception using errcode = '22023', message = 'version_not_allowed';
    end if;
    insert into public.edu_notices(title, body, is_pinned, state)
      values (v_title, p_body, coalesce(p_is_pinned, false), 'draft')
      returning * into n;
  else
    if p_expected_version is null then
      raise exception using errcode = '22023', message = 'version_required';
    end if;
    select * into n from public.edu_notices where id = p_id for update;
    if not found then raise exception using errcode = 'P0002', message = 'not_found'; end if;
    if n.version <> p_expected_version then
      raise exception using errcode = '40001', message = 'version_conflict',
        hint = '다른 기기에서 먼저 수정되었습니다. 목록을 새로고침한 뒤 다시 저장해 주세요.';
    end if;
    if n.state = 'trashed' then
      raise exception using errcode = '22023', message = 'notice_trashed', hint = '휴지통의 공지는 복원한 뒤 수정해 주세요.';
    end if;
    update public.edu_notices set
      title = v_title, body = p_body, is_pinned = coalesce(p_is_pinned, false),
      state = 'draft', published_at = null, version = version + 1, updated_at = now()
    where id = p_id
    returning * into n;
  end if;
  return jsonb_build_object('status', 'ok', 'record', public.edu_notice_admin_record(n));
end;
$$;

-- 4. 상태 전환 -------------------------------------------------------------------
create function public.edu_admin_notice_action(p_id uuid, p_action text, p_expected_version bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  n       public.edu_notices%rowtype;
  v_from  text[];
  v_to    text;
begin
  perform public.edu_admin_require();
  case p_action
    when 'publish'   then v_from := array['draft'];              v_to := 'published';
    when 'unpublish' then v_from := array['published'];          v_to := 'draft';
    when 'trash'     then v_from := array['draft', 'published']; v_to := 'trashed';
    when 'restore'   then v_from := array['trashed'];            v_to := 'draft';
    else raise exception using errcode = '22023', message = 'invalid_action';
  end case;
  if p_id is null then raise exception using errcode = 'P0002', message = 'not_found'; end if;
  if p_expected_version is null then raise exception using errcode = '22023', message = 'version_required'; end if;

  select * into n from public.edu_notices where id = p_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'not_found'; end if;
  if n.version <> p_expected_version then
    raise exception using errcode = '40001', message = 'version_conflict',
      hint = '다른 기기에서 먼저 변경되었습니다. 목록을 새로고침해 주세요.';
  end if;
  if n.state <> all (v_from) then
    raise exception using errcode = '22023', message = 'invalid_transition', detail = n.state || ' -> ' || p_action;
  end if;

  update public.edu_notices set
    state = v_to,
    published_at = case when v_to = 'published' then now() else null end,
    version = version + 1, updated_at = now()
  where id = p_id
  returning * into n;
  return jsonb_build_object('status', 'ok', 'record', public.edu_notice_admin_record(n));
end;
$$;

-- 실행 권한: 공개 조회는 익명 포함, 관리 RPC 는 로그인 회원만 호출 가능(원장 여부는 함수 안에서 확인)
revoke all on function public.edu_public_list_notices(integer, integer), public.edu_admin_list_notices(text, integer, integer),
  public.edu_admin_save_notice(uuid, text, text, boolean, bigint), public.edu_admin_notice_action(uuid, text, bigint)
  from public, anon, authenticated;
grant execute on function public.edu_public_list_notices(integer, integer) to anon, authenticated;
grant execute on function public.edu_admin_list_notices(text, integer, integer),
  public.edu_admin_save_notice(uuid, text, text, boolean, bigint), public.edu_admin_notice_action(uuid, text, bigint)
  to authenticated;

commit;
