// 회원 연락처·회원 목록·기존 이메일 가입 안내·상담 기간 저장 표시 (가상 자료만 사용)
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,webkit}=require('playwright');
const sdk=require('./release-fixture-sdk.cjs');
const unit=`<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/release.css"><style>[hidden]{display:none!important}</style><body><main><form id="profileForm"></form><section id="adminPanel"><h2>원장 관리</h2></section></main><script>
window.calls=[];window.row=null;window.meta={signup_phone:'01000001234',signup_news:true};window.admin=true;
const q=new Promise(()=>{});const me=()=>({id:'u1',user_metadata:window.meta});
let win=[{id:1,label:'수시',starts_on:null,ends_on:null}];
window.db={auth:{async getUser(){return {data:{user:me()}}},async updateUser(a){calls.push({name:'updateUser',args:a});window.meta={};return {}}},
from(){return {select(){return this},eq(){return this},async maybeSingle(){return {data:window.row}}}},
async rpc(name,args={}){calls.push({name,args});
 if(name==='edu_save_my_contact'){window.row=args.p_phone?{phone:args.p_phone,news_ok:args.p_news_ok}:null;return {data:window.row||{phone:null,news_ok:false}}}
 if(!window.admin)return {error:{code:'42501'}};
 if(name==='edu_admin_list_members')return {data:{records:args.p_query==='없는사람'?[]:[...(window.removed?[]:[{user_id:'t',display_name:'지울 회원',email_masked:'t***@te***.invalid',phone:null,status:'active',exam_count:1,target_count:2,joined_at:'2026-12-11T12:47:00Z'}]),{user_id:'o',display_name:'원장',email_masked:'o***@te***.invalid',status:'active',is_admin:true,joined_at:'2026-12-01T00:00:00Z'},{user_id:'a',display_name:'가상 학생',email_masked:'st***@te***.invalid',phone:'01000001234',news_ok:false,access:'approved',pass:'susi',status:'active',joined_at:'2026-12-11T11:14:06Z',last_sign_in_at:null},{user_id:'b',display_name:null,email_masked:'x***@te***.invalid',phone:null,status:'unverified',joined_at:'2026-12-12T00:00:00Z'}],has_more:false}};
 if(name==='edu_admin_delete_member'){if(window.failDelete)return {error:{message:'x'}};window.removed=true;return {data:{status:'deleted'}}}
 if(name==='edu_admin_set_result_window')win=[{id:1,label:'수시',starts_on:args.p_starts,ends_on:args.p_ends}];
 return {data:{members:[],windows:win}};}};
</script><script type="module">import {setupContact} from '/release-contact.js';import {setupMembersAdmin} from '/release-members.js';import {setupAccessAdmin} from '/release-access.js';setupContact(db);setupAccessAdmin(db,document.querySelector('#adminPanel'));setupMembersAdmin(db,document.querySelector('#adminPanel'));window.ready=true;</script></body></html>`;
(async()=>{const browser=await(process.env.EDU_BROWSER==='webkit'?webkit:chromium).launch();try{
 const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const serve=home=>r=>{const f=new URL(r.request().url()).pathname.split('/').pop();if(!f&&home)return r.fulfill({body:home,contentType:'text/html'});const file=f||'index.html',ext=path.extname(file),local=path.join(__dirname,'..',ext==='.png'?'assets/'+file:file);const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.webmanifest':'application/manifest+json','.png':'image/png'}[ext];return !mime||!fs.existsSync(local)?r.abort():r.fulfill({body:fs.readFileSync(local),contentType:mime});};
 await page.route('https://contact.invalid/**',serve(unit));await page.route('https://pilot.invalid/**',serve());await page.route('https://cdn.jsdelivr.net/**',r=>r.fulfill({body:sdk,contentType:'application/javascript'}));
 await page.goto('https://contact.invalid/');
 // 가입 때 적은 번호가 첫 로그인에 본인 연락처로 옮겨지고, 계정 정보에서는 지워진다
 await page.waitForFunction(()=>document.querySelector('#contactPhone')?.value==='010-0000-1234');
 assert.deepEqual(await page.evaluate(()=>calls.find(c=>c.name==='edu_save_my_contact').args),{p_phone:'01000001234',p_news_ok:true});
 assert.deepEqual(await page.evaluate(()=>calls.find(c=>c.name==='updateUser').args),{data:{signup_phone:null,signup_news:null}});
 await page.locator('#contactPhone').fill('02-123');await page.getByRole('button',{name:'연락처 저장'}).click();assert.match(await page.locator('#contactStatus').textContent(),/확인해 주세요/);
 await page.locator('#contactPhone').fill('');await page.getByRole('button',{name:'연락처 저장'}).click();await page.waitForFunction(()=>document.querySelector('#contactStatus').textContent.includes('지웠어요'));assert.equal(await page.evaluate(()=>window.row),null);
 // 회원 목록
 await page.waitForSelector('#membersAdmin .access-member');const text=await page.locator('#membersAdmin').innerText();
 for(const w of ['가상 학생 · 가입 완료 · 유료 상담 수시권','010-0000-1234','이메일 인증 전','전화번호 없음','회원 4명'])assert(text.includes(w),w);
 // 회원 삭제: 원장에게는 버튼이 없고, 한 번 더 확인해야 지운다
 const row=page.locator('.access-member').filter({hasText:'지울 회원'}),deletes=()=>page.evaluate(()=>calls.filter(c=>c.name==='edu_admin_delete_member').map(c=>c.args));
 assert.equal(await page.locator('.access-member').filter({hasText:'원장'}).getByRole('button').count(),0);
 await row.getByRole('button',{name:'삭제',exact:true}).click();assert.match(await row.innerText(),/오후 9:47 가입.*모의고사 1개, 목표 대학 2개/s);
 await row.getByRole('button',{name:'취소'}).click();assert.deepEqual(await deletes(),[]);
 await page.evaluate(()=>{window.failDelete=true});await row.getByRole('button',{name:'삭제',exact:true}).click();fs.mkdirSync('artifacts',{recursive:true});await row.screenshot({path:'artifacts/edu-member-delete.png'});
 await row.getByRole('button',{name:'영구 삭제'}).click();await page.waitForFunction(()=>document.querySelector('.member-remove p')?.textContent.includes('삭제하지 못했어요'));
 await page.evaluate(()=>{window.failDelete=false});await row.getByRole('button',{name:'영구 삭제'}).click();await page.waitForFunction(()=>document.querySelector('#membersAdmin [role=status]').textContent==='회원을 삭제했어요. 회원 3명');
 assert.deepEqual((await deletes()).at(-1),{p_user_id:'t',p_confirm:'삭제'});
 await page.locator('#memberQuery').fill('없는사람');await page.getByRole('button',{name:'찾기',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#membersAdmin').textContent.includes('찾는 회원이 없어요'));
 // 상담 기간 저장 표시
 const w=page.locator('.access-window');await w.locator('input').nth(0).fill('2027-09-01');await w.locator('input').nth(1).fill('2027-09-20');await w.getByRole('button',{name:'저장',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.access-saved').textContent.includes('저장됨'));
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 // 원장이 아니면 회원 목록이 나오지 않는다
 await page.addInitScript(()=>{Object.defineProperty(window,'admin',{get:()=>false,set(){}})});await page.goto('https://contact.invalid/?member');await page.waitForFunction(()=>window.calls?.some(c=>c.name==='edu_admin_list_members'));await page.waitForTimeout(100);assert.equal(await page.locator('#membersAdmin').isVisible(),false);
 // 이미 가입된 이메일로 다시 가입하면 분명히 알린다
 await page.goto('https://pilot.invalid/?curriculum#my-page');await page.waitForFunction(()=>window.EduShell&&document.querySelector('#coachingCategory'));
 if(!await page.locator('#loginForm').isVisible())await page.getByRole('button',{name:'로그아웃',exact:true}).click();
 await page.locator('#email').fill('synthetic@example.invalid');await page.locator('#pw').fill('synthetic-password');await page.getByRole('button',{name:'회원가입',exact:true}).click();
 await page.locator('#signupPw2').fill('synthetic-password');await page.locator('#signupPhone').fill('010-0000-1234');
 await page.getByRole('button',{name:'가입하기',exact:true}).click();await page.waitForTimeout(80);assert.notEqual(await page.evaluate(()=>window.signupRequested),true,'동의 없이 가입되면 안 된다');
 await page.locator('#signupAgree').check();fs.mkdirSync('artifacts',{recursive:true});await page.locator('#auth').screenshot({path:'artifacts/edu-signup-phone.png'});
 await page.evaluate(()=>{window.signupExisting=true;});await page.getByRole('button',{name:'가입하기',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('이미 가입된 이메일'));
 assert.equal(await page.locator('#signupPhone').isVisible(),false);assert.deepEqual(errors,[]);console.log('PASS 연락처·회원 목록');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1);});
