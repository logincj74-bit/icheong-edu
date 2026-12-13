const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium,webkit}=require('playwright');
const sdk=require('./fixture-sdk.cjs');
(async()=>{
 const browser=await(process.env.EDU_BROWSER==='webkit'?webkit:chromium).launch();
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://pilot.invalid/**',route=>{
   const file=new URL(route.request().url()).pathname.split('/').pop()||'index.html';
   if(!/^[\w.-]+\.(html|js|css|webmanifest)$/.test(file)||!fs.existsSync(path.join(__dirname,'..',file)))return route.abort();
   return route.fulfill({body:fs.readFileSync(path.join(__dirname,'..',file)),contentType:file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'text/html'});
  });
  // Same auth/score fixture as regression suite; new API fixtures are deliberately isolated from production.
  const fixture=sdk.replace("async rpc(name, args = {}) {",`async rpc(name, args = {}) {
    if(name==='edu_release_list_admissions')return {data:{records:[{id:'fixture-admission',university:'가상대학교',admission_year:2028,title:'가상 전형 · 자동 검사 전용',quota:0,source_url:'javascript:alert(1)',announced_on:'2026-12-13',verified_at:'2026-12-13',before:'가상 변경 전',after:'가상 변경 후'}],has_more:false}};
    if(name==='edu_release_list_content')return window.contentMissing?{error:{code:'PGRST202'}}:{data:{records:[{id:'fixture-coaching',title:'가상 콘텐츠 · 자동 검사 전용',body:'<script>window.injected=true</script>\\n둘째 문단',source_url:'https://example.invalid/source',updated_at:'2026-12-13'}],has_more:false}};
  `);
  await page.route('https://cdn.jsdelivr.net/**',r=>r.fulfill({body:fixture,contentType:'application/javascript'}));
  await page.goto('https://pilot.invalid/?curriculum');
  await page.waitForFunction(()=>window.EduShell&&document.querySelector('#coachingCategory'));
  assert.equal(await page.locator('.menu-card').count(),11);
  assert.equal(await page.locator('.edu-nav a').count(),5);
  assert(await page.locator('#dashboard').isVisible());assert(!(await page.locator('#exams').isVisible()));
  for(const size of [320,390,768,1280]){
   await page.setViewportSize({width:size,height:900});
   for(const route of ['home','admissions','briefings','calendar','scores','analysis','universities','coaching','materials','educationInstitutions','notices','my-page']){
    await page.evaluate(id=>window.EduShell.go(id),route);
    await page.waitForTimeout(40);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${route} overflow at ${size}`);
   }
  }
  await page.evaluate(()=>window.EduShell.go('admissions'));
  await page.getByRole('button',{name:'자료 검색',exact:true}).click();
  await page.waitForSelector('#admissionResults article');
  assert.match(await page.locator('#admissionResults').innerText(),/모집인원: 0/);
  assert.equal(await page.locator('#admissionResults a[href^="javascript:"]').count(),0);
  await page.evaluate(()=>window.EduShell.go('coaching'));
  await page.getByRole('button',{name:'학습코칭 보기',exact:true}).click();
  await page.waitForSelector('#coachingResults article');
  assert.equal(await page.evaluate(()=>window.injected),undefined);
  assert.match(await page.locator('#coachingResults').innerText(),/<script>/);
  assert(await page.getByRole('button',{name:'인쇄 · PDF 저장',exact:true}).isVisible());
  await page.evaluate(()=>window.contentMissing=true);
  await page.getByRole('button',{name:'학습코칭 보기',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#coachingResults').textContent.includes('서버 연결'));
  await page.evaluate(()=>window.EduShell.go('analysis'));
  await page.waitForSelector('#longTermChart svg');
  assert.equal(await page.locator('#longTermChart tbody tr').count(),3);
  await page.locator('#trendCurriculum').selectOption('integrated');
  assert.equal(await page.locator('#longTermChart tbody tr').count(),3);
  await page.evaluate(()=>window.EduShell.go('calendar'));
  await page.locator('#calendarMonth').fill('2027-11');await page.locator('#calendarMonth').dispatchEvent('change');
  assert.match(await page.locator('#monthEvents').innerText(),/2027-11-18/);
  await page.evaluate(()=>window.EduShell.go('scores'));
  await page.locator('#title').fill('저장하지 않은 가상 시험');
  page.once('dialog',d=>d.dismiss());
  await page.locator('.edu-nav a[href="#home"]').click();
  assert.equal(new URL(page.url()).hash,'#scores');
  page.once('dialog',d=>d.accept());
  await page.locator('.edu-nav a[href="#home"]').click();
  assert.equal(new URL(page.url()).hash,'#home');
  await page.evaluate(()=>window.EduDrafts.saved(document.querySelector('#examForm')));
  await page.evaluate(()=>window.EduShell.go('educationInstitutions'));
  assert.equal(await page.locator('#educationInstitutions a').count(),2);
  assert.equal(await page.locator('#educationInstitutions a').first().getAttribute('href'),'https://logincj74-bit.github.io/cheongla-coaching/');
  await page.evaluate(()=>window.EduShell.go('home'));
  fs.mkdirSync('artifacts',{recursive:true});
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:'artifacts/edu-home-mobile-'+(process.env.EDU_BROWSER||'chromium')+'.png',fullPage:true});
  await page.setViewportSize({width:1280,height:900});await page.screenshot({path:'artifacts/edu-home-desktop-'+(process.env.EDU_BROWSER||'chromium')+'.png',fullPage:true});
  await page.goto('https://pilot.invalid/#my-page');
  await page.waitForSelector('#coachingCategory',{state:'attached'});
  assert(await page.locator('#loginForm').isVisible());
  await page.locator('#email').fill('synthetic@example.invalid');await page.locator('#pw').fill('synthetic-password');
  await page.locator('[data-password-toggle="pw"]').click();assert.equal(await page.locator('#pw').getAttribute('type'),'text');
  await page.getByRole('button',{name:'회원가입',exact:true}).click();await page.waitForFunction(()=>window.signupRequested===true);
  await page.getByRole('button',{name:'비밀번호 찾기',exact:true}).click();await page.waitForFunction(()=>window.resetEmail==='synthetic@example.invalid');
  await page.locator('#pw').fill('synthetic-password');await page.getByRole('button',{name:'로그인',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#account').hidden===false);
  assert(await page.locator('#account').isVisible());
  await page.getByRole('button',{name:'비밀번호 변경',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#changePasswordStatus').textContent.includes('보냈습니다'));
  await page.getByRole('button',{name:'로그아웃',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#auth').hidden===false);
  assert(await page.locator('#loginForm').isVisible());
  assert.deepEqual(errors,[]);console.log('release shell, real modules + synthetic service, 320/390/768/1280 passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
