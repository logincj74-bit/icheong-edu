// 정시 상담(대학 골라 비교): 대학 이름으로 찾기, 대학 골라 비교하기, 고른 대학만 출력·PDF 저장(모두 가상 자료).
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');const {chromium,webkit}=require('playwright');
const root=path.join(__dirname,'..');let sdk=require(root+'/tests/release-fixture-sdk.cjs');
const R=[];const cut=(university,unit,group,base,over={})=>R.push({university,unit,campus:null,round:'jeongsi',state:'published',result_year:2026,program_type:'csat',program_name:'일반전형',csat_group:group,quota:20,extra_admits:7,final_cut_70:null,score_basis:'최종등록자 백분위',source_title:'가상 자료',note:`백분위 70% 국어 ${base} 수학 ${base-1} 탐구1 사탐 ${base-2} 탐구2 사탐 ${base-1} 영어등급 2 한국사등급 2`,...over});
cut('서울대학교','경영대학','na',97);cut('연세대학교','경영학과','ga',95);cut('고려대학교','경영대학','ga',93);cut('전북대학교','경상계열','na',80);
const elem=(university,unit,group,over={})=>R.push({university,unit,campus:null,round:'jeongsi',state:'published',result_year:2026,program_type:'csat',program_name:'수능(일반전형)',csat_group:group,quota:50,extra_admits:7,final_cut_70:500,score_basis:'최종등록자 수능 환산점수',source_title:'가상 자료',note:'백분위 평균 70% 81.0; 백분위 70% 국어 82.0 수학 79.0 탐구1 사탐 81.0 탐구2 사탐 83.0 평균백분위 81.0 영어등급 2.0',...over});
for(const u of ['경인','공주','광주','진주'])elem(u+'교육대학교','초등교육과','na');elem('부산대학교','초등교육학부','na',{campus:'연제캠퍼스'});elem('이화여자대학교','초등교육과','ga');elem('한국교원대학교','초등교육과','ga');
elem('청주교육대학교','초등교육학과','na',{note:'백분위 평균 70% 72.0; 백분위 70% 국어 76.0 수학 67.0 평균백분위 72.0 영어등급 2.0'});
for(const [u,note] of [['서울','백분위 평균 70% 84.5'],['대구','백분위 70% 국어 81 수학 84 탐구1 69 탐구2 77 영어등급 3'],['춘천','백분위 70% 국어 76 수학 67 탐구1 71 탐구2 74 영어등급 3']]){elem(u+'교육대학교','초등교육학과','na',{final_cut_70:null,...(u==='춘천'?{score_basis:'수능 환산점수 평균·최저(최종등록자, 600점 만점)',note:'수능 환산점수(최종등록자) 평균 390.5 · 최저 380.2'}:{score_basis:null,note:'성적 미공개: 추가 안내자료 참고'})});elem(u+'교육대학교','초등교육학과','na',{result_year:2025,note});}
R.push({university:'전주교육대학교',unit:'전체 모집단위(전형 합계)',campus:'본교',round:'jeongsi',state:'published',result_year:2026,program_type:'csat',program_name:'일반학생',quota:100,extra_admits:5,final_cut_70:null,score_basis:'수능 환산점수 80% cut(대학 공개 기준, 메모 참고)',source_title:'가상 자료',note:'수능 환산점수 80% cut(최종 입학자) 700.5; 충원 칸 = 추가합격 예비후보 번호(1~3차 누적, 대학 발표값)'});
sdk=sdk.replace('async rpc(name, args = {}) {',`async rpc(name, args = {}) {
 const R=${JSON.stringify(R)};if(name==='edu_member_list_results')return {data:R.filter(r=>r.university===args.p_university),error:null};`);
