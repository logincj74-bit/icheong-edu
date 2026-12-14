-- 게시 안전장치(20261218090000) 적용 전 확인 (읽기 전용). 운영에서 백업 직후, 마이그레이션 실행 직전에 1회 실행한다.
-- ok 가 모두 true 여야 적용한다. 하나라도 false 면 적용하지 말고 결과를 일반 ChatGPT·Claude 에 전달한다.
-- 함수 지문(md5(prosrc))은 저장소의 기존 마이그레이션(20261217100000)을 그대로 실행했을 때의 값이다.
--   다르면 운영 함수가 저장소와 다르게 바뀐 상태(drift)다. 이 마이그레이션의 create or replace 가 그 변경을 덮어쓰므로 먼저 원인을 확인한다.
with f(sig, want) as (values
  ('public.edu_source_record(public.edu_admission_sources)', '72c677a876b219e17522e955b39d7ea6'),
  ('public.edu_program_record(public.edu_admission_programs,boolean)', '005a6d45c19aeb87f668182ff20c8a5d'),
  ('public.edu_admin_save_admission(text,uuid,jsonb,bigint)', 'ec24c8209657f6255c7ab43a3ce6ccb2'),
  ('public.edu_admin_admission_action(text,uuid,text,bigint)', '1c39afc62d9b96f5cb3595c2a3cc2b8e'),
  ('public.edu_admin_import_admissions(jsonb,boolean)', '492cbfa174f5c2e282a0d369dc31c22b'))
select '1 아직 미적용(검토 열·트리거 없음)' as check_name,
  not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name in ('edu_admission_programs', 'edu_admission_sources')
    and column_name in ('review_status', 'source_page', 'source_excerpt', 'correction_notice', 'attachment_id', 'file_sha256', 'supersede_relation'))
  and not exists (select 1 from pg_trigger where tgname in ('edu_admission_publish_guard', 'edu_admission_review_reset', 'edu_admission_source_review_reset')) as ok,
  '이미 적용됐으면 다시 실행하지 않는다' as detail
union all
select '2 대상 함수 5개가 저장소 기준과 같음(drift 없음)', bool_and(md5(p.prosrc) = f.want) and count(p.oid) = 5,
  coalesce(string_agg(case when p.oid is null then f.sig || ' 없음' when md5(p.prosrc) <> f.want then f.sig || ' 다름' end, ', '), '같음')
from f left join pg_proc p on p.oid = to_regprocedure(f.sig)
union all
select '3 선행 테이블·관리자 확인 함수', to_regclass('public.edu_admission_programs') is not null and to_regclass('public.edu_admission_sources') is not null
  and to_regclass('public.edu_admission_changes') is not null and to_regprocedure('public.edu_admin_require()') is not null
  and to_regprocedure('public.edu_require_keys(jsonb,text[])') is not null, 'programs·sources·changes·edu_admin_require·edu_require_keys'
union all
select '4 기록: 게시 전형 수', true, count(*)::text from public.edu_admission_programs where state = 'published'
union all
select '5 기록: 전체 전형·출처·변경 수', true,
  (select count(*) from public.edu_admission_programs)::text || ' / ' || (select count(*) from public.edu_admission_sources)::text
  || ' / ' || (select count(*) from public.edu_admission_changes)::text
order by 1;
