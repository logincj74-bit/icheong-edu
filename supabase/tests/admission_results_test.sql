-- 정시 군·입결 저장소 검증 (테스트 DB 전용, 합성 자료). 실패하면 예외로 멈춘다.
\set ON_ERROR_STOP on
insert into auth.users(id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.invalid'),
  ('99999999-9999-9999-9999-999999999999', 'm@test.invalid');
insert into public.edu_admins(user_id) values ('99999999-9999-9999-9999-999999999999');
create function public.t_res_count() returns bigint
language sql security definer set search_path = '' as $$ select count(*) from public.edu_admission_results $$;
create function public.t_prog(p_name text) returns jsonb
language sql security definer set search_path = '' as $$
  select public.edu_program_record(p, true) from public.edu_admission_programs p where p.program_name = p_name $$;
grant execute on function public.t_res_count(), public.t_prog(text) to authenticated;

-- 1. 원장: 전형 등록 → 정시 군 지정 → 입결 등록(미리보기·적용·재실행·충돌·오류 전체 취소)
set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$
declare r jsonb; rows jsonb; prog jsonb;
begin
  r := public.edu_admin_import_admissions(jsonb_build_object(
    'universities', jsonb_build_array(jsonb_build_object('name', '합성대학교')),
    'sources', jsonb_build_array(jsonb_build_object('university', '합성대학교', 'admission_year', 2028, 'title', '합성 시행계획',
      'source_url', 'https://ipsi.synth.invalid/p.pdf', 'publisher', 'university', 'doc_kind', 'plan')),
    'programs', jsonb_build_array(
      jsonb_build_object('university', '합성대학교', 'admission_year', 2028, 'unit', '가학과', 'round', 'jeongsi',
        'program_type', 'csat', 'program_name', '수능(일반)', 'quota', 10, 'doc_stage', 'plan',
        'source_url', 'https://ipsi.synth.invalid/p.pdf', 'review_status', 'verified'),
      jsonb_build_object('university', '합성대학교', 'admission_year', 2028, 'unit', '가학과', 'round', 'susi',
        'program_type', 'essay', 'program_name', '논술(일반)', 'quota', 5, 'doc_stage', 'plan',
        'source_url', 'https://ipsi.synth.invalid/p.pdf', 'review_status', 'verified'))), false);
  if r->>'status' <> 'ok' then raise exception 'FAIL import programs %', r; end if;

  -- 군 지정: 수시 전형에 군을 넣으면 전체 취소
  r := public.edu_admin_set_csat_groups(jsonb_build_array(
    jsonb_build_object('university', '합성대학교', 'admission_year', 2028, 'unit', '가학과', 'program_name', '수능(일반)', 'doc_stage', 'plan', 'csat_group', 'na'),
    jsonb_build_object('university', '합성대학교', 'admission_year', 2028, 'unit', '가학과', 'program_name', '논술(일반)', 'doc_stage', 'plan', 'csat_group', 'na')), false);
  if r->>'status' <> 'invalid' or r->'errors'->0->>'message' <> 'csat_group_requires_jeongsi' then raise exception 'FAIL group susi %', r; end if;
  r := public.edu_admin_set_csat_groups(jsonb_build_array(
    jsonb_build_object('university', '합성대학교', 'admission_year', 2028, 'unit', '가학과', 'program_name', '수능(일반)', 'doc_stage', 'plan', 'csat_group', 'na')), true);
  if r->>'status' <> 'dry_run' or (r#>>'{counts,set}')::int <> 1 then raise exception 'FAIL group dry %', r; end if;
  prog := public.t_prog('수능(일반)');
  if prog->'csat_group' <> 'null'::jsonb then raise exception 'FAIL dry run changed group %', prog->'csat_group'; end if;
  r := public.edu_admin_set_csat_groups(jsonb_build_array(
    jsonb_build_object('university', '합성대학교', 'admission_year', 2028, 'unit', '가학과', 'program_name', '수능(일반)', 'doc_stage', 'plan', 'csat_group', 'na')), false);
  if r->>'status' <> 'ok' then raise exception 'FAIL group apply %', r; end if;
  prog := public.t_prog('수능(일반)');
  if prog->>'csat_group' <> 'na' or prog->>'state' <> 'draft' or prog->>'review_status' <> 'verified' then
    raise exception 'FAIL group record %', prog; end if;

  rows := jsonb_build_array(
    jsonb_build_object('university', '합성대학교', 'result_year', 2026, 'unit', '가학과', 'round', 'susi', 'program_type', 'essay',
      'program_name', '논술(일반)', 'quota', 5, 'applicants', 250, 'competition_rate', '50.00', 'final_cut_50', null,
      'fill_rate', '20.0', 'source_title', '합성 전형결과', 'source_url', 'https://ipsi.synth.invalid/r.pdf', 'source_page', '3',
      'note', '최초합 비공개'),
    jsonb_build_object('university', '합성대학교', 'result_year', 2026, 'unit', '가학과', 'round', 'jeongsi', 'program_type', 'csat',
      'program_name', '수능(일반)', 'csat_group', 'na', 'quota', 10, 'final_cut_50', '95.50', 'final_cut_70', '94.10',
      'score_basis', '백분위 평균', 'source_title', '합성 전형결과', 'source_url', 'https://ipsi.synth.invalid/r.pdf'));
  r := public.edu_admin_import_results(rows, true);
  if r->>'status' <> 'dry_run' or (r#>>'{counts,created}')::int <> 2 or public.t_res_count() <> 0 then raise exception 'FAIL res dry %', r; end if;
  r := public.edu_admin_import_results(rows, false);
  if r->>'status' <> 'ok' or public.t_res_count() <> 2 then raise exception 'FAIL res apply %', r; end if;
  r := public.edu_admin_import_results(rows, false);
  if r->>'status' <> 'ok' or (r#>>'{counts,unchanged}')::int <> 2 or public.t_res_count() <> 2 then raise exception 'FAIL res rerun %', r; end if;
  -- 값이 다르면 덮어쓰지 않고 충돌로 보고
  r := public.edu_admin_import_results(jsonb_set(rows, '{0,applicants}', '251'), false);
  if (r#>>'{counts,conflict}')::int <> 1 then raise exception 'FAIL res conflict %', r; end if;
  if (public.edu_admin_list_results('합성대학교', 2026)->0->>'applicants')::int is distinct from null
     and not exists (select 1 from jsonb_array_elements(public.edu_admin_list_results('합성대학교', 2026)) e where (e->>'applicants')::int = 250)
  then raise exception 'FAIL conflict overwrote'; end if;
  -- 한 행 오류(없는 대학·검증완료 일괄 등록·수시에 군)면 전체 취소
  r := public.edu_admin_import_results(rows || jsonb_build_array(
    jsonb_build_object('university', '없는대학교', 'result_year', 2026, 'unit', 'x', 'round', 'susi', 'program_type', 'essay',
      'program_name', 'x', 'source_title', 't', 'source_url', 'https://x.invalid/a.pdf'),
    jsonb_build_object('university', '합성대학교', 'result_year', 2025, 'unit', 'y', 'round', 'susi', 'program_type', 'essay',
      'program_name', 'y', 'source_title', 't', 'source_url', 'https://x.invalid/a.pdf', 'review_status', 'verified'),
    jsonb_build_object('university', '합성대학교', 'result_year', 2025, 'unit', 'z', 'round', 'susi', 'program_type', 'essay',
      'program_name', 'z', 'csat_group', 'na', 'source_title', 't', 'source_url', 'https://x.invalid/a.pdf'),
    jsonb_build_object('university', '합성대학교', 'result_year', 2025, 'unit', 'w', 'round', 'susi', 'program_type', 'essay',
      'program_name', 'w', 'source_title', 't', 'source_url', 'https://x.invalid/a.pdf', 'made_up', 1)), false);
  if r->>'status' <> 'invalid' or jsonb_array_length(r->'errors') <> 4 or public.t_res_count() <> 2 then raise exception 'FAIL res errors %', r; end if;
  if jsonb_array_length(public.edu_admin_list_results('합성대학교', null)) <> 2 then raise exception 'FAIL list'; end if;
  -- 원문에 없는 값은 null 그대로
  if exists (select 1 from jsonb_array_elements(public.edu_admin_list_results('합성대학교', 2026)) e
             where e->>'program_name' = '논술(일반)' and (e->'final_cut_50' <> 'null'::jsonb or e->'first_cut_50' <> 'null'::jsonb))
  then raise exception 'FAIL null kept'; end if;
end $$;
reset role;

-- 2. 미검증 입결은 어떤 경로로도 게시 불가, 검증 후에만 게시
do $$
begin
  begin
    update public.edu_admission_results set state = 'published' where program_name = '논술(일반)';
    raise exception 'FAIL unverified published';
  exception when sqlstate '22023' then if sqlerrm <> 'result_not_verified' then raise; end if;
  end;
  update public.edu_admission_results set review_status = 'verified', state = 'published' where program_name = '논술(일반)';
  if (select state from public.edu_admission_results where program_name = '논술(일반)') <> 'published' then raise exception 'FAIL verified publish'; end if;
end $$;

-- 3. 일반 회원·비로그인: 입결 표·원장 함수 접근 불가
set role authenticated;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","session_id":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$
begin
  begin perform 1 from public.edu_admission_results; raise exception 'FAIL member table read';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_admin_list_results(null, null); raise exception 'FAIL member list';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_admin_import_results('[]', true); raise exception 'FAIL member import';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_admin_set_csat_groups('[]', true); raise exception 'FAIL member groups';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set role anon;
do $$
begin
  begin perform 1 from public.edu_admission_results; raise exception 'FAIL anon table read';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_admin_list_results(null, null); raise exception 'FAIL anon list';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
drop function public.t_res_count();
drop function public.t_prog(text);
\echo 'OK: 정시 군·입결 (군 지정·미리보기·재실행·충돌 보존·오류 전체 취소·검증 전 게시 차단·회원/비로그인 접근 차단)'
