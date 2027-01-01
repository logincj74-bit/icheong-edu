import {node,field,resultBox,empty,programTypes,safeSource,unavailable,admissionReviewLabels,sourceRelationLabels} from './release-data.js?v=cmp119';
import {setupResultsImport} from './release-results-import.js?v=cmp119';
import {convert as convertCsv,PROGRAM_COLUMNS} from './admissions-csv.js?v=cmp119';
const E=(name,label,type='text',required=false,choices)=>({name,label,type,required,choices});
const choices=values=>values.map(v=>Array.isArray(v)?v:[v,v]);
const schema={
 university:[E('name','대학명','text',true),E('region','지역'),E('homepage_url','대학 홈페이지','url'),E('admission_url','입학처 홈페이지','url')],
 source:[E('university','대학명'),E('admission_year','학년도','number',true),E('title','출처 제목','text',true),E('source_url','공식 원문 URL','url',true),E('announced_on','발표일','date'),E('verified_at','최종 확인일','date'),E('publisher','발표기관','text',true,choices([['university','대학 입학처'],['kcue','대교협'],['moe','교육부'],['adiga','어디가'],['kice','평가원'],['other','기타']])),E('doc_kind','자료 종류','text',true,choices([['plan','시행계획'],['guideline','모집요강'],['result','입시결과'],['notice','공지'],['other','기타']]))],
 program:[E('university_id','대학','text',true),E('admission_year','학년도','number',true),E('campus','캠퍼스'),E('unit','모집단위','text',true),E('round','모집 시기','text',true,[['susi','수시'],['jeongsi','정시']]),E('program_type','전형 종류','text',true,programTypes.slice(1)),E('program_name','전형명','text',true),E('quota','모집인원 (미확인은 빈칸)','number'),E('method','전형방법','textarea'),E('csat_minimum','수능최저','textarea'),E('essay_date','논술일','date'),E('interview_date','면접일','date'),E('schedule_note','일정 설명','textarea'),E('doc_stage','자료 단계','text',true,[['plan','시행계획'],['guideline','모집요강']]),E('source_id','공식 출처','text',true),E('verified_on','최종 확인일','date')],
 change:[E('program_id','전형 ID','text',true),E('field','변경 항목','text',true),E('before_value','변경 전','textarea'),E('after_value','변경 후','textarea'),E('source_id','공식 출처','text',true),E('announced_on','발표일','date'),E('note','변경 안내','textarea')],
 briefing:[E('week_start','기준 주 월요일','date',true),E('title','브리핑 제목','text',true),E('body','브리핑 본문','textarea',true),E('source_links','공식 출처 (한 줄에 제목 | HTTPS 주소)','textarea'),E('admission_year','학년도','number'),E('universities','관련 대학 (한 줄에 한 대학)','textarea')],
 mbti:[E('kind','콘텐츠 종류','text',true,[['introduction','소개'],['group','그룹 학습성향'],['type','유형별 학습법'],['parent','학부모 자료'],['operation','원장 운영 참고']]),E('slug','자료 식별 이름','text',true),E('title','자료 제목','text',true),E('audience','공개 범위','text',true,[['members','로그인 회원'],['public','비로그인 포함 전체'],['admin','원장만']]),E('sort_order','표시 순서','number',true)]
};
const reviewFields = {
 program: [
  E('review_status', '검토 상태', 'text', true, Object.entries(admissionReviewLabels)),
  E('source_page', '원문 쪽 번호 (예: 12, 12-13, 14,31)'),
  E('source_excerpt', '원문 확인 근거 (원장만 열람)', 'textarea'),
  E('doc_version', '문서 버전'),
  E('correction_notice', '정정 공지 있음', 'checkbox')
 ],
 source: [
  E('attachment_id', '첨부파일 식별자'),
  E('doc_version', '문서 버전'),
  E('file_sha256', '파일 SHA-256 지문'),
  E('corrected_on', '정정 발표일', 'date'),
  E('supersedes_source_id', '이전 출처'),
  E('supersede_relation', '이전 출처와의 관계', 'text', false, [['', '관계 선택'], ...Object.entries(sourceRelationLabels)])
 ]
};
const verifiedStatuses = ['verified', 'correction_confirmed', 'change_applied'];
const held = status => ['source_conflict', 'needs_university'].includes(status);
const holdMessage = status => (admissionReviewLabels[status] || '원문 불일치 또는 대학 확인 필요') + ' 상태의 자료는 게시할 수 없습니다.';
const coreFields = [
 'university_id', 'admission_year', 'campus', 'unit', 'round', 'program_type', 'program_name', 'quota',
 'method', 'csat_minimum', 'essay_date', 'interview_date', 'schedule_note', 'doc_stage', 'source_id',
 'doc_version', 'source_page', 'source_excerpt'
];
const reviewLengths = {source_page:40, source_excerpt:2000, doc_version:80, attachment_id:200, file_sha256:64};

