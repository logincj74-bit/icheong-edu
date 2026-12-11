-- 회원 탈퇴 서버 처리: public.delete_my_account(p_confirm text) returns jsonb
--
-- 전제: 기준선 + elective 마이그레이션 상태 (운영 2026-12-11).
-- 운영 적용은 원장 승인 후. 적용 전 아래 '적용 전 확인'을 실행한다.
--
-- 동작
-- - 로그인한 본인(auth.uid())의 인증 계정 auth.users 행만 삭제한다. 대상 회원을 고르는 인자가 없다.
-- - 삭제 직전에 JWT의 최근 비밀번호 인증과 같은 회원의 활성 세션을 서버에서 확인한다.
-- - 기존 외래 키(ON DELETE CASCADE)로 Edu 기록이 같은 트랜잭션에서 함께 삭제된다.
--     auth.users → edu_profiles, edu_exams, edu_favorites
--     edu_exams  → edu_scores (복합 FK)
-- - 공개 입시자료(edu_admission_sources)와 브리핑(edu_briefings)은 회원과 연결이 없어 변하지 않는다.
-- - 삭제 뒤 public 스키마에서 user_id 컬럼을 가진 모든 테이블에 본인 행이 남았는지 다시 확인하고,
--   남아 있으면 전체를 취소한다. 나중에 cascade 없는 테이블이 추가돼도 일부만 지워진 채 끝나지 않는다.
-- - 함수 하나가 한 트랜잭션이라, 도중에 실패하면 아무것도 지워지지 않는다.
-- - 이미 탈퇴한 계정의 토큰으로 다시 부르면 오류 없이 status = 'already_deleted' 를 돌려준다.
-- - 탈퇴 기록(로그) 테이블은 만들지 않는다. 보존 여부와 기간은 근거 확인 후 별도 결정한다
--   (supabase/ACCOUNT_DELETION.md 참고).
--
-- 응답
--   성공: {"status":"deleted","deleted":{"profiles":n,"exams":n,"scores":n,"favorites":n}}
--   재요청: {"status":"already_deleted"}
--   오류(SQLSTATE): 28000 not_authenticated / 22023 confirmation_required / 28000 recent_password_required / P0001 residual_rows
--   익명(anon)은 실행 권한이 없다 (42501).
--
-- 적용 전 확인 (운영, 읽기 전용): 둘 다 true / 첫 줄은 0 이어야 한다.
--   select count(*) from pg_proc where proname = 'delete_my_account';
--   select has_table_privilege('postgres', 'auth.users', 'DELETE');
--
-- 되돌리기:
--   drop function public.delete_my_account(text);

begin;

create function public.delete_my_account(p_confirm text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_claims  jsonb := auth.jwt();
  v_now     timestamptz := statement_timestamp();
  v_counts  jsonb;
  v_deleted integer;
  v_table   record;
  v_left    bigint;
begin
  if v_uid is null then
    raise exception using errcode = '28000', message = 'not_authenticated',
      hint = '로그인한 뒤 다시 시도해 주세요.';
  end if;
  if p_confirm is distinct from '탈퇴' then
    raise exception using errcode = '22023', message = 'confirmation_required',
      hint = '확인 문구로 탈퇴 를 보내야 합니다.';
  end if;

  -- 같은 회원의 동시 요청은 여기서 순서대로 처리된다.
  perform 1 from auth.users where id = v_uid for update;
  if not found then
    return jsonb_build_object('status', 'already_deleted');
  end if;

  -- Refreshing an access token does not substitute for signing in with a password.
  if not exists (
    select 1 from auth.sessions
    where id::text = v_claims->>'session_id' and user_id = v_uid
      and created_at between v_now - interval '5 minutes' and v_now
  ) or not coalesce(jsonb_path_exists(
    v_claims,
    '$.amr[*] ? (@.method == "password" && @.timestamp >= $earliest && @.timestamp <= $latest)',
    jsonb_build_object(
      'earliest', floor(extract(epoch from v_now - interval '5 minutes')),
      'latest', floor(extract(epoch from v_now))
    )
  ), false) then
    raise exception using errcode = '28000', message = 'recent_password_required',
      hint = '현재 비밀번호를 다시 확인한 뒤 탈퇴를 요청해 주세요.';
  end if;

  v_counts := jsonb_build_object(
    'profiles',  (select count(*) from public.edu_profiles  where user_id = v_uid),
    'exams',     (select count(*) from public.edu_exams     where user_id = v_uid),
    'scores',    (select count(*) from public.edu_scores    where user_id = v_uid),
    'favorites', (select count(*) from public.edu_favorites where user_id = v_uid));

  delete from auth.users where id = v_uid;
  get diagnostics v_deleted = row_count;
  if v_deleted = 0 then
    return jsonb_build_object('status', 'already_deleted');
  end if;

  -- 남은 개인 기록 확인: 하나라도 있으면 전체 취소
  for v_table in
    select c.table_name from information_schema.columns c
    join information_schema.tables t
      on t.table_schema = c.table_schema and t.table_name = c.table_name
    where c.table_schema = 'public' and c.column_name = 'user_id' and t.table_type = 'BASE TABLE'
  loop
    execute format('select count(*) from public.%I where user_id = $1', v_table.table_name)
      into v_left using v_uid;
    if v_left > 0 then
      raise exception using errcode = 'P0001', message = 'residual_rows',
        detail = format('%s 테이블에 %s행이 남아 탈퇴를 취소했습니다.', v_table.table_name, v_left),
        hint = '관리자에게 문의해 주세요.';
    end if;
  end loop;

  return jsonb_build_object('status', 'deleted', 'deleted', v_counts);
end;
$$;

comment on function public.delete_my_account(text) is
  '로그인한 본인 계정과 Edu 기록(프로필·모의고사·성적·관심 대학)을 한 트랜잭션에서 삭제. 확인 문구 탈퇴 필요.';

revoke all on function public.delete_my_account(text) from public, anon;
grant execute on function public.delete_my_account(text) to authenticated;

commit;
