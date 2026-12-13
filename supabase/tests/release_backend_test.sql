-- 출시 준비 서버(입시 DB·브리핑·목표 대학·MBTI) 검증 (테스트 DB 전용). 실패하면 예외로 멈춘다.
-- 가상 계정: 원장 M, 회원 A·B
\set ON_ERROR_STOP on
insert into auth.users(id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.invalid'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.invalid'),
  ('99999999-9999-9999-9999-999999999999', 'm@test.invalid');
insert into public.edu_admins(user_id) values ('99999999-9999-9999-9999-999999999999');
-- 기존 브리핑(마이그레이션 전부터 있던 형태): 게시 1, 비공개 1
insert into public.edu_briefings(week_start, title, body, published) values
  ('2026-11-30', '기존 게시 브리핑', '본문', true), ('2026-12-07', '기존 비공개 브리핑', '본문', false);
create temp table ids(k text primary key, id uuid);
grant all on ids to public;

-- 1. 일반 회원·익명은 관리 RPC 와 테이블 직접 접근 불가 --------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","session_id":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$ begin
  begin perform public.edu_admin_save_admission('university', null, '{"name":"가짜대"}', null); raise exception 'FAIL: 회원 대학 저장';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_admin_list_briefings('draft', 10, 0); raise exception 'FAIL: 회원 브리핑 목록';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_admin_save_mbti(null, '{"kind":"type","slug":"INTJ","title":"x","content":{}}', null);
    raise exception 'FAIL: 회원 MBTI 저장';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_admin_import_mbti('[]'); raise exception 'FAIL: 회원 가져오기';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_ingest_briefing_draft('{}'); raise exception 'FAIL: 회원 자동화 등록';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.edu_universities; raise exception 'FAIL: 대학 테이블 직접 조회';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.edu_mbti_contents; raise exception 'FAIL: MBTI 테이블 직접 조회';
  exception when insufficient_privilege then null; end;
  begin insert into public.edu_briefings(week_start, title, body) values ('2027-01-04', 'x', 'y');
    raise exception 'FAIL: 브리핑 직접 쓰기';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set role anon;
reset request.jwt.claims;
do $$ begin
  begin perform public.edu_admin_list_admissions('university', '{}', 10, 0); raise exception 'FAIL: 익명 관리';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- 2. 원장: 대학·출처·전형·변경 --------------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$