function inputValue(input){
 const value = input.value.trim();
 if(input.type === 'checkbox')return input.checked;
 if(input.type === 'number')return value === '' ? null : Number(value);
 return value || null;
}

function needsReconfirmation(editor, record){
 return verifiedStatuses.includes(record?.review_status)
  && verifiedStatuses.includes(editor.elements.review_status?.value)
  && coreFields.some(name => inputValue(editor.elements[name]) !== (record[name] ?? null));
}

async function hasReviewFields(db){
 // Limit zero checks the schema even when there are no published or draft records.
 const {error} = await db.from('edu_admission_sources').select('supersede_relation').limit(0);
 if(!error)return true;
 if(['42703','PGRST204'].includes(error.code) || unavailable(error))return false;
 throw error;
}

export function setupReleaseAdmin(db,parent){
 const section=node('div');section.innerHTML='<h3>입시·학습 콘텐츠 관리</h3><p>초안 저장과 공개를 분리합니다. 게시 중인 글을 수정하면 초안으로 돌아가므로 검토 후 다시 게시하세요. 학생 개인정보를 입력하지 마세요.</p>';parent.append(section);
 const controls=node('div',undefined,'filters'),kind=field(controls,'releaseManageKind','관리할 자료','text',[['university','대학 정보'],['source','공식 출처'],['program','입시 전형'],['briefing','주간 브리핑'],['mbti','MBTI 학습코칭']]),state=field(controls,'releaseManageState','자료 상태','text',[['draft','초안'],['published','게시 중'],['trashed','휴지통']]);section.append(controls);
 const reload=node('button','콘텐츠 관리 조회'),create=node('button','새 자료 작성');reload.type=create.type='button';create.disabled=true;section.append(reload,create);const emptyTrash=node('button','휴지통 비우기','danger');emptyTrash.type='button';emptyTrash.id='releaseEmptyTrash';emptyTrash.hidden=true;section.append(emptyTrash);const status=resultBox(section,'releaseManageStatus'),list=resultBox(section,'releaseManageList');
 const editor=node('form');editor.id='releaseContentForm';editor.hidden=true;const heading=node('h4','자료 편집'),fields=node('div');const save=node('button','콘텐츠 초안 저장'),cancel=node('button','편집 취소');cancel.type='button';editor.append(heading,fields,save,cancel);const editorStatus=resultBox(editor,'releaseContentStatus');section.append(editor);
 const importer = setupAdmissionsImport(db, section);
 const resultsImporter = setupResultsImport(db, section);
 const previous=node('button','이전 콘텐츠 목록'),next=node('button','다음 콘텐츠 목록');previous.type=next.type='button';previous.hidden=next.hidden=true;section.append(previous,next);
 let owner=null,epoch=0,request=0,editRequest=0,offset=0,edit=null,editingKind=null,busy=false,lookups={university:[],source:[]},allowed=false,reviewEnabled=false,activeFields=[];
 function errorText(error){
  if(error.message==='program_in_use')return '회원의 목표 대학에 저장된 전형이라 지울 수 없습니다. 휴지통에 그대로 두세요.';
  if(error.message==='review_hold')return holdMessage();
  if(error.message==='review_evidence_required')return '원문 쪽 번호와 확인 근거를 모두 입력해 주세요.';
  return unavailable(error)?'이 관리 기능은 서버 적용 준비 중입니다.':error.code==='40001'?'다른 기기에서 먼저 수정했습니다. 입력을 유지했습니다. 최신 목록을 확인한 뒤 다시 편집하세요.':error.code==='42501'?'원장 권한을 확인하세요.':error.code==='23505'?'같은 자료나 같은 주의 브리핑이 이미 있습니다.':error.code==='23503'?'대학·공식 출처 연결을 확인하세요. 연결된 전형이 있는 대학은 삭제할 수 없습니다.':error.code==='P0002'?'자료가 없거나 이미 처리되었습니다. 목록을 다시 조회하세요.':error.message==='record_trashed'?'휴지통 자료를 먼저 초안으로 복원하세요.':error.hint||'입력값과 자료 상태를 확인하세요.';}
 function close(){++editRequest;editor.hidden=true;edit=null;editingKind=null;fields.replaceChildren();editor.oninput=null;editor.onchange=null;window.EduDrafts?.saved(editor);}
 function listCall(k=kind.value,start=offset){if(k==='briefing')return db.rpc('edu_admin_list_briefings',{p_state:state.value,p_limit:20,p_offset:start});if(k==='mbti')return db.rpc('edu_admin_list_mbti',{p_state:state.value,p_kind:null,p_limit:20,p_offset:start});return db.rpc('edu_admin_list_admissions',{p_kind:k,p_filter:k==='program'?{state:state.value}:{},p_limit:20,p_offset:start});}
 async function lookup(which){const records=[];let offset=0,more=true;while(more&&offset<1000){const r=await db.rpc('edu_admin_list_admissions',{p_kind:which,p_filter:{},p_limit:20,p_offset:offset});if(r.error)throw r.error;records.push(...r.data.records);more=r.data.has_more;offset+=20;}return records;}
 function contentFields(content){const titles={title:'제목',subtitle:'소개',overview:'학습성향',coaching:'학습코칭',subjects:'과목별 전략',groupIntroductions:'그룹 소개',body:'본문',sections:'학습 항목'};const textareas=[];const walk=(value,path=[])=>{if(typeof value==='string'&&!['format','category'].includes(path.at(-1))){const label=path.map(k=>typeof k==='number'?`${k+1}번`:titles[k]||k).join(' · ')||'본문';const l=node('label',label),area=node('textarea');area.rows=4;area.value=value;area.name='content-'+textareas.length;l.append(area);fields.append(l);textareas.push({area,path});}else if(Array.isArray(value))value.forEach((v,i)=>walk(v,[...path,i]));else if(value&&typeof value==='object')Object.entries(value).forEach(([k,v])=>walk(v,[...path,k]));};walk(content);return textareas;}
 async function open(record=null,k=kind.value){if(busy||!allowed)return;if(k==='source'&&record?.published){status.textContent='공개 중인 출처는 먼저 출처 공개를 취소한 뒤 수정하세요. 연결된 전형의 공개 조회에도 영향을 줄 수 있습니다.';return;}if(window.EduDrafts?.dirty()&&!window.EduDrafts.confirmLeave())return;const version=epoch;close();const current=editRequest;
  try{if(k==='program'||k==='change'){const [u,s]=await Promise.all([lookup('university'),lookup('source')]);if(version!==epoch||current!==editRequest)return;lookups={university:u,source:s};}
   if(k==='source'&&reviewEnabled){
    const rows=await lookup('source');if(version!==epoch||current!==editRequest)return;lookups.source=rows;
   }if(version!==epoch||current!==editRequest)return;
   editingKind=k;edit=record;fields.replaceChildren();heading.textContent=record?'자료 수정':'새 자료 작성';save.textContent=['university','source','change'].includes(k)?'콘텐츠 정보 저장':'콘텐츠 초안 저장';let content=structuredClone(record?.content||{format:'text',body:''}),contentAreas=[];
   activeFields=reviewEnabled&&reviewFields[k]?[...schema[k],...reviewFields[k]]:schema[k];
   if(reviewFields[k]&&!reviewEnabled)fields.append(node('p','검토·문서 관리 항목은 서버 적용 후 사용할 수 있습니다.','source-note'));
   for(const f of activeFields){let options=f.choices;if(f.name==='university_id')options=[['','대학 선택'],...lookups.university.map(r=>[r.id,r.name])];if(f.name==='source_id')options=[['','출처 선택'],...lookups.source.map(r=>[r.id,`${r.admission_year} · ${r.title}`])];if(f.name==='supersedes_source_id')options=[['','연결 없음'],...lookups.source.filter(r=>r.id!==record?.id).map(r=>[r.id,`${r.admission_year} · ${r.title}`])];
    let value=record?.[f.name]??(f.name==='sort_order'?0:f.name==='review_status'?'unconfirmed':'');if(f.name==='source_links')value=(record?.source_links||[]).map(s=>typeof s==='string'?`공식 출처 | ${s}`:`${s.title} | ${s.url}`).join('\n');if(f.name==='universities')value=(record?.universities||[]).join('\n');if(f.type==='date'&&value)value=String(value).slice(0,10);
    let input;if(f.type==='textarea'){const label=node('label',f.label);input=node('textarea');input.rows=f.name==='body'?12:4;input.name=f.name;label.append(input);fields.append(label);}else{input=field(fields,'manage-'+f.name,f.label,f.type,options);input.name=f.name;}if(options&&value&&!options.some(([v])=>v===value))input.add(new Option('기존 연결 · '+value,value));if(f.type==='checkbox')input.checked=value===true;else input.value=value;
    if(reviewLengths[f.name])input.maxLength=reviewLengths[f.name];
    input.required=f.required;if(f.type==='number'){input.step='1';if(f.name==='admission_year'){input.min='2025';input.max='2100';}if(f.name==='quota')input.min='0';}if(f.name==='slug')input.placeholder='유형 자료는 INTJ 등 4글자, 그 외 영문·숫자·하이픈';if(f.name==='title')input.maxLength=k==='mbti'?200:120;}
   if(k==='program'&&reviewEnabled){
    const confirmationLabel=node('label');
    const confirmation=node('input');confirmation.type='checkbox';confirmation.name='reconfirmReview';
    confirmationLabel.append(confirmation,document.createTextNode(' 변경한 내용을 공식 원문과 대조하여 재검증했습니다.'));
    const confirmationGroup=node('div');
    confirmationGroup.append(node('p','확인 없이 저장하면 검토 상태가 미확인으로 바뀝니다.','source-note'),confirmationLabel);
    fields.append(confirmationGroup);
    const updateReview = event => {
     const inputs=editor.elements,status=inputs.review_status.value;
     inputs.source_page.required=inputs.source_excerpt.required=held(status);
     confirmationGroup.hidden=!needsReconfirmation(editor,record);
     if(confirmationGroup.hidden || coreFields.includes(event?.target.name) || event?.target.name==='review_status'){
      confirmation.checked=false;
     }
    };
    editor.oninput=editor.onchange=updateReview;
    updateReview();
   }
   if(k==='mbti')contentAreas=contentFields(content);
   editor._content=()=>{for(const{area,path}of contentAreas){let target=content;for(const key of path.slice(0,-1))target=target[key];target[path.at(-1)]=area.value;}return content;};
   if(k==='mbti')editor.elements.kind.addEventListener('change',()=>{if(editor.elements.kind.value==='operation')editor.elements.audience.value='admin';});editorStatus.textContent='';editor.hidden=false;fields.querySelector('input,textarea,select')?.focus();
  }catch(error){if(version===epoch&&current===editRequest)status.textContent=errorText(error);}}
 async function load(){const current=++request,version=epoch;create.disabled=true;state.disabled=['university','source'].includes(kind.value);if(!owner){empty(list,'원장 계정으로 로그인해 주세요.');return;}status.textContent='관리 API를 확인하고 있습니다.';importer.hide();
  try{const role=await db.rpc('edu_admin_context');if(version!==epoch||current!==request)return;if(role.error||role.data?.is_admin!==true)throw {code:'42501'};const r=await listCall();if(version!==epoch||current!==request)return;if(r.error)throw r.error;if(!Array.isArray(r.data?.records))throw Error('response');
   reviewEnabled=false;
   if(reviewFields[kind.value]){
    const supportsReview=await hasReviewFields(db);
    if(version!==epoch||current!==request)return;
    reviewEnabled=supportsReview;
    importer.show();
   }
   allowed=true;create.disabled=false;list.replaceChildren();status.textContent=r.data.records.length?'관리 API 연결 확인':'선택한 상태의 자료가 없습니다.';
   for(const record of r.data.records){const k=kind.value,article=node('article',undefined,'content-record');article.append(node('h4',record.name||record.title||`${record.university} · ${record.unit} · ${record.program_name}`),node('p',`버전 ${record.version} · ${record.state|| (record.published?'게시 중':'비공개')}`));if(k==='program'){
     article.append(node('p','검토 상태 · '+(admissionReviewLabels[record.review_status]||'미확인'),'source-note'));
     if(held(record.review_status))article.append(node('p',holdMessage(record.review_status),'source-note'));
     if(!record.review_status||record.review_status==='unconfirmed')article.append(node('p','게시 전 공식 원문을 확인해 주세요.','source-note'));
    }
    if(k==='source'&&reviewEnabled)article.append(node('p',sourceRelationLabels[record.supersede_relation]||'이전 문서 연결 없음','source-note'));
    if(record.state!=='trashed'&&!record.trashed_at){const b=node('button','콘텐츠 수정');b.type='button';b.onclick=()=>open(record,k);article.append(b);}let actions=[];if(k==='university')actions=[['delete','대학 정보 삭제']];else if(k==='source')actions=[[record.published?'unpublish':'publish',record.published?'출처 공개 취소':'출처 공개']];else{const published=record.state==='published'||record.published===true,trashed=record.state==='trashed'||!!record.trashed_at;actions=trashed?[['restore','초안으로 복원'],...(['mbti','briefing','program'].includes(k)?[['purge','영구삭제']]:[])]:published?[['unpublish','게시 취소'],['trash','휴지통으로 이동']]:[['publish','게시'],['trash','휴지통으로 이동']];}
    for(const[action,label]of actions){const b=node('button',label);b.type='button';b.className='alt';b.disabled=k==='program'&&action==='publish'&&held(record.review_status);
     b.onclick=()=>{
      if(b.disabled)return;
      const unconfirmed=k==='program'&&action==='publish'&&!verifiedStatuses.includes(record.review_status);
      const prompt=unconfirmed
       ? '이 자료는 아직 공식 원문 검증이 완료되지 않았습니다. 미확인 상태로 공개할지 원장 확인이 필요합니다. 그래도 게시할까요?'
       : action==='purge'?'영구삭제하면 이력도 삭제되며 복구할 수 없습니다. 계속할까요?'
       : action==='publish'?'검토한 자료를 공개할까요? 전체 공개 자료는 비로그인 방문자도 볼 수 있습니다.'
       : label+'할까요?';
      if(confirm(prompt)&&(action!=='purge'||confirm('정말 영구삭제합니다. 되살릴 수 없습니다. 계속할까요?')))mutate(k,record,action);
     };article.append(b);}if(k==='program'){const b=node('button','변경 기록 추가');b.type='button';b.onclick=()=>open({program_id:record.id},'change');article.append(b);}list.append(article);
   }next.hidden=!r.data.has_more;previous.hidden=offset===0;emptyTrash.hidden=!(state.value==='trashed'&&['briefing','program'].includes(kind.value)&&r.data.records.length>0);
  }catch(error){if(version===epoch&&current===request){allowed=false;list.replaceChildren();status.textContent=errorText(error);}}}
 async function mutate(k,record,action,values){if(busy||!owner)return;const account=owner,version=epoch;busy=true;save.disabled=true;const args={p_id:record?.id??null,p_expected_version:record?.id?record.version:null};let rpc;
  if(action==='save'){args.p_values=values;rpc=k==='briefing'?'edu_admin_save_briefing':k==='mbti'?'edu_admin_save_mbti':'edu_admin_save_admission';if(!['briefing','mbti'].includes(k))args.p_kind=k;}
  else if(action==='purge'&&(k==='briefing'||k==='program'))rpc=k==='briefing'?'edu_admin_purge_briefing':'edu_admin_purge_program';
  else{args.p_action=action;rpc=k==='briefing'?'edu_admin_briefing_action':k==='mbti'?'edu_admin_mbti_action':'edu_admin_admission_action';if(!['briefing','mbti'].includes(k))args.p_kind=k;}
  try{const r=await db.rpc(rpc,args);if(account!==owner||version!==epoch)return;if(r.error)throw r.error;if(r.data?.status!=='ok')throw Error('response');close();
   await load();
   if(account===owner&&version===epoch){
    if(r.data.record?.review_reset===true){
     const message='재검토 필요 · 핵심 정보가 변경되어 검토 상태가 미확인으로 전환되었습니다.';
     status.textContent=allowed?message:message+' '+status.textContent;
    }else if(allowed)status.textContent='처리했습니다. 저장한 글은 공개 전 초안인지 확인하세요.';
   }}catch(error){if(account===owner&&version===epoch){editorStatus.textContent=errorText(error);status.textContent=errorText(error);}}finally{busy=false;save.disabled=false;}}
 editor.onsubmit=e=>{e.preventDefault();if(!editor.reportValidity()||!editingKind||!allowed)return;const k=editingKind,values={};try{for(const f of activeFields){const value=inputValue(editor.elements[f.name]);values[f.name]=value;if(f.type==='url'&&value&&!safeSource(value))throw Error('URL은 HTTPS 주소만 입력해 주세요.');}if(k==='program'&&Object.hasOwn(values,'review_status')){
   if(held(values.review_status)&&(!values.source_page||!values.source_excerpt))throw Error('원문 쪽 번호와 확인 근거를 모두 입력해 주세요.');
   if(values.source_page&&!/^[0-9]+(\s*[-~,]\s*[0-9]+)*$/.test(values.source_page))throw Error('원문 쪽 번호를 12, 12-13 또는 14,31 형식으로 입력해 주세요.');
   if(needsReconfirmation(editor,edit)&&editor.elements.reconfirmReview.checked)values.review_confirmed=true;
  }
  if(k==='source'&&Object.hasOwn(values,'supersede_relation')){
   if(Boolean(values.supersedes_source_id)!==Boolean(values.supersede_relation))throw Error('이전 출처와 문서 관계를 함께 선택해 주세요.');
   if(values.file_sha256&&!/^[0-9a-f]{64}$/i.test(values.file_sha256))throw Error('SHA-256 지문은 64자리 16진수로 입력해 주세요.');
  }
  if(k==='briefing'){values.body=editor.elements.body.value;values.universities=(values.universities||'').split('\n').map(v=>v.trim()).filter(Boolean);values.source_links=(values.source_links||'').split('\n').filter(v=>v.trim()).map(line=>{const i=line.indexOf('|');const title=line.slice(0,i).trim(),url=line.slice(i+1).trim();if(i<1||!safeSource(url))throw Error('출처를 제목 | HTTPS 주소로 입력해 주세요.');return {title,url};});}if(k==='mbti')values.content=editor._content();if(k==='university'&&edit?.id&&!confirm('대학 정보를 수정하면 연결된 공개 전형의 대학 정보도 바뀔 수 있습니다. 저장할까요?'))return;mutate(k,edit,'save',values);}catch(error){editorStatus.textContent=error.message;}};
 cancel.onclick=()=>{if(!busy&&(!window.EduDrafts?.dirty()||window.EduDrafts.confirmLeave()))close();};create.onclick=()=>open();reload.onclick=()=>{if(!busy)load();};emptyTrash.onclick=async()=>{if(busy||!owner)return;const k=kind.value;if(!['briefing','program'].includes(k))return;
  const what=k==='briefing'?'주간 브리핑':'입시 전형';
  if(!confirm(`휴지통의 ${what}을(를) 모두 영구삭제할까요? 되살릴 수 없습니다.`)||!confirm('정말 휴지통을 비웁니다. 계속할까요?'))return;
  busy=true;emptyTrash.disabled=true;
  try{const r=await db.rpc(k==='briefing'?'edu_admin_empty_briefing_trash':'edu_admin_empty_program_trash');if(r.error)throw r.error;
   await load();status.textContent=`휴지통에서 ${r.data?.deleted??0}건을 영구삭제했습니다.`+(r.data?.kept?` 회원이 저장한 전형 ${r.data.kept}건은 남겨 두었습니다.`:'');}
  catch(error){status.textContent=errorText(error);}finally{busy=false;emptyTrash.disabled=false;}};kind.onchange=state.onchange=()=>{if(busy)return;if(window.EduDrafts?.dirty()&&!window.EduDrafts.confirmLeave())return;close();offset=0;load();};next.onclick=()=>{if(!busy){offset+=20;load();}};previous.onclick=()=>{if(!busy){offset=Math.max(0,offset-20);load();}};
 let authSequence=0;function auth(user){++epoch;++request;owner=user?.id||null;allowed=false;reviewEnabled=false;importer.reset();resultsImporter.reset();if(owner)resultsImporter.show();close();list.replaceChildren();status.textContent='';create.disabled=true;}
 document.addEventListener('edu:edit-mbti',async e=>{const id=e.detail?.id;if(!id||busy||!owner)return;const version=epoch;try{const role=await db.rpc('edu_admin_context');if(version!==epoch||role.error||role.data?.is_admin!==true)return;let match=null;for(let at=0;at<1000&&!match;at+=20){const r=await db.rpc('edu_admin_list_mbti',{p_state:'published',p_kind:null,p_limit:20,p_offset:at});if(version!==epoch)return;if(r.error)throw r.error;match=r.data?.records?.find(x=>x.id===id);if(!r.data?.has_more)break;}if(!match)throw {code:'P0002'};window.EduShell.go('my-page');kind.value='mbti';state.value='published';offset=0;allowed=true;await open(match,'mbti');editor.scrollIntoView({block:'start'});}catch(error){status.textContent=errorText(error);window.EduShell.go('my-page');section.scrollIntoView({block:'start'});}});
 document.addEventListener('edu:auth',e=>{++authSequence;auth(e.detail);});const initial=authSequence;db.auth.getUser().then(r=>{if(initial===authSequence)auth(r.data?.user);}).catch(()=>{});
}

