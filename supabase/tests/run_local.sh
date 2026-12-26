#!/usr/bin/env bash
# 로컬 테스트 DB 전용 (운영 DB 아님). 사용법: PGUSER=postgres bash supabase/tests/run_local.sh
#  1) 빈 DB에 기준선 재현 → 운영 조회 결과와 비교 → 재적용 거부 확인
#  2) 기존 성적이 있는 DB에 이후 마이그레이션 적용 → elective 테스트
#  3) 빈 DB에 전체 마이그레이션 적용 → 최신 스키마 비교 → RLS 격리 테스트
#  4) 빈 DB에 전체 마이그레이션 적용 → 회원 탈퇴 테스트, 동시 요청 테스트
#  5) 빈 DB에 전체 마이그레이션 적용 → 다음 시험 목표 테스트
#  6) 빈 DB에 전체 마이그레이션 적용 → 관리자·휴지통 테스트, 동시 요청 테스트
#  7) 빈 DB에 전체 마이그레이션 적용 → 2028 통합형 수능 체제 테스트, 관리자 목록 values 테스트, 직업탐구 동시 저장 차단 테스트
#  8) 빈 DB에 전체 마이그레이션 적용 → 원장 공지 테스트, 동시 요청 테스트
#  9) 빈 DB에 전체 마이그레이션 적용 → 통합 관리자 중앙 세션 확인 테스트
# 10) 자동 로그인(SSO)
# 11) 출시 준비 서버: 입시 DB·브리핑·목표 대학·MBTI, 동시 요청
# 12) MBTI 콘텐츠 이전: 청라 모형 내보내기 → 검증 도구 → 가져오기 (node 필요)
# 13) 공식 입시자료 일괄 등록: CSV 변환 → 미리보기 → 적용 → 재실행 → 충돌 → 오류 시 전체 취소 (node 필요)
# 14) 주간 브리핑 자동화 수신  15) 학습자료·회원 관리·통계 + 운영 점검 스크립트 자체 검증  16) 최종 권한 점검
# 17) 출시 마이그레이션 4개 되돌리기 → 기존 데이터 보존 → 다시 적용
# 19) 정시 군·입결 저장소 (군 지정·입결 등록·검증 전 게시 차단·접근 차단·되돌리기)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; root="$here/.."
db="${EDU_TEST_DB:-edu_baseline_test}"
baseline="$root/migrations/20261211000000_edu_baseline.sql"
psql_q() { psql -X -q -v ON_ERROR_STOP=1 -d "$db" "$@"; }
fresh() { dropdb --if-exists "$db" 2>/dev/null; createdb "$db"; psql_q < "$here/supabase_stub.sql"; }
later_migrations() { find "$root/migrations" -name '*.sql' ! -name "$(basename "$baseline")" | sort; }
inspect() { psql_q -At < "$root/inspect/edu_schema_inspect.sql"; }
out="$(mktemp)"; trap 'rm -f "$out"' EXIT

echo "== 1. 기준선 재현"
fresh; psql_q < "$baseline"; inspect > "$out"
python3 "$here/compare_schema.py" "$here/expected_prod_schema.json" "$out"
if psql_q < "$baseline" 2>/dev/null; then echo "FAIL: 기준선이 다시 적용됨"; exit 1; fi
echo "OK: 이미 테이블이 있으면 기준선 적용이 거부됨"

echo "== 2. 기존 성적 위에 이후 마이그레이션 적용"
psql_q < "$here/seed_legacy_scores.sql"
for m in $(later_migrations); do echo "적용: $(basename "$m")"; psql_q < "$m"; done
psql_q < "$here/elective_test.sql"
legacy="$(psql_q -At -c "select (select count(*) from public.edu_scores where curriculum is distinct from 'selective')
  + (select count(*) from public.edu_exams where curriculum <> 'selective')")"
[ "$legacy" = 0 ] && echo "OK: 기존 시험·성적은 모두 선택형으로 보존" || { echo "FAIL: 기존 기록 체제"; exit 1; }

