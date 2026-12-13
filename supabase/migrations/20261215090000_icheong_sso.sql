-- ICHEONG ONE ID 자동 로그인(SSO): 이청닷컴에서 한 번 로그인한 원장이 Edu·Trip 에 비밀번호 없이 들어간다.
--
-- 전제: main 기준, 중앙 인증 서버 atgduegsperebglquevq (이청닷컴·Edu 공용). 20261214120000_icheong_central_session.sql 적용 후.
-- 방식: OAuth 인가 코드 + PKCE 와 같은 구조 (토큰·비밀번호는 주소에 넣지 않는다).
--   1) 대상(Edu·Trip sso.html)이 code_verifier·state 를 만들어 자기 탭(sessionStorage)에 두고 이청닷컴 /sso/ 로 보낸다.
--   2) 이청닷컴 /sso/ 가 관리자 세션으로 icheong_sso_issue() 호출 → 60초 일회용 코드 (DB 에는 sha256 해시만)
--      → redirect_uri#code=…&state=… 로 돌려보낸다. redirect_uri 는 서비스별 정확한 주소만 허용.
--   3) 대상이 state 를 확인하고 Edge Function icheong-sso(redeem) 에 code + code_verifier 를 보낸다.
--      icheong_sso_redeem_service() (service_role 전용): 행 잠금 → 미사용·미만료·서비스·주소·PKCE 확인
--      → 발급한 이청닷컴 세션이 아직 살아 있는지, 지금도 관리자인지 다시 확인 → 사용 처리.
--      실패해도 코드는 다시 쓸 수 없게 사용 처리한다 (잘못된 verifier 로 여러 번 시도하는 공격 차단).
--   4) 함수가 일회용 로그인 token_hash 를 주고 대상은 verifyOtp 로 새 중앙 세션을 받는다.
--      icheong_sso_bind() 로 새 세션을 이청닷컴 세션의 "같은 기기 묶음"에 등록한다.
--   5) icheong_sso_logout('device'): 이 기기 묶음(이청닷컴 세션 + SSO 로 만든 Edu·Trip 중앙 세션)만 서버에서 끝낸다.
--      모든 기기 로그아웃은 화면이 signOut({scope:'global'}) + Trip revoke 로 처리한다 (일반 회원 세션은 건드리지 않음).
-- 권한: 중앙 세션 살아 있음 + 이메일 인증 + edu_admins 또는 active home_admins (icheong_central_session 과 같은 기준).
--       이메일·메타데이터로 권한을 판단하지 않는다. 표는 앱에서 직접 읽거나 쓸 수 없다.
--
-- 되돌리기 (한 트랜잭션):
--   drop function public.icheong_sso_logout(text);
--   drop function public.icheong_sso_bind(uuid);
--   drop function public.icheong_sso_redeem_service(jsonb);
--   drop function public.icheong_sso_issue(text, text, text);
--   drop function public.icheong_sso_admin_ok(uuid);
--   drop function public.icheong_sso_redirect_ok(text, text);
--   drop table public.icheong_sso_codes;

begin;

create table public.icheong_sso_codes (
  id                uuid primary key default gen_random_uuid(),
  code_hash         text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  user_id           uuid not null references auth.users(id) on delete cascade,
  parent_session_id uuid not null,               -- 이 기기 묶음의 이청닷컴 세션
  client            text not null check (client in ('edu', 'trip')),
  redirect_uri      text not null,
  code_challenge    text not null check (code_challenge ~ '^[A-Za-z0-9_-]{43}$'),
  created_at        timestamptz not null default now(),
  expires_at        timestamptz not null,
  used_at           timestamptz,
  result            text,                        -- ok, expired, mismatch, pkce, session_revoked, forbidden, logout
  child_session_id  uuid,
  bound_at          timestamptz
);
create index icheong_sso_codes_user_idx on public.icheong_sso_codes (user_id, created_at);
create index icheong_sso_codes_parent_idx on public.icheong_sso_codes (parent_session_id);
create index icheong_sso_codes_child_idx on public.icheong_sso_codes (child_session_id) where child_session_id is not null;
alter table public.icheong_sso_codes enable row level security;
revoke all on public.icheong_sso_codes from public, anon, authenticated;

