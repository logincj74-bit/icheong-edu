-- 입시 주간 브리핑 2단계: 관심 브리핑 보관함 + 주제 태그 + 새 브리핑 웹 푸시 알림 (원장 승인 2026-12-21)
-- 영향: 새 표 3개(보관함·푸시 구독·발송 기록), 설정 표 1개(edu_private), edu_briefings.topics 칸 추가,
--       공개 조회·레코드 함수에 'topics' 키 추가(기존 키 유지), 브리핑이 처음 공개될 때 발송 대기열에 넣는 트리거.
--       기존 행 변경·삭제 없음.
-- 되돌리기:
--   drop trigger if exists edu_briefing_push_enqueue on public.edu_briefings;
--   drop function if exists edu_private.enqueue_briefing_push(); drop function if exists edu_private.wake_push_dispatcher();
--   drop function if exists public.edu_push_config(), public.edu_save_push_subscription(text,text,text),
--     public.edu_push_device_status(text), public.edu_disable_push_subscription(text), public.edu_push_server_config(),
--     public.edu_initialize_web_push(text,text,text), public.edu_claim_push_deliveries(), public.edu_finish_push_delivery(bigint,integer),
--     public.edu_push_user_subscriptions(uuid), public.edu_admin_set_briefing_topics(uuid,text[]);
--   drop table if exists edu_private.push_deliveries, edu_private.push_notified, edu_private.push_settings;
--   drop table if exists public.edu_push_subscriptions, public.edu_briefing_bookmarks; drop schema if exists edu_private;
--   (topics 칸·함수 키는 남겨도 무해. 지우려면 함수 이전 정의 복원 후 alter table public.edu_briefings drop column topics)
begin;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
-- pg_net: 운영(Supabase)에는 있고, 로컬 테스트 DB에는 없으면 supabase_stub.sql의 net.http_post 대역을 씀
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
  end if;
end $$;

-- 1) 관심 브리핑 보관함 (회원 본인 행만)
create table if not exists public.edu_briefing_bookmarks (
  user_id     uuid not null references auth.users(id) on delete cascade,
  briefing_id uuid not null references public.edu_briefings(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, briefing_id)
);
alter table public.edu_briefing_bookmarks enable row level security;
revoke all on public.edu_briefing_bookmarks from public, anon, authenticated;
grant select, insert, delete on public.edu_briefing_bookmarks to authenticated;
create policy edu_briefing_bookmarks_own_select on public.edu_briefing_bookmarks for select to authenticated
  using (user_id = (select auth.uid()));
create policy edu_briefing_bookmarks_own_insert on public.edu_briefing_bookmarks for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.edu_briefings b where b.id = briefing_id and b.published));
create policy edu_briefing_bookmarks_own_delete on public.edu_briefing_bookmarks for delete to authenticated
  using (user_id = (select auth.uid()));

-- 2) 주제 태그
alter table public.edu_briefings add column if not exists topics text[]
  check (topics is null or cardinality(topics) <= 12);

