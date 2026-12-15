-- 20261219090000_edu_admission_results 되돌리기 (원장 승인 후 SQL Editor 에서 실행)
-- 입결 자료는 지우지 않는다: 표 이름을 edu_admission_results_backup_20261219 로 바꿔 보존한다(원장 함수·트리거만 제거).
-- csat_group 열은 값이 하나도 없을 때만 지운다. 값이 있으면 열을 그대로 둔다(이전 함수는 이 열을 읽지 않는다).
begin;
drop function if exists public.edu_admin_list_results(text, integer);
drop function if exists public.edu_admin_import_results(jsonb, boolean);
drop function if exists public.edu_admin_set_csat_groups(jsonb, boolean);
drop trigger if exists edu_admission_result_guard on public.edu_admission_results;
drop function if exists public.edu_admission_result_guard();
drop function if exists public.edu_admission_result_record(public.edu_admission_results);
alter table if exists public.edu_admission_results rename to edu_admission_results_backup_20261219;

create or replace function public.edu_program_record(p public.edu_admission_programs, p_admin boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'university_id', p.university_id,
    'university', (select u.name from public.edu_universities u where u.id = p.university_id),
    'admission_year', p.admission_year, 'campus', p.campus, 'unit', p.unit, 'round', p.round,
    'program_type', p.program_type, 'program_name', p.program_name, 'quota', p.quota, 'method', p.method,
    'csat_minimum', p.csat_minimum, 'essay_date', p.essay_date, 'interview_date', p.interview_date,
    'schedule_note', p.schedule_note, 'doc_stage', p.doc_stage, 'verified_on', p.verified_on,
    'updated_at', p.updated_at, 'published_at', p.published_at,
    'review_status', p.review_status, 'source_page', p.source_page, 'doc_version', p.doc_version,
    'correction_notice', p.correction_notice,
    'source', (select public.edu_source_record(s) from public.edu_admission_sources s where s.id = p.source_id),
    'changes', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'field', c.field, 'before_value', c.before_value, 'after_value', c.after_value,
        'announced_on', c.announced_on, 'note', c.note, 'version', c.version,
        'source', (select public.edu_source_record(s) from public.edu_admission_sources s where s.id = c.source_id))
        order by c.announced_on desc nulls last, c.created_at desc)
      from public.edu_admission_changes c where c.program_id = p.id), '[]'::jsonb))
  || case when p_admin then jsonb_build_object('state', p.state, 'version', p.version, 'source_id', p.source_id,
                                               'created_at', p.created_at, 'source_excerpt', p.source_excerpt) else '{}'::jsonb end
$$;

do $$
begin
  if not exists (select 1 from public.edu_admission_programs where csat_group is not null) then
    alter table public.edu_admission_programs drop constraint if exists edu_admission_programs_csat_group_check;
    alter table public.edu_admission_programs drop column if exists csat_group;
  else
    raise notice 'csat_group 값이 있어 열을 보존합니다';
  end if;
end $$;
commit;
