-- 원장 공지(edu_notices) 검증 (테스트 DB 전용). 실패하면 예외로 멈춘다.
\set ON_ERROR_STOP on
insert into auth.users(id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.invalid'),
  ('99999999-9999-9999-9999-999999999999', 'm@test.invalid');
insert into public.edu_admins(user_id) values ('99999999-9999-9999-9999-999999999999');
create temp table ids(k text primary key, id uuid);
grant all on ids to public;

-- 1. 원장: 신규 초안, 범위, 게시·취소·수정·휴지통·복원 ----------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$
declare r jsonb; id1 uuid; v bigint;
begin
  r := public.edu_admin_save_notice(null, '  윈터 개강 안내  ', '12월 28일 개강합니다.', true, null);
  assert r->>'status' = 'ok' and r->'record'->>'state' = 'draft' and (r->'record'->>'version')::bigint = 1
     and r->'record'->>'title' = '윈터 개강 안내' and (r->'record'->>'is_pinned')::boolean
     and r->'record'->>'published_at' is null, '신규 초안';
  id1 := (r->'record'->>'id')::uuid; insert into ids values ('n1', id1);
  -- 신규에 version 을 보내면 거부
  begin perform public.edu_admin_save_notice(null, '제목', '본문', false, 1); raise exception 'FAIL: 신규 version';
  exception when invalid_parameter_value then null; end;
  -- 범위
  begin perform public.edu_admin_save_notice(null, '   ', '본문', false, null); raise exception 'FAIL: 빈 제목';
  exception when check_violation then null; end;
  begin perform public.edu_admin_save_notice(null, repeat('가', 121), '본문', false, null); raise exception 'FAIL: 제목 121자';
  exception when check_violation then null; end;
  perform public.edu_admin_save_notice(null, repeat('가', 120), repeat('나', 10000), false, null);  -- 경계 허용
  begin perform public.edu_admin_save_notice(null, '제목', repeat('나', 10001), false, null); raise exception 'FAIL: 본문 10001자';
  exception when check_violation then null; end;
  begin perform public.edu_admin_save_notice(null, '제목', E' \n ', false, null); raise exception 'FAIL: 공백 본문';
  exception when check_violation then null; end;
  begin perform public.edu_admin_save_notice(null, null, '본문', false, null); raise exception 'FAIL: null 제목';
  exception when check_violation then null; end;
  -- 사용자 입력은 문자열로만 저장
  r := public.edu_admin_save_notice(null, '<script>x</script>''); drop table public.edu_notices; --', '<b>본문</b>', false, null);
  assert r->'record'->>'title' like '<script>%', '입력 그대로 저장';
  insert into ids values ('evil', (r->'record'->>'id')::uuid);

  -- 게시
  r := public.edu_admin_notice_action(id1, 'publish', 1);
  assert r->'record'->>'state' = 'published' and (r->'record'->>'version')::bigint = 2
     and r->'record'->>'published_at' is not null, '게시';
  -- 같은 version 으로 다시 → 40001 (재시도·다른 기기)
  begin perform public.edu_admin_notice_action(id1, 'publish', 1); raise exception 'FAIL: 재시도';
  exception when serialization_failure then null; end;
  -- 잘못된 전환
  begin perform public.edu_admin_notice_action(id1, 'publish', 2); raise exception 'FAIL: 게시 중 게시';
  exception when invalid_parameter_value then if sqlerrm <> 'invalid_transition' then raise; end if; end;
  begin perform public.edu_admin_notice_action(id1, 'restore', 2); raise exception 'FAIL: 게시 중 복원';
  exception when invalid_parameter_value then null; end;
  begin perform public.edu_admin_notice_action(id1, 'delete', 2); raise exception 'FAIL: 잘못된 action';
  exception when invalid_parameter_value then null; end;
  begin perform public.edu_admin_notice_action(id1, 'unpublish', null); raise exception 'FAIL: version 없음';
  exception when invalid_parameter_value then null; end;
  begin perform public.edu_admin_notice_action(gen_random_uuid(), 'publish', 1); raise exception 'FAIL: 없는 공지';
  exception when no_data_found then null; end;
  -- 게시 중 수정·저장 → 초안
  r := public.edu_admin_save_notice(id1, '윈터 개강 안내(수정)', '12월 28일 개강합니다. 시간표 첨부 예정.', true, 2);
  assert r->'record'->>'state' = 'draft' and r->'record'->>'published_at' is null and (r->'record'->>'version')::bigint = 3,
    '게시 중 수정 → 초안';
  -- version 충돌 저장은 덮어쓰지 않음
  begin perform public.edu_admin_save_notice(id1, '다른 기기', '다른 본문', false, 2); raise exception 'FAIL: 저장 충돌';
  exception when serialization_failure then null; end;
  begin perform public.edu_admin_save_notice(id1, '버전 없음', '본문', false, null); raise exception 'FAIL: 기존 저장 version 없음';
  exception when invalid_parameter_value then null; end;
  begin perform public.edu_admin_save_notice(gen_random_uuid(), '제목', '본문', false, 1); raise exception 'FAIL: 없는 공지 저장';
  exception when no_data_found then null; end;
  -- 다시 게시 → 게시 취소 → 초안
  perform public.edu_admin_notice_action(id1, 'publish', 3);
  r := public.edu_admin_notice_action(id1, 'unpublish', 4);
  assert r->'record'->>'state' = 'draft' and r->'record'->>'published_at' is null and (r->'record'->>'version')::bigint = 5, '게시 취소';
  -- 게시 → 휴지통 → 수정 불가 → 복원은 초안
  perform public.edu_admin_notice_action(id1, 'publish', 5);
  r := public.edu_admin_notice_action(id1, 'trash', 6);
  assert r->'record'->>'state' = 'trashed' and r->'record'->>'published_at' is null, '게시 중 휴지통';
  begin perform public.edu_admin_save_notice(id1, '휴지통 수정', '본문', false, 7); raise exception 'FAIL: 휴지통 수정';
  exception when invalid_parameter_value then if sqlerrm <> 'notice_trashed' then raise; end if; end;
  begin perform public.edu_admin_notice_action(id1, 'publish', 7); raise exception 'FAIL: 휴지통 게시';
  exception when invalid_parameter_value then null; end;
  r := public.edu_admin_notice_action(id1, 'restore', 7);
  assert r->'record'->>'state' = 'draft' and (r->'record'->>'version')::bigint = 8, '복원은 초안 (자동 재게시 없음)';
  -- 초안 → 휴지통도 가능
  r := public.edu_admin_notice_action(id1, 'trash', 8);
  r := public.edu_admin_notice_action(id1, 'restore', 9);
  assert r->'record'->>'state' = 'draft', '초안 휴지통·복원';
  begin perform public.edu_admin_list_notices('all', 20, 0); raise exception 'FAIL: 잘못된 state';
  exception when invalid_parameter_value then null; end;
end $$;

-- 2. 공개 목록: 고정 우선 → 게시 시각 → id, 페이지, 공개 응답 칸 -------------------------
reset role;
-- 정렬 확인용 게시 공지 25건 (원장 RPC 로 만들고, 게시 시각은 소유자 권한으로 조정)
set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$
declare r jsonb; i int;
begin
  for i in 1..25 loop
    r := public.edu_admin_save_notice(null, format('공지 %s', i), format('본문 %s', i), i in (3, 7), null);
    perform public.edu_admin_notice_action((r->'record'->>'id')::uuid, 'publish', 1);
  end loop;
end $$;
reset role;
update public.edu_notices set published_at = timestamptz '2026-12-01' + (substring(title from '\d+')::int * interval '1 hour'),
  updated_at = timestamptz '2026-12-01' + (substring(title from '\d+')::int * interval '1 hour')
  where title ~ '^공지 \d+$';
set role anon;
set request.jwt.claims = '{"role":"anon"}';
do $$
declare r jsonb; titles text[];
begin
  r := public.edu_public_list_notices(100, -3);
  assert jsonb_array_length(r->'records') = 20 and (r->>'has_more')::boolean, '공개 1쪽 20건 (최대 20, offset 음수 → 0)';
  select array_agg(x->>'title' order by n) into titles from jsonb_array_elements(r->'records') with ordinality a(x, n);
  assert titles[1:4] = array['공지 7', '공지 3', '공지 25', '공지 24'], '고정 우선 → 게시 시각 내림차순';
  assert (select bool_and(not (x ? 'state') and not (x ? 'version') and not (x ? 'created_at')
                          and x ?& array['id','title','body','is_pinned','published_at','updated_at'])
          from jsonb_array_elements(r->'records') x), '공개 응답 칸';
  r := public.edu_public_list_notices(20, 20);
  assert jsonb_array_length(r->'records') = 5 and not (r->>'has_more')::boolean, '공개 2쪽';
  assert position('윈터 개강' in public.edu_public_list_notices(20, 0)::text) = 0
     and position('script' in public.edu_public_list_notices(20, 0)::text) = 0, '초안·휴지통 비공개';
  -- 익명: 관리 RPC·테이블 차단
  begin perform public.edu_admin_list_notices('draft', 20, 0); raise exception 'FAIL: 익명 목록';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_admin_save_notice(null, '익명', '본문', false, null); raise exception 'FAIL: 익명 저장';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.edu_notices; raise exception 'FAIL: 익명 테이블';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- 3. 일반 회원·관리자 위조 차단 -------------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","email":"m@test.invalid","user_metadata":{"role":"admin","is_admin":true},"app_metadata":{"role":"admin"}}';
do $$
declare id1 uuid := (select id from ids where k = 'n1');
begin
  assert jsonb_array_length(public.edu_public_list_notices(20, 0)->'records') = 20, '일반 회원 공개 조회';
  begin perform public.edu_admin_list_notices('draft', 20, 0); raise exception 'FAIL: 일반 회원 목록';
  exception when insufficient_privilege then if sqlerrm <> 'admin_required' then raise; end if; end;
  begin perform public.edu_admin_save_notice(id1, '위조', '본문', false, 9); raise exception 'FAIL: 일반 회원 저장';
  exception when insufficient_privilege then null; end;
  begin perform public.edu_admin_notice_action(id1, 'publish', 10); raise exception 'FAIL: 일반 회원 게시';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.edu_notices; raise exception 'FAIL: 테이블 조회';
  exception when insufficient_privilege then null; end;
  begin update public.edu_notices set state = 'published'; raise exception 'FAIL: 테이블 수정';
  exception when insufficient_privilege then null; end;
  begin insert into public.edu_notices(title, body, state) values ('직접', '본문', 'published'); raise exception 'FAIL: 테이블 추가';
  exception when insufficient_privilege then null; end;
  begin insert into public.edu_admins(user_id) values (auth.uid()); raise exception 'FAIL: 관리자 자기 등록';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- 4. 원장 목록: 상태별, updated_at 내림차순 → id, 페이지 --------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$
declare r jsonb;
begin
  r := public.edu_admin_list_notices('published', 20, 0);
  assert jsonb_array_length(r->'records') = 20 and (r->>'has_more')::boolean
     and r->'records'->0->>'title' = '공지 25' and r->'records'->0 ? 'version' and r->'records'->0->>'state' = 'published',
    '원장 게시 목록';
  r := public.edu_admin_list_notices('draft', 20, 0);
  assert jsonb_array_length(r->'records') = 3, '원장 초안 목록 (개강·경계·입력 그대로)';
  assert jsonb_array_length(public.edu_admin_list_notices('trashed', 20, 0)->'records') = 0, '휴지통 비어 있음';
end $$;
reset role;
-- 기존 기능 영향 없음
do $$ begin
  assert (select count(*) from public.edu_notices) = 28, '공지 수';
  assert to_regclass('public.edu_notices') is not null and (select count(*) from public.edu_briefings) = 0, '브리핑 테이블 그대로';
end $$;

-- 5. 원자성: 상태 변경 도중 실패하면 그대로 ---------------------------------------------
create function pg_temp.fail_notice() returns trigger language plpgsql as $$ begin raise exception 'forced failure'; end $$;
create trigger t_fail after update on public.edu_notices for each row execute function pg_temp.fail_notice();
set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$
declare id1 uuid := (select id from ids where k = 'n1');
begin
  begin perform public.edu_admin_notice_action(id1, 'publish', 10); raise exception 'FAIL: 강제 실패 없음';
  exception when raise_exception then if sqlerrm <> 'forced failure' then raise; end if; end;
end $$;
reset role;
drop trigger t_fail on public.edu_notices;
do $$ begin
  assert (select state from public.edu_notices n join ids using (id) where k = 'n1') = 'draft'
     and (select version from public.edu_notices n join ids using (id) where k = 'n1') = 10, '실패 시 그대로';
end $$;
-- 6. 휴지통 영구 삭제·비우기 (휴지통에 있는 공지만) -------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
do $$
declare r jsonb; a uuid; b uuid; c uuid; va bigint;
begin
  a := (public.edu_admin_save_notice(null, '지울 공지1', '본문', false, null)->'record'->>'id')::uuid;
  b := (public.edu_admin_save_notice(null, '지울 공지2', '본문', false, null)->'record'->>'id')::uuid;
  c := (public.edu_admin_save_notice(null, '남길 초안', '본문', false, null)->'record'->>'id')::uuid;
  insert into ids values ('pa', a), ('pc', c);
  -- 초안은 바로 못 지움
  begin perform public.edu_admin_delete_notice(c, 1); raise exception 'FAIL: 초안 삭제';
  exception when invalid_parameter_value then null; end;
  va := (public.edu_admin_notice_action(a, 'trash', 1)->'record'->>'version')::bigint;
  perform public.edu_admin_notice_action(b, 'trash', 1);
  begin perform public.edu_admin_delete_notice(a, va - 1); raise exception 'FAIL: 버전 충돌';
  exception when serialization_failure then null; end;
  r := public.edu_admin_delete_notice(a, va);
  assert r->>'status' = 'ok' and (r->>'deleted')::int = 1, '영구 삭제';
  r := public.edu_admin_empty_notice_trash();
  assert r->>'status' = 'ok' and (r->>'deleted')::int >= 1, '휴지통 비우기';
end $$;
reset role;
do $$ begin
  assert not exists (select 1 from public.edu_notices where state = 'trashed'), '휴지통 비움';
  assert not exists (select 1 from public.edu_notices n join ids using (id) where k = 'pa'), '영구 삭제됨';
  assert exists (select 1 from public.edu_notices n join ids using (id) where k = 'pc'), '초안은 남음';
  assert not has_function_privilege('anon', 'public.edu_admin_empty_notice_trash()', 'execute'), 'anon 차단';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","session_id":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
do $$ begin
  begin perform public.edu_admin_empty_notice_trash(); raise exception 'FAIL: 회원 비우기';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select 'notices test: PASS';
