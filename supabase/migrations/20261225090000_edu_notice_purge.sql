-- 원장 공지 휴지통: 영구 삭제·휴지통 비우기 (원장 요청 2026-12-21)
-- 휴지통(state='trashed')에 있는 공지만 지울 수 있다. 게시 중·초안은 먼저 휴지통으로 옮겨야 한다.
-- 되돌리기: drop function if exists public.edu_admin_delete_notice(uuid, bigint), public.edu_admin_empty_notice_trash();
--           (지운 공지는 되살릴 수 없음 — 화면에서 두 번 확인)
begin;
create or replace function public.edu_admin_delete_notice(p_id uuid, p_expected_version bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare n public.edu_notices%rowtype;
begin
  perform public.edu_admin_require();
  if p_expected_version is null then raise exception using errcode = '22023', message = 'version_required'; end if;
  select * into n from public.edu_notices where id = p_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'not_found'; end if;
  if n.version <> p_expected_version then
    raise exception using errcode = '40001', message = 'version_conflict', hint = '다른 기기에서 먼저 변경되었습니다. 목록을 새로고침해 주세요.';
  end if;
  if n.state <> 'trashed' then
    raise exception using errcode = '22023', message = 'invalid_transition', detail = n.state || ' -> delete';
  end if;
  delete from public.edu_notices where id = p_id;
  return jsonb_build_object('status', 'ok', 'deleted', 1);
end;$$;

create or replace function public.edu_admin_empty_notice_trash()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v integer;
begin
  perform public.edu_admin_require();
  delete from public.edu_notices where state = 'trashed';
  get diagnostics v = row_count;
  return jsonb_build_object('status', 'ok', 'deleted', v);
end;$$;

revoke all on function public.edu_admin_delete_notice(uuid, bigint), public.edu_admin_empty_notice_trash() from public, anon, authenticated;
grant execute on function public.edu_admin_delete_notice(uuid, bigint), public.edu_admin_empty_notice_trash() to authenticated;
notify pgrst, 'reload schema';
commit;
