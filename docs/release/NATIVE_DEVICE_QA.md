# 실제 기기 검사·출시 서명 인계 (2026-12-14)

기준 main 469013accc4c1fe3e447b629abdc8c736e1c24b5. 기존 Capacitor 프로젝트 재사용. 이번 workflow는 PR의 base commit(또는 수동 입력 ref)을 체크아웃해 정확한 운영 main을 컴파일하고 source-commit.txt를 artifact에 포함한다.

## 구분

- Android debug APK: 실제 컴파일/서명 검증과 설치/기기 동작은 별개다. 각 CI runner의 debug 인증서가 다를 수 있으므로 서로 다른 빌드의 업데이트 호환성을 보장하지 않는다. signature.txt의 인증서 SHA256과 기존 앱 인증서를 대조한다. 인증서가 다르면 정상 업데이트는 불가하다. 실제 시험 기기에서 확인하기 전 앱을 삭제하라고 안내하지 않는다(기기 내 데이터 손실 가능).
- 업데이트 시험에는 소유자가 관리하는 동일한 시험용 서명 키가 필요하다. 출시용 업로드 키와 Play App Signing 인증서는 별도로 관리한다. 키/비밀번호를 소스·artifact에 넣지 않는다. Play 서명 SHA256 미발급.
- iOS simulator unsigned App.app: macOS/Xcode에서 실제 컴파일하더라도 IPA·iPhone 설치·TestFlight 완료가 아니다. Apple Team ID/개발자 계정/프로비저닝 미발급. 가짜 값 사용 없음.
- 로컬 Linux: Java는 있으나 sdkmanager·adb·Xcode가 없다. 실제 연결된 Android/iPhone/iPad가 제공되지 않았다. CI 산출물과 실기기 결과를 구분한다.

## 기기 검사표 (현재 전부 실기기 미검증)

| 검사 | Android | iPhone/iPad |
|---|---|---|
| 신규 설치·실행·공식 아이콘·시작 화면 | 미검증 | 미검증 |
| 동일 서명 업데이트·설치 데이터 보존 | 미검증 | 미검증 |
| 가입·메일 인증·로그인·비밀번호 재설정 | 미검증 | 미검증 |
| 성적·목표·학습자료·첨부 | 미검증 | 미검증 |
| 이청닷컴·교육기관 외부 링크 | 미검증 | 미검증 |
| 하드웨어 뒤로·회전·키보드·재실행 | 미검증 | 해당 동작 미검증 |
| 오프라인·복귀·세션·로그아웃·탈퇴 | 미검증 | 미검증 |
| TalkBack/VoiceOver·확대·읽기 순서 | 미검증 | 미검증 |

현재 이메일 인증은 브라우저에서 마친 뒤 앱에서 로그인하는 1단계다. App/Universal Links·PKCE 2단계는 실제 도메인·서명·Team ID 확인 후 진행한다. 기존 웹 로그인과 SSO를 훼손하지 않는다.

## AAB·TestFlight 조건

- AAB: 패키지 소유 확인, versionCode 증가 정책, 소유자 관리 업로드 키와 Play App Signing, 실제 기기/테스트 트랙 검사, 데이터 안전성·심사 계정·지원/삭제 주소 확정.
- TestFlight: 유효한 Apple Developer Team, Bundle ID, 서명/프로비저닝, App Store Connect 권한·개인정보 신고·심사 계정, 실제 iPhone/iPad 동작 검사.
- developer 계정 결제와 스토어 제출은 별도 승인 전 수행하지 않는다.
