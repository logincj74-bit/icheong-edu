const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {chromium} = require('playwright');

// Exercise the real UI with synthetic accounts and a simulated data service.
const sdk = `
export function createClient(){
  let user=null, callback;
  const legacy=new URLSearchParams(location.search).has('legacy');
  const tables={edu_briefings:[],edu_exams:[],edu_scores:[],edu_profiles:[]};
  return {
    auth:{
      onAuthStateChange(fn){callback=fn},
      async getUser(){return {data:{user}}},
      async signInWithPassword(){user={id:'a',email:'pilot@example.invalid'};return {}},
      async signOut(){user=null;callback('SIGNED_OUT',null);return {}}
    },
    from(name){
      let rows=tables[name], error;
      const query={
        select(columns){
          if(legacy && name==='edu_scores' && columns.includes('elective')){
            error={code:'42703',message:'column edu_scores.elective does not exist'};
          }
          return this;
        },
        eq(key,value){rows=rows.filter(row=>row[key]===value);return this},
        order(){return this},limit(){return this},
        async maybeSingle(){return {data:rows[0]||null}},
        async insert(row){tables[name].push({...row,id:'exam-a'});return {}},
        async upsert(row){
          if(legacy && 'elective' in row)return {error:{code:'PGRST204'}};
          tables[name]=tables[name].filter(existing=>existing.exam_id!==row.exam_id||existing.subject!==row.subject);
          tables[name].push(row);
          return {};
        },
        then(resolve){return Promise.resolve({data:rows,error}).then(resolve)}
      };
      return query;
    }
  }
}
`;

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined
  });
  try {
    const page = await browser.newPage({viewport:{width:390,height:844}});
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.route('https://pilot.invalid/**', route => {
      const requested = new URL(route.request().url()).pathname.split('/').pop();
      const file = requested || 'index.html';
      if (!['index.html','app.js','scores.js'].includes(file)) return route.abort();
      return route.fulfill({contentType:file.endsWith('.js')?'application/javascript':'text/html',
        body:readFileSync(join(__dirname,'..',file))});
    });
    await page.route('https://cdn.jsdelivr.net/**', route => route.fulfill({contentType:'application/javascript',body:sdk}));
    await page.goto('https://pilot.invalid/');
    await page.getByRole('link',{name:'체험판 개인정보 안내',exact:true}).click();
    assert.equal(new URL(page.url()).hash,'#privacy-notice');
    assert.match(await page.getByRole('link',{name:'운영자에게 이메일 보내기'}).getAttribute('href'),/^mailto:/);
    for (const width of [320,390,768]) {
      await page.setViewportSize({width,height:844});
      assert.equal(await page.getByRole('navigation',{name:'주 메뉴'}).getByRole('link').count(),4);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
    }
    await page.setViewportSize({width:390,height:844});
    await page.getByRole('button',{name:'예시 성적으로 연습'}).click();
    assert.equal(await page.locator('#trendRows li').count(),3);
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
      await page.locator('#provider').fill('검증 기관');
      await page.getByLabel('시험명').fill('윈터 모의고사');
      await page.getByRole('button',{name:'시험 등록'}).click();
      await page.locator('#examList').getByText(/윈터 모의고사/).waitFor();
      await page.locator('#scoreSubject').selectOption('영어');
      await page.getByLabel('등급',{exact:true}).fill('2');
      await page.getByRole('button',{name:'성적 저장',exact:true}).click();
      await page.locator('#scoreStatus').getByText('과목 성적을 저장했습니다.').waitFor();
      await page.locator('#trendMetric').selectOption('grade');
      assert.equal(await page.locator('#trendRows strong').last().textContent(),'2등급');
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
      await page.getByRole('button',{name:'로그아웃',exact:true}).click();
      await page.getByRole('button',{name:'예시 성적으로 연습'}).waitFor();
      assert.equal(await page.locator('#trendRows li').count(),0);
    }
    assert.deepEqual(errors,[]);
    console.log('Mobile browser mock: practice, zero, sign-in, exam, grade-only score, trend and sign-out passed.');
  } finally {
    await browser.close();
  }
})().catch(err => {console.error(err); process.exitCode=1;});
