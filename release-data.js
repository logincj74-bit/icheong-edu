import { methodLines, minimumLines } from './program-card.js?v=cmp103';
import { campusLabels, cutFacts, gradeTexts, sortResults } from './result-view.js?v=cmp103';
import { branchOf, exactUniversity, groupSchools, matchesAlso, matchingUniversities, parseField, splitProgram, splitWords, unitTotal } from './school-search.js?v=cmp103';
export const $=id=>document.getElementById(id);
export const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
export function safeSource(value){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null;}catch{return null;}}
export function source(parent,url,label='공식 출처 열기'){const href=safeSource(url);if(!href)return;const a=node('a',label);a.href=href;a.target='_blank';a.rel='noopener noreferrer';parent.append(a);}
export function field(form,id,label,type='text',options){const l=node('label',label);const e=document.createElement(options?'select':'input');e.id=id;e.name=id;if(options)for(const[value,text]of options)e.add(new Option(text,value));else e.type=type;if(type==='search'&&!options){e.setAttribute('enterkeyhint','search');l.append(searchBox(e));}else l.append(e);form.append(l);return e;}
// A magnifier button inside every search box: it runs the same search as pressing Enter.
const magnifier='<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M15.5 15.5 21 21" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
export function searchButton(text){const b=node('button',undefined,'search-submit');const icon=document.createElement('span');icon.className='search-submit-icon';icon.innerHTML=magnifier;b.append(icon,node('span',text));return b;}
function searchBox(input){const box=node('span',undefined,'search-field'),b=node('button',undefined,'search-icon-button');b.type='button';b.setAttribute('aria-label','검색');b.title='검색';b.innerHTML=magnifier;b.onclick=()=>{const form=input.form;if(form){if(form.reportValidity())form.requestSubmit();}else input.dispatchEvent(new Event('search'));};box.append(input,b);return box;}
export function resultBox(parent,id){const e=node('div');e.id=id;e.setAttribute('aria-live','polite');parent.append(e);return e;}
export function empty(parent,text){parent.replaceChildren(node('p',text,'empty-state'));}
export const unavailable=error=>['PGRST202','42883','42P01','PGRST205'].includes(error?.code);
// 등록된 지역 말고 다른 지역에도 캠퍼스가 있는 대학: 그 지역으로 찾아도 대학 목록에 나온다.
export const OTHER_CAMPUS={'가톨릭대학교':['서울'],'홍익대학교':['서울'],'경기대학교':['서울'],'건국대학교':['충북'],'고려대학교':['세종'],'연세대학교':['강원'],'한양대학교':['경기'],'경희대학교':['경기'],'중앙대학교':['경기'],'한국외국어대학교':['경기'],'명지대학교':['경기'],'성균관대학교':['경기'],'단국대학교':['충남'],'상명대학교':['충남'],'경북대학교':['경북'],'전남대학교':['전남'],'우석대학교':['충북']};
export const inRegion=(u,region)=>!region||(u.region||'').includes(region)||(OTHER_CAMPUS[u.name]||[]).includes(region);
export const programTypes=[['','전체 전형'],['school_record','학생부교과'],['comprehensive','학생부종합'],['essay','논술'],['practical','실기'],['special','특별'],['csat','정시 수능'],['other','기타']];

export const admissionReviewLabels = {
 verified: '검증 완료',
 unconfirmed: '미확인',
 source_conflict: '원문 불일치',
 needs_university: '대학 확인 필요',
 correction_confirmed: '정정 발표 확인',
 change_applied: '변경 자료 반영'
};
export const sourceRelationLabels = {
 unconfirmed: '관계 미확인',
 correction: '정정본',
 replacement: '대체 문서',
 separate: '별도 문서'
};

