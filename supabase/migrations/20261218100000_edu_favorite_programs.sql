-- 관심 전형 저장 (2026-12-15 원장 요청)
--
-- 입시자료 검색 결과의 '관심 전형 저장'은 대학·학년도에 더해 모집시기·모집단위·전형명과 전형 id를 저장한다.
-- - 기존 관심 대학(대학·학년도만)은 그대로 남는다: program_key = ''.
-- - 같은 대학·학년도에서 전형별로 여러 개 저장할 수 있다: 고유 키 (user_id, university, admission_year, program_key).
-- - 전형 자료가 삭제돼도 저장한 이름은 남는다(program_id on delete set null).
-- - 본인 행만 조회·저장·삭제하는 기존 RLS(own_rows)와 권한은 바뀌지 않는다. 기존 데이터는 지우지 않는다.
--
-- 되돌리기 (같은 대학·학년도의 전형 저장이 여러 개면 먼저 정리해야 함):
--   alter table public.edu_favorites drop constraint edu_favorites_entry_key;
--   alter table public.edu_favorites add constraint edu_favorites_user_id_university_admission_year_key unique (user_id, university, admission_year);
--   alter table public.edu_favorites drop column program_id, drop column program_key, drop column unit, drop column round, drop column program_name, drop column created_at;

begin;

alter table public.edu_favorites
  add column program_id   uuid references public.edu_admission_programs(id) on delete set null,
  add column program_key  text not null default '',
  add column unit         text,
  add column round        text,
  add column program_name text,
  add column created_at   timestamptz not null default now();

alter table public.edu_favorites
  add constraint edu_favorites_program_key_check check (program_key = '' or program_key ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  add constraint edu_favorites_round_check check (round is null or round in ('susi', 'jeongsi')),
  add constraint edu_favorites_unit_check check (unit is null or char_length(unit) between 1 and 200),
  add constraint edu_favorites_program_name_check check (program_name is null or char_length(program_name) between 1 and 200);

alter table public.edu_favorites drop constraint edu_favorites_user_id_university_admission_year_key;
alter table public.edu_favorites add constraint edu_favorites_entry_key unique (user_id, university, admission_year, program_key);

commit;