declare r jsonb; u uuid; s uuid; p uuid; p2 uuid; c uuid;
begin
  r := public.edu_admin_save_admission('university', null,
    '{"name":"테스트대학교","region":"서울","admission_url":"https://ipsi.test.invalid"}', null);
  u := (r->>'id')::uuid; insert into ids values ('u', u);
  begin perform public.edu_admin_save_admission('university', null, '{"name":"x","homepage_url":"http://a"}', null);
    raise exception 'FAIL: http 주소';
  exception when check_violation then null; end;
  begin perform public.edu_admin_save_admission('university', null, '{"name":"y","logo":"z"}', null);
    raise exception 'FAIL: 허용되지 않은 키';
  exception when invalid_parameter_value then null; end;
  begin perform public.edu_admin_save_admission('university', null, '{"name":"테스트대학교"}', null);
    raise exception 'FAIL: 대학 이름 중복';
  exception when unique_violation then null; end;

  r := public.edu_admin_save_admission('source', null, jsonb_build_object('university', '테스트대학교',
    'admission_year', 2028, 'title', '2028학년도 수시 모집요강', 'source_url', 'https://ipsi.test.invalid/guide.pdf',
    'announced_on', '2027-05-31', 'verified_at', '2027-06-01T09:00:00+09', 'publisher', 'university', 'doc_kind', 'guideline'), null);
  s := (r->>'id')::uuid; insert into ids values ('s', s);
  assert (r->'record'->>'published')::boolean = false, '출처 기본 비공개';

  -- 출처 없이 전형 저장 불가
  begin perform public.edu_admin_save_admission('program', null, jsonb_build_object('university_id', u, 'admission_year', 2028,
      'unit', '경영학과', 'round', 'susi', 'program_type', 'school_record', 'program_name', '학생부교과', 'doc_stage', 'guideline'), null);
    raise exception 'FAIL: 출처 없는 전형';
  exception when check_violation then null; end;

  -- 모집인원·수능최저 미확인(null) 그대로 저장
  r := public.edu_admin_save_admission('program', null, jsonb_build_object('university_id', u, 'admission_year', 2028,
    'campus', '서울', 'unit', '경영학과', 'round', 'susi', 'program_type', 'school_record', 'program_name', '학생부교과',
    'doc_stage', 'guideline', 'source_id', s, 'quota', null, 'essay_date', null), null);
  p := (r->>'id')::uuid; insert into ids values ('p', p);
  assert r->'record'->>'state' = 'draft' and r->'record'->'quota' = 'null'::jsonb, '미확인 값은 null';
  begin perform public.edu_admin_save_admission('program', null, jsonb_build_object('university_id', u, 'admission_year', 2028,
      'campus', '서울', 'unit', '경영학과', 'round', 'susi', 'program_type', 'school_record', 'program_name', '학생부교과',
      'doc_stage', 'guideline', 'source_id', s), null);
    raise exception 'FAIL: 같은 전형 중복';
  exception when unique_violation then null; end;
  -- 시행계획은 별도 행 허용
  r := public.edu_admin_save_admission('program', null, jsonb_build_object('university_id', u, 'admission_year', 2028,
    'campus', '서울', 'unit', '경영학과', 'round', 'susi', 'program_type', 'school_record', 'program_name', '학생부교과',
    'doc_stage', 'plan', 'source_id', s, 'quota', 30), null);
  p2 := (r->>'id')::uuid; insert into ids values ('p2', p2);
  begin perform public.edu_admin_save_admission('program', null, jsonb_build_object('university_id', u, 'admission_year', 2028,
      'unit', 'x', 'round', 'susi', 'program_type', 'school_record', 'program_name', 'x', 'doc_stage', 'plan',
      'source_id', s, 'quota', 'abc'), null);
    raise exception 'FAIL: 숫자 아닌 모집인원';
  exception when invalid_parameter_value then null; end;

  -- 변경 전후
  r := public.edu_admin_save_admission('change', null, jsonb_build_object('program_id', p, 'field', '수능최저',
    'before_value', '2개 합 6', 'after_value', '2개 합 7', 'source_id', s, 'announced_on', '2027-05-31'), null);
  c := (r->>'id')::uuid; insert into ids values ('c', c);
  begin perform public.edu_admin_save_admission('change', null, jsonb_build_object('program_id', p, 'field', 'x',
      'source_id', s), null);
    raise exception 'FAIL: 전후 값 모두 없음';
  exception when check_violation then null; end;

  -- 수정: 버전 확인
  r := public.edu_admin_save_admission('program', p, jsonb_build_object('university_id', u, 'admission_year', 2028,
    'campus', '서울', 'unit', '경영학과', 'round', 'susi', 'program_type', 'school_record', 'program_name', '학생부교과',
    'doc_stage', 'guideline', 'source_id', s, 'quota', 25, 'csat_minimum', '2개 합 7'), 1);
  assert (r->'record'->>'version')::int = 2 and (r->'record'->>'quota')::int = 25, '전형 수정';
  begin perform public.edu_admin_save_admission('program', p, jsonb_build_object('university_id', u, 'admission_year', 2028,
      'unit', '경영학과', 'round', 'susi', 'program_type', 'school_record', 'program_name', '학생부교과',
      'doc_stage', 'guideline', 'source_id', s), 1);
    raise exception 'FAIL: 오래된 버전';
  exception when serialization_failure then null; end;

  -- 게시
  r := public.edu_admin_admission_action('program', p, 'publish', 2);
  assert r->'record'->>'state' = 'published', '전형 게시';
  begin perform public.edu_admin_admission_action('university', u, 'delete', 1); raise exception 'FAIL: 사용 중 대학 삭제';
  exception when foreign_key_violation then null; end;
end $$;
reset role;

