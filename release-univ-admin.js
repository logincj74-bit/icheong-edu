import {node,field,resultBox,empty,safeSource,unavailable} from './release-data.js?v=notice18';

// 학교 단위 입시 변경사항 관리(원장 전용). 삭제 없이 공개 ↔ 비공개 전환으로만 되돌린다.
export function setupUniversityChangesAdmin(db,parent){
 const section=node('div');section.className='univ-change-admin';
 section.append(node('h3','대학별 변경사항 관리'),node('p','대학 전체에 적용되는 전년도 대비 변경사항을 등록합니다. 새로 등록한 항목은 비공개로 저장되며, 확인 후 공개하세요. 원문에 없는 값은 비워 두세요.','source-note'));
 const controls=node('div',undefined,'filters');
 const year=field(controls,'univChangeYear','학년도','number');year.value='2028';year.min='2025';year.max='2100';
 const univ=field(controls,'univChangeUniversity','대학',undefined,[['','전체 대학']]);
 section.append(controls);
 const reload=node('button','변경사항 조회'),create=node('button','새 변경사항 등록');reload.type=create.type='button';create.disabled=true;section.append(reload,create);
 const status=resultBox(section,'univChangeStatus'),list=resultBox(section,'univChangeList');
 const form=node('form');form.id='univChangeForm';form.hidden=true;
 const heading=node('h4','변경사항 등록'),fields=node('div'),formStatus=node('p','','source-note');
 const save=node('button','비공개로 저장'),cancel=node('button','취소');cancel.type='button';cancel.className='alt';
 form.append(heading,fields,formStatus,save,cancel);section.append(form);
 parent.append(section);

 let owner=null,epoch=0,busy=false,editing=null,universities=[],sources=[],records=[];
 const errorText=e=>unavailable(e)?'이 관리 기능은 서버 적용 준비 중입니다.':e?.code==='42501'?'원장 계정만 사용할 수 있습니다.':e?.message==='source_mismatch'?'같은 대학·같은 학년도의 공식 출처만 연결할 수 있습니다.':e?.message==='university_not_found'?'대학을 선택해 주세요.':e?.message==='source_not_found'?'공식 출처를 선택해 주세요.':e?.code==='23514'?'입력 값을 확인해 주세요. 변경 전·후 중 하나는 반드시 입력해야 합니다.':'처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';

 async function loadUniversities(){
  const out=[];let offset=0,more=true;
  while(more&&offset<2000){const r=await db.rpc('edu_admin_list_admissions',{p_kind:'university',p_filter:{},p_limit:20,p_offset:offset});if(r.error)throw r.error;out.push(...r.data.records);more=r.data.has_more;offset+=20;}
  return out.sort((a,b)=>a.name.localeCompare(b.name,'ko'));
 }
 function fillUniversities(){
  const current=univ.value;univ.replaceChildren(new Option('전체 대학',''));
  for(const u of universities)univ.add(new Option(u.name,u.id));univ.value=current;
 }
 async function load(){
  const version=++epoch;create.disabled=true;list.replaceChildren();
  if(!owner){status.textContent='원장 계정으로 로그인해 주세요.';return;}
  status.textContent='불러오는 중…';
  try{
   const role=await db.rpc('edu_admin_context');if(version!==epoch)return;
   if(role.error||role.data?.is_admin!==true)throw {code:'42501'};
   if(!universities.length){universities=await loadUniversities();if(version!==epoch)return;fillUniversities();}
   const r=await db.rpc('edu_admin_list_university_changes',{p_year:Number(year.value)||2028,p_university_id:univ.value||null});
   if(version!==epoch)return;if(r.error)throw r.error;
   records=r.data.records||[];sources=r.data.sources||[];create.disabled=false;
   status.textContent=records.length?`${records.length}건 (공개 ${records.filter(x=>x.state==='published').length}건)`:'등록된 변경사항이 없습니다.';
   if(!records.length){empty(list,'등록된 변경사항이 없습니다.');return;}
   for(const c of records){
    const a=node('article',undefined,'content-record');
    a.append(node('h4',`${c.university} · ${c.category} · ${c.field}`),
     node('p',(c.state==='published'?'공개 중':'비공개')+(c.scope?` · 대상 ${c.scope}`:''),'source-note'),
     node('p',`변경 전: ${c.before_value??'원문 표기 없음'}`),node('p',`변경 후: ${c.after_value??'원문 표기 없음'}`),
     node('p',`출처: ${c.source_title||''}${c.source_page?` · ${c.source_page}쪽`:''}`,'source-note'));
    const edit=node('button','수정');edit.type='button';edit.onclick=()=>open(c);
    const toggle=node('button',c.state==='published'?'비공개로 전환':'공개');toggle.type='button';toggle.className='alt';
    toggle.onclick=()=>{const next=c.state==='published'?'draft':'published';if(confirm(next==='published'?'이 변경사항을 공개할까요? 비로그인 방문자도 볼 수 있습니다.':'이 변경사항을 학생 화면에서 숨길까요? 자료는 지워지지 않습니다.'))setState(c,next);};
    a.append(edit,toggle);list.append(a);
   }
  }catch(e){if(version===epoch){create.disabled=true;status.textContent=errorText(e);}}
 }
 function input(name,label,type='text',options,required=false){
  let el;
  if(type==='textarea'){const l=node('label',label);el=node('textarea');el.rows=3;el.name=name;l.append(el);fields.append(l);}
  else{el=field(fields,'univChange-'+name,label,type,options);el.name=name;}
  el.required=required;return el;
 }
 function sourceOptions(uid){
  const name=universities.find(u=>u.id===uid)?.name;
  return [['','공식 출처 선택'],...sources.filter(s=>!name||s.university===name).map(s=>[s.id,`${s.university||''} · ${s.title}${s.announced_on?` (${s.announced_on})`:''}`])];
 }
 function open(c=null){
  if(busy)return;editing=c;fields.replaceChildren();formStatus.textContent='';
  heading.textContent=c?'변경사항 수정':'변경사항 등록';save.textContent=c?'저장':'비공개로 저장';
  const u=input('university_id','대학','text',[['','대학 선택'],...universities.map(x=>[x.id,x.name])],true);
  input('category','변경 구분 (예: 전형방법, 수능최저, 모집단위)','text',undefined,true);
  input('field','변경 항목','text',undefined,true);
  input('scope','적용 대상 (예: 정시 전 모집단위)');
  input('before_value','변경 전 (원문에 없으면 비움)','textarea');
  input('after_value','변경 후','textarea');
  const s=input('source_id','공식 출처','text',sourceOptions(c?.university_id||univ.value),true);
  input('source_page','원문 쪽 (예: 4 또는 4-5)');
  input('announced_on','발표일','date');
  input('note','안내 메모 (학생 화면에 표시)','textarea');
  input('sort_order','표시 순서','number');
  const v=c||{university_id:univ.value};
  for(const el of form.elements){if(el.name&&v[el.name]!=null)el.value=v[el.name];}
  u.onchange=()=>{const keep=s.value;s.replaceChildren();for(const[val,t]of sourceOptions(u.value))s.add(new Option(t,val));s.value=keep;};
  form.hidden=false;u.focus();
 }
 async function setState(c,next){
  if(busy)return;busy=true;
  try{const r=await db.rpc('edu_admin_set_university_change_state',{p_id:c.id,p_state:next});if(r.error)throw r.error;await load();status.textContent=next==='published'?'공개했습니다.':'비공개로 전환했습니다.';}
  catch(e){status.textContent=errorText(e);}finally{busy=false;}
 }
 form.onsubmit=async e=>{
  e.preventDefault();if(busy||!form.reportValidity())return;
  const p={admission_year:Number(year.value)||2028};
  for(const el of form.elements){if(!el.name)continue;const val=el.value.trim();p[el.name]=val===''?null:el.type==='number'?Number(val):val;}
  if(!p.before_value&&!p.after_value){formStatus.textContent='변경 전·후 중 하나는 입력해 주세요.';return;}
  if(p.source_page&&!/^[0-9]+(\s*[-~,]\s*[0-9]+)*$/.test(p.source_page)){formStatus.textContent='원문 쪽 번호를 4, 4-5 또는 4,7 형식으로 입력해 주세요.';return;}
  const src=sources.find(s=>s.id===p.source_id);if(src&&!safeSource(src.source_url)){formStatus.textContent='출처 주소가 올바르지 않습니다.';return;}
  p.state=editing?editing.state:'draft';
  busy=true;save.disabled=true;
  try{const r=await db.rpc('edu_admin_save_university_change',{p_id:editing?.id??null,p_payload:p});if(r.error)throw r.error;form.hidden=true;editing=null;busy=false;await load();status.textContent='저장했습니다. 비공개 항목은 확인 후 공개하세요.';}
  catch(err){formStatus.textContent=errorText(err);}finally{busy=false;save.disabled=false;}
 };
 cancel.onclick=()=>{form.hidden=true;editing=null;};
 create.onclick=()=>open();reload.onclick=()=>load();year.onchange=univ.onchange=()=>{if(owner)load();};
 function auth(user){++epoch;owner=user?.id||null;universities=[];records=[];form.hidden=true;list.replaceChildren();status.textContent='';create.disabled=true;}
 let seq=0;document.addEventListener('edu:auth',e=>{++seq;auth(e.detail);});const initial=seq;db.auth.getUser().then(r=>{if(initial===seq)auth(r.data?.user);}).catch(()=>{});
}
