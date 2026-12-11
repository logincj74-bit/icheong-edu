# 이청 Edu 개발 인계서

## 개인정보 처리방침 기술 증빙 (2026-12-12, 한국시간)

- 확인 기준은 main `d3fbd17` (v0.4.2 윈터 파일럿). 이번 변경은 인계 문서만 대상으로 하며 앱·운영 설정·DB에는 변경 없음.
- Edu Supabase 프로젝트는 관리 API에서 `ap-northeast-2`(서울), `ACTIVE_HEALTHY`로 확인했다. Free 플랜 및 Auth 감사 로그의 DB 저장 비활성화는 기존 운영 확인 기록을 근거로 한다. [FAQ](https://supabase.com/legal/privacy-resources/data-residency-and-transfers-faq)는 DB와 Auth를 프로젝트 리전에서 호스팅하고 플랫폼 운영 로그는 EU 데이터센터에서 수집·저장한다고 명시한다. Free API·DB 로그 기준은 1일이며, Auth 감사 로그의 DB 저장 설정과 별개다. [로그 문서](https://supabase.com/docs/guides/observability/logs)
- Supabase 표준 [이용약관](https://supabase.com/terms)은 AWS Marketplace 외 일반 계약의 상대방을 Supabase Pte. Ltd.(싱가포르)로 지정한다. FAQ는 미국 Supabase, Inc.의 지원·운영 역할과 개인정보 문의처 `privacy@supabase.io`를 명시한다. 운영자가 Supabase 웹사이트 직접 가입을 확인했다. 표준 약관 기준 Edu 계약 법인은 Supabase Pte. Ltd.로 기록한다. EU 내 세부 저장 국가 및 실제 지원 접근 국가는 확인이 필요하다. [재수탁자 목록(2026-10-12)](https://supabase.com/legal/subprocessor-list/October-12-2026.pdf)은 공급자 전체 목록이며 Edu의 각 데이터 경로에 적용되는 범위는 별도 확인이 필요하다.
- Resend의 Edu 인증메일 발신 도메인 `mail.icheong.com`은 대시보드에서 Verified, Tokyo (`ap-northeast-1`)로 확인했다. [발송 리전 문서](https://resend.com/docs/dashboard/domains/regions)는 메타데이터·로그·API 기록을 발송 리전과 관계없이 미국에 저장한다고 명시한다. [DPA](https://resend.com/legal/dpa)상 처리자는 Plus Five Five, Inc.이고 개인정보 연락처는 `privacy@resend.com`이다. 메일 발송 기록 30일과 수신거부 목록은 기존 운영 확인을 근거로 한다. [재수탁 목록](https://resend.com/legal/subprocessors)에 TypeSafe가 포함되며 Edu 메일의 적용 범위는 미확인이다.
- [GitHub Pages 문서](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)는 방문 IP의 보안 목적 보관을 명시한다. [일반 개인정보 정책](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement)은 미국을 포함한 여러 처리 지역을 안내한다. Pages 전용 보관 기간과 처리 위치는 미확인이다. jsDelivr는 Supabase 클라이언트 스크립트를 제공한다. [DPA](https://www.jsdelivr.com/documents/data-processing-agreement.pdf)에서 Volentio JSD Limited를 확인했다. 실제 CDN 처리 국가, 기간 및 Edu에 적용될 역할은 확인이 필요하다.
- [Supabase Free 플랜](https://supabase.com/kb/faqs/platform/free-plan-backups)에는 자동 DB 백업이 제공되지 않는다. 운영자는 Edu DB 수동 백업을 만든 적이 없다고 2026-12-12 확인했다. 공개 전 운영 주체와 적용일, 이전 근거·거부 방법·효과 및 미확인 데이터 경로를 확정한다. 기존 체험판 개인정보 안내는 계속 적용한다.
- PR [#6](https://github.com/logincj74-bit/icheong-edu/pull/6)은 닫힌 상태이며 선택과목 변경은 main에 반영되어 있다.

### 업체 원문 대조 및 문의 (2026-12-12)

- Supabase [DPA](https://supabase.com/legal/customer-resources/data-processing-addendum)는 이용약관을 보완한다. [리전 FAQ](https://supabase.com/legal/privacy-resources/data-residency-and-transfers-faq)는 2026-10-06 버전이며, EU 내 세부 로그 보관 국가와 지원 인력의 접근 국가를 명시하지 않는다.
- Resend [보안 안내](https://resend.com/security)는 발송 메일 일부를 TypeSafe가 스팸·피싱 탐지에 사용하며 콘텐츠를 보관하거나 모델을 학습시키지 않는다고 설명한다. [재수탁 목록](https://resend.com/legal/subprocessors) 2026-11-05판에는 TypeSafe AI, Inc.가 미국 업체로 표기돼 있다. 이는 Edu SMTP 메일의 표본 포함 여부나 실제 처리 국가를 확정하는 근거가 아니다.
- [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)는 방문 IP 기록을 확인하지만 Pages 전용 보관 기간·처리 국가를 지정하지 않는다. 운영자와 GitHub의 법적 역할은 이 페이지의 설명만으로 단정하지 않는다.
- jsDelivr [CDN 문서](https://www.jsdelivr.com/documentation)는 다운로드 통계 집계 가능성과 이용자 추적·사용자 데이터 저장 방침을 안내한다. 원본 처리 세부 사항과 CDN 사업자별 로그까지는 확인되지 않아 Claude 인계의 보관 설명을 확정 문구로 옮기지 않았다. 수정일이 확인되지 않은 문서는 2026-12-12 열람 기준이다.
- 운영자 승인 후 Supabase(Seoul Free 적용 재수탁·EU 로그·지원 접근), Resend(TypeSafe 표본·처리 국가·제외 옵션), GitHub(Pages IP 로그), jsDelivr(CDN·원본 로그)로 각각 문의를 발송했다. 업체 답변 대기. 적용 범위가 확인될 때까지 초안 내부의 미확인 항목으로 유지한다.

## 현재 운영 상태 (2026-12-11, 한국시간)

- 운영 배포는 **v0.4 윈터 테스트**이며 최신 배포 소스는 main의 `877ff989874ac399785097ace17aaf370e7fe458`이다. 윈터 파일럿 통합 PR [#4](https://github.com/logincj74-bit/icheong-edu/pull/4)와 DB 검토 PR [#5](https://github.com/logincj74-bit/icheong-edu/pull/5), [#6](https://github.com/logincj74-bit/icheong-edu/pull/6)의 이전 진행 상황은 아래 기록을 참고한다.
- [운영 앱](https://logincj74-bit.github.io/icheong-edu/)에서 v0.4 표기를 확인했다. [이청 통합 홈페이지](https://icheong.com/)의 Edu 체험판 버튼이 운영 앱으로 연결되고, 별도의 윈터 미리보기 버튼도 표시된다.
- Edu 운영 Auth에만 Resend SMTP를 연결했다. 가입 인증 메일은 제목과 본문에 가입 주소를 표시하며 기존 인증 URL을 사용한다. Gmail에서 동일 제목의 이전 계정 메일이 같은 대화로 묶여 이미 사용된 링크가 다시 열린 사례를 확인했다. 변경 후 새 메일이 별도 대화에 도착했고, 인증 링크로 운영 앱에 복귀하여 로그인했다. 비밀번호 재설정 메일 배달, 비밀번호 변경 후 로그인, 로그아웃, 새로고침 후 세션 유지도 확인했다.
- 가상 계정에서 같은 달의 시험 두 건을 등록하고 과목별 성적을 저장했다. 새로고침 후 성적과 최근 비교 결과가 유지됐다. 같은 브라우저에서 두 테스트 계정을 교대로 로그인해 본인 기록을 다시 조회하고 다른 계정에 노출되지 않는 것을 확인했다. 운영 DB에서도 두 계정의 조회 권한을 읽기 전용으로 확인했다.
- 이번 인계 갱신은 `HANDOFF.md`만 변경한다. Auth 대시보드의 SMTP와 가입 메일 양식 설정은 운영에 적용되어 있다. 이번에 추가로 적용한 DB 마이그레이션은 없다.
- 12월 28일 윈터 개강 전 남은 확인은 iPhone·iPad 등 실기기에서의 가입·성적 입력, 개인정보 안내 및 계정 삭제 절차다. 학원·학부모 권한은 미구현이다. 실제 학생 정보·성적은 체험판에 입력하지 않는다.
- 아래 항목은 작업 당시 기록이며, 배포와 검증의 최신 상태는 이 절을 기준으로 한다.

기준일: 2026-12-10
상태: 초기 개발. 정식 배포 전.

## 인프라
- GitHub: https://github.com/logincj74-bit/icheong-edu
- Supabase: atgduegsperebglquevq, 개인 조직, 서울, ACTIVE_HEALTHY.
- 기존 테이블: edu_profiles, edu_exams, edu_scores, edu_favorites, edu_admission_sources, edu_briefings. RLS 적용, 초기 security advisors 지적 0건. 실제 계정별 접근 테스트는 미완료.
- 목표 주소: edu.icheong.com (DNS/Pages 연결 미완료).
- icheong-home의 Edu 소개 영역은 정식 배포 확인 후 연결.
- 청라와 Trip 서버 및 저장소 변경 금지.

## 요구 기능
공식 청라 로고 원본 유지 (기존 청라 앱 assets/cheongla-icon-192-v2.png 및 180-v2.png 확인, 실제 브랜드 자산 검증 필요). 독립 회원 가입, 학원별 권한, 학생/학부모 연결, 모의고사 날짜/기관/회차별 기록, 사진/PDF/엑셀 검증 후 등록, 성적 추이, 대학 공식 전형 데이터, 수능 최저 및 환산점수, 상담 PDF, 월요일 주간 브리핑 검토 후 게시. 전국 대학 자료 미확인 필드는 추정 금지. PWA 및 이후 스토어 출시.
## 다음 작업
1. 최신 main과 기존 파일 확인, 기능 브랜치 생성.
2. 초기 프런트엔드, 공개용 Supabase 키 연결 및 이메일 인증 리디렉션 설정.
3. 회원 인증과 실제 계정별 RLS 검증. 학원/학부모/관리자 권한은 현재 미구현.
4. 성적 및 입시 데이터 입력/검증, UI 및 자동 브리핑 연동.
5. Pages 테스트 배포, DNS/HTTPS, 실기기 확인 후 홈페이지 연결.
## 주의
시제품 v0.2는 이전 대화에서 제작한 로컬 파일이며 저장소에 등록되었다고 가정하지 말 것. 공식 데이터 초기 35개 행은 전국 완성본 아님. 운영 중인 타 서비스에 손대지 말 것. 유료 인프라 변경은 비용 확인. 실제 테스트 결과만 기록.

## v0.3 테스트판 (2026-12-10)
- 추가: index.html, app.js, manifest.webmanifest. 기존 청라 아이콘 경로 사용. 이메일 가입/로그인/로그아웃, 본인 시험 등록·조회, 공개 브리핑 조회 코드 작성.
- 공개용 Supabase 키만 사용. DB 변경 없음.
- 정적 검사: HTML ID 연결, 중복 ID, manifest JSON, 비밀 키 패턴 확인. 실제 브라우저/인증/RLS 계정 격리 미검증.
- 아직 성적 입력, 비밀번호 복구, 학원/학부모 권한, 자동 수집, 완전한 PWA 오프라인 기능 미구현.
- Pages 활성화 및 Auth Site URL/Redirect URLs 설정 후 가상 테스트 계정으로 검증할 것. 실학생 데이터 입력 금지.
- 기존 청라, Trip, 홈페이지 변경 없음.

## 성적관리 개발판 (2026-12-11)
- 최신 main v0.3 기준 성적관리 기능 브랜치 `feature/edu-score-trends`. 인증 초안 #2와 별도.
- 변경 파일: app.js, index.html, scores.js, HANDOFF.md.
- 기존 시험 등록과 Edu DB의 edu_scores를 재사용. 과목별 점수 입력·수정·삭제, 최근 3회 비교 및 시행기관 필터, 모바일 하단 메뉴 제공. 로그인 전 예시 성적은 메모리에서만 동작.
- DB 변경 없음. 시험·과목별 행 분리, 본인 RLS와 복합 FK 유지. 점수 빈칸과 0을 구분. 선택과목 이름은 DB 기준선과 별도 마이그레이션 검토 후 추가.
- 검증: 문법, HTML ID, 최근 3회 정렬·기관 필터·0 보존. 운영 DB 단일 롤백 트랜잭션에서 등급 단독 저장, 본인 조회·수정·삭제, 다른 계정 조회·수정 차단, 남의 시험에 본인 성적을 연결하는 동작 차단 확인.
- 12월 28일 윈터 개강 전 목표는 시험 등록 → 성적 입력 → 비교의 테스트판. 실제 학생 안내는 인증 메일, 브라우저 계정 격리, 개인정보 안내·탈퇴 확인 후 진행. 운영 배포, 실기기 end-to-end, DB 기준선, 격리된 Playwright CI는 별도 검증 항목.

### 협업 분담
- ChatGPT Work와 Claude: 권한·DB·인증, 성적관리와 같은 복합 개발, 통합 검증 및 배포 확인.
- ChatGPT 일반 채팅: 문구·안내문 등 소규모 작업. 코드 변경이 수반되면 최신 main과 열린 PR 확인 후 작업한다.
- 작업 연결: 초안 PR #3 (성적관리), #2 (인증). 두 PR 모두 app.js와 index.html을 변경하므로 병합 시 두 기능을 함께 재검증한다.
## v0.4 인증 개발 후보 (2026-12-11)
- 회원 비밀번호 재설정 요청/복구 화면, 프로필 조회 및 저장 구현. 기존 시험 및 브리핑 유지.
- 기존 DB 스키마 및 정책 조회 완료, 6개 테이블 RLS 활성 확인. DB 변경 없음.
- HTML ID 중복 및 JS 참조 정적 검사 통과. 실제 이메일 인증/복구, 로그인 및 RLS 계정 격리 미검증.
- Auth URL 설정은 연결 도구에서 지원하지 않아 Dashboard 설정 필요. 회원 탈퇴 미구현. 검증 전 병합 금지.

### v0.4 인증 보완 (2026-12-11)
- PR #2의 기존 브랜치에서 이어서 개발. 복구 화면은 Supabase가 복구 세션으로 확인한 회원에게만 표시하며, 동일 탭 새로고침 후에도 해당 복구 상태를 유지한다. 무효 링크에는 재요청 안내를 표시한다. 로그인·가입 요청의 중복 실행을 막는다.
- DB 스키마 변경 없음. Edu 운영 DB에서 가상 사용자 2명을 단일 트랜잭션 안에 넣어 본인 프로필·동일 월 모의고사 2건의 저장과 조회, 다른 사용자 조회·수정·삽입 차단을 검증했다. 트랜잭션은 롤백했다.
- 현재 브라우저 계정은 청라 조직만 표시하며 Edu 설정 접근이 거절된다. Primary 조직에 접근 가능한 관리자로 로그인한 뒤 Auth → URL Configuration에서 Site URL과 Redirect URLs를 모두 https://logincj74-bit.github.io/icheong-edu/ 로 지정해야 한다.
- 실제 이메일 수신·인증 링크 복귀·로그인/로그아웃·재설정과 브라우저 간 데이터 격리 검증은 대기 중. 기본 SMTP는 프로젝트 팀 주소로만 발송 가능하므로 테스트 전에 배송 설정을 확인한다.
- 회원 탈퇴와 학원·학부모 권한은 미구현. 인증 검증 전 PR #2를 유지하며 GitHub Pages의 v0.3은 그대로 운영한다.

## 윈터 파일럿 통합 (2026-12-11)
- 인증 PR #2와 성적관리 PR #3을 통합 검증하는 브랜치 feature/edu-winter-pilot. 운영 main과 기존 PR은 별도로 유지한다.
- 복구 중 성적 화면을 숨기고, 로그아웃이나 세션 변경 시 이전 계정의 조회 결과를 폐기한다.
- tests/pilot-browser.cjs 및 Edu pilot checks 추가. 가상 계정의 연습 성적, 원점수 0, 시험 등록, 영어 등급 저장, 비교 및 로그아웃을 확인하는 검증이다.
- DB 변경 없음. 실제 메일과 운영 인증 설정은 통합 브라우저 검증과 별도로 확인해야 한다.

## Claude 운영 DB 기준선 검토 (2026-12-11)

- 기준선 초안 PR [#5](https://github.com/logincj74-bit/icheong-edu/pull/5), 커밋 `f2b86081da4546c83412a58143048fbea2c1033a`, 기준 main `10bd71f`. 운영 스키마 6개 테이블과 권한·RLS, 재현 테스트는 Claude 담당 영역인 `supabase/`에 있다.
- Work 확인: PR #5의 `expected_prod_schema.json`은 Edu 운영 서버에서 읽기 전용으로 추출한 JSON과 구조적으로 완전히 일치한다. PR #4와 #5의 Git 병합 시뮬레이션에서 충돌이 없었다. `edu_scores`의 복합 기본 키, 시험 소유자 복합 외래 키 및 점수 필드의 nullable 설정은 PR #4의 성적 저장 방식과 맞는다.
- Claude 검증: 로컬 PostgreSQL 16 빈 DB에서 재현, 스키마 비교, 계정 간 조회·수정·삭제·대리 등록 차단, 익명 브리핑 공개 범위 및 기준선 재적용 거부를 확인했다. Work에서는 PostgreSQL을 다시 기동해 테스트하지 않았다. PostgreSQL 17 재현과 실제 Supabase 이메일 인증·브라우저 계정 격리 검증은 남아 있다.
- 운영에 기준선 SQL을 다시 실행하지 않는다. `run_local.sh`는 지정된 테스트 DB를 삭제하고 다시 만들므로 격리된 로컬 테스트 인스턴스에서만 사용한다.
- 다음 개발: Claude가 `elective` 컬럼의 별도 마이그레이션을 올린 뒤 Work가 성적 입력 화면에 연결한다. 운영 적용과 main 병합은 승인 및 검증 후 진행한다.

## 선택과목명 화면 연동 (2026-12-11)
- Claude DB 초안 PR #6, 커밋 `00d323d`의 `edu_scores.elective` 규격을 통합 PR #4의 성적 화면에 반영. 영어·한국사에는 선택과목 입력란을 숨긴다.
- 선택과목명은 해당 과목 점수와 함께 저장하고 비교 화면에 표시한다. 탐구 중복은 공백을 무시해 검증하며 DB의 제약 오류도 안내한다.
- 운영 DB에 아직 컬럼이 없으면 기존 점수 컬럼으로 다시 조회하고 선택과목 입력란을 숨긴다. 선택과목 마이그레이션은 운영에 적용. main 병합과 학생용 배포는 실제 이메일 인증 검증 대기.
- 브라우저 자동 검사에 선택과목 저장·표시, 탐구 중복 차단, 컬럼 적용 전 성적 저장 호환 검증을 추가했다.

## 윈터 미리보기 배포 및 운영 DB 검증 (2026-12-11)
- Edu 운영 DB에 PR #6의 선택과목 마이그레이션만 적용. 기준선은 재실행하지 않았다. 적용 후 6개 테이블이 예상 구조와 일치함을 확인했다. PostgreSQL 버전 및 설치 확장 목록은 비교에서 제외했다.
- 운영 DB 롤백 트랜잭션으로 본인 선택과목 저장·조회, 공백이 다른 탐구 중복 차단, 타 계정 조회·수정 차단을 확인했다.
- 통합 홈페이지 미리보기 업데이트 커밋 c1502881329075d4ff7803f39b2947db082dba31. 미리보기 입력은 브라우저 메모리에서만 처리한다.
- 실제 계정 이메일 인증 및 앱 복귀는 미확인. 학생용 PR #4는 초안 상태로 유지한다.

## v0.4 윈터 테스트 배포 승인 및 검증
- 2026-12-11 Edu 운영 서버에서 실사용 테스트 계정 1개의 이메일 인증 및 로그인 완료를 확인했다. 실제 계정 두 개를 이용한 브라우저 격리와 비밀번호 재설정 실메일은 아직 미확인이다. 운영 DB 롤백 격리 검사와 가상 계정 브라우저 CI는 별도로 완료했다.
- PR #5·#6의 DB 파일을 PR #4에 통합했다. 운영 DB의 기준선 SQL은 재실행하지 않는다. 선택과목 컬럼은 이미 운영에 적용되어 있다.
- 배포 대상은 GitHub Pages의 v0.4 윈터 테스트판. 실제 학생 개인정보 및 성적 입력 금지 안내를 유지한다.

## 윈터 체험판 개인정보 및 계정 화면 (2026-12-11)

- 변경 파일은 `index.html`, `tests/pilot-browser.cjs`, `HANDOFF.md`다. 앱 코드와 DB 스키마는 변경하지 않았다.
- 가입 화면과 마이페이지에서 체험판 개인정보 안내에 접근할 수 있다. 안내에는 계정과 가상 시험·성적의 이용 목적, 발송 서비스, 운영자 문의와 계정 삭제 요청 방법을 표시한다.
- 운영자 문의는 이메일 앱을 여는 링크다. 앱 내 계정 삭제는 Claude의 서버 처리·정책 검증과 연동한 뒤 제공한다. 정식 개인정보 처리방침의 보유·파기와 위탁 관련 항목은 확정 후 반영하며, 실제 학생 정보·성적을 입력하지 않는 체험 조건을 유지한다.
- 모바일에서 시험일이 시험 카드 폭 안에 들어오도록 입력 너비를 제한했다. 320·390·768px에서 네비게이션과 가로 넘침을 검증하고, 기존 가상 성적 브라우저 시나리오를 함께 실행한다.

## 개인정보 보관 및 삭제 안내 (2026-12-12)

- 기준 main은 `f38f700`이며 운영 버전은 v0.4.1 윈터 테스트다. 변경 파일은 `index.html`, `HANDOFF.md`, `supabase/ACCOUNT_DELETION.md`, `tests/pilot-browser.cjs`다. 운영 설정과 DB 마이그레이션 변경은 없다.
- 운영 Supabase Free 요금제에는 자동 DB 백업이 제공되지 않는다. Auth 대시보드에서 DB 감사 로그 기록이 꺼진 상태를 확인했고, 읽기 전용 조회에서 `auth.audit_log_entries`는 0건이었다. 별도의 접속 로그는 무료 요금제 기준 1일 보관한다.
- Resend 발송 기록은 현재 기준 30일 보관한다. 반송·스팸 신고로 등록된 수신거부 주소는 별도 목록에서 제거할 때까지 남을 수 있다. 제거 요청은 운영자가 Resend의 Suppressions에서 처리한다.
- 탈퇴 사실과 시점의 별도 기록은 만들지 않는다. 요금제나 로그 설정 변경 시 문구를 다시 확인한다. 실제 학생 자료 처리 전에는 위탁·국외 이전 및 만 14세 미만 보호자 동의를 검토한다.
- iPhone 화면에서 개인정보 카드의 줄바꿈과 문의 링크의 메일 작성 화면 진입을 확인했다. 기기에 설정된 Daum IMAP 계정이 암호를 요구하는 경우를 위해 주소 표시와 복사 버튼을 추가했다. 변경 파일에 `app.js`가 추가되며 복사 성공과 수동 복사 안내를 테스트한다.
- 브라우저 자동 검사에 320·390·768px에서 보관 안내의 줄바꿈과 가로 넘침을 추가했다. iPhone·iPad 실기기 확인과 운영 반영은 별도다.

## 회원 탈퇴 화면 연동 (2026-12-11)

- Work 화면은 [PR #9](https://github.com/logincj74-bit/icheong-edu/pull/9), Claude 서버는 [PR #8](https://github.com/logincj74-bit/icheong-edu/pull/8)이다. 기준 운영 main은 `877ff98`(v0.4 윈터 테스트)이다.
- Work 변경 파일은 `app.js`, `index.html`, `tests/pilot-browser.cjs`, `HANDOFF.md`다. 화면에서 비밀번호를 다시 확인하고 '탈퇴'를 입력한 경우에만 메모리 전용 인증 세션으로 본인 탈퇴 RPC를 실행한다. 취소·오류 안내 및 성공 시 계정·성적 화면 초기화와 기기 로그아웃을 연결했다.
- 운영 DB 읽기 전용 사전 점검에서 동일 이름의 함수는 0개였고 postgres에 `auth.users` 삭제 권한이 있었다. `auth.users`를 직접 참조하는 외래 키 13개 중 12개는 CASCADE, `auth.scim_users` 1개는 SET NULL이었다. public의 `user_id` 보유 테이블은 `edu_profiles`, `edu_exams`, `edu_scores`, `edu_favorites`이며 Auth 감사 로그와 Storage 테이블이 존재한다. 학생 데이터나 로그 본문은 조회하지 않았다.
- 브라우저 자동 검사에 잘못된 문구·비밀번호, RPC 미배포, 삭제 롤백 응답, 삭제 완료 및 이미 삭제된 응답, 이전 기록 초기화와 로컬 로그아웃을 추가했다. 가상 서버로 실행하며 운영 계정을 삭제하지 않는다.
- PR #8의 SQL 초안에 서버 재인증 검증을 추가해 v0.4.1 윈터 테스트로 통합한다. 최근 5분 이내의 비밀번호 인증 시간과 같은 회원의 활성 세션을 모두 검사한다. 이전 인증 및 토큰 갱신, 다른 회원 세션, 비밀번호가 아닌 인증은 거부한다.
- Claude의 기준선과 선택과목 마이그레이션은 운영에 재적용하지 않는다. 탈퇴 적용은 `20261211180000_edu_delete_my_account.sql` 한 건이다. 정식 개인정보 처리방침, 인증 로그·메일 로그 보존 범위, iPhone·iPad 실기기 확인은 별도 작업이다.

## 모바일 성적 입력 개선 (2026-12-12)

- 기준 main은 `f38f700`이며 운영판은 v0.4.1 윈터 테스트다. 변경 파일은 `app.js`, `index.html`, `tests/pilot-browser.cjs`, `.github/workflows/edu-pilot.yml`, `HANDOFF.md`다.
- 시험 등록 결과를 등록 버튼 옆에서 안내하고, 성공하면 등록한 시험을 성적 입력 화면에 선택한다. 저장 버튼의 중복 제출을 막고, 성적 입력에서 최근 3회 비교로 이동하는 링크를 추가했다.
- Chromium·WebKit에서 시험 추가, 과목별 성적 수정, 비교 이동, 개인정보·탈퇴 화면 회귀를 자동 검사한다. iPhone·iPad 기기 자체 및 소프트 키보드 동작 확인은 별도다. 운영 DB 변경은 없다.

## v0.4.2 윈터 테스트 배포 범위 (2026-12-12)

- 모바일 성적 흐름 PR #11과 개인정보 보관·문의 PR #12를 통합한다. 기존 GitHub Pages 주소를 사용하며 DB와 운영 설정 변경은 없다.
- 검사 범위는 Chromium·WebKit, PostgreSQL이며 iPhone·iPad 실기기에서 변경된 화면을 최종 확인한다.
