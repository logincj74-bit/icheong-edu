-- 원장 회원 삭제: public.edu_admin_delete_member(p_user_id uuid, p_confirm text) returns jsonb
--
-- - 원장만 부를 수 있고, 확인 문구 '삭제'가 있어야 한다.
-- - 원장 계정(edu_admins, home_admins)과 본인 계정은 지울 수 없다.
-- - auth.users 한 행을 지우면 외래 키로 그 회원의 기록이 함께 지워진다. 회원이 올린 입시자료는 남고 올린 사람만 비워진다.
-- - 남은 개인 기록이 있으면 전체를 취소한다. 삭제한 사실은 이메일 없이 관리 기록에 남긴다.
-- 되돌리기: drop function public.edu_admin_delete_member(uuid, text); (관리 기록의 member_deleted 행이 있으면 제약은 그대로 둔다)

begin;

alter table public.edu_admin_audit_log drop constraint edu_admin_audit_log_action_check;
alter table public.edu_admin_audit_log add constraint edu_admin_audit_log_action_check
  check (action in ('member_sign_out_all', 'member_deleted'));

create function public.edu_admin_delete_member(p_user_id uuid, p_confirm text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_admin  uuid := public.edu_admin_require();
  v_joined timestamptz;
  v_is_home boolean := false;
  v_table  record;
  v_left   bigint;
begin
  if p_user_id is null or p_confirm is distinct from '삭제' then
    raise exception using errcode = '22023', message = 'confirmation_required', hint = '확인 문구로 삭제 를 보내야 합니다.';
  end if;
  select created_at into v_joined from auth.users where id = p_user_id for update;
  if not found then return jsonb_build_object('status', 'already_deleted'); end if;
  if to_regclass('public.home_admins') is not null then
    execute 'select exists (select 1 from public.home_admins where user_id = $1)' into v_is_home using p_user_id;
  end if;
  if p_user_id = v_admin or v_is_home or exists (select 1 from public.edu_admins where user_id = p_user_id) then
    raise exception using errcode = '42501', message = 'admin_protected', hint = '원장 계정은 지울 수 없습니다.';
  end if;

  delete from auth.users where id = p_user_id;

  for v_table in
    select c.table_name from information_schema.columns c
    join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
    where c.table_schema = 'public' and c.column_name = 'user_id' and t.table_type = 'BASE TABLE'
  loop
    execute format('select count(*) from public.%I where user_id::text = $1', v_table.table_name) into v_left using p_user_id::text;
    if v_left > 0 then
      raise exception using errcode = 'P0001', message = 'residual_rows',
        detail = format('%s 테이블에 %s행이 남아 삭제를 취소했습니다.', v_table.table_name, v_left);
    end if;
  end loop;

  insert into public.edu_admin_audit_log(actor_id, action, detail)
  values (v_admin, 'member_deleted', jsonb_build_object('joined_at', v_joined));
  return jsonb_build_object('status', 'deleted');
end;
$$;

revoke all on function public.edu_admin_delete_member(uuid, text) from public, anon;
grant execute on function public.edu_admin_delete_member(uuid, text) to authenticated;

commit;
