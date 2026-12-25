-- 감사회원: 승인은 그 입시 시즌이 끝나는 2월 말까지만 유효하고, 지나면 자동으로 감사회원(alumni)이 된다.
-- 예약 작업 없이 날짜로 판단한다. 감사회원은 입결을 볼 수 없고, 다시 신청해 승인받으면 새 시즌 회원이 된다.
-- 되돌리기: 20261229090000의 edu_request_result_access와 20261231090000의 나머지 함수 4개를 다시 만들고
--   alter table public.edu_result_access drop constraint edu_result_access_expires_required, drop column expires_on;
--   drop function public.edu_season_end(date);

begin;

-- 그 날짜가 속한 입시 시즌(3월 1일~다음 해 2월 말)의 마지막 날
create function public.edu_season_end(p_day date) returns date
language sql immutable set search_path = '' as $$
  select make_date(extract(year from p_day)::int + case when extract(month from p_day) >= 3 then 1 else 0 end, 3, 1) - 1
$$;
revoke all on function public.edu_season_end(date) from public, anon, authenticated;

alter table public.edu_result_access add column expires_on date;
update public.edu_result_access set expires_on = public.edu_season_end((coalesce(decided_at, now()) at time zone 'Asia/Seoul')::date)
  where status = 'approved';
alter table public.edu_result_access add constraint edu_result_access_expires_required
  check (status <> 'approved' or expires_on is not null);

create or replace function public.edu_result_access_open(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.edu_result_access a join public.edu_result_windows w
      on a.pass = 'both' or (a.pass = 'susi' and w.id = 1) or (a.pass = 'jeongsi' and w.id = 2)
    where a.user_id = p_user and a.status = 'approved'
      and a.expires_on >= (now() at time zone 'Asia/Seoul')::date
      and w.starts_on is not null and w.ends_on is not null
      and (now() at time zone 'Asia/Seoul')::date between w.starts_on and w.ends_on)
$$;

create or replace function public.edu_result_access_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); a public.edu_result_access%rowtype; v_alumni boolean;
begin
  if v_uid is null then return jsonb_build_object('signed_in', false); end if;
  select * into a from public.edu_result_access where user_id = v_uid;
  v_alumni := coalesce(a.status = 'approved' and a.expires_on < (now() at time zone 'Asia/Seoul')::date, false);
  return jsonb_build_object('signed_in', true,
    'status', case when v_alumni then 'alumni' else coalesce(a.status, 'none') end,
    'pass', case when a.status = 'approved' and not v_alumni then a.pass end,
    'expires_on', case when a.status = 'approved' then a.expires_on end,
    'open', public.edu_result_access_open(v_uid),
    'windows', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'label', w.label, 'starts_on', w.starts_on, 'ends_on', w.ends_on) order by w.id)
      from public.edu_result_windows w), '[]'::jsonb));
end;
$$;

-- 감사회원이 다시 신청하면 승인 대기로 바뀐다. 시즌이 남은 승인 회원은 그대로 둔다.
create or replace function public.edu_request_result_access(p_name text, p_note text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_name text := nullif(btrim(p_name), ''); v_note text := nullif(btrim(p_note), '');
  v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if v_uid is null then raise exception using errcode = '42501', message = 'login_required', hint = '로그인 후 신청해 주세요.'; end if;
  if v_name is null or char_length(v_name) > 80 then raise exception using errcode = '22023', message = 'invalid_name', hint = '이름을 80자 이내로 적어 주세요.'; end if;
  if v_note is not null and char_length(v_note) > 200 then raise exception using errcode = '22023', message = 'invalid_note', hint = '메모는 200자 이내로 적어 주세요.'; end if;
  insert into public.edu_result_access(user_id, status, requester_name, contact_note)
  values (v_uid, 'requested', v_name, v_note)
  on conflict (user_id) do update
    set requester_name = excluded.requester_name, contact_note = excluded.contact_note,
        status = case when (public.edu_result_access.status = 'approved' and public.edu_result_access.expires_on >= v_today) then 'approved' else 'requested' end,
        requested_at = case when (public.edu_result_access.status = 'approved' and public.edu_result_access.expires_on >= v_today) then public.edu_result_access.requested_at else now() end;
  return public.edu_result_access_state();
end;
$$;

create or replace function public.edu_admin_list_result_access() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  perform public.edu_admin_require();
  return jsonb_build_object(
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', a.user_id, 'pass', a.pass,
        'status', case when a.status = 'approved' and a.expires_on < v_today then 'alumni' else a.status end,
        'expires_on', a.expires_on, 'returning', coalesce(a.status = 'requested' and a.expires_on < v_today, false), 'name', a.requester_name,
        'note', a.contact_note, 'email', u.email, 'requested_at', a.requested_at, 'decided_at', a.decided_at)
        order by case a.status when 'requested' then 0 when 'approved' then case when a.expires_on < v_today then 2 else 1 end else 3 end, a.requested_at desc)
      from public.edu_result_access a left join auth.users u on u.id = a.user_id), '[]'::jsonb),
    'windows', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'label', w.label, 'starts_on', w.starts_on, 'ends_on', w.ends_on) order by w.id)
      from public.edu_result_windows w), '[]'::jsonb));
end;
$$;

create or replace function public.edu_admin_set_result_access(p_user uuid, p_status text, p_pass text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_admin uuid := public.edu_admin_require(); v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if p_status is null or p_status not in ('approved', 'revoked') then raise exception using errcode = '22023', message = 'invalid_status'; end if;
  if p_status = 'approved' and (p_pass is null or p_pass not in ('susi', 'jeongsi', 'both')) then
    raise exception using errcode = '22023', message = 'pass_required', hint = '앱을 새로 열고 수시권·정시권·둘 다 중에서 골라 승인해 주세요.';
  end if;
  update public.edu_result_access set status = p_status, pass = case when p_status = 'approved' then p_pass else pass end,
    expires_on = case when p_status = 'approved' then public.edu_season_end(v_today) else expires_on end,
    decided_at = now(), decided_by = v_admin where user_id = p_user;
  if not found then raise exception using errcode = 'P0002', message = 'not_found'; end if;
  return public.edu_admin_list_result_access();
end;
$$;

commit;
