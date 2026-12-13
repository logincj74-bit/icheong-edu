# 일반 ChatGPT에 복사할 Work 인계

이청 Edu 출시 준비 개발을 이어받아 주세요. **이번 Work 작업에서는 main 병합·운영 DB 적용·정식 배포·스토어 제출을 하지 않았습니다.** 표시 버전은 v0.4.7 체험판으로 유지했습니다.

## PR과 브랜치

| 구분 | PR | 브랜치 |
|---|---|---|
| Work 화면 | [#45](https://github.com/logincj74-bit/icheong-edu/pull/45) | work/edu-release-frontend |
| Claude 서버 | [#46](https://github.com/logincj74-bit/icheong-edu/pull/46) | claude/edu-release-backend |
| Work 출시 준비 | [#47](https://github.com/logincj74-bit/icheong-edu/pull/47) | work/edu-store-readiness |

기준 main: 9371b5d7192bcff224845f4b8f1fb8517efb6d6e.
화면 최종 코드: f704843eb8070ede4a43a432fbdf1df570a4a659.
대조한 서버 코드: 8538c95a0c46601a6a83d6df76e9fdc3230c32ae.
출시 준비 최종 SHA와 검사 실행은 #47의 최신 head와 Checks를 기준으로 확인해 주세요. #47은 #45를 개발 브랜치 안에서 합친 후속 PR이며 main을 병합한 것이 아닙니다.

## 구현한 내용

- 11개 홈 메뉴 카드, 하단5탭, 섹션별 화면, 기존 뒤로/앞으로/홈/스와이프 및 미저장 입력 보호.
- 기존 인증·회원가입·비밀번호 표시/복구·탈퇴·SSO·공지·기관 연결을 유지.
- 입시정보: 실제 #46 대학/전형 RPC, 지역별 대학 선택, 학년도·시기·전형·모집단위 검색, 공식출처/기준일/변경전후, null/0 구분.
- 브리핑: 실제 검색 RPC, 학년도/대학/내용, 이전 목록.
- 달력: 공식 수능/성적통지일과 공개 전형의 대학별 논술·면접일. 시행계획은 변경 가능으로 표시.
- 성적: 기존 입력·수정·목표 저장 보존. 체제·기관·과목별 장기 SVG 그래프와 같은 내용의 표.
- 목표 대학: 본인 행에 대학/학과/전형/순위/학년도/메모 저장. updated_at 조건부 수정·삭제로 다른 기기 변경 보호. 합격 확률 없음.
- MBTI: 실제 공개 목록/본문 RPC, 기존 JSON 구조를 텍스트로 표시, 유형/그룹/과목/학습전략/학부모 및 인쇄·PDF. 로그아웃 시 본문 초기화.
- 원장: 실제 대학/출처/전형/변경 추가/브리핑/MBTI 관리 RPC. 상태별 게시·취소·휴지통·복원·허용된 영구삭제, 버전 충돌 시 입력 보존.
- Android/iOS Capacitor8.7.1 프로젝트, 공식 로고 자산 생성, 공개 파일 허용목록 빌드, SDK2.50.0 로컬 번들, 지원/체험판 이용 안내, 오프라인 공개 셸.

## 변경 파일

화면 핵심: index.html, app.js, scores.js, navigation.js, notices.js, admin.js, release-shell.js, release.css, draft-guard.js, score-chart.js, release-content.js, release-data.js, release-plans.js, release-calendar.js, release-admin.js, release-runtime.js.

출시 준비: package.json/lock, capacitor.config.json, android/, ios/, scripts/, assets/, manifest.webmanifest, sw.js, support.html, terms.html, offline.html, edu-sso.js(SDK 버전만).

자동 검사: tests/fixture-sdk.cjs, tests/release-fixture-sdk.cjs, tests/release-browser.cjs, tests/release-unit.test.mjs, 기존 회귀 검사, GitHub workflows.

Work는 supabase/ 파일을 수정하지 않았습니다. #46 서버 마이그레이션3개와 보안 변경은 Claude 담당입니다. API 계약 파일은 Claude 원문과 SHA256까지 동일하게 대조했습니다.

## 검사와 화면

- #45 CI49121148026: Chromium/WebKit, 320/390/768/1280, 신규 API 화면, 가입/복구/로그인, 저장 재로딩/달력/관리자 충돌/기존 기능 검사 통과. DB16/17도 통과.
- #46 CI49118341695: 서버 검사 성공.
- 로컬 최종: 웹 빌드, Android/iOS 자산 생성 및 sync, 단위10건, npm audit 모든등급0 통과.
- #47 최초 CI49119833431 성공. 최신 화면 통합 후 #47 최종 Checks를 추가 확인해 주세요.
- 캡처: [모바일](screenshots/home-mobile.png), [PC](screenshots/home-desktop.png). 실제 Chromium 렌더링이며 합성 서비스 검사 환경입니다. 실제 학생 자료나 실기기 스토어 스크린샷이 아닙니다.

## 미완료·출시 차단 항목

1. 운영 DB 적용과 실제 Supabase 합성 계정 통합 검사. Work는 운영 DB/인증 설정을 바꾸지 않았습니다.
2. 청라 MBTI 콘텐츠의 읽기 전용 내보내기와 초안 가져오기, 원장 검토·게시. 청재영어 원문/저작권 확인. 학생별 성향·처방·비공개 원문은 이전하지 않습니다.
3. 일반 학습자료 보관함, 회원 관리, 서비스 통계 API는 없어 미연동 안내입니다.
4. APK/AAB/IPA 컴파일·서명·실기기 검사. 네이티브 이메일/SSO 복귀는 별도 검증이 필요합니다. 프로젝트 생성/sync를 앱 빌드 완료로 보고하지 마세요.
5. 정식 개인정보 운영 준비/약관/미성년자 처리, 개발자 계정과 스토어 정보, 심사용 자료 검토. 체험판의 실제 학생 정보 입력 금지 안내는 그대로 유지합니다.

## 운영 적용과 롤백

세부 순서는 [CLAUDE_HANDOFF.md](CLAUDE_HANDOFF.md), 출시 차단 항목은 [STORE_READINESS.md](STORE_READINESS.md)에 있습니다. #46의 사전 조회/마이그레이션/스키마/롤백 검증 후 #45·#46·#47을 최종 통합해 일반 ChatGPT가 배포해 주세요. 실제 공지는 원장이 승인 후 직접 게시합니다.

화면 롤백은 병합 커밋을 역순으로 revert하고 Pages 재배포. DB 롤백은 #46의 데이터 손실 여부를 확인한 뒤 별도 결정합니다. 기존 회원과 인증을 삭제하거나 초기화하지 않습니다.
