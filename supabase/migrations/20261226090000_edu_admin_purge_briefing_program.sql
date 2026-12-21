-- 관리 화면 휴지통 영구 삭제: 주간 브리핑·입시 전형 (원장 요청 2026-12-21)
-- 휴지통에 있는 자료만 지운다. 입시 전형은 회원의 목표 대학(edu_favorites)이 가리키면 지우지 않는다(회원 자료 보호).
-- 브리핑을 지우면 보관함·알림 기록도 함께 지워진다(on delete cascade). 전형을 지우면 그 전형의 변경 기록도 함께 지워진다.
-- 되돌리기: drop function if exists public.edu_admin_purge_briefing(uuid,bigint), public.edu_admin_empty_briefing_trash(),
--           public.edu_admin_purge_program(uuid,bigint), public.edu_admin_empty_program_trash(); (지운 자료는 복구 불가)
begin;
create or replace function public.edu_admin_purge_briefing(p_id uuid, p_expected_version bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare b public.edu_briefings%rowtype;
begin
  perform public.edu_admin_require();
  if p_expected_version is null then raise exception using errcode = '22023', message = 'version_required'; end if;
  select * into b from public.edu_briefings where id = p_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'not_found'; end if;
  if b.version <> p_expected_version then raise exception using errcode = '40001', message = 'version_conflict', hint = '목록을 새로고침해 주세요.'; end if;
  if b.trashed_at is null then raise exception using errcode = '22023', message = 'invalid_transition', detail = 'not trashed'; end if;
  delete from public.edu_briefings where id = p_id;
  return jsonb_build_object('status', 'ok', 'deleted', 1);
end;$$;

create or replace function public.edu_admin_empty_briefing_trash()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v integer;
begin
  perform public.edu_admin_require();
  delete from public.edu_briefings where trashed_at is not null;
  get diagnostics v = row_count;
  return jsonb_build_object('status', 'ok', 'deleted', v);
end;$$;

create or replace function public.edu_admin_purge_program(p_id uuid, p_expected_version bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.edu_admission_programs%rowtype;
begin
  perform public.edu_admin_require();
  if p_expected_version is null then raise exception using errcode = '22023', message = 'version_required'; end if;
  select * into p from public.edu_admission_programs where id = p_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'not_found'; end if;
  if p.version <> p_expected_version then raise exception using errcode = '40001', message = 'version_conflict', hint = '목록을 새로고침해 주세요.'; end if;
  if p.state <> 'trashed' then raise exception using errcode = '22023', message = 'invalid_transition', detail = p.state || ' -> purge'; end if;
  if exists (select 1 from public.edu_favorites f where f.program_id = p_id) then
    raise exception using errcode = '23503', message = 'program_in_use', hint = '회원의 목표 대학에 저장된 전형이라 지울 수 없습니다. 휴지통에 그대로 두세요.';
  end if;
  delete from public.edu_admission_programs where id = p_id;
  return jsonb_build_object('status', 'ok', 'deleted', 1);
end;$$;

create or replace function public.edu_admin_empty_program_trash()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v integer; kept integer;
begin
  perform public.edu_admin_require();
  select count(*) into kept from public.edu_admission_programs p
    where p.state = 'trashed' and exists (select 1 from public.edu_favorites f where f.program_id = p.id);
  delete from public.edu_admission_programs p
    where p.state = 'trashed' and not exists (select 1 from public.edu_favorites f where f.program_id = p.id);
  get diagnostics v = row_count;
  return jsonb_build_object('status', 'ok', 'deleted', v, 'kept', kept);
end;$$;

revoke all on function public.edu_admin_purge_briefing(uuid,bigint), public.edu_admin_empty_briefing_trash(),
  public.edu_admin_purge_program(uuid,bigint), public.edu_admin_empty_program_trash() from public, anon, authenticated;
grant execute on function public.edu_admin_purge_briefing(uuid,bigint), public.edu_admin_empty_briefing_trash(),
  public.edu_admin_purge_program(uuid,bigint), public.edu_admin_empty_program_trash() to authenticated;
notify pgrst, 'reload schema';
commit;