const importReviewLabels = {
 file_sha256: '파일 SHA-256 지문',
 review_status: '검토 상태',
 source_page: '원문 쪽 번호',
 source_excerpt: '원문 확인 근거',
 doc_version: '문서 버전',
 correction_notice: '정정 공지',
 attachment_id: '첨부파일 식별자',
 corrected_on: '정정 발표일',
 supersedes_source_id: '이전 출처',
 supersede_relation: '문서 관계'
};

function renderImportResult(output, result){
 output.replaceChildren();
 const messages = {
  invalid: '행 오류가 있어 묶음 전체가 취소되었습니다.',
  dry_run: '미리보기를 완료했습니다. 아직 저장된 자료가 없습니다.',
  ok: '일괄 등록을 완료했습니다. 새 전형은 초안으로 저장되었습니다.'
 };
 output.append(node('p', messages[result.status]));
 const sectionLabels = {universities:'대학', sources:'출처', programs:'전형', changes:'변경 기록'};
 const countLabels = {created:'신규', existing:'기존', unchanged:'동일', conflict:'충돌'};
 for(const [section, counts] of Object.entries(result.counts || {})){
  const summary = Object.entries(counts).map(([key, count]) => (countLabels[key] || key)+' '+count+'건');
  output.append(node('p', (sectionLabels[section] || section)+' · '+summary.join(' · ')));
 }
 for(const error of result.errors || []){
  const label = (sectionLabels[error.section] || error.section)+' '+error.row+'행';
  if(error.message==='source_file_changed'){
   const block=node('article',undefined,'content-record');
   block.append(node('h5',label+' · 같은 주소의 파일 지문이 다릅니다.'));
   if(error.detail?.stored_sha256 && error.detail?.input_sha256){
    const table=node('table'), head=node('tr'), values=node('tr'), body=node('tbody'), heading=node('thead');
    table.className='admission-fingerprints';
    for(const [name, hash] of [['저장된 지문',error.detail.stored_sha256],['입력한 지문',error.detail.input_sha256]]){
     const th=node('th',name);th.scope='col';head.append(th);
     const td=node('td');td.append(node('code',hash));values.append(td);
    }
    heading.append(head);body.append(values);table.append(heading,body);block.append(table);
   }
   output.append(block);
  }else{
   const message = error.message==='review_hold_not_importable' ? '보류 상태는 개별 초안으로 저장해 주세요.' : error.message;
   output.append(node('p',label+' · '+message));
  }
 }
 for(const conflict of result.conflicts || []){
  const item=node('article',undefined,'content-record');
  item.append(node('h5',(sectionLabels[conflict.section] || conflict.section)+' '+conflict.row+'행 · 기존 자료와 다름'));
  if(conflict.key)item.append(node('p',conflict.key));
  const fields=node('ul');
  for(const key of conflict.fields || []){
   const li=node('li');
   li.append(Object.hasOwn(importReviewLabels,key) ? node('strong',importReviewLabels[key]) : document.createTextNode(key));
   fields.append(li);
  }
  item.append(fields);output.append(item);
 }
}

