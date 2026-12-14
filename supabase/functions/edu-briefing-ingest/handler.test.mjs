// node --test supabase/functions/edu-briefing-ingest/handler.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler, sameSecret } from './handler.js';

const TOKEN = 't'.repeat(40);
const briefing = { week_start: '2027-01-04', title: '주간 브리핑', body: '본문' };
const req = (body, { auth = 'Bearer ' + TOKEN, method = 'POST', raw } = {}) =>
  new Request('https://x.test/functions/v1/edu-briefing-ingest', { method,
    headers: { 'content-type': 'application/json', ...(auth ? { authorization: auth } : {}) },
    body: method === 'POST' ? (raw ?? JSON.stringify(body)) : undefined });
function make(result = { status: 'created', id: 'b1', request_id: 'req-00001', attempts: 1, replayed: false }, ...rest) {
  const token = rest.length ? rest[0] : TOKEN;
  const calls = { ingest: [], log: [] };
  const handle = createHandler({ token, log: m => calls.log.push(m),
    ingest: async (id, p) => { calls.ingest.push([id, p]); if (result instanceof Error) throw result; return result; } });
  return { handle, calls };
}

test('정상 등록: DB 결과를 그대로 돌려주고 CORS 헤더가 없다', async () => {
  const { handle, calls } = make();
  const res = await handle(req({ request_id: 'req-00001', briefing }));
  assert.equal(res.status, 200);
  assert.equal((await res.json()).status, 'created');
  assert.equal(res.headers.get('access-control-allow-origin'), null);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.deepEqual(calls.ingest, [['req-00001', briefing]]);
});

test('토큰이 없거나 틀리면 401, 서버 토큰이 없거나 짧으면 503 (모두 DB 호출 없음)', async () => {
  for (const auth of [null, 'Bearer wrong', 'Basic ' + TOKEN, 'Bearer ' + TOKEN + 'x']) {
    const { handle, calls } = make();
    assert.equal((await handle(req({ request_id: 'req-00001', briefing }, { auth }))).status, 401);
    assert.equal(calls.ingest.length, 0);
  }
  for (const token of [undefined, '', 'short']) {
    const { handle, calls } = make(undefined, token);
    assert.equal((await handle(req({ request_id: 'req-00001', briefing }))).status, 503);
    assert.equal(calls.ingest.length, 0);
  }
});

test('형식 오류·크기 초과·GET 거부', async () => {
  const { handle, calls } = make();
  for (const body of [{ briefing }, { request_id: 'short', briefing }, { request_id: 'req 00001', briefing },
                      { request_id: 'req-00001' }, { request_id: 'req-00001', briefing: [] }])
    assert.equal((await handle(req(body))).status, 400);
  assert.equal((await handle(req(null, { raw: '{bad' }))).status, 400);
  assert.equal((await handle(req(null, { raw: JSON.stringify({ request_id: 'req-00001', briefing: { body: 'x'.repeat(300000) } }) }))).status, 413);
  assert.equal((await handle(req(null, { method: 'GET' }))).status, 405);
  assert.equal(calls.ingest.length, 0);
});

test('DB 실패: 형식 오류는 422 재시도 금지, 일시 오류·예외는 503 재시도', async () => {
  let r = await make({ status: 'failed', code: '23514', message: 'week_start_monday' }).handle(req({ request_id: 'req-00001', briefing }));
  assert.equal(r.status, 422); assert.equal((await r.json()).retry, false);
  r = await make({ status: 'failed', code: '40001', message: 'x' }).handle(req({ request_id: 'req-00001', briefing }));
  assert.equal(r.status, 503); assert.equal((await r.json()).retry, true);
  const { handle, calls } = make(Object.assign(new Error('rpc'), { code: 'PGRST' }));
  r = await handle(req({ request_id: 'req-00001', briefing }));
  assert.equal(r.status, 503); assert.deepEqual(await r.json(), { error: 'server_error', retry: true });
  assert.ok(calls.log.every(m => !m.includes(TOKEN) && !m.includes('본문')), '로그에 토큰·본문 없음');
});

test('sameSecret 은 길이가 달라도 안전하게 비교', async () => {
  assert.equal(await sameSecret('a', 'a'), true);
  assert.equal(await sameSecret('a', 'ab'), false);
  assert.equal(await sameSecret(undefined, 'a'), false);
});