-- 지금 통합 관리자인지 (내부 전용): 이메일 인증 + edu_admins 또는 active home_admins
create function public.icheong_sso_admin_ok(p_user uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare v_home boolean := false;
begin
  if not exists (select 1 from auth.users u where u.id = p_user and not u.is_anonymous and u.email_confirmed_at is not null) then
    return false;
  end if;
  if to_regclass('public.home_admins') is not null then
    execute 'select exists (select 1 from public.home_admins where user_id = $1 and active)' into v_home using p_user;
  end if;
  return coalesce(v_home, false) or exists (select 1 from public.edu_admins where user_id = p_user);
end;
$$;
revoke all on function public.icheong_sso_admin_ok(uuid) from public, anon, authenticated;

-- 서비스별 허용 복귀 주소 (정확히 일치해야 함)
create function public.icheong_sso_redirect_ok(p_client text, p_uri text) returns boolean
language sql immutable set search_path = '' as $$
  select case p_client
    when 'edu'  then p_uri in ('https://logincj74-bit.github.io/icheong-edu/sso.html', 'https://edu.icheong.com/sso.html')
    when 'trip' then p_uri in ('https://logincj74-bit.github.io/travel-app/sso.html', 'https://trip.icheong.com/sso.html')
    else false end
$$;
revoke all on function public.icheong_sso_redirect_ok(text, text) from public, anon, authenticated;

create function public.icheong_sso_issue(p_client text, p_redirect_uri text, p_code_challenge text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_who  jsonb := public.icheong_central_session();  -- 로그인·세션 폐기·이메일 인증 확인 (28000)
  v_uid  uuid := (v_who ->> 'user_id')::uuid;
  v_sid  uuid := (v_who ->> 'session_id')::uuid;
  v_root uuid;
  v_code text;
begin
  if (v_who ->> 'one_id_admin')::boolean is not true then
    raise exception using errcode = '42501', message = 'admin_required', hint = '이청닷컴 관리자 계정으로 로그인해 주세요.';
  end if;
  if not public.icheong_sso_redirect_ok(p_client, p_redirect_uri) then
    raise exception using errcode = '22023', message = 'invalid_redirect';
  end if;
  if p_code_challenge is null or p_code_challenge !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception using errcode = '22023', message = 'invalid_challenge';
  end if;
  -- SSO 로 만든 세션에서 다시 발급하면 같은 기기 묶음(원래 이청닷컴 세션)에 붙인다.
  select c.parent_session_id into v_root from public.icheong_sso_codes c
   where c.child_session_id = v_sid and c.user_id = v_uid limit 1;
  v_root := coalesce(v_root, v_sid);
  -- 사용자별로 순서대로 처리 (횟수 제한이 동시 요청에도 지켜지게)
  perform pg_advisory_xact_lock(hashtextextended('icheong_sso:' || v_uid::text, 0));
  if (select count(*) from public.icheong_sso_codes where user_id = v_uid and created_at > now() - interval '10 minutes') >= 30 then
    raise exception using errcode = 'P0001', message = 'rate_limited', hint = '잠시 뒤 다시 시도해 주세요.';
  end if;
  delete from public.icheong_sso_codes c
   where c.user_id = v_uid and c.expires_at < now() - interval '1 day'
     and (c.child_session_id is null or not exists (select 1 from auth.sessions s where s.id = c.child_session_id));
  -- 244비트 난수 (gen_random_uuid 는 암호학적 난수). 원본은 돌려주기만 하고 해시만 저장한다.
  v_code := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.icheong_sso_codes(code_hash, user_id, parent_session_id, client, redirect_uri, code_challenge, expires_at)
  values (encode(sha256(convert_to(v_code, 'UTF8')), 'hex'), v_uid, v_root, p_client, p_redirect_uri, p_code_challenge,
          now() + interval '60 seconds');
  return jsonb_build_object('code', v_code, 'redirect_uri', p_redirect_uri, 'expires_in', 60);
end;
$$;
revoke all on function public.icheong_sso_issue(text, text, text) from public, anon, authenticated;
grant execute on function public.icheong_sso_issue(text, text, text) to authenticated;

-- Edge Function icheong-sso 전용. 실패도 결과를 기록하고 코드를 다시 쓸 수 없게 한다 (예외 대신 jsonb 로 돌려줌).
create function public.icheong_sso_redeem_service(input jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_code     text := input ->> 'code';
  v_client   text := input ->> 'client';
  v_redirect text := input ->> 'redirect_uri';
  v_verifier text := input ->> 'code_verifier';
  v_row      public.icheong_sso_codes%rowtype;
  v_reason   text;
  v_email    text;
begin
  if v_code is null or v_code !~ '^[0-9a-f]{64}$' or v_client is null or v_redirect is null
     or v_verifier is null or v_verifier !~ '^[A-Za-z0-9._~-]{43,128}$' then
    return jsonb_build_object('ok', false, 'reason', 'bad_request');
  end if;
  select * into v_row from public.icheong_sso_codes
   where code_hash = encode(sha256(convert_to(v_code, 'UTF8')), 'hex') for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'invalid_code'); end if;
  if v_row.used_at is not null then return jsonb_build_object('ok', false, 'reason', 'used'); end if;

  if v_row.expires_at <= now() then v_reason := 'expired';
  elsif v_row.client <> v_client or v_row.redirect_uri <> v_redirect then v_reason := 'mismatch';
  elsif rtrim(translate(encode(sha256(convert_to(v_verifier, 'UTF8')), 'base64'), '+/', '-_'), '=') <> v_row.code_challenge then
    v_reason := 'pkce';
  elsif not exists (select 1 from auth.sessions s where s.id = v_row.parent_session_id and s.user_id = v_row.user_id
                      and (s.not_after is null or s.not_after > now())) then
    v_reason := 'session_revoked';
  elsif not public.icheong_sso_admin_ok(v_row.user_id) then v_reason := 'forbidden';
  end if;

  update public.icheong_sso_codes set used_at = now(), result = coalesce(v_reason, 'ok') where id = v_row.id;
  if v_reason is not null then return jsonb_build_object('ok', false, 'reason', v_reason); end if;
  select u.email into v_email from auth.users u where u.id = v_row.user_id;
  return jsonb_build_object('ok', true, 'email', v_email, 'code_id', v_row.id, 'user_id', v_row.user_id);
end;
$$;
revoke all on function public.icheong_sso_redeem_service(jsonb) from public, anon, authenticated;
grant execute on function public.icheong_sso_redeem_service(jsonb) to service_role;

-- 대상 화면이 verifyOtp 로 받은 새 세션을 이청닷컴 세션의 기기 묶음에 등록 (5분 이내, 한 번만)
create function public.icheong_sso_bind(p_code_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_sid uuid;
  v_row public.icheong_sso_codes%rowtype;
begin
  begin
    v_sid := (coalesce(auth.jwt(), '{}'::jsonb) ->> 'session_id')::uuid;
  exception when others then v_sid := null;
  end;
  if v_uid is null or v_sid is null or not public.icheong_session_alive() then
    raise exception using errcode = '28000', message = 'session_revoked';
  end if;
  select * into v_row from public.icheong_sso_codes where id = p_code_id and user_id = v_uid for update;
  if not found or v_row.result is distinct from 'ok' or v_row.child_session_id is not null
     or v_row.used_at < now() - interval '5 minutes' or v_row.parent_session_id = v_sid then
    raise exception using errcode = '22023', message = 'bind_invalid';
  end if;
  if not exists (select 1 from auth.sessions s where s.id = v_row.parent_session_id and s.user_id = v_uid
                   and (s.not_after is null or s.not_after > now())) then
    -- 그 사이 이청닷컴에서 로그아웃했다: 방금 만든 세션도 끝낸다 (예외 대신 결과로 돌려줘야 삭제가 남는다)
    delete from auth.sessions where id = v_sid and user_id = v_uid;
    update public.icheong_sso_codes set result = 'logout' where id = v_row.id;
    return jsonb_build_object('ok', false, 'reason', 'session_revoked');
  end if;
  update public.icheong_sso_codes set child_session_id = v_sid, bound_at = now() where id = v_row.id;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.icheong_sso_bind(uuid) from public, anon, authenticated;
grant execute on function public.icheong_sso_bind(uuid) to authenticated;

-- 이 기기에서 로그아웃: 이청닷컴 세션과 그 세션에서 SSO 로 만든 Edu·Trip 중앙 세션만 끝낸다. 다른 기기·다른 회원은 그대로.
create function public.icheong_sso_logout(p_scope text default 'device') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_sid   uuid;
  v_root  uuid;
  v_ended integer;
begin
  if p_scope is distinct from 'device' then raise exception using errcode = '22023', message = 'invalid_scope'; end if;
  begin
    v_sid := (coalesce(auth.jwt(), '{}'::jsonb) ->> 'session_id')::uuid;
  exception when others then v_sid := null;
  end;
  if v_uid is null or v_sid is null then raise exception using errcode = '28000', message = 'login_required'; end if;
  select c.parent_session_id into v_root from public.icheong_sso_codes c
   where c.child_session_id = v_sid and c.user_id = v_uid limit 1;
  v_root := coalesce(v_root, v_sid);
  -- 묶음의 코드 행을 잠가 bind 와 순서대로 처리한다 (bind 가 먼저면 새 세션도 함께 끝나고, 나중이면 bind 가 스스로 끝낸다)
  perform 1 from public.icheong_sso_codes where user_id = v_uid and parent_session_id = v_root for update;
  update public.icheong_sso_codes set used_at = now(), result = 'logout'
   where user_id = v_uid and parent_session_id = v_root and used_at is null;
  delete from auth.sessions s where s.user_id = v_uid and (s.id = v_root or s.id in (
    select c.child_session_id from public.icheong_sso_codes c
     where c.user_id = v_uid and c.parent_session_id = v_root and c.child_session_id is not null));
  get diagnostics v_ended = row_count;
  return jsonb_build_object('ok', true, 'ended', v_ended);
end;
$$;
revoke all on function public.icheong_sso_logout(text) from public, anon, authenticated;
grant execute on function public.icheong_sso_logout(text) to authenticated;

commit;
