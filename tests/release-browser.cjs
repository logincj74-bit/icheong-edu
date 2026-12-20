const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium,webkit}=require('playwright');
const sdk=require('./release-fixture-sdk.cjs');
(async()=>{
 const browser=await(process.env.EDU_BROWSER==='webkit'?webkit:chromium).launch();
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://pilot.invalid/**',route=>{
   const file=new URL(route.request().url()).pathname.split('/').pop()||'index.html';
   const extension=path.extname(file);
   const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.webmanifest':'application/manifest+json','.png':'image/png'}[extension];
   const asset=extension==='.png'?path.join('assets',file):file;
   const local=path.join(__dirname,'..',asset);
   if(!/^[\w.-]+$/.test(file)||!mime||!fs.existsSync(local))return route.abort();
   return route.fulfill({body:fs.readFileSync(local),contentType:mime});
  });
  // Same auth/score fixture as regression suite; new API fixtures are deliberately isolated from production.
  await page.route('https://cdn.jsdelivr.net/**',r=>r.fulfill({body:sdk,contentType:'application/javascript'}));
  await page.goto('https://pilot.invalid/?curriculum');
  await page.waitForFunction(()=>window.EduShell&&document.querySelector('#coachingCategory'));
  await page.waitForFunction(()=>document.querySelector('header#home img').naturalWidth>0);
  assert.equal(await page.locator('.menu-card').count(),11);
  assert.equal(await page.locator('.edu-nav a').count(),5);
  assert(await page.locator('#dashboard').isVisible());assert(!(await page.locator('#exams').isVisible()));
  assert(await page.locator('#homeSearch').isVisible());
  assert.equal(await page.locator('[data-home-univ]').count(),6);
  assert.equal(await page.locator('.menu-group').count(),4);
  await page.waitForFunction(()=>document.querySelectorAll('.home-today .today-card').length===2&&document.querySelector('.today-news .today-actions'));
  assert(await page.locator('.today-mine').isVisible());
  await page.fill('#homeSearch','간호학과');await page.locator('.home-search button').click();
  await page.waitForFunction(()=>location.hash==='#admissions'&&document.querySelector('#admissionDepartment')?.value==='간호학과');
  await page.goto('https://pilot.invalid/?curriculum');await page.reload();await page.waitForFunction(()=>window.EduShell&&document.querySelector('#homeSearch'));
  assert(await page.getByRole('link',{name:'모의고사 성적 기록',exact:true}).isVisible());
  await page.locator('.home-shortcuts a[href="#compare-universities"]').click();
  await page.waitForSelector('#admissionCompare');
  assert.equal(await page.locator('#admissionFilters').isVisible(),false);
  await page.locator('.admission-tab',{hasText:'대학·전형 검색'}).click();
  assert(await page.locator('#admissionFilters').isVisible());
  await page.locator('.edu-nav a[href="#home"]').click();
  await page.locator('.edu-nav a[href="#admissions"]').click();
  assert(await page.locator('#admissions').isVisible());
  assert.equal(await page.title(),'대학입시 정보 · 이청 Edu');
  assert.equal(await page.evaluate(()=>document.activeElement?.closest('[data-screen]')?.id),'admissions');
  assert(await page.locator('#admissions').evaluate(e=>e.getBoundingClientRect().top>=0));
  // The magnifier inside the university search box runs the same search as the 자료 검색 button.
  // 처음 열면 전체 목록 대신 대학·계열 선택 안내가 보이고, 고르면 그 대학 자료만 검색한다.
  await page.waitForFunction(()=>document.querySelector('#admissionResults .admission-guide'));
  assert.equal(await page.locator('#admissionResults article').count(),0,'listed results without a choice');
  assert.equal(await page.locator('.admission-guide .admission-picks button',{hasText:'의학계열 전체'}).count(),1);
  await page.locator('.admission-guide button',{hasText:'가상대'}).click();
  await page.waitForFunction(()=>document.querySelector('#admissionResults article'));
  assert.equal(await page.locator('#admissionUniversity').inputValue(),'test-university');
  await page.locator('#admissionUniversity').selectOption('');
  const icon=page.locator('#admissionFilters label:has(#universitySearch) .search-icon-button');
  assert.equal(await icon.getAttribute('aria-label'),'검색');assert.equal(await page.locator('#universitySearch').getAttribute('enterkeyhint'),'search');
  assert.equal(await page.locator('#admissionFilters button.search-submit svg').count(),1);
  await page.locator('#universitySearch').fill('가상');await icon.click();
  await page.waitForFunction(()=>document.querySelector('#admissionResults article'));
  // 전형명 is shown as a highlighted label + value so it stands out from the other lines.
  assert.equal(await page.locator('#admissionResults .program-name .program-name-label').first().textContent(),'전형명');
  const firstCard=page.locator('#admissionResults article').first();
  assert(await firstCard.locator('.admission-result-lead').isVisible());
  assert.equal(await firstCard.locator('details.admission-result-details').evaluate(el=>el.open),false);
  await firstCard.locator('details.admission-result-details summary').click();
  assert.equal(await firstCard.locator('details.admission-result-details').evaluate(el=>el.open),true);
  assert.equal(await page.locator('#admissionResults article button',{hasText:'전형 저장'}).count()>0,true);
  assert.notEqual(await page.locator('#admissionResults .program-name-value').first().evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');
  // 계열 필터는 서버 검색 조건으로 전달되고, 인쇄·PDF 버튼은 결과가 있을 때만 보인다.
  assert(await page.locator('.admission-print-tools').isVisible());
  if(!await page.locator('.admission-more').evaluate(el=>el.open)) await page.locator('.admission-more summary').click();
  await page.locator('#admissionTrack').selectOption('medical_pharm');
  await page.waitForFunction(()=>window.lastProgramFilter?.track==='medical_pharm');
  await page.waitForFunction(()=>document.querySelector('#admissionResults article'));
  await page.evaluate(()=>{window.printCalls=0;window.print=()=>{window.printCalls++;window.printedHtml=document.getElementById('admissionPrint')?.innerHTML||'';window.printedVisible=document.body.classList.contains('admission-printing');};});
  await page.locator('.admission-print-tools button',{hasText:'인쇄'}).click();
  await page.waitForFunction(()=>window.printCalls===1);
  const printed=await page.evaluate(()=>({html:window.printedHtml,on:window.printedVisible}));
  assert(printed.on,'print mode class missing');assert(printed.html.includes('약학 (약대)'),'print header lacks conditions');assert(printed.html.includes('가상대학교'));assert(!printed.html.includes('<button'),'buttons printed');
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('.admission-print-tools button',{hasText:'PDF 저장'}).click()]);
  // 파일 이름은 브라우저마다 다르게 보고되므로(새 창 열기), PDF 내용만 확인한다.
  assert.equal(fs.readFileSync(await download.path()).subarray(0,5).toString(),'%PDF-');
  await page.locator('#admissionTrack').selectOption('');
  // 모집단위 칸의 '수시'는 모집 시기 조건으로 옮겨진다.
  await page.locator('#admissionDepartment').fill('수시');await page.locator('#admissionFilters button.search-submit').first().click();
  await page.waitForFunction(()=>document.querySelector('#admissionPeriod')?.value==='susi'&&document.querySelector('#admissionDepartment').value==='');
  await page.locator('#admissionPeriod').selectOption('');
  // 대학별 비교: 탭 전환 → 대학 추가 → 비교하기 → 대학별 열, 검색 화면 숨김, 합계 없음.
  await page.locator('.admission-tab',{hasText:'대학별 비교'}).click();
  assert.equal(await page.locator('#admissionFilters').isVisible(),false);
  await page.waitForFunction(()=>document.querySelector('#compareUniversity').options.length>1);
  await page.locator('#compareUniversity').selectOption('test-university');await page.locator('#admissionCompare button',{hasText:'추가'}).click();
  assert.equal(await page.locator('.compare-chip').count(),1);
  await page.locator('#admissionCompare button.search-submit').click();
  await page.waitForFunction(()=>document.querySelector('#compareBoard .compare-col'));
  assert.equal(await page.locator('#compareBoard .compare-col').count(),1);
  assert.ok((await page.locator('#compareBoard .compare-col h3').innerText()).includes('가상'));
  assert.ok(await page.locator('#compareBoard .compare-item').count()>=1);
  if(process.env.EDU_COMPARE_SHOT){for(const [w,h,n] of [[390,844,'phone'],[820,1180,'ipad']]){await page.setViewportSize({width:w,height:h});await page.evaluate(()=>document.querySelector('.admission-tabs').scrollIntoView());await page.waitForTimeout(300);await page.screenshot({path:process.env.EDU_COMPARE_SHOT+'-'+n+'.png'});}await page.setViewportSize({width:1280,height:900});}
  // 대학 상세: 비교 열에서 열기 → 원문·전형·변경사항 블록, 검색·비교 숨김 → 목록으로 복귀.
  await page.locator('#compareBoard .compare-detail-btn').first().click();
  await page.waitForFunction(()=>document.querySelectorAll('#admissionDetail .detail-block').length>=4);
  assert.equal(await page.locator('#admissionCompare').isVisible(),false);
  assert.ok((await page.locator('#admissionDetail h3').innerText()).includes('가상'));
  assert.ok(await page.locator('#admissionDetail .compare-item').count()>=1);
  if(process.env.EDU_DETAIL_SHOT){for(const [w,h,n] of [[390,844,'phone'],[820,1180,'ipad']]){await page.setViewportSize({width:w,height:h});await page.evaluate(()=>document.querySelector('#admissionDetail').scrollIntoView());await page.waitForTimeout(300);await page.screenshot({path:process.env.EDU_DETAIL_SHOT+'-'+n+'.png'});}await page.setViewportSize({width:1280,height:900});}
  await page.locator('#admissionDetail .detail-back').click();
  assert.equal(await page.locator('#admissionDetail').isVisible(),false);
  assert.equal(await page.locator('#admissionCompare').isVisible(),true);
  // 대학별 변경사항 탭: 검색·비교 숨김, 변경 카드 또는 빈 상태 안내.
  await page.locator('.admission-tab',{hasText:'대학별 변경사항'}).click();
  await page.waitForFunction(()=>{const c=document.querySelector('#admissionChanges');return c&&!c.hidden&&c.textContent.trim()&&!c.textContent.includes('확인하고 있습니다');});
  assert.equal(await page.locator('#admissionCompare').isVisible(),false);
  assert.equal(await page.locator('#admissionFilters').isVisible(),false);
  assert.equal(await page.locator('#admissionChanges .change-univ').first().textContent(),'가상대학교');
  assert(await page.locator('#admissionChanges .change-after').first().textContent()==='2028 <b>백분위</b>');
  assert.equal(await page.locator('#admissionChanges a[href^="javascript"]').count(),0);
  if(process.env.EDU_CHANGES_SHOT){await page.setViewportSize({width:390,height:844});await page.evaluate(()=>document.querySelector('.admission-hero').scrollIntoView());await page.waitForTimeout(300);await page.screenshot({path:process.env.EDU_CHANGES_SHOT,fullPage:false});await page.setViewportSize({width:1280,height:900});}
  await page.locator('.admission-tab',{hasText:'대학·전형 검색'}).click();
  assert.equal(await page.locator('#admissionFilters').isVisible(),true);
  if(process.env.EDU_SEARCH_SHOT){await page.setViewportSize({width:390,height:844});await page.locator('#admissionFilters').screenshot({path:process.env.EDU_SEARCH_SHOT});await page.locator('#admissionResults article').first().screenshot({path:process.env.EDU_SEARCH_SHOT.replace('.png','-result.png')});await page.setViewportSize({width:1280,height:900});}
  await page.locator('.screen-links a[href="#calendar"]').click();
  assert(await page.locator('.calendar-overview a',{hasText:'공식 일정 확인'}).isVisible());
  await page.locator('.calendar-overview a[href="#briefings"]').click();
  assert(await page.locator('#briefings').isVisible());
  await page.locator('.edu-nav a[href="#home"]').click();
  // MBTI home card expands inline into four topics and opens the chosen topic.
  assert(!(await page.locator('#coachingMenuList').isVisible()));
  await page.locator('.menu-toggle').click();
  assert.equal(await page.locator('#coachingMenuList a').count(),4);
  assert.equal(await page.locator('.menu-toggle').getAttribute('aria-expanded'),'true');
  await page.locator('#coachingMenuList a',{hasText:'학부모 MBTI 학습지도 안내'}).click();
  assert(await page.locator('#coaching').isVisible());
  assert.equal(await page.locator('#coachingCategory').inputValue(),'parent');
  assert.equal(await page.evaluate(()=>getComputedStyle(document.activeElement).outlineStyle),'none');
  await page.locator('.edu-nav a[href="#home"]').click();
  await page.locator('.menu-toggle').click();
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
  assert.equal(await page.evaluate(()=>window.releaseCalls.find(x=>x.name==='edu_public_list_programs').args.p_filter.admission_year),2028);
  const admissions=page.locator('#admissionResults');
  assert.match(await admissions.innerText(),/공식 원문 확인 중/);
  assert.match(await admissions.innerText(),/14,31/);
  assert.match(await admissions.innerText(),/정정 공지 있음/);
  assert.match(await admissions.innerText(),/관계 미확인/);
  assert.doesNotMatch(await admissions.innerText(),/공개 금지 가상 원문|최신/);
  await page.evaluate(()=>window.EduShell.go('coaching'));
  await page.getByRole('button',{name:'학습코칭 보기',exact:true}).click();
  await page.waitForSelector('#coachingResults article');
  assert.equal(await page.evaluate(()=>window.injected),undefined);
  assert.match(await page.locator('#coachingResults').innerText(),/<script>/);
  assert(await page.getByRole('button',{name:'인쇄',exact:true}).isVisible());
  assert(await page.getByRole('button',{name:'PDF 저장',exact:true}).isVisible());
  await page.evaluate(()=>window.contentMissing=true);
  await page.getByRole('button',{name:'학습코칭 보기',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#coachingResults').textContent.includes('서버'));
  await page.evaluate(()=>window.EduShell.go('universities'));
  await page.waitForSelector('#planForm input[name="university"]');
  assert.equal(await page.locator('#favoriteYear').inputValue(),'2028');
  assert(!(await page.locator('#universities').innerText()).includes('서버 연결 완료 후'));
  await page.locator('#planForm input[name="university"]').fill('가상대학교');
  await page.locator('#planForm input[name="department"]').fill('가상학과');
  await page.evaluate(()=>window.EduShell.refresh());
  assert(await page.locator('#planForm input[name="department"]').evaluate(e=>e===document.activeElement));
  await page.locator('#planForm select[name="priority"]').selectOption('1');
  await page.locator('#planForm select[name="program_type"]').selectOption('school_record');
  await page.getByRole('button',{name:'지원 계획 저장',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#planRows').textContent.includes('가상대학교'));
  await page.reload();
  await page.waitForFunction(()=>document.querySelector('#planRows')?.textContent.includes('가상학과'));
  assert.equal(await page.locator('#favoriteYear').inputValue(),'2028');
  // 관심 전형 저장: saved from a search result with its 전형명, confirmed inline, then listed in 목표 대학.
  await page.evaluate(()=>window.EduShell.go('admissions'));
  await page.locator('#universitySearch').fill('가상');await page.locator('#admissionFilters button.search-submit').click();
  await page.waitForFunction(()=>document.querySelector('#admissionResults article button'));
  const first=page.locator('#admissionResults article').first(),note=first.locator('.favorite-note');
  await first.locator('.admission-bookmarks summary').click();
  for(const label of ['대학 저장','전형 저장','학과 저장']){await first.getByRole('button',{name:label,exact:true}).click();await note.locator('a[href="#universities"]').waitFor();}
  if(process.env.EDU_SEARCH_SHOT){await page.setViewportSize({width:390,height:844});await first.screenshot({path:process.env.EDU_SEARCH_SHOT.replace('.png','-buttons.png')});await page.setViewportSize({width:1280,height:900});}
  await first.getByRole('button',{name:'대학 저장',exact:true}).click();await note.locator('a').waitFor();
  await note.locator('a[href="#universities"]').click();
  await page.waitForFunction(()=>document.querySelector('#favoriteRows')?.textContent.includes('검사용 전형'));
  assert.deepEqual(await page.locator('#favoriteRows .favorite-group').allTextContents(),['관심 대학','관심 전형']);
  assert.equal(await page.locator('#favoriteRows .program-name-value').first().textContent(),'검사용 전형');
  assert(await page.locator('#favoriteRows').getByRole('button',{name:'관심 전형 삭제',exact:true}).first().isVisible());
  await page.waitForFunction(()=>document.querySelector('#planRows')?.textContent.includes('관심 학과 · 가상대학교 가상학과'));
  if(process.env.EDU_SEARCH_SHOT){await page.setViewportSize({width:390,height:844});await page.locator('#universities').screenshot({path:process.env.EDU_SEARCH_SHOT.replace('.png','-favorites.png')});await page.setViewportSize({width:1280,height:900});}
  await page.evaluate(()=>window.EduShell.go('analysis'));
  await page.waitForSelector('#longTermChart svg');
  assert.equal(await page.locator('#longTermChart tbody tr').count(),3);
  await page.locator('#trendCurriculum').selectOption('integrated');
  assert.equal(await page.locator('#longTermChart tbody tr').count(),3);
  await page.evaluate(()=>window.EduShell.go('calendar'));
  await page.locator('#calendarMonth').fill('2027-11');await page.locator('#calendarMonth').dispatchEvent('change');
  assert.match(await page.locator('#monthEvents').innerText(),/2027-11-18/);
  assert.equal(await page.locator('.calendar-timeline li').count(),17);
  await page.locator('.calendar-timeline button',{hasText:'정시 원서접수 시작'}).click();
  await page.waitForFunction(()=>document.querySelector('#calendarMonth').value==='2028-01',null,{timeout:5000}).catch(async()=>{throw Error('month after click: '+await page.locator('#calendarMonth').inputValue()+' type='+await page.locator('#calendarMonth').getAttribute('type')+' prop='+await page.evaluate(()=>document.querySelector('#calendarMonth').type));});
  await page.waitForFunction(()=>document.querySelector('#monthEvents').textContent.includes('2028-01-03'));
  assert.match(await page.locator('#monthEvents').innerText(),/2028-01-03 · 정시 원서접수 시작/);
  if(process.env.EDU_CAL_SHOT)await page.screenshot({path:process.env.EDU_CAL_SHOT,fullPage:true});
  await page.locator('#calendarMonth').fill('2027-11');await page.locator('#calendarMonth').dispatchEvent('change');
  await page.getByRole('button',{name:'일정 대학 찾기',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#calendarUniversity').options.length>1);
  await page.locator('#calendarUniversity').selectOption('test-university');
  await page.waitForFunction(()=>document.querySelector('#monthEvents').textContent.includes('2027-11-19'));
  assert.match(await page.locator('#monthEvents').innerText(),/모집요강 기준/);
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
  await page.goto('https://pilot.invalid/?admin=owner#my-page');
  await page.waitForSelector('#releaseManageKind',{state:'attached'});
  await page.locator('#releaseManageKind').selectOption('mbti');
  await page.getByRole('button',{name:'콘텐츠 관리 조회',exact:true}).click();
  await page.waitForSelector('#releaseManageList article');
  await page.getByRole('button',{name:'콘텐츠 수정',exact:true}).click();
  await page.locator('#manage-title').fill('수정한 가상 콘텐츠');
  await page.evaluate(()=>window.releaseConflict=true);
  await page.getByRole('button',{name:'콘텐츠 초안 저장',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#releaseContentStatus').textContent.includes('입력을 유지'));
  assert.equal(await page.locator('#manage-title').inputValue(),'수정한 가상 콘텐츠');
  const saved=await page.evaluate(()=>window.releaseCalls.find(x=>x.name==='edu_admin_save_mbti').args);
  assert.equal(saved.p_expected_version,1);assert.equal(saved.p_values.content.subjects.국어,'가상 국어 학습');
  assert.deepEqual(Object.keys(saved.p_values).sort(),['kind','slug','title','audience','sort_order','content'].sort());
  await page.evaluate(()=>window.EduDrafts.saved(document.querySelector('#releaseContentForm')));
  await page.locator('#releaseManageKind').selectOption('program');
  const admissionList=page.locator('#releaseManageList');
  await admissionList.getByText(/불일치 학과/).waitFor();
  for(const name of ['불일치 학과','확인 필요 학과']){
   const article=admissionList.locator('article').filter({hasText:name});
   assert(await article.getByRole('button',{name:'게시',exact:true}).isDisabled());
  }
  const publish=admissionList.locator('article').filter({hasText:'미확인 학과'}).getByRole('button',{name:'게시',exact:true});
  let warning;
  page.once('dialog',d=>{warning=d.message();return d.dismiss();});
  await publish.click();
  assert.match(warning,/검증이 완료되지 않았습니다/);
  assert.equal(await page.evaluate(()=>window.releaseCalls.filter(c=>c.name==='edu_admin_admission_action').length),0);
  page.once('dialog',d=>d.accept());
  await publish.click();
  await page.waitForFunction(()=>document.querySelector('#releaseManageStatus').textContent.includes('게시할 수 없습니다'));

  const form=page.locator('#releaseContentForm');
  const edit=admissionList.locator('article').filter({hasText:'가상학과'}).getByRole('button',{name:'콘텐츠 수정',exact:true});
  const saveProgram=form.getByRole('button',{name:'콘텐츠 초안 저장',exact:true});
  const check=form.locator('[name=reconfirmReview]');
  const lastSave=()=>page.evaluate(()=>window.releaseCalls.filter(c=>c.name==='edu_admin_save_admission').at(-1).args.p_values);
  await edit.click();
  assert.equal(await form.locator('[name=source_excerpt]').inputValue(),'원장 전용 근거');
  assert(!(await check.isVisible()));
  await form.locator('[name=quota]').fill('1');
  assert(await check.isVisible());
  await check.check();
  await form.locator('[name=quota]').fill('2');
  assert(!(await check.isChecked()));
  await saveProgram.click();
  await page.getByText(/재검토 필요 · 핵심 정보/).waitFor();
  assert(!Object.hasOwn(await lastSave(),'review_confirmed'));

  await edit.click();
  await form.locator('[name=quota]').fill('1');
  await form.locator('[name=review_status]').selectOption('correction_confirmed');
  await check.check();
  await form.locator('[name=correction_notice]').check();
  await saveProgram.click();
  await page.waitForFunction(()=>document.querySelector('#releaseManageStatus').textContent.includes('처리했습니다'));
  assert.equal((await lastSave()).review_confirmed,true);
  assert.equal((await lastSave()).correction_notice,true);

  await edit.click();
  await form.locator('[name=review_status]').selectOption('source_conflict');
  await form.locator('[name=source_excerpt]').fill('　');
  await saveProgram.click();
  assert.match(await page.locator('#releaseContentStatus').innerText(),/확인 근거/);
  page.once('dialog',d=>d.accept());
  await form.getByRole('button',{name:'편집 취소'}).click();

  await page.getByText('공식 입시자료 일괄 등록',{exact:true}).click();
  // CSV 파일 → 변환(명령줄 변환기와 같은 규칙) → JSON 칸 채움. 내보내기는 읽기 전용 목록으로 CSV 내려받기.
  await page.locator('.csv-tools input[type=file]').first().setInputFiles({name:'programs.csv',mimeType:'text/csv',buffer:fs.readFileSync('docs/templates/admissions-programs.csv')});
  await page.getByRole('button',{name:'CSV 변환'}).click();
  await page.waitForFunction(()=>document.querySelector('.csv-tools')?.nextElementSibling?.textContent.includes('변환 완료'));
  assert.ok((await page.getByLabel('가져올 JSON').inputValue()).includes('예시교과전형'));
  const [csvDown]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'현재 전형 CSV 내보내기'}).click()]);
  assert.ok(fs.readFileSync(await csvDown.path(),'utf8').includes('university,region'));
  await page.getByLabel('가져올 JSON').fill('{"sources":[]}');
  await page.getByRole('button',{name:'일괄 등록 미리보기'}).click();
  const importStatus=page.locator('#admissionImportStatus');
  await importStatus.getByText('저장된 지문').waitFor();
  assert.deepEqual(await importStatus.locator('code').allTextContents(),['a'.repeat(64),'b'.repeat(64)]);
  assert.match(await importStatus.locator('strong').allTextContents().then(a=>a.join()),/검토 상태/);
  assert(await page.getByRole('button',{name:'미리본 초안 등록'}).isDisabled());
  await page.setViewportSize({width:320,height:850});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));

  await page.locator('#releaseManageKind').selectOption('source');
  await page.getByRole('button',{name:'새 자료 작성',exact:true}).click();
  await form.locator('[name=supersedes_source_id]').selectOption('old-source');
  await form.locator('[name=supersede_relation]').selectOption('unconfirmed');
  await form.locator('[name=file_sha256]').fill('c'.repeat(64));
  await form.locator('[name=admission_year]').fill('2028');
  await form.locator('[name=title]').fill('신규 가상 자료');
  await form.locator('[name=source_url]').fill('https://example.invalid/new.pdf');
  await form.locator('[name=publisher]').selectOption('university');
  await form.locator('[name=doc_kind]').selectOption('guideline');
  await form.getByRole('button',{name:'콘텐츠 정보 저장'}).click();
  await page.waitForFunction(()=>document.querySelector('#releaseManageStatus').textContent.includes('처리했습니다'));
  assert.equal((await lastSave()).supersede_relation,'unconfirmed');

  await page.evaluate(()=>{window.admissionsLegacy=true;});
  await page.locator('#releaseManageKind').selectOption('program');
  await edit.click();
  assert.equal(await form.locator('[name=review_status]').count(),0);
  await form.locator('[name=quota]').fill('3');
  await saveProgram.click();
  await page.waitForFunction(()=>document.querySelector('#releaseManageStatus').textContent.includes('처리했습니다'));
  assert(!Object.hasOwn(await lastSave(),'review_status'));
  await page.evaluate(()=>window.EduShell.go('admissions'));
  await page.getByRole('button',{name:'자료 검색',exact:true}).click();
  await admissions.locator('.admission-guide button',{hasText:'가상대'}).click();
  await admissions.getByText(/모집인원: 0/).waitFor();
  assert.doesNotMatch(await admissions.innerText(),/14,31/);
  await page.evaluate(()=>window.EduShell.go('my-page'));
  await page.getByRole('button',{name:'로그아웃',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#releaseManageList').children.length===0);
  assert(!(await page.locator('#releaseContentForm').isVisible()));
  assert.deepEqual(errors,[]);console.log('release shell, real modules + synthetic service, 320/390/768/1280 passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
