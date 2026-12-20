// 학교 단위 변경사항 관리 화면: 합성 자료로 조회·등록(비공개)·공개 전환·권한 거부를 확인한다.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,webkit}=require('playwright');
const fixture=String.raw`
window.calls=[];window.role=true;let user={id:'synthetic-admin'};
const U='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',S='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
window.rows=[{id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',university_id:U,university:'가상대학교',admission_year:2028,category:'전형방법',field:'<b>정시</b> 반영',scope:null,before_value:'수능 100%',after_value:'수능 80%',source_id:S,source_title:'가상 시행계획',source_url:'https://example.invalid/a.pdf',source_page:'4',announced_on:null,note:null,state:'published',sort_order:1}];
window.db={auth:{async getUser(){return {data:{user}}}},async rpc(name,args){
 calls.push({name,args});if(name==='edu_admin_context')return {data:{is_admin:role&&!!user}};
 if(!role||!user)return {error:{code:'42501'}};
 if(name==='edu_admin_list_admissions')return {data:{records:[{id:U,name:'가상대학교'}],has_more:false}};
 if(name==='edu_admin_list_university_changes')return {data:{records:rows.map(r=>({...r})),sources:[{id:S,university:'가상대학교',title:'가상 시행계획',source_url:'https://example.invalid/a.pdf',announced_on:'2026-04-30'}]}};
 if(name==='edu_admin_save_university_change'){const id='dddddddd-dddd-4ddd-8ddd-dddddddddddd';rows.push({...args.p_payload,id,university:'가상대학교',source_title:'가상 시행계획'});return {data:{id,state:args.p_payload.state}};}
 if(name==='edu_admin_set_university_change_state'){const r=rows.find(x=>x.id===args.p_id);r.state=args.p_state;return {data:{id:r.id,state:r.state}};}
 throw Error('Unexpected RPC '+name);
}};
`;
const html=`<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/release.css"><style>[hidden]{display:none!important}</style><body><main><section id="adminPanel"></section></main><script>${fixture}</script><script type="module">import {setupUniversityChangesAdmin} from '/release-univ-admin.js';setupUniversityChangesAdmin(db,document.querySelector('#adminPanel'));window.ready=true;</script></body></html>`;
(async()=>{const browser=await(process.env.EDU_BROWSER==='webkit'?webkit:chromium).launch();try{
 const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('https://univadmin.invalid/**',r=>{const file=new URL(r.request().url()).pathname.slice(1);if(file&&!fs.existsSync(path.join(__dirname,'..',file)))return r.abort();return r.fulfill({body:file?fs.readFileSync(path.join(__dirname,'..',file)):html,contentType:file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'text/html'})});
 await page.goto('https://univadmin.invalid/');await page.waitForFunction(()=>window.ready);
 await page.getByRole('button',{name:'변경사항 조회',exact:true}).click();await page.waitForSelector('#univChangeList article');
 assert.match(await page.locator('#univChangeList').innerText(),/<b>정시<\/b> 반영/);assert.equal(await page.locator('#univChangeList b').count(),0);
 await page.getByRole('button',{name:'새 변경사항 등록',exact:true}).click();
 await page.locator('#univChange-university_id').selectOption('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
 await page.locator('#univChange-category').fill('수능최저');await page.locator('#univChange-field').fill('적용 영역');
 await page.locator('#univChangeForm textarea[name=after_value]').fill('3개 영역 합 7');
 await page.locator('#univChange-source_id').selectOption('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');await page.locator('#univChange-source_page').fill('5');
 await page.getByRole('button',{name:'비공개로 저장',exact:true}).click();
 await page.waitForFunction(()=>calls.some(x=>x.name==='edu_admin_save_university_change'));
 const save=await page.evaluate(()=>calls.find(x=>x.name==='edu_admin_save_university_change'));
 assert.equal(save.args.p_id,null);assert.equal(save.args.p_payload.state,'draft');assert.equal(save.args.p_payload.before_value,null);assert.equal(save.args.p_payload.admission_year,2028);
 await page.waitForFunction(()=>document.querySelectorAll('#univChangeList article').length===2);
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'공개',exact:true}).click();
 await page.waitForFunction(()=>calls.some(x=>x.name==='edu_admin_set_university_change_state'&&x.args.p_state==='published'));
 for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`overflow ${width}`);}
 await page.evaluate(()=>{window.role=false;document.dispatchEvent(new CustomEvent('edu:auth',{detail:{id:'synthetic-member'}}))});
 await page.getByRole('button',{name:'변경사항 조회',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#univChangeStatus').textContent.includes('원장 계정만'));
 assert.equal(await page.locator('#univChangeList article').count(),0);
 assert.deepEqual(errors,[]);console.log('university changes admin passed');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1);});
