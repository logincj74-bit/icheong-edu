# 이청 Edu Android/iOS 출시 준비

기준2026-12-13 / 표시v0.4.7 윈터체험판 / Work는 PR만 준비. 실제 스토어 제출·결제·인증 설정 변경 없음.

## 채택 구성

기존 독립 PWA 유지 + Capacitor8 네이티브 프로젝트 준비. `com.icheong.edu`는 제안 식별자이며 원장 소유 개발자 계정에서 중복/소유 확인 전 등록하지 않는다. start_url/scope는 기존 ./ 유지. 청라 공식 아이콘192/512 원본만 복사하고 변형하지 않는다. Android/iOS 아이콘과 시작화면은 공식512px원본을 기계적으로 리사이즈해 적용한다. 새로운 로고를 그리지 않는다. 원본보다 큰 출력은 선명도가 늘어나지 않으므로 고해상도 원본 교체와 실기기 확인은 제출 전 필요하다.

`npm ci` → `npm run build` → 처음만 `npm run native:android` 또는 `npm run native:ios`; 이후 `npm run native:sync`. dist는 공개 앱 파일만 허용목록으로 복사하며 기존과 같은 createClient 인터페이스의 보안수정 SDK2.50.0을 로컬번들한다. SQL,검사fixtures,키,인계문서는 앱에 포함하지 않는다. 네이티브가 실제 운영홈페이지를 임의 URL로 감싸는 server.url 설정은 없다.

공식 Capacitor8 환경 요구: Node22+, iOS는 macOS+Xcode26+, Android는 Android Studio2025.2.1+ 및 SDK. 이 환경은 Linux로 Xcode/Apple서명 불가; AndroidSDK/Gradle/서명키도 확인되지 않았다. 생성/동기화 통과와 APK/AAB/IPA 빌드·서명·실기기 검사는 서로 다른 단계다.

## 제출 차단 항목

1. Claude 콘텐츠·새API 통합과 실제 PostgreSQL17/RLS 검증. 현재 미연동 메뉴를 작동한다고 홍보하지 않는다.
2. 개인정보 운영 준비·위탁/국외이전/14세미만 동의 등 확정 전 체험판 안내 유지. 앱내 기존안내는 법률확정 처리방침 아님. 출시용 공개 개인정보처리방침/이용약관 원장 검토 필요.
3. 네이티브 OAuth/PKCE·이메일 인증/재설정 복귀: 현재 `location.href` 기반 웹 리디렉션은 capacitor://localhost와 https://localhost 앱원점에서 미검증. 기존 웹SSO 허용목록을 넓히지 않았음. 안전한 App/Universal Links, 일회용코드/state/PKCE, 승인된 리디렉션과 세션분리 규격을 Claude와 별도로 확정/검증한 후 출시. 비밀키를 앱에 넣어 우회하지 않는다.
4. 네이티브 로그아웃/기기로그아웃/계정탈퇴/재인증 실제 검증, iOS/Android 웹뷰 외부링크·이청닷컴복귀·뒤로가기·오프라인 검사.
5. Android패키지/AppleBundleID 등록소유, PlayConsole/AppStoreConnect 계정, 서명키/팀/프로비저닝, Data safety/App Privacy/연령등급/지원URL/계정삭제URL 확정. 결제·제출 별도 원장 승인.
6. 개발자계정 신규개인 Play 요건에 해당하면 12명 이상14일 연속폐쇄테스트 후 프로덕션 접근신청. 계정유형/생성일 확인 전 면제라고 단정하지 않는다.
7. AppStore 4.2 최소기능 검토: 성적입력/비교/목표 등 직접사용 기능과 콘텐츠 충족 후 심사. 링크만모은앱으로 제출하지 않는다. 비로그인예시모드 및 심사용 가상계정/절차 제공. 합격·심리검사효과 과장 금지.
8. 스토어스크린샷은 실제완성화면으로 교체. CI합성자료캡처를 운영정보/실제학생 성적으로 홍보하지 않는다.

## 실기기 검사 순서

- iPhone Safari/PWA: 가입메일→인증→로그인→시험등록→0점/빈칸→성적저장→분석→목표저장→재실행.
- iPad Safari/PWA: 세로/가로/펜슬·키보드/확대, 표가로스크롤과스와이프충돌, 미저장취소.
- Android Chrome/PWA/테스트APK: 동일흐름+하드웨어뒤로/외부링크/재설정복귀/홈설치/업데이트.
- iOS테스트앱: 동일흐름+앱전환/백그라운드/복귀링크/키체인세션/VoiceOver.
- 비로그인/일반회원/원장: 관리자API직접호출, 타회원기록차단, 탈퇴전체삭제, SSO기기별로그아웃. 운영데이터손상없이합성계정으로실시.
- 네트워크차단/저장중단: 성공오안내없음, 입력유지, 재연결재조회. 오프라인캐시에는 공개셸만, 점수·개인API·인증콜백은 저장하지않음.

## 공식 원문 (확인2026-12-13)

- https://capacitorjs.com/docs/v8/getting-started/environment-setup
- https://capacitorjs.com/docs/ios
- https://capacitorjs.com/docs/android
- https://developer.apple.com/app-store/review/guidelines/ (4.2,계정삭제/심사용접근)
- https://support.google.com/googleplay/android-developer/answer/14151465 (개인계정테스트)

제출 직전에 최신정책을 다시대조한다. 개발자계정/수수료를 현재세션에서 생성·납부하지않았다.

## 이번 빌드 의존성 검증

Capacitor8.0.0/구SDK 감사에서 취약점을 확인해 Capacitor8.7.1 + supabase-js2.50.0(auth-js2.70.0)으로 고정했다. 웹SDK import도 같은2.50.0으로 맞췄다. 토큰처리·서버권한·SSO규격은 변경하지 않았다. 최종 npm audit 결과는 인계서에 기록한다. SDK의 실제 네이티브 이메일/SSO복귀는 여전히 제출차단검증 대상이다.

네이티브PNG는 `scripts/native-assets.mjs`로 공식원본에서 재현하므로 Git에중복등록하지않는다. `npm run native:sync`가 웹빌드/아이콘생성/동기화를 수행한다. 초기플랫폼생성은 이미완료했으므로 이저장소를클론한뒤 cap add를재실행하지않는다.
