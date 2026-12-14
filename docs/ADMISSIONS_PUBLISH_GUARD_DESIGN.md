# 입시자료 게시 차단 DB 설계안 (미적용 · 원장 승인 후 별도 PR)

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
