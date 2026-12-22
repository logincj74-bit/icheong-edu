/* Presentation only. Authorization remains in the existing server RPCs/RLS. */
(() => {
  const main = document.querySelector('main');
  const menus = [
    ['admissions','대학입시 정보','university','대학과 전형을 공식 자료로 확인해요'],
    ['briefings','입시 주간 브리핑','news','달라진 입시 소식을 한곳에서'],
    ['calendar','입시 일정','calendar','학년도별 주요 일정을 확인해요'],
    ['scores','모의고사','edit','시험 등록과 과목별 성적 입력'],
    ['analysis','성적 분석','chart','성적 변화와 다음 시험 목표'],
    ['universities','목표 대학','flag','관심 대학에서 지원 계획으로'],
    ['compass','합격나침반','compass','공식 환산 규칙으로 환산점수 계산 (원장 전용)'],
    ['coaching','MBTI 학습코칭','compass','나에게 맞는 학습 방향 찾기'],
    ['materials','학습자료','book','출처를 확인할 수 있는 학습자료'],
    ['educationInstitutions','교육기관','school','청라 · 청재영어전문학원'],
    ['notices','공지사항','bell','이청 Edu의 새로운 안내'],
    ['my-page','마이페이지','user','계정과 개인정보 관리']
  ];
  // 하단 메뉴: 홈 · 내 성적 · 내 목표 · 더보기 (원장에게는 release-compass.js가 나침반을 더한다)
  const paths = {
    home:'M3 11 12 3l9 8M5 10v11h14V10',
    university:'M3 9 12 3l9 6M4 10h16M6 10v9m6-9v9m6-9v9M3 21h18',
    news:'M4 4h16v16H4zM7 8h10M7 12h10M7 16h6',calendar:'M4 6h16v15H4zM7 3v6m10-6v6M4 11h16',
    edit:'m4 16 11-11 4 4L8 20H4zM13 7l4 4',chart:'M3 3v18h18M6 16l5-6 4 3 5-8',
    flag:'M5 21V3h14l-3 5 3 5H5',compass:'m16 8-3 5-5 3 3-5zM21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
    book:'M12 5C7 2 3 4 3 4v15s4-2 9 1c5-3 9-1 9-1V4s-4-2-9 1v15',
    school:'M3 10 12 4l9 6v11H3zM9 21v-7h6v7M12 8v3',bell:'M5 17h14l-2-4V9a5 5 0 0 0-10 0v4zM10 21h4',
    user:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-3a8 8 0 0 1 16 0v3'
  };
  const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
  const home = document.createElement('div'); home.id='dashboard'; home.dataset.screen='home';
  const univs=[['전북대','전북대학교'],['원광대','원광대학교'],['전주대','전주대학교'],['우석대','우석대학교'],['군산대','국립군산대학교'],['예수대','예수대학교']];
  const depts=[['의예','의예과'],['약학','약학'],['간호','간호'],['교육','교육'],['컴퓨터','컴퓨터'],['행정','행정']];
  home.innerHTML=`<section class="welcome">
    <div class="welcome-head"><h2>대학·학과 찾기</h2></div>
    <form class="home-search" role="search"><label class="sr-only" for="homeSearch">대학·학과 검색</label><input id="homeSearch" type="search" maxlength="100" placeholder="예: 전북대 간호" autocomplete="off"><button type="submit">${icon('university')}검색</button></form>
    <div class="home-region"><strong>전북 대학 바로 보기</strong><div class="home-chips">${univs.map(([s,n])=>`<button type="button" data-home-univ="${n}">${s}</button>`).join('')}</div></div>
    <div class="home-region"><strong>학과로 찾기</strong><div class="home-chips">${depts.map(([s,q])=>`<button type="button" data-home-dept="${q}">${s}</button>`).join('')}</div></div>
  </section>`;
  const more=document.createElement('section');more.id='more';more.dataset.screen='more';more.innerHTML='<h2>더보기</h2><p class="more-note">소식, 학습 메뉴와 계정이 여기 있어요.</p><div class="menu-grid more-grid"></div>';
  const moreIds=['briefings','calendar','notices','coaching','materials','educationInstitutions','my-page'];const gridFor=()=>more.querySelector('.menu-grid');
  // 홈 검색은 입시정보의 통합 검색창에 그대로 넣는다. "전북대 간호"처럼 대학과 학과를 같이 쳐도 나뉘어 검색된다.
  function homeSearch(text){
    const t=String(text||'').trim();if(!t)return;
    window.EduShell.go('admissions');
    let n=0;const fill=()=>{const f=document.getElementById('admissionFilters'),q=document.getElementById('admissionQuery');
      if(!f||!q){if(++n<40)setTimeout(fill,100);return;}
      for(const id of ['admissionTrack','region','admissionUniversity','admissionPeriod','admissionType']){const e=f.querySelector('#'+id);if(e)e.value='';}
      q.value=t;q.dispatchEvent(new Event('input'));f.requestSubmit?f.requestSubmit():f.dispatchEvent(new Event('submit',{cancelable:true}));};
    fill();
  }
  home.querySelector('.home-search').addEventListener('submit',e=>{e.preventDefault();homeSearch(home.querySelector('#homeSearch').value);});
  home.querySelectorAll('[data-home-univ]').forEach(b=>b.addEventListener('click',()=>window.EduOpenUniversity?window.EduOpenUniversity(b.dataset.homeUniv):homeSearch(b.dataset.homeUniv)));
  home.querySelectorAll('[data-home-dept]').forEach(b=>b.addEventListener('click',()=>homeSearch(b.dataset.homeDept)));
  const coachingTopics=[['introduction','MBTI 학습법 소개'],['group','MBTI 기질별 학습성향'],['parent','학부모 MBTI 학습지도 안내'],['type','기질·유형별 MBTI 학습법']];
  function openCoaching(topic){window.EduShell.go('coaching');const select=document.getElementById('coachingCategory');if(select&&select.value!==topic){select.value=topic;select.dispatchEvent(new Event('change'));}}
  for(const [id,label,symbol,description] of menus.filter(m=>moreIds.includes(m[0])).sort((x,y)=>moreIds.indexOf(x[0])-moreIds.indexOf(y[0]))){
    if(id==='coaching'){
      const card=document.createElement('div');card.className='menu-card menu-expand';
      const toggle=document.createElement('button');toggle.type='button';toggle.className='menu-toggle';toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls','coachingMenuList');
      toggle.innerHTML=icon(symbol);const t=document.createElement('strong');t.textContent='나의 MBTI 학습법 ▾';const d=document.createElement('span');d.textContent=description;toggle.append(t,d);
      const list=document.createElement('ul');list.id='coachingMenuList';list.className='menu-sublist';list.hidden=true;
      for(const [topic,text] of coachingTopics){const li=document.createElement('li');const link=document.createElement('a');link.href='#coaching';link.textContent=text;link.onclick=e=>{e.preventDefault();openCoaching(topic);};li.append(link);list.append(li);}
      toggle.onclick=()=>{const open=list.hidden;list.hidden=!open;toggle.setAttribute('aria-expanded',String(open));t.textContent='나의 MBTI 학습법 '+(open?'▴':'▾');card.classList.toggle('open',open);};
      card.append(toggle,list);gridFor(id).append(card);continue;
    }
    const a=document.createElement('a'); a.href='#'+id; a.className='menu-card';
    a.innerHTML=icon(symbol); const title=document.createElement('strong');title.textContent=label;
    const p=document.createElement('span');p.textContent=description; a.append(title,p);gridFor(id).append(a);
  }
  main.prepend(home);main.append(more);
  function screen(id,title){const s=document.createElement('section');s.id=id;s.dataset.screen=id;s.innerHTML='<h2></h2>';s.firstChild.textContent=title;const state=document.createElement('p');state.className='initial-content-state';state.textContent='콘텐츠를 연결하고 있습니다. 표시되지 않으면 인터넷 연결을 확인하고 새로고침해 주세요.';s.append(state);main.append(s);return s;}
  function assign(id,name){const e=document.getElementById(id);if(e)e.dataset.screen=name;}
  const briefing=screen('briefings','입시 주간 브리핑');briefing.append(document.getElementById('brief'));
  const calendar=screen('calendar','입시 일정');calendar.append(document.getElementById('examCalendar'));document.getElementById('examCalendar').open=true;
  const analysis=screen('analysis','성적 분석');
  const start=document.querySelector('#scorePanel .account-links');
  for(let n=start;n;){const next=n.nextSibling;analysis.append(n);n=next;}
  const chart=document.createElement('div');chart.id='longTermChart';analysis.querySelector('h2').after(chart);
  const analysisActions=document.createElement('div');analysisActions.className='account-links analysis-actions';
  analysisActions.innerHTML='<a class="primary-link secondary-link" href="#scores">성적 기록하기</a><a class="primary-link" href="#universities">목표 대학 보기</a>';
  analysis.append(analysisActions);
  assign('admissions','admissions');assign('educationInstitutions','educationInstitutions');assign('notices','notices');
  const accountMenu=document.createElement('section');accountMenu.id='accountMenu';accountMenu.dataset.screen='my-page';
  accountMenu.innerHTML=`<h2>마이페이지</h2><nav class="account-shortcuts" aria-label="마이페이지 바로가기">
    <a href="#universities">${icon('flag')}저장한 대학·전형</a>
    <a href="#account-settings">${icon('user')}계정 관리</a>
    <a href="#privacy-notice">${icon('book')}개인정보 안내</a>
    <a href="support.html">${icon('news')}고객지원</a>
  </nav>`;
  document.getElementById('auth').before(accountMenu);
  for(const id of ['auth','account','recovery','deletionComplete','privacy-notice','adminPanel'])assign(id,'my-page');assign('noticeAdmin','notices');
  assign('exams','scores');assign('scorePanel','scores');
  const steps=document.createElement('section');steps.className='score-overview';steps.dataset.screen='scores';
  steps.innerHTML='<h2>모의고사 기록</h2><ol class="score-steps"><li>시험 선택</li><li>성적 입력</li><li>저장</li></ol>';
  document.getElementById('exams').before(steps);
  const loginHint=document.createElement('section');loginHint.id='scoreLoginHint';loginHint.dataset.screen='scores';
  loginHint.innerHTML='<h2>나의 모의고사</h2><p>로그인하면 시험을 등록하고 다른 기기에서도 기록을 확인할 수 있습니다.</p><a href="#my-page">회원가입 · 로그인 →</a>';main.append(loginHint);
  screen('universities','목표 대학');screen('compass','합격나침반');screen('coaching','MBTI 학습코칭');screen('materials','학습자료');
  const status=document.getElementById('status').parentElement; status.classList.add('connection-status');
  const nav=document.querySelector('.edu-nav');nav.innerHTML=[['home','홈','home'],['scores','내 성적','chart'],['universities','내 목표','flag'],['more','더보기','user']].map(([id,label,symbol])=>`<a href="#${id}">${icon(symbol)}<span>${label}</span></a>`).join('');
  const subnav=document.createElement('nav');subnav.className='screen-links';subnav.setAttribute('aria-label','관련 메뉴');main.insertBefore(subnav,home.nextSibling);
  const aliases={'compare-universities':'admissions','account-settings':'my-page',trendHeading:'analysis',scoreHeading:'scores',privacy:'my-page','privacy-notice':'my-page','privacy-requests':'my-page',adminPanel:'my-page',noticeAdmin:'notices',accountDeletion:'my-page'};
  const routes=new Set(['home','more',...menus.map(m=>m[0])]);
  const tabOf=r=>r==='admissions'?'home':['analysis'].includes(r)?'scores':['briefings','calendar','compass','coaching','materials','notices','educationInstitutions','my-page'].includes(r)?'more':r;
  const groups=[['scores','analysis'],['briefings','calendar'],['coaching','materials']],subLabel={scores:'성적 입력',analysis:'성적 분석',briefings:'주간 브리핑',calendar:'입시 일정',coaching:'MBTI 학습코칭',materials:'학습자료'};let route='home';
  function render(){
    const previousRoute=route;
    let hash='';try{hash=decodeURIComponent(location.hash.slice(1));}catch{}
    route=aliases[hash]|| (routes.has(hash)?hash:'home');
    // Email recovery tokens must never be copied into navigation links or storage.
    if(document.getElementById('recovery').hidden===false)route='my-page';
    for(const e of main.querySelectorAll('[data-screen]'))e.classList.toggle('screen-inactive',e.dataset.screen!==route);document.body.dataset.route=route;
    for(const a of nav.querySelectorAll('a')){const selected=a.hash==='#'+tabOf(route);if(selected)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}
    const group=groups.find(g=>g.includes(route))||[];
    subnav.replaceChildren(...group.map(id=>{const a=document.createElement('a');a.href='#'+id;a.textContent=subLabel[id];if(id===route)a.setAttribute('aria-current','page');return a;}));
    subnav.hidden=!group.length;
    accountMenu.hidden=!document.getElementById('recovery').hidden;
    if (hash==='account-settings' && route==='my-page') {
      const panel=document.getElementById(document.getElementById('auth').hidden?'account':'auth');
      if(!panel.hidden)requestAnimationFrame(()=>{
        if(location.hash!=='#account-settings'||panel.hidden)return;
        const heading=panel.querySelector('h2');heading.tabIndex=-1;heading.focus();
        panel.scrollIntoView({block:'start'});
      });
    }
    document.getElementById('scoreLoginHint').hidden=!document.getElementById('exams').hidden;
    document.title=(route==='more'?'더보기':menus.find(m=>m[0]===route)?.[1]||'홈')+' · 이청 Edu';
    if(previousRoute!==route){
      const panel=Array.from(main.querySelectorAll('[data-screen]')).find(e=>e.dataset.screen===route&&!e.hidden);
      const heading=panel?.querySelector('h2');
      if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}
    }
    document.dispatchEvent(new CustomEvent('edu:screen',{detail:route}));
  }
  const go=(id,push=true)=>{if(push&&location.hash!=='#'+id)history.pushState(history.state,'','#'+id);render();if(push)window.scrollTo(0,0);};
  window.EduShell={go,refresh:render};
  addEventListener('hashchange',render);addEventListener('popstate',render);
  new MutationObserver(render).observe(document.getElementById('recovery'),{attributes:true,attributeFilter:['hidden']});
  new MutationObserver(()=>{document.getElementById('scoreLoginHint').hidden=!document.getElementById('exams').hidden;}).observe(document.getElementById('exams'),{attributes:true,attributeFilter:['hidden']});
  render();
})();