-- 공개 조회: 익명은 게시된 전형만, 상태·버전 비공개
set role anon;
do $$
declare r jsonb;
begin
  r := public.edu_public_list_programs('{"admission_year":2028}', 10, 0);
  assert jsonb_array_length(r->'records') = 1 and not (r->'records'->0 ? 'state') and not (r->'records'->0 ? 'version'), '공개 전형 1건';
  assert r->'records'->0->>'university' = '테스트대학교' and jsonb_array_length(r->'records'->0->'changes') = 1
     and r->'records'->0->'source'->>'source_url' like 'https://%', '출처·변경 포함';
  r := public.edu_public_list_programs('{"query":"경영"}', 10, 0);
  assert jsonb_array_length(r->'records') = 1, '검색';
  r := public.edu_public_list_programs('{"admission_year":2029}', 10, 0);
  assert jsonb_array_length(r->'records') = 0, '다른 학년도';
  begin perform public.edu_public_list_programs('{"admission_year":"x"}', 10, 0); raise exception 'FAIL: 잘못된 필터';
  exception when invalid_parameter_value then null; end;
  r := public.edu_public_list_universities(null, 10, 0);
  assert jsonb_array_length(r->'records') = 1, '공개 대학';
end $$;
reset role;

-- 휴지통·복원·중복 복원
set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$
declare r jsonb; p uuid := (select id from ids where k = 'p'); u uuid := (select id from ids where k = 'u');
        s uuid := (select id from ids where k = 's');
begin
  r := public.edu_admin_admission_action('program', p, 'trash', 3);
  assert r->'record'->>'state' = 'trashed', '휴지통';
  r := public.edu_admin_save_admission('program', null, jsonb_build_object('university_id', u, 'admission_year', 2028,
    'campus', '서울', 'unit', '경영학과', 'round', 'susi', 'program_type', 'school_record', 'program_name', '학생부교과',
    'doc_stage', 'guideline', 'source_id', s), null);
  begin perform public.edu_admin_admission_action('program', p, 'restore', 4); raise exception 'FAIL: 중복 복원';
  exception when unique_violation then null; end;
  r := public.edu_admin_list_admissions('program', '{"state":"trashed"}', 10, 0);
  assert jsonb_array_length(r->'records') = 1, '휴지통 목록';
end $$;
reset role;
set role anon;
do $$ begin
  assert jsonb_array_length(public.edu_public_list_programs('{}', 10, 0)->'records') = 0, '휴지통은 비공개';
end $$;
reset role;

-- 3. 브리핑 -------------------------------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$
declare r jsonb; b uuid;
begin
  begin perform public.edu_admin_save_briefing(null, '{"week_start":"2027-01-05","title":"t","body":"b"}', null);
    raise exception 'FAIL: 화요일';
  exception when check_violation then null; end;
  begin perform public.edu_admin_save_briefing(null, '{"week_start":"2026-11-30","title":"t","body":"b"}', null);
    raise exception 'FAIL: 같은 주 중복';
  exception when unique_violation then null; end;
  begin perform public.edu_admin_save_briefing(null,
      '{"week_start":"2027-01-04","title":"t","body":"b","source_links":[{"title":"x","url":"http://a"}]}', null);
    raise exception 'FAIL: http 출처';
  exception when check_violation then null; end;
  r := public.edu_admin_save_briefing(null, '{"week_start":"2027-01-04","title":"2028 수시 변경","body":"고려대 최저 변경",
    "source_links":[{"title":"모집요강","url":"https://a.test.invalid"}],"admission_year":2028,"universities":["고려대학교"]}', null);
  b := (r->'record'->>'id')::uuid; insert into ids values ('b', b);
  assert (r->'record'->>'published')::boolean = false and r->'record'->>'origin' = 'admin', '초안 저장';
  r := public.edu_admin_briefing_action(b, 'publish', 1);
  assert (r->'record'->>'published')::boolean, '브리핑 게시';
  r := public.edu_admin_list_briefings('published', 10, 0);
  assert jsonb_array_length(r->'records') = 2, '게시 목록(기존 포함)';
  r := public.edu_admin_list_briefings('draft', 10, 0);
  assert jsonb_array_length(r->'records') = 1 and r->'records'->0->>'title' = '기존 비공개 브리핑', '초안 목록';
