# ICHEONG ONE ID 운영 배포 기록

기준일: 2026-12-13 (한국시간). 기존 ICHEONG_ONE_ID_RUNBOOK.md 순서로 Work가 운영 적용했다. 추가 기능 설계와 인증 방식 변경은 하지 않았다.

## 병합 및 Pages 배포

| 저장소 | PR | 기능 main 커밋 | Pages 실행 |
|---|---|---|---|
| icheong-home | [#13](https://github.com/logincj74-bit/icheong-home/pull/13) | `9790236df949e7cf27c74f908c2e928f20d1516d` | [49067484592](https://github.com/logincj74-bit/icheong-home/actions/runs/49067484592), success |
| icheong-edu | [#40](https://github.com/logincj74-bit/icheong-edu/pull/40) | `c581a70c0540e4ad6bbfcf01506fb969bd231c6f` | [49067516040](https://github.com/logincj74-bit/icheong-edu/actions/runs/49067516040), success |
| travel-app | [#73](https://github.com/logincj74-bit/travel-app/pull/73) | `9f67fd38049543f7a771cd98c865dfdd281acc4a` | [49067730333](https://github.com/logincj74-bit/travel-app/actions/runs/49067730333), success |

홈페이지 → Edu → Trip 순서로 배포했다. Edu 표시 버전 v0.4.7 윈터 테스트는 유지하며, 이번 인증 배포는 위 커밋으로 식별한다.

## 운영 적용

- 중앙 프로젝트 `atgduegsperebglquevq`, Trip 프로젝트 `uuyqhqeautyfveprfjxb`: PostgreSQL 17.12.
- 중앙: `20261214120000_icheong_central_session.sql` 적용. 기존 Edu 관리자 권한에 살아 있는 세션 검사를 추가.
- 중앙: `20261214130000_home_one_id_session.sql` 적용. 홈페이지 관리자 검사에 같은 세션 조건 추가.
- Trip: `db-drafts/central-admin.sql` 적용. 연결·일회용 교환 테이블과 service_role 전용 함수.
- 중앙의 실제 원장 UUID와 기존 Trip app_operator UUID를 확인한 뒤 링크를 1회 등록했다. 최종 조회에서 active=true, 기존 운영자 일치, 실제 revoke 미실행, 실제 교환 성공을 확인했다. 계정 식별자는 이 공개 문서에 싣지 않는다.
- Trip `travel-central-admin` Edge Function version 1 ACTIVE, verify_jwt=false. 중앙 토큰은 함수 내부에서 중앙 RPC로 검증한다.
- Trip Edge 환경 변수 `CENTRAL_SUPABASE_URL`, `CENTRAL_PUBLISHABLE_KEY` 저장 완료. Trip 기본 제공 환경 변수 사용. 중앙 service role 키를 복사하지 않았다.
- 중앙 Auth Redirect URLs에 `https://icheong.com/admin/`, `https://www.icheong.com/admin/` 추가. 기존 Edu 리디렉션과 Site URL 유지.
- Secure password change=OFF, Require current password when updating=OFF를 대시보드에서 확인만 했다. 설정 변경 없음.

## 검증 결과

- PR 최신 head CI 모두 success: home 49065434723, Edu 49060761598, Trip 49060764132.
- Home 병합 후 Homepage management checks [49067485842](https://github.com/logincj74-bit/icheong-home/actions/runs/49067485842) success.
- Trip 병합 후 [49067731170](https://github.com/logincj74-bit/travel-app/actions/runs/49067731170): 최종 상태는 해당 실행 참고. 운영 적용 시 checks, SQL, recovery-e2e, central-admin-pg17 success를 확인했고 browser job은 진행 중이었다.
- 운영 중앙 PostgreSQL 17 롤백 트랜잭션: 살아 있는 원장 세션에서 중앙/Home/Edu 관리자 허용, 기존 홈페이지 초안 동일값 저장, 합성 세션 폐기 후 관리자 차단, 익명 차단 PASS. 전부 rollback.
- 운영 Trip PostgreSQL 17 롤백 트랜잭션: 기존 운영자 링크 claim, 같은 토큰 replay 차단, 합성 계정 revoke 및 폐기 이전 iat 거부, 일반 회원의 함수·연결표 접근 차단 PASS. 전부 rollback. 실제 운영자 세션 revoke는 호출하지 않았다.
- Trip 검증 fixture는 운영의 기존 가입 트리거(실명·휴대폰 필수)와 singleton 운영자 제약에 맞춰 보완했다. 실패한 검증 트랜잭션도 커밋하지 않았다. 운영자 singleton을 교체하지 않고 실제 링크 claim 검사와 합성 계정 revoke 검사를 분리했다.
- Edge HTTP: 토큰 누락 400 bad_request, 무효 중앙 토큰 401 central_session, 허용되지 않은 Origin 403 origin.
- 운영 브라우저: 기존 Edu 원장 세션으로 기록·공지 관리자와 ICHEONG ONE ID 계정 설정 정상 표시.
- 운영 브라우저: 기존 Trip 자체 로그인 상태에서 운영 화면 정상. 중앙 원장 계정으로 통합 로그인 후 실제 exchange/verifyOtp 성공, 계정 설정에 세 서비스 연결됨 표시. DB 일회용 교환 1건 성공 확인.
- 운영 브라우저: 같은 중앙 원장 계정으로 `https://icheong.com/admin/` 로그인 성공, 기존 초안·공개 버전·관리 메뉴·통합 계정 설정 정상.
- 비밀번호는 보안 입력 화면으로만 입력했고 코드·문서·로그에 복사하지 않았다. 실제 비밀번호 변경이나 다른 기기 일괄 로그아웃은 수행하지 않았다.

## 보존 및 남은 확인

- 기존 회원 테이블·성적·여행 데이터 삭제 없음. 운영 검증 쓰기는 rollback했고 실제 홈페이지 초안·공개본을 바꾸지 않았다.
- 기존 Trip 운영자 자체 비밀번호와 일반 회원 인증을 유지한다. 통합 인증 강제 적용이나 기존 비밀번호 무력화는 이번 배포에 포함하지 않았다.
- 실제 비밀번호 변경, 이전 비밀번호 거부, 다른 기기 로그아웃, 부분 실패 재시도는 자동 검사와 구분한다. 실제 원장 비밀번호 변경은 원장이 직접 수행해야 하며 이번 운영 실검증에는 포함하지 않았다.
- iPhone·iPad·Android 실기기 전체 조합, 실제 일반 학생·학부모·Trip 회원 신규 로그인 회귀 검증은 미실행. 기존 로그인 코드 보존과 CI 검증을 실제 기기 확인 완료로 간주하지 않는다.
- 기존 실사용 계정의 세션·토큰을 SQL로 폐기하지 않았다. 향후 비밀번호 변경 시 연결된 Trip 운영자 기기 전체가 로그아웃되는 동작은 매뉴얼대로 원장 확인 후 실행한다.
- 롤백 절차: [ICHEONG_ONE_ID_RUNBOOK.md](ICHEONG_ONE_ID_RUNBOOK.md) 4절. 기존 Trip 인증 보존 상태이므로 기존 로그인 경로를 계속 사용할 수 있다.
