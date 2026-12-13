-- ICHEONG ONE ID 자동 로그인(SSO): 코드 발급·교환·묶음 등록·기기 로그아웃 검증 (테스트 DB 전용)
\set ON_ERROR_STOP on
insert into auth.users(id, email, email_confirmed_at, is_anonymous) values
  ('99999999-9999-9999-9999-999999999999', 'm@test.invalid', now(), false),   -- 원장
  ('11111111-1111-1111-1111-111111111111', 'a@test.invalid', now(), false),   -- 비활성 홈 관리자
  ('22222222-2222-2222-2222-222222222222', 's@test.invalid', now(), false);   -- 학생
insert into auth.sessions(id, user_id) values
  ('99999999-0000-0000-0000-0000000000a1', '99999999-9999-9999-9999-999999999999'),  -- 이청닷컴 (기기 A)
  ('99999999-0000-0000-0000-0000000000b1', '99999999-9999-9999-9999-999999999999'),  -- 이청닷컴 (기기 B)
  ('11111111-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111'),
  ('22222222-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222');
create table public.home_admins(user_id uuid primary key, display_name text not null default '원장', active boolean not null default true);
insert into public.home_admins values ('99999999-9999-9999-9999-999999999999', '이청재 원장', true),
  ('11111111-1111-1111-1111-111111111111', '비활성', false);
insert into public.edu_admins(user_id) values ('99999999-9999-9999-9999-999999999999');

-- PKCE: verifier → challenge = base64url(sha256(verifier))
create function pg_temp.challenge(v text) returns text language sql as
  $$ select rtrim(translate(encode(sha256(convert_to(v, 'UTF8')), 'base64'), '+/', '-_'), '=') $$;
create function pg_temp.as_user(sub text, sid text) returns void language sql as
  $$ select set_config('request.jwt.claims', json_build_object('sub', sub, 'role', 'authenticated', 'session_id', sid, 'iat', 1797000000)::text, false) $$;
create table pg_temp.codes(name text primary key, code text);
grant all on pg_temp.codes to authenticated, service_role;
\set V1 'verifier-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
\set EDU '''https://logincj74-bit.github.io/icheong-edu/sso.html'''

-- RPC 노출: 익명은 발급·묶음·로그아웃 불가, 앱은 표·교환 함수 접근 불가
set role anon;
do $$ begin
  begin perform public.icheong_sso_issue('edu', 'x', 'y'); assert false, '익명 발급';
  exception when insufficient_privilege then null; end;
end $$;
set role authenticated;
select pg_temp.as_user('99999999-9999-9999-9999-999999999999', '99999999-0000-0000-0000-0000000000a1') \gset
do $$ begin
  begin perform * from public.icheong_sso_codes; assert false, '표 직접 조회';
  exception when insufficient_privilege then null; end;
  begin perform public.icheong_sso_redeem_service('{}'); assert false, '앱이 교환 함수 호출';
  exception when insufficient_privilege then null; end;
end $$;

-- 발급: 원장 기기 A
do $$
declare r jsonb;
begin
  r := public.icheong_sso_issue('edu', 'https://logincj74-bit.github.io/icheong-edu/sso.html', pg_temp.challenge('verifier-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'));
  assert r->>'code' ~ '^[0-9a-f]{64}$' and (r->>'expires_in')::int = 60, '발급 ' || r::text;
  insert into pg_temp.codes values ('a', r->>'code');
  r := public.icheong_sso_issue('trip', 'https://trip.icheong.com/sso.html', pg_temp.challenge('verifier-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'));
  insert into pg_temp.codes values ('trip', r->>'code');
  -- 정확한 주소만 허용 (와일드카드·다른 경로·다른 서비스 주소·http 거부)
  declare u text;
  begin
    foreach u in array array['https://logincj74-bit.github.io/icheong-edu/', 'https://logincj74-bit.github.io/icheong-edu/sso.html?x=1',
      'https://logincj74-bit.github.io/travel-app/sso.html', 'http://edu.icheong.com/sso.html', 'https://evil.example/sso.html'] loop
      begin perform public.icheong_sso_issue('edu', u, pg_temp.challenge('verifier-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')); assert false, '주소 ' || u;
      exception when sqlstate '22023' then null; end;
    end loop;
  end;
  begin perform public.icheong_sso_issue('home', 'https://icheong.com/', pg_temp.challenge('x' || repeat('a', 50))); assert false, '서비스';
  exception when sqlstate '22023' then null; end;
  begin perform public.icheong_sso_issue('edu', 'https://edu.icheong.com/sso.html', 'short'); assert false, 'challenge';
  exception when sqlstate '22023' then null; end;
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.icheong_sso_codes) = 2, '코드 2개';
  assert not exists (select 1 from public.icheong_sso_codes c join pg_temp.codes p on c.code_hash = p.code), '원본 코드 미저장';
