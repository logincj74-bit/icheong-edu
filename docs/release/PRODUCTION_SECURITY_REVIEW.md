# 운영 Security Advisor 읽기 전용 검토 — 2026-12-14

대상 Edu atgduegsperebglquevq, 신규 #48~#55 마이그레이션 적용 전 상태. 보안 점검 coverage: complete. 도구가 반환한 항목에서 critical 없음. 경고가 모두 해결됐다는 의미는 아니다. 운영 DB·Auth·권한 변경 없음.

| 항목 | 확인 | 판단·후속 작업 |
|---|---|---|
| anon SECURITY DEFINER 실행 | 8개 | Edu 공개 MBTI·공지·대학·전형·브리핑 6개와 홈페이지 공개 읽기/이미지 판정 2개. 공개 조회 목적이며 쓰기 권한과 구분. 경고 제거를 위해 공개 API를 삭제하지 않음 |
| authenticated SECURITY DEFINER 실행 | 37개 | 로그인 회원에게 호출 권한을 주되 RPC 내부에서 소유자/원장 확인하는 구조. 조회한 Edu 관리자 API 18개 모두 edu_admin_require 또는 edu_is_admin 사용, anon 실행 불가. 나머지 공통 SSO·홈페이지 함수까지 각각 새로 동작 검증한 것은 아님 |
| RLS 켜짐·정책 없음 | 16개 | 관리자·휴지통·공개 콘텐츠 등 RPC 전용 설계와 구분. 정책이 없으면 기본 거부이며 기능 복원을 위해 임의의 허용 정책을 추가하지 않음 |
| 유출 비밀번호 보호 비활성 | 1개 | 미해결 경고. 요금제·운영 설정 검토 후 원장 결정 필요. 이번 작업에서 결제나 Auth 설정 변경 안 함 |

추가 SQL 스키마 확인: 현재 public.edu_ 테이블 18개 전부 RLS true. edu_admin_context → edu_is_admin은 관리자 UUID와 icheong_session_alive를 확인한다. edu_admin_require도 UUID와 실제 auth.sessions의 세션·기한을 확인한다. 단순 문자열 탐색만으로 판정하지 않고 이 세 함수 정의를 읽어 호출 경로를 확인했다.

조회 당시 edu_materials는 아직 없었다. 새 비공개 Storage 버킷·정책 4개 및 C4 RPC는 운영 적용 이후 다시 검사해야 한다. 이번 결과는 Claude C6의 PostgreSQL 16/17 합성 보안 검사와 다른 운영 점검이다. 실제 계정별 관리 쓰기·첨부 열람 검증을 대체하지 않는다.

공식 설명:

- 공개 SECURITY DEFINER: https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable
- 로그인 회원 SECURITY DEFINER: https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable
- RLS 정책 없음: https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy
- 유출 비밀번호 보호: https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection
