// ICHEONG ONE ID 자동 로그인(SSO) Edge Function (Deno), 중앙 인증 서버(atgduegsperebglquevq)에 배포.
// 배포: supabase functions deploy icheong-sso --no-verify-jwt
//   (요청자는 아직 중앙 세션이 없다. 코드·PKCE 확인은 service_role 전용 DB 함수가 한다.)
// Secrets: 기본 제공 SUPABASE_URL·SUPABASE_SERVICE_ROLE_KEY 만 쓴다 (화면에는 절대 두지 않음).
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { createHandler } from './handler.js';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false, autoRefreshToken: false } });

Deno.serve(createHandler({
  async service(input: Record<string, unknown>) {
    const { data, error } = await admin.rpc('icheong_sso_redeem_service', { input });
    if (error) throw Object.assign(new Error('rpc'), { code: error.code });
    return data;
  },
  // 일회용 로그인 토큰: 메일을 보내지 않고 해시만 화면에 준다. Supabase Auth 가 한 번 쓰면 무효로 만든다.
  async issueLink(email: string) {
    const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
    if (error) throw Object.assign(new Error('link'), { code: 'link_' + (error.status ?? '') });
    return data?.properties?.hashed_token ?? null;
  },
  log: (message: string) => console.log('icheong-sso: ' + message),
}));
