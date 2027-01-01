// 원장 관리: 가입 회원 목록. 이름·이메일·전화번호로 찾고, 가입일·인증·유료 상담 상태를 한 줄로 본다.
// 권한 확인은 서버 함수(edu_admin_list_members)가 한다. 원장이 아니면 화면이 나오지 않는다.
import {showPhone} from './release-contact.js?v=cmp121';
const node=(t,txt,cls)=>{const e=document.createElement(t);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e;};
const safe=async f=>{try{return await f();}catch{return {error:true};}};
const day=v=>{const d=v?new Date(v):null;return d&&!isNaN(d)?d.toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'}):'';};
const moment=v=>{const d=v?new Date(v):null;return d&&!isNaN(d)?d.toLocaleString('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'long',day:'numeric',hour:'numeric',minute:'2-digit'}):'';};
const PASS={susi:'수시권',jeongsi:'정시권',both:'수시+정시권'};
export const stateText=m=>m.is_admin?'원장':m.status==='unverified'?'이메일 인증 전':m.status==='suspended'?'이용 정지':'가입 완료';
export const accessText=m=>({requested:'유료 상담 승인 대기',approved:`유료 상담 ${PASS[m.pass]||'승인'}`,alumni:'감사회원',revoked:'유료 상담 승인 취소'})[m.access]||'';
export function setupMembersAdmin(db,parent){
 if(!parent||document.getElementById('membersAdmin'))return;
 const sec=node('section',undefined,'access-admin');sec.id='membersAdmin';sec.hidden=true;
 const form=node('form'),q=node('input'),go=node('button','찾기'),status=node('p',undefined,'source-note'),list=node('ul',undefined,'access-list'),more=node('button','더 보기');
 q.type='search';q.id='memberQuery';q.maxLength=100;q.placeholder='이름, 이메일, 전화번호';q.setAttribute('aria-label','회원 찾기');go.type='submit';more.type='button';more.hidden=true;status.setAttribute('role','status');form.append(q,go);
 sec.append(node('h3','회원 목록'),node('p','가입한 사람은 모두 여기에 나와요. 찾아도 안 나오면 아직 가입하지 않은 사람이에요. 이메일은 일부만 보이지만 전체 주소로 찾을 수 있어요.','source-note'),form,status,list,more);(parent.querySelector('h2')||parent).after(sec);
 let offset=0,ticket=0,shown=0;
 // 삭제는 두 번 눌러야 한다. 이메일이 비슷한 회원을 헷갈리지 않게 가입 시각과 기록 수를 함께 보여 준다.
 function remover(m){
  const box=node('div',undefined,'member-remove'),open=node('button','삭제');open.type='button';box.append(open);
  open.onclick=()=>{
   const yes=node('button','영구 삭제','danger'),no=node('button','취소'),say=node('p');yes.type=no.type='button';say.setAttribute('role','status');
   say.textContent=[`${m.display_name||'이름 없는 회원'} (${m.email_masked||''}), ${moment(m.joined_at)} 가입.`,accessText(m)&&`이 회원은 ${accessText(m)} 상태예요.`,`모의고사 ${m.exam_count||0}개, 목표 대학 ${m.target_count||0}개와 목표·연락처·상담 이용권이 모두 지워지고 되돌릴 수 없어요. 정말 지울까요?`].filter(Boolean).join(' ');
   no.onclick=()=>{box.replaceChildren(open);open.focus();};
   yes.onclick=async()=>{yes.disabled=no.disabled=true;
    const r=await safe(()=>db.rpc('edu_admin_delete_member',{p_user_id:m.user_id,p_confirm:'삭제'}));
    if(r.error||!['deleted','already_deleted'].includes(r.data?.status)){yes.disabled=no.disabled=false;say.textContent=r.error?.message==='admin_protected'?'원장 계정은 지울 수 없어요.':'삭제하지 못했어요. 다시 로그인한 뒤 시도해 주세요.';return;}
    await load();status.textContent=`회원을 삭제했어요. ${status.textContent}`;};
   box.replaceChildren(say,yes,no);no.focus();};
  return box;
 }
 async function load(next){
  const t=++ticket;if(!next){offset=shown=0;}
  const text=q.value.trim(),r=await safe(()=>db.rpc('edu_admin_list_members',{p_query:text||null,p_limit:50,p_offset:offset}));if(t!==ticket)return;
  if(r.error||!Array.isArray(r.data?.records)){if(sec.hidden)return;status.textContent='회원 목록을 불러오지 못했어요. 다시 시도해 주세요.';return;}
  sec.hidden=false;if(!next)list.replaceChildren();
  for(const m of r.data.records){const li=node('li',undefined,'access-member');
   li.append(node('strong',`${m.display_name||'(이름 없음)'} · ${[stateText(m),accessText(m)].filter(Boolean).join(' · ')}`),
    node('span',m.email_masked||''),node('span',m.phone?`${showPhone(m.phone)} · 소식 문자 ${m.news_ok?'동의':'동의 안 함'}`:'전화번호 없음'),
    node('span',[`가입 ${day(m.joined_at)}`,m.last_sign_in_at?`최근 로그인 ${day(m.last_sign_in_at)}`:'로그인한 적 없음'].join(' · ')));if(!m.is_admin)li.append(remover(m));list.append(li);shown++;}
  offset+=r.data.records.length;more.hidden=!r.data.has_more;
  status.textContent=shown?`${text?'찾은 회원':'회원'} ${shown}명${r.data.has_more?' (더 있어요)':''}`:text?'찾는 회원이 없어요. 아직 가입하지 않은 사람이에요.':'아직 가입한 회원이 없어요.';
 }
 form.addEventListener('submit',e=>{e.preventDefault();load();});more.addEventListener('click',()=>load(true));load();
}
