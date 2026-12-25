// 입결 열람: 유료 상담 신청 → 원장 승인 → 원장이 정한 상담 기간(수시·정시)에만 전체 대학 입결을 보여 준다.
// 권한 판단은 모두 서버 함수(edu_member_list_results 등)가 한다. 화면은 결과만 보여 준다.
const node=(t,txt,cls)=>{const e=document.createElement(t);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e;};
const safe=async f=>{try{return await f();}catch{return {error:true};}};
const day=d=>{const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(d||'');return m?`${+m[1]}. ${+m[2]}. ${+m[3]}.`:'';};
const errText=e=>(e&&(e.hint||e.message))||'잠시 후 다시 시도해 주세요.';

// 이용권: 회원은 자기 이용권의 상담 기간에만 입결을 본다.
export const PASSES=[['susi','수시권',[1]],['jeongsi','정시권',[2]],['both','수시+정시권',[1,2]]];
const passOf=k=>PASSES.find(p=>p[0]===k);

export function windowsText(ws){
 return (Array.isArray(ws)?ws:[]).filter(w=>w.starts_on&&w.ends_on).map(w=>`${w.label} ${day(w.starts_on)}~${day(w.ends_on)}`).join(' · ');
}

// 원장이면 원장 함수, 아니면 회원 함수. 둘 다 거절되면 rows=null.
export async function loadResults(db,university){
 let r=await safe(()=>db.rpc('edu_admin_list_results',{p_university:university,p_year:null}));
 if(!r.error&&Array.isArray(r.data))return {rows:r.data,admin:true};
 r=await safe(()=>db.rpc('edu_member_list_results',{p_university:university,p_year:null}));
 if(!r.error&&Array.isArray(r.data))return {rows:r.data,admin:false};
 return {rows:null,admin:false};
}

// 입결을 볼 수 없을 때: 지금 상태와 유료 상담 신청 양식
export async function accessNotice(db,box){
 box.replaceChildren(node('p','입결(경쟁률·합격선·충원·수시이월)은 유료 상담 회원에게 상담 기간(수시·정시)에만 공개돼요.','source-note'));
 const s=await safe(()=>db.rpc('edu_result_access_state'));const st=s.error?null:s.data;
 if(!st||!st.signed_in){box.append(node('p','로그인하면 여기에서 유료 상담을 신청할 수 있어요.','source-note'));return;}
 const mine=st.status==='approved'?passOf(st.pass):null;
 const wt=windowsText(mine?(st.windows||[]).filter(w=>mine[2].includes(w.id)):st.windows);box.append(node('p',wt?`상담 기간: ${wt}`:'상담 기간은 원장님이 정하면 여기에 보여요.','source-note'));
 if(st.status==='approved'){box.append(node('p',st.open?`${mine?mine[1]:'승인된'} 회원이에요. 화면을 새로 열면 입결이 보여요.`:`${mine?mine[1]:'승인된'} 회원이에요. 상담 기간이 되면 여기에 입결이 보여요.`,'access-state'));return;}
 if(st.status==='requested'){box.append(node('p','유료 상담 신청을 받았어요. 원장님이 승인하면 상담 기간에 입결이 보여요.','access-state'));return;}
 if(st.status==='alumni')box.append(node('p','감사회원이에요. 지난 시즌에 함께해 주셔서 고맙습니다. 새 시즌 상담은 아래에서 다시 신청해 주세요.','access-state'));
 const form=node('form',undefined,'access-form');
 const name=node('input');name.required=true;name.maxLength=80;name.placeholder='학생 이름 (학부모는 "홍길동 학부모")';name.setAttribute('aria-label','신청자 이름');
 const note=node('input');note.maxLength=200;note.placeholder='메모 (예: 고3, 수시권 희망)';note.setAttribute('aria-label','메모');
 const btn=node('button',st.status==='revoked'||st.status==='alumni'?'유료 상담 다시 신청':'유료 상담 신청');btn.type='submit';
 const msg=node('p',undefined,'source-note');msg.setAttribute('role','status');
 form.append(name,note,btn,msg);box.append(form);
 form.addEventListener('submit',async e=>{e.preventDefault();btn.disabled=true;msg.textContent='신청하는 중…';
  const r=await safe(()=>db.rpc('edu_request_result_access',{p_name:name.value,p_note:note.value}));
  if(r.error){msg.textContent=errText(r.error);btn.disabled=false;return;}
  accessNotice(db,box);});
}

