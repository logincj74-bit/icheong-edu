-- 이청 통합 관리자 인증: 중앙 세션 확인 RPC (다른 서비스의 서버가 중앙 토큰을 검증할 때 사용)
--
-- 전제: main 기준, 중앙 인증 서버 atgduegsperebglquevq (이청닷컴·Edu 공용). 기존 마이그레이션은 다시 실행하지 않는다.
-- 설계: docs/ICHEONG_ADMIN_SSO_DESIGN.md (PR #39)
--
-- icheong_central_session(): 로그인 회원이 자기 토큰으로 호출한다 (Trip Edge Function 이 중앙 토큰을 그대로 실어 호출).
--   - JWT 서명·만료는 Supabase API 게이트웨이가 확인한다.
--   - 이 함수는 토큰의 session_id 가 auth.sessions 에 아직 살아 있는지 서버에서 확인한다
--     (로그아웃·비밀번호 변경 후 signOut(others)·관리자 폐기로 끝난 세션은 28000 session_revoked).
--   - 익명 회원·이메일 미인증은 거부.
--   - 응답: user_id, session_id, issued_at(토큰 iat, 초), edu_admin, home_admin (서비스별 권한 표시용)
--   - 이메일·비밀번호·메타데이터는 돌려주지 않고 권한 판단에도 쓰지 않는다. 테이블·권한·RLS 변경 없음.
-- 되돌리기: drop function public.icheong_central_session();

begin;

create function public.icheong_central_session() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid    uuid := auth.uid();
  v_claims jsonb := coalesce(auth.jwt(), '{}'::jsonb);
  v_sid    uuid;
  v_home   boolean := false;
begin
  if v_uid is null then
    raise exception using errcode = '28000', message = 'login_required';
  end if;
  begin
    v_sid := (v_claims ->> 'session_id')::uuid;
  exception when others then v_sid := null;
  end;
  if v_sid is null or not exists (
       select 1 from auth.sessions s
       where s.id = v_sid and s.user_id = v_uid and (s.not_after is null or s.not_after > now())) then
    raise exception using errcode = '28000', message = 'session_revoked';
  end if;
  if not exists (select 1 from auth.users u
                 where u.id = v_uid and not u.is_anonymous and u.email_confirmed_at is not null) then
    raise exception using errcode = '28000', message = 'account_not_eligible';
  end if;
  if to_regclass('public.home_admins') is not null then
    execute 'select exists (select 1 from public.home_admins where user_id = $1)' into v_home using v_uid;
  end if;
  return jsonb_build_object(
    'user_id', v_uid,
    'session_id', v_sid,
    'issued_at', (v_claims ->> 'iat')::bigint,
    'edu_admin', exists (select 1 from public.edu_admins where user_id = v_uid),
    'home_admin', v_home);
end;
$$;
revoke all on function public.icheong_central_session() from public, anon, authenticated;
grant execute on function public.icheong_central_session() to authenticated;

commit;
