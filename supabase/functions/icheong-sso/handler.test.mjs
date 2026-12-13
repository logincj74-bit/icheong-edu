// node --test supabase/functions/icheong-sso/handler.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from './handler.js';

const CODE = 'a'.repeat(64), V = 'v'.repeat(43);
const EDU = 'https://logincj74-bit.github.io', EDU_URI = EDU + '/icheong-edu/sso.html';
const req = (body, origin = EDU, method = 'POST') => new Request('https://x.test/functions/v1/icheong-sso',
  { method, headers: { origin, 'content-type': 'application/json' }, body: method === 'POST' ? JSON.stringify(body) : undefined });
const ok = { action: 'redeem', code: CODE, client: 'edu', redirect_uri: EDU_URI, code_verifier: V };
function make(result = { ok: true, email: 'm@test.invalid', code_id: 'id-1' }, link = 'hash-1') {
  const calls = { service: [], link: [], log: [] };
  const handle = createHandler({
    service: async i => { calls.service.push(i); if (result instanceof Error) throw result; return result; },
    issueLink: async e => { calls.link.push(e); return link; },
    log: m => calls.log.push(m),
  });
  return { handle, calls };
}

test('정상 교환: token_hash 와 code_id 만 돌려준다', async () => {
  const { handle, calls } = make();
  const res = await handle(req(ok));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { token_hash: 'hash-1', type: 'magiclink', code_id: 'id-1' });
  assert.equal(res.headers.get('access-control-allow-origin'), EDU);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.deepEqual(calls.service[0], { code: CODE, client: 'edu', redirect_uri: EDU_URI, code_verifier: V });
  assert.deepEqual(calls.link, ['m@test.invalid']);
});

test('허용되지 않은 출처·다른 서비스 출처·다른 출처 복귀 주소 거부', async () => {
  const { handle, calls } = make();
  assert.equal((await handle(req(ok, 'https://evil.example'))).status, 403);
  assert.equal((await handle(req({ ...ok, client: 'edu' }, 'https://trip.icheong.com'))).status, 403);
  assert.equal((await handle(req({ ...ok, redirect_uri: 'https://edu.icheong.com/sso.html' }))).status, 403);
  assert.equal(calls.service.length, 0);
  const pre = await handle(req(null, 'https://evil.example', 'OPTIONS'));
  assert.equal(pre.headers.get('access-control-allow-origin'), null);
});

test('형식 오류는 DB 를 부르지 않는다', async () => {
  const { handle, calls } = make();
  for (const bad of [{ ...ok, action: 'issue' }, { ...ok, code: 'x' }, { ...ok, code_verifier: 'short' },
    { ...ok, client: 'home' }, { ...ok, client: '__proto__' }, { ...ok, redirect_uri: 5 }]) {
    assert.equal((await handle(req(bad))).status, 400, JSON.stringify(bad));
  }
  assert.equal(calls.service.length, 0);
  assert.equal((await handle(req(ok, EDU, 'GET'))).status, 400);
});

test('DB 거부 사유를 정해진 오류로만 알리고, 링크를 만들지 않는다', async () => {
  for (const [reason, status, code] of [['used', 400, 'invalid_grant'], ['pkce', 400, 'invalid_grant'], ['expired', 400, 'invalid_grant'],
    ['mismatch', 400, 'invalid_grant'], ['invalid_code', 400, 'invalid_grant'], ['session_revoked', 401, 'session_revoked'],
    ['forbidden', 403, 'forbidden'], ['bad_request', 400, 'bad_request']]) {
    const { handle, calls } = make({ ok: false, reason });
    const res = await handle(req(ok));
    assert.equal(res.status, status, reason);
    assert.deepEqual(await res.json(), { error: code });
    assert.equal(calls.link.length, 0);
  }
});

test('오류 로그에 코드·verifier 를 남기지 않는다', async () => {
  const { handle, calls } = make(Object.assign(new Error(CODE), { code: 'XX000' }));
  assert.equal((await handle(req(ok))).status, 500);
  const { handle: h2, calls: c2 } = make({ ok: true, email: 'm@test.invalid', code_id: 'i' }, null);
  assert.equal((await h2(req(ok))).status, 500);
  for (const line of [...calls.log, ...c2.log]) { assert.ok(!line.includes(CODE) && !line.includes(V), line); }
});
