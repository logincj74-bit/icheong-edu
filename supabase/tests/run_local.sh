#!/usr/bin/env bash
# 빈 PostgreSQL 에 기준선을 재현하고 운영 조회 결과와 비교한 뒤 RLS 격리 테스트를 실행한다.
# 운영 DB 가 아닌 로컬 테스트 DB 전용. 사용법: PGUSER=postgres bash supabase/tests/run_local.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; root="$here/.."
db="${EDU_TEST_DB:-edu_baseline_test}"
psql_q() { psql -X -q -v ON_ERROR_STOP=1 -d "$db" "$@"; }
dropdb --if-exists "$db"; createdb "$db"
psql_q < "$here/supabase_stub.sql"
psql_q < "$root/migrations/20261211000000_edu_baseline.sql"
out="$(mktemp)"; trap 'rm -f "$out"' EXIT
psql_q -At < "$root/inspect/edu_schema_inspect.sql" > "$out"
python3 "$here/compare_schema.py" "$here/expected_prod_schema.json" "$out"
psql_q < "$here/rls_isolation_test.sql"
echo "재적용 방지 확인: 같은 기준선을 다시 실행하면 오류로 멈춰야 함"
if psql_q < "$root/migrations/20261211000000_edu_baseline.sql" 2>/dev/null; then
  echo "FAIL: 기준선이 기존 테이블 위에 다시 적용됨"; exit 1
fi
echo "OK: 이미 테이블이 있으면 기준선 적용이 거부됨"
dropdb "$db"
