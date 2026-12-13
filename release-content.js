import {setupCalendar} from './release-calendar.js?v=release1';
import {$,node,field,resultBox,empty,setupAdmissions,setupBriefings,setupCoaching} from './release-data.js?v=release1';
export {safeSource} from './release-data.js?v=release1';
export function setupReleaseContent(db){
  document.querySelectorAll('.initial-content-state').forEach(e=>e.remove());
  let user=null,epoch=0;const loaded=new Set();
  const {query,year,search}=setupAdmissions(db,saveFavorite);
  const goals=$('universities');goals.append(node('p','관심 대학은 계정에 저장됩니다. 학과·희망 전형·지원 계획은 서버 연결 완료 후 저장할 수 있습니다. 합격 확률은 제공하지 않습니다.'));
  const favForm=node('form');favForm.id='favoriteForm';const uni=field(favForm,'favoriteUniversity','관심 대학명');uni.required=true;uni.maxLength=100;
  const favYear=field(favForm,'favoriteYear','지원 학년도','number');favYear.min=2027;favYear.max=2100;favYear.value=2028;favYear.required=true;
  favForm.append(node('button','관심 대학 저장'));goals.append(favForm);const favoriteStatus=resultBox(goals,'favoriteStatus'),favoriteRows=resultBox(goals,'favoriteRows');
const scoreLink=node('a','현재 성적과 과목별 목표 비교 →');scoreLink.href='#analysis';goals.append(scoreLink);
  let favoriteToken=0;
  async function loadFavorites(){const version=++favoriteToken,owner=user?.id;favoriteRows.replaceChildren();favForm.hidden=!owner;if(!owner){empty(favoriteRows,'로그인하면 관심 대학을 저장할 수 있습니다.');return;}try{const r=await db.from('edu_favorites').select('id,university,admission_year').eq('user_id',owner).order('admission_year',{ascending:false});if(version!==favoriteToken||owner!==user?.id)return;if(r.error){empty(favoriteRows,'관심 대학을 불러오지 못했습니다.');return;}if(!r.data.length)empty(favoriteRows,'아직 저장한 관심 대학이 없습니다.');for(const row of r.data){const item=node('article',undefined,'content-record');item.append(node('h3',row.university),node('p',row.admission_year+'학년도'));const a=node('a','입시정보 조회');a.href='#admissions';a.onclick=()=>{query.value=row.university;year.value=row.admission_year;search();};const remove=node('button','관심 대학 삭제');remove.type='button';remove.onclick=async()=>{if(!confirm('이 관심 대학을 삭제할까요?'))return;const current=user?.id;if(!current)return;remove.disabled=true;const r=await db.from('edu_favorites').delete().eq('id',row.id).eq('user_id',current);if(current!==user?.id)return;if(r.error){favoriteStatus.textContent='삭제하지 못했습니다.';remove.disabled=false;}else loadFavorites();};item.append(a,remove);favoriteRows.append(item);}}catch{if(version===favoriteToken&&owner===user?.id)empty(favoriteRows,'관심 대학을 불러오지 못했습니다. 연결 상태를 확인해 주세요.');}}
  async function saveFavorite(university,admission_year,button){const owner=user?.id,version=epoch;if(!owner){favoriteStatus.textContent='로그인한 뒤 관심 대학을 저장하세요.';window.EduShell.go('my-page');return;}button.disabled=true;try{const r=await db.from('edu_favorites').upsert({user_id:owner,university:university.trim(),admission_year:Number(admission_year)},{onConflict:'user_id,university,admission_year'});if(version!==epoch)return;favoriteStatus.textContent=r.error?'관심 대학을 저장하지 못했습니다.':'관심 대학을 저장했습니다.';if(!r.error){window.EduDrafts?.saved(favForm);loadFavorites();}}catch{if(version===epoch)favoriteStatus.textContent='저장하지 못했습니다. 입력은 유지됩니다. 연결을 확인해 주세요.';}finally{button.disabled=false;}}
  favForm.onsubmit=e=>{e.preventDefault();if(favForm.reportValidity())saveFavorite(uni.value,favYear.value,favForm.querySelector('button'));};
  setupCalendar(db);
  const loadBriefings=setupBriefings(db),coaching=setupCoaching(db);
  const materials=$('materials');materials.append(node('p','검증된 학습자료의 공개 목록은 아직 연동되지 않았습니다. 학습코칭의 과목별 학습전략은 공개된 유형 자료에서 확인할 수 있습니다.','empty-state'));const resourceLink=node('a','과목별 학습전략 열기');resourceLink.href='#coaching';resourceLink.onclick=()=>{$('coachingCategory').value='subjects';coaching.load();};materials.append(resourceLink);
  document.addEventListener('edu:screen',e=>{if(loaded.has(e.detail))return;loaded.add(e.detail);if(e.detail==='admissions')search();if(e.detail==='universities')loadFavorites();if(e.detail==='coaching')coaching.load();if(e.detail==='briefings')loadBriefings();});
  function setUser(next){if(next?.id===user?.id)return;user=next;++epoch;++favoriteToken;favoriteStatus.textContent='';favForm.reset();window.EduDrafts?.saved(favForm);loadFavorites();coaching.clear();loaded.delete('coaching');if(location.hash==='#coaching')coaching.load();}
  let authSequence=0;document.addEventListener('edu:auth',e=>{++authSequence;setUser(e.detail);});const initialAuth=authSequence;
  import('./release-admin.js?v=release1').then(({setupReleaseAdmin})=>setupReleaseAdmin(db,$('adminPanel'))).catch(()=>{});
  import('./release-plans.js?v=release1').then(({setupPlans})=>setupPlans(db,goals)).catch(()=>{});
  db.auth.getUser().then(r=>{if(initialAuth===authSequence)setUser(r.data?.user||null);}).catch(()=>{});
  loadFavorites();window.EduShell.refresh();
}
