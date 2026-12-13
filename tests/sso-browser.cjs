// 이청 Edu 자동 로그인(SSO) 화면 검사 (가짜 SDK·가짜 서버, 운영 접속 없음). 공통 코드는 Trip 저장소에서 실제 supabase-js 로도 검사한다.
// 실행: node tests/sso-browser.cjs   (SSO_BROWSER=webkit 이면 WebKit)
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const engine = process.env.SSO_BROWSER === 'webkit' ? webkit : chromium;
const root = path.join(__dirname, '..');
const EDU = 'https://logincj74-bit.github.io/icheong-edu/';
const CENTRAL = 'https://atgduegsperebglquevq.supabase.co';
let passed = 0;
const pass = name => { passed++; console.log('PASS: ' + name); };

// 가짜 SDK: 세션은 localStorage 'fake:<storageKey>' 에, rpc 는 가짜 서버로 보낸다.
const SDK = `
const call = async (name, args, token) => {
  const r = await fetch('${CENTRAL}/rest/v1/rpc/' + name, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (token || '') }, body: JSON.stringify(args || {}) });
  const body = await r.json();
  return r.ok ? { data: body, error: null } : { data: null, error: body };
};
export function createClient(url, key, options) {
  const storageKey = 'fake:' + (options?.auth?.storageKey || 'edu');
  const get = () => JSON.parse(localStorage.getItem(storageKey) || 'null');
  return {
    auth: {
      storageKey,
      async getSession() { return { data: { session: get() } }; },
      async verifyOtp({ token_hash }) {
        if (token_hash !== 'th-central') return { data: {}, error: { message: 'otp' } };
        const s = { access_token: 'child', user: { id: 'owner', email: 'owner@test.invalid' } };
        localStorage.setItem(storageKey, JSON.stringify(s)); return { data: { session: s }, error: null };
      },
      async signOut(o) { await call('_signout_' + o.scope, {}, get()?.access_token); localStorage.removeItem(storageKey); return {}; },
      async refreshSession() { return { data: { session: get() } }; },
    },
    rpc(name, args) { return call(name, args, get()?.access_token); },
  };
}`;
const HOME_SSO = `<!doctype html><meta charset="utf-8"><p id="s">확인 중</p><script src="${EDU}icheong-sso.js"></script>
<script type="module">import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
IcheongSso.issue(createClient('${CENTRAL}', 'pk', { auth: { storageKey: 'icheong-home-auth' } })).catch(e => { document.getElementById('s').textContent = e.message; });</script>`;

