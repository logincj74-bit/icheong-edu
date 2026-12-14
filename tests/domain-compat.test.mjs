// edu.icheong.com 전환 호환 검사(읽기 전용): 경로·manifest·서비스워커·인증 복귀 주소·SSO 허용 목록이 두 주소에서 같게 동작하는지
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {authReturn} from '../native-auth-config.js';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const OLD = 'https://logincj74-bit.github.io/icheong-edu/', NEW = 'https://edu.icheong.com/';

test('웹 인증 복귀 주소는 현재 주소 기준(두 주소 모두 그 주소의 루트로 복귀)', () => {
  assert.equal(authReturn(false, OLD + 'index.html?x=1'), OLD);
  assert.equal(authReturn(false, NEW + 'index.html#a'), NEW);
});

test('manifest·서비스워커는 상대 경로라 하위 폴더와 루트 도메인에서 같다', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.start_url, './'); assert.equal(m.scope, './');
  for (const i of m.icons) assert.ok(!i.src.startsWith('/') && !i.src.includes('://'), i.src);
  const sw = read('sw.js');
  assert.ok(!/icheong-edu\//.test(sw) && !/['"]\/[a-z]/.test(sw), '서비스워커에 고정 경로 없음');
  assert.match(sw, /req\.mode==='navigate'[\s\S]*fetch\(req\)/, '화면 이동은 네트워크 우선(옛 주소의 301 이동을 따라감)');
});

test('화면 파일에 하위 폴더 고정 경로(/icheong-edu/)가 없다(허용: SSO 허용 목록, 네이티브 복귀 주소)', () => {
  const root = new URL('../', import.meta.url);
  const bad = readdirSync(root).filter(f => /\.(html|js|css)$/.test(f) && !['icheong-sso.js', 'native-auth-config.js'].includes(f))
    .filter(f => /["'(]\/icheong-edu\/|github\.io\/icheong-edu/.test(read(f)));
  assert.deepEqual(bad, []);
});

test('SSO 허용 목록: 화면·서버 함수·Edge Function 이 두 주소를 같게 허용', () => {
  const js = read('icheong-sso.js'), fn = read('supabase/functions/icheong-sso/handler.js');
  const sql = readdirSync(new URL('../supabase/migrations/', import.meta.url)).map(f => read('supabase/migrations/' + f)).join('\n');
  for (const u of [OLD + 'sso.html', NEW + 'sso.html']) { assert.ok(js.includes(`'${u}'`), 'js ' + u); assert.ok(sql.includes(`'${u}'`), 'sql ' + u); }
  for (const o of ['https://logincj74-bit.github.io', 'https://edu.icheong.com']) assert.ok(fn.includes(`'${o}'`), 'cors ' + o);
  assert.ok(!/\*\.icheong\.com|\*\.github\.io/.test(js + fn), '와일드카드 허용 없음');
});
