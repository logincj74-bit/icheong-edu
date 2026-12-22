-- 유료 상담 회원에게는 게시한(원문 대조를 마친) 입결만 보여 준다. 원장은 초안까지 본다.
-- 2026-12-22 원장 승인. 운영 DB에는 같은 내용을 적용했다. 권한(grant)은 그대로다.
create or replace function public.edu_member_list_results(p_university text, p_year integer)
returns jsonb
language plpgsql
stable security definer
set search_path to ''
as $$
declare v_uid uuid := auth.uid(); v_admin boolean;
begin
  v_admin := exists (select 1 from public.edu_admins where user_id = v_uid);
  if v_uid is null or not (v_admin or public.edu_result_access_open(v_uid)) then
    raise exception using errcode = '42501', message = 'result_access_required', hint = '유료 상담 회원에게 상담 기간에만 공개됩니다.';
  end if;
  return coalesce((select jsonb_agg(public.edu_admission_result_record(r) - 'review_note'
      order by r.result_year desc, r.round, r.program_name, r.unit)
    from public.edu_admission_results r join public.edu_universities u on u.id = r.university_id
    where (r.state = 'published' or (v_admin and r.state <> 'trashed')) and (p_university is null or u.name = p_university)
      and (p_year is null or r.result_year = p_year)), '[]'::jsonb);
end;
$$;
