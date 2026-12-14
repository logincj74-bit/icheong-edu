# 이청 Edu 네이티브 앱 인증 계약 (C5)

대상: Capacitor 8.7.1 앱 `com.icheong.edu`(android/, ios/), webDir `dist`(`scripts/build-web.mjs`, SDK는 로컬 번들).
이 문서는 Work가 네이티브 인증 복귀 화면을 만들 때 따를 규격이다.
운영 인증 설정(Redirect URLs, Site URL)과 도메인은 이 문서로 바뀌지 않는다. 바꾸려면 원장 승인이 필요하다.

## 0. 현재 상태 (main 1dd14d5 기준, 확인한 사실)

| 항목 | 상태 |
|---|---|
| 웹 가입·재설정 메일 복귀 | `redirect = new URL('./', location.href)`. 웹에서는 운영 주소로 돌아온다 |
| 네이티브에서 같은 코드 | 앱 안 주소는 `capacitor://localhost/`(iOS) 또는 `https://localhost/`(Android)다. 허용 목록에 없으므로 Supabase가 Site URL(웹)로 보낸다. **메일 링크는 웹에서 열린다.** 앱으로 돌아오지 않지만 안전하다 |
| 인증 흐름 | supabase-js 기본값(implicit)이다. 메일 링크의 토큰이 URL 조각(#)으로 온다 |
| AndroidManifest | LAUNCHER intent-filter만 있다. App Links 없음 |
| iOS | Associated Domains 없음, URL scheme 없음 |
| `edu.icheong.com` | 연결 전 |
| ICHEONG ONE ID SSO | `icheong_sso_redirect_ok`가 웹 주소 4개만 허용한다(github.io·edu/trip.icheong.com의 `/sso.html`) |
| 회원 탈퇴 | `delete_my_account`. 앱 안에서 바로 할 수 있다. 앱스토어의 계정 삭제 요구를 이미 충족한다 |

## 1. 권장 단계

### 1단계 — 지금 (승인 불필요, 서버·설정 변경 없음)

- 앱에서 가입·재설정 메일을 보낼 때 `emailRedirectTo` / `redirectTo`에 **웹 운영 주소를 명시**한다.
  - 값: `https://logincj74-bit.github.io/icheong-edu/`
  - 이 주소는 이미 허용돼 있다. `capacitor://localhost`처럼 우연에 맡기지 않는다.
- 메일 인증과 비밀번호 재설정은 웹에서 끝낸다. 앱으로 돌아와 이메일·비밀번호로 로그인한다.
  - 안내 문구: "메일의 링크는 브라우저에서 열립니다. 완료 후 앱에서 새 비밀번호로 로그인해 주세요."
- 앱 안에서 메일 링크를 처리하지 않는다. `appUrlOpen` 처리기를 아직 만들지 않는다.
- 이 단계로 스토어 심사에 필요한 기능(가입, 로그인, 로그아웃, 재설정, 탈퇴)이 모두 동작한다.

### 2단계 — 도메인 연결 후 (원장 승인 필요)

`edu.icheong.com` 연결이 승인되면 App Links / Universal Links로 앱 안에서 메일 복귀를 처리한다.

1. 웹에 파일 두 개를 올린다. 템플릿은 `docs/templates/native-links/`에 있다.
   - `https://edu.icheong.com/.well-known/assetlinks.json`: Android 서명 인증서 SHA-256(Play Console의 앱 서명 키)을 넣는다.
   - `https://edu.icheong.com/.well-known/apple-app-site-association`: Apple Team ID를 넣는다. 확장자 없이, `application/json`으로 제공한다.
   - GitHub Pages는 `.well-known`을 기본으로 빼먹는다. `_config.yml`의 `include: [".well-known"]` 또는 `.nojekyll`이 필요하다.
2. 앱 설정
   - Android: `<intent-filter android:autoVerify="true">`, scheme `https`, host `edu.icheong.com`, pathPrefix `/auth/`
   - iOS: Associated Domains에 `applinks:edu.icheong.com`
3. Supabase Auth Redirect URLs에 **정확한 주소 2개만** 추가한다. 와일드카드(`**`, `*`)는 쓰지 않는다.
   - `https://edu.icheong.com/auth/confirm.html`
   - `https://edu.icheong.com/auth/reset.html`
4. 두 페이지는 웹에도 둔다. 앱이 설치되지 않은 사람은 브라우저에서 같은 처리를 한다.

**하지 않을 것**
- 사용자 지정 scheme(`com.icheong.edu://`)으로 인증 복귀를 받지 않는다. 다른 앱이 가로챌 수 있다.
- 허용 목록에 `https://*.icheong.com/**`, `capacitor://localhost`, `https://localhost`를 넣지 않는다.

## 2. 클라이언트 규격 (2단계에서 사용)

```js
// 네이티브 전용 클라이언트: PKCE, URL 자동 처리 끔, 웹과 다른 저장 키
const db = createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: {
  flowType: 'pkce', detectSessionInUrl: false, persistSession: true, autoRefreshToken: true,
  storageKey: 'icheong-edu-native' } });

await db.auth.signUp({ email, password, options: { emailRedirectTo: 'https://edu.icheong.com/auth/confirm.html' } });
await db.auth.resetPasswordForEmail(email, { redirectTo: 'https://edu.icheong.com/auth/reset.html' });

App.addListener('appUrlOpen', async ({ url }) => {
  const u = new URL(url);
  // 1) 정확한 출처·경로만 받는다
  if (u.origin !== 'https://edu.icheong.com' || !['/auth/confirm.html', '/auth/reset.html'].includes(u.pathname)) return;
  // 2) 토큰이 URL 에 오면(implicit) 쓰지 않고 버린다
  if (u.hash.includes('access_token') || u.searchParams.has('access_token')) return showError('지원하지 않는 링크입니다.');
  // 3) 오류 표시
  if (u.searchParams.get('error')) return showError(u.searchParams.get('error_description') || '링크가 만료됐습니다.');
  // 4) 일회용 code 를 이 기기의 code_verifier 로 교환 (다른 기기에서 요청한 링크는 실패 = 정상)
  const code = u.searchParams.get('code');
  if (!code || !/^[A-Za-z0-9-]{8,200}$/.test(code)) return showError('링크 형식이 올바르지 않습니다.');
  const { error } = await db.auth.exchangeCodeForSession(code);
  if (error) return showError('이 기기에서 요청한 링크가 아니거나 만료됐습니다. 앱에서 다시 요청해 주세요.');
  if (u.pathname === '/auth/reset.html') openNewPasswordForm();   // updateUser({password}) 후 signOut → 새 비밀번호로 로그인
  else showDone('이메일 인증이 끝났습니다.');
});
```

보안 규칙
- **PKCE**
  - code_verifier는 요청한 기기의 저장소에만 있다. code는 한 번만 쓸 수 있다.
  - 가로챈 링크로는 로그인할 수 없다.
- **state**
  - Supabase 메일 링크에는 앱의 state가 실리지 않는다. 그 역할은 PKCE code_verifier가 한다.
  - 나중에 앱이 직접 여는 인증(예: OAuth)을 추가하면 요청마다 무작위 `state`를 저장하고, 돌아올 때 비교하고, 한 번 쓴 뒤 지운다.
- 토큰·비밀번호는 URL, 로그, 분석 도구에 넣지 않는다. 오류 화면에 URL 전체를 표시하지 않는다.
- 저장 키
  - `icheong-edu-native`: 앱 세션
  - `icheong-edu:deletion`: 탈퇴 확인용, 저장 안 함(기존)
  - 웹 세션과 섞지 않는다.

## 3. 로그아웃·세션

| 동작 | 호출 | 범위 |
|---|---|---|
| 이 기기 로그아웃 | `db.auth.signOut({ scope: 'local' })` | 이 앱의 세션만 |
| 다른 기기 모두 로그아웃 | `db.auth.signOut({ scope: 'others' })` | 이 기기 유지 |
| 모든 기기 로그아웃 | `db.auth.signOut({ scope: 'global' })` | 이 계정의 모든 세션 |
| 원장이 회원 세션 종료 | `edu_admin_member_action(user_id, 'sign_out_all')` (PR #55) | 대상 회원의 모든 세션. 원장 계정 제외 |

- 세션을 지워도 이미 발급된 access token은 만료(기본 1시간)까지 유효하다.
  - 관리자 RPC는 `icheong_session_alive()`로 즉시 막힌다.
  - 일반 회원 본인 데이터 조회는 만료까지 가능하다. 갱신(refresh)은 즉시 막힌다.
- 앱이 다시 열릴 때 `getUser()`로 서버에서 세션을 확인한다. `getSession()`만 믿지 않는다.

## 4. ICHEONG ONE ID (원장)

- 원장은 앱에서도 같은 중앙 계정(이메일·비밀번호)으로 로그인한다. 관리 권한은 `edu_admins` + 살아 있는 세션으로 서버가 판단한다.
- 이청닷컴 → Edu 자동 로그인(SSO)은 웹 전용이다. 앱으로 SSO 코드를 받기 위해 `icheong_sso_redirect_ok`에 앱 주소를 **추가하지 않는다.**
  - 필요해지면 위 2단계의 App Link 주소로 별도 승인을 받는다.
- 원장 비밀번호 변경과 Trip 세션 정리는 기존 계정 설정(`icheong-one-id.js`)을 그대로 쓴다.

## 5. 회원 탈퇴

- 기존 흐름을 그대로 쓴다: 비밀번호 재확인(저장 안 하는 별도 클라이언트) → `delete_my_account('탈퇴')` → `signOut({scope:'local'})`
- 새 개인 테이블(목표 대학 등)은 연쇄 삭제된다. 학습자료·작업 기록은 작성자·대상만 비운다. `security_audit_test.sql` 7번이 이를 검사한다.

## 6. 승인이 필요한 항목

1. `edu.icheong.com` DNS 연결과 GitHub Pages 사용자 지정 도메인
2. Supabase Auth Redirect URLs에 정확한 주소 2개 추가
3. Play Console 앱 서명 SHA-256, Apple Team ID 제공(공개 정보지만 실제 값은 원장 계정에서만 확인 가능)
4. (선택) 앱에서도 SSO 사용
