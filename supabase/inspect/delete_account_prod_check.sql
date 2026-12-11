-- 회원 탈퇴 마이그레이션 적용 전 운영 확인 (읽기 전용, 변경 없음)
-- Supabase SQL Editor 에서 실행하고 결과 1행(jsonb)을 전달한다.
select jsonb_pretty(jsonb_build_object(
  -- 1. 이미 같은 이름의 함수가 있는지 (0 이어야 함)
  'existing_function', (select count(*) from pg_proc where proname = 'delete_my_account'),
  -- 2. 함수 소유자(postgres)가 auth.users 를 삭제할 수 있는지 (true 여야 함)
  'postgres_can_delete_auth_users', has_table_privilege('postgres', 'auth.users', 'DELETE'),
  -- 3. auth.users 를 참조하는 모든 외래 키와 삭제 동작
  --    (c = CASCADE, n = SET NULL, a/r = 막힘. 막히는 참조가 있으면 탈퇴 함수는 오류로 전체 취소된다)
  'fks_to_auth_users', (select jsonb_agg(jsonb_build_object(
        'table', conrelid::regclass::text, 'name', conname, 'on_delete', confdeltype,
        'def', pg_get_constraintdef(oid)) order by conrelid::regclass::text)
      from pg_constraint where contype = 'f' and confrelid = 'auth.users'::regclass),
  -- 4. public 스키마에서 user_id 컬럼을 가진 테이블 (탈퇴 후 남은 행 확인 대상)
  'public_user_id_tables', (select jsonb_agg(table_name order by table_name)
      from information_schema.columns where table_schema = 'public' and column_name = 'user_id'),
  -- 5. 계정 삭제와 별개로 남을 수 있는 저장소 (존재 여부만, 내용은 읽지 않음)
  'auth_audit_log_exists', to_regclass('auth.audit_log_entries') is not null,
  'storage_objects_exists', to_regclass('storage.objects') is not null
)) as delete_account_check;