export function setupAdmissions(db,savers){
 const parent=$('admissions'),form=node('form',undefined,'filters');form.id='admissionFilters';
 const query=field(form,'universitySearch','대학명 검색','search');query.maxLength=100;query.placeholder='예: 전북대';
 const year=field(form,'admissionYear','학년도','number');year.min=2025;year.max=2100;year.value=2028;
 const region=field(form,'admissionRegion','지역','text',[['','전체 지역'],...['서울','경기','인천','강원','충북','충남','대전','세종','전북','전남','광주','경북','경남','대구','울산','부산','제주'].map(x=>[x,x])]);
 const university=field(form,'admissionUniversity','대학 선택','text',[['','전체 대학']]);
 const period=field(form,'admissionPeriod','모집 시기','text',[['','전체'],['susi','수시'],['jeongsi','정시']]);
 const type=field(form,'admissionType','전형','text',programTypes),dept=field(form,'admissionDepartment','모집단위 · 전형명 검색','search');dept.maxLength=100;dept.placeholder='예: 의예과, 지역인재';
 // 먼저 검색하고, 필요한 경우 상세 조건을 사용한다.
 const top=node('div',undefined,'admission-search-top'),grid=node('div',undefined,'admission-grid');
 // 조건은 수시·정시 버튼과 지역·전형 두 칸뿐이고, 고르면 바로 적용된다. 대학과 계열은 검색창에 쓰면 된다.
 const periods=node('div',undefined,'admission-periods');periods.setAttribute('role','group');periods.setAttribute('aria-label','모집 시기');
 for(const[v,t]of [['','전체'],['susi','수시'],['jeongsi','정시']]){const b=node('button',t);b.type='button';b.dataset.period=v;b.onclick=()=>{period.value=v;search();};periods.append(b);}
 const showPeriod=()=>{for(const b of periods.children)b.setAttribute('aria-pressed',String(b.dataset.period===period.value));};showPeriod();
 const uq=field(form,'admissionQuery','대학·학과·전형 검색','search');uq.maxLength=200;uq.placeholder='예: 의대, 서울대 의대 지균';let uqDirty=false,autoUni=false;uq.oninput=()=>{uqDirty=true;};
 // exactUnit: 학과 고르기에서 고른 원문 이름. pickedBranch: 학교 목록에서 고른 캠퍼스(본교·분교). fromList: 학교 목록으로 돌아갈 수 있는지.
 let exactUnit='',pickedBranch=null,fromList=false,listAll=false;
 function splitQuery(){const w=splitWords(uq.value);university.value='';query.value=w.university;dept.value=w.field;uqDirty=false;exactUnit='';pickedBranch=null;fromList=false;listAll=false;}
 query.closest('label').classList.add('field-hidden');dept.closest('label').classList.add('field-hidden');
 top.append(uq.closest('label'),query.closest('label'),dept.closest('label'));for(const e of [year,university,period]){e.closest('label').classList.add('field-hidden');top.append(e.closest('label'));}for(const e of [region,type])grid.append(e.closest('label'));
 const reset=node('button','처음으로','alt admission-reset');reset.type='button';const actions=node('div',undefined,'admission-actions');actions.append(searchButton('자료 검색'),reset);
 form.replaceChildren(top,actions,periods,grid);
 const hero=node('div',undefined,'admission-hero');hero.append(node('h3','2028학년도 공개 자료 현황'));
 const stats=node('div',undefined,'admission-stats');const stat=(k,t)=>{const c=node('div',undefined,'admission-stat');c.dataset.stat=k;c.append(node('strong','—'),node('span',t));stats.append(c);};
 stat('universities','등록 대학·캠퍼스');stat('programs','등록 전형 자료');stat('changes','대학별 변경사항');stat('last_updated','최근 업데이트');hero.append(stats);
 const quick=node('nav',undefined,'admission-quick');quick.setAttribute('aria-label','입시정보 바로가기');for(const[h,ic,t]of [['#briefings','📰','입시 주간 브리핑'],['#calendar','📅','입시 일정']]){const a=node('a');a.href=h;a.append(node('span',ic,'quick-icon'),node('span',t));quick.append(a);}hero.append(quick);
 let statChanges=null,statUnivChanges=0;
 const links=parent.querySelector(':scope > ul');const reference=node('details',undefined,'admission-reference');reference.append(node('summary','공개 자료 현황과 공식 기관'),hero);if(links)reference.append(links);parent.append(form);const count=node('p',undefined,'admission-count');count.setAttribute('aria-live','polite');count.hidden=true;parent.append(count);
 db.rpc('edu_public_admission_stats',{p_year:2028}).then(r=>{if(r.error||!r.data)return;statChanges=Number(r.data.changes);statUnivChanges=Number(r.data.university_changes)||0;const shown={...r.data,changes:Number.isFinite(r.data.changes)?r.data.changes+statUnivChanges:r.data.changes};for(const k of ['universities','programs','changes'])if(Number.isFinite(shown[k]))stats.querySelector(`[data-stat=${k}] strong`).textContent=shown[k].toLocaleString('ko-KR');if(r.data.last_updated){const d=new Date(r.data.last_updated);if(!isNaN(d))stats.querySelector('[data-stat=last_updated] strong').textContent=`${d.getFullYear()}.${d.getMonth()+1}.${d.getDate()}`;}}).catch(()=>{});
 const output=resultBox(parent,'admissionResults'),more=node('button','입시자료 더보기','admission-more-btn');more.hidden=true;parent.append(more);let offset=0,token=0;
 // 인쇄 · PDF: 지금 조건의 결과를 끝까지 불러온 뒤, 검색 조건 머리말과 함께 저장 버튼 없이 출력한다.
 const tools=node('div',undefined,'admission-print-tools'),printBtn=node('button','인쇄','alt'),pdfBtn=node('button','PDF 저장','alt'),printNote=node('p',undefined,'source-note');printBtn.type=pdfBtn.type='button';printNote.setAttribute('aria-live','polite');tools.hidden=true;tools.append(printBtn,pdfBtn,printNote);parent.append(tools);
 const label=sel=>sel.selectedOptions?.[0]?.textContent||'';
 function conditions(){return [year.value+'학년도',university.value?label(university):region.value?region.value:'',period.value?label(period):'',type.value?label(type):'',dept.value.trim()?'검색어 '+dept.value.trim():(query.value.trim()&&!university.value?'대학명 '+query.value.trim():'')].filter(Boolean).join(' · ')}
 async function loadAll(){let guard=0;while(!more.hidden&&guard++<40){const before=output.children.length;await search(true);if(output.children.length===before)break;}}
 function printable(){const box=node('div');box.append(node('h3','이청 Edu 대학입시정보'),node('p',conditions()+' · 출력일 '+new Date().toLocaleDateString('ko-KR')),node('p','공식 원문 기준 자료입니다. 미확인 수치는 추정하지 않습니다.'));for(const a of output.querySelectorAll('article')){const c=a.cloneNode(true);c.querySelectorAll('.favorite-actions,.favorite-note,button').forEach(e=>e.remove());c.querySelectorAll('details').forEach(d=>d.open=true);box.append(c);}return box;}
 printBtn.onclick=async()=>{printBtn.disabled=pdfBtn.disabled=true;printNote.textContent='결과를 모두 불러오고 있습니다.';try{await loadAll();const box=printable();box.id='admissionPrint';document.getElementById('admissionPrint')?.remove();document.body.append(box);document.body.classList.add('admission-printing');addEventListener('afterprint',()=>{document.body.classList.remove('admission-printing');box.remove();},{once:true});printNote.textContent='';window.print();}finally{printBtn.disabled=pdfBtn.disabled=false;}};
 pdfBtn.onclick=async()=>{printBtn.disabled=pdfBtn.disabled=true;printNote.textContent='결과를 모두 불러오고 있습니다.';try{await loadAll();const blob=coachingPdf(printable()),url=URL.createObjectURL(blob),a=node('a');a.href=url;a.download='이청Edu-입시정보-'+year.value+(dept.value.trim()?'-'+dept.value.replace(/[^가-힣A-Za-z0-9]+/g,''):'')+'.pdf';a.target='_blank';a.rel='noopener';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),120000);printNote.textContent='PDF를 만들었습니다. iPhone에서는 공유 메뉴에서 파일에 저장할 수 있습니다.';}catch{printNote.textContent='PDF를 만들지 못했습니다. 인쇄에서 PDF로 저장을 이용해 주세요.';}finally{printBtn.disabled=pdfBtn.disabled=false;}};
 function guide(records){output.replaceChildren();const box=node('div',undefined,'admission-guide');
  const chips=(title,items)=>{const row=node('div',undefined,'admission-picks');for(const[text,run]of items){const b=node('button',text,'alt');b.type='button';b.onclick=()=>{run();search();};row.append(b);}box.append(node('h4',title),row);};
  const type_=t=>()=>{uq.value=t;uqDirty=true;};
  // 지역을 고르면 그 지역 대학만, 고르기 전에는 학과와 지역만 보여 준다.
  if(region.value)chips(`${region.value} 대학 ${records.length}곳`,records.map(u=>[u.name.replace(/학교$/,'').replace(/학교\(/,'('),type_(u.name)]));
  else{chips('학과로 찾기',['의대','치대','한의대','약대','수의대','간호','교대','경영','컴퓨터','기계','전자','예체능'].map(t=>[t,type_(t)]));
   const order=['전북','서울','경기','인천','강원','충북','충남','대전','세종','전남','광주','경북','경남','대구','울산','부산','제주'];
   chips('지역으로 찾기',order.filter(x=>records.some(u=>inRegion(u,x))).map(x=>[x,()=>{region.value=x;}]));}
  output.append(box);}
 async function universities(){let offset=0,records=[],has=true;while(has&&offset<1000){const r=await db.rpc('edu_public_list_universities',{p_query:'',p_limit:50,p_offset:offset});if(r.error)return {error:r.error};if(!Array.isArray(r.data?.records))throw Error('response');records.push(...r.data.records);has=r.data.has_more;offset+=50;}return {records};}
 // 대학만 고르면 전형이 수백 개라서, 학과를 바로 고르는 칸을 결과 위에 둔다.
 const unitBox=node('div',undefined,'admission-unit-pick');unitBox.hidden=true;output.before(unitBox);
 async function unitPicker(filter,current){unitBox.hidden=true;unitBox.replaceChildren();if(!filter)return;
  try{const rows=await fetchAll(filter);if(current!==token)return;
   const names=[...new Set(rows.map(x=>String(x.unit||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko'));if(rows.length<=20||names.length<2)return;
   const open=u=>{dept.value=exactUnit=u;uqDirty=false;search();};
   const l=node('label',`학과 고르기 (${names.length}개)`),sel=node('select');sel.id='admissionUnitPick';sel.append(new Option('학과를 고르세요',''),...names.map(u=>new Option(u,u)));sel.onchange=()=>{if(sel.value)open(sel.value);};l.append(sel);unitBox.append(l);
   const med=names.filter(u=>/^(의예|의학|의과대학|치의|한의|약학|수의|간호)/.test(u)&&!/제외/.test(u));
   if(med.length){const row=node('div',undefined,'admission-picks');for(const u of med){const b=node('button',u,'alt');b.type='button';b.onclick=()=>open(u);row.append(b);}unitBox.append(row);}
   unitBox.hidden=false;
  }catch{/* 학과 고르기는 도움 기능이라 실패해도 아래 결과는 그대로 쓴다 */}}
 // 학과 전체 모집인원은 대학마다 한 번만 불러온다. 서버에 함수가 없거나 실패하면 그 줄만 빠진다.
 const totalCache=new Map();
 function unitTotals(uid,y){const key=uid+'|'+y;if(!totalCache.has(key)){const job=Promise.resolve(db.rpc('edu_public_unit_totals',{p_year:y,p_university_id:uid})).then(r=>{if(r.error||!Array.isArray(r.data?.records))throw Error('totals');return r.data.records;}).catch(()=>{totalCache.delete(key);return [];});totalCache.set(key,job);}return totalCache.get(key);}
 // 학교 목록에서 고른 캠퍼스의 전형만 20개씩 보여 준다.
 let branchRows=null;
 // 조건이 둘 이상이면('경영 지균') 서버에서 한 조건으로 받아 나머지는 여기서 고른다. 이름이 여럿인 전형('기균')은 이름마다 찾아 합친다.
 async function wordRows(filter,also){const lists=!filter.query&&also.length?await Promise.all(also[0].map(w=>fetchAll({...filter,query:w}))):[await fetchAll(filter)];
  const seen=new Set();return lists.flat().filter(x=>!seen.has(x.id)&&seen.add(x.id)&&matchesAlso(x,also)&&!(filter.track&&/제외/.test(x.unit||'')));}
 async function branchPage(filter,from,also=[]){if(!from||!branchRows)branchRows=(await wordRows(filter,also)).filter(x=>pickedBranch===null||branchOf(x.university,x.campus)===pickedBranch);return {data:{records:branchRows.slice(from,from+20),has_more:branchRows.length>from+20}};}
 const backBox=node('div',undefined,'school-back-box');backBox.hidden=true;output.before(backBox);
 // 분야만 찾으면 해당하는 학교를 가나다순으로 보여 주고, 학교를 누르면 그 학교의 그 분야로 간다.
 async function schoolList(filter,records,name,current,also=[]){
  let r;if(also.length){const found=new Map();for(const x of (await wordRows(filter,also)).filter(x=>!/제외/.test(x.unit||''))){const k=x.university_id+'|'+(x.campus||''),u=records.find(v=>v.id===x.university_id),g=found.get(k)||{university_id:x.university_id,university:x.university,region:u?.region||'',campus:x.campus,programs:0,units:[]};g.programs++;if(!g.units.includes(x.unit))g.units.push(x.unit);found.set(k,g);}r={data:{records:[...found.values()]}};}
  else r=await db.rpc('edu_public_find_schools',{p_filter:filter});if(unavailable(r.error))return false;if(r.error)throw r.error;
  if(!also.length&&!r.data?.records?.length&&/\s/.test(filter.query||'')){r=await db.rpc('edu_public_find_schools',{p_filter:{...filter,query:filter.query.replace(/\s+/g,'')}});if(r.error)throw r.error;if(r.data?.records?.length)dept.value=dept.value.replace(/\s+/g,'');}
  if(current!==token)return true;
  const ids=new Set(records.map(u=>u.id)),schools=groupSchools((r.data?.records||[]).filter(x=>ids.has(x.university_id))).filter(g=>!region.value||(g.branch?g.region===region.value:inRegion({name:g.name,region:g.region},region.value)));
  more.hidden=true;output.replaceChildren();if(!schools.length){empty(output,'찾는 학과나 전형이 있는 학교가 없어요. 다른 말로 찾아 보세요. 예: 의대, 경영, 전북대 의대');return true;}
  const what=dept.value.trim()||name,box=node('div',undefined,'school-list');
  count.hidden=false;count.textContent=`${what?`"${what}" `:''}학교 ${schools.length}곳 · 학교를 누르면 바로 볼 수 있어요`;
  for(const g of schools){const b=node('button',undefined,'school-item');b.type='button';
   const units=g.units.slice(0,2).join(', ')+(g.units.length>2?` 외 ${g.units.length-2}개`:'');
   b.append(node('strong',g.name.replace(/대학교/,'대')+(g.branch?` (${g.branch})`:'')),node('span',`${g.region} · ${units}`),node('small',`전형 ${g.programs}개`));
   b.onclick=()=>{query.value=g.name;university.replaceChildren(new Option(g.name,g.id));university.value=g.id;autoUni=true;pickedBranch=branchSplit(schools,g)?g.branch:null;fromList=!name;uqDirty=false;search().then(()=>parent.querySelector('#admissionFilters').scrollIntoView({block:'start'}));};
   box.append(b);}
  const all=node('button','전형을 한꺼번에 보기 (인쇄용)','alt school-all');all.type='button';all.onclick=()=>{listAll=true;search();};
  output.append(box);if(!region.value&&!name)output.append(all);return true;}
 const branchSplit=(schools,g)=>!!g.branch||schools.some(x=>x.id===g.id&&x.branch);
 async function search(append=false){if(uqDirty){splitQuery();if(autoUni){university.value='';autoUni=false;}}else uq.value=[query.value.trim(),dept.value.trim()].filter(Boolean).join(' ');
  // '수시'·'정시'를 모집단위 칸에 적으면 모집 시기 조건으로 옮긴다(글자 검색으로는 결과가 없기 때문).
  if(!append){const words=dept.value.trim().split(/\s+/).filter(Boolean),rest=[];for(const w of words){if(w==='수시'||w==='정시')period.value=w==='수시'?'susi':'jeongsi';else rest.push(w);}if(rest.length!==words.length)dept.value=rest.join(' ');}
  const current=++token;showPeriod();reset.hidden=!(uq.value.trim()||region.value||university.value||period.value||type.value);more.disabled=true;if(!append){offset=0;unitBox.hidden=true;backBox.hidden=true;tools.hidden=true;count.hidden=true;empty(output,'공식 자료를 확인하고 있습니다.');}
  try{const list0=await universities();if(current!==token)return;
   // '이화여대'·'연대'처럼 줄여 불러도 찾는다. 맞는 대학이 없는 말은 학과·전형 이름으로 찾는다.
   let list=list0;if(!list0.error&&query.value.trim()){const found=matchingUniversities(list0.records,query.value);if(found.length)list={records:found};else{dept.value=[query.value.trim(),dept.value.trim()].filter(Boolean).join(' ');query.value='';}}
   const legacy=unavailable(list.error);if(list.error&&!legacy)throw list.error;
   if(!legacy){const old=university.value;university.replaceChildren(new Option('전체 대학',''),...list.records.filter(u=>inRegion(u,region.value)).map(u=>new Option(u.name,u.id)));if([...university.options].some(o=>o.value===old))university.value=old;}
   if(!legacy){
    if(!university.value&&query.value.trim()){const u=exactUniversity(list.records,query.value);if(u&&[...university.options].some(o=>o.value===u.id)){university.value=u.id;autoUni=true;}}
    // 아무 조건 없이 열면 전체 목록(가나다순) 대신 대학·계열 선택 안내를 보여 준다.
    if(!append&&!university.value&&!query.value.trim()&&!dept.value.trim()&&!period.value&&!type.value){guide(list.records.filter(u=>inRegion(u,region.value)));more.hidden=true;return;}}
   let r;if(legacy){if(region.value||period.value||type.value||dept.value){empty(output,'상세 입시 검색은 서버 적용 준비 중입니다. 대학명·학년도로 기존 공식 출처를 확인할 수 있습니다.');more.hidden=true;return;}r=await db.from('edu_admission_sources').select('id,university,admission_year,title,source_url,announced_on,verified_at').eq('published',true).eq('admission_year',Number(year.value)).order('announced_on',{ascending:false}).range(offset,offset+19);}
   else{const filter={admission_year:Number(year.value)};
    if(university.value)filter.university_id=university.value;if(period.value)filter.round=period.value;if(type.value)filter.program_type=type.value;const typed=dept.value.trim(),want=typed&&typed===exactUnit?{track:null,text:typed}:parseField(typed),text=want.text;const also=want.also||[];if(want.track)filter.track=want.track;if(want.type&&!type.value)filter.program_type=want.type;if(text)filter.query=text;
    if(!append){
     unitPicker(university.value&&!typed?{admission_year:filter.admission_year,university_id:filter.university_id}:null,current);
     // 학교를 정하지 않았으면 전형을 늘어놓지 않고 해당하는 학교부터 보여 준다.
     if(!university.value&&!listAll&&await schoolList(filter,list.records,query.value.trim(),current,also))return;
     if(current!==token)return;
     if(!university.value&&query.value.trim()&&!filter.query)filter.query=query.value.trim();
     if(fromList){const b=node('button','← 학교 목록으로','alt school-back');b.type='button';b.onclick=()=>{university.value='';query.value='';autoUni=false;pickedBranch=null;fromList=false;exactUnit='';search();};backBox.replaceChildren(b);backBox.hidden=false;}
    }
    r=also.length||pickedBranch!==null&&university.value?await branchPage(filter,offset,also):await db.rpc('edu_public_list_programs',{p_filter:filter,p_limit:20,p_offset:offset});
    // '의예과·간호학과 제외 …'는 그 계열을 뽑는 모집이 아니다.
    if(filter.track&&Array.isArray(r.data?.records))r={data:{...r.data,records:r.data.records.filter(x=>!/제외/.test(x.unit||''))}};}
   if(current!==token)return;if(r.error)throw r.error;const records=legacy?r.data:r.data?.records;if(!Array.isArray(records))throw Error('response');if(!append)output.replaceChildren();
   for(const row of records.filter(x=>!legacy||!query.value.trim()||`${x.university||''} ${x.title||''}`.includes(query.value.trim()))){const article=node('article',undefined,'content-record admission-result-card');article.append(node('h3',legacy?row.title:`${String(row.university).replace(/대학교/,'대')} ${row.unit}`));if(legacy)article.append(node('p',`${row.admission_year}학년도`));
    if(!legacy){const p=node('p',undefined,'program-name');p.append(node('span',row.round==='jeongsi'?'정시':'수시','program-name-label'),node('strong',row.program_name??'미확인','program-name-value'));article.append(p);}
    const src=legacy?row:row.source||{};
    // 카드에는 모집인원·전형방법·수능최저만 크게 보이고, 나머지는 '자세히 보기' 안에 둔다.
    const details=node('details',undefined,'admission-result-details'),visibleActions=node('div',undefined,'admission-result-actions');
    if(!legacy){
     const lead=node('div',undefined,'admission-result-lead'),fact=(label,text)=>{const p=node('p');p.append(node('span',label+': ','fact-label'),node('span',text,'fact-value'));lead.append(p);};
     const quota=quotaText(row);fact('모집인원',quota==null?'미확인':typeof quota==='number'?quota+'명':String(quota));
     if(row.university_id){const slot=node('p',undefined,'unit-total-line');slot.hidden=true;lead.append(slot);unitTotals(row.university_id,row.admission_year).then(list=>{const t=unitTotal(list,row.university,row.campus,row.unit);if(!t)return;const v=node('span',t.main,'fact-value');v.append(node('small',t.note));slot.append(node('span','학과 전체: ','fact-label'),v);slot.hidden=false;});}
     fact('전형방법',methodLines(row.method).join('\n'));fact('수능최저',minimumLines(row.csat_minimum).join('\n'));
     article.append(lead);
     // 확인이 덜 됐거나 정정된 자료는 접지 않고 바로 알린다.
     const review=admissionReviewLabels[row.review_status],confirmed=row.verified_on||src.verified_at?.slice(0,10);
     article.append(node('p',row.review_status==='verified'?`✓ 대학 공식 자료와 맞춰 봄${confirmed?' · '+confirmed:''}`:!review||row.review_status==='unconfirmed'?'공식 원문 확인 중':review,row.review_status==='verified'?'source-note card-verified':'source-note card-caution'));
     if(row.correction_notice===true||src.corrected_on)article.append(node('p',src.corrected_on?'정정 발표일 '+src.corrected_on:'정정 공지 있음','source-note card-caution'));
     const relation=sourceRelationLabels[src.supersede_relation];if(relation)article.append(node('p',relation,'source-note card-caution'));
     details.append(node('summary','자세히 보기'));
     details.append(node('p',`${row.admission_year}학년도${row.campus?' · '+row.campus:''}${row.doc_stage==='plan'?' · 시행계획':row.doc_stage==='guideline'?' · 모집요강':''}`));
     for(const [key,label,re] of [['essay_date','논술 일정',/논술/],['interview_date','면접 일정',/면접/]])if(row[key]||re.test(row.method||''))details.append(node('p',`${label}: ${row[key]??'미확인'}`));
     const note=String(row.schedule_note??'').split(/;\s*/).map(t=>t.trim()).filter(t=>t&&!/Claude|ChatGPT|원문 (대조|인용|직접 추출)/.test(t)).join(' · ');
     if(note)details.append(node('p',`비고: ${note}`));
     const documentVersion=row.doc_version||src.doc_version;
     details.append(node('p',[src.announced_on?'발표일 '+src.announced_on:'',row.source_page?'원문 '+row.source_page+'쪽':'',documentVersion?'문서 버전 '+documentVersion:''].filter(Boolean).join(' · '),'source-note'));
     source(details,src.source_url);
    }else source(visibleActions,src.source_url);
    if(row.university_id&&!legacy){
     const detail=node('button','대학 전체 보기','alt');detail.type='button';
     detail.onclick=()=>openDetail(row.university_id,row.university,{unit:row.unit});visibleActions.append(detail);
    }
    if(legacy)article.append(node('p',`발표일: ${src.announced_on||'미확인'} · 최종 확인: ${src.verified_at?.slice(0,10)||'미확인'}`,'source-note'));
    if(visibleActions.childElementCount)article.append(visibleActions);
    for(const change of row.changes||[]){const d=node('details');d.append(node('summary','변경 전후 · '+change.field),node('p','변경 전: '+(change.before_value??'미확인')),node('p','변경 후: '+(change.after_value??'미확인')));if(change.announced_on)d.append(node('p','발표일: '+change.announced_on));if(change.note)d.append(node('p',change.note));source(d,change.source?.source_url,'변경 공식 출처');article.append(d);}
    if(row.university){
     // 관심 대학 / 관심 전형 / 관심 학과: each saves to the signed-in account and confirms below the buttons.
     const actions=node('div',undefined,'favorite-actions'),note=node('p',undefined,'favorite-note');note.setAttribute('aria-live','polite');
     const add=(label,run)=>{const b=node('button',label,'alt');b.type='button';b.onclick=async()=>{note.replaceChildren();const result=await run(b);if(result==='saved'||result==='exists'){const a=node('a','목표 대학에서 보기 →');a.href='#universities';note.append(node('span',(result==='exists'?'이미 저장되어 있습니다. ':'저장했습니다. ')),a);}else if(result==='failed')note.textContent='저장하지 못했습니다. 다시 시도해 주세요.';};actions.append(b);};
     const base={university:row.university,admission_year:row.admission_year};
     {const unit0=String(row.unit||'').trim(),dep=unit0&&!unit0.startsWith('전체 모집단위')&&[...unit0].length<=80?unit0:null;const g=node('button','☆ 내 목표에 추가','goal-add');g.type='button';const gn=node('p',undefined,'favorite-note');gn.setAttribute('aria-live','polite');g.onclick=async()=>{gn.replaceChildren();const r=await savers.goal({...base,university_id:row.university_id||null,department:dep},g);if(r==='saved'||r==='exists'){const a=node('a','내 목표 보기 →');a.href='#universities';gn.append(node('span',r==='exists'?'이미 내 목표에 있어요. ':'내 목표에 추가했어요. '),a);}else if(r==='failed')gn.textContent='저장하지 못했어요. 다시 시도해 주세요.';};visibleActions.prepend(g);visibleActions.after(gn);if(!visibleActions.isConnected&&!visibleActions.parentNode)article.append(visibleActions,gn);}
     add('대학 저장',b=>savers.favorite(base,b));
     if(!legacy){
      add('전형 저장',b=>savers.favorite({...base,program_id:row.id,unit:row.unit,round:row.round,program_name:row.program_name},b));
      const unit=String(row.unit||'').trim();
      if(unit&&!unit.startsWith('전체 모집단위')&&[...unit].length<=80)add('학과 저장',b=>savers.department({...base,university_id:row.university_id||null,department:unit},b));
     }
     (legacy?article:details).append(actions,note);}if(!legacy)article.append(details);output.append(article);
   }
   if(!output.children.length){const words=legacy?null:splitProgram(dept.value);
    // 그 이름의 전형이 없는 대학도 있다. 전형 이름만 빼고 바로 다시 볼 수 있게 한다.
    if(words?.names&&university.value){empty(output,`이 조건에 맞는 전형이 없어요. 대학마다 전형 이름이 달라요.`);const b=node('button',`"${words.names}" 빼고 보기`,'alt search-relax');b.type='button';b.onclick=()=>{dept.value=words.rest;uqDirty=false;search();};output.append(b);}
    else empty(output,'공개된 입시자료가 없습니다. 미확인 수치와 일정은 추정하지 않습니다.');}tools.hidden=!output.querySelector('article');offset+=20;more.hidden=legacy?records.length<20:!r.data.has_more;
   const shown=output.querySelectorAll('article').length;count.hidden=!shown;count.textContent=shown?`검색 결과 ${shown.toLocaleString('ko-KR')}건${more.hidden?'':' 표시 · 아래 더보기로 이어서 볼 수 있어요'}`:'';
  }catch{if(current===token)empty(output,'자료를 불러오지 못했습니다. 연결 상태를 확인하고 다시 검색해 주세요.');}finally{if(current===token)more.disabled=false;}
 }
 form.onsubmit=e=>{e.preventDefault();if(form.reportValidity())search();};more.onclick=()=>search(true);reset.onclick=()=>{uq.value='';uqDirty=false;query.value='';dept.value='';year.value=2028;region.value='';university.value='';period.value='';type.value='';exactUnit='';pickedBranch=null;fromList=listAll=false;search();};region.onchange=()=>{university.value='';pickedBranch=null;fromList=listAll=false;search();};type.onchange=()=>{listAll=false;search();};
 // ── 대학별 비교: 대학 여러 곳(최대 4)을 골라 같은 조건의 전형을 나란히 본다. 합계는 내지 않는다(정원내·외 혼동 방지).
 const tabs=node('div',undefined,'admission-tabs');tabs.setAttribute('role','tablist');
 const tabSearch=node('button','← 검색으로','admission-tab'),tabCompare=node('button','여러 대학 비교','admission-tab'),tabChanges=node('button','2028 변경사항 모아보기','admission-tab');
 tabCompare.id='compare-universities';
 for(const t of [tabSearch,tabCompare,tabChanges]){t.type='button';t.setAttribute('role','tab');tabs.append(t);}
 form.before(tabs);
 const cmp=node('div',undefined,'admission-compare');cmp.id='admissionCompare';cmp.hidden=true;
 const cmpForm=node('form',undefined,'admission-compare-form');
 const pick=field(cmpForm,'compareUniversity','비교할 대학','text',[['','대학을 고르세요']]);
 const add=node('button','추가','alt');add.type='button';const pickRow=node('span',undefined,'compare-pick-row');pick.replaceWith(pickRow);pickRow.append(pick,add);
 const chosen=node('div',undefined,'compare-chosen');
 const cUnit=field(cmpForm,'compareUnit','모집단위 (예: 의예과)','search');cUnit.maxLength=100;
 const cRound=field(cmpForm,'compareRound','모집 시기','text',[['','전체'],['susi','수시'],['jeongsi','정시']]);
 const cType=field(cmpForm,'compareType','전형유형','text',programTypes);
 const go=searchButton('비교하기');cmpForm.append(go);
 const board=node('div',undefined,'compare-board');board.id='compareBoard';board.setAttribute('aria-live','polite');
 const note=node('p','빈칸은 원문에서 확인되지 않은 값입니다. 0명·최저 없음으로 해석하지 마세요. 대학마다 모집 범위(정원내·외, 학과·전체)가 달라 합계는 내지 않습니다.','source-note');
 cmp.append(cmpForm,chosen,note,board);
 const anchor=parent.querySelector('.admission-print-tools')||more;anchor.after(cmp);
 const picked=new Map();
 function drawChosen(){chosen.replaceChildren(...[...picked].map(([id,name])=>{const b=node('button',name+' ✕','compare-chip');b.type='button';b.setAttribute('aria-label',name+' 빼기');b.onclick=()=>{picked.delete(id);drawChosen();};return b;}));add.disabled=picked.size>=4;}
 async function fillPick(){if(pick.options.length>1)return;try{const r=await db.rpc('edu_public_list_universities',{p_query:'',p_limit:100,p_offset:0});if(r.error||!Array.isArray(r.data?.records))return;pick.append(...r.data.records.map(u=>new Option(u.name+(u.region?` (${u.region})`:''),u.id)));}catch{}}
 add.onclick=()=>{if(!pick.value||picked.size>=4)return;picked.set(pick.value,pick.selectedOptions[0].textContent.replace(/ \(.*\)$/,''));pick.value='';drawChosen();};
 function setMode(mode){const compare=mode===true||mode==='compare',changes=mode==='changes';parent.classList.toggle('mode-compare',compare||changes);cmp.hidden=!compare;chg.hidden=!changes;tabSearch.setAttribute('aria-selected',String(!compare&&!changes));tabCompare.setAttribute('aria-selected',String(compare));tabChanges.setAttribute('aria-selected',String(changes));if(compare)fillPick();if(changes)loadChanges();}
 const leaveCompareLink=()=>{if(location.hash==='#compare-universities')history.replaceState(history.state,'','#admissions');};
 tabSearch.onclick=()=>{leaveCompareLink();setMode(false);};tabCompare.onclick=()=>setMode(true);tabChanges.onclick=()=>{leaveCompareLink();setMode('changes');};
 query.addEventListener('input',()=>{university.value='';});
 const roundLabel={susi:'수시',jeongsi:'정시'},groupLabel={ga:'가군',na:'나군',da:'다군'},typeLabel=Object.fromEntries(programTypes);
 const blank=v=>v===null||v===undefined||v===''?'—':String(v);
 function itemFor(x){const a=node('article',undefined,'compare-item');a.append(node('strong',blank(x.program_name)),node('p',`${blank(x.unit)}${x.campus?' · '+x.campus:''} · ${typeLabel[x.program_type]||blank(x.program_type)}${x.csat_group?' · '+(groupLabel[x.csat_group]||x.csat_group):''}`,'source-note'));
      const dl=node('dl');for(const[k,l]of [['quota','모집인원'],['csat_minimum','수능최저'],['method','전형방법'],['essay_date','논술'],['interview_date','면접']]){dl.append(node('dt',l),node('dd',blank(k==='quota'?quotaText(x):x[k])));}a.append(dl);
      const src=x.source||{};const meta=[x.source_page?'원문 쪽 '+x.source_page:'',src.announced_on?'발표 '+src.announced_on:'',admissionReviewLabels[x.review_status]||''].filter(Boolean).join(' · ');if(meta)a.append(node('p',meta,'source-note'));source(a,src.source_url,'원문 PDF');return a;}
 let cmpToken=0;
 async function rowsFor(id,all){const filter={admission_year:Number(year.value)||2028,university_id:id};if(!all){if(cRound.value)filter.round=cRound.value;if(cType.value)filter.program_type=cType.value;if(cUnit.value.trim())filter.query=cUnit.value.trim();}return fetchAll(filter);}
 async function fetchAll(filter,cap=5000){const out=[];
  const page=async off=>{const r=await db.rpc('edu_public_list_programs',{p_filter:filter,p_limit:50,p_offset:off});if(r.error)throw r.error;return r.data;};
  // 첫 쪽 뒤로는 다섯 쪽씩 함께 불러온다. 강원대처럼 전형이 1,000개가 넘는 대학도 끝까지 읽는다.
  const first=await page(0);out.push(...(first?.records||[]));let more=!!first?.has_more;
  for(let off=50;more&&off<cap;off+=250){const pages=await Promise.all([0,50,100,150,200].map(d=>page(off+d)));for(const d of pages)out.push(...(d?.records||[]));more=!!pages[4]?.has_more;}
  return out;}
 cmpForm.onsubmit=async e=>{e.preventDefault();const current=++cmpToken;
  if(pick.value&&picked.size<4)add.onclick();
  if(picked.size<1){empty(board,'비교할 대학을 하나 이상 추가해 주세요.');return;}
  empty(board,'공식 자료를 불러오고 있습니다.');
  try{const cols=await Promise.all([...picked].map(async([id,name])=>[name,await rowsFor(id),id]));if(current!==cmpToken)return;board.replaceChildren();
   const scroller=node('div',undefined,'compare-scroll');
   for(const[name,rows,id]of cols){const col=node('section',undefined,'compare-col');const dBtn=node('button','대학 상세 보기','alt compare-detail-btn');dBtn.type='button';dBtn.onclick=()=>openDetail(id,name);col.append(node('h3',name),dBtn,node('p',`전형 ${rows.length}건`,'source-note'));
    if(!rows.length)col.append(node('p','조건에 맞는 공개 자료가 없습니다.','empty-state'));
    for(const round of ['susi','jeongsi']){const list=rows.filter(x=>x.round===round);if(!list.length)continue;col.append(node('h4',roundLabel[round]));
     for(const x of list)col.append(itemFor(x));}
    const other=rows.filter(x=>!roundLabel[x.round]);for(const x of other)col.append(node('p',blank(x.program_name)));
    scroller.append(col);}
   board.append(scroller);
  }catch{if(current===cmpToken)empty(board,'자료를 불러오지 못했습니다. 연결 상태를 확인하고 다시 시도해 주세요.');}
 };

 // ── 대학 상세: 한 대학의 공개 전형 전체, 원문 문서, 변경사항. 입결은 회원 서비스로 준비 중(비공개 유지).
 const det=node('div',undefined,'admission-detail');det.id='admissionDetail';det.hidden=true;cmp.after(det);
 let uniCache=null,detToken=0,backTo=null;
 async function uniInfo(id){if(!uniCache){uniCache=new Map();try{for(let off=0;off<500;off+=100){const r=await db.rpc('edu_public_list_universities',{p_query:'',p_limit:100,p_offset:off});if(r.error)break;for(const u of r.data?.records||[])uniCache.set(u.id,u);if(!r.data?.has_more)break;}}catch{}}return uniCache.get(id)||null;}
 // 다른 화면(홈·내 목표)에서 대학 이름으로 상세를 연다. 이름이 줄임말이어도 찾는다.
 async function resolveUniversity(q){q=String(q||'').trim();if(!q)return null;await uniInfo('');const all=[...uniCache.values()];const n=x=>x.replace(/\s/g,'');const k=n(q);return all.find(u=>n(u.name)===k)||exactUniversity(all,q)||all.find(u=>n(u.name)===k+'학교'||n(u.name)===k+'교')||all.find(u=>n(u.name).startsWith(k))||null;}
 window.EduResolveUniversity=resolveUniversity;
 window.EduOpenUniversity=async(name,jumpTo)=>{const u=await resolveUniversity(name);window.EduShell?.go('admissions');if(u){await openDetail(u.id,u.name,{jump:jumpTo});return true;}const aq=document.getElementById('admissionQuery');if(aq)aq.value=name;else query.value=name;form.requestSubmit();return false;};
 function closeDetail(){parent.classList.remove('mode-detail');det.hidden=true;detToken++;const el=backTo;backTo=null;if(el?.isConnected)el.scrollIntoView({block:'center'});}
 async function openDetail(id,name,opts={}){const current=++detToken;resCache.clear();backTo=document.activeElement;parent.classList.add('mode-detail');det.hidden=false;det.replaceChildren();
  const back=node('button','← 목록으로','alt detail-back');back.type='button';back.onclick=closeDetail;det.append(back,node('h3',name||'대학 상세'));
  const jumps=node('div',undefined,'detail-jumps');const goalBtn=node('button','☆ 내 목표에 추가','detail-goal');goalBtn.type='button';const goalNote=node('p',undefined,'favorite-note');goalNote.setAttribute('aria-live','polite');
  goalBtn.onclick=async()=>{goalNote.replaceChildren();const r=await savers.goal({university:name,university_id:id,department:null,admission_year:Number(year.value)||2028},goalBtn);if(r==='saved'||r==='exists'){const a=node('a','내 목표 보기 →');a.href='#universities';goalNote.append(node('span',r==='exists'?'이미 내 목표에 있어요. ':'내 목표에 추가했어요. '),a);}else if(r==='failed')goalNote.textContent='저장하지 못했어요. 다시 시도해 주세요.';};
  const jump=(label,cls)=>{const b=node('button',label,'alt detail-jump');b.type='button';b.onclick=()=>det.querySelector('.'+cls)?.scrollIntoView({block:'start',behavior:'smooth'});jumps.append(b);};
  jumps.append(goalBtn);jump('학과 한눈에','sec-unit');jump('입결 보기','sec-results');jump('전형 정보','sec-programs');jump('변경사항','sec-changes');det.append(jumps,goalNote);
  const box=node('div');det.append(box);empty(box,'공식 자료를 불러오고 있습니다.');det.scrollIntoView({block:'start'});
  try{const [u,rows]=await Promise.all([uniInfo(id),fetchAll({admission_year:Number(year.value)||2028,university_id:id})]);if(current!==detToken)return;box.replaceChildren();
   const usec=node('section',undefined,'detail-block sec-unit');box.append(usec);unitCard(usec,u?.name||name,rows,opts.unit,current);
   const info=node('section',undefined,'detail-block');info.append(node('h4','대학 기본정보'));info.append(node('p',`${u?.region?u.region+' · ':''}${Number(year.value)||2028}학년도 공개 전형 ${rows.length}건`,'source-note'));
   const links=node('p',undefined,'detail-links');source(links,u?.homepage_url,'대학 홈페이지');source(links,u?.admission_url,'공식 입학처');if(links.children.length)info.append(links);
   const fav=node('div',undefined,'favorite-actions'),fnote=node('p',undefined,'favorite-note');fnote.setAttribute('aria-live','polite');const fb=node('button','관심 대학 저장','alt');fb.type='button';
   fb.onclick=async()=>{fnote.replaceChildren();const r=await savers.favorite({university:name,admission_year:Number(year.value)||2028},fb);if(r==='saved'||r==='exists'){const a=node('a','목표 대학에서 보기 →');a.href='#universities';fnote.append(node('span',r==='exists'?'이미 저장되어 있습니다. ':'저장했습니다. '),a);}else if(r==='failed')fnote.textContent='저장하지 못했습니다. 다시 시도해 주세요.';};
   fav.append(fb);info.append(fav,fnote);box.append(info);
   // 원문 문서: 시행계획·모집요강·정정 구분, 발표일, 원문 PDF
   const docs=new Map();for(const x of rows){const s=x.source||{};const k=s.source_url||'';if(k&&!docs.has(k))docs.set(k,{s,stage:x.doc_stage,ver:x.doc_version});}
   const dsec=node('section',undefined,'detail-block');dsec.append(node('h4','공식 원문 자료'));
   if(!docs.size)dsec.append(node('p','연결된 원문 자료가 없습니다.','empty-state'));
   for(const {s,stage,ver} of docs.values()){const d=node('div',undefined,'detail-doc');const kind=stage==='guideline'?'모집요강':stage==='plan'?'시행계획':(stage||'입시 자료');
    d.append(node('strong',kind+(ver?' · '+ver:'')));const meta=[s.announced_on?'발표 '+s.announced_on:'',s.corrected_on?'정정 '+s.corrected_on:'',sourceRelationLabels[s.supersede_relation]||''].filter(Boolean).join(' · ');if(meta)d.append(node('p',meta,'source-note'));source(d,s.source_url,'원문 PDF 열기');dsec.append(d);}
   box.append(dsec);
   // 전형: 수시·정시
   const psec=node('section',undefined,'detail-block sec-programs');psec.append(node('h4','전형 정보'));
   if(!rows.length)psec.append(node('p','공개된 전형 자료가 없습니다.','empty-state'));
   for(const round of ['susi','jeongsi']){const list=rows.filter(x=>x.round===round);if(!list.length)continue;psec.append(node('h5',`${roundLabel[round]} · ${list.length}건`));for(const x of list)psec.append(itemFor(x));}
   for(const x of rows.filter(x=>!roundLabel[x.round]))psec.append(itemFor(x));
   box.append(psec);
   // 변경사항
   const csec=node('section',undefined,'detail-block sec-changes');csec.append(node('h4','대학별 변경사항'));let nc=0;
   for(const x of rows)for(const c of x.changes||[]){nc++;const d=node('div',undefined,'detail-change');d.append(node('strong',`${blank(x.program_name)} · ${c.field}`),node('p','변경 전: '+(c.before_value??'미확인')),node('p','변경 후: '+(c.after_value??'미확인')));if(c.announced_on)d.append(node('p','발표일: '+c.announced_on,'source-note'));source(d,c.source?.source_url,'변경 공식 출처');csec.append(d);}
   try{for(const c of await fetchUnivChanges(id)){nc++;csec.append(univChangeCard(c,false));}}catch{}
   if(!nc)csec.append(node('p','등록된 변경사항이 없습니다.','empty-state'));box.append(csec);
   const rsec=node('section',undefined,'detail-block sec-results');rsec.append(node('h4','과거 입시결과 (입결)'));box.append(rsec);await resultsBlock(rsec,u?.name||name,current);
   if(opts.jump==='results'&&current===detToken)rsec.scrollIntoView({block:'start'});
  }catch{if(current===detToken)empty(box,'자료를 불러오지 못했습니다. 연결 상태를 확인하고 다시 시도해 주세요.');}
 }


 // 결과는 대학 상세 하나에 한 번만 불러온다(학과 카드·입결 표 공용).
 const resCache=new Map();
 function getResults(uname){if(!resCache.has(uname))resCache.set(uname,(async()=>{const acc=await import('./release-access.js?v=cmp103');const r=await acc.loadResults(db,uname);return {acc,...r};})().catch(()=>({})));return resCache.get(uname);}
 // 충원율: 앱이 화면에서 계산(DB에는 넣지 않음). 충원 ÷ 모집인원(정시는 이월 반영 최종 모집인원).
 // 대학이 '충원합격 순위·후보 순위'로 발표한 경우 순위를 인원으로 본 근사값(≈).
 const FILL_NOTE='충원율 = 충원 ÷ 모집인원(정시는 이월 반영 최종 모집인원), 앱이 계산한 값이에요. ≈ 표시는 대학이 충원을 순위로 발표해 순위를 인원으로 본 근사값이에요.';
 const fillByRank=x=>/칸 ?= ?[^;]*(순위|후보)/.test(x.note||'');
// 인원이 상한으로만 공개된 전형은 quota를 비우고 비고에 'N명 이내'를 적는다.
 function quotaText(row){if(row.quota!=null&&row.quota!=='')return row.quota;const note=row.schedule_note??'',m=/모집인원 (\d+)명 이내/.exec(note);if(m)return m[1]+'명 이내';
  // 원문이 숫자 대신 문구로 적은 경우: 군별 총원만 공개, 제한 없음, 수시 미충원 시에만 선발
  const g={ga:'가',na:'나',da:'다'}[row.csat_group],t=g&&/모집인원 군별 총원 내/.test(note)&&new RegExp(g+'군 (\\d+)명').exec(note);if(t)return `${g}군 전체 ${t[1]}명 (학과별 구분 없음)`;
  if(/모집인원 제한없음/.test(note))return '제한 없음';if(/수시모집 미충원 시 선발/.test(note))return '수시에서 못 채우면 선발';return null;}
 function fillRate(x){const q=x.round==='jeongsi'&&x.final_quota?x.final_quota:x.quota;if(x.extra_admits==null||!q)return '';const r=Math.round(x.extra_admits/q*1000)/10;return (fillByRank(x)?'≈':'')+r+'%';}
 function cutCell(x){if(x.final_cut_70!=null)return String(x.final_cut_70);if(/80% ?cut/.test(x.score_basis||'')){const m=(x.note||'').match(/최종 입학자\)? ?([0-9]+(?:\.[0-9]+)?)/);if(m)return m[1]+' (80%)';}const d=(x.note||'').match(/학과 전체 최종등록자\(전형 구분 없음[^;]*/);if(d){const g=[...d[0].matchAll(/(내신|수능)등급 최고 [^·]+·최저 [^·]+·평균 ([0-9]+(?:\.[0-9]+)?)/g)];if(g.length)return (x.round==='jeongsi'?g.map(v=>v[1]+' 평균 '+v[2]).reverse().join(' · '):'평균 '+g[0][2])+' (학과 전체)';}if(x.final_cut_50!=null)return x.final_cut_50+' (50%)';return gradeTexts(x.note).join(' · ');}
 const CUT_NOTE='합격선은 대학이 공개한 최종 등록자 70% 컷이에요. (80%)처럼 괄호가 붙은 값은 대학이 다른 기준(80% 컷)으로만 공개한 값이에요. (학과 전체)가 붙은 평균은 대학이 전형 구분 없이 학과 전체 최종등록자의 평균 등급(대학 반영등급)만 공개한 값이에요.';
 function resultCells(x,unit){const v=y=>y==null?'':String(y);const kind=(resultRound[x.round]||'')+(x.csat_group?' '+(resultGroup[x.csat_group]||''):'');return [String(x.result_year),kind,(x.campus?x.campus+' · ':'')+x.program_name+(unitKey(x.unit)!==unitKey(unit)?' ('+x.unit+')':''),v(x.round==='jeongsi'&&x.final_quota?x.final_quota:x.quota),v(x.competition_rate),cutCell(x),v(x.extra_admits),fillRate(x),v(x.carryover)];}
 // 입결 카드: 휴대폰에서 옆으로 밀지 않아도 합격선이 먼저 보이게 한다.
 function resultCard(x,campus,withYear){
  const d=node('article',undefined,'result-card'),v=y=>y==null||y===''?null:String(y);
  if(campus)d.append(node('span',campus,'result-campus'));
  d.append(node('strong',x.unit),node('p',[withYear?x.result_year+'학년도 '+(resultRound[x.round]||''):'',x.program_name,resultGroup[x.csat_group]||''].filter(Boolean).join(' · '),'result-program'));
  const c=cutFacts(x),cut=node('div',undefined,'result-cut');cut.append(node('span',c.label));
  if(c.value)cut.append(node('b',c.value));
  if(c.texts)for(const t of c.texts)cut.append(node('p',t));
  if(c.none)cut.append(node('p',c.none,'source-note'));
  const extra=[c.half!=null?'50% 컷 '+c.half:'',c.value&&c.basis?c.basis:''].filter(Boolean).join(' · ');if(extra)cut.append(node('small',extra));
  d.append(cut);
  const facts=node('dl',undefined,'result-facts'),final=x.round==='jeongsi'&&x.final_quota?x.final_quota:x.quota;
  for(const [k,val] of [['경쟁률',v(x.competition_rate)],['모집',v(final)&&final+'명'],['충원',v(x.extra_admits)],['충원율',fillRate(x)],['수시이월',v(x.carryover)&&x.carryover+'명']])if(val){const g=node('div');g.append(node('dt',k),node('dd',val));facts.append(g);}
  if(facts.children.length)d.append(facts);
  return d;}
 function resultCards(slot,list,{of,withYear}={}){const box=node('div',undefined,'result-cards');slot.append(box);let shown=0;const more=node('button',undefined,'alt');more.type='button';
  const add=()=>{for(const x of list.slice(shown,shown+30))box.append(resultCard(x,of?of(x):'',withYear));shown=Math.min(shown+30,list.length);more.textContent=`더 보기 (${list.length-shown}건 남음)`;more.hidden=shown>=list.length;};
  more.onclick=add;add();if(!more.hidden)slot.append(more);}
 const unitKey=s=>String(s||'').replace(/\([^)]*\)|\s|·/g,'');
 const sameUnit=(a,b)=>{const x=unitKey(a),y=unitKey(b);return !!x&&!!y&&(x===y||(Math.min(x.length,y.length)>=2&&(x.includes(y)||y.includes(x))));};
 // 학과 한눈에: 2028 전형(모집인원·전형방법·수능최저) + 지난 입결(경쟁률·70% 컷·충원·충원율·수시이월)
 async function unitCard(sec,uname,programs,want,tok){
  sec.append(node('h4','학과 한눈에 보기'));
  const units=[...new Set(programs.map(x=>x.unit).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko'));
  const sel=node('select');sel.setAttribute('aria-label','학과 고르기');sel.append(new Option('학과를 고르세요',''));for(const u of units)sel.append(new Option(u,u));
  const tools=node('div',undefined,'unit-print-tools'),pBtn=node('button','인쇄','alt'),dBtn=node('button','PDF 저장','alt'),pNote=node('p',undefined,'source-note');pBtn.type=dBtn.type='button';pNote.setAttribute('aria-live','polite');tools.hidden=true;tools.append(pBtn,dBtn,pNote);
  const out=node('div',undefined,'unit-card');sec.append(sel,tools,out);let last=null;
  const v0=x=>x==null||x===''?'—':String(x);
  // 같은 학과를 캠퍼스별로 따로 뽑으면(연세대 서울·미래 등) 캠퍼스마다 한 줄씩 보여 준다.
  const totalsFor=async ps=>{const seen=new Set(),lines=[];for(const x of ps){const b=branchOf(x.university,x.campus);if(!x.university_id||seen.has(b))continue;seen.add(b);const t=unitTotal(await unitTotals(x.university_id,x.admission_year),x.university,x.campus,x.unit);if(t)lines.push(`학과 전체 모집인원${b?` (${b})`:''}: ${t.main} · ${t.note}`);}return lines;};
  function printable(){const {unit,ps,list,locked,totals}=last;const box=node('div');
   box.append(node('h3',`이청 Edu 학과 입시 카드 · ${uname} ${unit}`),node('p',`출력일 ${new Date().toLocaleDateString('ko-KR')} · 공식 원문 기준 자료예요. 원문에 없는 값은 추정하지 않아요.`));
   box.append(node('h4',`2028학년도 전형 · ${ps.length}건`));for(const t of totals||[])box.append(node('p',t));
   for(const x of ps){box.append(node('h5',blank(x.program_name)),node('p',`${blank(x.unit)}${x.campus?' · '+x.campus:''} · ${typeLabel[x.program_type]||blank(x.program_type)}${x.csat_group?' · '+(groupLabel[x.csat_group]||x.csat_group):''}`));
    for(const [k,l] of [['quota','모집인원'],['csat_minimum','수능최저'],['method','전형방법'],['essay_date','논술'],['interview_date','면접']]){const val=k==='quota'?quotaText(x):x[k];if(val!=null&&val!=='')box.append(node('p',`${l}: ${val}`));}
    const src=x.source||{};const meta=[x.source_page?'원문 쪽 '+x.source_page:'',src.announced_on?'발표 '+src.announced_on:'',/^https:\/\//.test(src.source_url||'')?src.source_url:''].filter(Boolean).join(' · ');if(meta)box.append(node('p',meta));}
   box.append(node('h4','지난 입결 (2025·2026학년도)'));
   if(locked)box.append(node('p','입결은 유료 상담 회원에게 상담 기간에만 공개돼요.'));
   else if(!list.length)box.append(node('p','이 학과의 입결이 아직 없어요.'));
   else{const t=node('table');const tr=node('tr');for(const h of ['학년도','구분','전형','모집','경쟁률','합격선','충원','충원율','수시이월'])tr.append(node('th',h));t.append(tr);
    for(const x of list){const r=node('tr');for(const c of resultCells(x,unit))r.append(node('td',c||'—'));t.append(r);}box.append(t);
    const basis=[...new Set(list.map(x=>x.score_basis).filter(Boolean))].join(' / ');if(basis)box.append(node('p','합격선 기준: '+basis));box.append(node('p',CUT_NOTE+' '+FILL_NOTE+' — 표시는 대학이 공개하지 않은 값이에요.'));
    const srcs=[...new Set(list.map(x=>x.source_url).filter(u=>/^https:\/\//.test(u||'')))];for(const u of srcs)box.append(node('p','입결 출처: '+(/^https:\/\/(www\.)?adiga\.kr\//.test(u)?'한국대학교육협의회 대입정보포털 어디가 ':'')+u));}
   box.append(node('p',`이청 Edu · ${location.origin}${location.pathname}`));return box;}
  pBtn.onclick=()=>{if(!last)return;const box=printable();box.id='unitPrint';document.getElementById('unitPrint')?.remove();document.body.append(box);document.body.classList.add('unit-printing');addEventListener('afterprint',()=>{document.body.classList.remove('unit-printing');box.remove();},{once:true});window.print();};
  dBtn.onclick=()=>{if(!last)return;try{const blob=coachingPdf(printable()),url=URL.createObjectURL(blob),a=node('a');a.href=url;a.download=`이청Edu-${uname}-${last.unit}`.replace(/[^가-힣A-Za-z0-9-]+/g,'')+'.pdf';a.target='_blank';a.rel='noopener';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),120000);pNote.textContent='PDF를 만들었어요. 아이폰에서는 공유 메뉴에서 파일에 저장할 수 있어요.';}catch{pNote.textContent='PDF를 만들지 못했어요. 인쇄에서 PDF로 저장을 이용해 주세요.';}};
  if(want){const hit=units.find(u=>u===want)||units.find(u=>sameUnit(u,want));if(hit)sel.value=hit;}
  const draw=async()=>{const unit=sel.value;out.replaceChildren();tools.hidden=true;last=null;pNote.textContent='';if(!unit){out.append(node('p','학과를 고르면 2028 전형과 지난 입결(경쟁률·합격선·충원율·수시이월)을 한 번에 보여 줘요.','source-note'));return;}
   const ps=programs.filter(x=>x.unit===unit);
   out.append(node('h5',`2028학년도 전형 · ${ps.length}건`));const totals=node('div');out.append(totals);for(const x of ps)out.append(itemFor(x));
   const totalJob=totalsFor(ps).then(list=>{for(const t of list)totals.append(node('p',t,'unit-total'));return list;});
   out.append(node('h5','지난 입결 (2025·2026학년도)'));const slot=node('div');out.append(slot);empty(slot,'입결을 불러오고 있습니다.');
   const [r,totalLines]=await Promise.all([getResults(uname),totalJob]);if(tok!==detToken||sel.value!==unit)return;slot.replaceChildren();
   if(!r.rows){last={unit,ps,list:[],locked:true,totals:totalLines};tools.hidden=false;const b=node('div',undefined,'access-box');slot.append(b);if(r.acc)r.acc.accessNotice(db,b);else b.append(node('p','경쟁률·합격선·충원·수시이월 자료는 상담에서 확인할 수 있어요.','source-note'));return;}
   const list=r.rows.filter(x=>sameUnit(x.unit,unit)).sort((a,b)=>b.result_year-a.result_year||(a.round===b.round?0:a.round==='susi'?-1:1));
   last={unit,ps,list,locked:false,totals:totalLines};tools.hidden=false;
   if(!list.length){slot.append(node('p','이 학과의 입결이 아직 없어요.','empty-state'));return;}
   resultCards(slot,list,{of:campusLabels(r.rows).of,withYear:true});
   slot.append(node('p',CUT_NOTE+' '+FILL_NOTE,'source-note'));};
  sel.onchange=draw;await draw();
 }
 // 과거 입시결과: 원장, 또는 유료 상담 승인 회원(상담 기간 안)만 서버 함수로 읽는다. 그 밖에는 신청 안내만 보인다.
 // 값은 공식 발표값 그대로이며 빈칸은 비공개·미발표(추정·계산 금지).
 const resultRound={susi:'수시',jeongsi:'정시'},resultGroup={ga:'가군',na:'나군',da:'다군'};
 async function resultsBlock(sec,uname,tok){let rows=null,admin=false,acc=null;
  const r=await getResults(uname);acc=r.acc||null;rows=r.rows||null;admin=!!r.admin;
  if(tok!==detToken)return;
  if(!rows){const box=node('div',undefined,'access-box');sec.append(box);if(acc)acc.accessNotice(db,box);else box.append(node('p','경쟁률·합격선·충원·수시이월 자료는 상담에서 확인할 수 있어요.','source-note'));return;}
  if(!rows.length){sec.append(node('p','등록된 입시결과가 없습니다.','empty-state'));return;}
  sec.append(node('p',(admin?'원장 화면 · 유료 상담 승인 회원에게만 상담 기간에 공개돼요.':'유료 상담 회원 공개 자료 (상담 기간 한정) · 대학 발표값 그대로예요.'),'source-note'));
  const years=[...new Set(rows.map(x=>x.result_year))].sort((a,b)=>b-a);
  const bar=node('div',undefined,'result-filters');const ysel=node('select');ysel.setAttribute('aria-label','결과 학년도');for(const y of years)ysel.append(new Option(y+'학년도',y));
  const rsel=node('select');rsel.setAttribute('aria-label','수시·정시');for(const [v,t] of [['','수시·정시'],['susi','수시'],['jeongsi','정시']])rsel.append(new Option(t,v));
  const q=node('input');q.type='search';q.placeholder='모집단위·전형 (예: 의예과)';q.setAttribute('aria-label','모집단위·전형 검색');const csel=node('select');csel.setAttribute('aria-label','캠퍼스');const campuses=campusLabels(rows);csel.append(new Option('캠퍼스 전체',''));for(const [c] of campuses.list)csel.append(new Option(c,c));bar.append(ysel,rsel);if(campuses.list.length)bar.append(csel);bar.append(q);sec.append(bar);
  const out=node('div');sec.append(out);
  const draw=()=>{out.replaceChildren();const y=Number(ysel.value),rd=rsel.value,t=q.value.trim().split(/\s+/).filter(Boolean);
   const list=rows.filter(x=>x.result_year===y&&(!rd||x.round===rd)&&(!csel.value||campuses.of(x)===csel.value)&&t.every(w=>(x.unit+' '+x.program_name).includes(w)));
   if(!list.length){out.append(node('p','조건에 맞는 결과가 없습니다.','empty-state'));return;}
   for(const round of ['susi','jeongsi']){const part=list.filter(x=>x.round===round);if(!part.length)continue;
    out.append(node('h5',`${y}학년도 ${resultRound[round]} · ${part.length}건`));
    resultCards(out,sortResults(part),{of:campuses.of});
    out.append(node('p',CUT_NOTE+' '+FILL_NOTE,'source-note'));
    // 원문 링크: 캠퍼스와 전형 종류를 함께 적어 서울·세종 등을 구분한다.
    const srcs=new Map();for(const x of sortResults(part)){if(!x.source_url)continue;const g=srcs.get(x.source_url)||{title:x.source_title,campus:campuses.of(x),types:new Set()};g.types.add(typeLabel[x.program_type]||'');srcs.set(x.source_url,g);}
    const p=node('p',undefined,'detail-links');for(const [u,g] of srcs)source(p,u,[g.campus,(g.title||'공식 출처').replace('(대입정보포털','(한국대학교육협의회 대입정보포털'),[...g.types].filter(Boolean).join('·')].filter(Boolean).join(' · '));if(p.children.length)out.append(node('h5','입시결과 원문'),p);}
   out.append(node('p','충원 순위: 마지막 충원 합격자의 예비 번호(대학 발표값). 이월: 수시에서 정시로 넘어온 인원.','source-note'));};
  ysel.onchange=rsel.onchange=csel.onchange=draw;q.oninput=draw;draw();}
 // 학교 단위 변경사항(시행계획 '주요 변경사항' 표). 값이 없으면 '미확인'·'원문 표기 없음'(추정 금지).
 const univChangeCard=(c,withName)=>{const d=node('article',undefined,'change-card');d.append(node('strong',withName?`${blank(c.university)} · ${c.category}`:c.category),node('p',c.field+(c.scope?` · 대상: ${c.scope}`:''),'source-note'));
  const diff=node('div',undefined,'change-diff');diff.append(node('span','2027 '+(c.before_value??'원문 표기 없음'),'change-before'),node('span','→','change-arrow'),node('span','2028 '+(c.after_value??'원문 표기 없음'),'change-after'));d.append(diff);
  d.append(node('p',`발표일 ${c.announced_on||'미확인'}${c.source_page?' · 원문 '+c.source_page+'쪽':''}`,'source-note'));if(c.note)d.append(node('p',c.note,'source-note'));source(d,c.source?.source_url,'공식 출처');return d;};
 const fetchUnivChanges=async uid=>{const r=await db.rpc('edu_public_list_university_changes',{p_year:Number(year.value)||2028,p_university_id:uid||null});if(r.error)throw r.error;return r.data?.records||[];};
 // ── 대학별 변경사항: 공개 전형에 연결된 변경 전·후. 발표일·변경 전 값이 없으면 '미확인'(추정 금지).
 const chg=node('div',undefined,'admission-changes');chg.id='admissionChanges';chg.hidden=true;det.before(chg);let chgLoaded=false;
 async function loadChanges(){if(chgLoaded)return;chgLoaded=true;empty(chg,'변경사항을 확인하고 있습니다.');
  try{const uc=await fetchUnivChanges(null).catch(()=>[]);chg.replaceChildren();let n=0,lastU='';
   for(const c of uc){if(c.university!==lastU){lastU=c.university;chg.append(node('h4',c.university,'change-univ'));}chg.append(univChangeCard(c,false));n++;}
   const rows=statChanges===0?[]:await fetchAll({admission_year:Number(year.value)||2028},5000);
   for(const x of rows)for(const c of x.changes||[]){n++;const d=node('article',undefined,'change-card');d.append(node('strong',`${blank(x.university)} · ${blank(x.unit)}`),node('p',`${blank(x.program_name)} · ${c.field}`,'source-note'));
    const diff=node('div',undefined,'change-diff');diff.append(node('span','변경 전 '+(c.before_value??'미확인'),'change-before'),node('span','→','change-arrow'),node('span','변경 후 '+(c.after_value??'미확인'),'change-after'));d.append(diff);
    d.append(node('p','발표일 '+(c.announced_on||'미확인'),'source-note'));if(c.note)d.append(node('p',c.note));source(d,c.source?.source_url,'공식 출처');chg.append(d);}
   if(!n)empty(chg,'아직 등록된 대학별 변경사항이 없습니다. 공식 발표가 확인되면 이곳에 표시됩니다.');
  }catch{chgLoaded=false;empty(chg,'변경사항을 불러오지 못했습니다. 다시 시도해 주세요.');}}
 const compareShortcut=()=>{if(location.hash==='#compare-universities'&&tabCompare.getAttribute('aria-selected')!=='true'){closeDetail();setMode(true);}};
 setMode(false);
 parent.append(reference);
 document.addEventListener('edu:screen',compareShortcut);
 compareShortcut();
 tabChanges.addEventListener('click',()=>{if(parent.classList.contains('mode-detail'))closeDetail();});tabSearch.addEventListener('click',()=>{if(parent.classList.contains('mode-detail'))closeDetail();});tabCompare.addEventListener('click',()=>{if(parent.classList.contains('mode-detail'))closeDetail();});
 return {query,year,search};
}

export function setupBriefings(db){
 const parent=$('briefings'),form=node('form',undefined,'filters'),query=field(form,'briefingSearch','내용 검색','search'),year=field(form,'briefingYear','학년도','text',[['','전체 학년도'],['2028','2028학년도'],['2027','2027학년도']]),university=field(form,'briefingUniversity','대학 검색','search');form.append(searchButton('브리핑 검색'));parent.insertBefore(form,$('brief'));const more=node('button','이전 브리핑 더보기');parent.append(more);let offset=0,token=0;
 async function load(append=false){const current=++token;if(!append){offset=0;empty($('brief'),'브리핑을 확인하고 있습니다.');}more.disabled=true;
  try{let r=await db.rpc('edu_public_search_briefings',{p_query:query.value.trim(),p_admission_year:year.value?Number(year.value):null,p_university:university.value.trim(),p_limit:20,p_offset:offset}),legacy=false;
   if(unavailable(r.error)){legacy=true;r=await db.from('edu_briefings').select('title,body,week_start,source_links').eq('published',true).order('week_start',{ascending:false}).range(offset,offset+19);}
   if(current!==token)return;if(r.error)throw r.error;const rows=legacy?r.data:r.data?.records;if(!Array.isArray(rows))throw Error('response');const parent=$('brief');if(!append)parent.replaceChildren();
   for(const row of rows.filter(x=>!legacy||[query.value,university.value,year.value].filter(Boolean).every(q=>`${x.title} ${x.body}`.includes(q)))){const d=node('details',undefined,'content-record');const ws=new Date(row.week_start+'T00:00:00');const we=new Date(ws);we.setDate(ws.getDate()+6);const fmt=d=>`${d.getMonth()+1}.${d.getDate()}`;d.append(node('summary',row.title+' · '+row.week_start),node('p',isNaN(ws)?'':`브리핑 대상 기간 ${fmt(ws)} ~ ${fmt(we)}`,'source-note'),node('p',row.body));if(row.admission_year)d.append(node('p',row.admission_year+'학년도'));if(legacy&&year.value)d.append(node('p','기존 자료는 학년도 키워드로 검색했습니다.','source-note'));for(const s of Array.isArray(row.source_links)?row.source_links:[])source(d,typeof s==='string'?s:s.url,s.title||'공식 출처');parent.append(d);}
   if(!parent.children.length)empty(parent,'조건에 맞는 공개 브리핑이 없습니다.');offset+=20;more.hidden=legacy?rows.length<20:!r.data.has_more;
  }catch{if(current===token)empty($('brief'),'브리핑을 불러오지 못했습니다. 다시 검색해 주세요.');}finally{if(current===token)more.disabled=false;}
 }
 form.onsubmit=e=>{e.preventDefault();load();};more.onclick=()=>load(true);return load;
}


 // A4 PDF with locally rendered Korean glyphs; no external service or font download.
 export function coachingPdf(article){
 const W=1240,H=1754,M=100,step=39;let canvas,ctx,y,pages=[];
 function page(){canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);ctx.fillStyle='#172b25';y=M;}
 function finish(){const b=atob(canvas.toDataURL('image/jpeg',0.88).split(',')[1]);pages.push(Uint8Array.from(b,ch=>ch.charCodeAt(0)));}
 page();
 // 표: 칸 너비는 글자 수에 비례, 칸 안 줄바꿈, 쪽이 넘어가면 머리줄을 다시 그린다.
 function drawTable(t){const rows=[...t.querySelectorAll('tr')].map(r=>[...r.children].map(c=>({text:c.textContent.trim(),head:c.tagName==='TH'})));if(!rows.length)return;const n=Math.max(...rows.map(r=>r.length)),fs=21,lh=27,pad=8,avail=W-2*M;
  const len=Array.from({length:n},(_,i)=>Math.min(14,Math.max(3,...rows.map(r=>(r[i]?.text||'').length))));const tot=len.reduce((a,b)=>a+b,0);const cw=len.map(l=>avail*l/tot);
  const wrap=(txt,w,font)=>{ctx.font=font;const out=[];let line='';for(const ch of txt){if(line&&ctx.measureText(line+ch).width>w-2*pad){out.push(line);line=ch;}else line+=ch;}out.push(line);return out;};
  const head=rows[0].every(c=>c.head)?rows[0]:null;
  const drawRow=r=>{const font=(r[0]?.head?'bold ':'')+fs+'px sans-serif';const cells=cw.map((w,i)=>wrap(r[i]?.text||'',w,font));const h=Math.max(...cells.map(c=>c.length))*lh+2*pad;
   if(y+h>H-M){finish();page();if(head&&r!==head)drawRow(head);}
   let x=M;ctx.strokeStyle='#9fb5ad';ctx.lineWidth=1.5;if(r[0]?.head){ctx.fillStyle='#e6f0ec';ctx.fillRect(M,y,avail,h);}ctx.fillStyle='#172b25';ctx.font=font;
   cells.forEach((c,i)=>{ctx.strokeRect(x,y,cw[i],h);c.forEach((l,k)=>ctx.fillText(l,x+pad,y+pad+fs+k*lh));x+=cw[i];});y+=h;};
  for(const r of rows)drawRow(r);y+=18;}
 for(const el of article.querySelectorAll('h3,h4,h5,p,table')){if(el.closest('table')&&el.tagName!=='TABLE')continue;if(el.tagName==='TABLE'){drawTable(el);continue;}const bold=el.tagName!=='P';const size=el.tagName==='H3'?39:el.tagName==='H5'?29:bold?32:27;const font=(bold?'bold ':'')+size+'px sans-serif';ctx.font=font;
 for(const paragraph of el.textContent.split('\n')){let line='';const lines=[];for(const ch of paragraph){if(line&&ctx.measureText(line+ch).width>W-2*M){lines.push(line);line=ch;}else line+=ch;}lines.push(line);
 for(const l of lines){if(y+step>H-M){finish();page();ctx.font=font;}ctx.fillText(l,M,y+size);y+=step;}}
 y+=bold?16:10;}
 finish();
 const enc=new TextEncoder(),parts=[],offset=[0];let length=0;function add(x){const b=typeof x==='string'?enc.encode(x):x;parts.push(b);length+=b.length;}function obj(id,body){offset[id]=length;add(id+' 0 obj\n');add(body);add('\nendobj\n');}
 add('%PDF-1.4\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,'<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
 pages.forEach((jpg,i)=>{const p=3+i*3,img=p+1,stream=p+2;obj(p,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 '+img+' 0 R >> >> /Contents '+stream+' 0 R >>');offset[img]=length;add(img+' 0 obj\n<< /Type /XObject /Subtype /Image /Width '+W+' /Height '+H+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.length+' >>\nstream\n');add(jpg);add('\nendstream\nendobj\n');const body='q 595.28 0 0 841.89 0 0 cm /Im0 Do Q';obj(stream,'<< /Length '+body.length+' >>\nstream\n'+body+'\nendstream');});
 const xref=length;add('xref\n0 '+offset.length+'\n0000000000 65535 f \n');for(let i=1;i<offset.length;i++)add(String(offset[i]).padStart(10,'0')+' 00000 n \n');add('trailer\n<< /Size '+offset.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF');return new Blob(parts,{type:'application/pdf'});
 }

export function setupCoaching(db){
 const parent=$('coaching');parent.append(node('p','유형은 학습을 돌아보는 참고 자료입니다. 능력·성적·진로를 단정하지 않으며, 공식 MBTI 검사를 제공하지 않습니다.'));
 const categories=[['introduction','MBTI 학습법 소개'],['group','네 가지 기질별 학습성향'],['type','16가지 유형별 학습법'],['subjects','과목별 학습전략'],['self','자기주도학습'],['time','시간관리'],['focus','집중력 관리'],['exam','시험 대비'],['parent','학부모 참고자료']];
 const form=node('form',undefined,'filters'),kind=field(form,'coachingCategory','학습코칭 주제','text',categories),type=field(form,'coachingType','나의 유형','text',[['','전체 유형'],...['ISTJ','ISFJ','INFJ','INTJ','ISTP','ISFP','INFP','INTP','ESTP','ESFP','ENFP','ENTP','ESTJ','ESFJ','ENFJ','ENTJ'].map(t=>[t,t])]);form.classList.add('coaching-filters');form.append(node('button','학습코칭 보기'));parent.append(form);const output=resultBox(parent,'coachingResults'),print=node('button','인쇄 · PDF 저장');print.type='button';print.hidden=true;print.textContent='인쇄';print.onclick=()=>window.print();const pdf=node('button','PDF 저장');pdf.type='button';pdf.hidden=true;const edit=node('button','원장 · 이 자료 편집');edit.type='button';edit.hidden=true;const feedback=resultBox(parent,'coachingActionStatus');parent.append(print,pdf,edit);const choices=node('div');choices.id='coachingChoices';choices.setAttribute('role','group');choices.setAttribute('aria-label','이 주제의 자료');output.before(choices);const typeTopics=['type','subjects','self','time','focus','exam'];let token=0,activeRecord=null,adminToken=0;function hideActions(){print.hidden=pdf.hidden=edit.hidden=true;activeRecord=null;++adminToken;feedback.textContent='';}pdf.onclick=()=>{const article=output.querySelector('article');if(!article)return;try{const blob=coachingPdf(article),url=URL.createObjectURL(blob),a=node('a');a.href=url;a.download='MBTI-'+(activeRecord?.slug||'coaching')+'.pdf';a.target='_blank';a.rel='noopener';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),120000);feedback.textContent='PDF를 생성했습니다. iPhone에서는 공유 메뉴에서 파일에 저장할 수 있습니다.';}catch{feedback.textContent='PDF를 만들지 못했습니다. 인쇄 또는 다시 시도를 이용하세요.';}};edit.onclick=()=>{if(activeRecord)document.dispatchEvent(new CustomEvent('edu:edit-mbti',{detail:{id:activeRecord.id}}));};
 function textSections(article,value,heading){if(!value)return;if(heading)article.append(node('h4',heading));if(typeof value==='string')article.append(node('p',value));else if(Array.isArray(value))for(const section of value){if(typeof section==='string')article.append(node('p',section));else if(section&&typeof section==='object'){if(section.title)article.append(node('h4',String(section.title)));if(section.body)article.append(node('p',String(section.body)));}}else if(typeof value==='object')for(const[title,body]of Object.entries(value)){article.append(node('h4',title));textSections(article,body);}}
 function render(record){const article=node('article',undefined,'content-record printable');article.append(node('h3',record.title));const c=record.content||{};if(c.subtitle)article.append(node('p',c.subtitle));const original=Array.isArray(c.sections)?c.sections:[];const visible=original.filter(s=>String(s?.id)!=='12'||record.kind!=='type'&&record.kind!=='group');
 const subjects=visible.filter(s=>['5','6','7','8','9'].includes(String(s?.id)));
 if(kind.value==='subjects'){textSections(article,subjects.length?subjects:c.subjects,'과목별 학습전략');}
 else if(['self','time','focus','exam'].includes(kind.value)){const keywords={self:/자기|계획|자율|자주/,time:/시간|계획|일정/,focus:/집중|환경|주의/,exam:/시험|복습|평가/};const pool=visible.length?visible:Array.isArray(c.coaching)?c.coaching:[];const matches=pool.filter(s=>keywords[kind.value].test(typeof s==='string'?s:`${s.title||''} ${s.body||''}`));if(matches.length){article.append(node('p','원문에서 해당 주제와 관련된 항목을 찾아 표시합니다.','source-note'));textSections(article,matches);}else article.append(node('p','이 자료에 해당 주제의 별도 항목이 없습니다. 유형별 학습법에서 전체 내용을 확인해 주세요.'));}
 else{if(c.body)textSections(article,c.body);textSections(article,c.overview,'학습성향');textSections(article,c.coaching,'학습코칭');textSections(article,c.subjects,'과목별 학습전략');textSections(article,c.groupIntroductions,'그룹 안내');textSections(article,visible);}
 if(record.updated_at)article.append(node('p','자료 확인: '+record.updated_at.slice(0,10),'source-note'));for(const p of article.querySelectorAll('p')){p.style.whiteSpace='pre-wrap';p.style.overflowWrap='anywhere';}output.replaceChildren(article);activeRecord=record;print.hidden=pdf.hidden=false;const check=++adminToken;db.rpc('edu_admin_context').then(r=>{if(check===adminToken&&activeRecord===record&&r.data?.is_admin===true)edit.hidden=false;}).catch(()=>{});}
 async function open(row,current){hideActions();empty(output,'학습자료를 확인하고 있습니다.');try{const r=await db.rpc('edu_public_get_mbti',{p_kind:row.kind,p_slug:row.slug});if(current!==token)return;if(r.error||!r.data?.record)throw r.error||Error('response');render(r.data.record);}catch{if(current===token)empty(output,'자료가 없거나 열람 권한이 없습니다. 로그인 상태와 공개 여부를 확인해 주세요.');}}
 function loginPrompt(){const box=node('div',undefined,'login-prompt');box.append(node('p','MBTI 학습코칭 자료는 회원 전용입니다. 로그인하면 바로 볼 수 있습니다.'));const go=node('button','로그인하기');go.type='button';go.onclick=()=>window.EduShell.go('my-page');box.append(go);output.replaceChildren(box);}
 async function load(){const current=++token;hideActions();choices.replaceChildren();type.parentElement.hidden=!typeTopics.includes(kind.value);empty(output,'공개 학습자료를 확인하고 있습니다.');const requested=['subjects','self','time','focus','exam'].includes(kind.value)?'type':kind.value;
  try{const r=await db.rpc('edu_public_list_mbti',{p_kind:requested});if(current!==token)return;if(unavailable(r.error)){empty(output,'검증된 콘텐츠 이전과 서버 적용을 준비하고 있습니다.');return;}if(r.error)throw r.error;const rows=r.data?.records;if(!Array.isArray(rows))throw Error('response');const selected=rows.filter(row=>requested!=='type'||!type.value||row.slug===type.value);if(!selected.length){const signedIn=await db.auth.getSession().then(x=>!!x.data?.session).catch(()=>false);if(current!==token)return;if(!signedIn){loginPrompt();return;}empty(output,'선택한 주제·유형의 자료가 아직 없습니다.');return;}if(selected.length===1){await open(selected[0],current);return;}const labels={'intro-learning':'MBTI 학습법 소개','intro-letter':'학생에게 전하는 편지'},tabs=[];const pick=(row,b)=>{for(const t of tabs)t.setAttribute('aria-pressed',String(t===b));return open(row,++token);};choices.append(node('p','이 주제의 자료 '+selected.length+'개 · 골라서 볼 수 있습니다.'));for(const row of selected){const b=node('button',labels[row.slug]||row.title);b.type='button';b.setAttribute('aria-pressed','false');b.onclick=()=>pick(row,b);tabs.push(b);choices.append(b);}tabs[0].setAttribute('aria-pressed','true');await open(selected[0],current);}
  catch{if(current===token)empty(output,'학습자료를 불러오지 못했습니다. 연결을 확인하고 다시 조회해 주세요.');}}
 kind.onchange=()=>load();type.onchange=()=>load();form.onsubmit=e=>{e.preventDefault();load();};return {load,clear:()=>{++token;hideActions();output.replaceChildren();}};
}