end $$;

-- 비관리자·비활성 관리자·폐기 세션은 발급 불가
set role authenticated;
do $$ begin
  perform pg_temp.as_user('22222222-2222-2222-2222-222222222222', '22222222-0000-0000-0000-000000000001');
  begin perform public.icheong_sso_issue('edu', 'https://edu.icheong.com/sso.html', pg_temp.challenge(repeat('s', 43))); assert false, '학생';
  exception when sqlstate '42501' then null; end;
  perform pg_temp.as_user('11111111-1111-1111-1111-111111111111', '11111111-0000-0000-0000-000000000001');
  begin perform public.icheong_sso_issue('edu', 'https://edu.icheong.com/sso.html', pg_temp.challenge(repeat('s', 43))); assert false, '비활성';
  exception when sqlstate '42501' then null; end;
  perform pg_temp.as_user('99999999-9999-9999-9999-999999999999', '99999999-0000-0000-0000-0000000000ff');
  begin perform public.icheong_sso_issue('edu', 'https://edu.icheong.com/sso.html', pg_temp.challenge(repeat('s', 43))); assert false, '폐기 세션';
  exception when sqlstate '28000' then null; end;
end $$;

-- 교환 (service_role)
set role service_role;
do $$
declare
  a text := (select code from pg_temp.codes where name = 'a');
  t text := (select code from pg_temp.codes where name = 'trip');
  v text := 'verifier-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  r jsonb;
begin
  -- 다른 서비스용 코드 → 거부되고 코드도 소진
  r := public.icheong_sso_redeem_service(jsonb_build_object('code', t, 'client', 'edu', 'redirect_uri', 'https://logincj74-bit.github.io/icheong-edu/sso.html', 'code_verifier', v));
  assert r->>'reason' = 'mismatch', '다른 서비스 ' || r::text;
  r := public.icheong_sso_redeem_service(jsonb_build_object('code', t, 'client', 'trip', 'redirect_uri', 'https://trip.icheong.com/sso.html', 'code_verifier', v));
  assert r->>'reason' = 'used', '거부 후 재사용 ' || r::text;
  -- 형식 오류·없는 코드
  r := public.icheong_sso_redeem_service(jsonb_build_object('code', a, 'client', 'edu', 'redirect_uri', 'x', 'code_verifier', 'short'));
  assert r->>'reason' = 'bad_request', 'verifier 형식';
  r := public.icheong_sso_redeem_service(jsonb_build_object('code', repeat('0', 64), 'client', 'edu', 'redirect_uri', 'x', 'code_verifier', v));
  assert r->>'reason' = 'invalid_code', '없는 코드';
  -- 정상
  r := public.icheong_sso_redeem_service(jsonb_build_object('code', a, 'client', 'edu', 'redirect_uri', 'https://logincj74-bit.github.io/icheong-edu/sso.html', 'code_verifier', v));
  assert (r->>'ok')::boolean and r->>'email' = 'm@test.invalid', '교환 ' || r::text;
  insert into pg_temp.codes values ('a_id', r->>'code_id');
  -- 재사용
  r := public.icheong_sso_redeem_service(jsonb_build_object('code', a, 'client', 'edu', 'redirect_uri', 'https://logincj74-bit.github.io/icheong-edu/sso.html', 'code_verifier', v));
  assert r->>'reason' = 'used', '재사용 ' || r::text;
end $$;

