-- 관리 화면 휴지통 영구 삭제(브리핑·입시 전형) 검증 (테스트 DB 전용)
\set ON_ERROR_STOP on
insert into auth.users(id, email) values ('11111111-1111-1111-1111-111111111111', 'a@test.invalid'), ('99999999-9999-9999-9999-999999999999', 'm@test.invalid');
insert into public.edu_admins(user_id) values ('99999999-9999-9999-9999-999999999999');
insert into public.edu_briefings(id, week_start, title, body, published, trashed_at) values
  ('b0000000-0000-0000-0000-000000000001', '2027-03-01', '버릴 브리핑1', '본문', false, now()),
  ('b0000000-0000-0000-0000-000000000002', '2027-03-08', '버릴 브리핑2', '본문', false, now()),
  ('b0000000-0000-0000-0000-000000000003', '2027-03-15', '남길 브리핑', '본문', true, null);
insert into public.edu_universities(id, name) values ('a0000000-0000-0000-0000-000000000001', '합성대학교');
insert into public.edu_admission_sources(id, admission_year, title, source_url) values ('d0000000-0000-0000-0000-000000000001', 2028, '합성 시행계획', 'https://synth.invalid/a.pdf');
insert into public.edu_admission_programs(id, university_id, admission_year, unit, round, program_type, program_name, state, doc_stage, source_id) values
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 2028, '가학과', 'susi', 'other', '버릴 전형', 'trashed', 'plan', 'd0000000-0000-0000-0000-000000000001'),
  ('c0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 2028, '나학과', 'susi', 'other', '회원 저장 전형', 'trashed', 'plan', 'd0000000-0000-0000-0000-000000000001'),
  ('c0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', 2028, '다학과', 'susi', 'other', '버릴 전형2', 'trashed', 'plan', 'd0000000-0000-0000-0000-000000000001'),
  ('c0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001', 2028, '라학과', 'susi', 'other', '초안 전형', 'draft', 'plan', 'd0000000-0000-0000-0000-000000000001');
insert into public.edu_favorites(user_id, university, admission_year, program_id) values
  ('11111111-1111-1111-1111-111111111111', '합성대학교', 2028, 'c0000000-0000-0000-0000-000000000002');

set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$ declare r jsonb; begin
  begin perform public.edu_admin_purge_briefing('b0000000-0000-0000-0000-000000000003', 1); raise exception 'FAIL: 공개 브리핑 삭제';
  exception when invalid_parameter_value then null; end;
  begin perform public.edu_admin_purge_briefing('b0000000-0000-0000-0000-000000000001', 99); raise exception 'FAIL: 브리핑 버전';
  exception when serialization_failure then null; end;
  r := public.edu_admin_purge_briefing('b0000000-0000-0000-0000-000000000001', 1);
  assert r->>'status' = 'ok', '브리핑 영구 삭제';
  r := public.edu_admin_empty_briefing_trash();
  assert (r->>'deleted')::int = 1, '브리핑 휴지통 비우기';
  begin perform public.edu_admin_purge_program('c0000000-0000-0000-0000-000000000004', 1); raise exception 'FAIL: 초안 전형 삭제';
  exception when invalid_parameter_value then null; end;
  begin perform public.edu_admin_purge_program('c0000000-0000-0000-0000-000000000002', 1); raise exception 'FAIL: 회원 저장 전형 삭제';
  exception when foreign_key_violation then null; end;
  r := public.edu_admin_purge_program('c0000000-0000-0000-0000-000000000001', 1);
  assert r->>'status' = 'ok', '전형 영구 삭제';
  r := public.edu_admin_empty_program_trash();
  assert (r->>'deleted')::int = 1 and (r->>'kept')::int = 1, '전형 휴지통 비우기(회원 저장분 보존)';
end $$;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","session_id":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$ begin
  begin perform public.edu_admin_empty_program_trash(); raise exception 'FAIL: 회원 비우기';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.edu_briefings) = 1, '공개 브리핑 남음';
  assert (select count(*) from public.edu_admission_programs) = 2, '초안·회원 저장 전형 남음';
  assert exists (select 1 from public.edu_favorites where program_id = 'c0000000-0000-0000-0000-000000000002'), '회원 목표 대학 그대로';
  assert not has_function_privilege('anon', 'public.edu_admin_purge_program(uuid,bigint)', 'execute'), 'anon 차단';
end $$;
\echo OK: 관리 휴지통 영구 삭제(브리핑·전형)