end $$;
reset role;
set role anon;
do $$
declare r jsonb; n int;
begin
  -- 기존 app.js 직접 조회 방식 그대로
  select count(*) into n from public.edu_briefings where published;
  assert n = 2, '기존 직접 조회';
  r := public.edu_public_search_briefings('최저', 2028, '고려대학교', 10, 0);
  assert jsonb_array_length(r->'records') = 1, '브리핑 검색';
  r := public.edu_public_search_briefings(null, null, null, 10, 0);
  assert jsonb_array_length(r->'records') = 2 and r->'records'->0->>'week_start' = '2027-01-04', '최신순';
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$
declare r jsonb; b uuid := (select id from ids where k = 'b');
begin
  r := public.edu_admin_briefing_action(b, 'trash', 2);
  assert not (r->'record'->>'published')::boolean and r->'record'->>'trashed_at' is not null, '휴지통 비공개';
  begin perform public.edu_admin_save_briefing(b, '{"week_start":"2027-01-04","title":"t","body":"b"}', 3);
    raise exception 'FAIL: 휴지통 수정';
  exception when invalid_parameter_value then null; end;
  r := public.edu_admin_briefing_action(b, 'restore', 3);
  assert r->'record'->>'trashed_at' is null and not (r->'record'->>'published')::boolean, '복원은 초안';
end $$;
reset role;

-- 자동화 등록(service_role): 생성·그대로·갱신·잠금
set role service_role;
do $$
declare r jsonb;
begin
  r := public.edu_ingest_briefing_draft('{"week_start":"2027-01-11","title":"자동 브리핑","body":"초안","admission_year":2028}');
  assert r->>'status' = 'created', '자동 생성';
  r := public.edu_ingest_briefing_draft('{"week_start":"2027-01-11","title":"자동 브리핑","body":"초안","admission_year":2028}');
  assert r->>'status' = 'unchanged', '재실행은 그대로';
  r := public.edu_ingest_briefing_draft('{"week_start":"2027-01-11","title":"자동 브리핑","body":"수정본","admission_year":2028}');
  assert r->>'status' = 'updated', '자동 초안 갱신';
  r := public.edu_ingest_briefing_draft('{"week_start":"2027-01-04","title":"덮어쓰기","body":"x"}');
  assert r->>'status' = 'locked', '원장 브리핑 잠금';
  r := public.edu_ingest_briefing_draft('{"week_start":"2026-11-30","title":"덮어쓰기","body":"x"}');
  assert r->>'status' = 'locked', '게시 브리핑 잠금';
end $$;
reset role;
do $$ begin
  assert (select published from public.edu_briefings where week_start = '2027-01-11') = false
     and (select origin from public.edu_briefings where week_start = '2027-01-11') = 'automation', '자동은 항상 초안';
  assert (select title from public.edu_briefings where week_start = '2026-11-30') = '기존 게시 브리핑', '덮어쓰지 않음';
end $$;

-- 4. 목표 대학: 본인만, 순위 중복 차단 ---------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
insert into public.edu_target_universities(admission_year, priority, university, department, program_type)
  values (2028, 1, '테스트대학교', '경영학과', 'school_record'), (2028, null, '관심대학교', null, null);
do $$ begin
  begin insert into public.edu_target_universities(admission_year, priority, university) values (2028, 1, '다른대');
    raise exception 'FAIL: 1순위 중복';
  exception when unique_violation then null; end;
  begin insert into public.edu_target_universities(admission_year, priority, university) values (2028, 4, '다른대');
    raise exception 'FAIL: 4순위';
  exception when check_violation then null; end;
  begin insert into public.edu_target_universities(user_id, admission_year, university)
      values ('22222222-2222-2222-2222-222222222222', 2028, '남의 기록');
    raise exception 'FAIL: 남의 user_id';
  exception when insufficient_privilege then null; end;
