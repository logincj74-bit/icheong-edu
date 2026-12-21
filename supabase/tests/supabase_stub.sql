-- 테스트 전용: 빈 PostgreSQL을 Supabase와 비슷하게 만드는 최소 환경.
-- 운영 DB에 실행하지 말 것. 운영 스키마 추정이 아니며 Supabase의 auth/역할만 흉내 낸다.
-- gen_random_uuid() 는 PostgreSQL 13+ 기본 함수라 확장이 필요 없다.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key, email text);
-- Supabase의 auth.uid()와 같은 방식: 요청 JWT의 sub
create or replace function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;
grant usage on schema auth, public to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
-- Supabase 기본값: public 의 새 테이블에 세 역할 모두 전체 권한 (기준선이 이를 회수하는지 확인하기 위함)
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
-- Supabase 기본값: public 의 새 함수도 세 역할에 실행 권한 (마이그레이션이 anon 권한을 회수하는지 확인하기 위함)
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;

-- 세션 존재 및 최근 인증 수단 검증용 테스트 데이터.
create table auth.sessions (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default statement_timestamp()
);
create function auth.jwt() returns jsonb language sql stable as $$
  select nullif(current_setting('request.jwt.claims', true), '')::jsonb
$$;
grant execute on function auth.jwt() to anon, authenticated, service_role;

-- 통합 관리자 인증(icheong_central_session) 검증용: 실제 Supabase auth 의 열 일부를 흉내 낸다.
alter table auth.users add column if not exists email_confirmed_at timestamptz,
  add column if not exists is_anonymous boolean not null default false;
alter table auth.sessions add column if not exists not_after timestamptz;

-- 테스트 고정값: 회원마다 "회원 UUID = 세션 UUID"인 로그인 세션 하나를 만든다.
-- 관리자 RPC가 살아 있는 세션(icheong_session_alive)을 요구하므로, 기존 관리자 테스트는 이 세션 id를 claims 에 싣는다.
create function auth.stub_default_session() returns trigger language plpgsql as $$
begin
  insert into auth.sessions(id, user_id) values (new.id, new.id) on conflict do nothing;
  return new;
end $$;
create trigger stub_default_session after insert on auth.users for each row execute function auth.stub_default_session();

-- 관리 API(학습자료·회원·통계) 검증용: 실제 Supabase auth.users 의 열 일부와 Storage 의 최소 구조를 흉내 낸다.
alter table auth.users add column if not exists created_at timestamptz not null default statement_timestamp(),
  add column if not exists last_sign_in_at timestamptz, add column if not exists banned_until timestamptz,
  add column if not exists deleted_at timestamptz;
create schema if not exists storage;
create table if not exists storage.buckets (
  id text primary key, name text not null, public boolean not null default false,
  file_size_limit bigint, allowed_mime_types text[]);
create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id),
  name text not null, owner uuid, created_at timestamptz not null default now(), unique (bucket_id, name));
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated, service_role;
grant select, insert, update, delete on storage.objects to anon, authenticated, service_role;
grant select on storage.buckets to anon, authenticated, service_role;
alter table storage.objects add column if not exists metadata jsonb;

-- pg_net 대역(로컬 전용): 호출 기록만 남김
create schema if not exists net;
create table if not exists net.calls (id bigserial primary key, url text, body jsonb, headers jsonb, at timestamptz default now());
create or replace function net.http_post(url text, body jsonb default '{}'::jsonb, params jsonb default '{}'::jsonb,
  headers jsonb default '{}'::jsonb, timeout_milliseconds integer default 5000) returns bigint language sql as $$
  insert into net.calls(url, body, headers) values (url, body, headers) returning id
$$;
