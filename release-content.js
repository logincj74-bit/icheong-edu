import {setupMaterials} from './release-materials.js?v=cmp111';
import {setupCalendar} from './release-calendar.js?v=cmp111';
import {setupHome} from './release-home.js?v=home42';
import {setupCoaching} from './mbti-reader.js?v=cmp111';
import {$,node,field,resultBox,empty,setupAdmissions} from './release-data.js?v=cmp111';
import {setupBriefings} from './release-briefings.js?v=cmp111';
export {safeSource} from './release-data.js?v=cmp111';
export function setupReleaseContent(db){
  document.querySelectorAll('.initial-content-state').forEach(e=>e.remove());
  let user=null,epoch=0;const loaded=new Set();
  const homeToday=setupHome(db);
  import('./release-profile.js?v=cmp111').then(({setupProfile})=>setupProfile(db)).catch(()=>{});
  import('./release-contact.js?v=cmp111').then(({setupContact})=>setupContact(db)).catch(()=>{});
  const {query,year,search}=setupAdmissions(db,{favorite:saveFavorite,department:saveDepartment,goal:(...a)=>saveGoal(...a)});
  const goals=$('universities');goals.append(node('p','관심 대학과 학과·희망 전형·지원 계획을 계정에 저장할 수 있습니다. 입시정보 검색 결과에서 \'대학 저장\'·\'전형 저장\'·\'학과 저장\'을 누르면 여기에 모입니다. 합격 확률은 제공하지 않습니다.'));
  const favForm=node('form');favForm.id='favoriteForm';const uni=field(favForm,'favoriteUniversity','관심 대학명');uni.required=true;uni.maxLength=100;
  const favYear=field(favForm,'favoriteYear','지원 학년도','number');favYear.min=2027;favYear.max=2100;favYear.defaultValue='2028';favYear.required=true;
  favForm.append(node('button','관심 대학 저장'));goals.append(favForm);const favoriteStatus=resultBox(goals,'favoriteStatus'),favoriteRows=resultBox(goals,'favoriteRows');
const scoreLink=node('a','현재 성적과 과목별 목표 비교 →');scoreLink.href='#analysis';goals.append(scoreLink);
  let favoriteToken=0;
  async function loadFavorites(){const version=++favoriteToken,owner=user?.id;favoriteRows.replaceChildren();favForm.hidden=!owner;if(!owner){empty(favoriteRows,'로그인하면 관심 대학을 저장할 수 있습니다.');return;}try{const r=await db.from('edu_favorites').select('id,university,admission_year,unit,round,program_name').eq('user_id',owner).order('admission_year',{ascending:false});if(version!==favoriteToken||owner!==user?.id)return;if(r.error){empty(favoriteRows,'관심 대학을 불러오지 못했습니다.');return;}if(!r.data.length)empty(favoriteRows,'아직 저장한 관심 대학·관심 전형이 없습니다.');let group='';for(const row of [...r.data.filter(x=>!x.program_name),...r.data.filter(x=>x.program_name)]){const kind=row.program_name?'관심 전형':'관심 대학';if(kind!==group){group=kind;favoriteRows.append(node('h3',kind,'favorite-group'));}const item=node('article',undefined,'content-record');item.append(node('h3',row.university),node('p',[row.admission_year+'학년도',row.round==='susi'?'수시':row.round==='jeongsi'?'정시':'',row.unit||''].filter(Boolean).join(' · ')));if(row.program_name){const p=node('p',undefined,'program-name');p.append(node('span','전형명','program-name-label'),node('strong',row.program_name,'program-name-value'));item.append(p);}const a=node('a','입시정보 조회');a.href='#admissions';a.onclick=()=>{query.value=row.university;year.value=row.admission_year;search();};const remove=node('button',row.program_name?'관심 전형 삭제':'관심 대학 삭제');remove.type='button';remove.onclick=async()=>{if(!confirm(row.program_name?'이 관심 전형을 삭제할까요?':'이 관심 대학을 삭제할까요?'))return;const current=user?.id;if(!current)return;remove.disabled=true;const r=await db.from('edu_favorites').delete().eq('id',row.id).eq('user_id',current);if(current!==user?.id)return;if(r.error){favoriteStatus.textContent='삭제하지 못했습니다.';remove.disabled=false;}else loadFavorites();};item.append(a,remove);favoriteRows.append(item);}}catch{if(version===favoriteToken&&owner===user?.id)empty(favoriteRows,'관심 대학을 불러오지 못했습니다. 연결 상태를 확인해 주세요.');}}
  // Returns 'saved' or 'failed', or nothing when sign-in is needed.
  async function saveFavorite(entry,button){const owner=user?.id,version=epoch;if(!owner){favoriteStatus.textContent='로그인한 뒤 관심 대학을 저장하세요.';window.EduShell.go('my-page');return;}button.disabled=true;const program=entry.program_id?{program_id:entry.program_id,program_key:entry.program_id,unit:entry.unit||null,round:['susi','jeongsi'].includes(entry.round)?entry.round:null,program_name:entry.program_name||null}:{program_key:''};try{const r=await db.from('edu_favorites').upsert({user_id:owner,university:String(entry.university).trim(),admission_year:Number(entry.admission_year),...program},{onConflict:'user_id,university,admission_year,program_key'});if(version!==epoch)return;const label=entry.program_id?'관심 전형':'관심 대학';favoriteStatus.textContent=r.error?label+'을 저장하지 못했습니다.':label+'을 저장했습니다.';if(!r.error){window.EduDrafts?.saved(favForm);loadFavorites();}return r.error?'failed':'saved';}catch{if(version===epoch)favoriteStatus.textContent='저장하지 못했습니다. 입력은 유지됩니다. 연결을 확인해 주세요.';return 'failed';}finally{button.disabled=false;}}
  // 관심 학과: stored in the 목표 학과·지원 계획 table without a priority, so it can later be ranked there.
  async function saveDepartment(entry,button){const owner=user?.id,version=epoch;if(!owner){favoriteStatus.textContent='로그인한 뒤 관심 학과를 저장하세요.';window.EduShell.go('my-page');return;}button.disabled=true;try{const r=await db.from('edu_target_universities').insert({university:String(entry.university).trim(),university_id:entry.university_id,department:entry.department,admission_year:Number(entry.admission_year),priority:null,program_type:null}).select('id').maybeSingle();if(version!==epoch)return;if(r.error)return r.error.code==='23505'?'exists':'failed';document.dispatchEvent(new CustomEvent('edu:plans-changed'));return 'saved';}catch{return 'failed';}finally{button.disabled=false;}}
  // 내 목표 한 곳에 저장: 대학만 또는 대학+학과. 이미 있으면 'exists'.
  async function saveGoal(entry,button){const owner=user?.id,version=epoch;if(!owner){window.EduShell.go('my-page');return;}if(button)button.disabled=true;
    try{const uni=String(entry.university).trim(),dep=entry.department?String(entry.department).trim():null,yr=Number(entry.admission_year)||2028;
      let q=db.from('edu_target_universities').select('id').eq('user_id',owner).eq('university',uni).eq('admission_year',yr);q=dep?q.eq('department',dep):q.is('department',null);
      const ex=await q.limit(1);if(version!==epoch)return;if(!ex.error&&ex.data?.length)return 'exists';
      const r=await db.from('edu_target_universities').insert({university:uni,university_id:entry.university_id||null,department:dep,admission_year:yr,priority:null,program_type:null}).select('id').maybeSingle();if(version!==epoch)return;
      if(r.error)return r.error.code==='23505'?'exists':'failed';document.dispatchEvent(new CustomEvent('edu:plans-changed'));return 'saved';}catch{return 'failed';}finally{if(button)button.disabled=false;}}
  favForm.onsubmit=e=>{e.preventDefault();if(favForm.reportValidity())saveFavorite({university:uni.value,admission_year:favYear.value},favForm.querySelector('button'));};
  setupCalendar(db);
  const loadBriefings=setupBriefings(db),coaching=setupCoaching(db);
  setupMaterials(db,$('materials'));
  document.addEventListener('edu:screen',e=>{if(loaded.has(e.detail))return;loaded.add(e.detail);if(e.detail==='admissions')search();if(e.detail==='universities')loadFavorites();if(e.detail==='coaching')coaching.load();if(e.detail==='briefings')loadBriefings();});
  function setUser(next){if(next?.id===user?.id)return;user=next;homeToday.setUser(next);loadBriefings.setUser?.(next);++epoch;++favoriteToken;favoriteStatus.textContent='';favForm.reset();window.EduDrafts?.saved(favForm);loadFavorites();coaching.setUser(next);loaded.delete('coaching');if(location.hash==='#coaching')coaching.load();}
  let authSequence=0;document.addEventListener('edu:auth',e=>{++authSequence;setUser(e.detail);});const initialAuth=authSequence;
  import('./release-compass.js?v=compass73').then(({setupCompass})=>setupCompass(db,$('compass'),$('adminPanel'))).catch(()=>{});
  import('./release-management.js?v=cmp111').then(({setupManagement})=>setupManagement(db,$('adminPanel'))).catch(()=>{});
  import('./release-admin.js?v=cmp111').then(({setupReleaseAdmin})=>setupReleaseAdmin(db,$('adminPanel'))).catch(()=>{});
  import('./release-access.js?v=cmp111').then(({setupAccessAdmin})=>setupAccessAdmin(db,$('adminPanel'))).catch(()=>{});
  import('./release-members.js?v=cmp111').then(({setupMembersAdmin})=>setupMembersAdmin(db,$('adminPanel'))).catch(()=>{});
  import('./release-univ-admin.js?v=cmp111').then(({setupUniversityChangesAdmin})=>setupUniversityChangesAdmin(db,$('adminPanel'))).catch(()=>{});
  import('./release-plans.js?v=cmp111').then(({setupPlans})=>{setupPlans(db,goals);return import('./release-goals.js?v=cmp111');}).then(({setupGoals})=>setupGoals(db,goals)).catch(()=>{});
  document.addEventListener('edu:favorites-changed',()=>loadFavorites());
  db.auth.getUser().then(r=>{if(initialAuth===authSequence)setUser(r.data?.user||null);}).catch(()=>{});
  loadFavorites();window.EduShell.refresh();
}
