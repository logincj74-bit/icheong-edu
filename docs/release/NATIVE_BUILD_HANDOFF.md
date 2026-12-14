# 네이티브 빌드 인계 — 2026-12-14

기준 main 1dd14d5, 표시 버전 v0.4.7 체험판 유지. 기존 Capacitor Android/iOS 프로젝트 재사용. 프로젝트 생성 완료와 실제 컴파일을 구분한다.

## 변경

- Android 시험용 APK CI: Ubuntu, Node 22, Java 21, SDK 36, 기존 Gradle wrapper로 assembleDebug. APK 서명 검증 결과·패키지 메타데이터·SHA256을 14일간 artifact로 제공한다.
- 앱 versionName을 웹과 같은 0.4.7로 맞춤. versionCode는 첫 출시 전 1 유지.
- WebView 인증 정보의 기기 백업을 차단하고 평문 HTTP 통신을 차단한다. 공개 링크는 기존 HTTPS 사용. 인증 허용 주소·RLS·서버 계약 변경 없음.
- native:android/ios는 기존 프로젝트에 sync하며 cap add를 반복하지 않는다.
- 기존 공식 로고 원본과 시작 화면 생성 스크립트 유지.

## 빌드 상태

로컬 Linux에 Java 21은 있으나 Android SDK/sdkmanager/adb와 Xcode가 없다. 로컬 APK 컴파일 완료로 보고하지 않는다. GitHub CI 49187690310에서 기존 Android 프로젝트 assembleDebug 성공(1분 2초), apksigner 검증과 APK 업로드 완료. 실행 커밋 7e57035c3b63c33c2af654c697ee6e147bd6ffde. 최초 SDK 설치는 폐지된 tools 패키지 때문에 실패했고 platform-tools만 요청하도록 수정한 뒤 통과했다.

시험용 APK·서명 결과·패키지 정보·SHA256 다운로드: https://github.com/logincj74-bit/icheong-edu/actions/runs/49187690310/artifacts/16707166710 (2026-12-28 만료, GitHub 로그인 필요). artifact ZIP 크기 4,012,741 bytes. 이는 ZIP SHA256이며 APK 자체 SHA256과 구분한다: 5f765a959e5900e5f9052724cbd2b532ff65f9fe88b40f713c577d02032cbf1d. APK 체크섬은 내부 SHA256SUMS에 있다.

같은 커밋의 release package checks 49187690302와 pilot checks 49187690313도 성공했다. 브라우저 화면 검사는 Chromium/WebKit 가상 서비스 기반이며 실제 네이티브 기기 검증이 아니다. debug 서명은 배포용 서명과 다르며 스토어 제출용으로 사용하지 않는다.

## 출시 차단 항목

- Android 실제 기기 로그인·외부 링크·뒤로가기·네트워크·앱 복귀 검사.
- AAB: 소유자 관리 업로드 키, Play App Signing, package/versionCode 확정. 비밀 키 저장소 등록·서명·제출은 별도 단계.
- iOS: macOS/Xcode에서 기존 ios/App/App.xcodeproj와 Swift Package 구성을 열어 의존성 해석·컴파일. Apple 개발자 팀·고유 식별자·프로비저닝·기기·TestFlight 계정 권한 필요. Linux에서 IPA 빌드/서명 불가.
- Claude 네이티브 인증 계약 확정 후 App Links/Universal Links 및 이메일·ONE ID 외부 브라우저 인증 복귀 연결. 현재 웹 인증이 네이티브에서 완료된다고 주장하지 않음.
- 심사용 계정, 개인정보/데이터 안전성 실제 검토, 고객지원·계정삭제 URL, 실제 스크린샷과 store 문안 최종 검토. 기존 체험판 안내 유지.
- 결제·스토어 제출·운영 DB 변경·정식 병합·배포 없음.

## 실행과 롤백

npm ci --ignore-scripts → npm run native:sync → npm test → cd android && bash gradlew assembleDebug. CI artifact APK는 보안 허용된 시험 기기에만 설치한다. 이 PR은 서버 변경이 없으며 revert로 빌드/manifest/script 변경을 되돌릴 수 있다. 기존 운영 PWA 배포에는 영향을 주지 않는다.

