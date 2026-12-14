// 주간 입시 브리핑 자동화 수신 Edge Function (Deno), Edu 프로젝트(atgduegsperebglquevq)에 배포.
// 배포: supabase functions deploy edu-briefing-ingest --no-verify-jwt
//   (자동화는 Supabase 로그인 세션이 없다. 대신 EDU_INGEST_TOKEN 으로 인증한다.)
// Secrets: supabase secrets set EDU_INGEST_TOKEN=<32자 이상 무작위 값>  (GitHub·화면·문서에 적지 않는다)
//          SUPABASE_URL·SUPABASE_SERVICE_ROLE_KEY 는 기본 제공.
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { createHandler } from './handler.js';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false, autoRefreshToken: false } });

Deno.serve(createHandler({
  token: Deno.env.get('EDU_INGEST_TOKEN'),
  async ingest(requestId: string, payload: Record<string, unknown>) {
    const { data, error } = await admin.rpc('edu_ingest_briefing', { p_request_id: requestId, p_payload: payload });
    if (error) throw Object.assign(new Error('rpc'), { code: error.code });
    return data;
  },
  log: (message: string) => console.log('edu-briefing-ingest: ' + message),
}));