(async()=>{const b=await (process.env.EDU_BROWSER==='webkit'?webkit:chromium).launch();const errors=[];try{const page=await b.newPage({viewport:{width:390,height:844},acceptDownloads:true});page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(e.message));
await page.route('https://pilot.invalid/**',route=>{const u=new URL(route.request().url()).pathname;const file=u.split('/').pop()||'index.html';const ext=path.extname(file);const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.webmanifest':'application/manifest+json','.png':'image/png'}[ext];const local=path.join(root,ext==='.png'?path.join('assets',file):file);if(!mime||!fs.existsSync(local))return route.abort();return route.fulfill({body:fs.readFileSync(local),contentType:mime});});
await page.route('https://cdn.jsdelivr.net/**',r=>r.fulfill({body:sdk,contentType:'application/javascript'}));
await page.goto('https://pilot.invalid/?curriculum&admin=owner');await page.waitForFunction(()=>window.EduShell);await page.waitForTimeout(1000);
await page.evaluate(()=>window.EduShell.go('compass'));await page.locator('.compass-tabs button',{hasText:'정시 상담'}).click();
const L=t=>page.locator('.compass-jeongsi label',{hasText:new RegExp('^'+t)}).locator('input,select').first();
const go=async q=>{await L('대학과 학과').fill(q);for(const n of ['탐구 1 표준점수','탐구 2 표준점수'])if(await L(n).isVisible())await L(n).fill('65');await page.locator('.compass-jeongsi form>button',{hasText:'정시 비교하기'}).click();await page.waitForFunction(()=>!document.querySelector('.compass-jeongsi form>button').disabled);};
const out=page.locator('.compass-jeongsi .compass-result');const cards=async()=>(await out.locator('.susi-card h4').allInnerTexts()).map(t=>t.split(' ')[0]);
for(const [n,v] of [['국어 백분위',94],['국어 표준점수',131],['수학 백분위',93],['수학 표준점수',132],['탐구 1 백분위',92],['탐구 2 백분위',91]])await L(n).fill(String(v));
// 1. 대학 네 곳을 적으면 네 곳이 적은 순서로 나오고, 견줄 수 없는 곳은 이유가 보인다.
await go('서울대 연세대 고려대 전북대 경영');
assert.deepEqual(await cards(),['서울대학교','연세대학교','고려대학교','전북대학교']);
assert.equal(await out.locator('.susi-chart-screen svg').count(),1);
assert.match(await out.locator('.susi-card').first().innerText(),/제2외국어/);
assert.doesNotMatch(await out.innerText(),/NaN|undefined|null/);
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
// 2. 두 곳만 고르면 제목·표·조건에 고르지 않은 대학이 남지 않는다.
const chip=n=>out.locator('.susi-pick button',{hasText:n});
await chip('연세대').click();await chip('고려대').click();
assert.deepEqual(await cards(),['연세대학교','고려대학교']);
assert.equal(await out.locator('h3').first().innerText(),'연세대·고려대 경영 정시 상담');
assert.doesNotMatch(await out.locator('.susi-intro').innerText()+await out.locator('.susi-view').innerText(),/전북대|서울대/);
// 3. PDF로 저장한다. 파일 이름은 컴퓨터의 언어 설정에 따라 바뀌어 읽히므로 링크에서 직접 확인한다.
await page.evaluate(()=>{const click=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.download)globalThis.savedAs=this.download;return click.call(this);};});
await out.locator('.susi-actions button').click();await page.locator('.print-note input').fill('김하늘');
const [file]=await Promise.all([page.waitForEvent('download'),page.locator('.print-note').getByRole('button',{name:'PDF 저장'}).click()]);
assert.ok(file);await page.locator('.print-note').getByRole('button',{name:'닫기'}).click();
const printPages=require('./print-pages.cjs');
const paper=await printPages(page,out.locator('.susi-actions button'),{memo:'가군과 나군을 함께 보세요.',shot:'pick'});assert.match(paper,/연세대학교/);assert.doesNotMatch(paper,/전북대/);
assert.equal(await page.evaluate(()=>globalThis.savedAs),'청라-정시상담-연세대고려대경영-김하늘.pdf');
// 4. 없는 대학은 이름을 알려 준다. 지역만 적어도 찾는다.
await go('없는대 경영');assert.match(await out.innerText(),/없는대/);assert.equal(await out.locator('.susi-card').count(),0);
// 원장 대상이 아닌 대학은 이름을 적어도, 지역으로 찾아도, 목록에서도 나오지 않는다. 남기기로 한 곳은 나온다.
await go('상명대 경영');assert.match(await out.innerText(),/상명대/);assert.equal(await out.locator('.susi-card').count(),0);
await go('제주대 경영');assert.equal(await out.locator('.susi-card').count(),0);assert.doesNotMatch(await out.innerText(),/NaN|undefined|null/);await go('제주대');assert.deepEqual(await cards(),['제주대학교']);assert.doesNotMatch(await out.innerText(),/경영학과|초등교육/);assert.match(await out.innerText(),/수의예과/);
await go('서울 컴퓨터');const seoul=await cards();assert.ok(seoul.includes('서울과학기술대학교'));for(const n of ['상명대학교','광운대학교','명지대학교','경기대학교','성신여자대학교'])assert.ok(!seoul.includes(n),n);
const names=await page.evaluate(()=>[...document.querySelectorAll('#compass select option, .compass-tabs ~ * select option')].map(o=>o.textContent));assert.ok(names.includes('한국항공대학교')&&names.includes('한국기술교육대학교'));assert.ok(!names.some(n=>/^(상명|광운|명지|경기|성신여자)대학교$/.test(n)));
// 전에 상명대를 골라 저장해 둔 기기에서도 넣은 성적은 남는다.
const saved=await page.evaluate(()=>{const k=Object.keys(localStorage).find(x=>x.startsWith('edu-compass:1:')&&x.endsWith(':jeongsi'));const v=JSON.parse(localStorage.getItem(k));const old=v.picks[1];v.values=v.values.map(x=>x===old?'상명대학교':x);v.picks[1]='상명대학교';v.picks[2]='경영학부';localStorage.setItem(k,JSON.stringify(v));return old;});assert.ok(saved);
await page.reload();await page.waitForFunction(()=>window.EduShell);await page.waitForTimeout(1000);await page.evaluate(()=>window.EduShell.go('compass'));await page.locator('.compass-tabs button',{hasText:'정시 상담'}).click();
assert.equal(await L('국어 백분위').inputValue(),'94');assert.equal(await L('수학 표준점수').inputValue(),'132');
await go('전북 간호');assert.ok((await cards()).includes('원광대학교'));assert.ok(!(await cards()).includes('서울대학교'));
// 5. 한 학과 자세히는 그대로 쓸 수 있고, 2028로 바꿔도 비교된다.
await page.locator('.compass-modes button',{hasText:'한 학과 자세히'}).click();assert.equal(await L('대학과 학과').isVisible(),false);
const only=page.locator('.compass-jeongsi label.one-only select');await only.nth(0).selectOption('전북대학교');await only.nth(1).selectOption('간호학과');
await page.locator('.compass-jeongsi form>button',{hasText:'환산점수 계산'}).click();const one=out.locator('button',{hasText:'출력 · PDF 저장'});await page.waitForFunction(()=>{const b=[...document.querySelectorAll('.compass-jeongsi .compass-result>button')].at(-1);return b&&!b.disabled;});
assert.match(await printPages(page,one,{shot:'one'}),/전북대 간호학과[\s\S]*상담 의견[\s\S]*환산 점수/);
// 6. 대학 찾기와 지원 조합도 같은 표지로 나온다.
await page.locator('.compass-tabs button',{hasText:'대학 찾기'}).click();const find=page.locator('.compass-find');
for(const [n,v] of [['국어 표준점수',131],['국어 백분위',94],['수학 표준점수',132],['수학 백분위',93],['탐구1 표준점수',65],['탐구1 백분위',92],['탐구2 표준점수',65],['탐구2 백분위',91]])await find.getByLabel(n,{exact:true}).fill(String(v));
await find.getByLabel('수학 선택과목').selectOption('probability');await find.getByLabel('영어 등급').selectOption('2');await find.getByLabel('한국사 등급').selectOption('2');
await find.locator('.find-go').click();await find.locator('.find-add').first().waitFor();await find.locator('.find-add').first().click();
assert.match(await printPages(page,find.locator('.compass-result>button'),{shot:'find'}),/갈 만한 대학[\s\S]*여유/);
await page.locator('.compass-tabs button',{hasText:'지원 조합'}).click();const combo=page.locator('.compass-combo');await page.waitForFunction(()=>!document.querySelector('.combo-actions button').disabled);
assert.match(await printPages(page,combo.locator('.combo-actions button').first(),{shot:'combo'}),/정시 지원 조합[\s\S]*가군/);
// 직접 골라 담기는 눈에 띄는 큰 단추이고, 눌러서 담을 수 있다.
const add=combo.locator('.combo-add>summary');const size=await add.boundingBox(),wide=await combo.locator('.combo-sheet').boundingBox();assert.ok(size.height>=56&&size.width>=wide.width-2,JSON.stringify(size));
if(process.env.PRINT_SHOTS){await add.scrollIntoViewIfNeeded();await page.screenshot({path:process.env.PRINT_SHOTS+'/add.png'});}
await add.click();await combo.locator('.combo-form button').click();assert.match(await combo.locator('p[role=status]').innerText(),/군에 담았어요|바꿨어요/);
// 7. 예전 앱에서 비교한 조합은 지원 조합을 열 때 같은 성적으로 저절로 다시 견준다.
const openCombo=async()=>{await page.reload();await page.waitForFunction(()=>window.EduShell);await page.waitForTimeout(1000);await page.evaluate(()=>window.EduShell.go('compass'));await page.locator('.compass-tabs button',{hasText:'지원 조합'}).click();};
const old=(change)=>page.evaluate(([c])=>{const k=Object.keys(localStorage).find(x=>x.startsWith('edu-compass:1:')&&x.endsWith(':combo'));const v=JSON.parse(localStorage.getItem(k));v['2027']={가:null,나:{year:'2027',university:'전주교육대학교',unit:'초등교육과',group:'나',quota:125,compare:null,why:'견줄 수 있는 작년 합격선이 없어요'},다:null};delete v.made;if(c.noInput)delete v.inputs;localStorage.setItem(k,JSON.stringify(v));},[change]);
for(const change of [{},{noInput:true}]){await old(change);await openCombo();await combo.locator('.combo-card .compass-chart').waitFor();const t=await combo.locator('.combo-card').nth(1).innerText();assert.match(t,/내 점수 [\d.]+ · 작년 합격선 700\.5/);assert.match(t,/작년 800점 만점/);assert.match(t,/과목별 합격선을 발표하지 않아/);assert.doesNotMatch(t,/견줄 수 있는 작년 합격선이 없어요|NaN|undefined/);assert.equal(await combo.getByText('앱이 새로워지기 전에').count(),0);}
if(process.env.PRINT_SHOTS)await combo.locator('.combo-card').nth(1).screenshot({path:process.env.PRINT_SHOTS+'/jnue-card.png'});
// 초등교육과가 있는 대학은 모두 도표가 나온다.
const ELEM=[['경인교육대학교','초등교육과','나'],['공주교육대학교','초등교육과','나'],['광주교육대학교','초등교육과','나'],['대구교육대학교','초등교육과','나'],['부산대학교','초등교육학부 (연제)','나'],['서울교육대학교','초등교육과','나'],['진주교육대학교','초등교육과','나'],['청주교육대학교','초등교육과','나'],['춘천교육대학교','초등교육학과','나'],['이화여자대학교','초등교육과','가'],['한국교원대학교','초등교육과','가']];
await page.locator('.compass-tabs button',{hasText:'정시 상담'}).click();await page.locator('.compass-modes button',{hasText:'대학 골라 비교'}).click();await go('대구교대 이화여대 초등');for(const [n,v] of [['국어 최고 표준점수',147],['수학 최고 표준점수',139],['탐구 1 최고 표준점수',72],['탐구 2 최고 표준점수',72]])if(await L(n).isVisible())await L(n).fill(String(v));
for(const [university,unit,group] of ELEM){await page.evaluate(([university,unit,group])=>{const k=Object.keys(localStorage).find(x=>x.startsWith('edu-compass:1:')&&x.endsWith(':combo'));const p={year:'2027',university,unit,group,quota:1,compare:null,why:'옛 문구'};localStorage.setItem(k,JSON.stringify({'2027':{가:null,나:null,다:null,[group]:p}}));},[university,unit,group]);await openCombo();const card=combo.locator('.combo-card').filter({hasText:unit});await card.locator('.compass-chart').waitFor().catch(async()=>{throw Error(university+' 도표 없음: '+await card.innerText());});assert.doesNotMatch(await card.innerText(),/NaN|undefined|옛 문구/);if(university==='춘천교육대학교'){const t=await card.innerText();assert.match(t,/작년 평균 390\.5/);assert.match(t,/작년 600점 만점/);assert.match(t,/최저 380\.2점/);assert.doesNotMatch(t,/재작년/);assert.match(await card.locator('.compass-chart').textContent(),/작년 평균/);}if(process.env.PRINT_SHOTS)await card.screenshot({path:process.env.PRINT_SHOTS+'/edu-'+university.slice(0,2)+'.png'});}
// 성적을 알 수 없으면 바꾸지 않고 다시 비교하라고 알려 준다.
await page.evaluate(()=>{const k=Object.keys(localStorage).find(x=>x.startsWith('edu-compass:1:')&&x.endsWith(':jeongsi'));localStorage.removeItem(k);});await old({noInput:true});await openCombo();await page.waitForTimeout(500);assert.match(await combo.innerText(),/앱이 새로워지기 전에[\s\S]*견줄 수 있는 작년 합격선이 없어요/);
await page.locator('.compass-tabs button',{hasText:'정시 상담'}).click();for(const [n,v] of [['국어 백분위',94],['국어 표준점수',131],['수학 백분위',93],['수학 표준점수',132],['탐구 1 백분위',92],['탐구 2 백분위',91]])await L(n).fill(String(v));
await page.locator('.compass-modes button',{hasText:'대학 골라 비교'}).click();
await L('학년도').selectOption('2028');await go('전북대 경영');assert.match(await out.innerText(),/통합형/);assert.deepEqual(await cards(),['전북대학교']);
// 8. 캠퍼스가 둘 이상인 대학은 학과마다 캠퍼스를 적는다.
await L('학년도').selectOption('2027');await go('전북대 수의예');assert.match(await out.locator('.susi-card').innerText(),/특성화캠퍼스\(익산\) · 1학년은 전주/);
if(process.env.PRINT_SHOTS)await out.locator('.susi-card').screenshot({path:process.env.PRINT_SHOTS+'/campus-vet.png'});
await go('전북대 경희대 간호');const campus=await out.locator('.unit-campus').allInnerTexts();assert.ok(campus.includes('전주캠퍼스')&&campus.includes('서울캠퍼스'),campus.join());
if(process.env.PRINT_SHOTS)await out.screenshot({path:process.env.PRINT_SHOTS+'/campus-list.png'});
await page.locator('.compass-tabs button',{hasText:'지원 조합'}).click();if(!await combo.locator('.combo-form').isVisible())await add.click();
await combo.locator('.combo-form select').first().selectOption('전북대학교');await combo.getByLabel('모집단위 검색').fill('익산');
const ik=await combo.locator('.combo-form select').last().locator('option').allInnerTexts();assert.equal(ik.length,3);assert.ok(ik.every(t=>/특성화캠퍼스\(익산\)/.test(t)),ik.join());
await combo.locator('.combo-form select').last().selectOption({label:ik.find(t=>t.startsWith('수의예과'))});await combo.locator('.combo-form button').click();
await combo.locator('.combo-campus',{hasText:'특성화캠퍼스(익산)'}).waitFor();
if(process.env.PRINT_SHOTS)await combo.locator('.combo-card',{hasText:'수의예과'}).screenshot({path:process.env.PRINT_SHOTS+'/campus-combo.png'});
assert.deepEqual(errors,[]);console.log('jeongsi school picker passed');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
