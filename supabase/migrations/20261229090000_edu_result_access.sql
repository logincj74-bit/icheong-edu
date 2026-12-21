-- 입결 열람: 유료 상담 신청 회원만, 원장 승인 후, 원장이 정한 상담 기간(수시·정시)에만 전체 대학 입결을 본다.
-- 기존 표·함수는 바꾸지 않는다. 되돌리기:
--   drop function public.edu_admin_set_result_window(smallint, date, date);
--   drop function public.edu_admin_set_result_access(uuid, text);
--   drop function public.edu_admin_list_result_access();
--   drop function public.edu_member_list_results(text, integer);
--   drop function public.edu_request_result_access(text, text);
--   drop function public.edu_result_access_state();
--   drop function public.edu_result_access_open(uuid);
--   drop table public.edu_result_windows; drop table public.edu_result_access;

begin;

create table public.edu_result_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null default 'requested' check (status in ('requested', 'approved', 'revoked')),
  requester_name text check (requester_name is null or char_length(requester_name) between 1 and 80),
  contact_note text check (contact_note is null or char_length(contact_note) <= 200),
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid
);
alter table public.edu_result_access enable row level security;
create policy own_read on public.edu_result_access for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.edu_result_access from anon, authenticated;
grant select on public.edu_result_access to authenticated;

create table public.edu_result_windows (
  id smallint primary key check (id in (1, 2)),
  label text not null,
  starts_on date,
  ends_on date,
  updated_at timestamptz not null default now(),
  check (starts_on is null or ends_on is null or starts_on <= ends_on)
);
insert into public.edu_result_windows(id, label) values (1, '수시'), (2, '정시');
alter table public.edu_result_windows enable row level security;
create policy read_all on public.edu_result_windows for select to authenticated using (true);
revoke all on public.edu_result_windows from anon, authenticated;
grant select on public.edu_result_windows to authenticated;

-- 오늘(한국 시간)이 상담 기간 안인지
create function public.edu_result_access_open(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.edu_result_access a where a.user_id = p_user and a.status = 'approved')
    and exists (select 1 from public.edu_result_windows w
      where w.starts_on is not null and w.ends_on is not null
        and (now() at time zone 'Asia/Seoul')::date between w.starts_on and w.ends_on)
$$;
revoke all on function public.edu_result_access_open(uuid) from public, anon, authenticated;

-- 내 열람 상태: 신청 여부·승인 여부·지금 열람 가능 여부·상담 기간
create function public.edu_result_access_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); a public.edu_result_access%rowtype;
begin
  if v_uid is null then return jsonb_build_object('signed_in', false); end if;
  select * into a from public.edu_result_access where user_id = v_uid;
  return jsonb_build_object('signed_in', true,
    'status', coalesce(a.status, 'none'),
    'open', public.edu_result_access_open(v_uid),
    'windows', coalesce((select jsonb_agg(jsonb_build_object('label', w.label, 'starts_on', w.starts_on, 'ends_on', w.ends_on) order by w.id)
      from public.edu_result_windows w), '[]'::jsonb));
end;
$$;
revoke all on function public.edu_result_access_state() from public, anon;
grant execute on function public.edu_result_access_state() to authenticated;