// 원장 관리: 상담 기간과 신청·승인 회원
export function setupAccessAdmin(db,parent){
 if(!parent)return;
 const sec=node('section',undefined,'access-admin');sec.id='resultAccessAdmin';sec.hidden=true;
 sec.append(node('h3','입결 열람 회원 (유료 상담)'),node('p','수시권은 수시 기간에만, 정시권은 정시 기간에만 전체 대학 입결이 보여요. 기간 밖에는 승인 회원도 못 봐요. 승인은 2월 말에 끝나고, 3월 1일부터 자동으로 감사회원이 돼요.','source-note'));
 const wbox=node('div',undefined,'access-windows'),status=node('p',undefined,'source-note'),list=node('ul',undefined,'access-list');status.setAttribute('role','status');
 const reload=node('button','새로 고침');reload.type='button';
 sec.append(node('h4','상담 기간'),wbox,node('h4','신청·승인 회원'),reload,status,list);(parent.querySelector('h2')||parent).after(sec);
 const draw=data=>{
  wbox.replaceChildren();
  for(const w of data.windows||[]){const row=node('div',undefined,'access-window');
   const a=node('input'),b=node('input');a.type=b.type='date';a.value=w.starts_on||'';b.value=w.ends_on||'';a.setAttribute('aria-label',w.label+' 시작일');b.setAttribute('aria-label',w.label+' 종료일');
   const save=node('button','저장'),close=node('button','기간 닫기');save.type=close.type='button';
   const put=async(s,e)=>{status.textContent='저장하는 중…';const r=await safe(()=>db.rpc('edu_admin_set_result_window',{p_id:w.id,p_starts:s||null,p_ends:e||null}));
    if(r.error){status.textContent=errText(r.error);return;}const text=s&&e?`저장됨: ${day(s)}~${day(e)}`:'기간을 닫았어요.';status.textContent=`${w.label} 상담 기간 · ${text}`;draw(r.data);const box=wbox.querySelector(`[data-window="${w.id}"] .access-saved`);if(box)box.textContent='✓ '+text;};
   save.addEventListener('click',()=>put(a.value,b.value));close.addEventListener('click',()=>put(null,null));
   row.dataset.window=w.id;row.append(node('strong',w.label),a,node('span','~'),b,save,close,node('span',undefined,'access-saved'));wbox.append(row);}
  list.replaceChildren();const ms=data.members||[];
  if(!ms.length){list.append(node('li','아직 신청한 회원이 없어요.','empty-state'));return;}
  const label={requested:'승인 대기',approved:'승인됨',revoked:'승인 취소',alumni:'감사회원'};
  for(const m of ms){const li=node('li',undefined,'access-member access-'+m.status);
   li.append(node('strong',`${m.name||'(이름 없음)'} · ${m.status==='approved'&&passOf(m.pass)?passOf(m.pass)[1]+' ':''}${label[m.status]||m.status}${m.returning?' (감사회원 재신청)':''}`),node('span',[m.email,m.phone?String(m.phone).replace(/^(\d{3})(\d{3,4})(\d{4})$/,'$1-$2-$3'):'','신청 '+day(m.requested_at),m.status==='approved'&&m.expires_on?day(m.expires_on)+'까지':'',m.note].filter(Boolean).join(' · ')));
   const set=async(st,pass)=>{status.textContent='처리하는 중…';const r=await safe(()=>db.rpc('edu_admin_set_result_access',{p_user:m.user_id,p_status:st,p_pass:pass||null}));
    if(r.error){status.textContent=errText(r.error);return;}status.textContent=st==='approved'?`${m.name||'회원'} ${passOf(pass)[1]}으로 승인했어요.`:`${m.name||'회원'} 승인을 취소했어요.`;draw(r.data);};
   const acts=node('div',undefined,'access-actions');li.append(acts);
   for(const [key,name] of PASSES){if(m.status==='approved'&&m.pass===key)continue;
    const ok=node('button',name+(m.status==='approved'?'으로 변경':' 승인'));ok.type='button';ok.addEventListener('click',()=>set('approved',key));acts.append(ok);}
   if(m.status!=='revoked'&&m.status!=='alumni'){const no=node('button',m.status==='approved'?'승인 취소':'거절','danger');no.type='button';no.addEventListener('click',()=>{if(confirm(`${m.name||'이 회원'}의 입결 열람을 막을까요?`))set('revoked');});acts.append(no);}
   list.append(li);}
 };
 const load=async()=>{const r=await safe(()=>db.rpc('edu_admin_list_result_access'));if(r.error||!r.data){sec.hidden=true;return;}sec.hidden=false;draw(r.data);};
 reload.addEventListener('click',load);load();
}