create or replace function public.edu_admin_set_briefing_topics(p_id uuid, p_topics text[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare b public.edu_briefings%rowtype; t text[];
begin
  perform public.edu_admin_require();
  select coalesce(array_agg(distinct x order by x), '{}') into t from unnest(coalesce(p_topics, '{}')) x;
  if exists (select 1 from unnest(t) x where x not in ('수시','정시','학생부교과','학생부종합','논술','수능최저',
      '지역인재','지역의사','의약학계열','모집인원','입시제도 변경','입시 일정')) then
    raise exception using errcode = '22023', message = 'invalid_topic';
  end if;
  update public.edu_briefings set topics = nullif(t, '{}'), updated_at = now() where id = p_id returning * into b;
  if not found then raise exception using errcode = 'P0002', message = 'not_found'; end if;
  return jsonb_build_object('status', 'ok', 'record', public.edu_briefing_record(b));
end;$$;
revoke all on function public.edu_admin_set_briefing_topics(uuid, text[]) from public, anon;
grant execute on function public.edu_admin_set_briefing_topics(uuid, text[]) to authenticated;

create or replace function public.edu_briefing_record(b public.edu_briefings)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', b.id, 'week_start', b.week_start, 'title', b.title, 'body', b.body,
    'source_links', b.source_links, 'admission_year', b.admission_year, 'universities', to_jsonb(b.universities),
    'published', b.published, 'trashed_at', b.trashed_at, 'origin', b.origin, 'version', b.version,
    'created_at', b.created_at, 'updated_at', b.updated_at, 'topics', to_jsonb(coalesce(b.topics, '{}')))
$$;

create or replace function public.edu_public_search_briefings(p_query text, p_admission_year integer, p_university text, p_limit integer, p_offset integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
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
        'universities', to_jsonb(b.universities), 'updated_at', b.updated_at,
        'topics', to_jsonb(coalesce(b.topics, '{}'))) r
    from public.edu_briefings b
    where b.published
      and (p_admission_year is null or b.admission_year = p_admission_year)
      and (v_u is null or v_u = any (b.universities))
      and (v_q is null or strpos(lower(b.title || ' ' || b.body), lower(v_q)) > 0)
    order by b.week_start desc, b.id
    limit v_limit + 1 offset greatest(coalesce(p_offset, 0), 0)) x;
  return public.edu_page(v_rows, v_limit);
end;$$;

-- 3) 웹 푸시 (청라앱 방식)
create schema if not exists edu_private;
revoke all on schema edu_private from public, anon, authenticated;

create table if not exists edu_private.push_settings (
  singleton boolean primary key default true check (singleton),
  public_key text, private_key text, subject text,
  webhook_secret text not null default encode(extensions.gen_random_bytes(32), 'hex'),
  dispatcher_url text not null default 'https://atgduegsperebglquevq.supabase.co/functions/v1/edu-push',
  enabled boolean not null default false
);
insert into edu_private.push_settings(singleton) values (true) on conflict do nothing;
revoke all on edu_private.push_settings from public, anon, authenticated;

create table if not exists public.edu_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique, p256dh text not null, auth_key text not null,
  enabled boolean not null default true, updated_at timestamptz not null default clock_timestamp()
);
alter table public.edu_push_subscriptions enable row level security;
revoke all on public.edu_push_subscriptions from public, anon, authenticated;
create index if not exists edu_push_subscriptions_user on public.edu_push_subscriptions(user_id) where enabled;