-- 유료 상담 신청(입결 열람 신청). 이미 승인된 회원은 그대로 둔다.
create function public.edu_request_result_access(p_name text, p_note text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_name text := nullif(btrim(p_name), ''); v_note text := nullif(btrim(p_note), '');
begin
  if v_uid is null then raise exception using errcode = '42501', message = 'login_required', hint = '로그인 후 신청해 주세요.'; end if;
  if v_name is null or char_length(v_name) > 80 then raise exception using errcode = '22023', message = 'invalid_name', hint = '이름을 80자 이내로 적어 주세요.'; end if;
  if v_note is not null and char_length(v_note) > 200 then raise exception using errcode = '22023', message = 'invalid_note', hint = '메모는 200자 이내로 적어 주세요.'; end if;
  insert into public.edu_result_access(user_id, status, requester_name, contact_note)
  values (v_uid, 'requested', v_name, v_note)
  on conflict (user_id) do update
    set requester_name = excluded.requester_name, contact_note = excluded.contact_note,
        status = case when public.edu_result_access.status = 'approved' then 'approved' else 'requested' end,
        requested_at = case when public.edu_result_access.status = 'approved' then public.edu_result_access.requested_at else now() end;
  return public.edu_result_access_state();
end;
$$;
revoke all on function public.edu_request_result_access(text, text) from public, anon;
grant execute on function public.edu_request_result_access(text, text) to authenticated;

-- 회원 입결 조회: 원장, 또는 승인 회원이 상담 기간 안일 때만. 전체 대학. 내부 검토 메모는 빼고 준다.
create function public.edu_member_list_results(p_university text, p_year integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not (exists (select 1 from public.edu_admins where user_id = v_uid) or public.edu_result_access_open(v_uid)) then
    raise exception using errcode = '42501', message = 'result_access_required', hint = '유료 상담 회원에게 상담 기간에만 공개됩니다.';
  end if;
  return coalesce((select jsonb_agg(public.edu_admission_result_record(r) - 'review_note'
      order by r.result_year desc, r.round, r.program_name, r.unit)
    from public.edu_admission_results r join public.edu_universities u on u.id = r.university_id
    where r.state <> 'trashed' and (p_university is null or u.name = p_university)
      and (p_year is null or r.result_year = p_year)), '[]'::jsonb);
end;
$$;
revoke all on function public.edu_member_list_results(text, integer) from public, anon;
grant execute on function public.edu_member_list_results(text, integer) to authenticated;

-- 원장: 신청·승인 목록
create function public.edu_admin_list_result_access() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.edu_admin_require();
  return jsonb_build_object(
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', a.user_id, 'status', a.status, 'name', a.requester_name,
        'note', a.contact_note, 'email', u.email, 'requested_at', a.requested_at, 'decided_at', a.decided_at)
        order by case a.status when 'requested' then 0 when 'approved' then 1 else 2 end, a.requested_at desc)
      from public.edu_result_access a left join auth.users u on u.id = a.user_id), '[]'::jsonb),
    'windows', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'label', w.label, 'starts_on', w.starts_on, 'ends_on', w.ends_on) order by w.id)
      from public.edu_result_windows w), '[]'::jsonb));
end;
$$;
revoke all on function public.edu_admin_list_result_access() from public, anon;
grant execute on function public.edu_admin_list_result_access() to authenticated;

-- 원장: 승인·승인 취소
create function public.edu_admin_set_result_access(p_user uuid, p_status text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_admin uuid := public.edu_admin_require();
begin
  if p_status not in ('approved', 'revoked') then raise exception using errcode = '22023', message = 'invalid_status'; end if;
  update public.edu_result_access set status = p_status, decided_at = now(), decided_by = v_admin where user_id = p_user;
  if not found then raise exception using errcode = 'P0002', message = 'not_found'; end if;
  return public.edu_admin_list_result_access();
end;
$$;
revoke all on function public.edu_admin_set_result_access(uuid, text) from public, anon;
grant execute on function public.edu_admin_set_result_access(uuid, text) to authenticated;

-- 원장: 상담 기간(1 수시, 2 정시). 두 날짜 모두 비우면 그 기간은 닫힌다.
create function public.edu_admin_set_result_window(p_id smallint, p_starts date, p_ends date) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.edu_admin_require();
  if (p_starts is null) <> (p_ends is null) or (p_starts is not null and p_starts > p_ends) then
    raise exception using errcode = '22023', message = 'invalid_window', hint = '시작일과 종료일을 함께, 시작일이 먼저 오게 적어 주세요.';
  end if;
  update public.edu_result_windows set starts_on = p_starts, ends_on = p_ends, updated_at = now() where id = p_id;
  if not found then raise exception using errcode = 'P0002', message = 'not_found'; end if;
  return public.edu_admin_list_result_access();
end;
$$;
revoke all on function public.edu_admin_set_result_window(smallint, date, date) from public, anon;
grant execute on function public.edu_admin_set_result_window(smallint, date, date) to authenticated;

commit;
