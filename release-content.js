const $=id=>document.getElementById(id);
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
export function safeSource(value){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null;}catch{return null;}}
function source(parent,url,label='공식 출처 열기'){const href=safeSource(url);if(!href)return;const a=node('a',label);a.href=href;a.target='_blank';a.rel='noopener noreferrer';parent.append(a);}
function field(form,id,label,type='text',options){const l=node('label',label);const e=document.createElement(options?'select':'input');e.id=id;e.name=id;if(options)for(const [value,text]of options)e.add(new Option(text,value));else e.type=type;l.append(e);form.append(l);return e;}
function resultBox(parent,id){const e=node('div');e.id=id;e.setAttribute('aria-live','polite');parent.append(e);return e;}
function empty(parent,text){parent.replaceChildren(node('p',text,'empty-state'));}
function unavailable(error){return ['PGRST202','42883','42P01','PGRST205'].includes(error?.code);}
const types=['ISTJ','ISFJ','INFJ','INTJ','ISTP','ISFP','INFP','INTP','ESTP','ESFP','ENFP','ENTP','ESTJ','ESFJ','ENFJ','ENTJ'];
const categories=[['intro','MBTI 학습법 소개'],['six_groups','여섯 그룹 학습성향'],['types','16가지 유형별 학습법'],['subjects','과목별 학습전략'],['self_directed','자기주도학습'],['time','시간관리'],['focus','집중력 관리'],['exam','시험 대비'],['parents','학부모 참고자료']];
export function setupReleaseContent(db){
  document.querySelectorAll('.initial-content-state').forEach(e=>e.remove());
  let user=null,epoch=0;const loaded=new Set();
  const admissions=$('admissions');const form=node('form',undefined,'filters');form.id='admissionFilters';
  const query=field(form,'universitySearch','대학명 검색','search');query.maxLength=100;
  const year=field(form,'admissionYear','학년도','number');year.min=2027;year.max=2100;year.value=2028;
  const region=field(form,'admissionRegion','지역','text',[['','전체 지역'],...['서울','경기','인천','강원','충북','충남','대전','세종','전북','전남','광주','경북','경남','대구','울산','부산','제주'].map(x=>[x,x])]);
  const period=field(form,'admissionPeriod','모집 시기','text',[['','전체'],['early','수시'],['regular','정시']]);
  const admissionType=field(form,'admissionType','전형 검색');admissionType.maxLength=100;
  const dept=field(form,'admissionDepartment','모집단위 검색');dept.maxLength=100;
  form.append(node('button','자료 검색'));admissions.append(form);
  const output=resultBox(admissions,'admissionResults');const more=node('button','입시자료 더보기');more.hidden=true;admissions.append(more);
  let offset=0,searchToken=0;
  async function search(append=false){
    const token=++searchToken;if(!append){offset=0;empty(output,'공식 자료를 확인하고 있습니다.');}more.disabled=true;
    try{
      // New detailed API is optional until Claude confirms the contract. Fall back to existing published sources only.
      let r=await db.rpc('edu_release_list_admissions',{p_query:query.value.trim(),p_year:Number(year.value),p_region:region.value,p_period:period.value,p_type:admissionType.value.trim(),p_department:dept.value.trim(),p_limit:20,p_offset:offset});
      let legacy=false;
      if(unavailable(r.error)){
        legacy=true;
        if(region.value||period.value||admissionType.value.trim()||dept.value.trim()){
          if(token===searchToken)empty(output,'전형·지역·모집단위 상세 조회는 서버 연동 준비 중입니다. 대학명과 학년도로 공식 출처를 조회할 수 있습니다.');more.hidden=true;return;
        }
        r=await db.from('edu_admission_sources').select('id,university,admission_year,title,source_url,announced_on,verified_at').eq('published',true).eq('admission_year',Number(year.value)).order('announced_on',{ascending:false}).range(offset,offset+19);
      }
      if(token!==searchToken)return;if(r.error)throw r.error;
      const records=legacy?r.data:r.data?.records;if(!Array.isArray(records))throw Error('invalid response');
      if(!append)output.replaceChildren();
      const rows=records.filter(x=>!legacy||!query.value.trim()||`${x.university||''} ${x.title||''}`.includes(query.value.trim()));
      for(const row of rows){const article=node('article',undefined,'content-record');article.append(node('h3',row.title||row.university),node('p',`${row.admission_year}학년도 · ${row.university||'공통 안내'}`));
        for(const [key,label]of [['region','지역'],['department','모집단위'],['admission_type','전형'],['quota','모집인원'],['minimum_score','수능최저'],['essay_at','논술 일정'],['interview_at','면접 일정'],['before','변경 전'],['after','변경 후']])if(row[key]!==null&&row[key]!==undefined&&row[key]!=='')article.append(node('p',label+': '+String(row[key])));
        article.append(node('p',`발표일: ${row.announced_on||'미등록'} · 확인일: ${row.verified_at?.slice(0,10)||'미등록'}`,'source-note'));source(article,row.source_url);
        if(row.university){const save=node('button','관심 대학 저장');save.type='button';save.onclick=()=>saveFavorite(row.university,row.admission_year,save);article.append(save);}output.append(article);
      }
      if(!output.children.length)empty(output,'공개된 자료가 없습니다. 미확인 모집인원이나 일정은 표시하지 않습니다.');
      offset+=20;more.hidden=legacy?records.length<20:!r.data.has_more;
    }catch{if(token===searchToken)empty(output,'자료를 불러오지 못했습니다. 연결을 확인한 뒤 다시 검색해 주세요.');}
    finally{if(token===searchToken)more.disabled=false;}
  }
  form.onsubmit=e=>{e.preventDefault();if(form.reportValidity())search();};more.onclick=()=>search(true);
  const goals=$('universities');goals.append(node('p','관심 대학은 계정에 저장됩니다. 학과·희망 전형·지원 계획은 서버 연결 완료 후 저장할 수 있습니다. 합격 확률은 제공하지 않습니다.'));
  const favForm=node('form');favForm.id='favoriteForm';const uni=field(favForm,'favoriteUniversity','관심 대학명');uni.required=true;uni.maxLength=100;
  const favYear=field(favForm,'favoriteYear','지원 학년도','number');favYear.min=2027;favYear.max=2100;favYear.value=2028;favYear.required=true;
  favForm.append(node('button','관심 대학 저장'));goals.append(favForm);const favoriteStatus=resultBox(goals,'favoriteStatus'),favoriteRows=resultBox(goals,'favoriteRows');
const scoreLink=node('a','현재 성적과 과목별 목표 비교 →');scoreLink.href='#analysis';goals.append(scoreLink);
  let favoriteToken=0;
  async function loadFavorites(){const version=++favoriteToken,owner=user?.id;favoriteRows.replaceChildren();favForm.hidden=!owner;if(!owner){empty(favoriteRows,'로그인하면 관심 대학을 저장할 수 있습니다.');return;}try{const r=await db.from('edu_favorites').select('id,university,admission_year').eq('user_id',owner).order('admission_year',{ascending:false});if(version!==favoriteToken||owner!==user?.id)return;if(r.error){empty(favoriteRows,'관심 대학을 불러오지 못했습니다.');return;}if(!r.data.length)empty(favoriteRows,'아직 저장한 관심 대학이 없습니다.');for(const row of r.data){const item=node('article',undefined,'content-record');item.append(node('h3',row.university),node('p',row.admission_year+'학년도'));const a=node('a','입시정보 조회');a.href='#admissions';a.onclick=()=>{query.value=row.university;year.value=row.admission_year;search();};const remove=node('button','관심 대학 삭제');remove.type='button';remove.onclick=async()=>{if(!confirm('이 관심 대학을 삭제할까요?'))return;const current=user?.id;if(!current)return;remove.disabled=true;const r=await db.from('edu_favorites').delete().eq('id',row.id).eq('user_id',current);if(current!==user?.id)return;if(r.error){favoriteStatus.textContent='삭제하지 못했습니다.';remove.disabled=false;}else loadFavorites();};item.append(a,remove);favoriteRows.append(item);}}catch{if(version===favoriteToken&&owner===user?.id)empty(favoriteRows,'관심 대학을 불러오지 못했습니다. 연결 상태를 확인해 주세요.');}}
  async function saveFavorite(university,admission_year,button){const owner=user?.id,version=epoch;if(!owner){favoriteStatus.textContent='로그인한 뒤 관심 대학을 저장하세요.';window.EduShell.go('my-page');return;}button.disabled=true;try{const r=await db.from('edu_favorites').upsert({user_id:owner,university:university.trim(),admission_year:Number(admission_year)},{onConflict:'user_id,university,admission_year'});if(version!==epoch)return;favoriteStatus.textContent=r.error?'관심 대학을 저장하지 못했습니다.':'관심 대학을 저장했습니다.';if(!r.error){window.EduDrafts?.saved(favForm);loadFavorites();}}catch{if(version===epoch)favoriteStatus.textContent='저장하지 못했습니다. 입력은 유지됩니다. 연결을 확인해 주세요.';}finally{button.disabled=false;}}
  favForm.onsubmit=e=>{e.preventDefault();if(favForm.reportValidity())saveFavorite(uni.value,favYear.value,favForm.querySelector('button'));};
  const coach=$('coaching');coach.append(node('p','유형은 학습을 돌아보는 참고 자료입니다. 능력·성적·진로를 단정하지 않으며, 공식 MBTI 검사를 제공하지 않습니다.'));
  const cf=node('form',undefined,'filters');const category=field(cf,'coachingCategory','학습코칭 주제','text',categories);const type=field(cf,'coachingType','나의 유형','text',[['','전체 유형'],...types.map(x=>[x,x])]);cf.append(node('button','학습코칭 보기'));coach.append(cf);const coachRows=resultBox(coach,'coachingResults');const print=node('button','인쇄 · PDF 저장');print.type='button';print.hidden=true;coach.append(print);print.onclick=()=>window.print();
  let contentToken=0;
  async function loadContent(kind='coaching'){
    const parent=kind==='coaching'?coachRows:materialRows;const token=++contentToken;empty(parent,'공개 콘텐츠를 확인하고 있습니다.');print.hidden=true;
    try{const r=await db.rpc('edu_release_list_content',{p_kind:kind,p_category:kind==='coaching'?category.value:'',p_type:kind==='coaching'?type.value:'',p_limit:20,p_offset:0});if(token!==contentToken)return;
      if(unavailable(r.error)){empty(parent,'검증된 콘텐츠 이전과 서버 연결을 준비하고 있습니다. 아직 공개한 자료가 없습니다.');return;}if(r.error)throw r.error;
      if(!Array.isArray(r.data?.records))throw Error('invalid response');parent.replaceChildren();for(const row of r.data.records){const article=node('article',undefined,'content-record printable');article.append(node('h3',row.title),node('p',row.body));if(row.updated_at)article.append(node('p','자료 확인: '+row.updated_at.slice(0,10),'source-note'));source(article,row.source_url,'자료 출처');parent.append(article);}if(!parent.children.length)empty(parent,'선택한 항목의 공개 자료가 아직 없습니다.');print.hidden=kind!=='coaching'||!r.data.records.length;
    }catch{if(token===contentToken)empty(parent,'콘텐츠를 불러오지 못했습니다. 다시 시도해 주세요.');}
  }
  cf.onsubmit=e=>{e.preventDefault();loadContent();};
  const materials=$('materials');materials.append(node('p','공개 승인을 받은 자료만 표시합니다. 저작권과 공식 출처를 확인해 이용하세요.'));const materialRows=resultBox(materials,'materialResults');const reload=node('button','자료 다시 조회');reload.onclick=()=>loadContent('materials');materials.append(reload);
  const brief=$('briefings');const bf=node('form',undefined,'filters');const bq=field(bf,'briefingSearch','대학·내용 검색','search');const by=field(bf,'briefingYear','학년도 키워드 검색','text',[['','전체 학년도'],['2028','2028학년도'],['2027','2027학년도']]);bf.append(node('button','브리핑 검색'));brief.insertBefore(bf,$('brief'));const bm=node('button','이전 브리핑 더보기');brief.append(bm);let briefOffset=0,briefRows=[],briefToken=0;
  function renderBriefings(){const parent=$('brief');parent.replaceChildren();for(const row of briefRows.filter(x=>(!bq.value||`${x.title} ${x.body}`.includes(bq.value))&&(!by.value||`${x.title} ${x.body}`.includes(by.value)))){const d=node('details',undefined,'content-record');d.append(node('summary',row.title+' · '+row.week_start),node('p',row.body));for(const link of Array.isArray(row.source_links)?row.source_links:[])source(d,typeof link==='string'?link:link.url);parent.append(d);}if(!parent.children.length)empty(parent,'조건에 맞는 게시된 브리핑이 없습니다.');}
  async function loadBriefings(append=false){const token=++briefToken;bm.disabled=true;if(!append){briefOffset=0;briefRows=[];}try{const r=await db.from('edu_briefings').select('title,body,week_start,source_links').eq('published',true).order('week_start',{ascending:false}).range(briefOffset,briefOffset+19);if(token!==briefToken)return;if(r.error)throw r.error;briefRows.push(...r.data);briefOffset+=20;renderBriefings();bm.hidden=r.data.length<20;}catch{if(token===briefToken)empty($('brief'),'브리핑을 불러오지 못했습니다. 다시 검색해 주세요.');}finally{bm.disabled=false;}}
  bf.onsubmit=e=>{e.preventDefault();loadBriefings();};bm.onclick=()=>loadBriefings(true);
  const calendar=$('calendar');const controls=node('div',undefined,'calendar-controls');const monthLabel=node('label','월간 달력 ');const month=node('input');month.type='month';month.id='calendarMonth';month.value=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}).slice(0,7);monthLabel.append(month);controls.append(monthLabel);calendar.append(controls);const grid=node('div',undefined,'calendar-grid');grid.setAttribute('aria-label','월간 입시 달력');calendar.append(grid);const list=resultBox(calendar,'monthEvents');
  function renderMonth(){const value=month.value;if(!/^\d{4}-\d{2}$/.test(value))return;const[y,m]=value.split('-').map(Number);if(y<2020||y>2100)return;grid.replaceChildren();for(const day of ['일','월','화','수','목','금','토'])grid.append(node('strong',day));const known=$('calendarYear').value==='2028'?[['2027-11-18','수능'],['2027-12-10','성적통지']]:[];for(let i=0;i<new Date(y,m-1,1).getDay();i++)grid.append(node('div'));const events=[];for(let d=1;d<=new Date(y,m,0).getDate();d++){const date=`${value}-${String(d).padStart(2,'0')}`,event=known.find(x=>x[0]===date);const cell=node('div',String(d),'calendar-day'+(event?' has-event':''));if(event){cell.append(node('small',event[1]));events.push(event.join(' · '));}grid.append(cell);}list.textContent=events.length?events.join('\n'):'이 달에 등록된 확정 일정이 없습니다. 대학별 일정 API 연결 전이며, 미확정 일정은 표시하지 않습니다.';}
  month.onchange=renderMonth;$('calendarYear').addEventListener('change',renderMonth);renderMonth();
  document.addEventListener('edu:screen',e=>{if(loaded.has(e.detail))return;loaded.add(e.detail);if(e.detail==='admissions')search();if(e.detail==='universities')loadFavorites();if(e.detail==='coaching')loadContent();if(e.detail==='materials')loadContent('materials');if(e.detail==='briefings')loadBriefings();});
  function setUser(next){if(next?.id===user?.id)return;user=next;++epoch;++favoriteToken;favoriteStatus.textContent='';favForm.reset();window.EduDrafts?.saved(favForm);loadFavorites();}
  let authSequence=0;document.addEventListener('edu:auth',e=>{++authSequence;setUser(e.detail);});
const initialAuth=authSequence;
  import('./release-plans.js?v=release1').then(({setupPlans})=>setupPlans(db,goals)).catch(()=>{});
  db.auth.getUser().then(r=>{if(initialAuth===authSequence)setUser(r.data?.user||null);}).catch(()=>{});
  loadFavorites();window.EduShell.refresh();
}
