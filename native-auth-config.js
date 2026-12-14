// Phase 1 only: mail finishes on the already allowed web origin.
// App/Universal Links stay disabled until domain and signing identity are verified.
export const WEB_AUTH_RETURN='https://logincj74-bit.github.io/icheong-edu/';
export const nativePlatform=()=>globalThis.Capacitor?.isNativePlatform?.()===true;
export const authReturn=(native,href)=>native?WEB_AUTH_RETURN:new URL('./',href).href;
export const nativeClientOptions=native=>native?{auth:{storageKey:'icheong-edu-native',detectSessionInUrl:false,persistSession:true,autoRefreshToken:true}}:{};
export const nativeMailHint='메일의 링크는 브라우저에서 열립니다. 인증 또는 재설정을 완료한 뒤 앱으로 돌아와 이메일과 비밀번호로 로그인해 주세요.';