async function scenario(browser, name, { home = true, edu = null, admin = true }, body) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const srv = { calls: [], urls: [], codes: new Map() };
  const reply = (route, status, json) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(json) });
  await ctx.route(EDU + '**', route => {
    const file = new URL(route.request().url()).pathname.replace('/icheong-edu/', '') || 'index.html';
    if (file === 'index.html') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>edu</title>' });
    const p = path.join(root, file);
    if (!fs.existsSync(p)) return route.fulfill({ status: 404, body: '' });
    route.fulfill({ contentType: file.endsWith('.html') ? 'text/html' : file.endsWith('.css') ? 'text/css' : 'application/javascript', body: fs.readFileSync(p) });
  });
  await ctx.route('https://cdn.jsdelivr.net/**', route => route.fulfill({ contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' }, body: SDK }));
  await ctx.route('https://icheong.com/sso/**', route => route.fulfill({ contentType: 'text/html', body: HOME_SSO }));
  await ctx.route('https://uuyqhqeautyfveprfjxb.supabase.co/**', route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    srv.calls.push('trip:' + JSON.parse(route.request().postData()).action); return reply(route, 200, { ok: true });
  });
  await ctx.route(CENTRAL + '/**', route => {
    const req = route.request(), u = new URL(req.url());
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    const json = JSON.parse(req.postData() || '{}'), fn = u.pathname.split('/').pop();
    srv.calls.push(fn + (req.headers().authorization?.endsWith('child') ? '@edu' : req.headers().authorization?.endsWith('home') ? '@home' : ''));
    if (fn === 'icheong_sso_issue') {
      if (!admin) return reply(route, 403, { code: '42501', message: 'admin_required' });
      const code = crypto.randomBytes(32).toString('hex'); srv.codes.set(code, json);
      return reply(route, 200, { code });
    }
    if (fn === 'icheong-sso') {
      const c = srv.codes.get(json.code); srv.codes.delete(json.code);
      const ok = c && crypto.createHash('sha256').update(json.code_verifier).digest('base64url') === c.p_code_challenge && json.client === 'edu';
      return ok ? reply(route, 200, { token_hash: 'th-central', type: 'magiclink', code_id: 'id-1' }) : reply(route, 400, { error: 'invalid_grant' });
    }
    if (fn === 'icheong_sso_bind') return reply(route, 200, { ok: true });
    if (fn === 'icheong_central_session') return reply(route, 200, { user_id: 'owner', one_id_admin: json && req.headers().authorization?.endsWith('student') ? false : true });
    if (fn === 'icheong_sso_logout') return reply(route, 200, { ok: true, ended: 3 });
    return reply(route, 200, {});
  });
  await ctx.addInitScript(({ home, edu }) => {
    if (location.hostname === 'icheong.com' && home && !localStorage.getItem('fake:icheong-home-auth')) localStorage.setItem('fake:icheong-home-auth', JSON.stringify({ access_token: 'home', user: { id: 'owner' } }));
    if (location.hostname.endsWith('github.io') && edu && !sessionStorage.getItem('seeded')) { localStorage.setItem('fake:edu', JSON.stringify(edu)); sessionStorage.setItem('seeded', '1'); }
  }, { home, edu });
  const page = await ctx.newPage();
  page.on('framenavigated', f => { if (f === page.mainFrame()) srv.urls.push(f.url()); });
  try { await body(page, srv); pass(name); } finally { await ctx.close(); }
}

(async () => {
  const browser = await engine.launch();
  await scenario(browser, '이청닷컴 로그인 1회 → Edu 원장 자동 로그인 (주소에 토큰 없음)', {}, async (page, srv) => {
    await page.goto(EDU + 'sso.html');
    await page.waitForURL(EDU + '#my-page', { timeout: 15000 });
    assert.deepEqual(srv.calls, ['icheong_sso_issue@home', 'icheong-sso', 'icheong_sso_bind@edu']);
    for (const u of srv.urls) assert.ok(!/access_token|refresh_token|token_hash|verifier/.test(u), u);
    assert.equal(await page.evaluate(() => localStorage.getItem('icheong-sso-edu')), 'owner');
  });
  await scenario(browser, '이미 원장으로 로그인된 Edu: 새 코드 없이 바로 이동 (새로고침·다시 선택)', { edu: { access_token: 'child', user: { id: 'owner' } } }, async (page, srv) => {
    await page.goto(EDU + 'sso.html'); await page.waitForURL(EDU + '#my-page');
    assert.deepEqual(srv.calls, ['icheong_central_session@edu']);
  });
  await scenario(browser, '학생으로 로그인된 Edu: 덮어쓰지 않고 먼저 묻는다', { edu: { access_token: 'student', user: { id: 'stu', email: 'stu@test.invalid' } } }, async (page, srv) => {
    await page.goto(EDU + 'sso.html');
    await page.waitForSelector('[data-sso-actions]:not([hidden])');
    assert.match(await page.textContent('[data-sso-status]'), /stu@test\.invalid/);
    await page.click('text=지금 계정으로 계속'); await page.waitForURL(EDU + '#my-page');
    assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('fake:edu'))).user.id, 'stu');
    assert.ok(!srv.calls.some(c => c.startsWith('icheong_sso_issue')));
  });
  await scenario(browser, '다른 서비스·다른 브라우저용 코드는 거부, 기존 상태 유지', {}, async (page, srv) => {
    await page.goto(EDU + 'sso.html#code=' + 'b'.repeat(64) + '&state=someone-elses-state-123');
    await page.waitForSelector('[data-sso-actions]:not([hidden])');
    assert.match(await page.textContent('[data-sso-status]'), /연결 요청을 확인하지 못했어요/);
    assert.equal(srv.calls.length, 0);
  });
  await scenario(browser, '이 기기 로그아웃: Trip 운영자 세션 → 이 기기 묶음 → 로컬 순서', { edu: { access_token: 'child', user: { id: 'owner' } } }, async (page, srv) => {
    await page.goto(EDU + 'sso.html'); await page.waitForURL(EDU + '#my-page');
    srv.calls.length = 0;
    await page.goto(EDU + 'sso.html'); await page.waitForURL(EDU + '#my-page');
    await page.addScriptTag({ url: EDU + 'icheong-one-id.js' }); await page.addScriptTag({ url: EDU + 'icheong-sso.js' });
    srv.calls.length = 0;
    const steps = await page.evaluate(async () => {
      const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm');
      return window.IcheongSso.logoutDevice(createClient('x', 'y'));
    });
    assert.deepEqual(steps, { trip: 'done', central: 'ok' });
    assert.deepEqual(srv.calls, ['icheong_central_session@edu', 'trip:revoke', 'icheong_sso_logout@edu', '_signout_local@edu']);
    assert.equal(await page.evaluate(() => localStorage.getItem('fake:edu')), null);
  });
  await scenario(browser, '이청닷컴 미로그인: 안내만, Edu 세션 만들지 않음', { home: false }, async (page, srv) => {
    await page.goto(EDU + 'sso.html');
    await page.waitForSelector('[data-sso-actions]:not([hidden])');
    assert.match(await page.textContent('[data-sso-status]'), /로그인되어 있지 않아요/);
    assert.equal(await page.evaluate(() => localStorage.getItem('fake:edu')), null);
  });
  await browser.close();
  console.log('edu sso browser checks: ' + passed + ' passed');
})().catch(e => { console.error(e); process.exit(1); });
