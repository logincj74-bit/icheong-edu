# Edu Supabase DB

담당: Claude. 화면, 통합, 배포는 Work가 담당한다. 운영 DB 적용과 main 병합은 원장 승인 후 진행한다.

| 경로 | 내용 |
|---|---|
| `inspect/edu_schema_inspect.sql` | 운영 스키마를 조회하는 읽기 전용 SQL (결과는 jsonb 1행) |
| `migrations/20261211000000_edu_baseline.sql` | 2026-12-11 운영 조회 결과를 그대로 옮긴 기준선. **운영에 다시 실행하지 않는다.** |
| `tests/expected_prod_schema.json` | 기준선의 근거가 된 운영 조회 결과 (개인정보 없음) |
| `tests/supabase_stub.sql` | 테스트 전용 Supabase 흉내(auth.users, auth.uid(), 역할) |
| `tests/rls_isolation_test.sql` | 가상 계정 A·B와 익명 사용자의 격리 검증 |
| `tests/run_local.sh` | 빈 DB 재현 → 운영과 스키마 비교 → 격리 테스트 → 재적용 거부 확인 |

## 로컬 검증

    PGUSER=postgres bash supabase/tests/run_local.sh

## 규칙

- 새 DB 변경은 `migrations/`에 새 파일로 추가한다. 기준선 파일은 고치지 않는다.
- 운영 스키마가 바뀌면 조회 SQL을 다시 실행해 `expected_prod_schema.json`을 갱신하고 비교한다.
- Supabase CLI를 연결하면 운영에는 `supabase migration repair --status applied 20261211000000`으로 기준선을 적용된 것으로만 기록한다.
