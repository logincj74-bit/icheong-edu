# 이청 Edu 출시 최종 준비 — 운영 적용·검증·복구 (Claude 담당분)

기준 main `469013a` (v0.4.7 체험판, #59 병합, 출시 마이그레이션 4개 운영 적용 완료).
이 문서의 모든 운영 작업(SQL 실행, 설정 변경, DNS, 게시)은 일반 ChatGPT가 원장 승인 후 수행한다.

## 0. 필수 준수 사항 (원장 지시, 2026-12-14)

1. 운영 DB 백업은 schema / data-only / role-only를 각각 따로 만들고, Storage 첨부파일도 따로 보존한다(5-1).
2. DB 비밀번호와 실제 백업 파일은 GitHub와 대화창에 남기지 않는다.
3. 도메인 전환 전에 Supabase Redirect URLs에 `https://edu.icheong.com/`을 정확히 추가한다. 기존 Site URL은 유지한다(4-1 ①).
4. 순서를 지킨다: GitHub Verified domains TXT 소유권 확인 → CNAME 설정 → Pages Custom domain → Enforce HTTPS(4-1 ②~④).
5. 도메인 전환과 같은 날 이청닷컴의 Edu 연결 주소를 바꾸고, 실제 SSO를 검증한다(4-1 ⑥).
6. 도메인 변경 후 기존 사용자에게 재로그인 방법과 홈 화면 앱 재설치 방법을 안내한다(4-2).
7. 네이티브 인증 2단계는 실제 Play 앱 서명 SHA-256과 Apple Team ID가 발급된 뒤에 진행한다. .well-known 제공 방식과 Apple CDN 수용 여부를 확인한다(4-3).
8. Supabase 유료 요금제 전환은 원장 승인 없이 하지 않는다. 무료 요금제에서 쓸 수 있는 비밀번호 보호 강화 방안을 검토한다(2-3).
9. 화면 롤백과 DB 롤백을 구분한다. 화면 롤백을 위해 운영 데이터를 삭제하지 않는다(5-2).
10. 롤백 SQL의 데이터 보호 조건을 유지한다. 기존 마이그레이션은 재실행하지 않는다(5-2).
11. 운영 기능 검증에 쓴 합성 자료와 테스트 계정은 검증이 끝나면 안전하게 정리한다(6).
12. 아직 접근할 수 없는 MBTI 원문과 공식 입시자료는 추정하지 않는다(1).

## 1. 항목별 상태

| 항목 | 이번 결과 | 남은 일 |
|---|---|---|
| C1 MBTI 이전 | 도구는 #48에 있다(내보내기 SQL v2, 검증 보고서, `edu_admin_import_mbti`). 실제 대조는 하지 못했다. 청라 원본은 비공개 DB(heghuzbppjzxixecuuwd)에 있고, 청재영어 소스는 GitHub에 없어 이 환경에서 접근할 수 없다. | 일반 ChatGPT가 비공개 환경에서 `docs/MBTI_MIGRATION.md` 순서대로 실행한다. 청재 구성 비교는 Work의 `docs/release/ENGLISH_MBTI_SOURCE_REVIEW.md` 참고 |
| C2 공식 입시자료 | 하지 못했다. 이 환경 네트워크가 어디가·대교협·교육부·대학 입학처를 모두 차단한다(proxy 403). 공식 원문 없이 값을 넣지 않았다. | 공식 원문에 접근할 수 있는 쪽이 `docs/templates/admissions-*.csv`로 수집한다 → `scripts/admissions-csv-to-json.mjs` → `edu_admin_import_admissions(payload, true)` 미리보기(dry-run) → 원장 검토 → 적용 |
| C3 브리핑 자동화 | 코드·테스트 완료(#50). 원장 결정에 따라 수동 경로(`edu_admin_ingest_briefing`)로 운영한다. Edge Function 배포 여부는 운영 확인이 필요하다. | 3장 |
| C4 운영 보안 | 읽기 전용 운영 점검 스크립트를 추가했다. 로컬에서 정상 상태 33항목 ok를 확인했고, 일부러 망가뜨린 4종을 모두 검출했으며, 데이터는 바뀌지 않았다. | 2장 |
| C5 도메인·네이티브 | 적용 절차와 영향 분석(4장) | DNS·Pages·Auth 설정(일반 ChatGPT), 서명 값(원장) |
| C6 보존·복구 | 되돌리기 SQL과 검증을 추가했다. 데이터가 있으면 되돌리기를 거부하고, 데이터를 비우면 되돌린다. 기존 데이터 9종이 보존되고 다시 적용할 수 있음을 확인했다. | 5장 |

## 2. 운영 보안 점검 (C4)

### 2-1. 읽기 전용 점검 — `supabase/inspect/production_launch_check.sql`
- 실행 방법: Supabase SQL Editor에 파일 전체를 붙여 넣고 실행한다. 결과는 `check / ok / detail` 표이고, `ok = false`가 위에 정렬된다.
- 점검 항목
  - 신규·기존 테이블 존재와 RLS
  - 버킷 비공개, 정책 4개, 모든 버킷의 익명 쓰기 정책 없음
  - SECURITY DEFINER search_path 고정
  - anon 실행 함수가 공개 조회 함수뿐인지
  - 내부 함수와 `edu_ingest_briefing`을 service_role만 실행할 수 있는지
  - 관리 함수가 모두 원장 확인을 하는지, anon 쓰기가 없는지
  - 탈퇴 시 연쇄 삭제, 이메일 가림 형식
  - 익명 역할: 관리 함수와 개인 테이블 차단, 공개 자료만 조회, 공개 자료 첨부만 조회, 업로드 차단
  - 회원 역할(존재하지 않는 UUID, 원장 이메일 위조): 관리 함수 차단, 다른 회원 성적·목표·프로필 0건, 게시 자료와 그 첨부만 조회, 업로드 차단
- 안전
  - 회원과 인증 정보를 만들거나 바꾸지 않는다.
  - 업로드 차단 확인은 하위 트랜잭션 안에서 하고 즉시 되돌린다.
  - 출력에는 건수와 가림 형식만 있다.
- 운영 첫 실행 결과(2026-12-14, 일반 ChatGPT): 33개 중 32개 통과. 남은 1개는 같은 DB를 쓰는 이청닷컴의 공개 조회 함수
  `home_image_readable(text)`, `home_public_read()`였다. 이 둘만 **정확한 서명**으로 허용 목록에 추가했다(권한은 그대로).
  서명이 다르거나 새로 생긴 함수는 계속 실패로 잡힌다(`launch_check_test.sh` 회귀 검사).
- 스키마 대조: 기존 `supabase/inspect/edu_schema_inspect.sql` 결과를 `supabase/tests/compare_schema.py`로 `expected_latest_schema.json`과 비교한다.

### 2-2. 원장 권한 쓰기 점검 (승인된 합성 계정, 화면에서)
1. 학습자료
   - 초안을 저장한다.
   - 합성 PDF를 첨부한다.
   - 게시한다.
   - 비로그인 창에서 공개 자료와 첨부(서명 URL)가 열리는지 본다.
   - 회원 전용 자료는 비로그인에서 보이지 않아야 한다.
   - 게시 → 수정하면 초안으로 바뀌는지 본다.
   - 휴지통 → 복원 → 휴지통 → 영구삭제를 한다. 응답의 `files`가 Storage에서 지워졌는지 확인한다.
2. 회원 관리
   - 목록의 이메일이 가려져 있는지 본다.
   - 합성 회원에게 '모든 기기 로그아웃'을 실행하고, 작업 기록에 남는지 본다.
   - 원장 계정을 대상으로 하면 거부되는지 본다.
3. 통계: 실제 건수만 나오고 `unavailable` 항목이 '미연동'으로 표시되는지 본다.
4. 정리
   - 점검 후 합성 자료를 영구삭제한다.
   - 합성 회원은 앱의 회원 탈퇴로 지운다. 6장 조건을 따른다.

### 2-3. 유출 비밀번호 보호 경고 (Security Advisor `auth_leaked_password_protection`)
- 해결 방법: Auth → Providers → Email(또는 Attack Protection)에서 Leaked password protection을 켠다. 켜면 가입이나 비밀번호 변경 때 HaveIBeenPwned에 등록된 비밀번호를 거부한다.
- 조건
  - Supabase 문서상 **Pro 요금제 이상** 기능이다. 현재 운영은 Free 요금제다.
  - 따라서 켜려면 요금제 변경, 즉 결제가 필요하다. 원장이 결정할 일이고, 임의로 진행하지 않는다.
  - 참고: https://supabase.com/docs/guides/auth/password-security
  - 이 환경에서는 supabase.com이 차단돼 문서를 다시 확인하지 못했다. 적용 전에 대시보드에서 확인한다.
- Free 요금제에서 쓸 수 있는 대안
  - 최소 비밀번호 길이를 올린다(현재 값 확인 필요).
  - 비밀번호 요구 조건(문자 종류)을 켠다.
  - 둘 다 기존 회원에게는 다음 비밀번호 변경 때부터 적용된다.

## 3. 브리핑 자동화 (C3)
- 현재 운영: 수동 경로. 원장이 관리자 화면에 자동화 결과 JSON을 붙여 넣는다 → `edu_admin_ingest_briefing` → 비공개 초안 → 원장이 게시한다.
- Edge Function `edu-briefing-ingest`는 운영에 **미배포**다(2026-12-14 일반 ChatGPT 확인). 소스는 `supabase/functions/edu-briefing-ingest`에 있다. 수동 경로만 쓰는 동안에는 배포하지 않아도 된다.
  - 배포한다면 `EDU_INGEST_TOKEN`(32자 이상)을 Secrets에만 설정하고 `--no-verify-jwt`로 배포한다.
  - 토큰이 없으면 함수는 모든 요청을 503으로 거부한다.
- 운영 확인 SQL(읽기 전용)
  - 기록 구성: `select status, channel, count(*) from public.edu_briefing_ingest_log group by 1, 2;`
  - 같은 주의 중복 브리핑: `select week_start, count(*) from public.edu_briefings group by 1 having count(*) > 1;` (0행이어야 정상. `week_start`에 unique 제약이 있다)
- 이미 검증한 동작(로컬 phase 14): request_id 재전송 시 이전 결과 반환, 다른 내용으로 같은 request_id를 쓰면 거부, 실패 기록과 같은 request_id 재시도, 원장이 작업한 주는 `locked`, 동시 요청 16개 → 브리핑 1건

## 4. 도메인 edu.icheong.com (C5)

### 4-1. 적용 순서 (일반 ChatGPT, 원장 승인 완료 항목)
1. **사전 설정 — 끊김 방지**
   - Supabase Auth → URL Configuration → Redirect URLs에 `https://edu.icheong.com/`을 **정확히** 추가한다. 와일드카드는 쓰지 않는다.
   - Site URL은 바꾸지 않는다.
2. **도메인 소유 확인(권장)**: GitHub 계정 Settings → Pages → Verified domains에서 `icheong.com`을 TXT 레코드로 확인한다. 남이 같은 서브도메인을 가로채는 것을 막는다.
3. **DNS**: `edu` CNAME → `logincj74-bit.github.io` (경로 없음, 끝 점은 업체 규칙에 따른다). 기존 `edu` A·AAAA·CNAME 레코드가 있는지 먼저 확인한다.
4. **Pages**: 저장소 Settings → Pages → Custom domain에 `edu.icheong.com`을 저장한다.
   - 이 저장소는 Pages 배포 워크플로가 없어 브랜치에서 배포하는 방식이다. 저장하면 main에 `CNAME` 파일 커밋이 생긴다.
   - 인증서가 발급되면 Enforce HTTPS를 켠다.
5. **확인**
   - `https://edu.icheong.com/`이 열리는지 본다.
   - `https://logincj74-bit.github.io/icheong-edu/`가 새 주소로 301 이동하는지 본다.
   - 가입 메일, 재설정 메일, SSO, 관리자, 탈퇴를 합성 계정으로 확인한다.
6. **이청닷컴 연결 주소 변경**: 이청닷컴 관리자의 서비스 설정(`home-config` / DB 홈 콘텐츠)과 `index.html`의 Edu 링크를 `https://edu.icheong.com/`으로 바꾼다. 이유는 4-2 SSO 항목 참고.

### 4-2. 영향 분석 (소스 확인 결과)
| 영역 | 영향 | 조치 |
|---|---|---|
| SSO | 서버 허용 목록(`icheong_sso_redirect_ok`), 중앙 Edge Function(`icheong-sso` handler), Trip `travel-central-admin`, 이청닷컴·Trip의 `icheong-sso.js`, 홈 `SSO_BASES`에 `edu.icheong.com`이 **이미 있다** | 코드 변경은 필요 없다. 다만 이청닷컴 링크가 github.io 주소로 남아 있으면, 코드를 github.io `sso.html` 기준으로 발급한 뒤 301로 새 주소에 도착한다. 이때 redirect_uri가 맞지 않을 수 있다. **4-1의 6번(링크 변경)을 도메인 전환과 같은 날 하고**, 전환 직후 SSO를 실제로 확인한다 |
| 메일 인증·재설정(웹) | 웹 복귀 주소가 `new URL('./', location.href)`라서 새 도메인에서는 `https://edu.icheong.com/`이 된다 | 4-1의 1번(Redirect URLs 추가)을 **먼저** 해야 한다. 안 하면 Site URL(github.io)로 보내지고, 301을 거쳐 도착은 한다 |
| 메일 인증·재설정(앱) | `native-auth-config.js`의 `WEB_AUTH_RETURN`이 github.io 주소다. 301로 새 도메인에 도착한다 | 동작은 유지된다. 정리할 때 새 주소로 바꾼다(Work) |
| 로그인 세션 | 브라우저 저장소는 출처별로 분리된다. **기존 웹 사용자는 새 주소에서 한 번 다시 로그인해야 한다.** 임시 저장 입력(draft)도 옛 출처에 남는다 | 전환 공지에 "다시 로그인" 안내를 넣는다. 서버 데이터는 영향이 없다 |
| PWA | 홈 화면에 설치된 앱은 옛 출처(github.io) 기준이다. 실행하면 301로 브라우저 화면이 열릴 수 있다 | 새 주소에서 다시 설치하도록 안내한다. 서비스워커는 출처별이라 새 도메인에서 새로 설치된다 |
| 네이티브 앱 | 앱 번들은 로컬 파일이라 영향이 없다 | 없음 |
| `.well-known` | 이 저장소에는 `.nojekyll`이 없다. Jekyll은 점(.)으로 시작하는 폴더를 배포하지 않는다 | 2단계(App Links)에서 `.nojekyll`을 추가하거나 `_config.yml`에 `include: [".well-known"]`을 넣는다. Jekyll 문법을 쓰는 파일이 없는지 확인한 뒤 적용한다 |

### 4-4. 전환 호환성 재점검 (2026-12-14, 소스 변경 없음)
- 자동 검사 `tests/domain-compat.test.mjs`(npm test 포함)
  - 웹 인증 복귀 주소가 두 주소 모두 그 주소의 루트로 계산된다.
  - manifest `start_url`·`scope`·아이콘과 서비스워커가 상대 경로다.
  - 화면 파일에 `/icheong-edu/` 고정 경로가 없다(예외: SSO 허용 목록, 네이티브 복귀 주소).
  - SSO 허용 목록이 화면·DB 함수·Edge Function 에서 두 주소를 같게 허용하고 와일드카드가 없다.
- 서비스워커: 화면 이동은 네트워크 우선이라 옛 주소에 남은 서비스워커도 301 이동을 따라간다. 옛 캐시는 공개 화면 파일뿐(성적·토큰 없음)이며 옛 출처에 남아도 위험이 없다. 실제 기기 확인은 전환 당일 필요하다.
- 메일 링크: 기본(implicit) 방식이라 토큰이 주소의 # 뒤에 붙는다. 301 이동에서도 브라우저가 # 부분을 유지한다. 전환 전 받은 메일 링크는 Redirect URLs 에 옛 주소가 남아 있어야 동작하므로 **옛 주소를 지우지 않는다**.
- 실패 시 복구: Pages Custom domain 을 비우면 github.io 주소로 돌아간다(main 의 `CNAME` 파일 삭제 커밋 포함). DNS·Redirect URLs 는 추가만 했으므로 그대로 둬도 기존 주소에 영향이 없다. 이청닷컴 링크만 옛 주소로 되돌린다. DB 는 건드리지 않는다.
- 이청 Trip·이청닷컴: 이 저장소 변경이 없으므로 영향 없음. 공용 Supabase 의 Redirect URLs 추가는 다른 서비스 주소를 바꾸지 않는다.
- 토큰 노출: 복귀 주소에 비밀번호·service role 키를 넣는 경로는 없다. SSO 는 일회용 코드 + PKCE, 정확한 주소 일치만 허용한다(기존 검증 유지).

### 4-3. App Links / Universal Links 2단계 적용 조건
아래가 **모두** 갖춰져야 적용할 수 있다. 하나라도 없으면 1단계(웹에서 메일 처리)를 유지한다.
1. `https://edu.icheong.com`이 HTTPS로 응답하고, 리디렉트 없이 `/.well-known/*`이 200을 돌려준다.
2. Play 앱 서명 SHA-256: Play Console 앱 등록 후 발급된다. **현재 미발급.** 디버그 키 지문을 운영 assetlinks에 넣지 않는다.
3. Apple Team ID: Apple Developer Program 가입 후 발급된다. **현재 미발급.**
4. `assetlinks.json`이 `application/json`으로 제공된다. GitHub Pages는 .json을 그렇게 제공한다.
5. `apple-app-site-association`(확장자 없음): GitHub Pages는 헤더를 바꿀 수 없어 `application/octet-stream`으로 제공될 가능성이 있다. Apple이 이를 받아들이는지는 **실제 배포 후 Apple CDN 조회로 확인해야 한다**: `https://app-site-association.cdn-apple.com/a/v1/edu.icheong.com`. 받아들이지 않으면 헤더를 설정할 수 있는 호스팅이 필요하다.
6. Supabase Redirect URLs에 `https://edu.icheong.com/auth/confirm.html`과 `https://edu.icheong.com/auth/reset.html`을 정확히 추가한다.

가짜 값이나 디버그 값으로 2단계를 먼저 켜지 않는다.

## 5. 백업·복구·되돌리기 (C6)

### 5-1. 백업 (운영 작업 전 매번)
- 운영은 Free 요금제라 **자동 백업이 없다**(기존 확인). 작업 전에 직접 백업한다.
  - `supabase db dump --db-url "$DB_URL" -f schema.sql`
  - `supabase db dump --db-url "$DB_URL" --data-only -f data.sql`
  - `supabase db dump --db-url "$DB_URL" --role-only -f roles.sql`
  - `DB_URL`(비밀번호 포함)은 셸 변수로만 쓴다. 파일·GitHub·대화에 남기지 않는다.
  - 백업 파일에는 회원 개인정보가 있다. 원장 PC 등 비공개 장소에만 보관하고, GitHub에 올리지 않는다.
- Storage 파일(`edu-materials`)은 DB 덤프에 들어가지 않는다.
  - 대시보드에서 내려받거나, `supabase storage cp -r ss:///edu-materials ./edu-materials-backup --experimental`로 백업한다.
- 필요한 권한: 프로젝트 Owner/Administrator만 DB 비밀번호(Project Settings → Database → Connection string)를 쓸 수 있다.
  비밀번호를 모르면 재설정해야 하는데, 재설정하면 그 비밀번호를 쓰는 다른 연결이 끊긴다. 재설정은 원장 승인 후에만 한다.
  Free 요금제에서는 대시보드 백업 다운로드가 없으므로 CLI dump가 유일한 전체 백업 방법이다.
- 백업 확인
  1. 운영에서 `supabase/inspect/backup_verify.sql`을 실행한다. 읽기 전용이다. 테이블별 행 수와 내용 지문(md5)을 만들고, auth는 id·인증일·가입일만, Storage는 파일 목록만 본다. 이메일은 출력하지 않는다.
  2. 백업을 로컬 PostgreSQL에 `roles → schema → data` 순서로 복원한다.
  3. 복원한 DB에서 같은 SQL을 실행한다.
  4. 두 결과 표가 한 줄도 다르지 않아야 한다.
  - 이 절차는 로컬에서 검증했다(`backup_verify_test.sh`: pg_dump 복원 후 25개 지문 일치, 한 행만 바꿔도 불일치 검출).
- Storage 파일 내용은 내려받은 파일 수·크기를 위 목록 지문과 대조한다.
- 보완(C2): 데이터 지문만으로는 RLS·정책·함수·권한이 빠진 복원을 찾지 못한다. 아래 두 가지를 함께 한다.
  1. `supabase/inspect/schema_fingerprint.sql` 을 운영·복원 DB 에서 실행해 11줄(테이블·RLS, 열, 제약, 인덱스, 정책 public/storage, 함수 본문·definer·설정, 함수 권한, 테이블 권한, 트리거, 버킷)이 모두 같은지 본다.
     - 식은 괄호를 빼고 비교한다(복원 때 AND 괄호만 바뀌는 정상 차이).
     - role-only 백업을 먼저 복원하지 않으면 8·9번 권한 줄이 달라진다. 그것이 role 백업 누락 신호다.
  2. Storage: 운영에서 `supabase/inspect/storage_manifest.sql` → storage.json, 내려받은 폴더와 `node scripts/storage-backup-verify.mjs --manifest storage.json --dir 폴더 --out storage-verify.json`.
     - 빠진 파일, 목록에 없는 파일, 크기, MD5(단일 업로드 eTag 일 때만)를 확인하고 파일별 SHA-256 을 기록한다. 이 기록은 원장 PC 에만 둔다(파일 이름 포함).
  - 판정 기준: 데이터 지문(backup_verify.sql) + 스키마 지문 + Storage 대조가 모두 일치해야 "백업 검증 완료"다. 하나라도 빠지면 부분 복원으로 본다.
- 검증 범위의 한계
  - 합성 검증만 끝났다(`backup_verify_test.sh`: pg_dump 복원 일치, 데이터 변경·테이블 누락·정책 삭제·함수 권한 회수·RLS 해제 감지). **실제 운영 백업과 복원 검증은 아직 없다.** Work 가 실제로 하기 전까지 "복구 검증 완료"로 쓰지 않는다.
  - auth 는 id·인증일·가입일만 비교한다. 비밀번호 해시·세션·토큰 일치는 확인하지 않으며 출력하지도 않는다. 복원 후 실제 로그인 1회로 확인한다.
  - DB 밖에 있는 설정은 백업에 없다: Auth 설정(Site URL·Redirect URLs·메일 템플릿·SMTP), Edge Function 코드와 비밀 값(SSO 서명 키 등), Pages·DNS. 코드는 GitHub 에, 설정 값은 화면 캡처나 목록으로 원장 비공개 보관한다. 비밀 값 자체는 적지 않고 "있음"만 기록한다.
  - Storage eTag 가 여러 조각 업로드 형식이면 MD5 를 비교할 수 없어 크기·SHA-256 기록만 남는다.

### 5-2. 되돌리기
- **화면 문제**: Pages만 되돌린다(병합 커밋 revert). DB와 운영 데이터는 그대로 둔다. 새 API는 화면이 부르지 않으면 영향이 없다.
- **DB 문제**: `supabase/rollback/20261217_launch_rollback.sql`을 쓴다.
  - 학습자료, 이력, 작업 기록, 수신 기록, 첨부, 기질 운영 참고 데이터가 있으면 **거부하고 아무것도 바꾸지 않는다.**
  - 데이터가 없을 때만 4개 마이그레이션을 역순으로 되돌린다.
  - 기존 회원·성적·목표·목표 대학·공지·브리핑·입시자료·MBTI는 그대로다(phase 17이 9종 확인).
  - 다시 적용하려면 마이그레이션 4개를 원래 순서로 실행한다.
- 데이터가 있는데 DB를 되돌려야 하면: 5-1 백업 → 원장 승인 → 해당 행 정리(첨부는 Storage에서 먼저) → 되돌리기 순서로 한다.
- 기존 마이그레이션은 다시 실행하지 않는다.

## 6. 합성 테스트 계정 정리 조건
- 정리 방법: 앱의 회원 탈퇴(`delete_my_account`)를 쓴다.
  - 그 계정의 프로필·성적·목표·목표 대학이 연쇄 삭제된다.
  - 작업 기록의 대상 칸과 학습자료 작성자 칸은 비워진다(security_audit 7번, management_api 6번 검증).
- 조건
  - 원장 계정(`edu_admins`)은 정리 대상이 아니다.
  - 정리하기 전에 그 계정이 원장 화면 검증에 더 필요한지 확인한다.
  - 합성 계정이 만든 브리핑·학습자료·입시자료는 회원 탈퇴로 지워지지 않는다. 관리자 화면에서 휴지통 → 영구삭제로 따로 정리한다.
  - 점검 SQL은 계정을 만들지 않으므로 정리할 것이 없다.
- 확인 SQL(읽기 전용): `select count(*) from auth.users where email like '%+edu-test%';`
  - `+edu-test`는 예시다. 실제로 쓴 합성 계정 별칭 규칙으로 바꾼다.
  - 결과는 건수만 본다.
