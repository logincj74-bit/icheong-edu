// 회원 연락처: 가입 때 적은 휴대전화 번호를 첫 로그인 때 본인 연락처로 옮기고, 마이페이지에서 고치거나 지운다.
// 저장은 서버 함수(edu_save_my_contact)만 한다. 번호는 본인과 원장만 볼 수 있다.
const node=(t,txt,cls)=>{const e=document.createElement(t);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e;};
const safe=async f=>{try{return await f();}catch{return {error:true};}};
export const digits=v=>String(v||'').replace(/[^0-9]/g,'');
export const validPhone=v=>/^01[016789][0-9]{7,8}$/.test(digits(v));
export const showPhone=v=>digits(v).replace(/^(\d{3})(\d{3,4})(\d{4})$/,'$1-$2-$3');

export function setupContact(db){
 const place=document.getElementById('profileForm');if(!place||document.getElementById('contactForm'))return;
 const form=node('form');form.id='contactForm';
 const label=node('label','휴대전화 번호'),phone=node('input');phone.id='contactPhone';phone.type='tel';phone.inputMode='tel';phone.autocomplete='tel';phone.placeholder='010-1234-5678';phone.maxLength=20;label.append(phone);
 const agree=node('label',undefined,'check-line'),news=node('input');news.type='checkbox';news.id='contactNews';agree.append(news,node('span','입시 소식과 상담 안내를 문자로 받을게요 (선택)'));
 const save=node('button','연락처 저장'),state=node('p',undefined,'source-note');save.type='submit';state.id='contactStatus';state.setAttribute('role','status');
 form.append(label,agree,save,state);place.after(form);
 let user=null,ticket=0;
 const put=async(p,n)=>safe(()=>db.rpc('edu_save_my_contact',{p_phone:p,p_news_ok:n}));
 async function load(next){
  const t=++ticket;if(next?.id!==user?.id){phone.value='';news.checked=false;state.textContent='';}user=next;if(!user?.id)return;
  const r=await safe(()=>db.from('edu_member_contacts').select('phone,news_ok').eq('user_id',user.id).maybeSingle());if(t!==ticket)return;
  if(r.error){state.textContent='연락처를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';return;}
  let row=r.data;const meta=user.user_metadata||{};
  if(meta.signup_phone){
   if(!row&&validPhone(meta.signup_phone)){const s=await put(digits(meta.signup_phone),meta.signup_news===true);if(t!==ticket)return;if(s.error)return;row=s.data;}
   safe(()=>db.auth.updateUser({data:{signup_phone:null,signup_news:null}}));
  }
  if(document.activeElement===phone)return;
  phone.value=row?showPhone(row.phone):'';news.checked=!!row?.news_ok;
  if(!row)state.textContent='번호를 저장하면 상담과 비밀번호 문의 때 빠르게 연락드릴 수 있어요.';
 }
 form.addEventListener('submit',async e=>{e.preventDefault();if(!user?.id)return;
  if(phone.value.trim()&&!validPhone(phone.value)){state.textContent='휴대전화 번호를 확인해 주세요. (예: 010-1234-5678)';phone.focus();return;}
  save.disabled=true;state.textContent='저장하는 중…';const r=await put(digits(phone.value),news.checked);save.disabled=false;
  if(r.error){state.textContent=r.error.hint||'저장하지 못했어요. 잠시 후 다시 시도해 주세요.';return;}
  phone.value=showPhone(r.data?.phone);news.checked=!!r.data?.news_ok;state.textContent=r.data?.phone?'연락처를 저장했어요.':'연락처를 지웠어요.';});
 document.addEventListener('edu:auth',e=>load(e.detail||null));
 db.auth.getUser().then(r=>load(r.data?.user||null)).catch(()=>{});
}
