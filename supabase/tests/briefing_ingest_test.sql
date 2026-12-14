-- 주간 브리핑 자동화 수신 검증 (테스트 DB 전용). 실패하면 예외로 멈춘다.
-- 가상 계정: 원장 M, 회원 A
\set ON_ERROR_STOP on
insert into auth.users(id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.invalid'),
  ('99999999-9999-9999-9999-999999999999', 'm@test.invalid');
insert into public.edu_admins(user_id) values ('99999999-9999-9999-9999-999999999999');
-- 원장이 이미 게시한 브리핑(자동화가 덮어쓰면 안 됨)
insert into public.edu_briefings(week_start, title, body, published) values ('2027-01-11', '원장 게시본', '원문', true);

-- 1. 회원·익명은 수신 RPC·기록 접근 불가 ---------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","session_id":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$ begin
  begin perform public.edu_ingest_briefing('req-member-1', '{}'); raise exception 'FAIL: 회원 자동화 수신';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_admin_ingest_briefing('req-member-1', '{}'); raise exception 'FAIL: 회원 수동 수신';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_admin_list_ingest_log(10, 0); raise exception 'FAIL: 회원 기록 조회';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.edu_briefing_ingest_log; raise exception 'FAIL: 기록 직접 조회';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_briefing_ingest_run('req-member-1', '{}', 'manual'); raise exception 'FAIL: 내부 함수 호출';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set role anon;
reset request.jwt.claims;
do $$ begin
  begin perform public.edu_ingest_briefing('req-anon-01', '{}'); raise exception 'FAIL: 익명 수신';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- 2. 자동화(service_role) 경로 ---------------------------------------------------------
set role service_role;
do $$
declare r jsonb; p jsonb := '{"week_start":"2027-01-04","title":"2028 주간 브리핑","body":"본문","admission_year":2028,
  "universities":["합성대학교"],"source_links":[{"title":"시행계획","url":"https://kcue.test.invalid/a","publisher":"kcue",
  "announced_on":"2026-12-30","verified_at":"2027-01-03T09:00:00+09:00","change_type":"changed","note":"모집인원 변경"}]}';
begin
  -- 신규 → 비공개 초안
  r := public.edu_ingest_briefing('wk-2027-01-04-a', p);
  if r->>'status' <> 'created' or (r->>'replayed')::boolean or (r->>'attempts')::int <> 1 then raise exception 'FAIL: 생성 %', r; end if;
  -- 같은 요청 재전송 → 이전 결과, 중복 없음
  r := public.edu_ingest_briefing('wk-2027-01-04-a', p);
  if r->>'status' <> 'created' or not (r->>'replayed')::boolean then raise exception 'FAIL: 재전송 %', r; end if;
  -- 같은 request_id 에 다른 내용 → 거부
  r := public.edu_ingest_briefing('wk-2027-01-04-a', jsonb_set(p, '{body}', '"다른 본문"'));
  if r->>'code' <> 'request_id_reused' then raise exception 'FAIL: request_id 재사용 %', r; end if;
  -- 새 request_id 로 내용 변경 → 초안 갱신
  r := public.edu_ingest_briefing('wk-2027-01-04-b', jsonb_set(p, '{body}', '"수정 본문"'));
  if r->>'status' <> 'updated' then raise exception 'FAIL: 갱신 %', r; end if;
  r := public.edu_ingest_briefing('wk-2027-01-04-c', jsonb_set(p, '{body}', '"수정 본문"'));
  if r->>'status' <> 'unchanged' then raise exception 'FAIL: 그대로 %', r; end if;
  -- 원장 게시본 → locked
  r := public.edu_ingest_briefing('wk-2027-01-11-a', jsonb_set(p, '{week_start}', '"2027-01-11"'));
  if r->>'status' <> 'locked' then raise exception 'FAIL: 잠금 %', r; end if;
  -- 형식 오류(화요일) → failed 기록, 브리핑 없음
  r := public.edu_ingest_briefing('wk-bad-0001', jsonb_set(p, '{week_start}', '"2027-01-19"'));
  if r->>'status' <> 'failed' or r->>'code' <> '23514' then raise exception 'FAIL: 형식 오류 %', r; end if;
  -- 실패 요청은 같은 내용으로 다시 시도 가능 (attempts 증가, 여전히 실패)
  r := public.edu_ingest_briefing('wk-bad-0001', jsonb_set(p, '{week_start}', '"2027-01-19"'));
  if r->>'status' <> 'failed' or (r->>'attempts')::int <> 2 or (r->>'replayed')::boolean then raise exception 'FAIL: 재시도 %', r; end if;
  -- 출처 선택 항목 형식 검사
  r := public.edu_ingest_briefing('wk-bad-0002', jsonb_set(p, '{source_links,0,change_type}', '"rumor"'));
  if r->>'code' <> '23514' then raise exception 'FAIL: change_type %', r; end if;
  r := public.edu_ingest_briefing('wk-bad-0003', jsonb_set(p, '{source_links,0,announced_on}', '"2027-13-40"'));
  if r->>'code' <> '22023' then raise exception 'FAIL: 발표일 %', r; end if;
  r := public.edu_ingest_briefing('wk-bad-0004', jsonb_set(p, '{source_links,0,secret}', '"x"'));
  if r->>'code' <> '23514' then raise exception 'FAIL: 모르는 키 %', r; end if;
  begin perform public.edu_ingest_briefing('short', p); raise exception 'FAIL: 짧은 request_id';
  exception when invalid_parameter_value then null; end;
