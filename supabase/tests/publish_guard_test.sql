-- 입시자료 게시 안전장치 검증 (테스트 DB 전용, 합성 자료). 실패하면 예외로 멈춘다.
\set ON_ERROR_STOP on
insert into auth.users(id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.invalid'),
  ('99999999-9999-9999-9999-999999999999', 'm@test.invalid');
insert into public.edu_admins(user_id) values ('99999999-9999-9999-9999-999999999999');
create temp table ids(k text primary key, id uuid);
grant all on ids to public;
-- 검사용 조회 도우미(테스트 DB 전용, 마지막에 삭제)
create function public.t_prog(p_id uuid) returns public.edu_admission_programs
language sql security definer set search_path = '' as $$ select * from public.edu_admission_programs where id = p_id $$;
create function public.t_prog_unit(p_unit text) returns public.edu_admission_programs
language sql security definer set search_path = '' as $$ select * from public.edu_admission_programs where unit = p_unit $$;
create function public.t_src(p_url text) returns public.edu_admission_sources
language sql security definer set search_path = '' as $$ select * from public.edu_admission_sources where source_url = p_url $$;
create function public.t_nprog() returns bigint
language sql security definer set search_path = '' as $$ select count(*) from public.edu_admission_programs $$;
grant execute on function public.t_prog(uuid), public.t_prog_unit(text), public.t_src(text), public.t_nprog() to authenticated;

-- 1. 원장: 보류 자료 저장·게시 거부·해소 후 게시 ----------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$
declare r jsonb; u uuid; s uuid; s2 uuid; p uuid; q uuid; base jsonb; m text;
begin
  u := (public.edu_admin_save_admission('university', null, '{"name":"합성대학교"}', null)->>'id')::uuid;
  r := public.edu_admin_save_admission('source', null, jsonb_build_object('university', '합성대학교', 'admission_year', 2028,
    'title', '2028학년도 시행계획(합성)', 'source_url', 'https://ipsi.synth.invalid/a.pdf', 'announced_on', '2026-04-30',
    'verified_at', '2026-05-01T09:00:00+09', 'publisher', 'university', 'doc_kind', 'plan',
    'attachment_id', 'fileSeq=1', 'doc_version', '1차', 'file_sha256', repeat('A', 64)), null);
  s := (r->>'id')::uuid; insert into ids values ('s', s);
  assert r->'record'->>'file_sha256' = repeat('a', 64), 'sha256 소문자 저장';
  assert r->'record'->>'attachment_id' = 'fileSeq=1' and r->'record'->>'doc_version' = '1차', '문서 버전 정보';
  begin perform public.edu_admin_save_admission('source', null, jsonb_build_object('university', '합성대학교', 'admission_year', 2028,
      'title', 'x', 'source_url', 'https://ipsi.synth.invalid/x.pdf', 'file_sha256', 'abc'), null);
    raise exception 'FAIL: 잘못된 sha256';
  exception when check_violation then null; end;
  -- 같은 게시물의 다른 첨부: 관계 미확인으로 연결(최신 단정 없음)
  r := public.edu_admin_save_admission('source', null, jsonb_build_object('university', '합성대학교', 'admission_year', 2028,
    'title', '2028학년도 시행계획(합성) 첨부2', 'source_url', 'https://ipsi.synth.invalid/b.pdf', 'announced_on', '2026-04-30',
    'attachment_id', 'fileSeq=2', 'supersedes_source_id', s, 'supersede_relation', 'unconfirmed'), null);
  s2 := (r->>'id')::uuid; insert into ids values ('s2', s2);
  assert r->'record'->>'supersede_relation' = 'unconfirmed' and (r->'record'->>'supersedes_source_id')::uuid = s, '이전 문서 관계';
  begin perform public.edu_admin_save_admission('source', null, jsonb_build_object('university', '합성대학교', 'admission_year', 2028,
      'title', 'y', 'source_url', 'https://ipsi.synth.invalid/y.pdf', 'supersedes_source_id', s), null);
    raise exception 'FAIL: 관계 없는 이전 문서 연결';
  exception when check_violation then null; end;
  begin perform public.edu_admin_save_admission('source', s2, jsonb_build_object('university', '합성대학교', 'admission_year', 2028,
      'title', 'z', 'source_url', 'https://ipsi.synth.invalid/b.pdf', 'supersedes_source_id', s2, 'supersede_relation', 'correction'), 1);
    raise exception 'FAIL: 자기 자신 대체';
  exception when check_violation then null; end;
  -- 이전 화면 형식(새 키 없음)으로 출처 수정 → 버전 정보 유지
  r := public.edu_admin_save_admission('source', s, jsonb_build_object('university', '합성대학교', 'admission_year', 2028,
    'title', '2028학년도 시행계획(합성)', 'source_url', 'https://ipsi.synth.invalid/a.pdf', 'announced_on', '2026-04-30'), 1);
  assert r->'record'->>'attachment_id' = 'fileSeq=1' and r->'record'->>'file_sha256' = repeat('a', 64), '구 형식 수정 시 버전 정보 유지';

  base := jsonb_build_object('university_id', u, 'admission_year', 2028, 'campus', '본교', 'unit', '가학과', 'round', 'susi',
    'program_type', 'comprehensive', 'program_name', '미래인재', 'doc_stage', 'plan', 'source_id', s, 'quota', 8);
  -- 원문 불일치인데 근거 없음 → 거부
  begin perform public.edu_admin_save_admission('program', null, base || '{"review_status":"source_conflict","source_page":"14"}', null);
    raise exception 'FAIL: 근거 없는 원문 불일치';
  exception when check_violation then
    get stacked diagnostics m = message_text;
    assert m = 'review_evidence_required', '근거 필수 오류 메시지: ' || m;
  end;
  -- 공백만 있는 원문 표현은 근거가 아님
  begin perform public.edu_admin_save_admission('program', null, base || '{"review_status":"source_conflict","source_page":"14","source_excerpt":"   \n\t "}', null);
    raise exception 'FAIL: 공백 원문 표현';
  exception when check_violation then
    get stacked diagnostics m = message_text;
    assert m = 'review_evidence_required', '공백 근거 메시지: ' || m;
  end;
  begin perform public.edu_admin_save_admission('program', null, base || '{"review_status":"needs_university"}', null);
    raise exception 'FAIL: 근거 없는 대학 확인 필요';
  exception when check_violation then null; end;
  begin perform public.edu_admin_save_admission('program', null, base || '{"review_status":"maybe"}', null);
    raise exception 'FAIL: 알 수 없는 검토 상태';
  exception when check_violation then null; end;
  begin perform public.edu_admin_save_admission('program', null, base || '{"source_page":"14쪽"}', null);
    raise exception 'FAIL: 쪽 번호 형식';
  exception when check_violation then null; end;

  r := public.edu_admin_save_admission('program', null, base || jsonb_build_object('review_status', 'source_conflict',
    'source_page', '14,31', 'source_excerpt', '14쪽: 2개 합 6 / 31쪽: 2개 합 7', 'doc_version', '1차'), null);
  p := (r->>'id')::uuid; insert into ids values ('p', p);
  assert r->'record'->>'review_status' = 'source_conflict' and r->'record'->>'source_excerpt' like '14쪽%', '보류 자료 초안 저장';
  -- 게시 거부(보류)
  begin perform public.edu_admin_admission_action('program', p, 'publish', 1); raise exception 'FAIL: 원문 불일치 게시';
  exception when invalid_parameter_value then
    get stacked diagnostics m = message_text;
    assert m = 'review_hold', '보류 오류 메시지: ' || m;
  end;
  assert (public.t_prog(p)).state = 'draft', '거부 후 초안 유지';
  assert (public.t_prog(p)).version = 1, '거부 시 버전 그대로';
  -- 대학 확인 필요도 거부
  r := public.edu_admin_save_admission('program', p, base || jsonb_build_object('review_status', 'needs_university',
    'source_page', '14', 'source_excerpt', '14쪽: 2개 합 6'), 1);
  begin perform public.edu_admin_admission_action('program', p, 'publish', 2); raise exception 'FAIL: 대학 확인 필요 게시';
  exception when invalid_parameter_value then null; end;
  -- 해소(정정 발표 확인) 후 게시 허용
  r := public.edu_admin_save_admission('program', p, base || jsonb_build_object('review_status', 'correction_confirmed',
    'source_page', '31', 'source_excerpt', '31쪽: 2개 합 7', 'correction_notice', true, 'csat_minimum', '2개 합 7'), 2);
  r := public.edu_admin_admission_action('program', p, 'publish', 3);
  assert r->'record'->>'state' = 'published' and r->'record'->>'review_status' = 'correction_confirmed', '해소 후 게시';
  -- 게시 자료를 보류 상태로 수정 → 기존 규칙대로 초안 전환, 다시 게시 불가
  r := public.edu_admin_save_admission('program', p, base || jsonb_build_object('review_status', 'source_conflict',
    'source_page', '31', 'source_excerpt', '31쪽: 다른 표현'), 4);
  assert r->'record'->>'state' = 'draft' and r->'record'->'published_at' = 'null'::jsonb, '게시 자료 수정 → 초안';
  begin perform public.edu_admin_admission_action('program', p, 'publish', 5); raise exception 'FAIL: 재게시';
  exception when invalid_parameter_value then null; end;
  -- 이전 화면 형식(검토 키 없음)으로 수정해도 보류 상태 유지 → 게시 불가
  r := public.edu_admin_save_admission('program', p, base || '{"quota": 9}', 5);
  assert r->'record'->>'review_status' = 'source_conflict' and r->'record'->>'source_page' = '31', '구 형식 수정 시 검토 정보 유지';
  begin perform public.edu_admin_admission_action('program', p, 'publish', 6); raise exception 'FAIL: 구 형식 우회 게시';
  exception when invalid_parameter_value then null; end;
  -- 버전 충돌 유지
  begin perform public.edu_admin_save_admission('program', p, base, 5); raise exception 'FAIL: 오래된 버전';
  exception when serialization_failure then null; end;
  begin perform public.edu_admin_admission_action('program', p, 'publish', 5); raise exception 'FAIL: 오래된 버전 게시';
  exception when serialization_failure then null; end;
  -- 휴지통·복원은 보류 상태여도 가능(게시만 막음), 복원은 초안
  r := public.edu_admin_admission_action('program', p, 'trash', 6);
  r := public.edu_admin_admission_action('program', p, 'restore', 7);
  assert r->'record'->>'state' = 'draft', '복원은 초안';

  -- 미확인 자료: 기존 호환으로 게시 허용, review_status 로 표시
  q := (public.edu_admin_save_admission('program', null, base || '{"unit":"나학과"}', null)->>'id')::uuid;
  insert into ids values ('q', q);
  r := public.edu_admin_admission_action('program', q, 'publish', 1);
  assert r->'record'->>'state' = 'published' and r->'record'->>'review_status' = 'unconfirmed', '미확인 게시 허용(표시)';
end $$;
reset role;

-- 2. 우회 경로: 테이블 직접 변경(소유자 권한)으로도 보류 자료 게시 불가 ----------------------
do $$
declare p uuid := (select id from ids where k = 'p');
begin
  begin update public.edu_admission_programs set state = 'published', published_at = now() where id = p;
    raise exception 'FAIL: 직접 게시';
  exception when invalid_parameter_value then null; end;
  begin update public.edu_admission_programs set review_status = 'needs_university', source_page = '1', source_excerpt = 'x'
      where id = (select id from ids where k = 'q');
    raise exception 'FAIL: 게시 중 보류 전환(직접)';
  exception when invalid_parameter_value then null; end;
  begin insert into public.edu_admission_programs(university_id, admission_year, unit, round, program_type, program_name,
      doc_stage, source_id, state, review_status, source_page, source_excerpt)
    select university_id, 2028, '다학과', 'susi', 'other', 'x', 'plan', source_id, 'published', 'source_conflict', '1', 'x'
    from public.edu_admission_programs where id = p;
    raise exception 'FAIL: 직접 삽입 게시';
  exception when invalid_parameter_value then null; end;
end $$;

-- 3. 일반 회원·익명 차단, 공개 조회는 게시 자료만 --------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","session_id":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$ begin
  begin perform public.edu_admin_admission_action('program', (select id from ids where k = 'p'), 'publish', 8);
    raise exception 'FAIL: 회원 게시';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_admin_save_admission('program', null, '{}', null); raise exception 'FAIL: 회원 저장';
  exception when insufficient_privilege then null; end;
  begin update public.edu_admission_programs set state = 'published'; raise exception 'FAIL: 회원 직접 변경';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set role anon;
do $$
declare r jsonb;
begin
  begin perform public.edu_admin_admission_action('program', (select id from ids where k = 'p'), 'publish', 8);
    raise exception 'FAIL: 익명 게시';
  exception when insufficient_privilege then null; end;
  r := public.edu_public_list_programs('{"admission_year":2028}', 50, 0);
  assert jsonb_array_length(r->'records') = 1, '공개 조회는 게시 1건만';
  assert r->'records'->0->>'unit' = '나학과' and r->'records'->0->>'review_status' = 'unconfirmed', '공개 검토 상태 표시';
  assert not (r->'records'->0 ? 'source_excerpt') and not (r->'records'->0 ? 'state'), '원장 전용 값 비노출';
  assert r->'records'->0->'source' ? 'file_sha256', '공개 출처 문서 정보';
end $$;
reset role;

-- 4. 일괄 등록: 보류 행 거부 → 전체 취소, 검토 정보 전달, 파일 지문 변경 충돌 -------------------
set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$
declare r jsonb; n0 int := public.t_nprog(); pl jsonb;
begin
  pl := jsonb_build_object('universities', '[]'::jsonb,
    'sources', jsonb_build_array(jsonb_build_object('university', '합성대학교', 'admission_year', 2028, 'title', '2028학년도 모집요강(합성)',
      'source_url', 'https://ipsi.synth.invalid/g.pdf', 'announced_on', '2027-05-31', 'doc_version', '정정본',
      'attachment_id', 'fileSeq=3', 'file_sha256', repeat('c', 64), 'corrected_on', '2027-06-10',
      'supersedes_source_url', 'https://ipsi.synth.invalid/a.pdf', 'supersede_relation', 'unconfirmed')),
    'programs', jsonb_build_array(
      jsonb_build_object('university', '합성대학교', 'admission_year', 2028, 'campus', '본교', 'unit', '라학과', 'round', 'susi',
        'program_type', 'school_record', 'program_name', '교과', 'doc_stage', 'guideline', 'source_url', 'https://ipsi.synth.invalid/g.pdf',
        'quota', 0, 'review_status', 'verified', 'source_page', '7', 'doc_version', '정정본', 'correction_notice', true),
      jsonb_build_object('university', '합성대학교', 'admission_year', 2028, 'campus', '본교', 'unit', '마학과', 'round', 'susi',
        'program_type', 'school_record', 'program_name', '교과', 'doc_stage', 'guideline', 'source_url', 'https://ipsi.synth.invalid/g.pdf',
        'review_status', 'source_conflict', 'source_page', '8', 'source_excerpt', '8쪽 원문')),
    'changes', '[]'::jsonb);
  r := public.edu_admin_import_admissions(pl, false);
  assert r->>'status' = 'invalid' and not (r->>'applied')::boolean, '보류 행 포함 → 전체 취소';
  assert r->'errors'->0->>'message' = 'review_hold_not_importable', '보류 행 오류 메시지';
  assert public.t_nprog() = n0, '전체 취소: 전형 그대로';
  assert (public.t_src('https://ipsi.synth.invalid/g.pdf')).id is null, '전체 취소: 출처 그대로';
  -- 보류 행을 뺀 묶음은 등록, 검토·문서 정보가 DB 까지 전달
  pl := jsonb_set(pl, '{programs}', jsonb_build_array(pl->'programs'->0));
  r := public.edu_admin_import_admissions(pl, true);
  assert r->>'status' = 'dry_run' and public.t_nprog() = n0, 'dry-run 미반영';
  r := public.edu_admin_import_admissions(pl, false);
  assert r->>'status' = 'ok', '등록: ' || r::text;
  assert (select x.review_status = 'verified' and x.source_page = '7' and x.doc_version = '정정본' and x.correction_notice and x.quota = 0
            and x.state = 'draft' from public.t_prog_unit('라학과') x), '전형 검토 정보 전달·초안';
  assert (select x.attachment_id = 'fileSeq=3' and x.corrected_on = '2027-06-10' and x.supersede_relation = 'unconfirmed'
            and x.supersedes_source_id = (select id from ids where k = 's') from public.t_src('https://ipsi.synth.invalid/g.pdf') x), '출처 문서 버전 전달';
  -- 같은 주소, 다른 파일 지문 → 행 오류 → 묶음 전체 취소(미리보기·적용 결과 동일). 새 전형·변경 기록은 연결되지 않는다.
  declare pl2 jsonb; n1 int := public.t_nprog(); r2 jsonb;
  begin
    pl2 := jsonb_set(pl, '{sources,0,file_sha256}', to_jsonb(repeat('d', 64)));
    pl2 := jsonb_set(pl2, '{programs}', (pl2->'programs') || jsonb_build_array(jsonb_set(pl2->'programs'->0, '{unit}', '"바학과"')));
    pl2 := jsonb_set(pl2, '{changes}', jsonb_build_array(jsonb_build_object('university', '합성대학교', 'admission_year', 2028,
      'campus', '본교', 'unit', '라학과', 'program_name', '교과', 'doc_stage', 'guideline', 'field', 'quota',
      'before_value', '0', 'after_value', '3', 'source_url', 'https://ipsi.synth.invalid/g.pdf')));
    r := public.edu_admin_import_admissions(pl2, true);
    r2 := public.edu_admin_import_admissions(pl2, false);
    assert r->>'status' = 'invalid' and r2->>'status' = 'invalid' and not (r2->>'applied')::boolean, '지문 충돌 → 취소: ' || r2::text;
    assert r->'errors' = r2->'errors', '미리보기·적용 오류 동일';
    assert r2->'errors' @> '[{"section":"sources","message":"source_file_changed"}]', '지문 충돌 오류';
    assert r2->'errors'->0->'detail'->>'stored_sha256' = repeat('c', 64), '저장된 지문 표시: ' || r2::text;
    -- 그 출처를 쓰는 전형 2행·변경 1행도 각각 차단(미리보기에서 생성 예정으로 보이지 않음)
    assert (select count(*) from jsonb_array_elements(r2->'errors') e where e->>'message' = 'source_file_changed') = 4, '연결 행 차단: ' || r2::text;
    assert (r2#>>'{counts,programs,created}')::int = 0 and (r2#>>'{counts,changes,created}')::int = 0, '생성 예정 0';
    assert public.t_nprog() = n1 and (public.t_prog_unit('바학과')).id is null, '새 전형 연결 안 됨';
    assert (public.t_src('https://ipsi.synth.invalid/g.pdf')).file_sha256 = repeat('c', 64), '기존 출처 지문 그대로';
    assert (public.t_prog_unit('라학과')).review_status = 'verified', '기존 전형 검토 상태 그대로';
  end;
  -- 검토 상태가 달라진 재등록은 충돌로 보고(덮어쓰지 않음)
  pl := jsonb_set(pl, '{programs,0,review_status}', '"unconfirmed"');
  r := public.edu_admin_import_admissions(pl, true);
  assert r->'conflicts' @> '[{"section":"programs","fields":["review_status"]}]', '검토 상태 차이 충돌';
  -- 이전 형식 payload(검토 키 없음)는 기존처럼 unchanged
  r := public.edu_admin_import_admissions(jsonb_build_object('programs', jsonb_build_array((pl->'programs'->0)
         - 'review_status' - 'source_page' - 'doc_version' - 'correction_notice')), true);
  assert (r#>>'{counts,programs,unchanged}')::int = 1, '구 형식 payload 호환: ' || r::text;
  assert (public.t_prog_unit('라학과')).review_status = 'verified', '충돌 시 기존 값 유지';
end $$;
reset role;
\echo publish_guard_test ok

-- 5. 공백만 있는 근거: 테이블 직접 변경으로도 불가 -------------------------------------------
do $$
declare p uuid := (select id from ids where k = 'p');
begin
  begin update public.edu_admission_programs set source_excerpt = '   ' where id = p; raise exception 'FAIL: 공백 원문 표현(직접)';
  exception when check_violation then null; end;
  begin update public.edu_admission_programs set source_excerpt = E'\n\t\u3000 ' where id = p; raise exception 'FAIL: 줄바꿈·전각 공백 원문 표현';
  exception when check_violation then null; end;
  begin update public.edu_admission_programs set doc_version = ' ' where id = p; raise exception 'FAIL: 공백 문서 버전';
  exception when check_violation then null; end;
  begin update public.edu_admission_sources set attachment_id = '  ' where id = (select id from ids where k = 's');
    raise exception 'FAIL: 공백 첨부 식별자';
  exception when check_violation then null; end;
end $$;

-- 6. 검증 완료 자료 재검토 ---------------------------------------------------------------
create function public.t_prog2(p_id uuid) returns public.edu_admission_programs
language sql security definer set search_path = '' as $$ select * from public.edu_admission_programs where id = p_id $$;
grant execute on function public.t_prog2(uuid) to authenticated;
set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$
declare r jsonb; u uuid; s uuid; s2 uuid; p uuid; v bigint; base jsonb; st text; f text;
begin
  select university_id, source_id into u, s from public.t_prog2((select id from ids where k = 'q'));
  s2 := (select id from ids where k = 's2');
  base := jsonb_build_object('university_id', u, 'admission_year', 2028, 'campus', '본교', 'unit', '재검토학과', 'round', 'susi',
    'program_type', 'school_record', 'program_name', '교과', 'doc_stage', 'plan', 'source_id', s, 'quota', 10,
    'method', '교과 100%', 'csat_minimum', '없음', 'essay_date', null, 'interview_date', null, 'schedule_note', null);
  r := public.edu_admin_save_admission('program', null, base || '{"review_status":"verified","source_page":"3","source_excerpt":"3쪽 원문"}', null);
  p := (r->>'id')::uuid; v := 1;
  -- 바뀐 것 없음(구 형식 저장) → 검증 상태 유지
  r := public.edu_admin_save_admission('program', p, base, v); v := v + 1;
  assert r->'record'->>'review_status' = 'verified' and not (r->'record' ? 'review_reset'), '변경 없음 → 유지';
  -- 핵심이 아닌 값(정정 공지 표시)만 → 유지
  r := public.edu_admin_save_admission('program', p, base || '{"correction_notice":true}', v); v := v + 1;
  assert r->'record'->>'review_status' = 'verified', '비핵심 변경 → 유지';
  -- 핵심 값마다: 바꾸면 미확인 + review_reset, 원장이 재검증 확인하면 verified 로 되돌림
  foreach f in array array['quota','unit','method','csat_minimum','essay_date','interview_date','schedule_note','source_id',
                           'doc_version','source_page','source_excerpt','campus','program_name'] loop
    r := public.edu_admin_save_admission('program', p, base || jsonb_build_object(f, case f
      when 'quota' then to_jsonb(11) when 'essay_date' then '"2027-11-21"'::jsonb when 'interview_date' then '"2027-11-28"'::jsonb
      when 'source_id' then to_jsonb(s2) when 'source_page' then '"4"'::jsonb else to_jsonb('바뀐 값 ' || f) end), v); v := v + 1;
    assert r->'record'->>'review_status' = 'unconfirmed' and (r->'record'->>'review_reset')::boolean
       and r->'record'->>'previous_review_status' = 'verified', '핵심 변경 → 재검토: ' || f;
    -- 폼이 verified 를 그대로 다시 보내도(확인 없이) 재검토 상태 유지 → 아래 줄에서 명시 확인
    r := public.edu_admin_save_admission('program', p, base || '{"review_status":"verified"}', v); v := v + 1;
    assert r->'record'->>'review_status' = 'verified', '미확인 → 원장이 verified 지정 가능: ' || f;
  end loop;
  -- verified 상태에서 핵심 변경 + review_status 만 보냄(확인 없음) → 재검토
  r := public.edu_admin_save_admission('program', p, base || '{"quota":12,"review_status":"verified"}', v); v := v + 1;
  assert r->'record'->>'review_status' = 'unconfirmed', '확인 없는 verified 재전송 → 재검토';
  r := public.edu_admin_save_admission('program', p, base || '{"review_status":"verified"}', v); v := v + 1;
  -- 명시적 재검증: 핵심 변경 + review_status + review_confirmed=true → 유지
  r := public.edu_admin_save_admission('program', p, base || '{"quota":13,"review_status":"verified","review_confirmed":true}', v); v := v + 1;
  assert r->'record'->>'review_status' = 'verified' and (r->'record'->>'quota')::int = 13 and not (r->'record' ? 'review_reset'), '명시적 재검증';
  begin perform public.edu_admin_save_admission('program', p, base || '{"review_confirmed":"yes"}', v); raise exception 'FAIL: review_confirmed 형식';
  exception when invalid_parameter_value then null; end;
  -- 확인 설정은 저장 한 번에만: 다음 저장(확인 없음)의 핵심 변경은 다시 재검토
  r := public.edu_admin_save_admission('program', p, base || '{"quota":14}', v); v := v + 1;
  assert r->'record'->>'review_status' = 'unconfirmed', '확인은 1회용';
  -- correction_confirmed·change_applied 도 같은 규칙
  r := public.edu_admin_save_admission('program', p, base || '{"review_status":"change_applied"}', v); v := v + 1;
  r := public.edu_admin_save_admission('program', p, base || '{"method":"교과 90%, 출결 10%"}', v); v := v + 1;
  assert r->'record'->>'review_status' = 'unconfirmed', 'change_applied 재검토';
  -- 검증 계열 사이 상태 변경 + 핵심 변경(확인 없음) → 재검토 (우회 차단)
  r := public.edu_admin_save_admission('program', p, base || '{"review_status":"verified"}', v); v := v + 1;
  r := public.edu_admin_save_admission('program', p, base || '{"review_status":"correction_confirmed","quota":20}', v); v := v + 1;
  assert r->'record'->>'review_status' = 'unconfirmed' and (r->'record'->>'review_reset')::boolean, 'verified→correction_confirmed+모집인원 → 재검토';
  r := public.edu_admin_save_admission('program', p, base || '{"review_status":"correction_confirmed"}', v); v := v + 1;
  r := public.edu_admin_save_admission('program', p, base || '{"review_status":"change_applied","csat_minimum":"3개 합 7"}', v); v := v + 1;
  assert r->'record'->>'review_status' = 'unconfirmed', 'correction_confirmed→change_applied+수능최저 → 재검토';
  -- 명시적 재검증 확인이 있으면 상태 변경 허용
  r := public.edu_admin_save_admission('program', p, base || '{"review_status":"verified"}', v); v := v + 1;
  r := public.edu_admin_save_admission('program', p, base || '{"review_status":"change_applied","quota":21,"review_confirmed":true}', v); v := v + 1;
  assert r->'record'->>'review_status' = 'change_applied' and (r->'record'->>'quota')::int = 21, '명시적 재검증 + 상태 변경';
  -- 핵심 변경과 함께 보류 상태로 전환은 정상
  r := public.edu_admin_save_admission('program', p, base || '{"review_status":"source_conflict","quota":22,"source_page":"5","source_excerpt":"5쪽 원문"}', v); v := v + 1;
  assert r->'record'->>'review_status' = 'source_conflict', '검증 → 원문 불일치 전환';
  r := public.edu_admin_save_admission('program', p, base || '{"review_status":"verified","review_confirmed":true}', v); v := v + 1;
  r := public.edu_admin_save_admission('program', p, base || '{"review_status":"needs_university","quota":23,"source_page":"5","source_excerpt":"5쪽 원문"}', v); v := v + 1;
  assert r->'record'->>'review_status' = 'needs_university', '검증 → 대학 확인 필요 전환';
  -- 핵심 변경 없는 상태 변경·유지
  r := public.edu_admin_save_admission('program', p, base || '{"review_status":"verified","review_confirmed":true}', v); v := v + 1;
  r := public.edu_admin_save_admission('program', p, base || '{"review_status":"correction_confirmed"}', v); v := v + 1;
  assert r->'record'->>'review_status' = 'correction_confirmed', '핵심 변경 없는 검증 계열 변경 허용';
  r := public.edu_admin_save_admission('program', p, base, v); v := v + 1;
  assert r->'record'->>'review_status' = 'correction_confirmed' and not (r->'record' ? 'review_reset'), '핵심 변경 없음 → 유지';
  -- 게시 중 자료: 게시·휴지통 같은 상태 전환은 검증 상태에 영향 없음
  r := public.edu_admin_save_admission('program', p, base || '{"review_status":"correction_confirmed"}', v); v := v + 1;
  r := public.edu_admin_admission_action('program', p, 'publish', v); v := v + 1;
  assert r->'record'->>'review_status' = 'correction_confirmed' and r->'record'->>'state' = 'published', '게시는 상태 유지';
  -- 출처 문서가 바뀌면(파일 지문) 그 출처를 쓰는 검증 전형은 재검토, 게시는 유지
  r := public.edu_admin_save_admission('source', s, jsonb_build_object('university', '합성대학교', 'admission_year', 2028,
    'title', '2028학년도 시행계획(합성)', 'source_url', 'https://ipsi.synth.invalid/a.pdf', 'file_sha256', repeat('e', 64)),
    (select (public.t_src('https://ipsi.synth.invalid/a.pdf')).version));
  assert (public.t_prog2(p)).review_status = 'unconfirmed' and (public.t_prog2(p)).state = 'published'
     and (public.t_prog2(p)).version = v + 1, '출처 문서 변경 → 재검토(게시 유지, 버전 증가)';
  -- 지문을 처음 채우는 것(null → 값)은 변경 아님
  r := public.edu_admin_save_admission('program', p, base || '{"source_id":null}' || jsonb_build_object('source_id', s2,
    'review_status', 'verified', 'review_confirmed', true), v + 1);
  r := public.edu_admin_save_admission('source', s2, jsonb_build_object('university', '합성대학교', 'admission_year', 2028,
    'title', '2028학년도 시행계획(합성) 첨부2', 'source_url', 'https://ipsi.synth.invalid/b.pdf', 'file_sha256', repeat('f', 64)),
    (select (public.t_src('https://ipsi.synth.invalid/b.pdf')).version));
  assert (public.t_prog2(p)).review_status = 'verified', '지문 최초 기록은 재검토 아님';
end $$;
reset role;
drop function public.t_prog2(uuid), public.t_prog(uuid), public.t_prog_unit(text), public.t_src(text), public.t_nprog();
\echo publish_guard_test (재검토·공백 근거) ok
