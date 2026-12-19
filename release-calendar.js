import {$,node,field,resultBox,empty,source,unavailable} from './release-data.js?v=menuflow1';
export function setupCalendar(db){
 const parent=$('calendar'),form=node('form',undefined,'filters'),query=field(form,'calendarUniversityQuery','대학 일정 검색','search');query.maxLength=100;form.append(node('button','일정 대학 찾기'));const university=field(form,'calendarUniversity','일정을 볼 대학','text',[['','수능 · 공통 일정']]);parent.append(form);
 const commonCard=node('div',undefined,'calendar-overview'),calendarIntro=node('div',undefined,'calendar-overview-card');
 const briefing=node('a','최근 브리핑 보기');briefing.href='#briefings';
 const briefingCard=node('div',undefined,'calendar-overview-card');briefingCard.append(node('h3','주간 입시 브리핑'),briefing);
 commonCard.append(calendarIntro,briefingCard);parent.insertBefore(commonCard,form);
 const controls=node('div',undefined,'calendar-controls'),label=node('label','월간 달력 '),month=node('input');month.type='month';month.id='calendarMonth';month.value=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}).slice(0,7);label.append(month);controls.append(label);parent.append(controls);
 const grid=node('div',undefined,'calendar-grid');grid.setAttribute('aria-label','월간 입시 달력');parent.append(grid);const output=resultBox(parent,'monthEvents'),status=resultBox(parent,'calendarPublicStatus');let rows=[],revision=0,cacheKey='';
 const common=()=>$('calendarYear').value==='2028'?[{date:'2027-11-18',title:'수능',source:'https://www.korea.kr/news/policyNewsView.do?newsId=148943916',stage:'공식 공통 일정'},{date:'2027-12-10',title:'성적통지',source:'https://www.korea.kr/news/policyNewsView.do?newsId=148943916',stage:'공식 공통 일정'}]:[];
 function renderOverview(){
  calendarIntro.replaceChildren(node('h3','대학수학능력시험'));
  const event=common().find(row=>row.title==='수능');
  if(event){
   calendarIntro.append(node('p',event.date));
   source(calendarIntro,event.source,'공식 일정 확인');
  }else{
   calendarIntro.append(node('p','등록된 공통 일정이 없습니다.'));
   const guide=document.querySelector('#examCalendar a');
   if(guide)source(calendarIntro,guide.href,'교육부 수능 안내');
  }
 }
 function render(){renderOverview();if(!/^\d{4}-\d{2}$/.test(month.value))return;const[y,m]=month.value.split('-').map(Number);if(y<2020||y>2100)return;const events=[...common(),...rows].filter(row=>row.date.startsWith(month.value));grid.replaceChildren();for(const day of ['일','월','화','수','목','금','토'])grid.append(node('strong',day));for(let i=0;i<new Date(y,m-1,1).getDay();i++)grid.append(node('div'));
  for(let day=1;day<=new Date(y,m,0).getDate();day++){const date=`${month.value}-${String(day).padStart(2,'0')}`,today=events.filter(row=>row.date===date),cell=node('div',String(day),'calendar-day'+(today.length?' has-event':''));if(today.length)cell.append(node('small',today.slice(0,2).map(e=>e.title).join(' · ')));grid.append(cell);}
  output.replaceChildren();if(!events.length){empty(output,'이 달에 등록된 일정이 없습니다. 다른 달 또는 대학을 선택하세요.');return;}for(const event of events.sort((a,b)=>a.date.localeCompare(b.date))){const article=node('article',undefined,'content-record');article.append(node('h3',event.date+' · '+event.title),node('p',event.stage+' · 대학별 일정은 변경될 수 있으므로 최신 원문을 확인하세요.'));if(event.note)article.append(node('p',event.note));source(article,event.source);output.append(article);}}
 async function universities(){const current=++revision;status.textContent='대학 목록을 확인하고 있습니다.';try{let records=[],offset=0,more=true;while(more&&offset<1000){const r=await db.rpc('edu_public_list_universities',{p_query:query.value.trim(),p_limit:50,p_offset:offset});if(current!==revision)return;if(r.error)throw r.error;records.push(...r.data.records);more=r.data.has_more;offset+=50;}const old=university.value;university.replaceChildren(new Option('수능 · 공통 일정',''),...records.map(row=>new Option(row.name,row.id)));if([...university.options].some(o=>o.value===old))university.value=old;status.textContent=records.length?'대학을 선택하면 해당 대학의 논술·면접 일정을 조회합니다.':'공개 전형이 있는 대학이 없습니다.';}catch(error){if(current===revision)status.textContent=unavailable(error)?'대학 일정 조회는 서버 적용 준비 중입니다. 공통 일정은 확인할 수 있습니다.':'대학 목록을 불러오지 못했습니다.';}}
 async function load(){const key=university.value+'|'+$('calendarYear').value;if(key===cacheKey){render();return;}const current=++revision;rows=[];render();if(!university.value){cacheKey=key;status.textContent='공식 출처가 등록된 공통 일정입니다.';return;}status.textContent='공개 전형의 일정을 조회하고 있습니다.';
  try{let offset=0,more=true,records=[];while(more&&offset<1000){const r=await db.rpc('edu_public_list_programs',{p_filter:{admission_year:Number($('calendarYear').value),university_id:university.value},p_limit:20,p_offset:offset});if(current!==revision)return;if(r.error)throw r.error;records.push(...r.data.records);more=r.data.has_more;offset+=20;}
   for(const record of records)for(const[field,label]of [['essay_date','논술'],['interview_date','면접']])if(/^\d{4}-\d{2}-\d{2}$/.test(record[field]||''))rows.push({date:record[field],title:`${record.university} ${record.unit} ${label}`,source:record.source?.source_url,stage:record.doc_stage==='guideline'?'모집요강 기준':'시행계획 기준 · 변경 가능',note:record.schedule_note});cacheKey=key;render();status.textContent=more?'일정 조회가 1,000건을 초과했습니다. 일부 일정일 수 있으므로 대학 원문을 확인하세요.':rows.length?'공개 전형에 입력된 논술·면접일입니다. 시간과 장소는 원문을 확인하세요.':'이 대학의 공개 전형에 등록된 논술·면접일이 없습니다.';
  }catch(error){if(current===revision)status.textContent=unavailable(error)?'대학 일정 조회는 서버 적용 준비 중입니다.':'일정을 불러오지 못했습니다. 다시 시도해 주세요.';}}
 form.onsubmit=e=>{e.preventDefault();universities();};university.onchange=load;month.onchange=render;$('calendarYear').addEventListener('change',load);const reload=node('button','일정 다시 조회');reload.type='button';reload.onclick=()=>{cacheKey='';load();};parent.append(reload);render();
}
