// ICHEONG ONE ID 자동 로그인(SSO): 일회용 인가 코드 + PKCE verifier 를 확인하고 중앙 로그인 token_hash 를 돌려준다.
// 순수 처리 로직. 실제 연결은 index.ts 가 넣는다 (테스트는 가짜를 넣는다).
// 보안: 토큰·비밀번호를 주소에 싣지 않는다. 코드 검사(해시·만료·재사용·서비스·주소·PKCE·발급 세션·관리자 권한)는
//       service_role 전용 DB 함수 icheong_sso_redeem_service 가 행을 잠그고 한 번에 처리한다. 코드·verifier 는 로그에 남기지 않는다.

// 서비스별 출처. CORS 는 브라우저 보호일 뿐이며 권한은 DB 함수의 검사로만 판단한다.
export const CLIENT_ORIGINS = {
  edu: ['https://logincj74-bit.github.io', 'https://edu.icheong.com'],
  trip: ['https://logincj74-bit.github.io', 'https://trip.icheong.com'],
};
const STATUS = { origin: 403, bad_request: 400, invalid_grant: 400, session_revoked: 401, forbidden: 403, server_error: 500 };
const GRANT_FAIL = new Set(['invalid_code', 'used', 'expired', 'mismatch', 'pkce']);

/** @param {{ service: (input: any) => Promise<any>, issueLink: (email: string) => Promise<string|null>, clients?: Record<string,string[]>, log?: (m: string) => void }} deps */
export function createHandler({ service, issueLink, clients = CLIENT_ORIGINS, log = () => {} }) {
  const all = new Set(Object.values(clients).flat());
  return async function handle(req) {
    const origin = req.headers.get('origin') || '';
    const cors = all.has(origin) ? {
      'Access-Control-Allow-Origin': origin, 'Vary': 'Origin',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    } : {};
    const reply = (body, status = 200) => new Response(JSON.stringify(body),
      { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    const fail = code => reply({ error: code }, STATUS[code]);

    if (!all.has(origin)) return fail('origin');
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST') return fail('bad_request');

    let body;
    try { body = await req.json(); } catch { return fail('bad_request'); }
    const { action, code, client, redirect_uri: redirectUri, code_verifier: verifier } = body || {};
    if (action !== 'redeem' || typeof code !== 'string' || !/^[0-9a-f]{64}$/.test(code)
        || typeof verifier !== 'string' || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)
        || typeof redirectUri !== 'string' || redirectUri.length > 200 || !Object.hasOwn(clients, client)) {
      return fail('bad_request');
    }
    // 요청 출처가 그 서비스의 출처이고, 복귀 주소도 같은 출처여야 한다 (다른 서비스용 코드 사용 차단은 DB 함수도 확인)
    if (!clients[client].includes(origin) || !redirectUri.startsWith(origin + '/')) return fail('origin');

    try {
      const r = await service({ code, client, redirect_uri: redirectUri, code_verifier: verifier });
      if (!r?.ok) {
        const reason = r?.reason || '';
        log('denied ' + reason);
        if (GRANT_FAIL.has(reason)) return fail('invalid_grant');
        if (reason === 'session_revoked') return fail('session_revoked');
        if (reason === 'forbidden') return fail('forbidden');
        return fail('bad_request');
      }
      const tokenHash = await issueLink(r.email);
      if (!tokenHash) return fail('server_error');
      return reply({ token_hash: tokenHash, type: 'magiclink', code_id: r.code_id });
    } catch (e) {
      log('error ' + (e?.code || 'unknown'));
      return fail('server_error');
    }
  };
}