function setupAdmissionsImport(db, section){
 const panel=node('details',undefined,'content-record');
 const summary=node('summary','공식 입시자료 일괄 등록');
 const label=node('label','가져올 JSON');
 const input=node('textarea');input.rows=8;input.spellcheck=false;
 label.append(input);
 const preview=node('button','일괄 등록 미리보기'),apply=node('button','미리본 초안 등록');
 preview.type=apply.type='button';
 const output=resultBox(panel,'admissionImportStatus');
 // CSV 3종 중 programs.csv(+changes.csv)를 파일로 고르면 명령줄 변환기와 같은 규칙으로 JSON을 만든다. 등록은 기존 미리보기→확인 절차 그대로.
 const csvRow=node('div',undefined,'csv-tools');
 const pLabel=node('label','programs.csv'),pFile=node('input');pFile.type='file';pFile.accept='.csv,text/csv';pLabel.append(pFile);
 const cLabel=node('label','changes.csv (선택)'),cFile=node('input');cFile.type='file';cFile.accept='.csv,text/csv';cLabel.append(cFile);
 const conv=node('button','CSV 변환','alt'),exp=node('button','현재 전형 CSV 내보내기','alt');conv.type=exp.type='button';
 const csvNote=node('p',undefined,'source-note');csvNote.setAttribute('aria-live','polite');
 csvRow.append(pLabel,cLabel,conv,exp);
 conv.onclick=async()=>{csvNote.textContent='';if(!pFile.files[0]){csvNote.textContent='programs.csv 파일을 골라 주세요.';return;}
  try{const programs=await pFile.files[0].text(),changes=cFile.files[0]?await cFile.files[0].text():'';const {payload,errors,warnings}=convertCsv({programs,changes});
   if(errors.length){csvNote.textContent=`변환 오류 ${errors.length}건 — 고친 뒤 다시 변환하세요: `+errors.slice(0,8).join(' / ')+(errors.length>8?' …':'');return;}
   input.value=JSON.stringify(payload,null,1);clear();csvNote.textContent=`변환 완료: 전형 ${payload.programs.length}행, 변경 ${payload.changes.length}행${warnings.length?' · 참고 '+warnings.length+'건':''}. 이제 '일괄 등록 미리보기'로 신규·수정·중복을 확인하세요.`;
  }catch{csvNote.textContent='CSV 파일을 읽지 못했습니다. UTF-8 CSV인지 확인해 주세요.';}};
 exp.onclick=async()=>{exp.disabled=true;csvNote.textContent='전형 자료를 모으고 있습니다.';
  try{const rows=[];for(let off=0;off<5000;off+=20){const r=await db.rpc('edu_admin_list_admissions',{p_kind:'program',p_filter:{},p_limit:20,p_offset:off});if(r.error)throw r.error;rows.push(...(r.data?.records||[]));if(!r.data?.has_more)break;}
   const esc=v=>{if(v===null||v===undefined)return '';const t=typeof v==='object'?JSON.stringify(v):String(v);return /[",\n\r]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t;};
   const pick=(r,c)=>{const v=r[c]??r.source?.[c];return c==='university'&&v&&typeof v==='object'?v.name:v;};
   const csv='\ufeff'+[PROGRAM_COLUMNS.join(','),...rows.map(r=>PROGRAM_COLUMNS.map(c=>esc(pick(r,c))).join(','))].join('\r\n');
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download=`icheong-programs-${new Date().toISOString().slice(0,10)}.csv`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
   csvNote.textContent=`내보내기 완료: 전형 ${rows.length}행 (백업용, 읽기만 했습니다).`;
  }catch{csvNote.textContent='내보내지 못했습니다. 다시 시도해 주세요.';}finally{exp.disabled=false;}};
 panel.prepend(summary,node('p','programs.csv를 골라 변환하거나, 변환한 JSON을 붙여 넣고 미리보기를 확인하세요. 기존 자료는 지우거나 덮어쓰지 않고, 같은 전형은 서버가 중복·충돌로 알려 줍니다.'),csvRow,csvNote,label,preview,apply);
 panel.hidden=true;apply.disabled=true;
 section.append(panel);
 let sequence=0, working=false, previewed=null;
 function clear(){
  sequence++;working=false;previewed=null;preview.disabled=false;apply.disabled=true;output.replaceChildren();
 }
 input.oninput=clear;
 async function run(dryRun){
  if(working||panel.hidden)return;
  const raw=input.value.trim();
  let payload;
  try{
   payload=JSON.parse(raw);
   if(!payload||Array.isArray(payload)||typeof payload!=='object')throw Error();
  }catch{
   clear();
   output.textContent='가져올 JSON 객체를 확인해 주세요.';return;
  }
  if(!dryRun&&(previewed!==raw||!confirm('미리본 공식 입시자료를 초안으로 등록할까요?')))return;
  const current=++sequence;
  working=true;previewed=null;preview.disabled=apply.disabled=input.disabled=true;
  output.textContent=dryRun?'입력 자료를 확인하고 있습니다.':'초안을 등록하고 있습니다.';
  try{
   const {data,error}=await db.rpc('edu_admin_import_admissions',{p_payload:payload,p_dry_run:dryRun});
   if(current!==sequence)return;
   if(error)throw error;
   if(!['invalid',dryRun?'dry_run':'ok'].includes(data?.status))throw Error('response');
   renderImportResult(output,data);
   if(data.status==='dry_run'&&!data.errors?.length)previewed=raw;
  }catch(error){
   if(current===sequence)output.textContent=unavailable(error)
    ? '일괄 등록 기능은 서버 적용 준비 중입니다.'
    : '일괄 등록 결과를 확인하지 못했습니다. 목록을 조회하거나 다시 미리보기를 실행하세요.';
  }finally{
   if(current===sequence){
    working=false;preview.disabled=input.disabled=false;apply.disabled=previewed===null;
   }
  }
 }
 preview.onclick=()=>run(true);apply.onclick=()=>run(false);
 return {
  show(){panel.hidden=false;},
  hide(){panel.hidden=true;},
  reset(){clear();input.value='';input.disabled=false;panel.open=false;panel.hidden=true;}
 };
}
