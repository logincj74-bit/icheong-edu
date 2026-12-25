-- 시즌권: 유료 상담 승인을 수시권(susi)·정시권(jeongsi)·둘 다(both)로 나눈다.
-- 회원은 자기 이용권에 맞는 상담 기간(1 수시, 2 정시)에만 입결을 본다. 원장은 그대로 항상 본다.
-- 되돌리기: 20261229090000의 edu_result_access_open·edu_result_access_state·edu_admin_list_result_access·
--   edu_admin_set_result_access(uuid, text)를 다시 만들고 (uuid, text, text)를 지운 뒤
--   alter table public.edu_result_access drop constraint edu_result_access_pass_required, drop column pass;

begin;

alter table public.edu_result_access add column pass text
  constraint edu_result_access_pass_check check (pass in ('susi', 'jeongsi', 'both'));
-- 이용권 구분 전에 승인한 회원이 있으면 받던 범위(두 기간 모두)를 그대로 둔다.
update public.edu_result_access set pass = 'both' where status = 'approved';
alter table public.edu_result_access add constraint edu_result_access_pass_required
  check (status <> 'approved' or pass is not null);

create or replace function public.edu_result_access_open(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.edu_result_access a join public.edu_result_windows w
      on a.pass = 'both' or (a.pass = 'susi' and w.id = 1) or (a.pass = 'jeongsi' and w.id = 2)
    where a.user_id = p_user and a.status = 'approved'
      and w.starts_on is not null and w.ends_on is not null
      and (now() at time zone 'Asia/Seoul')::date between w.starts_on and w.ends_on)
$$;

create or replace function public.edu_result_access_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); a public.edu_result_access%rowtype;
begin
  if v_uid is null then return jsonb_build_object('signed_in', false); end if;
  select * into a from public.edu_result_access where user_id = v_uid;
  return jsonb_build_object('signed_in', true,
    'status', coalesce(a.status, 'none'),
    'pass', case when a.status = 'approved' then a.pass end,
    'open', public.edu_result_access_open(v_uid),
    'windows', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'label', w.label, 'starts_on', w.starts_on, 'ends_on', w.ends_on) order by w.id)
      from public.edu_result_windows w), '[]'::jsonb));
end;
$$;

create or replace function public.edu_admin_list_result_access() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.edu_admin_require();
  return jsonb_build_object(
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', a.user_id, 'status', a.status, 'pass', a.pass, 'name', a.requester_name,
        'note', a.contact_note, 'email', u.email, 'requested_at', a.requested_at, 'decided_at', a.decided_at)
        order by case a.status when 'requested' then 0 when 'approved' then 1 else 2 end, a.requested_at desc)
      from public.edu_result_access a left join auth.users u on u.id = a.user_id), '[]'::jsonb),
    'windows', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'label', w.label, 'starts_on', w.starts_on, 'ends_on', w.ends_on) order by w.id)
      from public.edu_result_windows w), '[]'::jsonb));
end;
$$;

-- 승인에는 이용권이 꼭 필요하다. 이용권 없이 부르는 예전 화면의 승인은 거절하고 안내한다(승인 취소는 그대로 된다).
drop function public.edu_admin_set_result_access(uuid, text);
create function public.edu_admin_set_result_access(p_user uuid, p_status text, p_pass text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_admin uuid := public.edu_admin_require();
begin
  if p_status is null or p_status not in ('approved', 'revoked') then raise exception using errcode = '22023', message = 'invalid_status'; end if;
  if p_status = 'approved' and (p_pass is null or p_pass not in ('susi', 'jeongsi', 'both')) then
    raise exception using errcode = '22023', message = 'pass_required', hint = '앱을 새로 열고 수시권·정시권·둘 다 중에서 골라 승인해 주세요.';
  end if;
  update public.edu_result_access set status = p_status, pass = case when p_status = 'approved' then p_pass else pass end,
    decided_at = now(), decided_by = v_admin where user_id = p_user;
  if not found then raise exception using errcode = 'P0002', message = 'not_found'; end if;
  return public.edu_admin_list_result_access();
end;
$$;
revoke all on function public.edu_admin_set_result_access(uuid, text, text) from public, anon;
grant execute on function public.edu_admin_set_result_access(uuid, text, text) to authenticated;

commit;
