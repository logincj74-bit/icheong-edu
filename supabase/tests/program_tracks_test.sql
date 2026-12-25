-- 계열 구분(의학·교대·예체능) 판정과 공개 검색 필터 검증 (테스트 DB 전용, 합성 자료). 실패하면 예외로 멈춘다.
\set ON_ERROR_STOP on
do $$
declare c record;
begin
  for c in select * from (values
    ('가대학교','의예과','학생부교과','school_record','medical_md'),
    ('가대학교','의과대학 의학과','수능(일반)','csat','medical_md'),
    ('가대학교','치의예과','지역인재','comprehensive','medical_dent'),
    ('가대학교','한의예과','논술','essay','medical_kmd'),
    ('가대학교','약학부','학생부종합','comprehensive','medical_pharm'),
    ('가대학교','수의예과','학생부교과','school_record','medical_vet'),
    ('가대학교','바이오의학과','학생부교과','school_record',null),
    ('가대학교','제약공학과','학생부교과','school_record',null),
    ('가교육대학교','전체 모집단위(전형 합계)','교직적성','comprehensive','education'),
    ('가기술교육대학교','기계공학부','학생부교과','school_record',null),
    ('가대학교','제약학과','학생부교과','school_record','medical_pharm'),
    ('나대학교','초등교육과','학생부종합','comprehensive','education'),
    ('나대학교','체육교육과','실기','practical','arts'),
    ('나대학교','시각디자인학과','학생부교과','school_record','arts'),
    ('나대학교','경영학과','학생부교과','school_record',null)) v(univ, unit, pname, ptype, expected)
  loop
    if public.edu_program_track(c.univ, c.unit, c.pname, c.ptype) is distinct from c.expected then
      raise exception 'track % / % → % (기대 %)', c.univ, c.unit, public.edu_program_track(c.univ, c.unit, c.pname, c.ptype), c.expected;
    end if;
  end loop;
end $$;

insert into auth.users(id, email) values ('99999999-9999-9999-9999-999999999999', 'm@test.invalid');
insert into public.edu_admins(user_id) values ('99999999-9999-9999-9999-999999999999');
set role authenticated;
set request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","session_id":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';
select public.edu_admin_import_admissions(jsonb_build_object(
  'universities', jsonb_build_array(jsonb_build_object('name', '합성대학교'), jsonb_build_object('name', '합성교육대학교')),
  'sources', jsonb_build_array(
    jsonb_build_object('university', '합성대학교', 'admission_year', 2028, 'title', '합성 시행계획', 'source_url', 'https://ipsi.synth.invalid/p.pdf', 'publisher', 'university', 'doc_kind', 'plan'),
    jsonb_build_object('university', '합성교육대학교', 'admission_year', 2028, 'title', '합성 교대 계획', 'source_url', 'https://ipsi.synth.invalid/e.pdf', 'publisher', 'university', 'doc_kind', 'plan')),
  'programs', (select jsonb_agg(jsonb_build_object('university', u, 'admission_year', 2028, 'unit', unit, 'round', 'susi',
      'program_type', t, 'program_name', n, 'quota', 3, 'doc_stage', 'plan', 'source_url', s, 'review_status', 'verified'))
    from (values ('합성대학교','의예과','school_record','교과(의)','https://ipsi.synth.invalid/p.pdf'),
                 ('합성대학교','약학과','comprehensive','종합(약)','https://ipsi.synth.invalid/p.pdf'),
                 ('합성대학교','경영학과','school_record','교과(경)','https://ipsi.synth.invalid/p.pdf'),
                 ('합성대학교','음악학과','practical','실기(음)','https://ipsi.synth.invalid/p.pdf'),
                 ('합성교육대학교','초등교육과','comprehensive','종합(교)','https://ipsi.synth.invalid/e.pdf')) v(u,unit,t,n,s))), false);
reset role;
update public.edu_admission_programs set state = 'published', published_at = now();
set role anon;
do $$
declare n integer;
begin
  select jsonb_array_length(public.edu_public_list_programs('{"admission_year":2028}', 50, 0)->'records') into n;
  if n <> 5 then raise exception '전체 % (기대 5)', n; end if;
  select jsonb_array_length(public.edu_public_list_programs('{"admission_year":2028,"track":"medical"}', 50, 0)->'records') into n;
  if n <> 2 then raise exception '의학계열 % (기대 2)', n; end if;
  select jsonb_array_length(public.edu_public_list_programs('{"admission_year":2028,"track":"medical_pharm"}', 50, 0)->'records') into n;
  if n <> 1 then raise exception '약학 % (기대 1)', n; end if;
  select jsonb_array_length(public.edu_public_list_programs('{"admission_year":2028,"track":"education"}', 50, 0)->'records') into n;
  if n <> 1 then raise exception '교대 % (기대 1)', n; end if;
  select jsonb_array_length(public.edu_public_list_programs('{"admission_year":2028,"track":"arts"}', 50, 0)->'records') into n;
  if n <> 1 then raise exception '예체능 % (기대 1)', n; end if;
  begin
    perform public.edu_public_list_programs('{"track":"nope"}', 5, 0);
    raise exception '잘못된 계열이 통과됨';
  exception when sqlstate '22023' then null;
  end;