end $$;
reset role;

-- 3. 저장 상태 확인 ------------------------------------------------------------------
do $$
declare b public.edu_briefings%rowtype; n int;
begin
  select * into b from public.edu_briefings where week_start = '2027-01-04';
  if b.published or b.origin <> 'automation' or b.body <> '수정 본문' or b.version <> 2 then raise exception 'FAIL: 초안 상태'; end if;
  if b.source_links->0->>'publisher' <> 'kcue' or b.source_links->0->>'announced_on' <> '2026-12-30' then raise exception 'FAIL: 출처 보존'; end if;
  select * into b from public.edu_briefings where week_start = '2027-01-11';
  if b.title <> '원장 게시본' or not b.published then raise exception 'FAIL: 원장 게시본 변경됨'; end if;
  if exists (select 1 from public.edu_briefings where week_start = '2027-01-19') then raise exception 'FAIL: 실패 요청이 저장됨'; end if;
  select count(*) into n from public.edu_briefing_ingest_log;
  if n <> 8 then raise exception 'FAIL: 기록 수 %', n; end if;
  if (select attempts from public.edu_briefing_ingest_log where request_id = 'wk-bad-0001') <> 2 then raise exception 'FAIL: 시도 횟수'; end if;
  if exists (select 1 from public.edu_briefing_ingest_log where request_id = 'wk-2027-01-04-a' and attempts <> 1) then
    raise exception 'FAIL: 재전송이 기록을 바꿈'; end if;
  -- 공개 검색에 초안이 보이지 않음
end $$;
set role anon;
do $$ begin
  if exists (select 1 from jsonb_array_elements(public.edu_public_search_briefings(null, null, null, 50, 0)->'records') x
             where x->>'week_start' = '2027-01-04') then raise exception 'FAIL: 초안 공개 노출'; end if;
end $$;
reset role;

-- 4. 원장 수동 경로와 기록 조회 ---------------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$
declare r jsonb;
begin
  r := public.edu_admin_ingest_briefing('manual-2027-01-25', '{"week_start":"2027-01-25","title":"수동 등록","body":"붙여 넣은 결과"}');
  if r->>'status' <> 'created' then raise exception 'FAIL: 수동 등록 %', r; end if;
  r := public.edu_admin_list_ingest_log(3, 0);
  if jsonb_array_length(r->'records') <> 3 or not (r->>'has_more')::boolean then raise exception 'FAIL: 기록 페이지 %', r; end if;
  if r->'records'->0->>'request_id' <> 'manual-2027-01-25' or r->'records'->0->>'channel' <> 'manual' then raise exception 'FAIL: 최근 기록 %', r; end if;
  if r::text like '%붙여 넣은 결과%' then raise exception 'FAIL: 기록에 본문 저장'; end if;
  -- 수동 등록분도 초안 → 원장 게시 경로로만 공개
  if exists (select 1 from jsonb_array_elements(public.edu_admin_list_briefings('published', 50, 0)->'records') x
             where x->>'week_start' = '2027-01-25') then raise exception 'FAIL: 수동 등록 자동 게시'; end if;
end $$;
reset role;
\echo 'OK: 브리핑 자동화 수신 (재전송·request_id 재사용·실패 재시도·잠금·수동 경로·권한)'
