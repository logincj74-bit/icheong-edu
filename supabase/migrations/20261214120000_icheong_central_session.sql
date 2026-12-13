-- ICHEONG ONE ID (이청 통합 관리자 인증): 중앙 세션 확인과 관리자 기능의 세션 검증
--
-- 전제: main 기준, 중앙 인증 서버 atgduegsperebglquevq (이청닷컴·Edu 공용). 기존 마이그레이션은 다시 실행하지 않는다.
-- 설계: docs/ICHEONG_ADMIN_SSO_DESIGN.md (PR #39)
--
-- 1) icheong_session_alive(): 요청 토큰의 session_id 가 auth.sessions 에 아직 살아 있는지 (내부 전용, 직접 호출 불가)
--    - Supabase 는 auth.sessions 행을 지워도 이미 발급된 access token(JWT)을 만료 시각까지 받아 준다.
--      그래서 관리자 기능은 JWT 서명·만료(게이트웨이)에 더해 이 함수로 세션 폐기 여부를 매번 확인한다.
-- 2) icheong_central_session(): 다른 서비스(Trip Edge Function)가 중앙 토큰을 검증할 때 호출
--    - 폐기·만료·남의 세션 28000 session_revoked, 익명·이메일 미인증 28000 account_not_eligible
--    - 응답: user_id, session_id, issued_at(토큰 iat, 초), edu_admin, home_admin(active 만), one_id_admin, display_name
--    - 이메일·비밀번호·메타데이터는 돌려주지 않고 권한 판단에도 쓰지 않는다.
-- 3) edu_is_admin(), edu_admin_require(): 살아 있는 세션일 때만 원장 권한 인정
--    (로그아웃·비밀번호 변경 후 signOut(others)로 끝난 기기의 토큰은 만료 전이라도 관리자 RPC 42501)
--    서명·인자·실행 권한은 그대로 (create or replace 는 기존 ACL 을 유지한다).
-- 테이블·RLS·기존 권한 변경 없음.
--
-- 되돌리기 (한 트랜잭션):
--   drop function public.icheong_central_session();
--   create or replace function public.edu_is_admin() returns boolean language sql stable security definer set search_path = '' as $f$
--     select exists (select 1 from public.edu_admins where user_id = (select auth.uid())) $f$;
--   create or replace function public.edu_admin_require() returns uuid language plpgsql stable security definer set search_path = '' as $f$
--   declare v_uid uuid := auth.uid();
--   begin
--     if v_uid is null or not exists (select 1 from public.edu_admins where user_id = v_uid) then
--       raise exception using errcode = '42501', message = 'admin_required', hint = '원장 관리자 계정으로 로그인해 주세요.';
--     end if;
--     return v_uid;
--   end; $f$;
--   drop function public.icheong_session_alive();

begin;

create function public.icheong_session_alive() returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_sid uuid;
begin
  if v_uid is null then return false; end if;
  begin
    v_sid := (coalesce(auth.jwt(), '{}'::jsonb) ->> 'session_id')::uuid;
  exception when others then return false;
  end;
  return v_sid is not null and exists (
    select 1 from auth.sessions s
    where s.id = v_sid and s.user_id = v_uid and (s.not_after is null or s.not_after > now()));
end;
$$;
revoke all on function public.icheong_session_alive() from public, anon, authenticated;

create function public.icheong_central_session() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid    uuid := auth.uid();
  v_claims jsonb := coalesce(auth.jwt(), '{}'::jsonb);
  v_home   boolean := false;
  v_name   text;
  v_edu    boolean;
begin
  if v_uid is null then
    raise exception using errcode = '28000', message = 'login_required';
  end if;
  if not public.icheong_session_alive() then
    raise exception using errcode = '28000', message = 'session_revoked';
  end if;
  if not exists (select 1 from auth.users u
                 where u.id = v_uid and not u.is_anonymous and u.email_confirmed_at is not null) then
    raise exception using errcode = '28000', message = 'account_not_eligible';
  end if;
  if to_regclass('public.home_admins') is not null then
    execute 'select exists (select 1 from public.home_admins where user_id = $1 and active),
                    (select display_name from public.home_admins where user_id = $1 and active)'
      into v_home, v_name using v_uid;
  end if;
  v_edu := exists (select 1 from public.edu_admins where user_id = v_uid);
  return jsonb_build_object(
    'user_id', v_uid,
    'session_id', (v_claims ->> 'session_id')::uuid,
    'issued_at', (v_claims ->> 'iat')::bigint,
    'edu_admin', v_edu,
    'home_admin', coalesce(v_home, false),
    'one_id_admin', v_edu or coalesce(v_home, false),
    'display_name', case when v_edu or coalesce(v_home, false) then coalesce(v_name, '원장') end);
end;
$$;
revoke all on function public.icheong_central_session() from public, anon, authenticated;
grant execute on function public.icheong_central_session() to authenticated;

create or replace function public.edu_is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.edu_admins where user_id = (select auth.uid()))
     and public.icheong_session_alive()
$$;

create or replace function public.edu_admin_require() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (select 1 from public.edu_admins where user_id = v_uid)
     or not public.icheong_session_alive() then
    raise exception using errcode = '42501', message = 'admin_required',
      hint = '원장 관리자 계정으로 다시 로그인해 주세요.';
  end if;
  return v_uid;
end;
$$;

commit;