echo "== 3. 전체 마이그레이션 + 격리 테스트"
fresh; psql_q < "$baseline"; for m in $(later_migrations); do psql_q < "$m"; done
inspect > "$out"
if [ "${UPDATE_EXPECTED:-}" = 1 ]; then cp "$out" "$here/expected_latest_schema.json"; echo "expected_latest_schema.json 갱신"; fi
python3 "$here/compare_schema.py" "$here/expected_latest_schema.json" "$out"
psql_q < "$here/rls_isolation_test.sql"

echo "== 4. 회원 탈퇴"
fresh; psql_q < "$baseline"; for m in $(later_migrations); do psql_q < "$m"; done
psql_q < "$here/account_deletion_test.sql"
bash "$here/concurrent_deletion_test.sh" "$db"

echo "== 5. 다음 시험 목표"
fresh; psql_q < "$baseline"; for m in $(later_migrations); do psql_q < "$m"; done
psql_q < "$here/goals_test.sql"

echo "== 6. 관리자·휴지통"
fresh; psql_q < "$baseline"; for m in $(later_migrations); do psql_q < "$m"; done
psql_q < "$here/admin_trash_test.sql"
bash "$here/concurrent_admin_test.sh" "$db"

echo "== 7. 2028 통합형 수능 체제"
fresh; psql_q < "$baseline"; for m in $(later_migrations); do psql_q < "$m"; done
psql_q < "$here/curriculum_test.sql"
fresh; psql_q < "$baseline"; for m in $(later_migrations); do psql_q < "$m"; done
psql_q < "$here/admin_values_test.sql"
fresh; psql_q < "$baseline"; for m in $(later_migrations); do psql_q < "$m"; done
psql_q < "$here/vocational_test.sql"
bash "$here/concurrent_vocational_test.sh" "$db"

echo "== 8. 원장 공지"
fresh; psql_q < "$baseline"; for m in $(later_migrations); do psql_q < "$m"; done
psql_q < "$here/notices_test.sql"
bash "$here/concurrent_notices_test.sh" "$db"

echo "== 9. 통합 관리자 중앙 세션 확인"
fresh; psql_q < "$baseline"; for m in $(later_migrations); do psql_q < "$m"; done
psql_q < "$here/central_session_test.sql"

echo "== 10. 통합 관리자 자동 로그인(SSO)"
fresh; psql_q < "$baseline"; for m in $(later_migrations); do psql_q < "$m"; done
psql_q < "$here/sso_test.sql"
bash "$here/concurrent_sso_test.sh" "$db"

echo "== 11. 출시 준비 서버(입시 DB·브리핑·목표 대학·MBTI)"
fresh; psql_q < "$baseline"
for m in $(later_migrations); do psql_q < "$m"; done
psql_q < "$here/release_backend_test.sql"
bash "$here/concurrent_release_test.sh" "$db"

echo "== 12. MBTI 콘텐츠 이전 (합성 문서)"
fresh; psql_q < "$baseline"; for m in $(later_migrations); do psql_q < "$m"; done
bash "$here/mbti_migration_e2e.sh" "$db"

echo "== 13. 공식 입시자료 일괄 등록 (합성 자료)"
fresh; psql_q < "$baseline"; for m in $(later_migrations); do psql_q < "$m"; done
bash "$here/admissions_import_e2e.sh" "$db"

echo "== 14. 주간 브리핑 자동화 수신"
fresh; psql_q < "$baseline"; for m in $(later_migrations); do psql_q < "$m"; done
psql_q < "$here/briefing_ingest_test.sql"
bash "$here/concurrent_ingest_test.sh" "$db"

echo "== 15. 학습자료·회원 관리·운영 통계"
fresh; psql_q < "$baseline"; for m in $(later_migrations); do psql_q < "$m"; done
psql_q < "$here/management_api_test.sql"
bash "$here/launch_check_test.sh" "$db"
bash "$here/backup_verify_test.sh" "$db"