end $$;
set request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
insert into public.edu_target_universities(admission_year, priority, university) values (2028, 1, 'B대학교');
do $$
declare n int;
begin
  select count(*) into n from public.edu_target_universities; assert n = 1, 'B 는 자기 것만';
  update public.edu_target_universities set note = 'x' where university = '테스트대학교';
  get diagnostics n = row_count; assert n = 0, 'B 가 A 수정 불가';
  delete from public.edu_target_universities where university = '관심대학교';
  get diagnostics n = row_count; assert n = 0, 'B 가 A 삭제 불가';
end $$;
reset role;
set role anon;
do $$ begin
  begin perform 1 from public.edu_target_universities; raise exception 'FAIL: 익명 조회';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- 회원 탈퇴: 목표 대학도 삭제, 남의 기록·입시 DB 유지
select set_config('request.jwt.claims', jsonb_build_object('sub','11111111-1111-1111-1111-111111111111', 'role','authenticated',
   'session_id','11111111-1111-1111-1111-111111111111', 'amr',jsonb_build_array(jsonb_build_object('method','password',
   'timestamp',floor(extract(epoch from statement_timestamp())))))::text,false);
set role authenticated;
do $$ declare r jsonb; begin
  r := public.delete_my_account('탈퇴');
  assert r->>'status' = 'deleted', '탈퇴';
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.edu_target_universities where user_id = '11111111-1111-1111-1111-111111111111') = 0, 'A 목표 삭제';
  assert (select count(*) from public.edu_target_universities where user_id = '22222222-2222-2222-2222-222222222222') = 1, 'B 유지';
  assert (select count(*) from public.edu_admission_programs) = 2 + 1 - 0, '입시 DB 유지';
end $$;

-- 5. MBTI ---------------------------------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$
declare r jsonb; t uuid; o uuid; g uuid;
begin
  r := public.edu_admin_import_mbti(jsonb_build_array(
    jsonb_build_object('kind','type','slug','INTJ','title','INTJ 학습법','content',jsonb_build_object('title','INTJ','overview',jsonb_build_array()),
                       'source','cheongla','source_ref','cheongla:guides:INTJ'),
    jsonb_build_object('kind','operation','slug','INTJ','title','INTJ 운영','content',jsonb_build_object('sections','[]'::jsonb),
                       'audience','public','source','cheongla','source_ref','cheongla:operation_references:INTJ'),
    jsonb_build_object('kind','group','slug','groups-1','title','그룹','content',jsonb_build_object('format','text','body','본문'),
                       'audience','public','source','cheongla','source_ref','cheongla:learning_articles:g1')));
  assert (r->>'imported')::int = 3, '가져오기 3건';
  r := public.edu_admin_import_mbti(jsonb_build_array(
    jsonb_build_object('kind','type','slug','INTJ','title','다시','content','{}'::jsonb,'source','cheongla','source_ref','cheongla:guides:INTJ'),
    jsonb_build_object('kind','type','slug','INTJ','title','청재본','content','{}'::jsonb,'source','cheongjae','source_ref','cheongjae:INTJ')));
  assert (r->>'skipped')::int = 1 and (r->>'conflict')::int = 1 and (r->>'imported')::int = 0, '재가져오기·충돌';
  begin perform public.edu_admin_import_mbti(jsonb_build_array(
      jsonb_build_object('kind','type','slug','XXXX','title','x','content','{}'::jsonb,'source','cheongla','source_ref','bad')));
    raise exception 'FAIL: 잘못된 유형';
  exception when check_violation then null; end;
  assert jsonb_array_length(public.edu_admin_list_mbti('draft', null, 50, 0)->'records') = 3, '실패한 가져오기는 전부 취소';
  begin perform public.edu_admin_import_mbti(jsonb_build_array(
      jsonb_build_object('kind','type','slug','ENFP','title','x','content','{}'::jsonb,'source','edu','source_ref','x')));
    raise exception 'FAIL: 출처 edu 가져오기';
  exception when invalid_parameter_value then null; end;

  r := public.edu_admin_list_mbti('draft', null, 50, 0)->'records';
  select (x->>'id')::uuid into t from jsonb_array_elements(r) x where x->>'kind' = 'type';
  select (x->>'id')::uuid into o from jsonb_array_elements(r) x where x->>'kind' = 'operation' and x->>'audience' = 'admin';
  select (x->>'id')::uuid into g from jsonb_array_elements(r) x where x->>'kind' = 'group';
  assert t is not null and o is not null and g is not null, '가져오기는 초안, 운영 자료는 원장 전용';
  insert into ids values ('t', t), ('o', o), ('g', g);
  r := public.edu_admin_mbti_action(t, 'publish', 1);
  r := public.edu_admin_mbti_action(o, 'publish', 1);
  r := public.edu_admin_mbti_action(g, 'publish', 1);
  -- 수정하면 초안으로, 이력 남음
  r := public.edu_admin_save_mbti(t, jsonb_build_object('kind','type','slug','INTJ','title','INTJ 학습법(수정)',
    'content',jsonb_build_object('title','INTJ'),'audience','members'), 2);
  assert r->'record'->>'state' = 'draft' and (r->'record'->>'version')::int = 3, 'MBTI 수정';
  begin perform public.edu_admin_save_mbti(t, jsonb_build_object('kind','type','slug','INTJ','title','x','content','{}'::jsonb), 2);
    raise exception 'FAIL: 오래된 버전';
  exception when serialization_failure then null; end;
  begin perform public.edu_admin_save_mbti(null, jsonb_build_object('kind','type','slug','INTJ','title','x','content','{}'::jsonb), null);
    raise exception 'FAIL: 유형 중복';
  exception when unique_violation then null; end;
  begin perform public.edu_admin_save_mbti(null, jsonb_build_object('kind','type','slug','ENFP','title','x','content','"문자"'::jsonb), null);
    raise exception 'FAIL: 객체 아닌 content';
  exception when check_violation then null; end;
  r := public.edu_admin_mbti_action(t, 'publish', 3);
  r := public.edu_admin_mbti_history(t, 10);
  assert jsonb_array_length(r->'records') = 4 and r->'records'->0->>'action' = 'publish', '이력 4건';
