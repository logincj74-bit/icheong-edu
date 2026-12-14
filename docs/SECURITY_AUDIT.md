# 이청 Edu DB 권한·보안 점검 (C6)

기준: main `1dd14d5`에 C1~C4 마이그레이션(#48·#49·#50·#55)을 더한 상태.
자동 점검: `supabase/tests/security_audit_test.sql` (run_local phase 16). 모든 마이그레이션 적용 후 PostgreSQL에서 실행한다.

## 1. 자동 점검 항목 (모두 통과)

| # | 점검 | 결과 |
|---|---|---|
| 1 | public 의 모든 테이블에 RLS 켜짐 | 통과 |
| 2 | 모든 SECURITY DEFINER 함수에 `search_path` 고정 | 통과 |
| 3 | anon 이 실행 가능한 함수 = `edu_public_*`·`edu_material_file_readable`(+트리거 함수, 직접 호출 불가)뿐 | 통과 |
| 4 | 내부 도우미(`edu_briefing_ingest_run`, `edu_ingest_briefing*`, `edu_mask_email`, `edu_page` 등)는 authenticated 실행 불가 | 통과 |
| 5 | authenticated 가 실행할 수 있는 모든 `edu_admin_*` 함수는 `edu_admin_require()` 호출 (예외: `edu_admin_context` 는 본인 원장 여부만 반환) | 통과 |
| 6 | anon 은 어떤 public 테이블에도 쓰기 권한 없음 | 통과 |
| 7 | 회원 개인 테이블(user_id)은 탈퇴 시 연쇄 삭제 (`edu_scores` 는 `edu_exams` 경유) | 통과 |

## 2. 기능별 검증 (phase 1~15)

- 다른 회원의 성적·목표·목표 대학 조회/수정 차단: phase 3·5·11
- 일반 회원·익명의 관리자 RPC 차단: phase 6·8·11·13·14·15
- 관리자 위조 차단
  - 이메일 claim만 있고 세션이 폐기된 원장 토큰은 거부된다: phase 15
  - 원장 판단은 `edu_admins` UUID와 살아 있는 세션으로만 한다
- 비공개 콘텐츠 차단: 초안·휴지통 브리핑, MBTI admin 콘텐츠, 초안 학습자료, 첨부: phase 11·14·15
- 회원 탈퇴
  - phase 4가 `user_id` 열이 있는 모든 public 테이블의 잔여 행을 검사한다.
  - 새 테이블 `edu_materials`·`edu_admin_audit_log`는 작성자·대상을 `on delete set null`로 처리한다. 탈퇴를 막지 않고, 식별자도 남지 않는다.
- 기존 회원·인증 데이터 보존: phase 2(기존 성적 위 적용), 기준선 재현

## 3. 운영에서 따로 확인할 것 (이 환경에서 확인 불가)

- Supabase 대시보드 Security Advisor 경고
  - 경고는 기능별로 판단한다. 경고를 없애려고 정상 인증 구조(관리자 RPC, SSO, 세션 확인)를 제거하지 않는다.
  - 예상 경고: `auth_leaked_password_protection`(설정 사항, 원장 판단), SECURITY DEFINER 함수 안내(의도된 구조, `search_path` 고정 확인됨)
- 프런트엔드 번들에 service_role·secret 키가 없는지는 `tests/release-unit.test.mjs`가 이미 검사한다(빌드 dist 대상).
- Edge Function secrets: `EDU_INGEST_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY`는 Supabase Secrets에만 둔다. GitHub·문서에는 두지 않는다.
- Storage 버킷 `edu-materials`
  - 운영에 적용한 뒤 대시보드에서 `public = false`인지 확인한다.
  - 정책 4개(`edu_materials_*`)가 생성됐는지 확인한다.
