# 네이티브 인증 화면 1단계 / 2단계 준비 인계

2026-12-14. Claude #56 NATIVE_AUTH_CONTRACT.md 기준. 원장 확인: Play 앱 서명 SHA-256·Apple Team ID 미발급. 최종 병합·운영 적용·배포는 일반 ChatGPT 담당.

## 구현한 1단계

- Capacitor 네이티브에서 가입·비밀번호 재설정·변경 메일의 복귀 주소를 기존 허용된 https://logincj74-bit.github.io/icheong-edu/ 로 명시한다. localhost 또는 앱 scheme을 Auth 허용 목록에 넣지 않는다.
- 메일 링크는 웹에서 처리하고 앱으로 돌아와 이메일/비밀번호로 로그인하도록 안내한다. 원장도 동일한 통합 계정으로 앱에 로그인한다. 웹 SSO를 앱 SSO로 표시하지 않는다.
- 네이티브 세션은 icheong-edu-native 저장 키로 분리하고 URL 토큰 자동 감지를 끈다. 웹 인증 기본값은 유지한다. 아직 앱 메일 복귀를 받지 않으므로 PKCE 흐름 전환은 2단계에서 함께 적용한다.
- 앱 기본 로그아웃은 local, 별도 확인 버튼으로 others/global 구분. 재개 시 getUser로 서버 확인. 회원 탈퇴 재인증 클라이언트·기존 서버 권한은 유지한다.
- 네이티브 서명·도메인 검증 전 App Links/Universal Links를 활성화하지 않는다. 실물 앱 인증 복귀 성공으로 보고하지 않는다.

## 일반 ChatGPT의 도메인 연결 순서

1. 도메인 업체에서 CNAME 이름 edu, 값 logincj74-bit.github.io 등록. 경로(/icheong-edu/)는 DNS 값에 넣지 않는다. 기존 edu A/AAAA와 충돌 여부를 먼저 확인한다.
2. GitHub icheong-edu → Settings → Pages에서 사용자 지정 도메인 edu.icheong.com 등록, DNS 확인과 HTTPS 인증서 발급 후 Enforce HTTPS. 기존 주소의 리디렉션·자산·PWA 범위·로그인·기존 SSO를 실제 검사한다.
3. 기존 Pages 주소와 새 주소는 출처가 달라 웹 저장소/세션/PWA가 자동 이전되지 않는다. 기존 주소와 계정을 보존하고 새 주소에서 재로그인 안내한다. 대표 주소 변경 전 메일 복귀와 중앙 SSO 허용 주소를 함께 확인한다.
4. native-links 템플릿은 실제 값이 준비된 후 채운다. .nojekyll 또는 _config.yml include로 .well-known을 배포하며 토큰·서명 비밀 키를 넣지 않는다.
5. assetlinks.json과 apple-app-site-association의 HTTPS 상태·리디렉션 없음·실제 Content-Type을 검사한다. 특히 확장자 없는 Apple 파일은 GitHub Pages 기본 MIME에 의존해 정상이라고 가정하지 않는다. 필요한 경우 해당 경로의 application/json 제공 방식을 먼저 확정한다.
6. 검증된 실제 서명 지문/Team ID로 앱 entitlement·intent-filter 구성 후 Claude 계약의 PKCE·정확한 두 auth 경로 처리기를 구현/검증한다. Supabase Redirect URLs도 confirm/reset 두 주소만 추가한다. 와일드카드·사용자 지정 scheme 금지.
7. Android/iPhone에서 콜드/웜 시작, 만료·재사용·다른 기기 링크·오류·로그아웃·탈퇴·브라우저 대체 경로 확인 후 2단계 활성화.

## 검사와 롤백

새 테스트는 실제 Capacitor 대신 합성 네이티브 런타임으로 명시적 메일 URL, 세션 키, local/others 범위를 검사한다. 실기기·DNS·운영 Redirect URLs는 변경/검증하지 않았다. iOS Team/서명·Play 서명 미발급은 2단계 출시 차단 항목이다.

프런트엔드 PR revert로 기존 웹 인증으로 돌아갈 수 있다. DB·도메인·인증 허용 목록 롤백은 이 PR에 필요하지 않다. 본 PR과 #52의 native sync 스크립트, #57의 management browser 검사를 모두 보존해 package.json을 통합한다.