echo "== 16. 최종 DB 권한 점검"
fresh; psql_q < "$baseline"; for m in $(later_migrations); do psql_q < "$m"; done
psql_q < "$here/security_audit_test.sql"

echo "== 17. 출시 마이그레이션 되돌리기·기존 데이터 보존"
fresh; psql_q < "$baseline"; for m in $(later_migrations); do psql_q < "$m"; done
(cd /tmp && bash "$here/rollback_test.sh" "$db")

echo "== 18. 입시자료 게시 안전장치 (보류 게시 거부·우회 차단·일괄 등록·기존 게시 보존·동시 수정·되돌리기)"
fresh; psql_q < "$baseline"; for m in $(later_migrations); do psql_q < "$m"; done
psql_q < "$here/publish_guard_test.sql"
fresh; psql_q < "$baseline"; for m in $(later_migrations); do psql_q < "$m"; done
psql_q < "$here/pr65_contract_test.sql"
fresh; psql_q < "$baseline"; for m in $(later_migrations); do psql_q < "$m"; done
bash "$here/publish_guard_e2e.sh" "$db"
fresh; psql_q < "$baseline"; for m in $(later_migrations | grep -v -e publish_guard -e admission_results); do psql_q < "$m"; done  # 안전장치 이전 상태 재현: 안전장치 열을 쓰는 이후 마이그레이션 제외
bash "$here/publish_guard_upgrade_test.sh" "$db"
echo "== 19. 정시 군·입결 저장소"
fresh; psql_q < "$baseline"; for m in $(later_migrations); do psql_q < "$m"; done
psql_q < "$here/admission_results_test.sql"
psql_q < "$root/rollback/20261219_admission_results_rollback.sql"
psql_q -At -c "select to_regclass('public.edu_admission_results_backup_20261219') is not null and to_regclass('public.edu_admission_results') is null" | grep -qx t \
  && echo "OK: 되돌리기 후 입결 표 보존(이름 변경)" || { echo "FAIL: 입결 되돌리기"; exit 1; }
echo "== 20. 입시자료 계열 구분 (의학·교대·예체능)"
fresh; psql_q < "$baseline"; for m in $(later_migrations); do psql_q < "$m"; done
psql_q < "$here/program_tracks_test.sql"
psql_q < "$root/rollback/20261220_program_tracks_rollback.sql"
psql_q -At -c "select to_regprocedure('public.edu_program_track(text,text,text,text)') is null" | grep -qx t \
  && echo "OK: 계열 되돌리기" || { echo "FAIL: 계열 되돌리기"; exit 1; }
echo "== 21. 브리핑 보관함·주제·웹 푸시"
fresh; psql_q < "$baseline"; for m in $(later_migrations); do psql_q < "$m"; done
psql_q < "$here/briefing_push_test.sql"
echo "== 22. 관리 휴지통 영구 삭제(브리핑·전형)"
fresh; psql_q < "$baseline"; for m in $(later_migrations); do psql_q < "$m"; done
psql_q < "$here/purge_test.sql"
echo "== 23. 입결 열람(유료 상담 회원·승인·상담 기간)"
fresh; psql_q < "$baseline"; for m in $(later_migrations); do psql_q < "$m"; done
psql_q < "$here/result_access_test.sql"
echo "== 24. 회원 연락처(본인·원장만 열람, 탈퇴 시 삭제)"
fresh; psql_q < "$baseline"; for m in $(later_migrations); do psql_q < "$m"; done
psql_q < "$here/member_contacts_test.sql"
echo "== 25. 원장 회원 삭제(원장만, 원장 계정 보호)"
fresh; psql_q < "$baseline"; for m in $(later_migrations); do psql_q < "$m"; done
psql_q < "$here/admin_delete_member_test.sql"
dropdb "$db"
echo "== 모든 테스트 통과"