end $$;
reset role;
do $$ begin if has_function_privilege('anon','public.edu_program_track(text,text,text,text)','execute') then raise exception '판정 함수가 anon 에 열려 있음'; end if; end $$;
select 'OK: 계열 판정 13건·공개 검색 계열 필터·판정 함수 비공개';

-- 학교 먼저 찾기: 공개 자료만, 대학·캠퍼스별 전형 수와 모집단위. '제외' 모집은 세지 않는다.
reset role;
update public.edu_admission_programs set campus = '미래' where unit = '약학과';
insert into public.edu_admission_programs select (jsonb_populate_record(p, jsonb_build_object('id', gen_random_uuid(), 'unit', '의예과·간호학과 제외 전체', 'program_name', '합성 제외'))).*
  from public.edu_admission_programs p where unit = '의예과';
set role anon;
do $$
declare r jsonb;
begin
  r := public.edu_public_find_schools('{"admission_year":2028,"track":"medical_md"}')->'records';
  if jsonb_array_length(r) <> 1 or r->0->>'university' <> '합성대학교' or (r->0->>'programs')::int <> 1 or r->0->'units' <> '["의예과"]' then raise exception '의대 학교 %', r; end if;
  r := public.edu_public_find_schools('{"admission_year":2028,"track":"medical"}')->'records';
  if jsonb_array_length(r) <> 2 then raise exception '캠퍼스별 %', r; end if;
  if jsonb_array_length(public.edu_public_find_schools('{"query":"경영"}')->'records') <> 1 then raise exception '경영'; end if;
  if jsonb_array_length(public.edu_public_find_schools('{"admission_year":2029}')->'records') <> 0 then raise exception '학년도'; end if;
  begin perform public.edu_public_find_schools('{"track":"nope"}'); raise exception '잘못된 계열이 통과됨';
  exception when sqlstate '22023' then null; end;
end $$;
-- 학과별 총 모집인원: 수시·정시 합, 정원 외 따로, 표시 없는 특별전형·미정 인원 개수.
reset role;
insert into public.edu_admission_programs select (jsonb_populate_record(p, jsonb_build_object('id', gen_random_uuid(), 'unit', '합계학과', 'campus', null) || x.o)).*
  from public.edu_admission_programs p, (values
    ('{"program_name":"교과","round":"susi","csat_group":null,"quota":10,"schedule_note":"정시 기회균형전형(정원 외) 지원 가능"}'::jsonb),
    ('{"program_name":"농어촌전형","round":"susi","csat_group":null,"quota":3,"schedule_note":null}'),
    ('{"program_name":"특성화고전형","round":"susi","csat_group":null,"quota":2,"schedule_note":"정원외"}'),
    ('{"program_name":"수능","round":"jeongsi","quota":7,"schedule_note":null}'),
    ('{"program_name":"수능2","round":"jeongsi","quota":null,"schedule_note":null}')) x(o)
  where p.id = (select id from public.edu_admission_programs where unit = '의예과' limit 1);
set role anon;
do $$ declare r jsonb; begin
  select x into r from public.edu_public_list_universities('합성대학교', 1, 0) l, jsonb_array_elements(public.edu_public_unit_totals(2028, (l->'records'->0->>'id')::uuid)->'records') x where x->>'unit' = '합계학과';
  if r - 'campus' - 'unit' is distinct from '{"susi":13,"jeongsi":7,"extra":2,"unmarked":3,"open":1,"susi_programs":3,"jeongsi_programs":2}'::jsonb then raise exception '학과 합계 %', r; end if;
end $$;
reset role;
update public.edu_admission_programs set state = 'draft', published_at = null;
set role anon;
do $$ begin
  if jsonb_array_length(public.edu_public_find_schools('{}')->'records') <> 0 then raise exception '초안이 보임'; end if;
  if exists (select 1 from public.edu_public_list_universities('합성대학교', 1, 0) l where jsonb_array_length(public.edu_public_unit_totals(2028, (l->'records'->0->>'id')::uuid)->'records') <> 0) then raise exception '초안 합계가 보임'; end if;
end $$;
reset role;