-- 브리핑마다 한 번만 알림(재공개해도 다시 보내지 않음)
create table if not exists edu_private.push_notified (
  briefing_id uuid primary key references public.edu_briefings(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp()
);
revoke all on edu_private.push_notified from public, anon, authenticated;
-- 이미 공개된 브리핑(제1·2호)은 다시 알리지 않음
insert into edu_private.push_notified(briefing_id) select id from public.edu_briefings where published on conflict do nothing;

create table if not exists edu_private.push_deliveries (
  id bigint generated always as identity primary key,
  briefing_id uuid not null references public.edu_briefings(id) on delete cascade,
  subscription_id uuid not null references public.edu_push_subscriptions(id) on delete cascade,
  state text not null default 'pending' check (state in ('pending','processing','sent','failed','cancelled')),
  attempts integer not null default 0, next_attempt_at timestamptz not null default clock_timestamp(),
  last_attempt_at timestamptz, finished_at timestamptz, http_status integer,
  created_at timestamptz not null default clock_timestamp(),
  unique (briefing_id, subscription_id)
);
create index if not exists edu_push_deliveries_due on edu_private.push_deliveries(state, next_attempt_at, created_at)
  where attempts < 3 and state in ('pending','failed','processing');
revoke all on edu_private.push_deliveries from public, anon, authenticated;

create or replace function public.edu_push_config()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('enabled', s.enabled, 'public_key', case when s.enabled then s.public_key end)
  from edu_private.push_settings s where singleton
$$;

create or replace function public.edu_save_push_subscription(push_endpoint text, push_p256dh text, push_auth text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare result_id uuid;
begin
  if (select auth.uid()) is null then raise exception using errcode = '42501', message = 'login_required'; end if;
  if not exists (select 1 from edu_private.push_settings where singleton and enabled) then
    raise exception using errcode = '55000', message = 'push_not_ready';
  end if;
  if push_endpoint is null or length(push_endpoint) > 2000
     or push_endpoint !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-zA-Z0-9-]+\.push\.apple\.com|[a-zA-Z0-9.-]+\.notify\.windows\.com)/'
     or push_p256dh is null or push_p256dh !~ '^[A-Za-z0-9_-]{80,100}$'
     or push_auth is null or push_auth !~ '^[A-Za-z0-9_-]{16,32}$' then
    raise exception using errcode = '22023', message = 'invalid_subscription';
  end if;
  insert into public.edu_push_subscriptions(user_id, endpoint, p256dh, auth_key)
  values ((select auth.uid()), push_endpoint, push_p256dh, push_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth_key = excluded.auth_key,
    enabled = true, updated_at = clock_timestamp()
  where public.edu_push_subscriptions.user_id = (select auth.uid())
     or (public.edu_push_subscriptions.p256dh = excluded.p256dh and public.edu_push_subscriptions.auth_key = excluded.auth_key)
  returning id into result_id;
  if result_id is null then raise exception using errcode = '42501', message = 'subscription_conflict'; end if;
  return result_id;
end;$$;

create or replace function public.edu_push_device_status(push_endpoint text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.edu_push_subscriptions
    where user_id = (select auth.uid()) and endpoint = push_endpoint and enabled)
$$;

create or replace function public.edu_disable_push_subscription(push_endpoint text)
returns void language sql security definer set search_path = '' as $$
  update public.edu_push_subscriptions set enabled = false, updated_at = clock_timestamp()
  where user_id = (select auth.uid()) and endpoint = push_endpoint
$$;

create or replace function edu_private.wake_push_dispatcher()
returns void language plpgsql security definer set search_path = '' as $$
declare s edu_private.push_settings%rowtype;
begin
  select * into s from edu_private.push_settings where singleton;
  if not s.enabled then return; end if;
  perform net.http_post(url := s.dispatcher_url, body := '{"action":"dispatch"}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-edu-webhook', s.webhook_secret),
    timeout_milliseconds := 10000);
end;$$;
revoke all on function edu_private.wake_push_dispatcher() from public, anon, authenticated;

create or replace function edu_private.enqueue_briefing_push()
returns trigger language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if new.published and new.trashed_at is null
     and (tg_op = 'INSERT' or not coalesce(old.published, false))
     and exists (select 1 from edu_private.push_settings where singleton and enabled) then
    insert into edu_private.push_notified(briefing_id) values (new.id) on conflict do nothing;
    get diagnostics n = row_count;
    if n = 1 then
      insert into edu_private.push_deliveries(briefing_id, subscription_id)
      select new.id, s.id from public.edu_push_subscriptions s where s.enabled on conflict do nothing;
      perform edu_private.wake_push_dispatcher();
    end if;
  end if;
  return new;
end;$$;
revoke all on function edu_private.enqueue_briefing_push() from public, anon, authenticated;
drop trigger if exists edu_briefing_push_enqueue on public.edu_briefings;
create trigger edu_briefing_push_enqueue after insert or update of published on public.edu_briefings
  for each row execute function edu_private.enqueue_briefing_push();

-- 서버(edge function, service_role) 전용
create or replace function public.edu_push_server_config()
returns jsonb language sql security definer set search_path = '' as $$
  select to_jsonb(s) from edu_private.push_settings s where singleton
$$;

