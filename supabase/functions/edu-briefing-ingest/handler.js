// 주간 입시 브리핑 자동화 수신 (서버 간 호출 전용). 순수 처리 로직, 실제 연결은 index.ts 가 넣는다.
// 보안
// - 브라우저 호출용이 아니다. CORS 헤더를 주지 않는다.
// - 인증: Authorization: Bearer <EDU_INGEST_TOKEN>. 토큰은 Supabase Secrets 에만 둔다(32자 이상). 없거나 짧으면 모두 거부.
//   비교는 SHA-256 해시끼리 고정 시간으로 한다. 토큰·본문은 로그에 남기지 않는다.
// - 등록은 service_role 전용 DB 함수 edu_ingest_briefing 이 한다(항상 비공개 초안, 원장 작업분은 locked, 요청 기록·재시도).
const MAX_BYTES = 256 * 1024;
const STATUS = { unauthorized: 401, bad_request: 400, too_large: 413, method: 405, server_error: 500, misconfigured: 503 };
const RETRYABLE = new Set(['40001', '40P01', '55P03', '57014', '53300']);

async function sha(text) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}
export async function sameSecret(given, expected) {
  if (typeof given !== 'string' || typeof expected !== 'string') return false;
  const [a, b] = await Promise.all([sha(given), sha(expected)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/** @param {{ ingest: (requestId: string, payload: any) => Promise<any>, token: string|undefined, log?: (m: string) => void }} deps */
export function createHandler({ ingest, token, log = () => {} }) {
  const reply = (body, status = 200) => new Response(JSON.stringify(body),
    { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  const fail = (code, extra = {}) => reply({ error: code, ...extra }, STATUS[code]);
  return async function handle(req) {
    if (req.method !== 'POST') return fail('method');
    if (typeof token !== 'string' || token.length < 32) { log('misconfigured'); return fail('misconfigured'); }
    const auth = req.headers.get('authorization') || '';
    if (!auth.startsWith('Bearer ') || !(await sameSecret(auth.slice(7), token))) { log('unauthorized'); return fail('unauthorized'); }
    const length = Number(req.headers.get('content-length') || 0);
    if (length > MAX_BYTES) return fail('too_large');
    let text;
    try { text = await req.text(); } catch { return fail('bad_request'); }
    if (new TextEncoder().encode(text).length > MAX_BYTES) return fail('too_large');
    let body;
    try { body = JSON.parse(text); } catch { return fail('bad_request'); }
    const requestId = body?.request_id, briefing = body?.briefing;
    if (typeof requestId !== 'string' || !/^[A-Za-z0-9._:-]{8,100}$/.test(requestId)
        || !briefing || typeof briefing !== 'object' || Array.isArray(briefing)) return fail('bad_request');
    try {
      const r = await ingest(requestId, briefing);
      log('result ' + (r?.status || 'unknown') + (r?.code ? ' ' + r.code : ''));
      if (r?.status === 'failed') {
        // 형식 오류(22023·23514 등)는 고쳐서 새로 보내야 한다. 일시 오류만 같은 request_id 로 재시도.
        return reply({ ...r, retry: RETRYABLE.has(r.code) }, RETRYABLE.has(r.code) ? 503 : 422);
      }
      return reply(r);
    } catch (e) {
      log('error ' + (e?.code || 'unknown'));
      return reply({ error: 'server_error', retry: true }, 503);
    }
  };
}
