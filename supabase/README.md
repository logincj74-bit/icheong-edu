# Edu Supabase DB

담당: Claude. 화면, 통합, 배포는 Work가 담당한다. 운영 DB 적용과 main 병합은 원장 승인 후 진행한다.

| 경로 | 내용 |
|---|---|
| `inspect/edu_schema_inspect.sql` | 운영 스키마를 조회하는 읽기 전용 SQL (결과는 jsonb 1행) |
| `migrations/20261211000000_edu_baseline.sql` | 2026-12-11 운영 조회 결과를 그대로 옮긴 기준선. **운영에 다시 실행하지 않는다.** |
| `migrations/20261211120000_edu_scores_elective.sql` | `edu_scores.elective` 선택과목명. 승인 후 운영 적용 |
| `migrations/20261211180000_edu_delete_my_account.sql` | 회원 탈퇴 함수 `delete_my_account`. 설명은 `ACCOUNT_DELETION.md` |
| `migrations/20261212090000_edu_score_goals.sql` | 다음 시험 목표 `edu_score_goals` (과목·지표·시행기관별 본인 목표). 승인 후 운영 적용 |
| `migrations/20261212180000_edu_admin_trash.sql` | 원장 관리자(`edu_admins`, UUID 지정), 휴지통 테이블 3개, 관리자 RPC 4개(context·list·action·update). 승인 후 운영 적용 |
| `migrations/20261213090000_edu_curriculum_2028.sql` | 2028 통합형 수능 체제: 시험·성적·목표에 `curriculum`(selective/integrated), 체제별 과목·선택과목·점수 항목 검증, 목표 UNIQUE 변경. 승인 후 운영 적용 |
| `migrations/20261213150000_edu_admin_values_curriculum.sql` | 관리자 목록 values 에 체제·과목·지표·기관 제공, 수정 RPC 에서 읽기 전용 칸 처리. 함수 2개 교체만. 승인 후 운영 적용 |
| `migrations/20261213210000_edu_vocational_exclusive.sql` | 통합형 시험에서 성공적인 직업생활과 통합사회·통합과학 동시 저장 차단 (기존 기록 보존, 관리자 시험 묶음 복원 예외). 승인 후 운영 적용 |
| `migrations/20261214090000_edu_notices.sql` | 원장 공지 `edu_notices`와 공개 조회·원장 관리 RPC 4개 (docs/NOTICE_CONTRACT.md). 승인 후 운영 적용 |
| `migrations/20261214120000_icheong_central_session.sql` | 이청 통합 관리자 인증: 중앙 세션이 살아 있는지 확인하는 `icheong_central_session()` (Trip Edge Function이 호출). 승인 후 운영 적용 |
| `inspect/delete_account_prod_check.sql` | 탈퇴 마이그레이션 적용 전 운영 확인 (읽기 전용) |
| `tests/expected_prod_schema.json` | 기준선의 근거가 된 운영 조회 결과 (개인정보 없음) |
| `tests/expected_latest_schema.json` | 모든 마이그레이션 적용 후 기대 스키마. 운영 적용 뒤 조회 결과와 비교한다 |
| `tests/seed_legacy_scores.sql`, `tests/elective_test.sql` | 기존 성적 보존, 탐구 1·2 중복 차단, 계정 간 격리 검증 |
| `tests/supabase_stub.sql` | 테스트 전용 Supabase 흉내(auth.users, auth.uid(), 역할) |
| `tests/rls_isolation_test.sql` | 가상 계정 A·B와 익명 사용자의 격리 검증 |
| `tests/account_deletion_test.sql`, `tests/concurrent_deletion_test.sh` | 회원 탈퇴: 본인만, 다른 회원·공개 자료 보존, 중간 실패·재요청·동시 요청 일관성 |
| `tests/goals_test.sql` | 목표 저장·수정·삭제, 전체/기관별 분리, 0과 미입력 구분, 범위, 계정 간 격리, 탈퇴 시 삭제 |
| `tests/admin_trash_test.sql`, `tests/concurrent_admin_test.sh` | 일반 회원·익명 차단, 휴지통 제외·복원·영구삭제, 개별 휴지통 성적 미복원, 중복 충돌 23505, 관리자 수정, 원자성, 탈퇴 시 휴지통 삭제, 동시 요청 |
| `tests/curriculum_test.sql` | 선택형·통합형 공존, 체제별 과목·선택과목·등급 전용 과목 검증, 체제 변경 거부·연동, 체제별 목표, 계정 간 격리, 관리자 휴지통·수정, 탈퇴 |
| `tests/admin_values_test.sql` | 관리자 목록 values 의 체제·과목·지표, 그대로 돌려보내기, 읽기 전용 칸 변경 거부, target 유지, 일반 회원 차단 |
| `tests/vocational_test.sql`, `tests/concurrent_vocational_test.sh` | 직업탐구 동시 저장 차단: 한 과목부터 입력 허용, 수정·upsert, 과목 변경, 기존 동시 기록 보존, 체제 변경, 관리자 복원, 동시 요청 |
| `tests/notices_test.sql`, `tests/concurrent_notices_test.sh` | 공지: 공개/초안/휴지통 격리, 익명·일반 회원·위조 차단, 게시·취소·수정·휴지통·복원, 길이, 고정 정렬·페이지, version 충돌, 원자성, 동시 요청 |
| `tests/central_session_test.sql` | 중앙 세션 확인: 원장·일반 회원, 폐기·만료·남의 세션·위조 claims, 이메일 미인증·익명, signOut(others) 후 거부 |
| `tests/run_local.sh` | 기준선 재현·비교 → 기존 성적 위에 이후 마이그레이션 적용·검증 → 전체 적용 후 격리 테스트 → 회원 탈퇴 테스트 → 목표 테스트 |

## 로컬 검증

    PGUSER=postgres bash supabase/tests/run_local.sh

## 규칙

- 새 DB 변경은 `migrations/`에 새 파일로 추가한다. 기준선 파일은 고치지 않는다.
- 마이그레이션을 추가하면 `UPDATE_EXPECTED=1`로 실행해 `expected_latest_schema.json`을 갱신하고, 바뀐 부분이 의도한 것뿐인지 확인한다.
- 운영 스키마가 바뀌면 조회 SQL을 다시 실행해 `expected_prod_schema.json`을 갱신하고 비교한다.
- Supabase CLI를 연결하면 운영에는 `supabase migration repair --status applied 20261211000000`으로 기준선을 적용된 것으로만 기록한다.