create or replace function public.edu_initialize_web_push(vapid_public text, vapid_private text, vapid_subject text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if vapid_public is null or vapid_public !~ '^[A-Za-z0-9_-]{87}$' or vapid_private is null or vapid_private !~ '^[A-Za-z0-9_-]{43}$'
     or vapid_subject is distinct from 'https://logincj74-bit.github.io/icheong-edu/' then
    raise exception using errcode = '22023', message = 'invalid_vapid';
  end if;
  update edu_private.push_settings set public_key = coalesce(public_key, vapid_public),
    private_key = coalesce(private_key, vapid_private), subject = coalesce(subject, vapid_subject), enabled = true
  where singleton;
  return jsonb_build_object('enabled', true, 'public_key', (select public_key from edu_private.push_settings where singleton));
end;$$;

create or replace function public.edu_claim_push_deliveries()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare item record; batch jsonb := '[]'::jsonb;
begin
  for item in
    select d.id as delivery_id, b.id as briefing_id, b.title, b.published, b.trashed_at,
           s.id as subscription_id, s.endpoint, s.p256dh, s.auth_key, s.enabled
    from edu_private.push_deliveries d
    join public.edu_briefings b on b.id = d.briefing_id
    join public.edu_push_subscriptions s on s.id = d.subscription_id
    where d.attempts < 3 and ((d.state in ('pending','failed') and d.next_attempt_at <= clock_timestamp())
       or (d.state = 'processing' and d.last_attempt_at < clock_timestamp() - interval '2 minutes'))
    order by d.created_at, d.id limit 20 for update of d skip locked
  loop
    if not item.enabled or not item.published or item.trashed_at is not null then
      update edu_private.push_deliveries set state = 'cancelled', finished_at = clock_timestamp() where id = item.delivery_id;
      continue;
    end if;
    update edu_private.push_deliveries set state = 'processing', attempts = attempts + 1, last_attempt_at = clock_timestamp()
    where id = item.delivery_id;
    batch := batch || jsonb_build_array(jsonb_build_object('delivery_id', item.delivery_id, 'briefing_id', item.briefing_id,
      'title', item.title, 'endpoint', item.endpoint, 'p256dh', item.p256dh, 'auth_key', item.auth_key));
  end loop;
  return batch;
end;$$;

create or replace function public.edu_finish_push_delivery(delivery bigint, response_status integer)
returns void language plpgsql security definer set search_path = '' as $$
declare sub uuid;
begin
  update edu_private.push_deliveries set
    state = case when response_status between 200 and 299 then 'sent' when response_status in (404, 410) then 'cancelled' else 'failed' end,
    http_status = response_status,
    finished_at = case when response_status between 200 and 299 or response_status in (404, 410) then clock_timestamp() end,
    next_attempt_at = clock_timestamp() + interval '1 minute'
  where id = delivery and state = 'processing' returning subscription_id into sub;
  if response_status in (404, 410) and sub is not null then
    update public.edu_push_subscriptions set enabled = false where id = sub;
  end if;
end;$$;

create or replace function public.edu_push_user_subscriptions(p_user uuid)
returns jsonb language sql security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', endpoint, 'p256dh', p256dh, 'auth_key', auth_key)), '[]')
  from public.edu_push_subscriptions where user_id = p_user and enabled
$$;

revoke all on function public.edu_push_server_config(), public.edu_initialize_web_push(text,text,text),
  public.edu_claim_push_deliveries(), public.edu_finish_push_delivery(bigint,integer), public.edu_push_user_subscriptions(uuid)
  from public, anon, authenticated;
grant execute on function public.edu_push_server_config(), public.edu_initialize_web_push(text,text,text),
  public.edu_claim_push_deliveries(), public.edu_finish_push_delivery(bigint,integer), public.edu_push_user_subscriptions(uuid)
  to service_role;
revoke all on function public.edu_push_config(), public.edu_save_push_subscription(text,text,text),
  public.edu_push_device_status(text), public.edu_disable_push_subscription(text) from public, anon;
grant execute on function public.edu_push_config(), public.edu_save_push_subscription(text,text,text),
  public.edu_push_device_status(text), public.edu_disable_push_subscription(text) to authenticated;

notify pgrst, 'reload schema';
commit;