-- 다른 브라우저(다른 verifier)·만료·발급 세션 폐기·권한 취소
reset role;
set role authenticated;
select pg_temp.as_user('99999999-9999-9999-9999-999999999999', '99999999-0000-0000-0000-0000000000a1') \gset
do $$
declare c text := pg_temp.challenge('verifier-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
begin
  insert into pg_temp.codes values ('pkce', public.icheong_sso_issue('edu', 'https://edu.icheong.com/sso.html', c)->>'code'),
    ('exp', public.icheong_sso_issue('edu', 'https://edu.icheong.com/sso.html', c)->>'code'),
    ('rev', public.icheong_sso_issue('edu', 'https://edu.icheong.com/sso.html', c)->>'code');
end $$;
select pg_temp.as_user('99999999-9999-9999-9999-999999999999', '99999999-0000-0000-0000-0000000000b1') \gset
do $$ begin
  insert into pg_temp.codes values ('perm', public.icheong_sso_issue('edu', 'https://edu.icheong.com/sso.html',
    pg_temp.challenge('verifier-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'))->>'code');
end $$;
reset role;
update public.icheong_sso_codes set expires_at = now() - interval '1 second'
 where code_hash = encode(sha256(convert_to((select code from pg_temp.codes where name = 'exp'), 'UTF8')), 'hex');
set role service_role;
do $$
declare
  v text := 'verifier-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  u text := 'https://edu.icheong.com/sso.html';
  r jsonb;
begin
  r := public.icheong_sso_redeem_service(jsonb_build_object('code', (select code from pg_temp.codes where name = 'pkce'), 'client', 'edu', 'redirect_uri', u, 'code_verifier', 'verifier-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'));
  assert r->>'reason' = 'pkce', '다른 브라우저 ' || r::text;
  r := public.icheong_sso_redeem_service(jsonb_build_object('code', (select code from pg_temp.codes where name = 'pkce'), 'client', 'edu', 'redirect_uri', u, 'code_verifier', v));
  assert r->>'reason' = 'used', 'verifier 실패 후 소진 ' || r::text;
  r := public.icheong_sso_redeem_service(jsonb_build_object('code', (select code from pg_temp.codes where name = 'exp'), 'client', 'edu', 'redirect_uri', u, 'code_verifier', v));
  assert r->>'reason' = 'expired', '만료 ' || r::text;
end $$;
reset role;
-- 권한 취소 (기기 B 코드): 홈·Edu 관리자 모두 해제
update public.home_admins set active = false where user_id = '99999999-9999-9999-9999-999999999999';
delete from public.edu_admins where user_id = '99999999-9999-9999-9999-999999999999';
set role service_role;
do $$ declare r jsonb := public.icheong_sso_redeem_service(jsonb_build_object('code', (select code from pg_temp.codes where name = 'perm'),
  'client', 'edu', 'redirect_uri', 'https://edu.icheong.com/sso.html', 'code_verifier', 'verifier-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'));
begin assert r->>'reason' = 'forbidden', '권한 취소 ' || r::text; end $$;
reset role;
update public.home_admins set active = true where user_id = '99999999-9999-9999-9999-999999999999';
insert into public.edu_admins(user_id) values ('99999999-9999-9999-9999-999999999999');

-- 묶음 등록: verifyOtp 로 생긴 Edu 세션 (기기 A)
insert into auth.sessions(id, user_id) values ('99999999-0000-0000-0000-0000000000a2', '99999999-9999-9999-9999-999999999999');
set role authenticated;
select pg_temp.as_user('22222222-2222-2222-2222-222222222222', '22222222-0000-0000-0000-000000000001') \gset
do $$ begin
  begin perform public.icheong_sso_bind((select code::uuid from pg_temp.codes where name = 'a_id')); assert false, '남의 코드 묶음';
  exception when sqlstate '22023' then null; end;
end $$;
select pg_temp.as_user('99999999-9999-9999-9999-999999999999', '99999999-0000-0000-0000-0000000000a2') \gset
do $$ declare r jsonb := public.icheong_sso_bind((select code::uuid from pg_temp.codes where name = 'a_id'));
begin
  assert (r->>'ok')::boolean, '묶음 ' || r::text;
  begin perform public.icheong_sso_bind((select code::uuid from pg_temp.codes where name = 'a_id')); assert false, '두 번 묶음';
  exception when sqlstate '22023' then null; end;
  -- Edu 세션에서 다시 발급하면 같은 기기 묶음(기기 A 이청닷컴 세션)에 붙는다
  insert into pg_temp.codes values ('a2', public.icheong_sso_issue('trip', 'https://trip.icheong.com/sso.html',
    pg_temp.challenge('verifier-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'))->>'code');
end $$;
reset role;
do $$ begin
  assert (select parent_session_id from public.icheong_sso_codes
          where code_hash = encode(sha256(convert_to((select code from pg_temp.codes where name = 'a2'), 'UTF8')), 'hex'))
         = '99999999-0000-0000-0000-0000000000a1', '재발급 묶음';
end $$;

-- 기기 A 로그아웃 (Edu 세션에서 실행): A 의 이청닷컴·Edu 세션만 끝나고 기기 B·학생은 그대로, 남은 코드도 무효
set role authenticated;
select pg_temp.as_user('99999999-9999-9999-9999-999999999999', '99999999-0000-0000-0000-0000000000a2') \gset
do $$ declare r jsonb := public.icheong_sso_logout('device');
begin
  assert (r->>'ended')::int = 2, '기기 로그아웃 ' || r::text;
  begin perform public.icheong_sso_logout('global'); assert false, 'scope';
  exception when sqlstate '22023' then null; end;
end $$;
reset role;
do $$ begin
  assert not exists (select 1 from auth.sessions where id in ('99999999-0000-0000-0000-0000000000a1', '99999999-0000-0000-0000-0000000000a2')), 'A 종료';
  assert exists (select 1 from auth.sessions where id = '99999999-0000-0000-0000-0000000000b1'), 'B 유지';
  assert exists (select 1 from auth.sessions where id = '22222222-0000-0000-0000-000000000001'), '학생 유지';
end $$;
set role service_role;
do $$ declare r jsonb := public.icheong_sso_redeem_service(jsonb_build_object('code', (select code from pg_temp.codes where name = 'a2'),
  'client', 'trip', 'redirect_uri', 'https://trip.icheong.com/sso.html', 'code_verifier', 'verifier-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'));
begin assert r->>'reason' = 'used', '로그아웃 후 남은 코드 ' || r::text; end $$;
-- 'rev' 코드: 발급한 기기 A 세션이 끝났으므로 거부
do $$ declare r jsonb := public.icheong_sso_redeem_service(jsonb_build_object('code', (select code from pg_temp.codes where name = 'rev'),
  'client', 'edu', 'redirect_uri', 'https://edu.icheong.com/sso.html', 'code_verifier', 'verifier-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'));
begin assert r->>'reason' = 'used', '로그아웃이 미사용 코드 소진 ' || r::text; end $$;
reset role;

-- 교환 직후 로그아웃이 끼어든 경우: bind 가 새 세션을 스스로 끝낸다
insert into auth.sessions(id, user_id) values ('99999999-0000-0000-0000-0000000000c1', '99999999-9999-9999-9999-999999999999'),
  ('99999999-0000-0000-0000-0000000000c2', '99999999-9999-9999-9999-999999999999');
set role authenticated;
select pg_temp.as_user('99999999-9999-9999-9999-999999999999', '99999999-0000-0000-0000-0000000000c1') \gset
do $$ begin insert into pg_temp.codes values ('c', public.icheong_sso_issue('edu', 'https://edu.icheong.com/sso.html',
  pg_temp.challenge('verifier-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'))->>'code'); end $$;
set role service_role;
do $$ declare r jsonb := public.icheong_sso_redeem_service(jsonb_build_object('code', (select code from pg_temp.codes where name = 'c'),
  'client', 'edu', 'redirect_uri', 'https://edu.icheong.com/sso.html', 'code_verifier', 'verifier-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'));
begin assert (r->>'ok')::boolean, 'c 교환'; insert into pg_temp.codes values ('c_id', r->>'code_id'); end $$;
reset role;
delete from auth.sessions where id = '99999999-0000-0000-0000-0000000000c1';
set role authenticated;
select pg_temp.as_user('99999999-9999-9999-9999-999999999999', '99999999-0000-0000-0000-0000000000c2') \gset
do $$ declare r jsonb := public.icheong_sso_bind((select code::uuid from pg_temp.codes where name = 'c_id'));
begin assert r->>'reason' = 'session_revoked', '경쟁 ' || r::text; end $$;
reset role;
do $$ begin assert not exists (select 1 from auth.sessions where id = '99999999-0000-0000-0000-0000000000c2'), '새 세션 종료'; end $$;

-- 횟수 제한: 10분에 30개
set role authenticated;
select pg_temp.as_user('99999999-9999-9999-9999-999999999999', '99999999-0000-0000-0000-0000000000b1') \gset
do $$
declare i int; n int;
begin
  select count(*) into n from pg_temp.codes;  -- 사용 안 함, 계산용
  for i in 1..40 loop
    begin perform public.icheong_sso_issue('edu', 'https://edu.icheong.com/sso.html', pg_temp.challenge('verifier-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'));
    exception when sqlstate 'P0001' then
      assert sqlerrm = 'rate_limited', sqlerrm;
      assert i > 1, '바로 제한';
      return;
    end;
  end loop;
  assert false, '횟수 제한 없음';
end $$;
reset role;
\echo 'OK: SSO 발급·교환·묶음·기기 로그아웃'
