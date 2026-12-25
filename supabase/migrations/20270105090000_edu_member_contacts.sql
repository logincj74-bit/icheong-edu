-- 회원 연락처(휴대전화): 본인과 원장만 볼 수 있다. 회원 탈퇴 시 함께 지워진다. 기존 표와 자료는 바꾸지 않는다.
begin;

create table public.edu_member_contacts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  phone text not null check (phone ~ '^01[016789][0-9]{7,8}$'),
  news_ok boolean not null default false,
  agreed_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.edu_member_contacts enable row level security;
revoke all on public.edu_member_contacts from public, anon, authenticated;
grant select on public.edu_member_contacts to authenticated;
create policy edu_member_contacts_own on public.edu_member_contacts for select to authenticated
  using (user_id = (select auth.uid()));

-- 본인 연락처 저장. 번호가 비면 삭제한다.
create function public.edu_save_my_contact(p_phone text, p_news_ok boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
begin
  if v_uid is null then raise exception using errcode = '42501', message = 'login_required', hint = '로그인한 뒤 다시 시도해 주세요.'; end if;
  if v_phone = '' then
    delete from public.edu_member_contacts where user_id = v_uid;
    return jsonb_build_object('phone', null, 'news_ok', false);
  end if;
  if v_phone !~ '^01[016789][0-9]{7,8}$' then
    raise exception using errcode = '22023', message = 'invalid_phone', hint = '휴대전화 번호를 확인해 주세요. (예: 010-1234-5678)';
  end if;
  insert into public.edu_member_contacts(user_id, phone, news_ok) values (v_uid, v_phone, coalesce(p_news_ok, false))
    on conflict (user_id) do update set phone = excluded.phone, news_ok = excluded.news_ok, updated_at = now();
  return jsonb_build_object('phone', v_phone, 'news_ok', coalesce(p_news_ok, false));
end;
$$;
revoke all on function public.edu_save_my_contact(text, boolean) from public, anon;
grant execute on function public.edu_save_my_contact(text, boolean) to authenticated;

-- 원장 화면의 회원 목록·상담 신청 목록에 연락처를 더한다(권한 확인은 그대로).
create or replace function public.edu_admin_list_members(p_query text, p_limit integer, p_offset integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 100);
  v_q     text := lower(nullif(btrim(coalesce(p_query, '')), ''));
  v_rows  jsonb;
begin
  perform public.edu_admin_require();
  if v_q is not null and char_length(v_q) > 100 then raise exception using errcode = '22023', message = 'invalid_query'; end if;
  select jsonb_agg(r order by ord) into v_rows from (
    select row_number() over (order by u.created_at desc, u.id) ord, jsonb_build_object(
      'user_id', u.id, 'email_masked', public.edu_mask_email(u.email), 'display_name', p.display_name,
      'phone', c.phone, 'news_ok', coalesce(c.news_ok, false), 'pass', ra.pass,
      'access', case when ra.status = 'approved' and ra.expires_on < (now() at time zone 'Asia/Seoul')::date then 'alumni' else ra.status end,
      'joined_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at,
      'status', case when u.banned_until is not null and u.banned_until > now() then 'suspended'
                     when u.email_confirmed_at is null then 'unverified' else 'active' end,
      'is_admin', exists (select 1 from public.edu_admins a where a.user_id = u.id),
      'active_sessions', (select count(*) from auth.sessions s where s.user_id = u.id),
      'exam_count', (select count(*) from public.edu_exams e where e.user_id = u.id),
      'target_count', (select count(*) from public.edu_target_universities t where t.user_id = u.id)) r
    from auth.users u left join public.edu_profiles p on p.user_id = u.id
      left join public.edu_member_contacts c on c.user_id = u.id
      left join public.edu_result_access ra on ra.user_id = u.id
    where u.deleted_at is null and not coalesce(u.is_anonymous, false)
      and (v_q is null or strpos(lower(coalesce(p.display_name, '')), v_q) > 0 or strpos(lower(coalesce(u.email, '')), v_q) > 0
        or (regexp_replace(v_q, '[^0-9]', '', 'g') ~ '^[0-9]{4,}$' and strpos(coalesce(c.phone, ''), regexp_replace(v_q, '[^0-9]', '', 'g')) > 0))
    order by u.created_at desc, u.id
    limit v_limit + 1 offset greatest(coalesce(p_offset, 0), 0)) x;
  return public.edu_page(v_rows, v_limit);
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
        'note', a.contact_note, 'email', u.email, 'phone', c.phone, 'requested_at', a.requested_at, 'decided_at', a.decided_at)
        order by case a.status when 'requested' then 0 when 'approved' then case when a.expires_on < v_today then 2 else 1 end else 3 end, a.requested_at desc)
      from public.edu_result_access a left join auth.users u on u.id = a.user_id
        left join public.edu_member_contacts c on c.user_id = a.user_id), '[]'::jsonb),
    'windows', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'label', w.label, 'starts_on', w.starts_on, 'ends_on', w.ends_on) order by w.id)
      from public.edu_result_windows w), '[]'::jsonb));
end;
$$;

commit;
