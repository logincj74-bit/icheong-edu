-- 출시 마이그레이션 4개 되돌리기 (20261217090000 ~ 20261217120000, 역순). 장애 시에만, 원장 승인 후 실행한다.
--
-- 원칙
-- - 화면 롤백(Pages revert)만으로 해결되면 이 파일을 실행하지 않는다. 새 API는 화면이 부르지 않으면 영향이 없다.
-- - 운영 데이터를 지우지 않는다. 아래 테이블에 행이 하나라도 있으면 아무것도 바꾸지 않고 멈춘다.
--   edu_materials, edu_material_history, edu_admin_audit_log, edu_briefing_ingest_log, storage edu-materials 파일,
--   MBTI 기질 운영 참고(operation, slug NF·NT·SJ·SP)
--   데이터가 있는데도 되돌려야 하면, 먼저 백업(docs/LAUNCH_OPERATIONS.md 5장)한 뒤 원장 승인을 받아 해당 행을 정리한다.
-- - 한 트랜잭션이다. 중간에 실패하면 전부 취소된다.
-- - 기존 회원·성적·목표·목표 대학·공지·브리핑·입시자료·MBTI 콘텐츠는 건드리지 않는다
--   (supabase/tests/rollback_test.sh 가 확인한다).
-- - 다시 적용할 때는 마이그레이션 4개를 원래 순서로 실행한다.

begin;

do $$
declare v text := '';
begin
  if exists (select 1 from public.edu_materials) then v := v || ' edu_materials'; end if;
  if exists (select 1 from public.edu_material_history) then v := v || ' edu_material_history'; end if;
  if exists (select 1 from public.edu_admin_audit_log) then v := v || ' edu_admin_audit_log'; end if;
  if exists (select 1 from public.edu_briefing_ingest_log) then v := v || ' edu_briefing_ingest_log'; end if;
  if exists (select 1 from storage.objects where bucket_id = 'edu-materials') then v := v || ' storage:edu-materials'; end if;
  if exists (select 1 from public.edu_mbti_contents where kind = 'operation' and slug in ('NF', 'NT', 'SJ', 'SP')) then
    v := v || ' edu_mbti_contents(기질 운영 참고)'; end if;
  if v <> '' then
    raise exception using errcode = 'P0001', message = 'rollback_blocked_data_present',
      detail = '데이터가 있는 곳:' || v, hint = '백업과 원장 승인 후 정리하고 다시 실행하세요. 아무것도 바뀌지 않았습니다.';
  end if;
end $$;

-- 4) 20261217120000_edu_management_api
drop policy edu_materials_read on storage.objects;
drop policy edu_materials_admin_write on storage.objects;
drop policy edu_materials_admin_update on storage.objects;
drop policy edu_materials_admin_delete on storage.objects;
delete from storage.buckets where id = 'edu-materials';
drop function public.edu_public_list_materials(text, text, integer, integer), public.edu_public_get_material(uuid),
  public.edu_admin_list_materials(text, text, integer, integer), public.edu_admin_save_material(uuid, jsonb, bigint),
  public.edu_admin_material_action(uuid, text, bigint), public.edu_admin_material_history(uuid, integer),
  public.edu_material_file_readable(text), public.edu_material_record(public.edu_materials, boolean),
  public.edu_material_check(jsonb, uuid), public.edu_material_admin(), public.edu_admin_list_members(text, integer, integer),
  public.edu_admin_member_action(uuid, text), public.edu_admin_stats(), public.edu_mask_email(text),
  public.edu_admin_list_audit(integer, integer);
drop table public.edu_material_history, public.edu_materials, public.edu_admin_audit_log;

-- 3) 20261217110000_edu_briefing_ingest (출처 선택 항목이 든 기존 브리핑은 그대로 남는다)
drop function public.edu_ingest_briefing(text, jsonb), public.edu_admin_ingest_briefing(text, jsonb),
  public.edu_admin_list_ingest_log(integer, integer), public.edu_briefing_ingest_run(text, jsonb, text);
drop table public.edu_briefing_ingest_log;
create or replace function public.edu_briefing_check(v jsonb) returns void
language plpgsql immutable set search_path = '' as $$
declare l jsonb; u jsonb;
begin
  perform public.edu_require_keys(v, array['week_start', 'title', 'body', 'source_links', 'admission_year', 'universities']);
  if v->>'week_start' is null or extract(isodow from (v->>'week_start')::date) <> 1 then
    raise exception using errcode = '23514', message = 'week_start_monday', hint = '주간 브리핑 날짜는 월요일이어야 합니다.';
  end if;
  if char_length(btrim(coalesce(v->>'title', ''))) not between 1 and 120 then
    raise exception using errcode = '23514', message = 'title_length';
  end if;
  if coalesce(v->>'body', '') !~ '\S' or char_length(v->>'body') > 20000 then
    raise exception using errcode = '23514', message = 'body_length';
  end if;
  if v ? 'source_links' then
    if jsonb_typeof(v->'source_links') <> 'array' or jsonb_array_length(v->'source_links') > 30 then
      raise exception using errcode = '23514', message = 'invalid_source_links';
    end if;
    for l in select value from jsonb_array_elements(v->'source_links') loop
      if jsonb_typeof(l) <> 'object' or coalesce(l->>'url', '') !~ '^https://' or char_length(l->>'url') > 2000
         or char_length(btrim(coalesce(l->>'title', ''))) not between 1 and 200 then
        raise exception using errcode = '23514', message = 'invalid_source_links', hint = '출처는 제목과 https 주소가 필요합니다.';
      end if;
    end loop;
  end if;
  perform (v->>'admission_year')::integer;
  if v ? 'universities' and v->'universities' <> 'null'::jsonb then
    if jsonb_typeof(v->'universities') <> 'array' or jsonb_array_length(v->'universities') > 30 then
      raise exception using errcode = '23514', message = 'invalid_universities';
    end if;
    for u in select value from jsonb_array_elements(v->'universities') loop
      if jsonb_typeof(u) <> 'string' or char_length(btrim(u #>> '{}')) not between 1 and 80 then
        raise exception using errcode = '23514', message = 'invalid_universities';
      end if;
    end loop;
  end if;
exception when invalid_datetime_format or datetime_field_overflow or invalid_text_representation then
  raise exception using errcode = '22023', message = 'invalid_value';
end;
$$;

-- 2) 20261217100000_edu_admissions_import (등록된 입시자료는 그대로 남는다)
drop function public.edu_admin_import_admissions(jsonb, boolean), public.edu_import_row(jsonb);

-- 1) 20261217090000_edu_mbti_operation_slugs
alter table public.edu_mbti_contents drop constraint edu_mbti_contents_type_slug_check,
  add constraint edu_mbti_contents_type_slug_check check (kind not in ('type', 'operation') or slug ~ '^[IE][NS][TF][JP]$');

commit;
