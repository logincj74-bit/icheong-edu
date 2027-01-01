// 수시 상담: 대학 이름으로 찾기, 대학 골라 비교하기, 고른 대학만 출력·PDF 저장(모두 가상 자료).
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');const {chromium,webkit}=require('playwright');
const root=path.join(__dirname,'..');let sdk=require(root+'/tests/release-fixture-sdk.cjs');
const S=[['s','서울대학교','서울'],['y','연세대학교','서울'],['k','고려대학교','서울'],['j','전북대학교','전북'],['n','남서울대학교','충남'],['m','상명대학교','서울']];const U=S.map(([id,name,region])=>({id,name,region}));
const P=[],R=[];let q=0;S.forEach(([id,n],i)=>{for(const un of ['경영학과','간호학과'])[['학생부교과(추천)','school_record',i%2?'국어, 수학, 영어, 탐구 중 3개 영역 등급 합 7 이내':'없음'],['학생부종합(일반)','comprehensive','없음'],['논술전형','essay','국어, 수학, 영어, 탐구 중 2개 영역 등급 합 3 이내']].forEach(([pn,pt,cm],k)=>{P.push({id:'p'+q++,university_id:id,university:n,unit:un,campus:null,round:'susi',admission_year:2028,program_type:pt,program_name:pn,quota:10+i*3+k,method:'가상 100%',csat_minimum:cm});for(const y of [2026,2025])if(k<2)R.push({university:n,unit:un,campus:null,round:'susi',state:'published',result_year:y,program_type:pt,program_name:pn,final_cut_70:+(1.1+i*0.4+k*0.35+(y%2)*0.1).toFixed(2),score_basis:'학생부 등급(9등급)',source_title:'가상 자료'});});});
sdk=sdk.replace('async rpc(name, args = {}) {',`async rpc(name, args = {}) {
 const U=${JSON.stringify(U)},P=${JSON.stringify(P)},R=${JSON.stringify(R)};const pg=(a)=>({data:{records:a.slice(args.p_offset,args.p_offset+args.p_limit),has_more:a.length>args.p_offset+args.p_limit},error:null});
 if(name==='edu_public_list_universities'&&args.p_limit===50&&args.p_query==='')return pg(U);
 if(name==='edu_public_list_programs'&&args.p_filter?.round==='susi')return pg(P.filter(p=>args.p_filter.university_id?p.university_id===args.p_filter.university_id:p.unit.includes(args.p_filter.query)));
 if(name==='edu_member_list_results')return {data:R.filter(r=>r.university===args.p_university),error:null};`);
