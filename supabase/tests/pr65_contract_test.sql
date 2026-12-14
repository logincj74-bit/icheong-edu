-- Work 화면(PR #65)이 보내는 모양 그대로 서버를 호출해 계약 호환을 확인 (테스트 DB 전용, 합성 자료).
-- 화면은 편집 칸 전체를 키로 보내고, 빈 칸은 null, 체크박스는 true/false 로 보낸다(release-admin.js inputValue).
\set ON_ERROR_STOP on
insert into auth.users(id, email) values ('99999999-9999-9999-9999-999999999999', 'm@test.invalid');
insert into public.edu_admins(user_id) values ('99999999-9999-9999-9999-999999999999');
set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$
declare r jsonb; u uuid; s uuid; s2 uuid; p uuid; src jsonb; prog jsonb; m text; ok boolean;
begin
  -- 화면의 기능 확인 질의(select supersede_relation limit 0)가 회원 권한에서 오류 없이 돌아야 검토 칸이 켜진다
  perform supersede_relation from public.edu_admission_sources limit 0;
  u := (public.edu_admin_save_admission('university', null, '{"name":"합성대학교","region":null,"homepage_url":null,"admission_url":null}', null)->>'id')::uuid;
  src := jsonb_build_object('university', '합성대학교', 'admission_year', 2028, 'title', '2028 시행계획(합성)', 'source_url', 'https://ipsi.synth.invalid/c.pdf',
    'announced_on', null, 'verified_at', null, 'publisher', null, 'doc_kind', null,
    'attachment_id', null, 'doc_version', null, 'file_sha256', null, 'corrected_on', null, 'supersedes_source_id', null, 'supersede_relation', null);
  s := (public.edu_admin_save_admission('source', null, src, null)->>'id')::uuid;
  s2 := (public.edu_admin_save_admission('source', null, src || jsonb_build_object('source_url', 'https://ipsi.synth.invalid/c2.pdf',
    'attachment_id', 'fileSeq=2', 'file_sha256', repeat('b', 64), 'supersedes_source_id', s, 'supersede_relation', 'unconfirmed'), null)->>'id')::uuid;

  prog := jsonb_build_object('university_id', u, 'admission_year', 2028, 'campus', null, 'unit', '가학과', 'round', 'susi',
    'program_type', 'school_record', 'program_name', '교과', 'quota', 10, 'method', null, 'csat_minimum', null, 'essay_date', null,
    'interview_date', null, 'schedule_note', null, 'doc_stage', 'plan', 'source_id', s, 'verified_on', null,
    'review_status', 'unconfirmed', 'source_page', null, 'source_excerpt', null, 'doc_version', null, 'correction_notice', false);
  r := public.edu_admin_save_admission('program', null, prog, null); p := (r->>'id')::uuid;
  if r->>'review_status' is distinct from 'unconfirmed' and r->'record'->>'review_status' is distinct from 'unconfirmed' then
    raise exception 'program save shape: %', r; end if;

  -- 보류 상태 + 근거 없음 → review_evidence_required (화면 문구와 같은 코드)
  begin perform public.edu_admin_save_admission('program', p, prog || '{"review_status":"source_conflict"}', 1); ok := false;
  exception when others then get stacked diagnostics m = message_text; ok := m = 'review_evidence_required'; end;
  if not ok then raise exception 'evidence code: %', m; end if;
  r := public.edu_admin_save_admission('program', p, prog || '{"review_status":"source_conflict","source_page":"12-13","source_excerpt":"12쪽 표기"}', 1);
  -- 보류 게시 → review_hold
  begin perform public.edu_admin_admission_action('program', p, 'publish', 2); ok := false;
  exception when others then get stacked diagnostics m = message_text; ok := m = 'review_hold'; end;
  if not ok then raise exception 'hold code: %', m; end if;
  -- 검증 완료로 저장 → 게시 → 핵심 값 수정(재검증 체크 없음) → review_reset, 체크하면 유지
  r := public.edu_admin_save_admission('program', p, prog || '{"review_status":"verified","source_page":"12"}', 2);
  perform public.edu_admin_admission_action('program', p, 'publish', 3);
  r := public.edu_admin_save_admission('program', p, prog || '{"review_status":"verified","source_page":"12","quota":11}', 4);
  if coalesce((r->'record'->>'review_reset')::boolean, false) is not true then raise exception 'review_reset 없음: %', r; end if;
  r := public.edu_admin_save_admission('program', p, prog || '{"review_status":"verified","source_page":"12","quota":12,"review_confirmed":true}', 5);
  if coalesce((r->'record'->>'review_reset')::boolean, false) or r->'record'->>'review_status' <> 'verified' then raise exception '재검증 확인했는데 reset: %', r; end if;

  -- 일괄 등록: 보류 행 → review_hold_not_importable, 지문 다른 문서 → source_file_changed (미리보기·적용 같은 결과)
  r := public.edu_admin_import_admissions(jsonb_build_object('sources', jsonb_build_array(jsonb_build_object('university', '합성대학교',
    'admission_year', 2028, 'title', '2028 시행계획(합성)', 'source_url', 'https://ipsi.synth.invalid/c2.pdf', 'file_sha256', repeat('c', 64)))), true);
  if r::text not like '%source_file_changed%' then raise exception 'fingerprint conflict code: %', r; end if;
  if (public.edu_admin_import_admissions(jsonb_build_object('sources', jsonb_build_array(jsonb_build_object('university', '합성대학교',
    'admission_year', 2028, 'title', '2028 시행계획(합성)', 'source_url', 'https://ipsi.synth.invalid/c2.pdf', 'file_sha256', repeat('c', 64)))), false))::text
     not like '%source_file_changed%' then raise exception '적용 결과가 미리보기와 다름'; end if;
  raise notice 'pr65 contract: PASS';
end $$;
reset role;
