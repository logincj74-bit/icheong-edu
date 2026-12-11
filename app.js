import {setupScores} from './scores.js';
import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
const db=createClient('https://atgduegsperebglquevq.supabase.co',"sb_publishable_BVuacZ5YlxffqKvInerlbw_iAYWm9tC");
const el=id=>document.getElementById(id);const msg=s=>el('status').textContent=s;let user=null;let recovery=false;let busy=false;
const syncScores=setupScores(db,el);
let refreshVersion=0;
const redirect=new URL('./',location.href).href;
const callback=new URLSearchParams(location.hash.slice(1));
const recoveryRequested=callback.get('type')==='recovery';
const callbackFailed=callback.has('error')||callback.has('error_code');
const recoveryKey='icheong-edu:password-recovery';
let recoveryUser;
try{recoveryUser=sessionStorage.getItem(recoveryKey);}catch{}
function markRecovery(id){
  recoveryUser=id;
  try{if(id)sessionStorage.setItem(recoveryKey,id);else sessionStorage.removeItem(recoveryKey);}catch{}
}
function showRecovery(){el('recovery').hidden=!recovery;el('auth').hidden=recovery||!!user;el('account').hidden=recovery||!user;el('exams').hidden=recovery||!user;el('scorePanel').hidden=recovery;}
async function guarded(fn){if(busy)return;busy=true;try{await fn();}catch(e){msg('요청 처리 오류: '+e.message);}finally{busy=false;}}
db.auth.onAuthStateChange((event,session)=>{
  if(event==='PASSWORD_RECOVERY'&&session?.user){
    ++refreshVersion;
    void syncScores(null);
    user=session.user;
    markRecovery(user.id);
    recovery=true;
    showRecovery();
    msg('새 비밀번호를 입력하세요.');
  }
  if(event==='SIGNED_OUT'){
    ++refreshVersion;
    void syncScores(null);
    user=null;
    markRecovery(null);
    recovery=false;
    showRecovery();
    el('examList').replaceChildren();
    el('who').textContent='';
    el('displayName').value='';
  }
});
async function refresh(){
  const version=++refreshVersion;
  const {data}=await db.auth.getUser();
  if(version!==refreshVersion)return;
  user=data?.user||null;
  recovery=!!user&&recoveryUser===user.id;
  showRecovery();
  el('who').textContent=user?.email||'';
  el('displayName').value='';
  el('examList').replaceChildren();
  await syncScores(user&&!recovery?user:null);
  if(version!==refreshVersion||!user||recovery)return;
  const activeUser=user;
  const [profile,exams]=await Promise.all([
    db.from('edu_profiles').select('display_name').eq('user_id',activeUser.id).maybeSingle(),
    db.from('edu_exams').select('id,exam_date,provider,title,round_no').eq('user_id',activeUser.id)
      .order('exam_date',{ascending:false}).order('created_at',{ascending:false}).order('id')
  ]);
  if(version!==refreshVersion)return;
  if(!profile.error)el('displayName').value=profile.data?.display_name||'';
  if(exams.error){msg('시험 기록을 불러오지 못했습니다.');return;}
  for(const exam of exams.data){
    const li=document.createElement('li');
    li.textContent=[exam.exam_date,exam.provider,exam.title,exam.round_no+'회'].join(' · ');
    el('examList').append(li);
  }
  await syncScores(activeUser,exams.data);
}
el('loginForm').onsubmit=e=>{e.preventDefault();return guarded(async()=>{const r=await db.auth.signInWithPassword({email:el('email').value,password:el('pw').value});msg(r.error?r.error.message:'로그인 완료');if(!r.error){el('pw').value='';await refresh();}});};
el('signup').onclick=()=>guarded(async()=>{if(!el('loginForm').reportValidity())return;const r=await db.auth.signUp({email:el('email').value,password:el('pw').value,options:{emailRedirectTo:redirect}});msg(r.error?r.error.message:'가입 요청 완료. 이메일 인증이 필요한 경우 확인 메일을 열어주세요.');if(!r.error){el('pw').value='';await refresh();}});
el('logout').onclick=async()=>{const r=await db.auth.signOut();msg(r.error?r.error.message:'로그아웃 완료');await refresh();};
el('examForm').onsubmit=async e=>{e.preventDefault();if(!user||recovery)return;const r=await db.from('edu_exams').insert({user_id:user.id,exam_date:el('date').value,provider:el('provider').value.trim(),title:el('title').value.trim(),admission_year:Number(el('year').value),round_no:Number(el('round').value)});msg(r.error?r.error.message:'시험 저장 완료');if(!r.error)await refresh();};
async function brief(){const r=await db.from('edu_briefings').select('title,body,week_start').eq('published',true).order('week_start',{ascending:false}).limit(3);if(r.error){el('brief').textContent='브리핑 조회 오류';return;}if(!r.data.length){el('brief').textContent='게시된 주간 브리핑이 아직 없습니다.';return;}for(const b of r.data){const h=document.createElement('h3');h.textContent=b.title;const p=document.createElement('p');p.textContent=b.body;p.style.whiteSpace='pre-wrap';el('brief').append(h,p);}}
el('forgot').onclick=()=>guarded(async()=>{const email=el('email');if(!email.reportValidity())return;const r=await db.auth.resetPasswordForEmail(email.value.trim(),{redirectTo:redirect});msg(r.error?'재설정 요청 실패: '+r.error.message:'등록된 계정이라면 비밀번호 재설정 메일이 발송됩니다.');});
el('resetForm').onsubmit=e=>{e.preventDefault();guarded(async()=>{if(!recovery)return;if(el('newPw').value!==el('confirmPw').value){msg('비밀번호가 일치하지 않습니다.');return;}const r=await db.auth.updateUser({password:el('newPw').value});if(r.error){msg(r.error.message);return;}el('resetForm').reset();const out=await db.auth.signOut();if(out.error){msg('비밀번호가 변경되었습니다. 취소 및 로그아웃을 눌러 다시 시도하세요.');return;}recovery=false;await refresh();msg('비밀번호 변경 완료. 새 비밀번호로 로그인하세요.');});};
el('cancelReset').onclick=()=>guarded(async()=>{const r=await db.auth.signOut();if(r.error){msg(r.error.message);return;}recovery=false;el('resetForm').reset();await refresh();});
el('profileForm').onsubmit=e=>{e.preventDefault();guarded(async()=>{if(!user||recovery)return;const name=el('displayName').value.trim();if(!name||name.length>80){msg('이름은 1~80자로 입력하세요.');return;}const r=await db.from('edu_profiles').upsert({user_id:user.id,display_name:name},{onConflict:'user_id'});msg(r.error?r.error.message:'프로필 저장 완료');});};
el('date').value=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});
try{
  await refresh();
  if(recovery)msg('새 비밀번호를 입력하세요.');
  else if(callbackFailed||recoveryRequested)msg('이메일 링크를 확인할 수 없습니다. 앱에서 새 링크를 요청하세요.');
  else if(el('status').textContent==='서버 연결 준비 중')msg('초기 화면 로드 완료');
  await brief();
}catch(e){msg('연결 오류: '+e.message);}