(async()=>{const b=await (process.env.EDU_BROWSER==='webkit'?webkit:chromium).launch();const errors=[];try{const page=await b.newPage({viewport:{width:390,height:844},acceptDownloads:true});page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(e.message));
await page.route('https://pilot.invalid/**',route=>{const u=new URL(route.request().url()).pathname;const file=u.split('/').pop()||'index.html';const ext=path.extname(file);const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.webmanifest':'application/manifest+json','.png':'image/png'}[ext];const local=path.join(root,ext==='.png'?path.join('assets',file):file);if(!mime||!fs.existsSync(local))return route.abort();return route.fulfill({body:fs.readFileSync(local),contentType:mime});});
await page.route('https://cdn.jsdelivr.net/**',r=>r.fulfill({body:sdk,contentType:'application/javascript'}));
await page.goto('https://pilot.invalid/?curriculum&admin=owner');await page.waitForFunction(()=>window.EduShell);await page.waitForTimeout(1000);
await page.evaluate(()=>window.EduShell.go('compass'));await page.locator('.compass-tabs button',{hasText:'수시'}).click();
const L=t=>page.locator('.susi-body label',{hasText:new RegExp('^'+t)}).locator('input,select').first();
const go=async q=>{await L('희망 학과').fill(q);await page.locator('.susi-body form button',{hasText:'수시 전형 찾기'}).click();await page.waitForFunction(()=>!document.querySelector('.susi-body form>button').disabled);};
const cards=async()=>(await page.locator('.susi-view>.susi-card h4').allInnerTexts()).map(t=>t.split(' ')[0]);
await L('내신 평균 등급').fill('1.3');
await go('서울대 경영');assert.deepEqual(await cards(),['서울대학교']);assert.equal(await page.locator('.susi-pick').count(),0);
await go('상명대 경영');assert.deepEqual(await cards(),[]);await go('서울 경영');assert.deepEqual((await cards()).sort(),['고려대학교','서울대학교','연세대학교']);
await go('가상대 경영');assert.match(await page.locator('.susi-body .compass-result').innerText(),/대학 목록에서 찾지 못했어요/);
await go('서울대 연세대 고려대 경영');assert.deepEqual(await cards(),['서울대학교','연세대학교','고려대학교']);assert.equal(await page.locator('.susi-compare tr').count(),4);
assert.equal(await page.locator('.susi-chart-screen svg text',{hasText:/년 합격선 /}).count(),6);assert.equal(await page.locator('.susi-chart-paper').isVisible(),false);assert.doesNotMatch(await page.locator('body').innerText(),/걸침|안쪽|바깥쪽/);if(process.env.PRINT_SHOTS)await page.locator('.susi-chart').screenshot({path:process.env.PRINT_SHOTS+'/screen.png'});
const pick=page.locator('.susi-pick');for(const n of ['서울대','고려대'])await pick.getByRole('button',{name:n}).click();
assert.deepEqual(await cards(),['서울대학교','고려대학교']);assert.equal(await page.locator('.susi-chart-screen svg text',{hasText:/년 합격선 /}).count(),4);assert.equal(await pick.locator('[aria-pressed="true"]').count(),2);assert.equal(await page.locator('.susi-compare tr').count(),3);
assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
await page.locator('.susi-actions button').click();await page.locator('.print-note input').fill('가상');await page.locator('.print-note').getByRole('button',{name:'PDF 저장'}).click();
await page.locator('.print-note [role=status]',{hasText:'PDF를 만들었어요'}).waitFor({timeout:20000});await page.locator('.print-note').getByRole('button',{name:'닫기'}).click();
const printed=await require('./print-pages.cjs')(page,page.locator('.susi-actions button'),{memo:'면접 준비를 시작하세요.',shot:'susi'});assert.match(printed,/서울대학교/);assert.match(printed,/고려대학교/);assert.doesNotMatch(printed,/연세/);
await pick.getByRole('button',{name:'전체'}).click();assert.equal((await cards()).length,3);
// 석차 칸은 접혀 있지 않고, 결과에서 바로 갈 수 있으며, 넣으면 판정이 한 값으로 바뀐다.
const box=page.locator('.susi-rank');assert.equal(await box.isVisible(),true);assert.equal(await page.locator('.susi-overview .susi-rank-go').count(),1);await page.locator('.susi-overview .susi-rank-go').click();await page.waitForFunction(()=>document.activeElement?.dataset.rank==='credit');
assert.doesNotMatch(printed,/석차 넣으러 가기/);const put=async(n,v)=>{const row=box.locator('.susi-rank-row').nth(n);for(const [k,x] of Object.entries(v))await row.locator(`[data-rank=${k}]`).fill(String(x));};
await put(0,{name:'국어',credit:4,rank:5,total:200});assert.match(await box.locator('.susi-rank-live').innerText(),/전체 학점/);await put(1,{name:'수학',credit:4,rank:10});assert.match(await box.locator('.susi-rank-live').innerText(),/모두 적은/);
await L('내신 평균 등급').fill('');await put(1,{total:200});await put(2,{name:'영어',credit:2,rank:40,total:200});assert.equal(await box.locator('.susi-rank-row').count(),4);
assert.match(await box.locator('.susi-rank-live').innerText(),/과목 3개, 10학점 → 9등급제로 1\.8등급/);await box.getByRole('button',{name:'이 석차로 다시 계산'}).click();await page.waitForFunction(()=>/9등급제로는 1\.8등급/.test(document.querySelector('.susi-intro')?.innerText||''));
assert.equal(await page.locator('.susi-rank-go').count(),0);assert.doesNotMatch(await page.locator('.susi-view').innerText(),/아직 알 수 없/);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
if(process.env.PRINT_SHOTS){await box.screenshot({path:process.env.PRINT_SHOTS+'/rank.png'});await page.locator('.susi-chart').screenshot({path:process.env.PRINT_SHOTS+'/exact.png'});await page.locator('.susi-overview').screenshot({path:process.env.PRINT_SHOTS+'/over.png'});}
assert.deepEqual(errors,[]);console.log('susi school picker passed');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
