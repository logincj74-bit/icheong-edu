// 이청 Edu 새 브리핑 웹 푸시 발송 (청라앱 cheongla-push 방식)
// - DB 트리거가 x-edu-webhook 비밀값으로 부르면: 발송 대기열을 가져와 보냄
// - 로그인 회원이 부르면: setup(관리자, VAPID 키 생성·켜기) / test(내 기기로 시험 알림)
import { createClient } from 'npm:@supabase/supabase-js@2.57.4';
import webpush from 'npm:web-push@3.6.7';

const APP_ORIGIN = 'https://logincj74-bit.github.io';
const APP_URL = APP_ORIGIN + '/icheong-edu/';
const cors = { 'Access-Control-Allow-Origin': APP_ORIGIN, 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Vary': 'Origin' };
const reply = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
function permittedEndpoint(value: string) {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && !u.username && !u.password && (!u.port || u.port === '443') &&
      (u.hostname === 'fcm.googleapis.com' || u.hostname === 'updates.push.services.mozilla.com' ||
       /^[a-z0-9-]+\.push\.apple\.com$/i.test(u.hostname) || /^[a-z0-9.-]+\.notify\.windows\.com$/i.test(u.hostname));
  } catch { return false; }
}
function sameSecret(a: string, b: string) { if (!a || !b || a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
type Sub = { endpoint: string; p256dh: string; auth_key: string };
async function send(sub: Sub, payload: string, config: Record<string, string>) {
  if (!permittedEndpoint(sub.endpoint)) return 410;
  try {
    const d = webpush.generateRequestDetails({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth_key } }, payload,
      { TTL: 86400, vapidDetails: { subject: config.subject, publicKey: config.public_key, privateKey: config.private_key } });
    const r = await fetch(d.endpoint, { method: d.method, headers: d.headers, body: d.body, redirect: 'manual', signal: AbortSignal.timeout(8000) });
    return r.status;
  } catch { return 0; /* 구독 키·본문은 기록하지 않음 */ }
}
Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return reply(405, { error: 'POST required' });
  const url = Deno.env.get('SUPABASE_URL'), serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'), anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!url || !serviceKey || !anonKey) return reply(503, { error: 'Server configuration unavailable' });
  const server = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  try {
    const cfg = await server.rpc('edu_push_server_config');
    if (cfg.error) return reply(503, { error: 'Push config unavailable' });
    const config = cfg.data || {};
    if (sameSecret(request.headers.get('x-edu-webhook') || '', config.webhook_secret || '')) {
      if (!config.enabled || !config.private_key || !config.public_key) return reply(503, { error: 'Push is not enabled' });
      let sent = 0, failed = 0;
      for (let round = 0; round < 10; round++) {
        const batch = await server.rpc('edu_claim_push_deliveries');
        if (batch.error) return reply(503, { error: 'Could not claim delivery batch' });
        const work = batch.data || [];
        if (!work.length) break;
        for (let i = 0; i < work.length; i += 4) {
          await Promise.all(work.slice(i, i + 4).map(async (item: Record<string, string>) => {
            const payload = JSON.stringify({ briefingId: item.briefing_id, title: '이청 Edu 입시 주간 브리핑', body: String(item.title).slice(0, 200) });
            const status = await send(item as unknown as Sub, payload, config);
            const fin = await server.rpc('edu_finish_push_delivery', { delivery: item.delivery_id, response_status: status });
            if (status >= 200 && status < 300 && !fin.error) sent++; else failed++;
          }));
        }
      }
      return reply(200, { sent, failed });
    }
    const authorization = request.headers.get('authorization') || '';
    if (!authorization.startsWith('Bearer ')) return reply(401, { error: 'Sign in required' });
    const verified = await server.auth.getUser(authorization.slice(7));
    if (verified.error || !verified.data.user) return reply(401, { error: 'Sign in required' });
    const body = await request.json().catch(() => ({}));
    if (body.action === 'setup') {
      const user = createClient(url, anonKey, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
      const ctx = await user.rpc('edu_admin_context');
      if (ctx.error || ctx.data?.is_admin !== true) return reply(403, { error: '관리자만 알림 서버를 켤 수 있습니다.' });
      const keys = config.public_key && config.private_key ? { publicKey: config.public_key, privateKey: config.private_key } : webpush.generateVAPIDKeys();
      const init = await server.rpc('edu_initialize_web_push', { vapid_public: keys.publicKey, vapid_private: keys.privateKey, vapid_subject: APP_URL });
      if (init.error) return reply(503, { error: '알림 서버 준비에 실패했습니다.' });
      return reply(200, { enabled: true, public_key: init.data.public_key });
    }
    if (body.action === 'test') {
      if (!config.enabled) return reply(400, { error: '알림 서버가 아직 꺼져 있습니다.' });
      const subs = await server.rpc('edu_push_user_subscriptions', { p_user: verified.data.user.id });
      if (subs.error) return reply(503, { error: 'Could not read subscriptions' });
      const list = (subs.data || []) as Sub[];
      if (!list.length) return reply(400, { error: '먼저 이 기기의 알림을 켜 주세요.' });
      const payload = JSON.stringify({ title: '이청 Edu 시험 알림', body: '알림이 잘 도착했습니다.' });
      let sent = 0;
      for (const s of list.slice(0, 10)) { const st = await send(s, payload, config); if (st >= 200 && st < 300) sent++; }
      return reply(200, { sent });
    }
    return reply(400, { error: 'Unknown action' });
  } catch { return reply(500, { error: 'Push request failed' }); }
});
