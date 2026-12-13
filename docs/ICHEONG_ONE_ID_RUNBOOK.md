# ICHEONG ONE ID 운영 적용·롤백 매뉴얼

이청닷컴·이청 Edu·이청 Trip 관리자 계정 하나로 세 서비스를 관리하는 통합 관리자 인증의 운영 적용 순서다.
설계는 `docs/ICHEONG_ADMIN_SSO_DESIGN.md`(PR #39)에 있다. 운영 DB 적용, UUID 연결, 함수 배포, main 병합은 Work가 맡는다.

## 1. 구성

| 위치 | 변경 | 저장소 |
|---|---|---|
| 중앙 DB(atgduegsperebglquevq) | `20261214120000_icheong_central_session.sql`: `icheong_session_alive`, `icheong_central_session`, `edu_is_admin`·`edu_admin_require`에 살아 있는 세션 조건 추가 | icheong-edu |
| 중앙 DB | `20261214130000_home_one_id_session.sql`: `home_private.is_admin`에 살아 있는 세션 조건 추가 | icheong-home (패치: `docs/patches/icheong-home-one-id.patch`) |
| Trip DB(uuyqhqeautyfveprfjxb) | `db-drafts/central-admin.sql`: 연결 표(active, revoked_at), 일회용 교환 기록, service_role 전용 함수 | travel-app |
| Trip Edge Function | `travel-central-admin` (exchange·revoke, `--no-verify-jwt`) | travel-app |
| 화면 | 공통 `icheong-one-id.js`·`icheong-one-id.css` (세 저장소에 같은 파일) | 세 저장소 |

## 2. 검증 관계

- 중앙 토큰: JWT 서명·만료는 Supabase 게이트웨이가 확인한다. 그 위에 `icheong_central_session()`이 아래 항목을 매번 확인한다.
  - `session_id`가 `auth.sessions`에 남아 있는지(폐기·만료 차단)
  - 이메일 인증
  - `edu_admins`·활성 `home_admins` 권한
- Edu·이청닷컴 관리자 RPC: 같은 "살아 있는 세션" 조건이 붙는다. 로그아웃이나 다른 기기 로그아웃으로 세션 행이 지워지면, 토큰이 만료 전이어도 관리 기능이 거부된다.
- Trip 세션 교환(exchange):
  - 중앙 함수로 토큰을 검증하고, `one_id_admin`이 참인지 확인한다.
  - 토큰 발급은 5분 이내여야 한다.
  - 연결이 활성 상태이고, `revoked_at` 이후에 발급된 토큰이어야 한다.
  - Trip 운영자 여부(`app_operator`)를 확인한다.
  - 같은 (중앙 세션, iat) 토큰은 한 번만 쓸 수 있다. 교환은 1시간에 20회까지다.
  - 위를 모두 통과하면 magic link `token_hash`를 발급하고, 화면이 `verifyOtp`로 사용한다. `token_hash`는 GoTrue가 한 번만 쓸 수 있게 보장한다.
- Trip 세션 폐기(revoke):
  - `revoked_at`을 기록한다.
  - Trip 운영자 `auth.sessions`를 삭제한다. 함께 묶인 refresh token도 삭제된다.
  - 아직 쓰지 않은 `auth.one_time_tokens`를 삭제한다.
  - Trip 운영 함수(`travel_operator` 등)는 원래 살아 있는 세션만 허용하므로 즉시 막힌다.
- 교환과 폐기가 동시에 들어오면 두 동작이 같은 연결 행을 잠근다. 그래서 폐기 이전에 발급된 토큰은 폐기 뒤에 교환할 수 없다(`tests/sql/central-admin.sh`가 검사).
- CORS(허용 출처) 목록: icheong.com, www.icheong.com, logincj74-bit.github.io, trip.icheong.com, edu.icheong.com. CORS는 권한 검사를 대신하지 않는다.

## 3. 운영 적용 순서

1. **중앙 DB**에 Edu 마이그레이션 `20261214120000_icheong_central_session.sql`을 적용한다.
   - 적용 전 확인: `select count(*) from pg_proc where proname in ('icheong_central_session','icheong_session_alive');` 결과가 0이어야 한다.
   - 적용 후 확인: 원장 계정의 Edu 관리 화면과 공지 관리가 그대로 열려야 한다. 로그인 세션이 있으면 정상이다.
2. **중앙 DB**에 이청닷컴 마이그레이션 `20261214130000_home_one_id_session.sql`을 적용한다(패치 적용 후 icheong-home 저장소에서).
   - 확인: 이청닷컴 관리자 화면 로그인, 초안 저장, 배경 사진 교체가 정상이어야 한다(home-image 함수도 같은 권한을 사용한다).
3. **Trip DB**에 `db-drafts/central-admin.sql`을 적용한다.
   - 적용 전 확인: `select to_regclass('travel_shared.central_admin_links');` 결과가 null이어야 한다.
4. **Trip DB**에 연결을 1회 등록한다. UUID는 Work가 실제 서버에서 확인한 값을 쓴다.
   `insert into travel_shared.central_admin_links(central_user_id, trip_account, note) values ('<중앙 원장 UUID>', '<Trip 운영자 UUID>', '원장 통합 관리자');`
5. **Trip Edge Function**을 배포한다.
   - 배포 명령: `supabase functions deploy travel-central-admin --no-verify-jwt`
   - Secrets
     - `CENTRAL_SUPABASE_URL=https://atgduegsperebglquevq.supabase.co`
     - `CENTRAL_PUBLISHABLE_KEY=<중앙 공개 키>`
   - Trip의 `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`는 기본 제공값을 쓴다. 중앙 service role 키는 넣지 않는다.
6. **중앙 Auth URL 설정**의 Redirect URLs에 다음 주소를 추가한다. 비밀번호 찾기 메일이 돌아올 주소다.
   - `https://icheong.com/admin/`, `https://www.icheong.com/admin/`
   - Edu 운영 주소(현재 `https://logincj74-bit.github.io/icheong-edu/`, 도메인 이전 시 `https://edu.icheong.com/`)
7. **중앙 Auth의 "Secure password change"** 설정을 확인만 한다. 설정은 바꾸지 않는다. 켜져 있으면 화면이 메일 인증 코드(nonce) 입력을 요청한다.
8. **클라이언트 배포**는 이청닷컴 → Edu → Trip 순서로 한다. Trip의 "비밀번호 찾기"는 `https://icheong.com/admin/`으로 돌아오므로 이청닷컴을 먼저 배포한다.
9. **실기기 검증** (iPhone·iPad·Android·PC)
   - 세 서비스 통합 로그인, 잘못된 비밀번호 거부
   - 비밀번호 변경을 서비스별로 각 1회 해 보고, 새 비밀번호로 세 서비스에 로그인되는지 확인
   - 이전 비밀번호 거부, 다른 기기 관리자 로그아웃 확인
   - Trip 함수 일시 차단 상태에서 "부분 완료"가 표시되고 "남은 단계 다시 시도"로 마무리되는지 확인
   - 일반 학생·학부모·Trip 회원의 로그인과 데이터가 그대로인지 확인
10. 검증이 끝난 뒤에만 다음 작업을 원장 승인으로 별도 진행한다.
    - Trip 운영자 자체 비밀번호 무력화
    - Trip 운영 기능에 통합 인증 필수 조건 추가

## 4. 롤백

- 클라이언트: 이전 버전으로 되돌려 배포한다. 기존 로그인 화면은 그대로 동작한다.
  - 이청닷컴: `admin.js?v=1.0.2`
  - Edu: `app.js?v=notices1`
  - Trip: `operator.html`에서 `icheong-one-id.*`·`central-admin.js` 스크립트 줄 제거
- Trip Edge Function: `supabase functions delete travel-central-admin`
- Trip 연결만 멈추기: `update travel_shared.central_admin_links set active = false;`
- Trip DB 전체 되돌리기 (회원·운영자 데이터에는 영향 없음)
  ```sql
  drop function public.travel_central_admin_service(jsonb);
  drop table travel_shared.central_admin_exchanges, travel_shared.central_admin_links;
  ```
- 중앙 DB: 각 마이그레이션 머리말의 "되돌리기" SQL을 실행한다. 이청닷컴 → Edu 순서로 되돌린다.
  - 이청닷컴: `home_private.is_admin` 원래 정의
  - Edu: `edu_is_admin`·`edu_admin_require` 원래 정의, 두 새 함수 삭제

## 5. 자동 로그인(SSO) — 2026-12-13 추가

이청닷컴에서 관리자 로그인을 한 번 하면, 홈페이지의 이청 Trip·이청 Edu 버튼으로 들어갈 때 비밀번호 없이 관리자로 연결된다.

### 5-1. 흐름 (OAuth 인가 코드 + PKCE 와 같은 구조)
1. 이청닷컴 홈 (`home.js`): 이 기기에 관리자 로그인 흔적(`icheong-home-auth`)이 있을 때만 버튼을 각 서비스의 `sso.html` 로 보낸다. 일반 방문자는 기존 주소 그대로.
2. 대상 `sso.html` (Edu `edu-sso.js`, Trip `trip-sso.js`)
   - 이미 관리자 세션이 살아 있으면 바로 이동 (새로고침·다시 선택 시 새 코드 없음).
   - 학생·학부모·여행 회원으로 로그인되어 있으면 **덮어쓰지 않고** 전환 여부를 묻는다.
   - 아니면 verifier·state 를 이 탭 sessionStorage 에만 두고 `https://icheong.com/sso/` 로 이동.
3. 이청닷컴 `/sso/`: 관리자 세션으로 `icheong_sso_issue` → 60초 일회용 코드 → `sso.html#code=…&state=…`.
   허용 목록 밖 주소로는 오류도 돌려보내지 않는다.
4. 대상: state 확인 → 중앙 Edge Function `icheong-sso` (code + verifier) → `icheong_sso_redeem_service`
   (행 잠금, 해시·만료·재사용·서비스·주소·PKCE·발급 세션 생존·관리자 권한 확인, 실패해도 코드 소진) → token_hash.
5. 대상: `verifyOtp` → `icheong_sso_bind` 로 이청닷컴 세션의 기기 묶음에 등록. Trip 은 이어서 기존 `travel-central-admin` 교환.

주소에는 토큰·비밀번호·verifier 를 싣지 않는다. 코드는 주소 `#` 뒤에만 있고 화면이 바로 지운다.

### 5-2. 로그아웃
| 동작 | 위치 | 서버에서 끝나는 것 |
|---|---|---|
| 이 기기에서 로그아웃 | 이청닷컴 `로그아웃`, 각 서비스 계정 설정, Edu 원장 `로그아웃`(SSO 로 들어온 경우) | 이 기기 묶음의 중앙 세션(이청닷컴 + SSO 로 만든 Edu·Trip 연결용 중앙 세션), Trip 운영자 세션 |
| 모든 기기에서 로그아웃 | 계정 설정 | 이 관리자 계정의 중앙 세션 전부(`signOut global`), Trip 운영자 세션 |

- 학생·학부모·여행 회원 세션은 끝내지 않는다. Edu 학생 로그아웃 동작은 그대로.
- Trip 은 아직 기기별 운영자 세션을 구분하지 못해 "이 기기" 로그아웃에서도 Trip 운영자 세션은 모든 기기에서 끝난다 (안전한 쪽).

### 5-3. 운영 적용 순서 (Work)
1. 중앙(atgduegsperebglquevq): `supabase/migrations/20261215090000_icheong_sso.sql`
   - 적용 전 확인: `select to_regclass('public.icheong_sso_codes');` → null
   - 적용 후: `supabase/inspect/edu_schema_inspect.sql` 결과를 `supabase/tests/expected_latest_schema.json` 과 비교
2. 중앙 Edge Function: `supabase functions deploy icheong-sso --no-verify-jwt` (추가 비밀 값 없음, 기본 SUPABASE_URL·SERVICE_ROLE_KEY 만)
3. 화면 배포 (서버가 먼저 있어야 함):
   - Edu PR 병합 → Pages (`sso.html`, `edu-sso.js`, `icheong-sso.js`)
   - Trip PR 병합 → Pages (`sso.html`, `trip-sso.js`, `icheong-sso.js`)
   - 이청닷컴: `docs/patches/icheong-home-sso.patch` 를 main(70b19dd)에 적용 → 병합 → Pages (`/sso/`)
   - 이청닷컴을 마지막에 배포해야 버튼이 아직 없는 sso.html 로 가지 않는다.
4. 실제 확인 (원장 계정, iPhone·iPad·Android·PC)
   - 이청닷컴 관리자 로그인 → 홈으로 → 이청 Edu → 원장 관리 보임, 비밀번호 입력 없음
   - 홈으로 → 이청 Trip → 운영자 로그인 상태
   - 새로고침·뒤로/앞으로, Trip → 이청닷컴 → Edu, Edu → 이청닷컴 → Trip
   - 이청닷컴 로그아웃 → Edu 원장 기능이 바로 막힘, Trip 운영 화면이 로그인 화면으로
   - 학생 계정으로 로그인된 Edu 에서 버튼 → 전환 질문이 나오고 "계속"을 누르면 학생 로그인 유지
5. 예정 도메인(edu.icheong.com, trip.icheong.com)은 이미 허용 목록에 있다. 연결되면 코드 변경 없이 동작한다.

### 5-4. 롤백
- 이청닷컴: 패치 되돌리기(`git revert`) 후 배포 → 버튼이 기존 주소로 돌아간다 (가장 먼저, 이것만으로 SSO 진입이 멈춤).
- Edu·Trip: PR 되돌리기 후 배포. 기존 로그인·ONE ID 계정 설정은 그대로 동작.
- 함수: `supabase functions delete icheong-sso`
- DB: 마이그레이션 머리말의 되돌리기 SQL (표·함수 삭제, 기존 데이터 영향 없음).
