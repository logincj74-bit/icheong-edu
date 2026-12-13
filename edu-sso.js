// 이청 Edu 자동 로그인(SSO) 화면. 이청닷컴에서 로그인한 원장이 비밀번호 없이 Edu 원장 관리로 들어온다.
// 공통 흐름은 icheong-sso.js. 이미 학생·학부모 계정으로 로그인되어 있으면 덮어쓰지 않고 먼저 묻는다.
import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.50.0/+esm';

export const SSO_FLAG = 'icheong-sso-edu';
const DEST = './#my-page';
const db = createClient('https://atgduegsperebglquevq.supabase.co', 'sb_publishable_BVuacZ5YlxffqKvInerlbw_iAYWm9tC');
const status = document.querySelector('[data-sso-status]'), actions = document.querySelector('[data-sso-actions]');
const say = text => { status.textContent = text; };
function offer(buttons) {
  actions.replaceChildren(...buttons.map(([label, fn]) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
    b.addEventListener('click', () => { actions.hidden = true; Promise.resolve(fn()).catch(fail); });
    return b;
  }));
  actions.hidden = false;
}
const go = () => location.replace(DEST);
function fail(e) {
  say(e?.code ? window.IcheongSso.message(e.code) : window.IcheongSso.message(''));
  offer([['다시 시도', () => window.IcheongSso.begin('edu')], ['이청 Edu로 이동', go]]);
}

async function run() {
  const sso = window.IcheongSso;
  const back = sso.readReturn('edu');
  if (back?.error) {
    if (back.error === 'login_required') { say(sso.message('login_required')); offer([['이청 Edu로 이동', go]]); return; }
    throw new sso.SsoError(back.error);
  }
  if (back?.code) {
    say('관리자 계정으로 연결하고 있어요…');
    const out = await sso.redeem('edu', back.code, back.verifier);  // 실패하면 기존 로그인은 그대로
    const s = await sso.finish(db, out);
    localStorage.setItem(SSO_FLAG, s.user.id);
    say('연결되었어요. 이청 Edu로 이동해요.');
    go();
    return;
  }
  const {data: {session}} = await db.auth.getSession();
  if (session) {
    const who = await sso.centralAdmin(db);
    if (who?.one_id_admin) { go(); return; }  // 이미 원장으로 로그인됨 (새로고침·다시 선택)
    if (who?.dead || !who) {
      // 이 기기 로그아웃 등으로 끝난 세션: 이 기기의 남은 세션만 정리하고 다시 연결
      localStorage.removeItem(SSO_FLAG);
      await db.auth.signOut({scope: 'local'}).catch(() => {});
      return sso.begin('edu');
    }
    say('이 기기의 이청 Edu에 다른 계정(' + (session.user.email || '회원') + ')으로 로그인되어 있어요. ' +
      '원장 계정으로 전환할까요? 기존 계정의 성적 기록은 그대로 남아요.');
    offer([['원장으로 전환', () => sso.begin('edu')], ['지금 계정으로 계속', go]]);
    return;
  }
  return sso.begin('edu');
}
run().catch(fail);
