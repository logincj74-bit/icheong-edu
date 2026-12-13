# 이청 통합 관리자 인증 설계 (이청닷컴 · 이청 Edu · 이청 Trip)

작성: Claude, 2026-12-13. **설계 단계 문서** — 코드·DB·운영 설정 변경 없음.
기준: icheong-edu main `08977c8`, icheong-home main `7da0dfd`, travel-app main `4dd8ebe`.

## 1. 확인한 현재 구조 (소스 기준)

| 서비스 | Supabase 프로젝트 (소스에 적힌 주소) | 관리자 판단 | 비밀번호 변경·재설정 |
|---|---|---|---|
| 이청닷컴 | `atgduegsperebglquevq` | `public.home_admins(user_id)` | 관리자 화면 로그인(`signInWithPassword`) |
| 이청 Edu | `atgduegsperebglquevq` (같은 프로젝트) | `public.edu_admins(user_id)` | `resetPasswordForEmail` → `updateUser` (v0.4.3·#25) |
| 이청 Trip | `uuyqhqeautyfveprfjxb` (`auth-client.js` 3행) | `travel_shared.app_operator(account)` | `account-native.js` (`resetPasswordForEmail`, `updateUser`), 운영자 복구 코드(`travel-password` Edge Function, 운영 미적용) |

- 이청닷컴과 Edu는 **같은 인증 서버(auth.users)** 를 쓴다. 원장 계정 UUID 하나를 `home_admins`와 `edu_admins`에 함께 넣으면, 비밀번호는 이미 하나이고 어디서 바꿔도 둘 다 적용된다.
- Trip은 **다른 인증 서버**다. 같은 이메일로 가입했더라도 계정·비밀번호가 따로 있다.
- 세 서비스 모두 관리자를 UUID 표로 서버에서 판단한다 (이메일·메타데이터 아님).
- **미확인:** 운영 중인 Trip 프로젝트가 소스의 `uuyqhqeautyfveprfjxb`와 같은지, 어느 조직 소속인지. Claude 세션은 Supabase 접속이 차단되어 확인하지 못했다. 확인 전에는 Trip 쪽을 바꾸지 않는다.

## 2. 선택한 방식: 중앙 인증 + Trip 세션 교환

- **중앙 인증 서버 = `atgduegsperebglquevq`** (이청닷컴·Edu 공용). 관리자 비밀번호는 여기 한 곳에만 있다.
- 이청닷컴·Edu: 지금 구조 그대로. 원장 UUID를 `home_admins`·`edu_admins`에 등록한다.
- Trip: 운영자 로그인만 중앙 인증으로 바꾼다. 일반 회원 로그인·복구는 그대로 둔다.
  1. Trip 운영자 화면 "이청 통합 관리자로 로그인" → 중앙 프로젝트(공개 키)로 `signInWithPassword`.
  2. 받은 중앙 access token을 Trip Edge Function `travel-central-admin`(새로 작성)에 보낸다.
  3. 함수가 중앙 서버에 `GET /auth/v1/user`로 토큰을 검증한다 (서명·만료·세션 폐기 반영. 위조·만료 토큰은 401).
  4. 중앙 UUID가 Trip의 새 표 `travel_shared.central_admin_links(central_user_id, trip_account)`에 있고, `trip_account`가 `app_operator`에 있을 때만 통과.
  5. 함수가 Trip service role로 `auth.admin.generateLink({type:'magiclink'})`를 만들어 `token_hash`만 돌려주고, 화면이 Trip `verifyOtp`로 Trip 세션을 받는다.
  6. 이후 Trip 운영 기능은 지금과 같은 `travel_operator`·`app_operator` 검사를 그대로 쓴다.
- 이 방식을 고른 이유
  - 비밀번호·해시를 복제하지 않는다. Trip은 비밀번호를 받지 않고 중앙 토큰만 검증한다.
  - Trip 회원 계정·데이터·기존 RPC를 바꾸지 않는다 (운영자 진입 경로만 추가).
  - 권한은 서비스마다 독립 (`home_admins` / `edu_admins` / `app_operator`+링크).
- 고려했다가 제외한 방식
  - Trip 회원을 중앙으로 옮기기: 기존 Trip 로그인·복구·데이터 연결을 깨뜨릴 위험.
  - Supabase 서드파티 인증으로 중앙 JWT를 Trip이 직접 신뢰: 지원 대상(Clerk·Auth0·Firebase·Cognito·WorkOS)에 다른 Supabase 프로젝트가 있는지 공식 문서로 확인하지 못함.
  - 비밀번호 변경 시 Trip 비밀번호도 함께 바꾸기: 비밀번호 복제 금지 원칙 위반.

## 3. Trip 운영자 계정의 기존 비밀번호

"이전 비밀번호로 신규 로그인 불가"를 지키려면 Trip 운영자 계정이 Trip 자체 비밀번호로 로그인할 수 없어야 한다.
- 링크 등록 후 Trip 운영자 계정의 비밀번호를 서버에서 무작위 값으로 바꾸고 원문은 버린다 (Work가 운영에서, 원장 승인 후). 계정·데이터는 삭제하지 않는다.
- Trip 로그인 화면은 운영자 계정이 일반 로그인에 성공해도 운영 기능을 열지 않고 통합 로그인을 안내한다 (`travel_operator`의 operator 판단에 "최근 통합 인증" 조건 추가 — 4절).

## 4. 세션 정책

- 비밀번호 변경 화면(세 서비스 공통 "계정 설정")
  - 현재 비밀번호로 다시 로그인해 재인증 → `updateUser({password})` → `signOut({scope:'others'})`로 중앙의 다른 세션 폐기 (이청닷컴·Edu 동시 적용).
  - 이어서 Trip 함수 `travel-central-admin` `action:'revoke'`를 새 중앙 토큰으로 호출 → 함수가 링크된 Trip 계정의 모든 Trip 세션을 `auth.admin.signOut`으로 폐기.
- Trip 운영 기능은 `central_admin_links.verified_until`(교환 시 12시간)까지만 허용. 만료되면 다시 통합 로그인.
- 비밀번호 찾기: 중앙 프로젝트의 기존 재설정 메일(Edu와 같은 Resend 경로)을 사용. Trip 운영자 화면의 "비밀번호 찾기"도 중앙으로 연결.

## 5. 새로 만들 것 (구현 단계, 원장 승인 후)

| 저장소 | 변경 | 담당 제안 |
|---|---|---|
| travel-app | `supabase/functions/travel-central-admin` (exchange·revoke), `central_admin_links` 표·RLS, `travel_operator` 조건 추가, 운영자 화면 통합 로그인·계정 설정 | Claude 구현 → Work 검토·적용 |
| icheong-edu | 관리자 화면 "계정 설정" (재인증·비밀번호 변경·다른 세션 폐기·Trip revoke 호출) | Work 화면 / Claude 필요 시 RPC |
| icheong-home | 관리자 화면 "계정 설정" (Edu와 같은 흐름) | Work (Claude 세션은 이 저장소 push 권한 없음) |
| 중앙 프로젝트 | DB 변경 없음. 원장 UUID를 `home_admins`·`edu_admins`에 등록만 | Work |

Trip 함수 비밀 값: `CENTRAL_SUPABASE_URL`, `CENTRAL_PUBLISHABLE_KEY` (공개 키), Trip `SUPABASE_SERVICE_ROLE_KEY`(이미 있음). 중앙 service role 키는 Trip에 두지 않는다.

## 6. 검증 계획 (구현 PR에서)

- 같은 중앙 계정으로 세 서비스 관리자 진입, 비밀번호 변경 후 세 곳 모두 새 비밀번호만 통과
- 이전 비밀번호·Trip 자체 비밀번호로 운영 기능 진입 불가
- 위조·만료·폐기된 중앙 토큰 401, 링크 없는 중앙 계정 403, 일반 Trip 회원 영향 없음
- 일반 회원의 `central_admin_links`·`app_operator` 직접 접근 차단
- 기존 Trip 회원 로그인·복구·여행·일기·사진, Edu 학생 성적 그대로
- iPhone·iPad·Android·PC 실기기 확인 (Work)

## 7. 원장·Work가 먼저 확인할 것

1. 운영 Trip 프로젝트 ref와 소속 조직 (대시보드 확인). 소스의 `uuyqhqeautyfveprfjxb`와 다르면 알려 주기.
2. 원장 중앙 계정 UUID, Trip 운영자 계정 UUID (`travel_shared.app_operator`).
3. Trip 운영자 계정의 자체 비밀번호 무력화(3절) 승인 여부.
4. 이청닷컴 저장소에 Claude GitHub 앱 권한 추가 여부 (지금은 push 거부).