end $$;
reset role;

-- 공개 조회: 익명은 public 만, 회원은 members 까지, 운영 자료는 아무도
set role anon;
reset request.jwt.claims;
do $$
declare r jsonb;
begin
  r := public.edu_public_list_mbti(null);
  assert jsonb_array_length(r->'records') = 1 and r->'records'->0->>'kind' = 'group', '익명은 공개 그룹만';
  begin perform public.edu_public_get_mbti('type', 'INTJ'); raise exception 'FAIL: 익명 회원 전용 조회';
  exception when no_data_found then null; end;
  begin perform public.edu_public_get_mbti('operation', 'INTJ'); raise exception 'FAIL: 운영 자료 공개';
  exception when no_data_found then null; end;
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
do $$
declare r jsonb;
begin
  r := public.edu_public_list_mbti(null);
  assert jsonb_array_length(r->'records') = 2, '회원은 그룹·유형';
  r := public.edu_public_get_mbti('type', 'INTJ');
  assert r->'record'->>'title' = 'INTJ 학습법(수정)' and not (r->'record' ? 'version'), '회원 유형 조회';
  begin perform public.edu_public_get_mbti('operation', 'INTJ'); raise exception 'FAIL: 회원 운영 자료';
  exception when no_data_found then null; end;
end $$;
reset role;

-- 휴지통·복원·영구삭제
set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$
declare r jsonb; g uuid := (select id from ids where k = 'g');
begin
  begin perform public.edu_admin_mbti_action(g, 'purge', 2); raise exception 'FAIL: 게시 중 영구삭제';
  exception when invalid_parameter_value then null; end;
  r := public.edu_admin_mbti_action(g, 'trash', 2);
  r := public.edu_admin_mbti_action(g, 'restore', 3);
  assert r->'record'->>'state' = 'draft', '복원은 초안';
  r := public.edu_admin_mbti_action(g, 'trash', 4);
  r := public.edu_admin_mbti_action(g, 'purge', 5);
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.edu_mbti_contents where id = (select id from ids where k = 'g')) = 0
     and (select count(*) from public.edu_mbti_content_history where content_id = (select id from ids where k = 'g')) = 0, '영구삭제';
end $$;

select 'OK: 출시 준비 서버(입시 DB·브리핑·목표 대학·MBTI) 테스트 통과';
