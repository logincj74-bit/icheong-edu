-- 게시 안전장치 적용 확인 (읽기 전용). 결과 표의 ok 가 모두 true 여야 한다.
select '전형 검토 열 5개' as check_name, count(*) = 5 as ok, string_agg(column_name, ', ') as detail
from information_schema.columns where table_schema = 'public' and table_name = 'edu_admission_programs'
  and column_name in ('review_status', 'source_page', 'source_excerpt', 'doc_version', 'correction_notice')
union all
select '출처 문서 버전 열 6개', count(*) = 6, string_agg(column_name, ', ')
from information_schema.columns where table_schema = 'public' and table_name = 'edu_admission_sources'
  and column_name in ('attachment_id', 'doc_version', 'file_sha256', 'corrected_on', 'supersedes_source_id', 'supersede_relation')
union all
select '원문 근거 제약', count(*) = 1, string_agg(conname, ', ') from pg_constraint
where conname = 'edu_admission_programs_review_evidence_check'
union all
select '게시 차단·재검토 트리거 3개', count(*) = 3, string_agg(tgname, ', ') from pg_trigger
where tgname in ('edu_admission_publish_guard', 'edu_admission_review_reset', 'edu_admission_source_review_reset')
  and not tgisinternal and tgenabled <> 'D'
union all
select '게시 RPC 보류 검사', pg_get_functiondef('public.edu_admin_admission_action(text,uuid,text,bigint)'::regprocedure) like '%review_hold%', 'edu_admin_admission_action'
union all
select '일괄 등록 보류 거부·지문 충돌 차단', pg_get_functiondef('public.edu_admin_import_admissions(jsonb,boolean)'::regprocedure) like '%review_hold_not_importable%'
  and pg_get_functiondef('public.edu_admin_import_admissions(jsonb,boolean)'::regprocedure) like '%source_file_changed%', 'edu_admin_import_admissions'
union all
select '트리거 함수 회원·익명 실행 불가', not has_function_privilege('anon', 'public.edu_admission_publish_guard()', 'execute')
  and not has_function_privilege('authenticated', 'public.edu_admission_publish_guard()', 'execute'), 'edu_admission_publish_guard()'
union all
select '게시 중 보류 전형 0건', count(*) = 0, count(*)::text from public.edu_admission_programs
where state = 'published' and review_status in ('source_conflict', 'needs_university')
union all
select '게시 전형 수(적용 전 값과 비교)', true, count(*)::text from public.edu_admission_programs where state = 'published';
