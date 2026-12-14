# 입시자료 게시 차단 DB 설계안

> **구현됨(운영 미적용)**: `supabase/migrations/20261218090000_edu_admissions_publish_guard.sql`.
> - API 계약: `docs/edu-release-api-contract.md` "게시 안전장치"
> - 운영 적용 순서: 아래 4절
> - 되돌리기: `supabase/rollback/20261218_publish_guard_rollback.sql`
>
> 아래 1~3절은 처음 작성한 설계입니다. 구현에서 달라진 점은 다음과 같습니다.
> - 출처 문서 버전 열을 추가했습니다: attachment_id, doc_version, file_sha256, corrected_on, supersedes_source_id, supersede_relation.
> - 게시 차단을 테이블 트리거에도 걸었습니다.
> - 일괄 등록에 문서 지문 충돌 검사를 넣었습니다.

현재(PR #63) 보호 방식: 보고서 단계에서 보류 행을 가져오기 입력에서 빼고, 변환기를 직접 써도 보류 행이 있으면 멈춘다. 운영 DB는 바꾸지 않는다.
남는 위험: 원장 화면에서 직접 입력·수정한 행이나 나중에 원문 불일치가 발견된 기존 행은 DB가 보류 여부를 모른다.

## 1. 열 추가 (edu_admission_programs, 기존 행 보존)

| 열 | 형식 | 기본값 |
|---|---|---|
| review_status | text, check in (verified, unconfirmed, source_conflict, needs_university, correction_confirmed, change_applied) | 'unconfirmed' |
| source_page | text (쪽 번호) | null |
| source_excerpt | text (원문 표현, 2000자 이하) | null |
| doc_version | text | null |
| correction_notice | boolean | false |

- 기존 행은 'unconfirmed'로 시작한다. 이미 게시된 행은 내리지 않는다. 다음 수정 때부터 규칙을 적용한다.
- check 규칙: `review_status in ('source_conflict','needs_university')`이면 `source_page`와 `source_excerpt`가 있어야 한다.

## 2. 서버 차단

- `edu_admin_admission_action(p_kind='program', p_action='publish')`: 상태가 source_conflict 또는 needs_university이면 22023(`review_hold`)으로 거부한다.
- `edu_admin_save_admission`: 게시 중인 행을 보류 상태로 바꾸면 기존 규칙대로 초안으로 전환한다(자동 재게시 없음).
- `edu_admin_import_admissions`: 입력의 review_status가 보류 상태이면 해당 행을 errors로 돌려준다.
- 공개 조회 함수는 변경하지 않는다(published만 노출).

## 3. 적용·검증·롤백

- 새 마이그레이션 1개(기존 마이그레이션은 재실행하지 않음). expected_latest_schema와 운영 보안 검사 33개를 갱신하고 다시 통과시킨다.
- 테스트: 보류 행 publish 거부, 해소 후 publish 허용, 기존 게시 행 유지, 일반 회원·익명 차단, version 충돌.
- 롤백: 차단 함수만 이전 정의로 되돌린다. 열은 데이터가 있으면 지우지 않는다(LAUNCH_OPERATIONS §0 9·10항).

## 4. 운영 적용 순서 (일반 ChatGPT, 원장 승인 후)

1. 운영 백업을 만듭니다. LAUNCH_OPERATIONS §0의 1·2항대로 schema, data-only, role-only를 따로 만들고 Storage도 보존합니다. 그다음 `supabase/inspect/backup_verify.sql`로 지문을 남깁니다.
2. 운영 보안 검사 `production_launch_check.sql`이 33/33인지 확인합니다(적용 전 기준).
3. SQL Editor에서 `20261218090000_edu_admissions_publish_guard.sql`을 한 번만 실행합니다. 이 파일만 실행하고, 기존 마이그레이션은 다시 실행하지 않습니다.
4. `supabase/inspect/publish_guard_check.sql`로 열·제약·트리거·함수를 확인하고, 기존 게시 전형 수가 그대로인지 봅니다.
5. `production_launch_check.sql`을 다시 실행해 33/33인지 확인합니다.
6. Work 화면을 배포합니다. 새 키는 선택이므로 서버를 먼저 적용해도 기존 화면이 그대로 동작합니다.
7. CSV 도구:
   - 적용 전에는 `--legacy 1`로 이전 형식 payload를 만듭니다.
   - 적용 후에는 검토 열이 있는 CSV를 그대로 사용합니다.

## 5. 되돌리기

- 화면 롤백은 DB를 건드리지 않습니다.
- DB 롤백은 `supabase/rollback/20261218_publish_guard_rollback.sql`로 합니다.
  - 트리거를 제거하고, 함수 5개를 이전 정의로 되돌립니다.
  - 검토·출처 정보가 든 열은 유지합니다. 정보가 없을 때만 열을 지웁니다.
  - 전형·출처 행은 지우지 않습니다.

## 운영 적용 준비 확인 (C3, 2026-12-14)
- 적용 직전 `supabase/inspect/publish_guard_precheck.sql`(읽기 전용) 실행 → ok 가 모두 true 여야 적용
  1. 아직 미적용(검토 열·트리거 없음). 이미 적용됐으면 다시 실행하지 않는다
  2. 바뀔 함수 5개가 저장소 기준 지문과 같음. 다르면 운영 함수가 저장소와 다른 상태(drift)이므로 적용 중단 후 원인 확인
  3. 선행 테이블·관리자 확인 함수 존재
  4·5. 게시 전형 수, 전형·출처·변경 수 기록 → 적용 후 `publish_guard_check.sql` 값과 비교
- 되돌리기 후 함수 5개가 적용 전 지문과 정확히 같아짐을 검사(`publish_guard_upgrade_test.sh`).
- Work PR #65 호환: 화면이 보내는 모양 그대로 서버를 호출하는 `supabase/tests/pr65_contract_test.sql` 통과
  - 전체 칸 + 빈 칸 null, 오류 코드(review_evidence_required, review_hold, source_file_changed), `record.review_reset`, review_confirmed, 기능 확인 질의
- 서버 코드 변경 없음(기능 확대 없음).
