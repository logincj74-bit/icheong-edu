const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {chromium,webkit} = require('playwright');
const engine = process.env.EDU_BROWSER === 'webkit' ? webkit : chromium;

// Exercise the real UI with synthetic accounts and a simulated data service.
const sdk = require('./fixture-sdk.cjs');

(async () => {
  const browser = await engine.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined
  });
  try {
    const page = await browser.newPage({viewport:{width:390,height:844}});
    await page.addInitScript(() => {
      Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
        async writeText(text) {
          if (window.rejectPrivacyCopy) throw new Error('clipboard unavailable');
          window.copiedPrivacyAddress=text;
        }
      }});
    });
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.route('https://pilot.invalid/**', route => {
      const requested = new URL(route.request().url()).pathname.split('/').pop();
      const file = requested || 'index.html';
      if (!['index.html','app.js','native-auth-config.js','scores.js','admin.js','curriculum.js','notices.js','icheong-one-id.js','icheong-one-id.css','icheong-sso.js','navigation.js','score-chart.js'].includes(file)) return route.abort();
      return route.fulfill({contentType:file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'text/html',
        body:readFileSync(join(__dirname,'..',file))});
    });
    await page.route('https://cdn.jsdelivr.net/**', route => route.fulfill({contentType:'application/javascript',body:sdk}));
    await page.goto('https://pilot.invalid/');
    await page.getByRole('link',{name:'개인정보 안내',exact:true}).click();
    assert.equal(new URL(page.url()).hash,'#privacy-notice');
    assert.match(await page.getByRole('link',{name:'운영자에게 이메일 보내기'}).getAttribute('href'),/^mailto:/);
    const copyContact=page.getByRole('button',{name:'문의 이메일 주소 복사'});
    await copyContact.click();
    await page.getByText('문의 이메일 주소를 복사했습니다.',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>window.copiedPrivacyAddress),'logincj74@gmail.com');
    await page.evaluate(()=>{window.rejectPrivacyCopy=true;});
    await copyContact.click();
    await page.getByText(/위 주소를 길게 눌러 복사/).waitFor();
    for (const width of [320,390,768]) {
      await page.setViewportSize({width,height:844});
      assert.equal(await page.getByRole('navigation',{name:'주 메뉴'}).getByRole('link').count(),4);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
      const retention = page.locator('#privacy-retention');
      await retention.waitFor();
      const layout = await retention.evaluate(heading => {
        const section = heading.closest('section');
        const paragraph = heading.nextElementSibling;
        const line = document.createRange();
        line.selectNodeContents(paragraph);
        return {
          fits: Array.from(section.querySelectorAll('p, li')).every(item => item.scrollWidth <= item.clientWidth),
          wraps: line.getClientRects().length > 1
        };
      });
      assert.equal(layout.fits,true,`privacy notice overflows at ${width}px`);
      if (width <= 390) assert.equal(layout.wraps,true,`retention paragraph should wrap at ${width}px`);
    }
    await page.setViewportSize({width:390,height:844});
    await page.getByRole('button',{name:'예시 성적으로 연습'}).click();
    assert.equal(await page.locator('#trendRows li').count(),3);
    await page.getByLabel('국어 목표 백분위').fill('90');
    await page.locator('#goalResult').getByText(/2점 향상 필요/).waitFor();
    await page.getByLabel('국어 목표 백분위').fill('101');
    await page.locator('#goalResult').getByText(/입력 범위/).waitFor();
    await page.locator('#trendMetric').selectOption('grade');
    await page.getByLabel('국어 목표 등급').fill('1');
    await page.locator('#goalResult').getByText(/1등급 향상 필요/).waitFor();
    await page.getByLabel('국어 목표 등급').fill('2');
    await page.locator('#goalResult').getByText(/목표 도달/).waitFor();
    await page.getByLabel('원점수',{exact:true}).fill('0');
    await page.getByRole('button',{name:'성적 저장',exact:true}).click();
    await page.locator('#trendMetric').selectOption('raw_score');
    assert.equal(await page.locator('#trendRows strong').last().textContent(),'0');
    for (const legacy of [false,true]) {
      if (legacy) await page.goto('https://pilot.invalid/?legacy');
      await page.locator('#email').fill('pilot@example.invalid');
      await page.locator('#pw').fill('synthetic-test-password');
      await page.getByRole('button',{name:'로그인',exact:true}).click();
      await page.getByRole('link',{name:'계정 삭제 요청 방법',exact:true}).click();
      assert.equal(new URL(page.url()).hash,'#privacy-requests');
      const date = await page.getByLabel('시험일',{exact:true}).boundingBox();
      const card = await page.locator('#exams').boundingBox();
      assert.ok(date && card && date.x + date.width <= card.x + card.width);
      await page.locator('#curriculum').selectOption('selective');
      await page.locator('#provider').fill('검증 기관');
      await page.getByLabel('시험명').fill('윈터 모의고사');
      await page.getByRole('button',{name:'시험 등록'}).click();
      await page.locator('#examList').getByText(/윈터 모의고사/).waitFor();
      await page.getByText('등록한 시험의 과목별 성적을 입력하세요.').waitFor();
      assert.equal(await page.locator('#scoreExam').inputValue(),'exam-1');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'scoreHeading');
      await page.locator('#scoreSubject').selectOption('영어');
      await page.getByLabel('등급',{exact:true}).fill('2');
      await page.getByRole('button',{name:'성적 저장',exact:true}).click();
      await page.locator('#scoreStatus').getByText('과목 성적을 저장했습니다.').waitFor();
      assert.match(await page.locator('#scoreNext').innerText(),/다음 과목 입력/);
      await page.locator('#trendMetric').selectOption('grade');
      assert.equal(await page.locator('#trendRows strong').last().textContent(),'2등급');
      await page.getByLabel('등급',{exact:true}).fill('3');
      await page.getByRole('button',{name:'성적 저장',exact:true}).click();
      await page.locator('#trendRows strong').filter({hasText:/^3등급$/}).waitFor();
      await page.getByRole('link',{name:'최근 3회 비교로 이동'}).click();
      assert.equal(new URL(page.url()).hash,'#trendHeading');
      await page.locator('#title').fill('두 번째 모의고사');
      await page.getByRole('button',{name:'시험 등록'}).click();
      await page.getByText('등록한 시험의 과목별 성적을 입력하세요.').waitFor();
      assert.equal(await page.locator('#scoreExam').inputValue(),'exam-2');
      await page.getByRole('button',{name:'두 번째 모의고사 시험 정보 수정',exact:true}).click();
      await page.locator('#title').fill('윈터 모의고사');
      await page.getByRole('button',{name:'시험 정보 저장',exact:true}).click();
      await page.locator('#examStatus').getByText(/시험이 이미 있습니다/).waitFor();
      await page.getByRole('button',{name:'수정 취소'}).click();
      assert.equal(await page.locator('#scoreElective').isVisible(),false);
      await page.locator('#scoreSubject').selectOption('탐구 1');
      assert.equal(await page.locator('#scoreElective').isVisible(),!legacy);
      if (!legacy) {
        await page.locator('#scoreElective').fill('생활과 윤리');
        await page.getByLabel('등급',{exact:true}).fill('3');
        await page.getByRole('button',{name:'성적 저장',exact:true}).click();
        await page.locator('#trendRows').getByText(/생활과 윤리/).waitFor();
        await page.locator('#scoreSubject').selectOption('탐구 2');
        await page.locator('#scoreElective').fill('생활과윤리');
        await page.getByLabel('등급',{exact:true}).fill('4');
        await page.getByRole('button',{name:'성적 저장',exact:true}).click();
        await page.locator('#scoreStatus').getByText(/같은 과목/).waitFor();
      }
      await page.setViewportSize({width:320,height:740});
      const scoreShortcut = page.getByRole('button',{name:'윈터 모의고사 성적 입력',exact:true});
      await scoreShortcut.click();
      assert.equal(await page.locator('#scoreExam').inputValue(),'exam-1');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'scoreHeading');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true);
      await page.setViewportSize({width:390,height:844});
      await page.locator('#logout').click();
      await page.getByRole('button',{name:'예시 성적으로 연습'}).waitFor();
      assert.equal(await page.locator('#trendRows li').count(),0);
    }
    for (const response of ['deleted','already']) {
      await page.goto('https://pilot.invalid/');
      await page.locator('#email').fill('pilot@example.invalid');
      await page.locator('#pw').fill('synthetic-test-password');
      await page.getByRole('button',{name:'로그인',exact:true}).click();
      await page.locator('#provider').fill('검증 기관');
      await page.getByLabel('시험명').fill('탈퇴 검증용 시험');
      await page.getByRole('button',{name:'시험 등록'}).click();
      await page.locator('#examList').getByText(/탈퇴 검증용 시험/).waitFor();
      await page.locator('#accountDeletion summary').click();
      await page.getByLabel('현재 비밀번호',{exact:true}).fill('wrong-password');
      await page.getByLabel('확인 문구',{exact:true}).fill('다른 문구');
      await page.getByRole('button',{name:'내 계정 삭제',exact:true}).click();
      assert.deepEqual(await page.evaluate(()=>window.deletionChecks),[]);
      await page.getByLabel('확인 문구',{exact:true}).fill('탈퇴');
      await page.getByRole('button',{name:'내 계정 삭제',exact:true}).click();
      await page.locator('#deletionStatus').getByText(/비밀번호가 일치하지/).waitFor();
      assert.deepEqual(await page.evaluate(()=>window.deletionChecks),[
        ['reauthenticate','pilot@example.invalid',false]
      ]);
      for (const attempt of ['residual','unavailable',response]) {
        await page.evaluate(value=>{window.deletionResponse=value;},attempt);
        await page.getByLabel('현재 비밀번호',{exact:true}).fill('synthetic-test-password');
        await page.getByRole('button',{name:'내 계정 삭제',exact:true}).click();
        if (attempt==='residual'||attempt==='unavailable') {
          await page.locator('#deletionStatus').getByText(attempt==='residual'?/계정 삭제가 취소/:/앱에서 바로 탈퇴할 수 없습니다/).waitFor();
          assert.equal(await page.locator('#examList li').count(),1);
        }
      }
      await page.getByRole('heading',{name:'회원 탈퇴가 완료됐습니다'}).waitFor();
      assert.equal(await page.locator('#examList li, #trendRows li').count(),0);
      assert.equal(await page.locator('#account').isVisible(),false);
      assert.equal(await page.locator('#deletionPassword').inputValue(),'');
      const calls=await page.evaluate(()=>window.deletionChecks);
      assert.deepEqual(calls.filter(([call])=>call==='rpc'),Array(3).fill(['rpc','delete_my_account','탈퇴',true]));
      assert.deepEqual(calls.at(-1),['signOut','local']);
    }
    await page.goto('https://pilot.invalid/?goals');
    const goal = page.getByLabel('국어 목표 백분위');
    const saveGoal = page.getByRole('button',{name:'목표 저장',exact:true});
    const provider = page.locator('#trendProvider');
    await goal.fill('0');
    await saveGoal.click();
    await page.locator('#goalStatus').getByText('목표를 저장했습니다.').waitFor();
    await provider.selectOption('검증 기관');
    assert.equal(await goal.inputValue(),'');
    await goal.fill('92');
    await saveGoal.click();
    await page.locator('#goalStatus').getByText('목표를 저장했습니다.').waitFor();
    await page.reload();
    await saveGoal.waitFor();
    assert.equal(await goal.inputValue(),'0');
    await provider.selectOption('검증 기관');
    assert.equal(await goal.inputValue(),'92');
    await page.getByRole('button',{name:'목표 검증 시험 시험 정보 수정',exact:true}).click();
    assert.equal(await page.locator('#year').inputValue(),'2028');
    await page.locator('#provider').fill('  다른 기관  ');
    await page.getByRole('button',{name:'시험 정보 저장',exact:true}).click();
    await page.locator('#examList').getByText(/다른 기관/).waitFor();
    assert.equal(await page.locator('#scoreExam').inputValue(),'fixture');
    await page.locator('#trendRows strong').filter({hasText:/^88$/}).waitFor();
    assert.equal(await goal.inputValue(),'0');
    assert.equal(await provider.locator('option[value="검증 기관"]').count(),0);
    // Restore the fixture institution before checking removal of its goal.
    await page.getByRole('button',{name:'목표 검증 시험 시험 정보 수정',exact:true}).click();
    await page.locator('#provider').fill('검증 기관');
    await page.getByRole('button',{name:'시험 정보 저장',exact:true}).click();
    await page.locator('#examList').getByText(/검증 기관/).waitFor();
    await provider.selectOption('검증 기관');
    assert.equal(await goal.inputValue(),'92');
    await goal.fill('');
    await saveGoal.click();
    await page.locator('#goalStatus').getByText('저장한 목표를 삭제했습니다.').waitFor();
    await page.reload();
    await saveGoal.waitFor();
    assert.equal(await goal.inputValue(),'0');
    await provider.selectOption('검증 기관');
    assert.equal(await goal.inputValue(),'');


    await page.goto('https://pilot.invalid/?curriculum');
    await page.locator('#logout').waitFor();
    // Existing 2028-admission records still belong to the old exam system.
    await page.locator('#trendCurriculum').selectOption('selective');
    assert.deepEqual(await page.locator('#trendRows strong').allTextContents(),['92','91','90']);
    await page.locator('#trendCurriculum').selectOption('integrated');
    assert.deepEqual(await page.locator('#trendRows strong').allTextContents(),['72','71','70']);
    assert.equal(await page.locator('#scoreExam').inputValue(),'integrated0');
    await page.locator('#scoreSubject').selectOption('통합사회');
    assert.equal(await page.locator('#scoreElective').isVisible(),false);
    await page.getByLabel('원점수',{exact:true}).fill('0');
    await page.getByRole('button',{name:'성적 저장',exact:true}).click();
    await page.locator('#scoreStatus').getByText('과목 성적을 저장했습니다.').waitFor();
    await page.locator('#trendMetric').selectOption('raw_score');
    assert.equal(await page.locator('#trendRows strong').last().textContent(),'0');
    await page.locator('#goalValue').fill('0');
    await page.getByRole('button',{name:'목표 저장',exact:true}).click();
    await page.locator('#goalStatus').getByText('목표를 저장했습니다.').waitFor();
    await page.locator('#scoreSubject').selectOption('영어');
    assert.equal(await page.getByLabel('표준점수',{exact:true}).isVisible(),false);
    assert.equal(await page.getByLabel('백분위',{exact:true}).isVisible(),false);
    await page.getByLabel('등급',{exact:true}).fill('2');
    await page.getByRole('button',{name:'성적 저장',exact:true}).click();
    await page.locator('#scoreStatus').getByText('과목 성적을 저장했습니다.').waitFor();
    assert.equal(await page.locator('#trendMetric option[value="percentile"]').count(),0);
    await page.locator('#scoreSubject').selectOption('제2외국어·한문');
    assert.equal(await page.locator('#scoreElective').isVisible(),true);
    await page.locator('#scoreExam').selectOption('selective0');
    assert.equal(await page.locator('#scoreSubject option[value="탐구 1"]').count(),1);
    await page.getByRole('button',{name:'selective0 시험 정보 수정',exact:true}).click();
    assert.equal(await page.locator('#curriculum').inputValue(),'selective');
    await page.getByRole('button',{name:'수정 취소',exact:true}).click();
    await page.locator('#year').fill('2027');
    await page.locator('#year').dispatchEvent('change');
    assert.equal(await page.locator('#curriculum').inputValue(),'selective');
    await page.locator('#year').fill('2028');
    await page.locator('#year').dispatchEvent('change');
    assert.equal(await page.locator('#curriculum').inputValue(),'integrated');
    // Same subject / institution goals must be isolated by curriculum.
    for(const [system,target] of [['selective','91'],['integrated','81']]){
      await page.locator('#trendCurriculum').selectOption(system);
      await page.locator('#trendSubject').selectOption('국어');
      await page.locator('#trendMetric').selectOption('percentile');
      await page.locator('#goalValue').fill(target);
      await page.getByRole('button',{name:'목표 저장',exact:true}).click();
      await page.locator('#goalStatus').getByText('목표를 저장했습니다.').waitFor();
    }
    await page.reload();
    await page.locator('#trendCurriculum').selectOption('selective');
    assert.equal(await page.locator('#goalValue').inputValue(),'91');
    await page.locator('#trendCurriculum').selectOption('integrated');
    assert.equal(await page.locator('#goalValue').inputValue(),'81');
    for(const width of [320,390,768]){
      await page.setViewportSize({width,height:844});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    }
    await page.locator('#examCalendar summary').click();
    await page.getByText(/수능 2027.11.18/).waitFor();
    await page.locator('#calendarYear').selectOption('2027');
    await page.getByText('이 학년도의 확정 일정은 아직 등록하지 않았습니다.').waitFor();

    for (const mode of ['member','missing']) {
      await page.goto('https://pilot.invalid/?admin='+mode);
      await page.locator('#logout').waitFor();
      assert.equal(await page.locator('#adminPanel').isVisible(),false);
      assert.equal(await page.locator('.one-id').count(),0,'학생·학부모에게 ICHEONG ONE ID 계정 설정 없음');
      assert.deepEqual(await page.evaluate(()=>window.adminCalls),[]);
    }
    await page.goto('https://pilot.invalid/?admin=owner');
    const admin = page.locator('#adminPanel');
    await admin.getByText('가상 시험',{exact:true}).waitFor();
    const oneId = admin.locator('#oneIdAccount .one-id');
    await oneId.getByText('ICHEONG ONE ID').waitFor();
    for (const part of ['계정 설정','이청재 원장','pilot@example.invalid','이청닷컴','이청 Edu','이청 Trip','현재 비밀번호','새 비밀번호 확인','비밀번호 찾기','로그아웃'])
      assert.ok((await oneId.textContent()).includes(part), 'ONE ID 계정 설정: '+part);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'ONE ID 계정 설정 가로 넘침 없음');
    await page.setViewportSize({width:320,height:740});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true);
    await admin.getByRole('button',{name:'수정',exact:true}).click();
    await page.locator('#adminEditForm').getByLabel('시험명',{exact:true}).fill('수정한 가상 시험');
    await page.evaluate(()=>{window.rejectAdminCode='22023';});
    await page.getByRole('button',{name:'변경 저장',exact:true}).click();
    await page.locator('#adminEditStatus').getByText('입력 형식을 확인하세요.',{exact:true}).waitFor();
    await page.evaluate(()=>{window.rejectAdminCode=null;});
    await page.getByRole('button',{name:'변경 저장',exact:true}).click();
    await admin.getByText('수정한 가상 시험',{exact:true}).waitFor();
    const patch = await page.evaluate(()=>window.adminCalls[0].p_values);
    assert.equal(patch.title,'수정한 가상 시험');
    assert.equal('user_id' in patch,false);
    assert.equal('id' in patch,false);
    page.once('dialog',dialog=>dialog.dismiss());
    await admin.getByRole('button',{name:'휴지통으로 이동'}).click();
    assert.equal(await page.evaluate(()=>window.adminCalls.length),2);
    page.once('dialog',dialog=>dialog.accept());
    await admin.getByRole('button',{name:'휴지통으로 이동'}).click();
    await admin.getByText('휴지통으로 이동했습니다.',{exact:true}).waitFor();
    await page.getByLabel('휴지통 보기').check();
    await admin.getByText('수정한 가상 시험',{exact:true}).waitFor();
    assert.equal(await admin.getByRole('button',{name:'수정',exact:true}).count(),0);
    await page.evaluate(()=>{window.rejectAdminCode='P0002';window.rejectAdminMessage='parent_exam_missing';});
    page.once('dialog',dialog=>dialog.accept());
    await admin.getByRole('button',{name:'복원',exact:true}).click();
    await admin.getByText('성적을 복원하려면 시험을 먼저 복원해 주세요.',{exact:true}).waitFor();
    await page.evaluate(()=>{window.rejectAdminCode=null;});
    await page.evaluate(()=>{window.rejectAdminAction=true;});
    page.once('dialog',dialog=>dialog.accept());
    await admin.getByRole('button',{name:'복원',exact:true}).click();
    await admin.getByText(/같은 기록이 이미 있습니다/).waitFor();
    assert.equal(await admin.getByRole('button',{name:'복원',exact:true}).isEnabled(),true);
    await page.evaluate(()=>{window.rejectAdminAction=false;});
    page.once('dialog',dialog=>dialog.accept());
    await admin.getByRole('button',{name:'복원',exact:true}).click();
    await admin.getByText('복원했습니다.',{exact:true}).waitFor();
    await page.getByLabel('휴지통 보기').uncheck();
    await admin.getByText('수정한 가상 시험',{exact:true}).waitFor();
    // ICHEONG ONE ID 계정 설정의 로그아웃도 기존 로그아웃과 같게 동작하고, 계정 설정은 사라진다
    await admin.locator('#oneIdAccount [data-one-id="logout"]').click();
    await page.getByRole('button',{name:'로그인',exact:true}).waitFor();
    assert.equal(await admin.isVisible(),false);
    assert.equal(await page.locator('.one-id').count(),0);
    assert.equal(await page.locator('#adminRecords li').count(),0);


    for(const mode of ['english','foreign','selective','goal']){
      await page.goto('https://pilot.invalid/?admin=owner&record='+mode);
      const adminPanel=page.locator('#adminPanel');
      await adminPanel.getByText('관리자 체제 검증',{exact:true}).waitFor();
      await page.locator('#adminKind').selectOption(mode==='goal'?'goals':'scores');
      await adminPanel.getByRole('button',{name:'수정',exact:true}).click();
      const edit=page.locator('#adminEditForm');
      await edit.getByText(/읽기 전용/).waitFor();
      assert.equal(await edit.locator('[name="curriculum"],[name="subject"],[name="metric"],[name="provider"]').count(),0);
      if(mode==='goal'){
        const target=edit.getByLabel('목표값',{exact:true});
        assert.equal(await target.getAttribute('min'),'1');
        assert.equal(await target.getAttribute('max'),'9');
        assert.equal(await target.getAttribute('step'),'1');
        await target.fill('3');
      }else{
        assert.equal(await edit.getByLabel('표준점수',{exact:true}).count(),mode==='selective'?1:0);
        assert.equal(await edit.getByLabel('백분위',{exact:true}).count(),mode==='selective'?1:0);
        assert.equal(await edit.getByLabel('선택과목명',{exact:true}).count(),mode==='english'?0:1);
        assert.equal(await edit.getByLabel('원점수',{exact:true}).inputValue(),'0');
        await edit.getByLabel('등급',{exact:true}).fill('3');
      }
      await page.evaluate(()=>{window.rejectAdminCode='22023';window.rejectAdminMessage='readonly_field';});
      await edit.getByRole('button',{name:'변경 저장',exact:true}).click();
      await page.getByText('체제·과목·지표·기관은 수정할 수 없습니다.',{exact:true}).waitFor();
      await page.evaluate(()=>{window.rejectAdminCode=null;});
      await edit.getByRole('button',{name:'변경 저장',exact:true}).click();
      await page.locator('#adminStatus').getByText('수정했습니다.',{exact:true}).waitFor();
      const patch=await page.evaluate(()=>window.adminCalls.at(-1).p_values);
      for(const key of ['curriculum','subject','metric','provider'])assert.equal(key in patch,false);
      if(mode==='english'){
        assert.equal('standard_score' in patch,false);
        assert.equal('percentile' in patch,false);
        assert.equal('elective' in patch,false);
      }
      if(mode==='goal')assert.deepEqual(patch,{target:3});
      else assert.equal(patch.raw_score,0);
      await page.setViewportSize({width:320,height:740});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    }

    for(const mode of ['science','job','both']){
      await page.goto('https://pilot.invalid/?voc='+mode);
      await page.locator('#logout').waitFor();
      const subject=page.locator('#scoreSubject'), grade=page.locator('#scoreForm input[name="grade"]');
      await subject.selectOption(mode==='science'?'성공적인 직업생활':'통합과학');
      assert.equal(await grade.isEnabled(),false);
      assert.equal(await page.getByRole('button',{name:'성적 저장',exact:true}).isEnabled(),false);
      await page.locator('#scoreInquiryHint').getByText(mode==='both'?/기존 동시 기록/:/직업탐구 응시자/).waitFor();
      await subject.selectOption(mode==='science'?'통합과학':'성공적인 직업생활');
      assert.equal(await grade.isEnabled(),true);
      await grade.fill('3');
      await page.getByRole('button',{name:'성적 저장',exact:true}).click();
      await page.getByText('과목 성적을 저장했습니다.',{exact:true}).waitFor();
      if(mode==='both'){
        await subject.selectOption('통합사회');
        await grade.fill('4');
        await page.getByRole('button',{name:'성적 저장',exact:true}).click();
        await page.getByText('과목 성적을 저장했습니다.',{exact:true}).waitFor();
        assert.equal(await page.locator('#scoreForm input[name="raw_score"]').inputValue(),'0');
      }
      await page.setViewportSize({width:320,height:740});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    }
    // Another device saved the opposite inquiry after an empty page was loaded.
    await page.goto('https://pilot.invalid/?voc=empty');
    await page.locator('#logout').waitFor();
    await page.locator('#scoreSubject').selectOption('성공적인 직업생활');
    await page.locator('#scoreForm input[name="grade"]').fill('2');
    await page.evaluate(()=>{window.rejectVocational=true;});
    await page.getByRole('button',{name:'성적 저장',exact:true}).click();
    await page.getByText('서버 확인: 직업탐구와 사회·과학탐구를 함께 저장할 수 없습니다.',{exact:true}).waitFor();

    for(const mode of ['guest','member']){
      await page.goto('https://pilot.invalid/?notices='+mode);
      await page.locator('#noticeList').getByText('중요 · 공개 공지 1',{exact:true}).waitFor();
      assert.equal(await page.locator('#noticeAdmin').isVisible(),false);
      assert.equal(await page.locator('#noticeList details').count(),3);
      assert.doesNotMatch(await page.locator('#notices').innerText(),/초안 비밀|휴지통 비밀/);
      await page.getByRole('button',{name:'공지 더보기',exact:true}).click();
      assert.equal(await page.locator('#noticeList details').count(),4);
    }
    await page.goto('https://pilot.invalid/?notices=owner');
    const noticeAdmin=page.locator('#noticeAdmin');
    await noticeAdmin.waitFor();
    await page.getByRole('button',{name:'새 공지',exact:true}).click();
    await page.getByLabel('공지 제목',{exact:true}).fill('개강 안내 가상 원고');
    const draftBody='<b>가상 공지</b>\n두 번째 줄';
    await page.getByLabel('공지 본문',{exact:true}).fill(draftBody);
    await page.getByLabel('중요 공지로 고정',{exact:true}).check();
    await page.getByRole('button',{name:'초안 저장',exact:true}).click();
    await page.getByText('초안을 저장했습니다. 아직 공개되지 않았습니다.',{exact:true}).waitFor();
    assert.doesNotMatch(await page.locator('#noticeList').innerText(),/개강 안내 가상 원고/);
    let noticeRow=page.locator('#noticeAdminList li').filter({hasText:'개강 안내 가상 원고'});
    page.once('dialog',d=>d.dismiss());
    await noticeRow.getByRole('button',{name:'게시',exact:true}).click();
    assert.equal(await page.evaluate(()=>window.noticeCalls.length),1);
    page.once('dialog',d=>d.accept());
    await noticeRow.getByRole('button',{name:'게시',exact:true}).click();
    await page.getByText('공지를 게시했습니다.',{exact:true}).waitFor();
    const published=page.locator('#noticeList details').filter({hasText:'개강 안내 가상 원고'});
    await published.locator('summary').click();
    assert.equal(await published.locator('.notice-body').innerText(),draftBody);
    assert.equal(await published.locator('b,script,img').count(),0);
    await noticeRow.getByRole('button',{name:'공지 수정',exact:true}).click();
    await page.getByText('게시 중인 공지를 수정·저장하면 공개가 취소됩니다. 검토 후 다시 게시하세요.',{exact:true}).waitFor();
    await page.getByLabel('공지 본문',{exact:true}).fill('수정한 가상 본문');
    await page.getByRole('button',{name:'초안 저장',exact:true}).click();
    await page.getByText('초안을 저장했습니다. 아직 공개되지 않았습니다.',{exact:true}).waitFor();
    await page.locator('#noticeList details').filter({hasText:'개강 안내 가상 원고'}).waitFor({state:'detached'});
    await noticeRow.getByRole('button',{name:'공지 수정',exact:true}).click();
    await page.getByLabel('공지 본문',{exact:true}).fill('충돌 시 유지할 본문');
    await page.evaluate(()=>{window.noticeConflict=true;});
    await page.getByRole('button',{name:'초안 저장',exact:true}).click();
    await page.getByText(/다른 기기에서 공지가 변경됐습니다/).waitFor();
    assert.equal(await page.getByLabel('공지 본문',{exact:true}).inputValue(),'충돌 시 유지할 본문');
    await page.evaluate(()=>{window.noticeConflict=false;window.noticeTrashed=true;});
    await page.getByRole('button',{name:'초안 저장',exact:true}).click();
    await page.getByText('휴지통으로 이동한 공지입니다. 먼저 초안으로 복원한 뒤 수정하세요.',{exact:true}).waitFor();
    assert.equal(await page.getByLabel('공지 본문',{exact:true}).inputValue(),'충돌 시 유지할 본문');
    await page.evaluate(()=>{window.noticeTrashed=false;});
    await page.getByRole('button',{name:'공지 수정 취소',exact:true}).click();
    page.once('dialog',d=>d.accept());
    await noticeRow.getByRole('button',{name:'공지 휴지통으로 이동',exact:true}).click();
    await page.getByText('공지 휴지통으로 이동했습니다.',{exact:true}).waitFor();
    await page.getByLabel('공지 상태',{exact:true}).selectOption('trashed');
    page.once('dialog',d=>d.accept());
    await noticeRow.getByRole('button',{name:'초안으로 복원',exact:true}).click();
    await page.getByText('초안으로 복원했습니다. 아직 공개되지 않았습니다.',{exact:true}).waitFor();
    assert.doesNotMatch(await page.locator('#noticeList').innerText(),/개강 안내 가상 원고/);
    // 휴지통: 영구 삭제(두 번 확인), 휴지통 비우기, 저장하고 바로 게시
    page.once('dialog',d=>d.accept());
    await noticeRow.getByRole('button',{name:'공지 휴지통으로 이동',exact:true}).click();
    await page.getByText('공지 휴지통으로 이동했습니다.',{exact:true}).waitFor();
    await page.getByLabel('공지 상태',{exact:true}).selectOption('trashed');
    assert.equal(await page.locator('#noticeEmptyTrash').isVisible(),true);
    page.once('dialog',d=>d.dismiss());
    await noticeRow.getByRole('button',{name:'영구 삭제',exact:true}).click();
    assert.equal(await noticeRow.count(),1);
    let dialogs=0;const acceptAll=d=>{dialogs++;d.accept();};page.on('dialog',acceptAll);
    await noticeRow.getByRole('button',{name:'영구 삭제',exact:true}).click();
    await page.getByText('공지를 영구 삭제했습니다.',{exact:true}).waitFor();
    assert.equal(dialogs,2);assert.equal(await noticeRow.count(),0);
    await page.locator('#noticeEmptyTrash').click().catch(()=>{});
    await page.getByRole('button',{name:'새 공지',exact:true}).click();
    await page.getByLabel('공지 제목',{exact:true}).fill('바로 게시 가상 공지');
    await page.getByLabel('공지 본문',{exact:true}).fill('바로 게시 본문');
    await page.getByRole('button',{name:'저장하고 게시',exact:true}).click();
    await page.getByText('공지를 저장하고 게시했습니다.',{exact:true}).waitFor();
    await page.locator('#noticeAdminList li').filter({hasText:'바로 게시 가상 공지'}).getByText(/게시 중/).waitFor();
    page.off('dialog',acceptAll);
    for(const width of [320,390,768]){
      await page.setViewportSize({width,height:844});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    }
    await page.locator('#logout').click();
    await page.getByRole('button',{name:'로그인',exact:true}).waitFor();
    assert.equal(await noticeAdmin.isVisible(),false);
    assert.equal(await page.locator('#noticeAdminList li').count(),0);
    assert.equal(await page.getByLabel('공지 본문',{exact:true}).inputValue(),'');
    assert.deepEqual(errors,[]);
    console.log('Mobile browser mock: practice, zero, sign-in, exam, grade-only score, trend and sign-out passed.');
  } finally {
    await browser.close();
  }
})().catch(err => {console.error(err); process.exitCode=1;});
